"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { Conversation, User } from "@/lib/types";
import { Avatar } from "./Avatar";
import {
  IArchive,
  IBack,
  IBellOff,
  ICheck,
  ICompose,
  IFilterLines,
  IGroup,
  IMenu,
  IMore,
  IPin,
  ISearch,
  ITrash,
  IVerifiedBadge,
} from "./Icons";

function formatListTime(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function ConversationList({
  user,
  conversations,
  contacts,
  activeId,
  loading,
  isArchivedView,
  railCollapsed,
  onToggleRail,
  query,
  onQueryChange,
  searchInputRef,
  typing,
  online,
  onSelectConversation,
  onStartDirect,
  onOpenGroup,
  onOpenContacts,
  onOpenAddContact,
  onOpenArchived,
  onOpenSettings,
  onToggleArchive,
  onTogglePin,
  onToggleMute,
  onMarkUnread,
  onDeleteConversation,
}: {
  user: User;
  conversations: Conversation[];
  contacts: User[];
  activeId: number | null;
  loading: boolean;
  isArchivedView: boolean;
  railCollapsed: boolean;
  onToggleRail: () => void;
  query: string;
  onQueryChange: (q: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  typing: Record<number, number>;
  online: Record<number, boolean>;
  onSelectConversation: (id: number) => void;
  onStartDirect: (user: User) => Promise<void>;
  onOpenGroup: () => void;
  onOpenContacts: () => void;
  onOpenAddContact: () => void;
  onOpenArchived: () => void;
  onOpenSettings: () => void;
  onToggleArchive: (id: number) => void;
  onTogglePin: (id: number) => void;
  onToggleMute: (id: number) => void;
  onMarkUnread: (id: number) => void;
  onDeleteConversation: (id: number) => void;
}) {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [rowMenuId, setRowMenuId] = useState<number | null>(null);
  const [newChatMode, setNewChatMode] = useState(false);
  const [newChatQuery, setNewChatQuery] = useState("");
  const [directoryResults, setDirectoryResults] = useState<User[]>([]);

  useEffect(() => {
    const clean = newChatQuery.trim();
    if (!newChatMode || !clean) return;
    let cancelled = false;
    const t = setTimeout(() => {
      api
        .searchUsers(clean)
        .then((rows) => {
          if (!cancelled) setDirectoryResults(rows);
        })
        .catch(() => undefined);
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [newChatMode, newChatQuery]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations.filter((c) => {
      if (c.request_status === "dismissed") return false;
      if (!isArchivedView && unreadOnly && c.unread_count === 0) return false;
      if (!q) return true;
      const hay = `${c.title} ${c.last_message?.body || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [conversations, unreadOnly, isArchivedView, query]);

  if (newChatMode) {
    const clean = newChatQuery.trim().toLowerCase();
    const list = clean
      ? directoryResults
      : contacts;

    return (
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-2 px-3 pt-3.5 pb-2">
          {railCollapsed ? (
            <button
              type="button"
              onClick={onToggleRail}
              className="hidden md:inline-flex icon-btn"
              title="Show navigation bar"
              aria-label="Show navigation bar"
            >
              <IMenu />
            </button>
          ) : null}
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setNewChatMode(false);
              setNewChatQuery("");
            }}
            aria-label="Back to chats"
          >
            <IBack />
          </button>
          <h2 className="text-lg font-semibold tracking-tight">New chat</h2>
        </header>

        <div className="px-3 pb-2">
          <div className="search-wrap">
            <ISearch />
            <input
              value={newChatQuery}
              onChange={(e) => setNewChatQuery(e.target.value)}
              placeholder="Name, username, or number"
              className="search-input"
              autoFocus
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-4">
          <button
            type="button"
            onClick={() => {
              setNewChatMode(false);
              onOpenGroup();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium hover:bg-[var(--hover)] cursor-pointer"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-input)] text-[var(--text)]">
              <IGroup />
            </span>
            <span>New group</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNewChatMode(false);
              onOpenAddContact();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium hover:bg-[var(--hover)] cursor-pointer"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-input)] text-sm font-semibold text-[var(--text)]">
              @
            </span>
            <span>Find by username</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNewChatMode(false);
              onOpenAddContact();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium hover:bg-[var(--hover)] cursor-pointer"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-input)] text-sm font-semibold text-[var(--text)]">
              #
            </span>
            <span>Find by phone number</span>
          </button>

          <p className="mt-3 px-3 py-1.5 text-xs font-semibold text-[var(--muted)]">
            {clean ? "Search results" : "Contacts"}
          </p>

          {!clean ? (
            <button
              type="button"
              onClick={async () => {
                await onStartDirect(user);
                setNewChatMode(false);
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--hover)] cursor-pointer"
            >
              <Avatar name="Note to Self" color="#D8C9A8" size={38} isNoteToSelf />
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-medium">Note to Self</span>
                <IVerifiedBadge className="h-3.5 w-3.5" />
              </div>
            </button>
          ) : null}

          {list.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={async () => {
                await onStartDirect(p);
                setNewChatMode(false);
                setNewChatQuery("");
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--hover)] cursor-pointer"
            >
              <Avatar
                name={p.display_name}
                color={p.avatar_color}
                avatarUrl={p.avatar_url}
                size={38}
                online={online[p.id] ?? p.online}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{p.display_name}</div>
                <div className="truncate text-xs text-[var(--muted)]">
                  @{p.username} {p.phone ? `· ${p.phone}` : ""}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col" onClick={() => { setHeaderMenuOpen(false); setRowMenuId(null); }}>
      <header className="relative flex items-center justify-between gap-2 px-4 pt-3.5 pb-2">
        <div className="flex items-center gap-2">
          {railCollapsed ? (
            <button
              type="button"
              onClick={onToggleRail}
              className="hidden md:inline-flex icon-btn -ml-1.5"
              title="Show navigation bar"
              aria-label="Show navigation bar"
            >
              <IMenu />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex md:hidden rounded-full cursor-pointer"
            aria-label="Profile"
          >
            <Avatar name={user.display_name} color={user.avatar_color} avatarUrl={user.avatar_url} size={30} />
          </button>
          <h1 className="text-[22px] font-bold tracking-tight">
            {isArchivedView ? "Archived" : "Chats"}
          </h1>
        </div>
        <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setNewChatMode(true)}
            title="New chat"
            aria-label="New chat"
          >
            <ICompose />
          </button>
          <div className="relative">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setHeaderMenuOpen((v) => !v)}
              title="More actions"
              aria-label="More actions"
            >
              <IMore />
            </button>
            {headerMenuOpen ? (
              <div className="animate-fade-up absolute right-0 top-10 z-40 w-52 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onOpenContacts();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--hover)] cursor-pointer"
                >
                  <ISearch />
                  <span>Contacts</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onOpenArchived();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--hover)] cursor-pointer"
                >
                  <IArchive />
                  <span>{isArchivedView ? "Back to Chats" : "View Archive"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onOpenGroup();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--hover)] cursor-pointer"
                >
                  <IGroup />
                  <span>New group</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onOpenAddContact();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--hover)] cursor-pointer"
                >
                  <ISearch />
                  <span>Add contact</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="px-3 pb-2">
        <div className="flex items-center gap-1.5">
          <div className="search-wrap flex-1">
            <ISearch />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder={unreadOnly ? "Search unread chats" : "Search"}
              className="search-input"
            />
            {query ? (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                className="text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                ✕
              </button>
            ) : null}
          </div>
          {!isArchivedView ? (
            <button
              type="button"
              onClick={() => setUnreadOnly((v) => !v)}
              title={unreadOnly ? "Clear unread filter" : "Filter by unread"}
              aria-label="Filter unread"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition cursor-pointer ${
                unreadOnly
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
              }`}
            >
              <IFilterLines />
            </button>
          ) : null}
        </div>

        {unreadOnly && !isArchivedView ? (
          <div className="mt-2 flex items-center justify-between px-1 text-xs font-medium text-[var(--muted)]">
            <span>Filtered by unread</span>
            <button
              type="button"
              onClick={() => setUnreadOnly(false)}
              className="text-[var(--accent)] hover:underline cursor-pointer"
            >
              Clear filter
            </button>
          </div>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {loading ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-3 rounded-xl p-2">
                <div className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-[var(--bg-input)]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 animate-pulse rounded bg-[var(--bg-input)]" />
                  <div className="h-3 w-4/5 animate-pulse rounded bg-[var(--bg-input)]" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <p className="text-sm font-medium text-[var(--text)]">
              {query
                ? "No matching chats"
                : unreadOnly
                  ? "No unread chats"
                  : isArchivedView
                    ? "No archived chats"
                    : "No conversations yet"}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {unreadOnly
                ? "You've caught up on every conversation."
                : "Start a new chat using the compose icon above."}
            </p>
            {unreadOnly ? (
              <button onClick={() => setUnreadOnly(false)} className="btn-secondary mt-3 text-xs">
                Clear filter
              </button>
            ) : null}
          </div>
        ) : (
          filtered.map((c) => {
            const isActive = c.id === activeId;
            const last = c.last_message;
            const isNoteToSelf = c.type === "direct" && c.members.length === 1;
            const otherMember = c.type === "direct" ? c.members.find((m) => m.user.id !== user.id) : null;
            const isOnline = otherMember ? online[otherMember.user.id] ?? otherMember.user.online : false;

            let preview = "No messages yet";
            if (c.request_status === "pending") {
              preview = "Message Request";
            } else if (typing[c.id]) {
              preview = "Typing…";
            } else if (last) {
              if (last.deleted_at) {
                preview = "Message deleted";
              } else if (last.message_type === "image") {
                preview = last.body ? `📷 ${last.body}` : "📷 Photo";
              } else if (last.message_type === "file") {
                preview = `📎 ${last.attachment?.original_filename || last.body || "Attachment"}`;
              } else {
                const prefix =
                  last.message_type !== "system" && c.type === "group" && last.sender_id !== user.id
                    ? `${last.sender_name?.split(" ")[0] || "Member"}: `
                    : "";
                preview = `${prefix}${last.body}`;
              }
            }

            return (
              <div
                key={c.id}
                onClick={() => onSelectConversation(c.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setRowMenuId((cur) => (cur === c.id ? null : c.id));
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectConversation(c.id);
                  }
                }}
                className={`group relative mb-0.5 flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                  isActive ? "bg-[var(--selected)]" : "hover:bg-[var(--hover)]"
                }`}
              >
                <Avatar
                  name={c.title}
                  color={c.avatar_color}
                  avatarUrl={c.avatar_url}
                  size={44}
                  online={isOnline}
                  isNoteToSelf={isNoteToSelf}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1">
                      <span className="truncate text-[14.5px] font-semibold">{c.title}</span>
                      {isNoteToSelf ? <IVerifiedBadge className="h-3.5 w-3.5 shrink-0" /> : null}
                      {c.is_pinned ? (
                        <span className="text-[var(--muted)]" title="Pinned">
                          <IPin className="h-3 w-3" />
                        </span>
                      ) : null}
                      {c.is_muted ? (
                        <span className="text-[var(--muted)]" title="Muted">
                          <IBellOff className="h-3 w-3" />
                        </span>
                      ) : null}
                    </div>
                    <span
                      className={`shrink-0 text-[11px] ${
                        c.unread_count > 0 ? "font-semibold text-[var(--accent)]" : "text-[var(--muted)]"
                      }`}
                    >
                      {formatListTime(last?.created_at)}
                    </span>
                  </div>

                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <p
                      className={`truncate text-[13px] ${
                        typing[c.id]
                          ? "font-medium text-[var(--accent)]"
                          : c.unread_count > 0
                            ? "font-semibold text-[var(--text)]"
                            : "text-[var(--muted)]"
                      }`}
                    >
                      {preview}
                    </p>
                    <div className="flex shrink-0 items-center gap-1">
                      {last && last.sender_id === user.id && last.message_type !== "system" && !typing[c.id] && c.unread_count === 0 ? (
                        <ICheck
                          double={last.status === "delivered" || last.status === "read"}
                          color={last.status === "read" ? "var(--accent)" : "var(--muted)"}
                          className="h-3 w-4"
                        />
                      ) : null}
                      {c.unread_count > 0 ? (
                        <span className="min-w-[19px] rounded-full bg-[var(--accent)] px-1.5 text-center text-[11px] font-semibold leading-[19px] text-white">
                          {c.unread_count}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRowMenuId((cur) => (cur === c.id ? null : c.id));
                  }}
                  className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--bg-input)] hover:text-[var(--text)] group-hover:flex cursor-pointer"
                  aria-label="Conversation options"
                >
                  <IMore />
                </button>

                {rowMenuId === c.id ? (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="animate-fade-up absolute right-2 top-12 z-40 w-48 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-1.5 shadow-2xl"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setRowMenuId(null);
                        onMarkUnread(c.id);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-[var(--hover)] cursor-pointer"
                    >
                      <ICheck className="h-3.5 w-3.5" />
                      <span>Mark as unread</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRowMenuId(null);
                        onTogglePin(c.id);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-[var(--hover)] cursor-pointer"
                    >
                      <IPin className="h-3.5 w-3.5" />
                      <span>{c.is_pinned ? "Unpin chat" : "Pin chat"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRowMenuId(null);
                        onToggleMute(c.id);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-[var(--hover)] cursor-pointer"
                    >
                      <IBellOff className="h-3.5 w-3.5" />
                      <span>{c.is_muted ? "Unmute notifications" : "Mute notifications"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRowMenuId(null);
                        onToggleArchive(c.id);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-[var(--hover)] cursor-pointer"
                    >
                      <IArchive className="h-3.5 w-3.5" />
                      <span>{isArchivedView ? "Unarchive" : "Archive"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRowMenuId(null);
                        onDeleteConversation(c.id);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--danger)] hover:bg-[var(--hover)] cursor-pointer"
                    >
                      <ITrash className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
