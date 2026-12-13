from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import BlockedUser, Contact, ConversationMember, SpamReport, User
from app.schemas import ContactCreate, NicknameUpdate, SpamReportCreate
from app.services import user_public

router = APIRouter(prefix="/contacts", tags=["contacts"])


@router.get("")
def list_contacts(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Contact).filter(Contact.owner_id == user.id).all()
    ids = [r.contact_id for r in rows]
    nick_by_id = {r.contact_id: r.nickname for r in rows}
    people = (
        db.query(User)
        .filter(User.id.in_(ids))
        .order_by(User.display_name.asc())
        .all()
        if ids
        else []
    )
    out = []
    for p in people:
        data = user_public(p)
        data["nickname"] = nick_by_id.get(p.id)
        out.append(data)
    return out


@router.post("")
def add_contact(payload: ContactCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(User)
    other = None
    if payload.user_id is not None:
        other = q.filter(User.id == payload.user_id).first()
    elif payload.phone:
        other = q.filter(User.phone == payload.phone.strip()).first()
    elif payload.username:
        uname = payload.username.strip().lstrip("@").lower()
        other = q.filter(User.username == uname).first()
    else:
        raise HTTPException(status_code=400, detail="Provide phone, username, or user_id")

    if not other:
        raise HTTPException(status_code=404, detail="User not found")
    if other.id == user.id:
        raise HTTPException(status_code=400, detail="You cannot add yourself")

    existing = (
        db.query(Contact)
        .filter(Contact.owner_id == user.id, Contact.contact_id == other.id)
        .first()
    )
    if existing:
        if payload.nickname is not None:
            existing.nickname = payload.nickname.strip() or None
            db.commit()
        return user_public(other)

    db.add(Contact(owner_id=user.id, contact_id=other.id, nickname=payload.nickname))
    db.commit()
    return user_public(other)


@router.patch("/{contact_id}/nickname")
def set_nickname(
    contact_id: int,
    payload: NicknameUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    other = db.query(User).filter(User.id == contact_id).first()
    if not other:
        raise HTTPException(status_code=404, detail="User not found")
    row = (
        db.query(Contact)
        .filter(Contact.owner_id == user.id, Contact.contact_id == contact_id)
        .first()
    )
    clean_nick = payload.nickname.strip() if payload.nickname else None
    if not row:
        row = Contact(owner_id=user.id, contact_id=contact_id, nickname=clean_nick)
        db.add(row)
    else:
        row.nickname = clean_nick
    db.commit()
    return {"ok": True, "nickname": clean_nick}


@router.post("/{target_user_id}/block")
def block_user(
    target_user_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if target_user_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot block yourself")
    if not db.query(User).filter(User.id == target_user_id).first():
        raise HTTPException(status_code=404, detail="User not found")
    existing = (
        db.query(BlockedUser)
        .filter(BlockedUser.owner_id == user.id, BlockedUser.blocked_user_id == target_user_id)
        .first()
    )
    if not existing:
        db.add(BlockedUser(owner_id=user.id, blocked_user_id=target_user_id))
        db.commit()
    return {"ok": True, "blocked": True}


@router.delete("/{target_user_id}/block")
def unblock_user(
    target_user_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(BlockedUser)
        .filter(BlockedUser.owner_id == user.id, BlockedUser.blocked_user_id == target_user_id)
        .first()
    )
    if row:
        db.delete(row)
        db.commit()
    return {"ok": True, "blocked": False}


@router.post("/report")
def report_spam(
    payload: SpamReportCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = SpamReport(
        reporter_id=user.id,
        target_user_id=payload.target_user_id,
        conversation_id=payload.conversation_id,
        reason=payload.reason.strip() or "Spam",
    )
    db.add(report)
    if payload.block and payload.target_user_id and payload.target_user_id != user.id:
        existing = (
            db.query(BlockedUser)
            .filter(
                BlockedUser.owner_id == user.id,
                BlockedUser.blocked_user_id == payload.target_user_id,
            )
            .first()
        )
        if not existing:
            db.add(BlockedUser(owner_id=user.id, blocked_user_id=payload.target_user_id))
    if payload.conversation_id:
        member = (
            db.query(ConversationMember)
            .filter(
                ConversationMember.conversation_id == payload.conversation_id,
                ConversationMember.user_id == user.id,
            )
            .first()
        )
        if member and member.request_status == "pending":
            member.request_status = "dismissed"
            member.is_archived = True
    db.commit()
    return {"ok": True, "reported": True}


@router.delete("/{contact_id}")
def remove_contact(contact_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = (
        db.query(Contact)
        .filter(Contact.owner_id == user.id, Contact.contact_id == contact_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Contact not found")
    db.delete(row)
    db.commit()
    return {"ok": True}
