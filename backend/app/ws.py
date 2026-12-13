import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from app.auth import user_from_token
from app.database import SessionLocal
from app.models import ConversationMember, Message, MessageReceipt, User, UserSettings, utcnow
from app.realtime import manager

logger = logging.getLogger("signal_clone.ws")
router = APIRouter()


def _get_peer_ids(db: Session, user_id: int) -> set[int]:
    conv_ids = [
        m.conversation_id
        for m in db.query(ConversationMember).filter(ConversationMember.user_id == user_id)
    ]
    if not conv_ids:
        return set()
    peers = (
        db.query(ConversationMember)
        .filter(ConversationMember.conversation_id.in_(conv_ids))
        .all()
    )
    return {p.user_id for p in peers if p.user_id != user_id}


@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    token = websocket.query_params.get("token")
    db: Session = SessionLocal()
    user_id: int | None = None
    peer_ids: set[int] = set()
    try:
        user = user_from_token(db, token or "")
        if not user:
            await websocket.close(code=4401)
            return
        user_id = user.id
        user.last_seen = utcnow()
        db.commit()

        await manager.connect(user_id, websocket)
        peer_ids = _get_peer_ids(db, user_id)
        await manager.send_to_users(
            list(peer_ids),
            {"type": "presence", "user_id": user_id, "online": True, "last_seen": user.last_seen.isoformat() + "Z"},
        )

        # Mark any pending receipts for this user as delivered
        pending = (
            db.query(MessageReceipt)
            .filter(MessageReceipt.user_id == user_id, MessageReceipt.delivered_at.is_(None))
            .all()
        )
        now = utcnow()
        notified: list[tuple[int, int, int]] = []
        for receipt in pending:
            receipt.delivered_at = now
            msg = db.query(Message).filter(Message.id == receipt.message_id).first()
            if msg:
                notified.append((msg.sender_id, msg.id, msg.conversation_id))
        db.commit()

        for sender_id, msg_id, conv_id in notified:
            await manager.send_to_user(
                sender_id,
                {
                    "type": "message.status",
                    "message_id": msg_id,
                    "conversation_id": conv_id,
                    "status": "delivered",
                },
            )

        while True:
            data = await websocket.receive_json()
            event = data.get("type")
            if event == "typing":
                try:
                    conv_id = int(data.get("conversation_id"))
                except (TypeError, ValueError):
                    continue
                member = (
                    db.query(ConversationMember)
                    .filter(
                        ConversationMember.conversation_id == conv_id,
                        ConversationMember.user_id == user_id,
                    )
                    .first()
                )
                if not member:
                    continue
                settings = db.query(UserSettings).filter(UserSettings.user_id == user_id).first()
                if settings and not settings.typing_indicators_enabled:
                    continue
                is_typing = bool(data.get("typing"))
                if is_typing:
                    manager.typing[conv_id].add(user_id)
                else:
                    manager.typing[conv_id].discard(user_id)
                members = (
                    db.query(ConversationMember)
                    .filter(ConversationMember.conversation_id == conv_id)
                    .all()
                )
                await manager.send_to_users(
                    [m.user_id for m in members],
                    {
                        "type": "typing",
                        "conversation_id": conv_id,
                        "user_id": user_id,
                        "typing": is_typing,
                    },
                    exclude=user_id,
                )
            elif event == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.warning("WebSocket error for user_id=%s: %s", user_id, type(exc).__name__)
    finally:
        if user_id is not None:
            manager.disconnect(user_id, websocket)
            if not manager.is_online(user_id):
                user_row = db.query(User).filter(User.id == user_id).first()
                now = utcnow()
                if user_row:
                    user_row.last_seen = now
                    db.commit()
                peer_ids = _get_peer_ids(db, user_id)
                await manager.send_to_users(
                    list(peer_ids),
                    {
                        "type": "presence",
                        "user_id": user_id,
                        "online": False,
                        "last_seen": now.isoformat() + "Z",
                    },
                )
        db.close()
