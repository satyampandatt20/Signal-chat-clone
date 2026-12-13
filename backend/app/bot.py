import asyncio
import re

from sqlalchemy.orm import Session, joinedload

from app.database import SessionLocal
from app.models import Conversation, ConversationMember, Message, User
from app.realtime import manager
from app.services import create_message, serialize_conversation, serialize_message

MEET_RE = re.compile(r"\bmeet\s+me\s+at\b.*\b(am|pm)\b", re.IGNORECASE)


def generate_muskan_reply(body: str) -> str:
    text = body.strip().lower()
    clean = re.sub(r"[!?.]+$", "", text).strip()

    if clean in {"hello", "hi", "hii", "hiii", "hey", "helo", "hola"} or clean.startswith(("hello ", "hi ", "hey ")):
        return "Hii"
    if any(p in clean for p in ("whats up", "what's up", "whatsup", "wassup", "sup", "kya haal")):
        return "All good"
    if MEET_RE.search(text) or ("meet" in clean and ("am" in clean or "pm" in clean)):
        return "Done"
    if "how are you" in clean or "how r u" in clean:
        return "I am good! What about you?"
    if clean in {"bye", "good night", "gn", "see you"}:
        return "Bye, see you soon!"
    return "Got it!"


async def trigger_muskan_auto_reply(conversation_id: int, human_user_id: int, incoming_body: str) -> None:
    """If the recipient in a direct chat is Muskan, send a real-time persisted reply."""
    reply_text = generate_muskan_reply(incoming_body)
    try:
        await manager.send_to_user(
            human_user_id,
            {"type": "typing", "conversation_id": conversation_id, "user_id": None, "typing": False},
        )
    except Exception:
        pass

    with SessionLocal() as db:
        muskan = db.query(User).filter(User.username == "muskan").first()
        if not muskan or muskan.id == human_user_id:
            return
        conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
        if not conv or conv.type != "direct":
            return
        members = db.query(ConversationMember).filter(ConversationMember.conversation_id == conversation_id).all()
        if len(members) != 2 or not any(m.user_id == muskan.id for m in members):
            return

        muskan_id = muskan.id

    await manager.send_to_user(
        human_user_id,
        {"type": "typing", "conversation_id": conversation_id, "user_id": muskan_id, "typing": True},
    )
    await asyncio.sleep(0.55)

    with SessionLocal() as db:
        conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
        if not conv:
            return
        msg = create_message(db, conv, muskan_id, reply_text, message_type="text")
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
        serialized_msg = serialize_message(msg, human_user_id, db)
        serialized_conv = serialize_conversation(conv, human_user_id, db)

    await manager.send_to_user(
        human_user_id,
        {"type": "typing", "conversation_id": conversation_id, "user_id": muskan_id, "typing": False},
    )
    await manager.send_to_user(
        human_user_id,
        {"type": "message.new", "message": serialized_msg},
    )
    await manager.send_to_user(
        human_user_id,
        {"type": "conversation.upsert", "conversation": serialized_conv},
    )


def ensure_muskan_for_user(db: Session, user: User) -> None:
    """Ensure Muskan exists as a contact and direct chat for every user, plus one pending message request."""
    if user.username == "muskan":
        return
    from app.models import Contact
    from app.services import get_or_create_direct

    muskan = db.query(User).filter(User.username == "muskan").first()
    if muskan:
        if not db.query(Contact).filter(Contact.owner_id == user.id, Contact.contact_id == muskan.id).first():
            db.add(Contact(owner_id=user.id, contact_id=muskan.id))
            db.flush()

        conv = get_or_create_direct(db, user.id, muskan.id)
        if db.query(Message).filter(Message.conversation_id == conv.id).count() == 0:
            create_message(db, conv, muskan.id, "Hii! Say hello or whats up ✨", message_type="text")

    vikram = db.query(User).filter(User.username == "vikram").first()
    if vikram and vikram.id != user.id:
        req_conv = get_or_create_direct(db, vikram.id, user.id)
        my_member = (
            db.query(ConversationMember)
            .filter(ConversationMember.conversation_id == req_conv.id, ConversationMember.user_id == user.id)
            .first()
        )
        if db.query(Message).filter(Message.conversation_id == req_conv.id).count() == 0:
            if my_member:
                my_member.request_status = "pending"
            create_message(db, req_conv, vikram.id, "Hann bol, free hai kya?", message_type="text")
