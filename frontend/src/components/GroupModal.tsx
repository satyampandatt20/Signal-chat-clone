"use client";

import { useState } from "react";
import type { User } from "@/lib/types";
import { Avatar } from "./Avatar";
import { Modal } from "./Modal";

const COLORS = ["#3B45FD", "#2C6BED", "#C73939", "#3A9A4A", "#C79339", "#9B59B6"];

export function GroupModal({
  contacts,
  onClose,
  onCreateGroup,
  onToast,
}: {
  contacts: User[];
  onClose: () => void;
  onCreateGroup: (data: {
    name: string;
    description: string;
    avatar_color: string;
    member_ids: number[];
  }) => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#3B45FD");
  const [picks, setPicks] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!name.trim()) {
      onToast("Group name is required");
      return;
    }
    if (picks.length === 0) {
      onToast("Select at least one member");
      return;
    }
    setBusy(true);
    try {
      await onCreateGroup({
        name: name.trim(),
        description: description.trim(),
        avatar_color: color,
        member_ids: picks,
      });
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not create group");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="New group" onClose={onClose}>
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <Avatar name={name || "G"} color={color} size={48} />
          <div className="flex-1">
            <input
              className="field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Group name"
              autoFocus
            />
          </div>
        </div>

        <input
          className="field"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description (optional)"
        />

        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--muted)]">Color:</span>
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className={`h-5 w-5 rounded-full cursor-pointer ${
                color === c ? "ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--bg-elevated)]" : ""
              }`}
              style={{ background: c }}
            />
          ))}
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
            Select members ({picks.length})
          </p>
          <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg-panel)] p-2">
            {contacts.length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--muted)]">
                Add contacts first to create a group.
              </p>
            ) : (
              contacts.map((p) => {
                const selected = picks.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setPicks((prev) =>
                        selected ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                      )
                    }
                    className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition cursor-pointer ${
                      selected ? "bg-[var(--selected)]" : "hover:bg-[var(--hover)]"
                    }`}
                  >
                    <Avatar name={p.display_name} color={p.avatar_color} avatarUrl={p.avatar_url} size={32} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{p.display_name}</div>
                      <div className="truncate text-xs text-[var(--muted)]">@{p.username}</div>
                    </div>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full border text-xs ${
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                          : "border-[var(--border)]"
                      }`}
                    >
                      {selected ? "✓" : ""}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <button type="button" className="btn-primary w-full" disabled={busy} onClick={submit}>
          {busy ? "Creating…" : "Create group"}
        </button>
      </div>
    </Modal>
  );
}
