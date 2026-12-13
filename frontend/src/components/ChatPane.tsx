"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import type { Conversation, Message, User } from "@/lib/types";
import { AuthImage } from "./AuthImage";
import { Avatar } from "./Avatar";
import {
  IArchive,
  IBack,
  IBellOff,
  ICheck,
  IClock,
  IClose,
  IContacts,
  IEmoji,
  IFile,
  IInfo,
  IMic,
  IMore,
  IPhone,
  IPin,
  IPlus,
  ISearch,
  ISend,
  ISettings,
  ISignalLogo,
  IVerifiedBadge,
  IVideo,
} from "./Icons";
import { MessageBubble } from "./MessageBubble";
import { Modal } from "./Modal";

const EMOJI_GRID = [
  "😀", "😃", "😄", "😁", "😅", "😂", "🤣", "😊",
  "😇", "🙂", "😉", "😌", "😍", "🥰", "😘", "😋",
  "😎", "🥳", "🤩", "🤔", "🤨", "😐", "😏", "🙄",
  "😢", "😭", "😤", "😡", "🤯", "😳", "🥺", "🥹",
  "👍", "👎", "👏", "🙌", "🤝", "🙏", "❤️", "🔥",
  "🎉", "💯", "✨", "🚀", "☕", "💻", "🔒", "✅",
];

function dateSeparatorLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "long", day: "numeric", year: "numeric" });
}

function formatDisappearing(seconds: number) {
  if (!seconds) return "";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  return `${Math.round(seconds / 3600)}h`;
}

