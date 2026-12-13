import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


USERNAME_RE = re.compile(r"^[a-zA-Z0-9_.-]{2,32}$")
HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    phone: str | None = None
    display_name: str
    avatar_color: str
    avatar_url: str | None = None
    about: str
    last_seen: datetime
    online: bool = False


class RegisterRequest(BaseModel):
    phone: str | None = Field(default=None, max_length=20)
    username: str = Field(min_length=2, max_length=32)
    display_name: str = Field(min_length=1, max_length=80)
    password: str | None = Field(default=None, min_length=6, max_length=128)
    avatar_color: str | None = None

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        clean = v.strip().lstrip("@").lower()
        if not USERNAME_RE.match(clean):
            raise ValueError("Username must be 2-32 characters (letters, numbers, _, ., -)")
        return clean

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        clean = re.sub(r"[\s\-()]+", "", v.strip())
        if len(clean) < 6:
            raise ValueError("Phone number must be at least 6 characters")
        return clean

    @field_validator("display_name")
    @classmethod
    def validate_display_name(cls, v: str) -> str:
        clean = v.strip()
        if not clean:
            raise ValueError("Display name is required")
        return clean

    @field_validator("avatar_color")
    @classmethod
    def validate_color(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if not HEX_COLOR_RE.match(v.strip()):
            raise ValueError("Invalid hex color")
        return v.strip()


class VerifyOtpRequest(BaseModel):
    identifier: str | None = None
    phone: str | None = None
    otp: str = Field(min_length=4, max_length=12)
    username: str | None = None
    display_name: str | None = None
    password: str | None = Field(default=None, min_length=6, max_length=128)
    avatar_color: str | None = None


class LoginRequest(BaseModel):
    identifier: str | None = None
    phone: str | None = None
    otp: str = Field(default="123456", min_length=4, max_length=12)
    password: str | None = None


class ChangePhoneRequest(BaseModel):
    new_phone: str = Field(min_length=6, max_length=20)
    otp: str = Field(default="123456", min_length=4, max_length=12)

    @field_validator("new_phone")
    @classmethod
    def validate_new_phone(cls, v: str) -> str:
        clean = re.sub(r"[\s\-()]+", "", v.strip())
        if len(clean) < 6:
            raise ValueError("Phone number must be at least 6 characters")
        return clean


class NicknameUpdate(BaseModel):
    nickname: str | None = Field(default=None, max_length=80)


class SpamReportCreate(BaseModel):
    target_user_id: int | None = None
    conversation_id: int | None = None
    reason: str = Field(default="Spam", max_length=280)
    block: bool = True


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=80)
    about: str | None = Field(default=None, max_length=280)
    avatar_color: str | None = None
    avatar_url: str | None = None

    @field_validator("avatar_color")
    @classmethod
    def validate_color(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if not HEX_COLOR_RE.match(v.strip()):
            raise ValueError("Invalid hex color")
        return v.strip()


class UserSettingsOut(BaseModel):
    theme: str
    notifications_enabled: bool
    sound_enabled: bool
    message_preview: bool
    read_receipts_enabled: bool
    typing_indicators_enabled: bool
    enter_to_send: bool
    default_disappearing_seconds: int
    auto_download_photos: bool
    auto_download_videos: bool
    auto_download_audio: bool
    auto_download_documents: bool
    media_quality: str


class UserSettingsUpdate(BaseModel):
    theme: str | None = None
    notifications_enabled: bool | None = None
    sound_enabled: bool | None = None
    message_preview: bool | None = None
    read_receipts_enabled: bool | None = None
    typing_indicators_enabled: bool | None = None
    enter_to_send: bool | None = None
    default_disappearing_seconds: int | None = None
    auto_download_photos: bool | None = None
    auto_download_videos: bool | None = None
    auto_download_audio: bool | None = None
    auto_download_documents: bool | None = None
    media_quality: str | None = None

    @field_validator("theme")
    @classmethod
    def validate_theme(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if v not in ("dark", "light", "system"):
            raise ValueError("Theme must be dark, light, or system")
        return v

    @field_validator("default_disappearing_seconds")
    @classmethod
    def validate_seconds(cls, v: int | None) -> int | None:
        if v is not None and v < 0:
            raise ValueError("Disappearing seconds cannot be negative")
        return v


class ContactCreate(BaseModel):
    phone: str | None = None
    username: str | None = None
    user_id: int | None = None
    nickname: str | None = Field(default=None, max_length=80)


class ConversationCreateDirect(BaseModel):
    user_id: int


class ConversationCreateGroup(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=500)
    avatar_color: str = "#3B45FD"
    member_ids: list[int] = Field(min_length=1)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        clean = v.strip()
        if not clean:
            raise ValueError("Group name cannot be empty")
        return clean


class GroupUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=500)
    avatar_color: str | None = None
    group_link_enabled: bool | None = None
    permissions_mode: str | None = None


class GroupMembersUpdate(BaseModel):
    member_ids: list[int] = Field(min_length=1)


class MemberRoleUpdate(BaseModel):
    role: str

    @field_validator("role")
    @classmethod
    def validate_role(cls, v: str) -> str:
        if v not in ("admin", "member"):
            raise ValueError("Role must be admin or member")
        return v


class DisappearingUpdate(BaseModel):
    disappearing_seconds: int = Field(ge=0, le=604800)


class AttachmentOut(BaseModel):
    id: int
    original_filename: str
    content_type: str
    file_size: int
    is_image: bool
    url: str


class MessageCreate(BaseModel):
    body: str = Field(default="", max_length=4000)
    message_type: str = "text"  # text | image | file
    image_data: str | None = None
    attachment_id: int | None = None
    reply_to_id: int | None = None


class MessageUpdate(BaseModel):
    body: str = Field(min_length=1, max_length=4000)

    @field_validator("body")
    @classmethod
    def validate_body(cls, v: str) -> str:
        clean = v.strip()
        if not clean:
            raise ValueError("Message cannot be empty")
        return clean


class ReactionCreate(BaseModel):
    emoji: str = Field(min_length=1, max_length=16)


class ReceiptUpdate(BaseModel):
    status: str  # delivered | read


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    conversation_id: int
    sender_id: int
    sender_name: str | None = None
    body: str
    message_type: str
    image_data: str | None = None
    attachment_id: int | None = None
    attachment: AttachmentOut | None = None
    reply_to_id: int | None = None
    edited_at: datetime | None = None
    deleted_at: datetime | None = None
    created_at: datetime
    expires_at: datetime | None = None
    status: str = "sent"
    reactions: list[dict] = []
    reply_preview: dict | None = None


class PaginatedMessagesOut(BaseModel):
    messages: list[MessageOut]
    has_more: bool
    next_cursor: int | None = None


class MemberOut(BaseModel):
    user: UserPublic
    role: str
    last_read_at: datetime | None = None
    is_archived: bool = False
    is_muted: bool = False
    is_pinned: bool = False


class ConversationOut(BaseModel):
    id: int
    type: str
    name: str | None = None
    description: str = ""
    avatar_color: str
    avatar_url: str | None = None
    created_by: int
    disappearing_seconds: int
    members: list[MemberOut]
    last_message: MessageOut | None = None
    unread_count: int = 0
    is_archived: bool = False
    is_muted: bool = False
    is_pinned: bool = False
    title: str
    subtitle: str | None = None
