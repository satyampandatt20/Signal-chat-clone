from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models import (
    Conversation,
    DisappearingMessageSetting,
    User,
    UserSettings,
)


def _existing_columns(engine: Engine, table_name: str) -> set[str]:
    with engine.connect() as conn:
        rows = conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
        return {row[1] for row in rows}


def _add_column_if_missing(engine: Engine, table: str, column: str, ddl_type: str) -> None:
    cols = _existing_columns(engine, table)
    if column not in cols:
        with engine.begin() as conn:
            conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl_type}"))


def _ensure_phone_nullable(engine: Engine) -> None:
    with engine.connect() as conn:
        rows = conn.execute(text("PRAGMA table_info(users)")).fetchall()
        phone_col = next((r for r in rows if r[1] == "phone"), None)
        if not phone_col or phone_col[3] == 0:
            return

    with engine.begin() as conn:
        conn.execute(text("PRAGMA foreign_keys=OFF"))
        conn.execute(
            text(
                """
                CREATE TABLE users_new (
                    id INTEGER NOT NULL PRIMARY KEY,
                    username VARCHAR(64) NOT NULL,
                    phone VARCHAR(32),
                    display_name VARCHAR(120) NOT NULL,
                    avatar_color VARCHAR(16) NOT NULL,
                    avatar_url VARCHAR(255),
                    about VARCHAR(280) NOT NULL,
                    password_hash VARCHAR(255),
                    last_seen DATETIME NOT NULL,
                    created_at DATETIME NOT NULL,
                    updated_at DATETIME
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO users_new (id, username, phone, display_name, avatar_color, avatar_url, about, password_hash, last_seen, created_at, updated_at)
                SELECT id, username, phone, display_name, avatar_color, avatar_url, about, password_hash, last_seen, created_at, updated_at FROM users
                """
            )
        )
        conn.execute(text("DROP TABLE users"))
        conn.execute(text("ALTER TABLE users_new RENAME TO users"))
        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)"))
        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_phone ON users (phone)"))
        conn.execute(text("PRAGMA foreign_keys=ON"))


def init_and_migrate_db(engine: Engine, session_factory: sessionmaker) -> None:
    """Create tables and run idempotent column/data migrations for SQLite."""
    Base.metadata.create_all(bind=engine)

    # Incremental column migrations for existing databases
    _add_column_if_missing(engine, "users", "avatar_url", "VARCHAR(255)")
    _add_column_if_missing(engine, "users", "password_hash", "VARCHAR(255)")
    _add_column_if_missing(engine, "users", "updated_at", "DATETIME")
    _ensure_phone_nullable(engine)

    _add_column_if_missing(engine, "sessions", "device_name", "VARCHAR(120) DEFAULT 'Signal Web'")
    _add_column_if_missing(engine, "sessions", "expires_at", "DATETIME")

    _add_column_if_missing(engine, "contacts", "nickname", "VARCHAR(120)")

    _add_column_if_missing(engine, "conversations", "description", "VARCHAR(500) DEFAULT ''")
    _add_column_if_missing(engine, "conversations", "avatar_url", "VARCHAR(255)")
    _add_column_if_missing(engine, "conversations", "updated_at", "DATETIME")
    _add_column_if_missing(engine, "conversations", "group_link_enabled", "BOOLEAN DEFAULT 0")
    _add_column_if_missing(engine, "conversations", "group_link_token", "VARCHAR(64)")
    _add_column_if_missing(engine, "conversations", "permissions_mode", "VARCHAR(32) DEFAULT 'all_members'")
    _add_column_if_missing(engine, "conversations", "is_ended", "BOOLEAN DEFAULT 0")

    _add_column_if_missing(engine, "conversation_members", "request_status", "VARCHAR(16) DEFAULT 'accepted'")
    _add_column_if_missing(engine, "conversation_members", "is_archived", "BOOLEAN DEFAULT 0")
    _add_column_if_missing(engine, "conversation_members", "is_muted", "BOOLEAN DEFAULT 0")
    _add_column_if_missing(engine, "conversation_members", "is_pinned", "BOOLEAN DEFAULT 0")

    _add_column_if_missing(engine, "messages", "attachment_id", "INTEGER")
    _add_column_if_missing(engine, "messages", "edited_at", "DATETIME")
    _add_column_if_missing(engine, "messages", "deleted_at", "DATETIME")

    _add_column_if_missing(engine, "user_settings", "auto_download_photos", "BOOLEAN DEFAULT 1")
    _add_column_if_missing(engine, "user_settings", "auto_download_videos", "BOOLEAN DEFAULT 1")
    _add_column_if_missing(engine, "user_settings", "auto_download_audio", "BOOLEAN DEFAULT 1")
    _add_column_if_missing(engine, "user_settings", "auto_download_documents", "BOOLEAN DEFAULT 1")
    _add_column_if_missing(engine, "user_settings", "media_quality", "VARCHAR(16) DEFAULT 'standard'")

    # Migrate legacy `reactions` rows into `message_reactions` if present
    inspector = inspect(engine)
    table_names = set(inspector.get_table_names())
    if "reactions" in table_names and "message_reactions" in table_names:
        with engine.begin() as conn:
            existing_count = conn.execute(text("SELECT COUNT(*) FROM message_reactions")).scalar() or 0
            if existing_count == 0:
                conn.execute(
                    text(
                        """
                        INSERT OR IGNORE INTO message_reactions (message_id, user_id, emoji, created_at)
                        SELECT message_id, user_id, emoji, created_at FROM reactions
                        """
                    )
                )

    # Ensure user_settings and disappearing_message_settings exist for all records
    with session_factory() as db:
        users_without_settings = (
            db.query(User)
            .outerjoin(UserSettings, UserSettings.user_id == User.id)
            .filter(UserSettings.id.is_(None))
            .all()
        )
        for u in users_without_settings:
            db.add(UserSettings(user_id=u.id))

        convs_without_disappearing = (
            db.query(Conversation)
            .outerjoin(
                DisappearingMessageSetting,
                DisappearingMessageSetting.conversation_id == Conversation.id,
            )
            .filter(DisappearingMessageSetting.id.is_(None))
            .all()
        )
        for c in convs_without_disappearing:
            db.add(
                DisappearingMessageSetting(
                    conversation_id=c.id,
                    duration_seconds=c.disappearing_seconds or 0,
                    updated_by=c.created_by,
                )
            )
        db.commit()