export function ChatPane({
  user,
  active,
  messages,
  loadingMessages,
  hasMore,
  loadingMore,
  typingUserId,
  onlineMap,
  wsConnected,
  enterToSend,
  autoDownloadPhotos,
  onMobileBack,
  onOpenDetails,
  onComingSoon,
  onLoadMore,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onReact,
  onUploadFile,
  onTypingChange,
  onSetDisappearing,
  onToggleMute,
  onTogglePin,
  onToggleArchive,
  onMarkUnread,
  onAcceptRequest,
  onDismissRequest,
  onBlockUser,
  onUnblockUser,
  onReportSpam,
  onToast,
}: {
  user: User;
  active: Conversation | null;
  messages: Message[];
  loadingMessages: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  typingUserId?: number;
  onlineMap: Record<number, boolean>;
  wsConnected: boolean;
  enterToSend: boolean;
  autoDownloadPhotos: boolean;
  onMobileBack: () => void;
  onOpenDetails: () => void;
  onComingSoon: (feature: string) => void;
  onLoadMore: () => void;
  onSendMessage: (body: string, replyToId?: number | null) => Promise<void>;
  onEditMessage: (messageId: number, body: string) => Promise<void>;
  onDeleteMessage: (messageId: number) => Promise<void>;
  onReact: (messageId: number, emoji: string) => Promise<void>;
  onUploadFile: (file: File, caption: string, replyToId?: number | null) => Promise<void>;
  onTypingChange: (typing: boolean) => void;
  onSetDisappearing: (seconds: number) => Promise<void>;
  onToggleMute: () => Promise<void>;
  onTogglePin: () => Promise<void>;
  onToggleArchive: () => Promise<void>;
  onMarkUnread: () => Promise<void>;
  onAcceptRequest: () => Promise<void>;
  onDismissRequest: () => Promise<void>;
  onBlockUser: (userId: number) => Promise<void>;
  onUnblockUser: (userId: number) => Promise<void>;
  onReportSpam: (userId?: number) => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [stagedPreview, setStagedPreview] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiTab, setEmojiTab] = useState<"emoji" | "stickers" | "gifs">("emoji");
  const [emojiSearch, setEmojiSearch] = useState("");
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [disappearingSubmenu, setDisappearingSubmenu] = useState(false);
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearch, setInChatSearch] = useState("");
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; name?: string } | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevActiveId = useRef<number | null>(null);

  useEffect(() => {
    if (!active) return;
    if (prevActiveId.current !== active.id) {
      prevActiveId.current = active.id;
      bottomRef.current?.scrollIntoView({ behavior: "auto" });
      return;
    }
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 240) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, typingUserId, active]);

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [draft]);

  function stageFile(file: File) {
    if (file.size > 10 * 1024 * 1024) {
      onToast("File exceeds 10 MB limit");
      return;
    }
    setStagedFile(file);
    if (file.type.startsWith("image/")) {
      setStagedPreview(URL.createObjectURL(file));
    } else {
      setStagedPreview(null);
    }
    setAttachMenuOpen(false);
    composerRef.current?.focus();
  }

  async function handleSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (!active) return;

    if (editingMsg) {
      const clean = draft.trim();
      if (!clean) return;
      await onEditMessage(editingMsg.id, clean);
      setEditingMsg(null);
      setDraft("");
      return;
    }

    if (stagedFile) {
      setUploading(true);
      try {
        await onUploadFile(stagedFile, draft.trim(), replyTo?.id);
        setStagedFile(null);
        setStagedPreview(null);
        setDraft("");
        setReplyTo(null);
      } finally {
        setUploading(false);
      }
      return;
    }

    const body = draft.trim();
    if (!body) return;
    setDraft("");
    const currentReply = replyTo?.id;
    setReplyTo(null);
    onTypingChange(false);
    await onSendMessage(body, currentReply);
  }

  function jumpToMessage(id: number) {
    const el = document.getElementById(`msg-${id}`);
    if (!el) {
      onToast("Original message not loaded");
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("ring-2", "ring-[var(--accent)]", "rounded-2xl");
    setTimeout(() => el.classList.remove("ring-2", "ring-[var(--accent)]", "rounded-2xl"), 1400);
  }

  if (!active) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-[var(--bg-chat)] px-6 text-center">
        <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-[#3A76F0]/10 text-[#3A76F0]">
          <ISignalLogo className="h-12 w-12" />
        </div>
        <h2 className="text-xl font-semibold tracking-tight">Signal</h2>
        <p className="mt-1.5 max-w-xs text-sm text-[var(--muted)]">
          Select a conversation to start messaging.
        </p>
      </div>
    );
  }

  const isNoteToSelf = active.type === "direct" && active.members.length === 1;
  const other = active.type === "direct" ? active.members.find((m) => m.user.id !== user.id)?.user : null;
  const otherOnline = other ? onlineMap[other.id] ?? other.online : false;
  const typingMember = typingUserId
    ? active.members.find((m) => m.user.id === typingUserId)?.user
    : null;
  const searchQuery = inChatSearch.trim().toLowerCase();

  return (
    <div
      className="relative flex h-full min-w-0 flex-1 flex-col bg-[var(--bg-chat)]"
      onClick={() => {
        setHeaderMenuOpen(false);
        setAttachMenuOpen(false);
      }}
    >
      {/* Signal Desktop Chat Header */}
      <header className="flex h-[56px] shrink-0 items-center gap-3 border-b border-[var(--border)] bg-[var(--bg-chat)] px-3.5">
        <button
          type="button"
          className="icon-btn md:hidden"
          onClick={onMobileBack}
          aria-label="Back to conversations"
        >
          <IBack />
        </button>

        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
          onClick={onOpenDetails}
        >
          <Avatar
            name={active.title}
            color={active.avatar_color}
            avatarUrl={active.avatar_url}
            size={36}
            online={otherOnline}
            isNoteToSelf={isNoteToSelf}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[15.5px] font-semibold">{active.title}</span>
              {isNoteToSelf ? <IVerifiedBadge className="h-3.5 w-3.5 shrink-0" /> : null}
              {active.disappearing_seconds > 0 ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-input)] px-2 py-0.5 text-[10px] font-medium text-[var(--muted)]"
                  title="Disappearing messages active"
                >
                  <IClock className="h-3 w-3" />
                  {formatDisappearing(active.disappearing_seconds)}
                </span>
              ) : null}
            </div>
            {(typingMember || otherOnline || active.type === "group") ? (
              <div className="truncate text-xs text-[var(--muted)]">
                {typingMember ? (
                  <span className="font-medium text-[var(--accent)]">
                    {active.type === "group"
                      ? `${typingMember.display_name.split(" ")[0]} is typing…`
                      : "Typing…"}
                  </span>
                ) : otherOnline ? (
                  <span className="text-[#22b14c]">Online</span>
                ) : active.type === "group" ? (
                  `${active.members.length} members`
                ) : null}
              </div>
            ) : null}
          </div>
        </button>

        <div className="relative flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onComingSoon("Video calls")}
            title="Video call (Coming Soon)"
            aria-label="Video call"
          >
            <IVideo />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onComingSoon("Voice calls")}
            title="Voice call (Coming Soon)"
            aria-label="Voice call"
          >
            <IPhone />
          </button>
          <button
            type="button"
            className={`icon-btn ${inChatSearchOpen ? "bg-[var(--selected)] text-[var(--accent)]" : ""}`}
            onClick={() => {
              setInChatSearchOpen((v) => !v);
              setInChatSearch("");
            }}
            title="Search in conversation"
            aria-label="Search in conversation"
          >
            <ISearch className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setHeaderMenuOpen((v) => !v);
              setDisappearingSubmenu(false);
            }}
            title="More options"
            aria-label="More options"
          >
            <IMore />
          </button>

          {/* Header ... dropdown matching screenshot page 17 */}
          {headerMenuOpen ? (
            <div className="animate-fade-up absolute right-0 top-11 z-40 w-56 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-1.5 shadow-2xl">
              <button
                type="button"
                onClick={() => setDisappearingSubmenu((v) => !v)}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <IClock className="h-4 w-4" />
                  <span>Disappearing messages</span>
                </span>
                <span className="text-xs text-[var(--muted)]">
                  {active.disappearing_seconds ? formatDisappearing(active.disappearing_seconds) : "Off"} ›
                </span>
              </button>
              {disappearingSubmenu ? (
                <div className="my-1 ml-3 space-y-0.5 border-l border-[var(--border)] pl-2">
                  {[
                    [0, "Off"],
                    [30, "30 seconds"],
                    [300, "5 minutes"],
                    [3600, "1 hour"],
                    [86400, "24 hours"],
                  ].map(([secs, label]) => (
                    <button
                      key={secs}
                      type="button"
                      onClick={async () => {
                        await onSetDisappearing(Number(secs));
                        setHeaderMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--hover)] cursor-pointer ${
                        active.disappearing_seconds === Number(secs)
                          ? "font-semibold text-[var(--accent)]"
                          : ""
                      }`}
                    >
                      <span>{label}</span>
                      {active.disappearing_seconds === Number(secs) ? <span>✓</span> : null}
                    </button>
                  ))}
                </div>
              ) : null}

              <button
                type="button"
                onClick={async () => {
                  await onToggleMute();
                  setHeaderMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
              >
                <IBellOff />
                <span>{active.is_muted ? "Unmute notifications" : "Mute notifications"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHeaderMenuOpen(false);
                  onOpenDetails();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
              >
                <ISettings />
                <span>Chat settings</span>
              </button>
              <div className="my-1 border-t border-[var(--border)]" />
              <button
                type="button"
                onClick={async () => {
                  await onMarkUnread();
                  setHeaderMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
              >
                <ICheck className="h-4 w-4" />
                <span>Mark as unread</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onTogglePin();
                  setHeaderMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
              >
                <IPin />
                <span>{active.is_pinned ? "Unpin chat" : "Pin chat"}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onToggleArchive();
                  setHeaderMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
              >
                <IArchive />
                <span>{active.is_archived ? "Unarchive" : "Archive"}</span>
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {inChatSearchOpen ? (
        <div className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--bg-panel)] px-4 py-2">
          <ISearch />
          <input
            value={inChatSearch}
            onChange={(e) => setInChatSearch(e.target.value)}
            placeholder="Search messages in this chat…"
            className="flex-1 bg-transparent text-sm outline-none"
            autoFocus
          />
          {inChatSearch ? (
            <span className="text-xs text-[var(--muted)]">
              {messages.filter((m) => m.body.toLowerCase().includes(searchQuery)).length} matches
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setInChatSearchOpen(false);
              setInChatSearch("");
            }}
            className="text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            Close
          </button>
        </div>
      ) : null}

      {!wsConnected ? (
        <div className="border-b border-[var(--border)] bg-amber-500/15 px-3 py-1 text-center text-xs text-amber-600 dark:text-amber-400">
          Reconnecting to real-time server…
        </div>
      ) : null}

      {/* Message History */}
      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
          setShowScrollBottom(dist > 280);
        }}
        className="flex-1 overflow-y-auto px-4 py-4 sm:px-6"
      >
        {/* Signal Intro Card (pages 1, 16, 23) */}
        <div className="mx-auto mb-5 mt-2 flex max-w-xs flex-col items-center rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] px-5 py-5 text-center">
          <Avatar
            name={active.title}
            color={active.avatar_color}
            avatarUrl={active.avatar_url}
            size={60}
            isNoteToSelf={isNoteToSelf}
          />
          <button
            type="button"
            onClick={onOpenDetails}
            className="mt-2.5 flex items-center gap-1 text-base font-semibold hover:underline cursor-pointer"
          >
            <span>{active.title}</span>
            {isNoteToSelf ? <IVerifiedBadge className="h-4 w-4" /> : <span className="text-[var(--muted)]">›</span>}
          </button>
          {isNoteToSelf ? (
            <>
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/12 px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                Official chat
              </span>
              <p className="mt-2 text-xs text-[var(--muted)]">
                You can add notes and attachments for yourself in this chat.
              </p>
            </>
          ) : other ? (
            <>
              <p className="mt-0.5 text-xs text-[var(--muted)]">
                @{other.username} {other.phone ? `· ${other.phone}` : ""}
              </p>
              {active.request_status === "pending" ? (
                <div className="mt-1.5 space-y-0.5 text-xs text-[var(--muted)]">
                  <div>Name not verified</div>
                  <div>
                    {active.common_groups && active.common_groups.length > 0
                      ? `${active.common_groups.length} group(s) in common`
                      : "No groups in common"}
                  </div>
                </div>
              ) : (
                <p className="mt-1 text-xs text-[var(--muted)]">{other.about}</p>
              )}
              <button
                type="button"
                onClick={() => setSafetyOpen(true)}
                className="mt-3 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-1 text-xs font-medium hover:bg-[var(--hover)] cursor-pointer"
              >
                Safety tips
              </button>
            </>
          ) : (
            <>
              <p className="mt-0.5 text-xs text-[var(--muted)]">
                Group · {active.members.length} members
              </p>
              {active.description ? (
                <p className="mt-1 text-xs text-[var(--muted)]">{active.description}</p>
              ) : null}
              <button
                type="button"
                onClick={onOpenDetails}
                className="mt-3 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-1 text-xs font-medium hover:bg-[var(--hover)] cursor-pointer"
              >
                Group info
              </button>
            </>
          )}
        </div>

        {active.request_status === "pending" ? (
          <div className="my-3 flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border)]" />
            <span className="text-xs font-semibold text-[var(--muted)]">
              {active.unread_count || 1} Unread Message
            </span>
            <div className="h-px flex-1 bg-[var(--border)]" />
          </div>
        ) : null}

        {hasMore ? (
          <div className="mb-4 flex justify-center">
            <button
              type="button"
              onClick={onLoadMore}
              disabled={loadingMore}
              className="rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              {loadingMore ? "Loading…" : "Load earlier messages"}
            </button>
          </div>
        ) : null}

        {loadingMessages ? (
          <div className="space-y-3 py-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className={`flex ${i % 2 === 0 ? "justify-end" : "justify-start"}`}>
                <div className="h-10 w-52 animate-pulse rounded-2xl bg-[var(--bg-input)]" />
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <p className="text-sm font-medium">No messages yet</p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Send a message to start chatting with {active.title}.
            </p>
          </div>
        ) : (
          messages.map((m, idx) => {
            const prev = messages[idx - 1];
            const next = messages[idx + 1];
            const showDate =
              !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();

            const sameAsPrev =
              Boolean(prev) &&
              !showDate &&
              prev.message_type !== "system" &&
              m.message_type !== "system" &&
              prev.sender_id === m.sender_id &&
              Math.abs(new Date(m.created_at).getTime() - new Date(prev.created_at).getTime()) < 180_000;

            const nextShowDate =
              !next || new Date(next.created_at).toDateString() !== new Date(m.created_at).toDateString();
            const sameAsNext =
              Boolean(next) &&
              !nextShowDate &&
              next.message_type !== "system" &&
              m.message_type !== "system" &&
              next.sender_id === m.sender_id &&
              Math.abs(new Date(next.created_at).getTime() - new Date(m.created_at).getTime()) < 180_000;

            const isMatch = Boolean(searchQuery) && m.body.toLowerCase().includes(searchQuery);

            return (
              <div key={m.id}>
                {showDate ? (
                  <div className="my-4 flex justify-center">
                    <span className="px-3 py-0.5 text-xs font-medium text-[var(--muted)]">
                      {dateSeparatorLabel(m.created_at)}
                    </span>
                  </div>
                ) : null}
                <MessageBubble
                  message={m}
                  conversation={active}
                  currentUserId={user.id}
                  isFirstInGroup={!sameAsPrev}
                  isLastInGroup={!sameAsNext}
                  highlighted={isMatch}
                  autoDownloadPhotos={autoDownloadPhotos}
                  onReply={(msg) => {
                    setEditingMsg(null);
                    setReplyTo(msg);
                    composerRef.current?.focus();
                  }}
                  onEdit={(msg) => {
                    setReplyTo(null);
                    setEditingMsg(msg);
                    setDraft(msg.body);
                    composerRef.current?.focus();
                  }}
                  onDelete={(msg) => onDeleteMessage(msg.id)}
                  onReact={onReact}
                  onCopy={(text) => {
                    navigator.clipboard?.writeText(text);
                    onToast("Copied to clipboard");
                  }}
                  onJumpToMessage={jumpToMessage}
                  onPreviewImage={(src, name) => setLightbox({ src, name })}
                  onToast={onToast}
                />
              </div>
            );
          })
        )}

        {typingMember ? (
          <div className="mt-2 flex items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-[18px] rounded-bl-[5px] bg-[var(--bubble-in)] px-3.5 py-2.5">
              <span className="typing-dot h-2 w-2 rounded-full bg-[var(--muted)]" />
              <span className="typing-dot h-2 w-2 rounded-full bg-[var(--muted)]" />
              <span className="typing-dot h-2 w-2 rounded-full bg-[var(--muted)]" />
            </div>
          </div>
        ) : null}

        <div ref={bottomRef} />
      </div>

      {showScrollBottom ? (
        <button
          type="button"
          onClick={() => bottomRef.current?.scrollIntoView({ behavior: "smooth" })}
          className="absolute bottom-20 right-5 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] text-sm shadow-lg hover:bg-[var(--hover)] cursor-pointer"
          title="Jump to latest"
        >
          ↓
        </button>
      ) : null}

      {replyTo ? (
        <div className="mx-3 flex items-center justify-between rounded-t-xl border-l-4 border-[var(--accent)] bg-[var(--bg-panel)] px-3 py-2 text-sm">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--accent)]">
              Replying to {replyTo.sender_id === user.id ? "yourself" : replyTo.sender_name || "message"}
            </div>
            <div className="truncate text-xs text-[var(--muted)]">
              {replyTo.body || (replyTo.message_type === "image" ? "Photo" : "Attachment")}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReplyTo(null)}
            className="icon-btn h-7 w-7"
            aria-label="Cancel reply"
          >
            <IClose />
          </button>
        </div>
      ) : null}

      {editingMsg ? (
        <div className="mx-3 flex items-center justify-between rounded-t-xl border-l-4 border-amber-500 bg-[var(--bg-panel)] px-3 py-2 text-sm">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-amber-500">Editing message</div>
            <div className="truncate text-xs text-[var(--muted)]">{editingMsg.body}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingMsg(null);
              setDraft("");
            }}
            className="icon-btn h-7 w-7"
            aria-label="Cancel edit"
          >
            <IClose />
          </button>
        </div>
      ) : null}

      {stagedFile ? (
        <div className="mx-3 flex items-center justify-between gap-3 rounded-t-xl border border-b-0 border-[var(--border)] bg-[var(--bg-panel)] px-3 py-2">
          <div className="flex min-w-0 items-center gap-3">
            {stagedPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={stagedPreview} alt="" className="h-12 w-12 rounded-lg object-cover" />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--accent)]/15 text-[var(--accent)]">
                <IFile />
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{stagedFile.name}</div>
              <div className="text-xs text-[var(--muted)]">
                {(stagedFile.size / 1024).toFixed(1)} KB · Add a caption or press Send
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setStagedFile(null);
              setStagedPreview(null);
            }}
            className="icon-btn h-7 w-7"
            aria-label="Remove attachment"
          >
            <IClose />
          </button>
        </div>
      ) : null}

      {/* Signal Desktop Composer OR Pending Message Request / Blocked / Ended Bar */}
      {active.request_status === "pending" ? (
        <div className="border-t border-[var(--border)] bg-[var(--bg-chat)] px-4 py-4 text-center">
          <div className="mx-auto max-w-md space-y-2.5">
            <div className="text-xs font-semibold text-[var(--text)]">
              Review requests carefully
            </div>
            <p className="text-xs text-[var(--muted)]">
              Let <strong className="text-[var(--text)]">{active.title}</strong> message you and share your name and photo with them? They won&apos;t know you&apos;ve seen their messages until you accept.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {other ? (
                <button
                  type="button"
                  onClick={() => onBlockUser(other.id)}
                  className="rounded-full bg-[var(--bg-input)] px-5 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--hover)] cursor-pointer"
                >
                  Block
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onReportSpam(other?.id)}
                className="rounded-full bg-[var(--bg-input)] px-5 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--hover)] cursor-pointer"
              >
                Report…
              </button>
              <button
                type="button"
                onClick={onDismissRequest}
                className="rounded-full bg-[var(--bg-input)] px-5 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--hover)] cursor-pointer"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={onAcceptRequest}
                className="rounded-full bg-[var(--accent)] px-5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                Accept
              </button>
            </div>
          </div>
        </div>
      ) : active.is_blocked && other ? (
        <div className="border-t border-[var(--border)] bg-[var(--bg-panel)] px-4 py-3 text-center">
          <p className="text-xs text-[var(--muted)]">You blocked {active.title}.</p>
          <button
            type="button"
            onClick={() => onUnblockUser(other.id)}
            className="mt-1.5 rounded-full bg-[var(--bg-input)] px-4 py-1 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--hover)] cursor-pointer"
          >
            Unblock
          </button>
        </div>
      ) : active.is_ended ? (
        <div className="border-t border-[var(--border)] bg-[var(--bg-panel)] px-4 py-3 text-center text-xs text-[var(--muted)]">
          This group has ended. You can no longer send messages here.
        </div>
      ) : (
      <div className="relative bg-[var(--bg-chat)] px-3 py-2.5">
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) stageFile(file);
            e.target.value = "";
          }}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt,.md,.csv,.json,.zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.mp3,.wav,.mp4,image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) stageFile(file);
            e.target.value = "";
          }}
        />

        {/* Tabbed Emoji Popover (matching screenshot page 18) */}
        {emojiOpen ? (
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-fade-up absolute bottom-16 left-3 z-30 w-72 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3 shadow-2xl"
          >
            <div className="mb-2 grid grid-cols-3 border-b border-[var(--border)] pb-1.5 text-xs font-semibold">
              {(["emoji", "stickers", "gifs"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setEmojiTab(t)}
                  className={`rounded-lg py-1 capitalize cursor-pointer ${
                    emojiTab === t ? "bg-[var(--selected)] text-[var(--accent)]" : "text-[var(--muted)]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            {emojiTab === "emoji" ? (
              <>
                <div className="search-wrap mb-2 py-1">
                  <ISearch className="h-3.5 w-3.5" />
                  <input
                    value={emojiSearch}
                    onChange={(e) => setEmojiSearch(e.target.value)}
                    placeholder="Search emoji"
                    className="search-input text-xs"
                  />
                </div>
                <div className="grid max-h-48 grid-cols-8 gap-1 overflow-y-auto">
                  {EMOJI_GRID.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        setDraft((d) => d + em);
                        composerRef.current?.focus();
                      }}
                      className="rounded-lg p-1 text-lg hover:bg-[var(--hover)] cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="py-8 text-center text-xs text-[var(--muted)]">
                {emojiTab === "stickers" ? "Sticker packs" : "GIF search"} — Coming Soon
              </div>
            )}
          </div>
        ) : null}

        {/* + Attachment Menu (matching screenshot page 19) */}
        {attachMenuOpen ? (
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-fade-up absolute bottom-16 right-3 z-30 w-48 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-1.5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
            >
              <span>🖼️</span>
              <span>Photos & videos</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
            >
              <IFile className="h-4 w-4" />
              <span>File</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAttachMenuOpen(false);
                onComingSoon("Polls");
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
            >
              <IInfo />
              <span>Poll</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAttachMenuOpen(false);
                onOpenDetails();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
            >
              <IContacts />
              <span>Contact info</span>
            </button>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="composer-pill">
            <button
              type="button"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                setAttachMenuOpen(false);
                setEmojiOpen((v) => !v);
              }}
              title="Emoji"
              aria-label="Insert emoji"
            >
              <IEmoji />
            </button>

            <textarea
              ref={composerRef}
              value={draft}
              rows={1}
              placeholder={
                editingMsg
                  ? "Edit message…"
                  : stagedFile
                    ? "Add a caption…"
                    : "Message"
              }
              className="composer-textarea"
              onChange={(e) => {
                setDraft(e.target.value);
                if (!editingMsg) {
                  onTypingChange(true);
                  if (typingTimer.current) clearTimeout(typingTimer.current);
                  typingTimer.current = setTimeout(() => onTypingChange(false), 1400);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setReplyTo(null);
                  setEditingMsg(null);
                  setEmojiOpen(false);
                  setAttachMenuOpen(false);
                } else if (e.key === "Enter" && !e.shiftKey && enterToSend) {
                  e.preventDefault();
                  handleSubmit();
                } else if (e.key === "ArrowUp" && !draft && !editingMsg) {
                  const lastOwn = [...messages]
                    .reverse()
                    .find((m) => m.sender_id === user.id && m.message_type === "text" && !m.deleted_at);
                  if (lastOwn) {
                    e.preventDefault();
                    setEditingMsg(lastOwn);
                    setDraft(lastOwn.body);
                  }
                }
              }}
            />
          </div>

          {draft.trim() || stagedFile ? (
            <button
              type="submit"
              className="send-btn"
              disabled={uploading}
              aria-label={editingMsg ? "Save edit" : "Send message"}
            >
              <ISend />
            </button>
          ) : (
            <button
              type="button"
              className="icon-btn"
              onClick={() => onComingSoon("Voice messages")}
              title="Voice message (Coming Soon)"
              aria-label="Voice message"
            >
              <IMic />
            </button>
          )}

          <button
            type="button"
            className="icon-btn"
            onClick={(e) => {
              e.stopPropagation();
              setEmojiOpen(false);
              setAttachMenuOpen((v) => !v);
            }}
            title="Attach photo or file"
            aria-label="Attach"
          >
            <IPlus />
          </button>
        </form>
      </div>
      )}

      {lightbox ? (
        <Modal title={lightbox.name || "Image preview"} onClose={() => setLightbox(null)} maxWidth="max-w-2xl">
          <div className="flex flex-col items-center">
            <AuthImage src={lightbox.src} alt={lightbox.name || ""} className="max-h-[70vh] rounded-xl object-contain" />
          </div>
        </Modal>
      ) : null}

      {safetyOpen ? (
        <Modal title="Safety number" onClose={() => setSafetyOpen(false)}>
          <div className="space-y-3 text-sm text-[var(--muted)]">
            <p>
              Messages and calls in this chat are private between participants.
            </p>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text)]">
                Safety Number
              </div>
              <div className="mt-1 font-mono text-sm tracking-wider text-[var(--text)]">
                48219 03941 88210 55412 19204 66712
              </div>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
