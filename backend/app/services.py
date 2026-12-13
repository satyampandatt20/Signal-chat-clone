from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload

from app.models import (
    Attachment,
    BlockedUser,
    Contact,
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


def _iso(dt) -> str | None:
    if dt is None:
        return None
    return dt.isoformat() + "Z"


def user_public(user: User) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "phone": user.phone,
        "display_name": user.display_name,
        "avatar_color": user.avatar_color,
        "avatar_url": user.avatar_url,
        "about": user.about,
        "last_seen": _iso(user.last_seen),
        "online": manager.is_online(user.id),
    }


def serialize_settings(settings: UserSettings) -> dict:
    return {
        "theme": settings.theme,
        "notifications_enabled": settings.notifications_enabled,
        "sound_enabled": settings.sound_enabled,
        "message_preview": settings.message_preview,
        "read_receipts_enabled": settings.read_receipts_enabled,
        "typing_indicators_enabled": settings.typing_indicators_enabled,
        "enter_to_send": settings.enter_to_send,
        "default_disappearing_seconds": settings.default_disappearing_seconds,
        "auto_download_photos": bool(settings.auto_download_photos),
        "auto_download_videos": bool(settings.auto_download_videos),
        "auto_download_audio": bool(settings.auto_download_audio),
        "auto_download_documents": bool(settings.auto_download_documents),
        "media_quality": settings.media_quality or "standard",
    }


def serialize_attachment(att: Attachment | None) -> dict | None:
    if not att:
        return None
    return {
        "id": att.id,
        "original_filename": att.original_filename,
        "content_type": att.content_type,
        "file_size": att.file_size,
        "is_image": att.is_image,
        "url": f"/api/attachments/{att.id}",
    }


def message_status(message: Message, viewer_id: int) -> str:
    if message.sender_id != viewer_id:
        return "received"
    receipts = [r for r in message.receipts if r.user_id != viewer_id]
    if not receipts:
        return "sent"
    if all(r.read_at for r in receipts):
        return "read"
    if any(r.delivered_at for r in receipts):
        return "delivered"
    return "sent"


def serialize_message(message: Message, viewer_id: int, db: Session) -> dict:
    reactions: dict[str, list[int]] = {}
    for reaction in message.reactions:
        reactions.setdefault(reaction.emoji, []).append(reaction.user_id)

    sender = db.query(User).filter(User.id == message.sender_id).first()

    reply_preview = None
    if message.reply_to_id and not message.deleted_at:
        original = db.query(Message).filter(Message.id == message.reply_to_id).first()
        if original:
            orig_sender = db.query(User).filter(User.id == original.sender_id).first()
            if original.deleted_at:
                preview_body = "This message was deleted"
            elif original.message_type == "image":
                preview_body = original.body[:120] if original.body else "Photo"
            elif original.message_type == "file":
                preview_body = original.body[:120] if original.body else "Attachment"
            else:
                preview_body = original.body[:120]
            reply_preview = {
                "id": original.id,
                "body": preview_body,
                "sender_name": orig_sender.display_name if orig_sender else "Unknown",
            }

    att = message.attachment if hasattr(message, "attachment") else None
    if att is None and message.attachment_id:
        att = db.query(Attachment).filter(Attachment.id == message.attachment_id).first()

    return {
        "id": message.id,
        "conversation_id": message.conversation_id,
        "sender_id": message.sender_id,
        "sender_name": sender.display_name if sender else None,
        "body": "" if message.deleted_at else message.body,
        "message_type": message.message_type,
        "image_data": None if message.deleted_at else message.image_data,
        "attachment_id": None if message.deleted_at else message.attachment_id,
        "attachment": None if message.deleted_at else serialize_attachment(att),
        "reply_to_id": message.reply_to_id,
        "edited_at": _iso(message.edited_at),
        "deleted_at": _iso(message.deleted_at),
        "created_at": _iso(message.created_at),
        "expires_at": _iso(message.expires_at),
        "status": message_status(message, viewer_id),
        "reactions": [{"emoji": emoji, "user_ids": ids} for emoji, ids in reactions.items()],
        "reply_preview": reply_preview,
    }


def conversation_title(conversation: Conversation, viewer_id: int) -> str:
    if conversation.type == "group":
        return conversation.name or "Group"
    other = next((m.user for m in conversation.members if m.user_id != viewer_id), None)
    return other.display_name if other else "Note to Self"


