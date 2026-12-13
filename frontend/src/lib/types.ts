export type User = {
  id: number;
  username: string;
  phone: string | null;
  display_name: string;
  avatar_color: string;
  avatar_url?: string | null;
  about: string;
  last_seen: string;
  online: boolean;
};

export type UserSettings = {
  theme: "dark" | "light" | "system";
  notifications_enabled: boolean;
  sound_enabled: boolean;
  message_preview: boolean;
  read_receipts_enabled: boolean;
  typing_indicators_enabled: boolean;
  enter_to_send: boolean;
  default_disappearing_seconds: number;
  auto_download_photos: boolean;
  auto_download_videos: boolean;
  auto_download_audio: boolean;
  auto_download_documents: boolean;
  media_quality: "standard" | "high" | string;
};

export type Attachment = {
  id: number;
  original_filename: string;
  content_type: string;
  file_size: number;
  is_image: boolean;
  url: string;
};

export type Reaction = {
  emoji: string;
  user_ids: number[];
};

export type Message = {
  id: number;
  conversation_id: number;
  sender_id: number;
  sender_name?: string | null;
  body: string;
  message_type: "text" | "image" | "file" | "system" | string;
  image_data?: string | null;
  attachment_id?: number | null;
  attachment?: Attachment | null;
  reply_to_id?: number | null;
  edited_at?: string | null;
  deleted_at?: string | null;
  created_at: string;
  expires_at?: string | null;
  status: "sending" | "sent" | "delivered" | "read" | "received" | string;
  reactions: Reaction[];
  reply_preview?: { id: number; body: string; sender_name: string } | null;
};

export type PaginatedMessages = {
  messages: Message[];
  has_more: boolean;
  next_cursor: number | null;
};

export type Member = {
  user: User;
  role: "admin" | "member" | string;
  request_status?: "accepted" | "pending" | "dismissed" | string;
  last_read_at: string | null;
  is_archived?: boolean;
  is_muted?: boolean;
  is_pinned?: boolean;
};

export type CommonGroup = {
  id: number;
  title: string;
  avatar_color: string;
};

export type Conversation = {
  id: number;
  type: "direct" | "group" | string;
  name: string | null;
  description?: string;
  avatar_color: string;
  avatar_url?: string | null;
  created_by: number;
  disappearing_seconds: number;
  group_link_enabled?: boolean;
  group_link_token?: string | null;
  permissions_mode?: "all_members" | "admins_only" | string;
  is_ended?: boolean;
  members: Member[];
  last_message: Message | null;
  unread_count: number;
  request_status?: "accepted" | "pending" | "dismissed" | string;
  is_blocked?: boolean;
  nickname?: string | null;
  common_groups?: CommonGroup[];
  is_archived?: boolean;
  is_muted?: boolean;
  is_pinned?: boolean;
  title: string;
  subtitle: string | null;
};
