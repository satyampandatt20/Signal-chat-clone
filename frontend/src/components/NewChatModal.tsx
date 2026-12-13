"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";
import { Avatar } from "./Avatar";
import { ISearch } from "./Icons";
import { Modal } from "./Modal";

export function NewChatModal({
  contacts,
  onClose,
  onStartDirect,
  onOpenAddContact,
}: {
  contacts: User[];
  onClose: () => void;
  onStartDirect: (user: User) => Promise<void>;
  onOpenAddContact: () => void;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<User[]>([]);

  useEffect(() => {
    const clean = q.trim();
    if (!clean) return;
    let cancelled = false;
    const t = setTimeout(() => {
      api
        .searchUsers(clean)
        .then((rows) => {
          if (!cancelled) setResults(rows);
        })
        .catch(() => undefined);
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  const list = q.trim() ? results : contacts;

  return (
    <Modal title="New message" onClose={onClose}>
      <div className="search-wrap mb-3">
        <ISearch />
        <input
          className="search-input"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, @username, or phone"
          autoFocus
        />
      </div>

      <div className="max-h-64 space-y-1 overflow-y-auto">
        {list.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--muted)]">
            {q.trim() ? "No matching users found" : "No contacts yet"}
          </p>
        ) : (
          list.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onStartDirect(p)}
              className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-[var(--hover)] cursor-pointer"
            >
              <Avatar name={p.display_name} color={p.avatar_color} avatarUrl={p.avatar_url} online={p.online} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{p.display_name}</div>
                <div className="truncate text-xs text-[var(--muted)]">
                  @{p.username} {p.phone ? `· ${p.phone}` : ""}
                </div>
              </div>
            </button>
          ))
        )}
      </div>

      <button type="button" className="btn-secondary mt-3 w-full" onClick={onOpenAddContact}>
        Add a new contact
      </button>
    </Modal>
  );
}
