from datetime import timedelta

from sqlalchemy.orm import Session

from app.auth import hash_password
from app.models import (
    Contact,
    Conversation,
    ConversationMember,
    DisappearingMessageSetting,
    Message,
    MessageReaction,
    MessageReceipt,
    User,
    UserSettings,
    utcnow,
)
from app.services import get_or_create_direct

DEMO_PASSWORD = "password123"

SEED_USERS = [
    # Primary & Indian Contacts
    {
        "username": "alice",
        "phone": "+15550000001",
        "display_name": "Alice Chen",
        "avatar_color": "#2C6BED",
        "about": "Product Lead · San Francisco",
    },
    {
        "username": "satyam",
        "phone": "+917015683316",
        "display_name": "Satyam Sharma",
        "avatar_color": "#4F6DF5",
        "about": "Full-stack Engineer · India",
    },
    {
        "username": "raghav",
        "phone": "+919811223344",
        "display_name": "Raghav Verma",
        "avatar_color": "#5C85B8",
        "about": "Always shipping code · Bengaluru",
    },
    {
        "username": "ananya",
        "phone": "+919820445566",
        "display_name": "Ananya Iyer",
        "avatar_color": "#7B61FF",
        "about": "Product Designer · Mumbai",
    },
    {
        "username": "priya",
        "phone": "+919900112233",
        "display_name": "Priya Nair",
        "avatar_color": "#0EA5A4",
        "about": "Systems & Cloud · Hyderabad",
    },
    {
        "username": "arjun",
        "phone": "+919876543210",
        "display_name": "Arjun Mehta",
        "avatar_color": "#D97706",
        "about": "Mobile & WebSockets · Delhi",
    },
    # Foreign / International Contacts
    {
        "username": "bob",
        "phone": "+15550000002",
        "display_name": "Bob Martinez",
        "avatar_color": "#C73939",
        "about": "Coffee first · Austin, TX",
    },
    {
        "username": "charlie",
        "phone": "+447700900123",
        "display_name": "Charlie Nguyen",
        "avatar_color": "#3A9A4A",
        "about": "UI/UX Specialist · London, UK",
    },
    {
        "username": "david",
        "phone": "+15550000004",
        "display_name": "David Patel",
        "avatar_color": "#C79339",
        "about": "Backend & SQLite · Toronto, CA",
    },
    {
        "username": "elena",
        "phone": "+4915123456789",
        "display_name": "Elena Rostova",
        "avatar_color": "#9B59B6",
        "about": "Security Engineer · Berlin, DE",
    },
    {
        "username": "kenji",
        "phone": "+819012345678",
        "display_name": "Kenji Sato",
        "avatar_color": "#E67E22",
        "about": "Realtime Infra · Tokyo, JP",
    },
    {
        "username": "muskan",
        "phone": "+919871234560",
        "display_name": "Muskan",
        "avatar_color": "#E05297",
        "about": "Always online ✨",
    },
    {
        "username": "vikram",
        "phone": "+919899112244",
        "display_name": "Vikram Singh",
        "avatar_color": "#64748B",
        "about": "Hey there! I am using Signal.",
    },
    {
        "username": "eve",
        "phone": "+15550000005",
        "display_name": "Eve Okonkwo",
        "avatar_color": "#1ABC9C",
        "about": "Privacy Researcher · Lagos",
    },
]


def _ensure_contact(db: Session, owner_id: int, contact_id: int) -> None:
    if owner_id == contact_id:
        return
    exists = (
        db.query(Contact)
        .filter(Contact.owner_id == owner_id, Contact.contact_id == contact_id)
        .first()
    )
    if not exists:
        db.add(Contact(owner_id=owner_id, contact_id=contact_id))
        db.flush()


def _add_seed_message(
    db: Session,
    conv: Conversation,
    sender: User,
    body: str,
    minutes_ago: int,
    read: bool = True,
    msg_type: str = "text",
    reply_to_id: int | None = None,
) -> Message:
    now = utcnow()
    msg = Message(
        conversation_id=conv.id,
        sender_id=sender.id,
        body=body,
        message_type=msg_type,
        reply_to_id=reply_to_id,
        created_at=now - timedelta(minutes=minutes_ago),
    )
    db.add(msg)
    db.flush()
    for member in db.query(ConversationMember).filter(ConversationMember.conversation_id == conv.id):
        if member.user_id == sender.id:
            continue
        db.add(
            MessageReceipt(
                message_id=msg.id,
                user_id=member.user_id,
                delivered_at=now - timedelta(minutes=max(minutes_ago - 1, 0)),
                read_at=(now - timedelta(minutes=max(minutes_ago - 2, 0))) if read else None,
            )
        )
    return msg


