import re

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.auth import (
    MOCK_OTP,
    get_current_session,
    get_current_user,
    hash_password,
    issue_token,
    verify_password,
)
from app.bot import ensure_muskan_for_user
from app.database import get_db
from app.models import (
    Attachment,
    BlockedUser,
    Contact,
    Conversation,
    ConversationMember,
    DisappearingMessageSetting,
    Message,
    MessageReaction,
    MessageReceipt,
    SessionToken,
    SpamReport,
    User,
    UserSettings,
)
from app.schemas import ChangePhoneRequest, LoginRequest, RegisterRequest, VerifyOtpRequest
from app.services import user_public

router = APIRouter(prefix="/auth", tags=["auth"])

AVATAR_COLORS = [
    "#3B45FD",
    "#C73939",
    "#C79339",
    "#3A9A4A",
    "#9B59B6",
    "#1ABC9C",
    "#E67E22",
    "#3498DB",
]


def pick_color(name: str) -> str:
    return AVATAR_COLORS[sum(ord(c) for c in name) % len(AVATAR_COLORS)]


def _find_user_by_identifier(db: Session, identifier: str) -> User | None:
    clean = identifier.strip()
    compact_phone = re.sub(r"[\s\-()]+", "", clean)
    uname = clean.lstrip("@").lower()
    return (
        db.query(User)
        .filter((User.phone == clean) | (User.phone == compact_phone) | (User.username == uname))
        .first()
    )


@router.post("/register")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.username == payload.username).first():
        raise HTTPException(status_code=400, detail="Username is already registered")
    if payload.phone and db.query(User).filter(User.phone == payload.phone).first():
        raise HTTPException(status_code=400, detail="Phone number is already registered")
    return {
        "otp_required": True,
        "mock_otp": MOCK_OTP,
        "message": f"Verification code sent (mocked). Use {MOCK_OTP}.",
        "pending": {
            "username": payload.username,
            "phone": payload.phone,
            "display_name": payload.display_name,
        },
    }


@router.post("/verify", status_code=status.HTTP_201_CREATED)
def verify(payload: VerifyOtpRequest, request: Request, db: Session = Depends(get_db)):
    if payload.otp.strip() != MOCK_OTP:
        raise HTTPException(status_code=400, detail="Invalid verification code")

    identifier = (payload.identifier or payload.phone or payload.username or "").strip()
    user = _find_user_by_identifier(db, identifier) if identifier else None

    if not user:
        if not payload.username or not payload.display_name:
            raise HTTPException(
                status_code=400,
                detail="username and display_name required for new accounts",
            )
        uname = payload.username.strip().lstrip("@").lower()
        if db.query(User).filter(User.username == uname).first():
            raise HTTPException(status_code=400, detail="Username already taken")
        clean_phone = (
            re.sub(r"[\s\-()]+", "", payload.phone.strip())
            if payload.phone and payload.phone.strip()
            else None
        )
        if clean_phone and db.query(User).filter(User.phone == clean_phone).first():
            raise HTTPException(status_code=400, detail="Phone number already registered")

        user = User(
            phone=clean_phone,
            username=uname,
            display_name=payload.display_name.strip(),
            avatar_color=payload.avatar_color or pick_color(payload.display_name),
            password_hash=hash_password(payload.password) if payload.password else None,
        )
        db.add(user)
        db.flush()
        db.add(UserSettings(user_id=user.id, theme="light"))
        db.flush()
        ensure_muskan_for_user(db, user)
        db.commit()
        db.refresh(user)

    device = request.headers.get("user-agent", "Signal Web")[:100]
    token = issue_token(db, user, device_name=device)
    return {"token": token, "user": user_public(user)}


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    identifier = (payload.identifier or payload.phone or "").strip()
    if not identifier:
        raise HTTPException(status_code=400, detail="Enter your phone number or username")

    user = _find_user_by_identifier(db, identifier)
    if not user:
        raise HTTPException(status_code=404, detail="No account found for that phone or username")

    if payload.password is not None and payload.password != "":
        if not user.password_hash:
            raise HTTPException(
                status_code=400,
                detail="This account uses OTP login only. Leave password blank and use OTP.",
            )
        if not verify_password(payload.password, user.password_hash):
            raise HTTPException(status_code=401, detail="Invalid password")

    if payload.otp.strip() != MOCK_OTP:
        raise HTTPException(status_code=400, detail="Invalid verification code")

    device = request.headers.get("user-agent", "Signal Web")[:100]
    token = issue_token(db, user, device_name=device)
    return {"token": token, "user": user_public(user)}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return user_public(user)


@router.post("/logout")
def logout(
    session_row: SessionToken = Depends(get_current_session),
    db: Session = Depends(get_db),
):
    db.delete(session_row)
    db.commit()
    return {"ok": True}


@router.patch("/phone")
def change_phone(
    payload: ChangePhoneRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.otp.strip() != MOCK_OTP:
        raise HTTPException(status_code=400, detail="Invalid verification code")
    taken = (
        db.query(User)
        .filter(User.phone == payload.new_phone, User.id != user.id)
        .first()
    )
    if taken:
        raise HTTPException(status_code=400, detail="Phone number is already in use")
    user.phone = payload.new_phone
    db.commit()
    db.refresh(user)
    return user_public(user)


@router.delete("/me")
def delete_account(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(SessionToken).filter(SessionToken.user_id == user.id).delete()
    db.query(UserSettings).filter(UserSettings.user_id == user.id).delete()
    db.query(Contact).filter((Contact.owner_id == user.id) | (Contact.contact_id == user.id)).delete(
        synchronize_session=False
    )
    db.query(BlockedUser).filter(
        (BlockedUser.owner_id == user.id) | (BlockedUser.blocked_user_id == user.id)
    ).delete(synchronize_session=False)
    db.query(SpamReport).filter(SpamReport.reporter_id == user.id).delete()
    db.query(SpamReport).filter(SpamReport.target_user_id == user.id).update({"target_user_id": None})
    db.query(DisappearingMessageSetting).filter(DisappearingMessageSetting.updated_by == user.id).update(
        {"updated_by": None}
    )
    db.query(MessageReaction).filter(MessageReaction.user_id == user.id).delete()
    db.query(MessageReceipt).filter(MessageReceipt.user_id == user.id).delete()
    db.query(Message).filter(Message.sender_id == user.id).delete()
    db.query(Attachment).filter(Attachment.uploader_id == user.id).delete()
    db.query(ConversationMember).filter(ConversationMember.user_id == user.id).delete()

    for conv in db.query(Conversation).filter(Conversation.created_by == user.id).all():
        other_member = (
            db.query(ConversationMember)
            .filter(ConversationMember.conversation_id == conv.id, ConversationMember.user_id != user.id)
            .first()
        )
        if other_member:
            conv.created_by = other_member.user_id
        else:
            db.delete(conv)

    db.flush()
    db.delete(user)
    db.commit()
    return {"ok": True}
