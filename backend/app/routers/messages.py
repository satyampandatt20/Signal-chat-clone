import asyncio

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.bot import trigger_muskan_auto_reply
from app.database import get_db
from app.models import (
    Attachment,
    BlockedUser,
    Conversation,
    ConversationMember,
    Message,
    MessageReaction,
    MessageReceipt,
    User,
    utcnow,
)
from app.realtime import manager
from app.schemas import MessageCreate, MessageUpdate, ReactionCreate, ReceiptUpdate
from app.services import (
    create_message,
    ensure_membership,
    purge_expired,
    serialize_conversation,
    serialize_message,
)

router = APIRouter(tags=["messages"])


def _member_ids(db: Session, conversation_id: int) -> list[int]:
    return [
        m.user_id
        for m in db.query(ConversationMember).filter(ConversationMember.conversation_id == conversation_id)
    ]


@router.get("/conversations/{conversation_id}/messages")
async def list_messages(
    conversation_id: int,
    limit: int = Query(default=60, ge=1, le=200),
    before_id: int | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_membership(db, conversation_id, user.id)
    expired_ids = purge_expired(db, conversation_id=conversation_id)
    if expired_ids:
        for uid in _member_ids(db, conversation_id):
            await manager.send_to_user(
                uid,
                {
                    "type": "message.expired",
                    "conversation_id": conversation_id,
                    "message_ids": expired_ids,
                },
            )

    q = (
        db.query(Message)
        .options(
            joinedload(Message.receipts),
            joinedload(Message.reactions),
            joinedload(Message.attachment),
        )
        .filter(Message.conversation_id == conversation_id)
    )
    if before_id is not None:
        q = q.filter(Message.id < before_id)

    rows_desc = q.order_by(Message.id.desc()).limit(limit + 1).all()
    has_more = len(rows_desc) > limit
    page = list(reversed(rows_desc[:limit]))
    next_cursor = page[0].id if has_more and page else None

    return {
        "messages": [serialize_message(m, user.id, db) for m in page],
        "has_more": has_more,
        "next_cursor": next_cursor,
    }


@router.post("/conversations/{conversation_id}/messages")
async def send_message(
    conversation_id: int,
    payload: MessageCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    member = ensure_membership(db, conversation_id, user.id)
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if conv.is_ended:
        raise HTTPException(status_code=403, detail="This group has ended")

    if conv.type == "direct":
        other_member = (
            db.query(ConversationMember)
            .filter(ConversationMember.conversation_id == conversation_id, ConversationMember.user_id != user.id)
            .first()
        )
        if other_member:
            blocked = (
                db.query(BlockedUser)
                .filter(
                    ((BlockedUser.owner_id == user.id) & (BlockedUser.blocked_user_id == other_member.user_id))
                    | ((BlockedUser.owner_id == other_member.user_id) & (BlockedUser.blocked_user_id == user.id))
                )
                .first()
            )
            if blocked:
                raise HTTPException(status_code=403, detail="Messaging is blocked for this user")

    if member.request_status == "pending":
        member.request_status = "accepted"

    if payload.message_type not in ("text", "image", "file"):
        raise HTTPException(status_code=400, detail="Unsupported message_type")

    if payload.message_type == "text" and not payload.body.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    if payload.attachment_id is not None:
        att = db.query(Attachment).filter(Attachment.id == payload.attachment_id).first()
        if not att or att.conversation_id != conversation_id:
            raise HTTPException(status_code=400, detail="Invalid attachment for this conversation")

    if payload.reply_to_id is not None:
        ref = (
            db.query(Message)
            .filter(Message.id == payload.reply_to_id, Message.conversation_id == conversation_id)
            .first()
        )
        if not ref:
            raise HTTPException(status_code=400, detail="Reply target message not found")

    msg = create_message(
        db,
        conv,
        user.id,
        payload.body.strip() if payload.body else "",
        payload.message_type,
        payload.image_data,
        payload.attachment_id,
        payload.reply_to_id,
    )
    msg = (
        db.query(Message)
        .options(
            joinedload(Message.receipts),
            joinedload(Message.reactions),
            joinedload(Message.attachment),
        )
        .filter(Message.id == msg.id)
        .first()
    )
    for uid in _member_ids(db, conversation_id):
        await manager.send_to_user(uid, {"type": "message.new", "message": serialize_message(msg, uid, db)})
        await manager.send_to_user(
            uid, {"type": "conversation.upsert", "conversation": serialize_conversation(conv, uid, db)}
        )

    # Trigger automated reply ONLY when talking 1-on-1 with Muskan
    if conv.type == "direct" and payload.message_type == "text" and user.username != "muskan":
        other_member = (
            db.query(ConversationMember)
            .filter(ConversationMember.conversation_id == conversation_id, ConversationMember.user_id != user.id)
            .first()
        )
        if other_member:
            other_user = db.query(User).filter(User.id == other_member.user_id).first()
            if other_user and other_user.username == "muskan":
                asyncio.create_task(
                    trigger_muskan_auto_reply(conversation_id, user.id, payload.body.strip())
                )

    return serialize_message(msg, user.id, db)


@router.patch("/messages/{message_id}")
async def edit_message(
    message_id: int,
    payload: MessageUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg = (
        db.query(Message)
        .options(
            joinedload(Message.receipts),
            joinedload(Message.reactions),
            joinedload(Message.attachment),
        )
        .filter(Message.id == message_id)
        .first()
    )
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    ensure_membership(db, msg.conversation_id, user.id)
    if msg.sender_id != user.id:
        raise HTTPException(status_code=403, detail="You can only edit your own messages")
    if msg.deleted_at:
        raise HTTPException(status_code=400, detail="Deleted messages cannot be edited")
    if msg.message_type == "system":
        raise HTTPException(status_code=400, detail="System messages cannot be edited")

    msg.body = payload.body
    msg.edited_at = utcnow()
    db.commit()
    db.refresh(msg)

    conv = db.query(Conversation).filter(Conversation.id == msg.conversation_id).first()
    for uid in _member_ids(db, msg.conversation_id):
        await manager.send_to_user(uid, {"type": "message.update", "message": serialize_message(msg, uid, db)})
        if conv:
            await manager.send_to_user(
                uid, {"type": "conversation.upsert", "conversation": serialize_conversation(conv, uid, db)}
            )
    return serialize_message(msg, user.id, db)


@router.delete("/messages/{message_id}")
async def delete_message(
    message_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg = (
        db.query(Message)
        .options(
            joinedload(Message.receipts),
            joinedload(Message.reactions),
            joinedload(Message.attachment),
        )
        .filter(Message.id == message_id)
        .first()
    )
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    ensure_membership(db, msg.conversation_id, user.id)
    if msg.sender_id != user.id:
        raise HTTPException(status_code=403, detail="You can only delete your own messages")
    if msg.message_type == "system":
        raise HTTPException(status_code=400, detail="System messages cannot be deleted")

    msg.deleted_at = utcnow()
    msg.body = ""
    msg.image_data = None
    msg.attachment_id = None
    db.commit()
    db.refresh(msg)

    conv = db.query(Conversation).filter(Conversation.id == msg.conversation_id).first()
    for uid in _member_ids(db, msg.conversation_id):
        await manager.send_to_user(uid, {"type": "message.update", "message": serialize_message(msg, uid, db)})
        if conv:
            await manager.send_to_user(
                uid, {"type": "conversation.upsert", "conversation": serialize_conversation(conv, uid, db)}
            )
    return serialize_message(msg, user.id, db)


@router.post("/messages/{message_id}/react")
async def react(
    message_id: int,
    payload: ReactionCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg = db.query(Message).filter(Message.id == message_id).first()
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    ensure_membership(db, msg.conversation_id, user.id)
    if msg.deleted_at:
        raise HTTPException(status_code=400, detail="Cannot react to a deleted message")

    existing = (
        db.query(MessageReaction)
        .filter(MessageReaction.message_id == message_id, MessageReaction.user_id == user.id)
        .first()
    )
    if existing and existing.emoji == payload.emoji:
        db.delete(existing)
    elif existing:
        existing.emoji = payload.emoji
    else:
        db.add(MessageReaction(message_id=message_id, user_id=user.id, emoji=payload.emoji))
    db.commit()
    msg = (
        db.query(Message)
        .options(
            joinedload(Message.reactions),
            joinedload(Message.receipts),
            joinedload(Message.attachment),
        )
        .filter(Message.id == message_id)
        .first()
    )
    for uid in _member_ids(db, msg.conversation_id):
        await manager.send_to_user(uid, {"type": "message.update", "message": serialize_message(msg, uid, db)})
    return serialize_message(msg, user.id, db)


@router.post("/messages/{message_id}/receipt")
async def update_receipt(
    message_id: int,
    payload: ReceiptUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg = db.query(Message).filter(Message.id == message_id).first()
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    ensure_membership(db, msg.conversation_id, user.id)
    receipt = (
        db.query(MessageReceipt)
        .filter(MessageReceipt.message_id == message_id, MessageReceipt.user_id == user.id)
        .first()
    )
    if not receipt:
        return {"ok": True}
    now = utcnow()
    if not receipt.delivered_at:
        receipt.delivered_at = now
    if payload.status == "read" and not receipt.read_at:
        receipt.read_at = now
    db.commit()

    await manager.send_to_user(
        msg.sender_id,
        {
            "type": "message.status",
            "message_id": msg.id,
            "conversation_id": msg.conversation_id,
            "status": "read" if receipt.read_at else "delivered",
        },
    )
    return {"ok": True}