def seed_if_empty(db: Session) -> None:
    demo_hash = hash_password(DEMO_PASSWORD)
    users_by_name: dict[str, User] = {}

    for idx, row in enumerate(SEED_USERS):
        existing = db.query(User).filter(User.username == row["username"]).first()
        if not existing:
            phone_taken = db.query(User).filter(User.phone == row["phone"]).first()
            fallback_phone = f"+155500000{20 + idx}" if phone_taken else row["phone"]
            user = User(
                username=row["username"],
                phone=fallback_phone,
                display_name=row["display_name"],
                avatar_color=row["avatar_color"],
                about=row["about"],
                password_hash=demo_hash,
                last_seen=utcnow() - timedelta(minutes=3 + idx * 4),
            )
            db.add(user)
            db.flush()
            db.add(UserSettings(user_id=user.id, theme="light"))
            users_by_name[row["username"]] = user
        else:
            if not existing.password_hash:
                existing.password_hash = demo_hash
            if not db.query(UserSettings).filter(UserSettings.user_id == existing.id).first():
                db.add(UserSettings(user_id=existing.id, theme="light"))
            users_by_name[row["username"]] = existing

    db.commit()
    for u in users_by_name.values():
        db.refresh(u)

    alice = users_by_name["alice"]
    satyam = users_by_name["satyam"]
    raghav = users_by_name["raghav"]
    ananya = users_by_name["ananya"]
    priya = users_by_name["priya"]
    arjun = users_by_name["arjun"]
    bob = users_by_name["bob"]
    charlie = users_by_name["charlie"]
    david = users_by_name["david"]
    elena = users_by_name["elena"]
    kenji = users_by_name["kenji"]
    muskan = users_by_name["muskan"]
    vikram = users_by_name["vikram"]
    eve = users_by_name["eve"]

    # Ensure Muskan is in contacts and has a direct chat with every seeded user
    from app.bot import ensure_muskan_for_user

    for u in db.query(User).all():
        if u.username not in ("muskan", "vikram"):
            ensure_muskan_for_user(db, u)

    all_others_for_alice = [satyam, raghav, ananya, priya, arjun, bob, charlie, david, elena, kenji, muskan, eve]
    for u in all_others_for_alice:
        _ensure_contact(db, alice.id, u.id)
        _ensure_contact(db, u.id, alice.id)

    all_others_for_satyam = [raghav, ananya, priya, arjun, alice, bob, charlie, david, elena, kenji, muskan, eve]
    for u in all_others_for_satyam:
        _ensure_contact(db, satyam.id, u.id)
        _ensure_contact(db, u.id, satyam.id)

    # Ensure Vikram's pending message request for Satyam and Alice
    for target_user in [satyam, alice]:
        req_conv = get_or_create_direct(db, vikram.id, target_user.id)
        target_member = (
            db.query(ConversationMember)
            .filter(ConversationMember.conversation_id == req_conv.id, ConversationMember.user_id == target_user.id)
            .first()
        )
        if db.query(Message).filter(Message.conversation_id == req_conv.id).count() == 0:
            if target_member:
                target_member.request_status = "pending"
            _add_seed_message(db, req_conv, vikram, "Hann bol, free hai kya?", 3, read=False)

    _ensure_contact(db, bob.id, charlie.id)
    _ensure_contact(db, bob.id, david.id)
    _ensure_contact(db, raghav.id, ananya.id)
    db.commit()

    now = utcnow()

    # Note to Self for Alice & Satyam
    n_alice = get_or_create_direct(db, alice.id, alice.id)
    if db.query(Message).filter(Message.conversation_id == n_alice.id).count() == 0:
        _add_seed_message(db, n_alice, alice, "Remember to test real-time WebSocket receipts and disappearing timers.", 90)

    n_satyam = get_or_create_direct(db, satyam.id, satyam.id)
    if db.query(Message).filter(Message.conversation_id == n_satyam.id).count() == 0:
        _add_seed_message(db, n_satyam, satyam, "Scaler assignment checklist: WebSockets, SQLite schema, Light/Dark theme, Groups.", 75)

    # Satyam <-> Raghav
    c_sr = get_or_create_direct(db, satyam.id, raghav.id)
    if db.query(Message).filter(Message.conversation_id == c_sr.id).count() == 0:
        _add_seed_message(db, c_sr, raghav, "Hann bol, assignment ready ho gaya?", 65)
        _add_seed_message(db, c_sr, satyam, "Haan almost done, UI bilkul Signal Desktop jaisa bana raha hu.", 52)
        _add_seed_message(db, c_sr, raghav, "Badhiya! Reactions aur reply-to preview bhi check kar lena.", 18)
        m_sr = _add_seed_message(db, c_sr, raghav, "Puchta hu bakio se group call ke liye.", 4, read=False)
        db.add(MessageReaction(message_id=m_sr.id, user_id=satyam.id, emoji="👍"))

    # Satyam <-> Ananya
    c_sa = get_or_create_direct(db, satyam.id, ananya.id)
    if db.query(Message).filter(Message.conversation_id == c_sa.id).count() == 0:
        _add_seed_message(db, c_sa, ananya, "Just reviewed the light theme bubbles — looks super clean!", 140)
        _add_seed_message(db, c_sa, satyam, "Thanks Ananya! Added dark mode and responsive mobile views too.", 110)

    # Satyam <-> Kenji (International)
    c_sk = get_or_create_direct(db, satyam.id, kenji.id)
    if db.query(Message).filter(Message.conversation_id == c_sk.id).count() == 0:
        _add_seed_message(db, c_sk, kenji, "WebSocket reconnection and delivery ticks look solid from Tokyo.", 210)
        _add_seed_message(db, c_sk, satyam, "Awesome, let me know if latency spikes on group broadcasts.", 195)

    # Alice <-> Bob
    c_ab = get_or_create_direct(db, alice.id, bob.id)
    if db.query(Message).filter(Message.conversation_id == c_ab.id).count() == 0:
        m1 = _add_seed_message(db, c_ab, bob, "Hey Alice — did you get the assignment brief?", 240)
        _add_seed_message(db, c_ab, alice, "Yep! Matching Signal Desktop's exact UI and real-time workflows.", 200)
        _add_seed_message(db, c_ab, bob, "Need a second pair of eyes on the WebSocket layer?", 90, reply_to_id=m1.id)
        _add_seed_message(db, c_ab, alice, "Receipts, typing indicators, and attachments are live now.", 40)
        m_last = _add_seed_message(db, c_ab, bob, "Awesome. Ping me when you test multi-user chat!", 5, read=False)
        db.add(MessageReaction(message_id=m_last.id, user_id=alice.id, emoji="👍"))

    # Alice <-> Raghav (Indian contact)
    c_ar = get_or_create_direct(db, alice.id, raghav.id)
    if db.query(Message).filter(Message.conversation_id == c_ar.id).count() == 0:
        _add_seed_message(db, c_ar, raghav, "Hey Alice, pushed the Indian + international contact directory.", 130)
        _add_seed_message(db, c_ar, alice, "Looks great! Checking the mobile layout now.", 35, read=False)

    # Alice <-> Charlie (UK contact)
    c_ac = get_or_create_direct(db, alice.id, charlie.id)
    if db.query(Message).filter(Message.conversation_id == c_ac.id).count() == 0:
        _add_seed_message(db, c_ac, charlie, "Left rail + search + clean Signal Desktop bubbles are ready.", 180)
        _add_seed_message(db, c_ac, alice, "Matching both light and dark themes cleanly.", 50)
        _add_seed_message(db, c_ac, charlie, "Check out the unread filter button and message context menu!", 12, read=False)

    # Alice <-> David (CA contact)
    c_ad = get_or_create_direct(db, alice.id, david.id)
    if db.query(Message).filter(Message.conversation_id == c_ad.id).count() == 0:
        _add_seed_message(db, c_ad, david, "SQLite schema has users, sessions, contacts, receipts, attachments, and settings.", 300)
        _add_seed_message(db, c_ad, alice, "Great — disappearing messages and persistence are all tested.", 20)

    # Alice <-> Elena (Germany contact)
    c_ael = get_or_create_direct(db, alice.id, elena.id)
    if db.query(Message).filter(Message.conversation_id == c_ael.id).count() == 0:
        _add_seed_message(db, c_ael, elena, "Verified MIME checks and member-only attachment downloads from Berlin.", 420)
        _add_seed_message(db, c_ael, alice, "Thanks Elena!", 400)

    # Alice <-> Eve
    c_ae = get_or_create_direct(db, alice.id, eve.id)
    if db.query(Message).filter(Message.conversation_id == c_ae.id).count() == 0:
        _add_seed_message(db, c_ae, eve, "Encryption can be simulated — just label it clearly in the UI.", 600)
        _add_seed_message(db, c_ae, alice, "Agreed. Simulated E2EE is clearly noted in the safety card and README.", 580)

    # Group 1: Project Nightingale
    group1 = (
        db.query(Conversation)
        .filter(Conversation.type == "group", Conversation.name == "Project Nightingale")
        .first()
    )
    if not group1:
        group1 = Conversation(
            type="group",
            name="Project Nightingale",
            description="Core engineering channel for our Signal Desktop clone.",
            created_by=alice.id,
            avatar_color="#2C6BED",
        )
        db.add(group1)
        db.flush()
        for u, role in [
            (alice, "admin"),
            (satyam, "admin"),
            (bob, "member"),
            (charlie, "member"),
            (david, "member"),
            (raghav, "member"),
        ]:
            db.add(
                ConversationMember(
                    conversation_id=group1.id,
                    user_id=u.id,
                    role=role,
                    last_read_at=now - timedelta(minutes=8),
                )
            )
        db.add(DisappearingMessageSetting(conversation_id=group1.id, duration_seconds=0, updated_by=alice.id))
        db.commit()
        _add_seed_message(db, group1, alice, "Alice Chen created the group.", 400, msg_type="system")
        _add_seed_message(db, group1, alice, "Welcome team — this is our standup thread for the Signal clone.", 390)
        _add_seed_message(db, group1, bob, "I'll own real-time WebSockets, receipts, and presence.", 380)
        _add_seed_message(db, group1, satyam, "Added Indian + international contacts and full Signal settings UI.", 200)
        _add_seed_message(db, group1, david, "Schema + seed is ready. Demo OTP is 123456 (password: password123).", 30)
    else:
        # Ensure satyam and raghav are members of group1 on upgraded DBs
        for u, role in [(satyam, "admin"), (raghav, "member")]:
            if not (
                db.query(ConversationMember)
                .filter(ConversationMember.conversation_id == group1.id, ConversationMember.user_id == u.id)
                .first()
            ):
                db.add(ConversationMember(conversation_id=group1.id, user_id=u.id, role=role))

    # Group 2: Design & Security Review
    group2 = (
        db.query(Conversation)
        .filter(Conversation.type == "group", Conversation.name == "Design & Security Review")
        .first()
    )
    if not group2:
        group2 = Conversation(
            type="group",
            name="Design & Security Review",
            description="UI/UX walkthroughs, attachment validation, and QA checks.",
            created_by=charlie.id,
            avatar_color="#3A9A4A",
        )
        db.add(group2)
        db.flush()
        for u, role in [
            (charlie, "admin"),
            (alice, "admin"),
            (satyam, "admin"),
            (ananya, "member"),
            (eve, "member"),
            (elena, "member"),
        ]:
            db.add(
                ConversationMember(
                    conversation_id=group2.id,
                    user_id=u.id,
                    role=role,
                    last_read_at=now - timedelta(minutes=120),
                )
            )
        db.add(DisappearingMessageSetting(conversation_id=group2.id, duration_seconds=0, updated_by=charlie.id))
        db.commit()
        _add_seed_message(db, group2, charlie, "Charlie Nguyen created the group.", 260, msg_type="system")
        _add_seed_message(db, group2, ananya, "Dropped the Signal Desktop light theme and reaction bar specs.", 250)
        m_eve = _add_seed_message(db, group2, eve, "Verified attachment MIME checks and auth guards on downloads.", 100, read=False)
        db.add(MessageReaction(message_id=m_eve.id, user_id=charlie.id, emoji="🔥"))

    # Group 3: Global Standup (India + Global)
    group3 = (
        db.query(Conversation)
        .filter(Conversation.type == "group", Conversation.name == "Global Engineering Sync")
        .first()
    )
    if not group3:
        group3 = Conversation(
            type="group",
            name="Global Engineering Sync",
            description="India, US, UK, Germany, and Japan engineering sync.",
            created_by=satyam.id,
            avatar_color="#7B61FF",
        )
        db.add(group3)
        db.flush()
        for u, role in [
            (satyam, "admin"),
            (priya, "member"),
            (arjun, "member"),
            (kenji, "member"),
            (elena, "member"),
            (alice, "member"),
        ]:
            db.add(
                ConversationMember(
                    conversation_id=group3.id,
                    user_id=u.id,
                    role=role,
                    last_read_at=now - timedelta(minutes=60),
                )
            )
        db.add(DisappearingMessageSetting(conversation_id=group3.id, duration_seconds=0, updated_by=satyam.id))
        db.commit()
        _add_seed_message(db, group3, satyam, "Satyam Sharma created the group.", 150, msg_type="system")
        _add_seed_message(db, group3, priya, "Deployment configs for Vercel & Render persistent disks are updated.", 140)
        _add_seed_message(db, group3, kenji, "All 7 backend integration tests passing cleanly!", 25, read=False)

    db.commit()
