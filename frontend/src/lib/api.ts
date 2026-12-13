import type {
  Attachment,
  Conversation,
  Message,
  PaginatedMessages,
  User,
  UserSettings,
} from "./types";

const API = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

export function apiUrl(path: string) {
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:") || path.startsWith("blob:")) {
    return path;
  }
  return `${API}${path}`;
}

export function wsUrl(token: string) {
  const base = API.replace(/^http/, "ws");
  return `${base}/ws?token=${encodeURIComponent(token)}`;
}

export function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("signal_token");
}

export function setSession(token: string, user: User) {
  localStorage.setItem("signal_token", token);
  localStorage.setItem("signal_user", JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem("signal_token");
  localStorage.removeItem("signal_user");
}

export function getCachedUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("signal_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(init.body && !isFormData ? { "Content-Type": "application/json" } : {}),
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(apiUrl(path), { ...init, headers });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") {
        detail = body.detail;
      } else if (Array.isArray(body.detail) && body.detail[0]?.msg) {
        detail = body.detail[0].msg;
      }
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

const blobUrlCache = new Map<string, string>();

export async function fetchAuthorizedBlobUrl(path: string): Promise<string> {
  const cached = blobUrlCache.get(path);
  if (cached) return cached;
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(apiUrl(path), { headers });
  if (!res.ok) throw new Error("Failed to load attachment");
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  blobUrlCache.set(path, objectUrl);
  return objectUrl;
}

export async function downloadAttachmentFile(path: string, filename: string): Promise<void> {
  const objectUrl = await fetchAuthorizedBlobUrl(path);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export const api = {
  register: (data: {
    phone?: string;
    username: string;
    display_name: string;
    password?: string;
    avatar_color?: string;
  }) =>
    request<{ otp_required: boolean; mock_otp: string; message: string }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  verify: (data: {
    identifier?: string;
    phone?: string;
    otp: string;
    username?: string;
    display_name?: string;
    password?: string;
    avatar_color?: string;
  }) =>
    request<{ token: string; user: User }>("/api/auth/verify", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  login: (data: { identifier?: string; phone?: string; otp: string; password?: string }) =>
    request<{ token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        ...data,
        phone: data.phone ?? data.identifier,
      }),
    }),
  me: () => request<User>("/api/auth/me"),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  changePhone: (new_phone: string, otp = "123456") =>
    request<User>("/api/auth/phone", { method: "PATCH", body: JSON.stringify({ new_phone, otp }) }),
  deleteAccount: () => request<{ ok: boolean }>("/api/auth/me", { method: "DELETE" }),

  updateMe: (data: Partial<User>) =>
    request<User>("/api/users/me", { method: "PATCH", body: JSON.stringify(data) }),
  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<User>("/api/users/me/avatar", { method: "POST", body: form });
  },
  searchUsers: (q: string) => request<User[]>(`/api/users/search?q=${encodeURIComponent(q)}`),
  getUser: (id: number) => request<User>(`/api/users/${id}`),

  getSettings: () => request<UserSettings>("/api/settings"),
  updateSettings: (data: Partial<UserSettings>) =>
    request<UserSettings>("/api/settings", { method: "PATCH", body: JSON.stringify(data) }),

  contacts: () => request<User[]>("/api/contacts"),
  addContact: (data: { phone?: string; username?: string; user_id?: number }) =>
    request<User>("/api/contacts", { method: "POST", body: JSON.stringify(data) }),
  removeContact: (contactId: number) =>
    request<{ ok: boolean }>(`/api/contacts/${contactId}`, { method: "DELETE" }),
  setNickname: (contactId: number, nickname: string | null) =>
    request<{ ok: boolean; nickname: string | null }>(`/api/contacts/${contactId}/nickname`, {
      method: "PATCH",
      body: JSON.stringify({ nickname }),
    }),
  blockUser: (userId: number) =>
    request<{ ok: boolean; blocked: boolean }>(`/api/contacts/${userId}/block`, { method: "POST" }),
  unblockUser: (userId: number) =>
    request<{ ok: boolean; blocked: boolean }>(`/api/contacts/${userId}/block`, { method: "DELETE" }),
  reportSpam: (data: { target_user_id?: number; conversation_id?: number; reason?: string; block?: boolean }) =>
    request<{ ok: boolean; reported: boolean }>("/api/contacts/report", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  conversations: (archived: "false" | "true" | "all" = "false") =>
    request<Conversation[]>(`/api/conversations?archived=${archived}`),
  conversation: (id: number) => request<Conversation>(`/api/conversations/${id}`),
  createDirect: (user_id: number) =>
    request<Conversation>("/api/conversations/direct", {
      method: "POST",
      body: JSON.stringify({ user_id }),
    }),
  createGroup: (data: { name: string; description?: string; avatar_color?: string; member_ids: number[] }) =>
    request<Conversation>("/api/conversations/group", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateGroup: (
    id: number,
    data: {
      name?: string;
      description?: string;
      avatar_color?: string;
      group_link_enabled?: boolean;
      permissions_mode?: string;
    },
  ) =>
    request<Conversation>(`/api/conversations/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  acceptRequest: (id: number) =>
    request<Conversation>(`/api/conversations/${id}/accept`, { method: "POST" }),
  dismissRequest: (id: number) =>
    request<{ ok: boolean }>(`/api/conversations/${id}/dismiss`, { method: "POST" }),
  endGroup: (id: number) =>
    request<Conversation>(`/api/conversations/${id}/end`, { method: "POST" }),
  markRead: (id: number) => request<Conversation>(`/api/conversations/${id}/read`, { method: "POST" }),
  markUnread: (id: number) => request<Conversation>(`/api/conversations/${id}/unread`, { method: "POST" }),
  deleteConversation: (id: number) =>
    request<{ ok: boolean }>(`/api/conversations/${id}`, { method: "DELETE" }),
  toggleArchive: (id: number) =>
    request<Conversation>(`/api/conversations/${id}/archive`, { method: "POST" }),
  togglePin: (id: number) =>
    request<Conversation>(`/api/conversations/${id}/pin`, { method: "POST" }),
  toggleMute: (id: number) =>
    request<Conversation>(`/api/conversations/${id}/mute`, { method: "POST" }),
  addMembers: (id: number, member_ids: number[]) =>
    request<Conversation>(`/api/conversations/${id}/members`, {
      method: "POST",
      body: JSON.stringify({ member_ids }),
    }),
  updateMemberRole: (id: number, userId: number, role: "admin" | "member") =>
    request<Conversation>(`/api/conversations/${id}/members/${userId}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),
  removeMember: (id: number, userId: number) =>
    request<{ ok: boolean }>(`/api/conversations/${id}/members/${userId}`, { method: "DELETE" }),
  setDisappearing: (id: number, disappearing_seconds: number) =>
    request<Conversation>(`/api/conversations/${id}/disappearing`, {
      method: "PATCH",
      body: JSON.stringify({ disappearing_seconds }),
    }),

  messages: (id: number, beforeId?: number | null, limit = 60) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (beforeId) params.set("before_id", String(beforeId));
    return request<PaginatedMessages>(`/api/conversations/${id}/messages?${params.toString()}`);
  },
  sendMessage: (
    id: number,
    data: {
      body?: string;
      message_type?: string;
      image_data?: string;
      attachment_id?: number;
      reply_to_id?: number | null;
    },
  ) =>
    request<Message>(`/api/conversations/${id}/messages`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  editMessage: (messageId: number, body: string) =>
    request<Message>(`/api/messages/${messageId}`, {
      method: "PATCH",
      body: JSON.stringify({ body }),
    }),
  deleteMessage: (messageId: number) =>
    request<Message>(`/api/messages/${messageId}`, { method: "DELETE" }),
  react: (messageId: number, emoji: string) =>
    request<Message>(`/api/messages/${messageId}/react`, {
      method: "POST",
      body: JSON.stringify({ emoji }),
    }),
  updateReceipt: (messageId: number, status: "delivered" | "read") =>
    request<{ ok: boolean }>(`/api/messages/${messageId}/receipt`, {
      method: "POST",
      body: JSON.stringify({ status }),
    }),

  uploadAttachment: (conversationId: number, file: File) => {
    const form = new FormData();
    form.append("conversation_id", String(conversationId));
    form.append("file", file);
    return request<Attachment>("/api/attachments", { method: "POST", body: form });
  },
};
