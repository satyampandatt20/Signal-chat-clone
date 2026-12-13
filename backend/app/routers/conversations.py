import secrets

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import (
    Conversation,
    ConversationMember,
    DisappearingMessageSetting,
    Message,
    MessageReceipt,
    User,
    UserSettings,
    utcnow,
)
from app.realtime import manager
from app.schemas import (
    ConversationCreateDirect,
    ConversationCreateGroup,
    DisappearingUpdate,
    GroupMembersUpdate,
    GroupUpdate,
    MemberRoleUpdate,
)
from app.services import (
    create_message,
    ensure_membership,
    get_or_create_direct,
    serialize_conversation,
    serialize_message,
)

router = APIRouter(prefix="/conversations", tags=["conversations"])


def _member_ids(db: Session, conversation_id: int) -> list[int]:
    return [
        m.user_id
        for m in db.query(ConversationMember).filter(ConversationMember.conversation_id == conversation_id)
    ]


@router.get("")
def list_conversations(
    archived: str = Query(default="false", pattern="^(true|false|all)$"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    memberships = db.query(ConversationMember).filter(ConversationMember.user_id == user.id).all()
    if archived == "false":
        memberships = [m for m in memberships if not m.is_archived]
    elif archived == "true":
        memberships = [m for m in memberships if m.is_archived]

    ids = [m.conversation_id for m in memberships]
    convos = db.query(Conversation).filter(Conversation.id.in_(ids)).all() if ids else []
    serialized = [serialize_conversation(c, user.id, db) for c in convos]

    def sort_key(item: dict):
        last = item.get("last_message")
        ts = last["created_at"] if last else ""
        return (1 if item.get("is_pinned") else 0, ts)

    serialized.sort(key=sort_key, reverse=True)
    return serialized


@router.post("/direct")
async def create_direct(
    payload: ConversationCreateDirect,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    other = db.query(User).filter(User.id == payload.user_id).first()
    if not other:
        raise HTTPException(status_code=404, detail="User not found")
    conv = get_or_create_direct(db, user.id, payload.user_id)
    data = serialize_conversation(conv, user.id, db)
    if payload.user_id != user.id:
        await manager.send_to_user(
            payload.user_id,
            {"type": "conversation.upsert", "conversation": serialize_conversation(conv, payload.user_id, db)},
        )
    return data


@router.post("/group")
async def create_group(
    payload: ConversationCreateGroup,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member_ids = list(dict.fromkeys([user.id, *payload.member_ids]))
    if len(member_ids) < 2:
        raise HTTPException(status_code=400, detail="Select at least one other member for a group")
    for uid in member_ids:
        if not db.query(User).filter(User.id == uid).first():
            raise HTTPException(status_code=404, detail=f"User {uid} not found")

    conv = Conversation(
        type="group",
        name=payload.name.strip(),
        description=payload.description.strip(),
        created_by=user.id,
        avatar_color=payload.avatar_color or "#3B45FD",
    )
    db.add(conv)
    db.flush()
    for uid in member_ids:
        db.add(
            ConversationMember(
                conversation_id=conv.id,
                user_id=uid,
                role="admin" if uid == user.id else "member",
            )
        )
    db.add(DisappearingMessageSetting(conversation_id=conv.id, duration_seconds=0, updated_by=user.id))
    db.commit()
    db.refresh(conv)

    msg = create_message(
        db,
        conv,
        user.id,
        f"{user.display_name} created the group \"{conv.name}\".",
        message_type="system",
    )
    data = serialize_conversation(conv, user.id, db)
    for uid in member_ids:
        await manager.send_to_user(
            uid,
            {"type": "conversation.upsert", "conversation": serialize_conversation(conv, uid, db)},
        )
        await manager.send_to_user(
            uid,
            {"type": "message.new", "message": serialize_message(msg, uid, db)},
        )
    return data


@router.get("/{conversation_id}")
def get_conversation(
    conversation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_membership(db, conversation_id, user.id)
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return serialize_conversation(conv, user.id, db)


@router.patch("/{conversation_id}")
async def update_group(
    conversation_id: int,
    payload: GroupUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv or conv.type != "group":
        raise HTTPException(status_code=400, detail="Only group conversations can be edited")
    if member.role != "admin":
        raise HTTPException(status_code=403, detail="Only group admins can edit group details")

    changes = []
    if payload.name is not None and payload.name.strip() != conv.name:
        conv.name = payload.name.strip()
        changes.append(f"renamed the group to \"{conv.name}\"")
    if payload.description is not None:
        conv.description = payload.description.strip()
    if payload.avatar_color is not None:
        conv.avatar_color = payload.avatar_color
    if payload.group_link_enabled is not None:
        conv.group_link_enabled = payload.group_link_enabled
        if payload.group_link_enabled and not conv.group_link_token:
            conv.group_link_token = secrets.token_urlsafe(12)
    if payload.permissions_mode is not None and payload.permissions_mode in ("all_members", "admins_only"):
        conv.permissions_mode = payload.permissions_mode
    db.commit()

    if changes:
        sys_msg = create_message(
            db,
            conv,
            user.id,
            f"{user.display_name} {' and '.join(changes)}.",
            message_type="system",
        )
        for uid in _member_ids(db, conversation_id):
            await manager.send_to_user(
                uid, {"type": "message.new", "message": serialize_message(sys_msg, uid, db)}
            )

    for uid in _member_ids(db, conversation_id):
        await manager.send_to_user(
            uid,
            {"type": "conversation.upsert", "conversation": serialize_conversation(conv, uid, db)},
        )
    return serialize_conversation(conv, user.id, db)


@router.post("/{conversation_id}/read")
async def mark_read(
    conversation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    now = utcnow()
    member.last_read_at = now

    settings = db.query(UserSettings).filter(UserSettings.user_id == user.id).first()
    send_read_receipts = settings.read_receipts_enabled if settings else True

    unread = (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id, Message.sender_id != user.id)
        .all()
    )
    notify_senders: list[tuple[int, int]] = []
    for msg in unread:
        receipt = (
            db.query(MessageReceipt)
            .filter(MessageReceipt.message_id == msg.id, MessageReceipt.user_id == user.id)
            .first()
        )
        if receipt and not receipt.read_at:
            if not receipt.delivered_at:
                receipt.delivered_at = now
            if send_read_receipts:
                receipt.read_at = now
                notify_senders.append((msg.sender_id, msg.id))
            else:
                # Still mark delivered even if read receipts disabled
                pass
    db.commit()

    for sender_id, msg_id in notify_senders:
        await manager.send_to_user(
            sender_id,
            {
                "type": "message.status",
                "message_id": msg_id,
                "conversation_id": conversation_id,
                "status": "read",
            },
        )

    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    return serialize_conversation(conv, user.id, db)


@router.post("/{conversation_id}/unread")
def mark_unread(
    conversation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    last_other = (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id, Message.sender_id != user.id)
        .order_by(Message.created_at.desc())
        .first()
    )
    if last_other:
        from datetime import timedelta

        member.last_read_at = last_other.created_at - timedelta(seconds=1)
    else:
        member.last_read_at = None
    db.commit()
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    return serialize_conversation(conv, user.id, db)


@router.delete("/{conversation_id}")
def delete_conversation(
    conversation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if conv.type == "group":
        db.delete(member)
        db.commit()
        return {"ok": True}
    # For direct chats, remove membership for the requesting user (or delete if empty)
    db.delete(member)
    db.flush()
    remaining = db.query(ConversationMember).filter(ConversationMember.conversation_id == conversation_id).count()
    if remaining == 0:
        db.delete(conv)
    db.commit()
    return {"ok": True}


@router.post("/{conversation_id}/accept")
def accept_request(
    conversation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    member.request_status = "accepted"
    member.is_archived = False
    db.commit()
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    return serialize_conversation(conv, user.id, db)


@router.post("/{conversation_id}/dismiss")
def dismiss_request(
    conversation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    member.request_status = "dismissed"
    member.is_archived = True
    db.commit()
    return {"ok": True}


@router.post("/{conversation_id}/end")
async def end_group(
    conversation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv or conv.type != "group":
        raise HTTPException(status_code=400, detail="Not a group")
    if member.role != "admin":
        raise HTTPException(status_code=403, detail="Only admins can end the group")
    conv.is_ended = True
    db.commit()
    sys_msg = create_message(
        db,
        conv,
        user.id,
        f"{user.display_name} ended the group.",
        message_type="system",
    )
    for uid in _member_ids(db, conversation_id):
        await manager.send_to_user(
            uid, {"type": "message.new", "message": serialize_message(sys_msg, uid, db)}
        )
        await manager.send_to_user(
            uid, {"type": "conversation.upsert", "conversation": serialize_conversation(conv, uid, db)}
        )
    return serialize_conversation(conv, user.id, db)


@router.post("/{conversation_id}/archive")
def toggle_archive(
    conversation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    member.is_archived = not bool(member.is_archived)
    db.commit()
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    return serialize_conversation(conv, user.id, db)


@router.post("/{conversation_id}/pin")
def toggle_pin(
    conversation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    member.is_pinned = not bool(member.is_pinned)
    db.commit()
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    return serialize_conversation(conv, user.id, db)


@router.post("/{conversation_id}/mute")
def toggle_mute(
    conversation_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    member.is_muted = not bool(member.is_muted)
    db.commit()
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    return serialize_conversation(conv, user.id, db)


@router.post("/{conversation_id}/members")
async def add_members(
    conversation_id: int,
    payload: GroupMembersUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv or conv.type != "group":
        raise HTTPException(status_code=400, detail="Not a group")
    if member.role != "admin":
        raise HTTPException(status_code=403, detail="Only admins can add members")

    added_names = []
    for uid in payload.member_ids:
        exists = (
            db.query(ConversationMember)
            .filter(ConversationMember.conversation_id == conversation_id, ConversationMember.user_id == uid)
            .first()
        )
        if exists:
            continue
        target_user = db.query(User).filter(User.id == uid).first()
        if not target_user:
            continue
        db.add(ConversationMember(conversation_id=conversation_id, user_id=uid, role="member"))
        added_names.append(target_user.display_name)
    db.commit()

    if added_names:
        sys_msg = create_message(
            db,
            conv,
            user.id,
            f"{user.display_name} added {', '.join(added_names)}.",
            message_type="system",
        )
        for uid in _member_ids(db, conversation_id):
            await manager.send_to_user(
                uid, {"type": "message.new", "message": serialize_message(sys_msg, uid, db)}
            )

    for uid in _member_ids(db, conversation_id):
        await manager.send_to_user(
            uid, {"type": "conversation.upsert", "conversation": serialize_conversation(conv, uid, db)}
        )
    return serialize_conversation(conv, user.id, db)


@router.patch("/{conversation_id}/members/{user_id}/role")
async def update_member_role(
    conversation_id: int,
    user_id: int,
    payload: MemberRoleUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv or conv.type != "group":
        raise HTTPException(status_code=400, detail="Not a group")
    if member.role != "admin":
        raise HTTPException(status_code=403, detail="Only admins can change member roles")
    target = (
        db.query(ConversationMember)
        .filter(ConversationMember.conversation_id == conversation_id, ConversationMember.user_id == user_id)
        .first()
    )
    if not target:
        raise HTTPException(status_code=404, detail="Member not found")
    if target.role == "admin" and payload.role == "member":
        admin_count = (
            db.query(ConversationMember)
            .filter(ConversationMember.conversation_id == conversation_id, ConversationMember.role == "admin")
            .count()
        )
        if admin_count <= 1:
            raise HTTPException(status_code=400, detail="Group must have at least one admin")
    target.role = payload.role
    db.commit()

    target_user = db.query(User).filter(User.id == user_id).first()
    action = "made admin" if payload.role == "admin" else "removed admin role from"
    sys_msg = create_message(
        db,
        conv,
        user.id,
        f"{user.display_name} {action} {target_user.display_name if target_user else 'member'}.",
        message_type="system",
    )
    for uid in _member_ids(db, conversation_id):
        await manager.send_to_user(
            uid, {"type": "message.new", "message": serialize_message(sys_msg, uid, db)}
        )
        await manager.send_to_user(
            uid, {"type": "conversation.upsert", "conversation": serialize_conversation(conv, uid, db)}
        )
    return serialize_conversation(conv, user.id, db)


@router.delete("/{conversation_id}/members/{user_id}")
async def remove_member(
    conversation_id: int,
    user_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv or conv.type != "group":
        raise HTTPException(status_code=400, detail="Not a group")
    if member.role != "admin" and user.id != user_id:
        raise HTTPException(status_code=403, detail="Only admins can remove members")

    target = (
        db.query(ConversationMember)
        .filter(ConversationMember.conversation_id == conversation_id, ConversationMember.user_id == user_id)
        .first()
    )
    if not target:
        raise HTTPException(status_code=404, detail="Member not found")

    was_admin = target.role == "admin"
    db.delete(target)
    db.flush()

    # If the last admin left, promote the oldest remaining member
    remaining_members = (
        db.query(ConversationMember)
        .filter(ConversationMember.conversation_id == conversation_id)
        .order_by(ConversationMember.joined_at.asc())
        .all()
    )
    if was_admin and remaining_members and not any(m.role == "admin" for m in remaining_members):
        remaining_members[0].role = "admin"

    removed = db.query(User).filter(User.id == user_id).first()
    db.commit()

    if remaining_members:
        text_body = (
            f"{user.display_name} left the group."
            if user.id == user_id
            else f"{user.display_name} removed {removed.display_name if removed else 'a member'}."
        )
        sys_msg = create_message(db, conv, user.id, text_body, message_type="system")
        remaining_ids = [m.user_id for m in remaining_members]
        for uid in remaining_ids:
            await manager.send_to_user(
                uid, {"type": "message.new", "message": serialize_message(sys_msg, uid, db)}
            )
            await manager.send_to_user(
                uid, {"type": "conversation.upsert", "conversation": serialize_conversation(conv, uid, db)}
            )

    await manager.send_to_user(
        user_id,
        {
            "type": "conversation.upsert",
            "conversation": None,
            "removed": True,
            "conversation_id": conversation_id,
        },
    )
    return {"ok": True}


@router.patch("/{conversation_id}/disappearing")
async def set_disappearing(
    conversation_id: int,
    payload: DisappearingUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_membership(db, conversation_id, user.id)
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    seconds = max(0, payload.disappearing_seconds)
    conv.disappearing_seconds = seconds
    setting = (
        db.query(DisappearingMessageSetting)
        .filter(DisappearingMessageSetting.conversation_id == conversation_id)
        .first()
    )
    if not setting:
        setting = DisappearingMessageSetting(
            conversation_id=conversation_id, duration_seconds=seconds, updated_by=user.id
        )
        db.add(setting)
    else:
        setting.duration_seconds = seconds
        setting.updated_by = user.id
    db.commit()

    label = "Off" if seconds == 0 else f"{seconds}s" if seconds < 60 else f"{seconds // 60}m" if seconds < 3600 else f"{seconds // 3600}h"
    sys_msg = create_message(
        db,
        conv,
        user.id,
        f"{user.display_name} set disappearing messages to {label}.",
        message_type="system",
    )
    for uid in _member_ids(db, conversation_id):
        await manager.send_to_user(
            uid, {"type": "message.new", "message": serialize_message(sys_msg, uid, db)}
        )
        await manager.send_to_user(
            uid, {"type": "conversation.upsert", "conversation": serialize_conversation(conv, uid, db)}
        )
    return serialize_conversation(conv, user.id, db)
