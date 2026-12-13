"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";
import { Avatar } from "./Avatar";
import { IBack, IChat, IMenu, IPlus, ISearch, ITrash } from "./Icons";
import { Modal } from "./Modal";

export function ContactsView({
  contacts,
  online,
  railCollapsed,
  onToggleRail,
  onBack,
  onStartChat,
  onOpenAddContact,
  onAddContactUser,
  onRemoveContact,
}: {
  contacts: User[];
  online: Record<number, boolean>;
  railCollapsed: boolean;
  onToggleRail: () => void;
  onBack: () => void;
  onStartChat: (user: User) => void;
  onOpenAddContact: () => void;
  onAddContactUser: (user: User) => void;
  onRemoveContact: (userId: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [directoryResults, setDirectoryResults] = useState<User[]>([]);
  const [viewingProfile, setViewingProfile] = useState<User | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    let cancelled = false;
    const t = setTimeout(() => {
      api
        .searchUsers(q)
        .then((res) => {
          if (!cancelled) setDirectoryResults(res);
        })
        .catch(() => undefined);
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query]);

  const contactIds = new Set(contacts.map((c) => c.id));
  const filteredContacts = contacts.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${c.display_name} ${c.username} ${c.phone || ""}`.toLowerCase().includes(q);
  });

  const nonContactMatches = query.trim()
    ? directoryResults.filter((u) => !contactIds.has(u.id))
    : [];

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between gap-2 px-3 pt-3.5 pb-2">
        <div className="flex items-center gap-1.5">
          {railCollapsed ? (
            <button
              type="button"
              className="hidden md:inline-flex icon-btn"
              onClick={onToggleRail}
              title="Show navigation bar"
              aria-label="Show navigation bar"
            >
              <IMenu />
            </button>
          ) : null}
          <button
            type="button"
            className="icon-btn"
            onClick={onBack}
            title="Back to chats"
            aria-label="Back to chats"
          >
            <IBack />
          </button>
          <h1 className="text-xl font-semibold tracking-tight">Contacts</h1>
        </div>
        <button
          className="icon-btn"
          onClick={onOpenAddContact}
          title="Add contact"
          aria-label="Add contact"
        >
          <IPlus />
        </button>
      </header>

      <div className="px-3 pb-2">
        <div className="search-wrap">
          <ISearch />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search contacts or find people"
            className="search-input"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4">
        <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          Saved Contacts ({filteredContacts.length})
        </p>

        {filteredContacts.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-sm text-[var(--text)]">
              {query ? "No contacts match your search" : "No contacts yet"}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Add friends by username or phone number to start messaging.
            </p>
            {!query ? (
              <button onClick={onOpenAddContact} className="btn-primary mt-3 text-xs">
                Add contact
              </button>
            ) : null}
          </div>
        ) : (
          filteredContacts.map((person) => {
            const isOnline = online[person.id] ?? person.online;
            return (
              <div
                key={person.id}
                className="group flex items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-[var(--hover)]"
              >
                <button
                  type="button"
                  onClick={() => setViewingProfile(person)}
                  className="shrink-0 cursor-pointer"
                  title="View profile"
                >
                  <Avatar
                    name={person.display_name}
                    color={person.avatar_color}
                    avatarUrl={person.avatar_url}
                    size={44}
                    online={isOnline}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => onStartChat(person)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="truncate text-sm font-medium">{person.display_name}</div>
                  <div className="truncate text-xs text-[var(--muted)]">
                    @{person.username} · {isOnline ? "Online" : person.about}
                  </div>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onStartChat(person)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--bg-input)] hover:text-[var(--accent)] cursor-pointer"
                    title="Message"
                  >
                    <IChat />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveContact(person.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] opacity-0 transition group-hover:opacity-100 hover:bg-[var(--bg-input)] hover:text-[var(--danger)] cursor-pointer"
                    title="Remove contact"
                  >
                    <ITrash className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}

        {query.trim() ? (
          <div className="mt-3">
            <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Directory Results ({nonContactMatches.length})
            </p>
            {nonContactMatches.map((person) => (
              <div
                key={person.id}
                className="flex items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-[var(--hover)]"
              >
                <Avatar
                  name={person.display_name}
                  color={person.avatar_color}
                  avatarUrl={person.avatar_url}
                  size={42}
                  online={online[person.id] ?? person.online}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{person.display_name}</div>
                  <div className="truncate text-xs text-[var(--muted)]">
                    @{person.username} {person.phone ? `· ${person.phone}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onAddContactUser(person)}
                  className="rounded-lg bg-[var(--bg-input)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white cursor-pointer"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => onStartChat(person)}
                  className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  Chat
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {viewingProfile ? (
        <Modal title="Profile" onClose={() => setViewingProfile(null)}>
          <div className="flex flex-col items-center text-center">
            <Avatar
              name={viewingProfile.display_name}
              color={viewingProfile.avatar_color}
              avatarUrl={viewingProfile.avatar_url}
              size={84}
              online={online[viewingProfile.id] ?? viewingProfile.online}
            />
            <h3 className="mt-3 text-lg font-semibold">{viewingProfile.display_name}</h3>
            <p className="text-sm text-[var(--muted)]">@{viewingProfile.username}</p>
            {viewingProfile.phone ? (
              <p className="mt-0.5 text-xs text-[var(--muted)]">{viewingProfile.phone}</p>
            ) : null}
            <div className="mt-4 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-3 text-left">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                About
              </div>
              <p className="mt-1 text-sm">{viewingProfile.about || "Hey there! I am using Signal."}</p>
            </div>
            <button
              type="button"
              className="btn-primary mt-4 w-full"
              onClick={() => {
                const target = viewingProfile;
                setViewingProfile(null);
                onStartChat(target);
              }}
            >
              Message {viewingProfile.display_name.split(" ")[0]}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
