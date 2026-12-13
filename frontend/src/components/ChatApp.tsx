"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api, clearSession, getCachedUser, getToken, wsUrl } from "@/lib/api";
import type { Conversation, Message, User, UserSettings } from "@/lib/types";
import { ChatPane } from "./ChatPane";
import { ComingSoonModal } from "./ComingSoonModal";
import { ContactsView } from "./ContactsView";
import { ConversationList } from "./ConversationList";
import { GroupModal } from "./GroupModal";
import { InfoPanel } from "./InfoPanel";
import { Modal } from "./Modal";
import { SettingsView } from "./SettingsModal";
import { type NavTab, SidebarNav } from "./SidebarNav";
import { Toast } from "./Toast";

const DEFAULT_SETTINGS: UserSettings = {
  theme: "light",
  notifications_enabled: true,
  sound_enabled: true,
  message_preview: true,
  read_receipts_enabled: true,
  typing_indicators_enabled: true,
  enter_to_send: true,
  default_disappearing_seconds: 0,
  auto_download_photos: true,
  auto_download_videos: true,
  auto_download_audio: true,
  auto_download_documents: true,
  media_quality: "standard",
};

function sortConversations(list: Conversation[]) {
  return [...list].sort((a, b) => {
    const pinDiff = (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    const tsA = a.last_message?.created_at || "";
    const tsB = b.last_message?.created_at || "";
    return tsB.localeCompare(tsA);
  });
}

export function ChatApp({ onLoggedOut }: { onLoggedOut?: () => void }) {
  const [user, setUser] = useState<User | null>(getCachedUser());
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const systemDark = useSyncExternalStore(
    (onStoreChange) => {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", onStoreChange);
      return () => mq.removeEventListener("change", onStoreChange);
    },
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
    () => false,
  );

  const [navTab, setNavTab] = useState<NavTab>("chats");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [archivedConversations, setArchivedConversations] = useState<Conversation[]>([]);
  const [contacts, setContacts] = useState<User[]>([]);
  const [loadingLists, setLoadingLists] = useState(true);

  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const [query, setQuery] = useState("");
  const [typing, setTyping] = useState<Record<number, number>>({});
  const [online, setOnline] = useState<Record<number, boolean>>({});
  const [wsConnected, setWsConnected] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const [modal, setModal] = useState<null | "group" | "contact">(null);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [comingSoon, setComingSoon] = useState<string | null>(null);
  const [showInfoPanel, setShowInfoPanel] = useState(false);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [contactInput, setContactInput] = useState("");

  const wsRef = useRef<WebSocket | null>(null);
  const activeIdRef = useRef<number | null>(null);
  const userRef = useRef<User | null>(null);
  const settingsRef = useRef<UserSettings>(DEFAULT_SETTINGS);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    activeIdRef.current = activeId;
    userRef.current = user;
    settingsRef.current = settings;
  }, [activeId, user, settings]);

  const active = useMemo(
    () =>
      conversations.find((c) => c.id === activeId) ||
      archivedConversations.find((c) => c.id === activeId) ||
      null,
    [conversations, archivedConversations, activeId],
  );

  const effectiveTheme: "dark" | "light" =
    settings.theme === "system" ? (systemDark ? "dark" : "light") : settings.theme;

  const loadAllLists = useCallback(async () => {
    setLoadingLists(true);
    try {
      const [activeConvos, archConvos, people] = await Promise.all([
        api.conversations("false"),
        api.conversations("true"),
        api.contacts(),
      ]);
      setConversations(sortConversations(activeConvos));
      setArchivedConversations(sortConversations(archConvos));
      setContacts(people);
    } finally {
      setLoadingLists(false);
    }
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      onLoggedOut?.();
      return;
    }
    Promise.all([api.me(), api.getSettings()])
      .then(([me, userSettings]) => {
        setUser(me);
        setSettings(userSettings);
        localStorage.setItem("signal_user", JSON.stringify(me));
      })
      .catch(() => {
        clearSession();
        setUser(null);
        onLoggedOut?.();
      });
  }, [onLoggedOut]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    Promise.all([
      api.conversations("false"),
      api.conversations("true"),
      api.contacts(),
    ])
      .then(([activeConvos, archConvos, people]) => {
        if (cancelled) return;
        setConversations(sortConversations(activeConvos));
        setArchivedConversations(sortConversations(archConvos));
        setContacts(people);
      })
      .catch((e) => {
        if (!cancelled) setToast(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingLists(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setNavTab("chats");
        setTimeout(() => searchInputRef.current?.focus(), 40);
      } else if (e.key === "Escape" && !modal && !comingSoon && showInfoPanel) {
        setShowInfoPanel(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal, comingSoon, showInfoPanel]);

  useEffect(() => {
    if (!user) return;
    let disposed = false;
    let reconnectAttempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;

    function connect() {
      const token = getToken();
      if (!token || disposed) return;
      const socket = new WebSocket(wsUrl(token));
      wsRef.current = socket;

      socket.onopen = () => {
        const wasReconnect = reconnectAttempt > 0;
        reconnectAttempt = 0;
        setWsConnected(true);
        if (wasReconnect) {
          loadAllLists().catch(() => undefined);
          const cid = activeIdRef.current;
          if (cid) {
            api
              .messages(cid)
              .then((page) => {
                setMessages(page.messages);
                setHasMoreMessages(page.has_more);
                setNextCursor(page.next_cursor);
              })
              .catch(() => undefined);
          }
        }
        pingTimer = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "ping" }));
          }
        }, 25000);
      };

      socket.onmessage = (ev) => {
        const data = JSON.parse(ev.data);
        const currentId = activeIdRef.current;
        const me = userRef.current;

        if (data.type === "message.new") {
          const msg = data.message as Message;
          if (msg.conversation_id === currentId) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev, msg];
            });
            if (me && msg.sender_id !== me.id) {
              api.markRead(currentId).catch(() => undefined);
            }
          } else if (me && msg.sender_id !== me.id && settingsRef.current.notifications_enabled) {
            const label = settingsRef.current.message_preview
              ? `${msg.sender_name || "New message"}: ${msg.body || "Sent an attachment"}`
              : "New message received";
            setToast(label);
          }
        }

        if (data.type === "message.update") {
          const msg = data.message as Message;
          setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
        }

        if (data.type === "message.expired") {
          const expiredIds = new Set<number>(data.message_ids || []);
          if (data.conversation_id === currentId) {
            setMessages((prev) => prev.filter((m) => !expiredIds.has(m.id)));
          }
        }

        if (data.type === "message.status") {
          setMessages((prev) =>
            prev.map((m) => (m.id === data.message_id ? { ...m, status: data.status } : m)),
          );
          setConversations((prev) =>
            prev.map((c) =>
              c.id === data.conversation_id && c.last_message && c.last_message.id === data.message_id
                ? { ...c, last_message: { ...c.last_message, status: data.status } }
                : c,
            ),
          );
        }

        if (data.type === "conversation.upsert") {
          if (data.removed) {
            const removedId = Number(data.conversation_id);
            setConversations((prev) => prev.filter((c) => c.id !== removedId));
            setArchivedConversations((prev) => prev.filter((c) => c.id !== removedId));
            if (activeIdRef.current === removedId) {
              setActiveId(null);
              setShowInfoPanel(false);
            }
          } else if (data.conversation) {
            const conv = data.conversation as Conversation;
            if (conv.is_archived) {
              setConversations((prev) => prev.filter((c) => c.id !== conv.id));
              setArchivedConversations((prev) =>
                sortConversations([conv, ...prev.filter((c) => c.id !== conv.id)]),
              );
            } else {
              setArchivedConversations((prev) => prev.filter((c) => c.id !== conv.id));
              setConversations((prev) =>
                sortConversations([conv, ...prev.filter((c) => c.id !== conv.id)]),
              );
            }
          }
        }

        if (data.type === "typing") {
          setTyping((prev) => {
            const next = { ...prev };
            if (data.typing) next[data.conversation_id] = data.user_id;
            else delete next[data.conversation_id];
            return next;
          });
        }

        if (data.type === "presence") {
          setOnline((prev) => ({ ...prev, [data.user_id]: data.online }));
        }
      };

      socket.onclose = () => {
        if (pingTimer) clearInterval(pingTimer);
        if (disposed) return;
        setWsConnected(false);
        const delay = Math.min(1000 * 2 ** reconnectAttempt, 10000);
        reconnectAttempt += 1;
        reconnectTimer = setTimeout(connect, delay);
      };
    }

    connect();

    return () => {
      disposed = true;
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [user, loadAllLists]);

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    api
      .messages(activeId)
      .then((page) => {
        if (cancelled) return;
        setMessages(page.messages);
        setHasMoreMessages(page.has_more);
        setNextCursor(page.next_cursor);
      })
      .catch((e) => setToast(e.message))
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    api
      .markRead(activeId)
      .then((conv) => {
        if (cancelled) return;
        if (conv.is_archived) {
          setArchivedConversations((prev) => prev.map((c) => (c.id === conv.id ? conv : c)));
        } else {
          setConversations((prev) => prev.map((c) => (c.id === conv.id ? conv : c)));
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [activeId]);

  const upsertConversationInLists = useCallback((conv: Conversation) => {
    if (conv.is_archived) {
      setConversations((prev) => prev.filter((c) => c.id !== conv.id));
      setArchivedConversations((prev) =>
        sortConversations([conv, ...prev.filter((c) => c.id !== conv.id)]),
      );
    } else {
      setArchivedConversations((prev) => prev.filter((c) => c.id !== conv.id));
      setConversations((prev) =>
        sortConversations([conv, ...prev.filter((c) => c.id !== conv.id)]),
      );
    }
  }, []);

  function sendTyping(on: boolean) {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !activeId) return;
    if (!settings.typing_indicators_enabled) return;
    ws.send(JSON.stringify({ type: "typing", conversation_id: activeId, typing: on }));
  }

  async function handleSendMessage(body: string, replyToId?: number | null) {
    if (!activeId || !user) return;
    const tempId = -Date.now();
    const replyTarget = replyToId ? messages.find((m) => m.id === replyToId) : null;
    const optimistic: Message = {
      id: tempId,
      conversation_id: activeId,
      sender_id: user.id,
      sender_name: user.display_name,
      body,
      message_type: "text",
      created_at: new Date().toISOString(),
      status: "sending",
      reactions: [],
      reply_to_id: replyToId,
      reply_preview: replyTarget
        ? {
            id: replyTarget.id,
            body: replyTarget.body || "Attachment",
            sender_name:
              replyTarget.sender_id === user.id ? user.display_name : replyTarget.sender_name || "Member",
          }
        : null,
    };
    setMessages((prev) => [...prev, optimistic]);
    try {
      const saved = await api.sendMessage(activeId, { body, reply_to_id: replyToId });
      setMessages((prev) => {
        const withoutOpt = prev.filter((m) => m.id !== tempId);
        if (withoutOpt.some((m) => m.id === saved.id)) return withoutOpt;
        return [...withoutOpt, saved];
      });
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setToast(err instanceof Error ? err.message : "Failed to send message");
    }
  }

  async function handleUploadFile(file: File, caption: string, replyToId?: number | null) {
    if (!activeId) return;
    try {
      const att = await api.uploadAttachment(activeId, file);
      const saved = await api.sendMessage(activeId, {
        body: caption,
        message_type: att.is_image ? "image" : "file",
        attachment_id: att.id,
        reply_to_id: replyToId,
      });
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Upload failed");
    }
  }

  async function handleEditMessage(messageId: number, body: string) {
    try {
      const updated = await api.editMessage(messageId, body);
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setToast("Message edited");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not edit message");
    }
  }

  async function handleDeleteMessage(messageId: number) {
    try {
      const updated = await api.deleteMessage(messageId);
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setToast("Message deleted");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not delete message");
    }
  }

  async function handleReact(messageId: number, emoji: string) {
    try {
      const updated = await api.react(messageId, emoji);
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Reaction failed");
    }
  }

  async function handleLoadMore() {
    if (!activeId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await api.messages(activeId, nextCursor);
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const older = page.messages.filter((m) => !existingIds.has(m.id));
        return [...older, ...prev];
      });
      setHasMoreMessages(page.has_more);
      setNextCursor(page.next_cursor);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Failed to load older messages");
    } finally {
      setLoadingMore(false);
    }
  }

  async function openDirect(person: User) {
    try {
      const conv = await api.createDirect(person.id);
      upsertConversationInLists(conv);
      if (conv.id !== activeId) {
        setMessages([]);
        setLoadingMessages(true);
      }
      setActiveId(conv.id);
      setShowInfoPanel(false);
      setNavTab("chats");
      setMobileShowChat(true);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not open chat");
    }
  }

  async function handleAddContact(person: User) {
    try {
      const saved = await api.addContact({ user_id: person.id });
      setContacts((prev) => [...prev.filter((c) => c.id !== saved.id), saved]);
      setToast(`${saved.display_name} added to contacts`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not add contact");
    }
  }

  async function handleRemoveContact(contactId: number) {
    try {
      await api.removeContact(contactId);
      setContacts((prev) => prev.filter((c) => c.id !== contactId));
      setToast("Contact removed");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not remove contact");
    }
  }

  const unreadTotal = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0),
    [conversations],
  );

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f5f7] text-[#686b73]">
        Loading Signal…
      </div>
    );
  }

  return (
    <div className={effectiveTheme === "dark" ? "signal dark" : "signal"} data-theme={effectiveTheme}>
      <div className="flex h-screen flex-col md:flex-row overflow-hidden bg-[var(--bg-chat)] text-[var(--text)]">
        <SidebarNav
          navTab={navTab}
          railCollapsed={railCollapsed}
          onToggleCollapse={() => setRailCollapsed((v) => !v)}
          onSelectTab={(tab) => {
            setNavTab(tab);
            if (tab !== "settings") {
              setMobileShowChat(false);
            }
          }}
          unreadTotal={unreadTotal}
          onComingSoon={(f) => setComingSoon(f)}
          mobileHidden={mobileShowChat && navTab !== "settings"}
        />

        {navTab === "settings" ? (
          <div className="order-1 md:order-2 flex flex-1 min-w-0 min-h-0">
            <SettingsView
              user={user}
              settings={settings}
              railCollapsed={railCollapsed}
              onToggleRail={() => setRailCollapsed((v) => !v)}
              onBackToChats={() => setNavTab("chats")}
              onUserUpdated={(updated) => {
                setUser(updated);
                localStorage.setItem("signal_user", JSON.stringify(updated));
              }}
              onSettingsUpdated={(updated) => setSettings(updated)}
              onLogout={async () => {
                await api.logout().catch(() => undefined);
                clearSession();
                setUser(null);
                if (onLoggedOut) {
                  onLoggedOut();
                } else {
                  window.location.reload();
                }
              }}
              onToast={(msg) => setToast(msg)}
            />
          </div>
        ) : (
          <>
            <aside
              className={`w-full md:w-[320px] lg:w-[345px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-list)] order-1 md:order-2 flex-1 md:flex-initial min-h-0 ${
                mobileShowChat ? "hidden md:flex" : "flex"
              }`}
            >
              {navTab === "contacts" ? (
                <ContactsView
                  contacts={contacts}
                  online={online}
                  railCollapsed={railCollapsed}
                  onToggleRail={() => setRailCollapsed((v) => !v)}
                  onBack={() => setNavTab("chats")}
                  onStartChat={openDirect}
                  onOpenAddContact={() => setModal("contact")}
                  onAddContactUser={handleAddContact}
                  onRemoveContact={handleRemoveContact}
                />
              ) : (
                <ConversationList
                  user={user}
                  conversations={navTab === "archived" ? archivedConversations : conversations}
                  contacts={contacts}
                  activeId={activeId}
                  loading={loadingLists}
                  isArchivedView={navTab === "archived"}
                  railCollapsed={railCollapsed}
                  onToggleRail={() => setRailCollapsed((v) => !v)}
                  query={query}
                  onQueryChange={setQuery}
                  searchInputRef={searchInputRef}
                  typing={typing}
                  online={online}
                  onSelectConversation={(id) => {
                    if (id !== activeId) {
                      setMessages([]);
                      setHasMoreMessages(false);
                      setNextCursor(null);
                      setLoadingMessages(true);
                    }
                    setShowInfoPanel(false);
                    setActiveId(id);
                    setMobileShowChat(true);
                  }}
                  onStartDirect={openDirect}
                  onOpenGroup={() => setModal("group")}
                  onOpenContacts={() => setNavTab("contacts")}
                  onOpenAddContact={() => setModal("contact")}
                  onOpenArchived={() => setNavTab(navTab === "archived" ? "chats" : "archived")}
                  onOpenSettings={() => setNavTab("settings")}
                  onToggleArchive={async (id) => {
                    const updated = await api.toggleArchive(id);
                    upsertConversationInLists(updated);
                    setToast(updated.is_archived ? "Chat archived" : "Chat unarchived");
                  }}
                  onTogglePin={async (id) => {
                    const updated = await api.togglePin(id);
                    upsertConversationInLists(updated);
                    setToast(updated.is_pinned ? "Chat pinned" : "Chat unpinned");
                  }}
                  onToggleMute={async (id) => {
                    const updated = await api.toggleMute(id);
                    upsertConversationInLists(updated);
                    setToast(updated.is_muted ? "Notifications muted" : "Notifications unmuted");
                  }}
                  onMarkUnread={async (id) => {
                    const updated = await api.markUnread(id);
                    upsertConversationInLists(updated);
                    setToast("Marked as unread");
                  }}
                  onDeleteConversation={async (id) => {
                    await api.deleteConversation(id);
                    setConversations((prev) => prev.filter((c) => c.id !== id));
                    setArchivedConversations((prev) => prev.filter((c) => c.id !== id));
                    if (activeId === id) {
                      setActiveId(null);
                      setShowInfoPanel(false);
                      setMobileShowChat(false);
                    }
                    setToast("Chat deleted");
                  }}
                />
              )}
            </aside>

            <section
              className={`relative min-w-0 flex-1 flex-col order-1 md:order-3 min-h-0 ${
                mobileShowChat ? "flex" : "hidden md:flex"
              }`}
            >
              {showInfoPanel && active ? (
                <InfoPanel
                  key={active.id}
                  conversation={active}
                  currentUser={user}
                  contacts={contacts}
                  allConversations={conversations}
                  onlineMap={online}
                  onClose={() => setShowInfoPanel(false)}
                  onOpenConversation={(id) => {
                    setShowInfoPanel(false);
                    setMessages([]);
                    setLoadingMessages(true);
                    setActiveId(id);
                  }}
                  onComingSoon={(f) => setComingSoon(f)}
                  onSetDisappearing={async (seconds) => {
                    const updated = await api.setDisappearing(active.id, seconds);
                    upsertConversationInLists(updated);
                    setToast("Disappearing messages updated");
                  }}
                  onToggleMute={async () => {
                    const updated = await api.toggleMute(active.id);
                    upsertConversationInLists(updated);
                    setToast(updated.is_muted ? "Notifications muted" : "Notifications unmuted");
                  }}
                  onUpdateGroup={async (data) => {
                    const updated = await api.updateGroup(active.id, data);
                    upsertConversationInLists(updated);
                    setToast("Group updated");
                  }}
                  onAddMembers={async (memberIds) => {
                    const updated = await api.addMembers(active.id, memberIds);
                    upsertConversationInLists(updated);
                    setToast("Member added");
                  }}
                  onAddPersonToGroup={async (groupId, personId) => {
                    const updated = await api.addMembers(groupId, [personId]);
                    upsertConversationInLists(updated);
                    const refreshed = await api.conversation(active.id);
                    upsertConversationInLists(refreshed);
                    setToast("Added to group");
                  }}
                  onRemoveMember={async (uid) => {
                    await api.removeMember(active.id, uid);
                    if (uid === user.id) {
                      setConversations((prev) => prev.filter((c) => c.id !== active.id));
                      setActiveId(null);
                      setShowInfoPanel(false);
                      setMobileShowChat(false);
                      setToast("You left the group");
                    } else {
                      const updated = await api.conversation(active.id);
                      upsertConversationInLists(updated);
                      setToast("Member removed");
                    }
                  }}
                  onUpdateMemberRole={async (uid, role) => {
                    const updated = await api.updateMemberRole(active.id, uid, role);
                    upsertConversationInLists(updated);
                    setToast("Member role updated");
                  }}
                  onSetNickname={async (uid, nickname) => {
                    await api.setNickname(uid, nickname);
                    const updated = await api.conversation(active.id);
                    upsertConversationInLists(updated);
                    setToast(nickname ? "Nickname saved" : "Nickname cleared");
                  }}
                  onBlockUser={async (uid) => {
                    await api.blockUser(uid);
                    const updated = await api.conversation(active.id);
                    upsertConversationInLists(updated);
                    setToast("Contact blocked");
                  }}
                  onUnblockUser={async (uid) => {
                    await api.unblockUser(uid);
                    const updated = await api.conversation(active.id);
                    upsertConversationInLists(updated);
                    setToast("Contact unblocked");
                  }}
                  onReportSpam={async (targetUserId) => {
                    await api.reportSpam({ target_user_id: targetUserId, conversation_id: active.id, block: true });
                    const updated = await api.conversation(active.id);
                    upsertConversationInLists(updated);
                    setToast("Spam reported");
                  }}
                  onEndGroup={async () => {
                    const updated = await api.endGroup(active.id);
                    upsertConversationInLists(updated);
                    setToast("Group ended");
                  }}
                  onToast={(msg) => setToast(msg)}
                />
              ) : (
                <ChatPane
                  key={active?.id ?? "empty"}
                  user={user}
                  active={active}
                  messages={active ? messages : []}
                  loadingMessages={loadingMessages}
                  hasMore={hasMoreMessages}
                  loadingMore={loadingMore}
                  typingUserId={active ? typing[active.id] : undefined}
                  onlineMap={online}
                  wsConnected={wsConnected}
                  enterToSend={settings.enter_to_send}
                  autoDownloadPhotos={settings.auto_download_photos}
                  onMobileBack={() => setMobileShowChat(false)}
                  onOpenDetails={() => setShowInfoPanel(true)}
                  onComingSoon={(f) => setComingSoon(f)}
                  onLoadMore={handleLoadMore}
                  onSendMessage={handleSendMessage}
                  onEditMessage={handleEditMessage}
                  onDeleteMessage={handleDeleteMessage}
                  onReact={handleReact}
                  onUploadFile={handleUploadFile}
                  onTypingChange={sendTyping}
                  onSetDisappearing={async (seconds) => {
                    if (!active) return;
                    const updated = await api.setDisappearing(active.id, seconds);
                    upsertConversationInLists(updated);
                    setToast("Disappearing messages updated");
                  }}
                  onToggleMute={async () => {
                    if (!active) return;
                    const updated = await api.toggleMute(active.id);
                    upsertConversationInLists(updated);
                    setToast(updated.is_muted ? "Notifications muted" : "Notifications unmuted");
                  }}
                  onTogglePin={async () => {
                    if (!active) return;
                    const updated = await api.togglePin(active.id);
                    upsertConversationInLists(updated);
                    setToast(updated.is_pinned ? "Chat pinned" : "Chat unpinned");
                  }}
                  onToggleArchive={async () => {
                    if (!active) return;
                    const updated = await api.toggleArchive(active.id);
                    upsertConversationInLists(updated);
                    setToast(updated.is_archived ? "Chat archived" : "Chat unarchived");
                  }}
                  onMarkUnread={async () => {
                    if (!active) return;
                    const updated = await api.markUnread(active.id);
                    upsertConversationInLists(updated);
                    setToast("Marked as unread");
                  }}
                  onAcceptRequest={async () => {
                    if (!active) return;
                    const updated = await api.acceptRequest(active.id);
                    upsertConversationInLists(updated);
                    setToast("Message request accepted");
                  }}
                  onDismissRequest={async () => {
                    if (!active) return;
                    await api.dismissRequest(active.id);
                    setConversations((prev) => prev.filter((c) => c.id !== active.id));
                    setActiveId(null);
                    setMobileShowChat(false);
                    setToast("Request deleted");
                  }}
                  onBlockUser={async (uid) => {
                    if (!active) return;
                    await api.blockUser(uid);
                    const updated = await api.conversation(active.id);
                    upsertConversationInLists(updated);
                    setToast("Contact blocked");
                  }}
                  onUnblockUser={async (uid) => {
                    if (!active) return;
                    await api.unblockUser(uid);
                    const updated = await api.conversation(active.id);
                    upsertConversationInLists(updated);
                    setToast("Contact unblocked");
                  }}
                  onReportSpam={async (uid) => {
                    if (!active) return;
                    await api.reportSpam({ target_user_id: uid, conversation_id: active.id, block: true });
                    setConversations((prev) => prev.filter((c) => c.id !== active.id));
                    setActiveId(null);
                    setMobileShowChat(false);
                    setToast("Reported as spam");
                  }}
                  onToast={(msg) => setToast(msg)}
                />
              )}
            </section>
          </>
        )}
      </div>

      {modal === "contact" ? (
        <Modal title="Add contact" onClose={() => setModal(null)}>
          <p className="mb-2 text-sm text-[var(--muted)]">
            Enter a phone number (e.g. +919811223344 or +15550000002) or username (e.g. raghav, bob).
          </p>
          <input
            className="field mb-3"
            value={contactInput}
            onChange={(e) => setContactInput(e.target.value)}
            placeholder="+91… or @raghav"
            autoFocus
            onKeyDown={async (e) => {
              if (e.key === "Enter" && contactInput.trim()) {
                e.preventDefault();
                try {
                  const value = contactInput.trim();
                  const person = await api.addContact(
                    value.startsWith("+") || /^\d/.test(value)
                      ? { phone: value }
                      : { username: value },
                  );
                  setContacts((prev) => [...prev.filter((c) => c.id !== person.id), person]);
                  setToast(`${person.display_name} added`);
                  setModal(null);
                  setContactInput("");
                } catch (err) {
                  setToast(err instanceof Error ? err.message : "Could not add contact");
                }
              }
            }}
          />
          <button
            type="button"
            className="btn-primary w-full"
            onClick={async () => {
              const value = contactInput.trim();
              if (!value) return;
              try {
                const person = await api.addContact(
                  value.startsWith("+") || /^\d/.test(value)
                    ? { phone: value }
                    : { username: value },
                );
                setContacts((prev) => [...prev.filter((c) => c.id !== person.id), person]);
                setToast(`${person.display_name} added`);
                setModal(null);
                setContactInput("");
              } catch (err) {
                setToast(err instanceof Error ? err.message : "Could not add contact");
              }
            }}
          >
            Save contact
          </button>
        </Modal>
      ) : null}

      {modal === "group" ? (
        <GroupModal
          contacts={contacts}
          onClose={() => setModal(null)}
          onCreateGroup={async (data) => {
            const conv = await api.createGroup(data);
            upsertConversationInLists(conv);
            setActiveId(conv.id);
            setShowInfoPanel(false);
            setNavTab("chats");
            setMobileShowChat(true);
            setToast(`Group "${conv.name}" created`);
          }}
          onToast={(msg) => setToast(msg)}
        />
      ) : null}

      {comingSoon ? (
        <ComingSoonModal feature={comingSoon} onClose={() => setComingSoon(null)} />
      ) : null}

      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