def serialize_conversation(conversation: Conversation, viewer_id: int, db: Session) -> dict:
    purge_expired(db, conversation_id=conversation.id)
    members = (
        db.query(ConversationMember)
        .options(joinedload(ConversationMember.user))
        .filter(ConversationMember.conversation_id == conversation.id)
        .all()
    )
    last = (
        db.query(Message)
        .options(
            joinedload(Message.receipts),
            joinedload(Message.reactions),
            joinedload(Message.attachment),
        )
        .filter(Message.conversation_id == conversation.id)
        .order_by(Message.created_at.desc(), Message.id.desc())
        .first()
    )
    me = next((m for m in members if m.user_id == viewer_id), None)
    unread = 0
    if me:
        q = db.query(Message).filter(
            Message.conversation_id == conversation.id,
            Message.sender_id != viewer_id,
            Message.deleted_at.is_(None),
        )
        if me.last_read_at:
            q = q.filter(Message.created_at > me.last_read_at)
        unread = q.count()
    other = next((m.user for m in members if m.user_id != viewer_id), None)

    nickname = None
    blocked_by_me = False
    common_groups: list[dict] = []
    if conversation.type == "direct" and other:
        contact_row = (
            db.query(Contact)
            .filter(Contact.owner_id == viewer_id, Contact.contact_id == other.id)
            .first()
        )
        if contact_row and contact_row.nickname:
            nickname = contact_row.nickname
        blocked_by_me = (
            db.query(BlockedUser)
            .filter(BlockedUser.owner_id == viewer_id, BlockedUser.blocked_user_id == other.id)
            .first()
            is not None
        )
        viewer_group_ids = {
            m.conversation_id
            for m in db.query(ConversationMember).filter(ConversationMember.user_id == viewer_id)
        }
        other_group_ids = {
            m.conversation_id
            for m in db.query(ConversationMember).filter(ConversationMember.user_id == other.id)
        }
        shared_ids = viewer_group_ids & other_group_ids
        if shared_ids:
            shared_groups = (
                db.query(Conversation)
                .filter(Conversation.id.in_(shared_ids), Conversation.type == "group")
                .all()
            )
            common_groups = [
                {"id": g.id, "title": g.name or "Group", "avatar_color": g.avatar_color}
                for g in shared_groups
            ]

    subtitle = None
    if conversation.type == "direct" and other:
        subtitle = (
            "Message Request"
            if (me and me.request_status == "pending")
            else (
                "Online"
                if manager.is_online(other.id)
                else f"Last seen {other.last_seen.strftime('%b %d, %H:%M')}"
            )
        )
    elif conversation.type == "direct" and not other:
        subtitle = "Official chat"
    elif conversation.type == "group":
        subtitle = f"{len(members)} members"

    title = nickname or conversation_title(conversation, viewer_id)

    return {
        "id": conversation.id,
        "type": conversation.type,
        "name": conversation.name,
        "description": conversation.description or "",
        "avatar_color": (
            conversation.avatar_color
            if conversation.type == "group"
            else (other.avatar_color if other else "#D8C9A8")
        ),
        "avatar_url": (
            conversation.avatar_url
            if conversation.type == "group"
            else (other.avatar_url if other else None)
        ),
        "created_by": conversation.created_by,
        "disappearing_seconds": conversation.disappearing_seconds,
        "group_link_enabled": bool(conversation.group_link_enabled),
        "group_link_token": conversation.group_link_token if conversation.group_link_enabled else None,
        "permissions_mode": conversation.permissions_mode or "all_members",
        "is_ended": bool(conversation.is_ended),
        "members": [
            {
                "user": user_public(m.user),
                "role": m.role,
                "request_status": m.request_status or "accepted",
                "last_read_at": _iso(m.last_read_at),
                "is_archived": bool(m.is_archived),
                "is_muted": bool(m.is_muted),
                "is_pinned": bool(m.is_pinned),
            }
            for m in members
        ],
        "last_message": serialize_message(last, viewer_id, db) if last else None,
        "unread_count": unread,
        "request_status": (me.request_status or "accepted") if me else "accepted",
        "is_blocked": blocked_by_me,
        "nickname": nickname,
        "common_groups": common_groups,
        "is_archived": bool(me.is_archived) if me else False,
        "is_muted": bool(me.is_muted) if me else False,
        "is_pinned": bool(me.is_pinned) if me else False,
        "title": title,
        "subtitle": subtitle,
    }


def ensure_membership(db: Session, conversation_id: int, user_id: int) -> ConversationMember:
    member = (
        db.query(ConversationMember)
        .filter(
            ConversationMember.conversation_id == conversation_id,
            ConversationMember.user_id == user_id,
        )
        .first()
    )
    if not member:
        raise HTTPException(status_code=403, detail="Not a member of this conversation")
    return member


def get_or_create_direct(db: Session, a: int, b: int) -> Conversation:
    if a == b:
        # Note to Self: direct conversation with exactly 1 member (a)
        candidate_ids = [
            m.conversation_id
            for m in db.query(ConversationMember).filter(ConversationMember.user_id == a)
        ]
        for cid in candidate_ids:
            conv = db.query(Conversation).filter(Conversation.id == cid, Conversation.type == "direct").first()
            if conv and len(conv.members) == 1:
                return conv
        conv = Conversation(type="direct", created_by=a, avatar_color="#D8C9A8")
        db.add(conv)
        db.flush()
        db.add(ConversationMember(conversation_id=conv.id, user_id=a, role="admin"))
        db.add(DisappearingMessageSetting(conversation_id=conv.id, duration_seconds=0, updated_by=a))
        db.commit()
        db.refresh(conv)
        return conv

    members_a = db.query(ConversationMember.conversation_id).filter(ConversationMember.user_id == a)
    members_b = db.query(ConversationMember.conversation_id).filter(ConversationMember.user_id == b)
    shared = (
        db.query(Conversation)
        .filter(
            Conversation.type == "direct",
            Conversation.id.in_(members_a),
            Conversation.id.in_(members_b),
        )
        .first()
    )
    if shared:
        return shared
    conv = Conversation(type="direct", created_by=a, avatar_color="#2C6BED")
    db.add(conv)
    db.flush()
    db.add_all(
        [
            ConversationMember(conversation_id=conv.id, user_id=a, role="admin"),
            ConversationMember(conversation_id=conv.id, user_id=b, role="admin"),
        ]
    )
    db.add(
        DisappearingMessageSetting(
            conversation_id=conv.id,
            duration_seconds=0,
            updated_by=a,
        )
    )
    db.commit()
    db.refresh(conv)
    return conv


def create_message(
    db: Session,
    conversation: Conversation,
    sender_id: int,
    body: str,
    message_type: str = "text",
    image_data: str | None = None,
    attachment_id: int | None = None,
    reply_to_id: int | None = None,
) -> Message:
    now = utcnow()
    expires_at = None
    if conversation.disappearing_seconds:
        expires_at = now + timedelta(seconds=conversation.disappearing_seconds)
    msg = Message(
        conversation_id=conversation.id,
        sender_id=sender_id,
        body=body,
        message_type=message_type,
        image_data=image_data,
        attachment_id=attachment_id,
        reply_to_id=reply_to_id,
        expires_at=expires_at,
        created_at=now,
    )
    db.add(msg)
    conversation.updated_at = now
    db.flush()

    members = (
        db.query(ConversationMember)
        .filter(ConversationMember.conversation_id == conversation.id)
        .all()
    )
    for m in members:
        if m.user_id == sender_id:
            # Sender has already read their own message
            m.last_read_at = now
            continue
        # Unarchive on incoming activity (classic Signal behavior)
        if m.is_archived:
            m.is_archived = False
        delivered_at = now if manager.is_online(m.user_id) else None
        db.add(
            MessageReceipt(
                message_id=msg.id,
                user_id=m.user_id,
                delivered_at=delivered_at,
            )
        )
    db.commit()
    db.refresh(msg)
    return msg


def purge_expired(db: Session, conversation_id: int | None = None) -> list[int]:
    now = utcnow()
    q = db.query(Message).filter(Message.expires_at.isnot(None), Message.expires_at <= now)
    if conversation_id is not None:
        q = q.filter(Message.conversation_id == conversation_id)
    expired = q.all()
    if not expired:
        return []
    expired_ids = [m.id for m in expired]
    for m in expired:
        db.delete(m)
    db.commit()
    return expired_ids
