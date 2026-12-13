"use client";

import { useState } from "react";
import type { Conversation, User } from "@/lib/types";
import { Avatar } from "./Avatar";
import {
  IBack,
  IBell,
  IBellOff,
  IClock,
  IEdit,
  IGroup,
  ILock,
  IPhone,
  IPlus,
  ISearch,
  IShield,
  ITrash,
  IUser,
  IVerifiedBadge,
  IVideo,
} from "./Icons";

const GROUP_COLORS = ["#2C6BED", "#4F6DF5", "#C73939", "#3A9A4A", "#C79339", "#9B59B6"];

export function InfoPanel({
  conversation,
  currentUser,
  contacts,
  allConversations,
  onlineMap,
  onClose,
  onOpenConversation,
  onComingSoon,
  onSetDisappearing,
  onToggleMute,
  onUpdateGroup,
  onAddMembers,
  onAddPersonToGroup,
  onRemoveMember,
  onUpdateMemberRole,
  onSetNickname,
  onBlockUser,
  onUnblockUser,
  onReportSpam,
  onEndGroup,
  onToast,
}: {
  conversation: Conversation;
  currentUser: User;
  contacts: User[];
  allConversations: Conversation[];
  onlineMap: Record<number, boolean>;
  onClose: () => void;
  onOpenConversation: (id: number) => void;
  onComingSoon: (f: string) => void;
  onSetDisappearing: (seconds: number) => Promise<void>;
  onToggleMute: () => Promise<void>;
  onUpdateGroup: (data: {
    name?: string;
    description?: string;
    avatar_color?: string;
    group_link_enabled?: boolean;
    permissions_mode?: string;
  }) => Promise<void>;
  onAddMembers: (memberIds: number[]) => Promise<void>;
  onAddPersonToGroup: (groupId: number, personId: number) => Promise<void>;
  onRemoveMember: (userId: number) => Promise<void>;
  onUpdateMemberRole: (userId: number, role: "admin" | "member") => Promise<void>;
  onSetNickname: (userId: number, nickname: string | null) => Promise<void>;
  onBlockUser: (userId: number) => Promise<void>;
  onUnblockUser: (userId: number) => Promise<void>;
  onReportSpam: (targetUserId?: number) => Promise<void>;
  onEndGroup: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [editingGroup, setEditingGroup] = useState(false);
  const [groupName, setGroupName] = useState(conversation.name || "");
  const [groupDesc, setGroupDesc] = useState(conversation.description || "");
  const [groupColor, setGroupColor] = useState(conversation.avatar_color);
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [showAddToGroup, setShowAddToGroup] = useState(false);
  const [editingNickname, setEditingNickname] = useState(false);
  const [nicknameVal, setNicknameVal] = useState(conversation.nickname || "");
  const [memberSearch, setMemberSearch] = useState("");
  const [showSafety, setShowSafety] = useState(false);
  const [showRequestsInfo, setShowRequestsInfo] = useState(false);

  const isNoteToSelf = conversation.type === "direct" && conversation.members.length === 1;
  const myMembership = conversation.members.find((m) => m.user.id === currentUser.id);
  const isAdmin = myMembership?.role === "admin";
  const other =
    conversation.type === "direct"
      ? conversation.members.find((m) => m.user.id !== currentUser.id)?.user
      : null;
  const otherOnline = other ? onlineMap[other.id] ?? other.online : false;

  const nonMembers = contacts.filter((c) => !conversation.members.some((m) => m.user.id === c.id));
  const filteredMembers = conversation.members.filter((m) =>
    `${m.user.display_name} ${m.user.username}`.toLowerCase().includes(memberSearch.trim().toLowerCase()),
  );

  // Groups where current user is admin and `other` is not yet a member
  const eligibleGroupsToAdd = other
    ? allConversations.filter(
        (g) =>
          g.type === "group" &&
          !g.is_ended &&
          g.members.some((m) => m.user.id === currentUser.id && m.role === "admin") &&
          !g.members.some((m) => m.user.id === other.id),
      )
    : [];

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[var(--bg-panel)]">
      {/* Top bar matching uploaded screenshots 2 & 4 with upper-right edit pen for groups */}
      <header className="flex items-center justify-between px-4 py-3">
        <button type="button" onClick={onClose} className="icon-btn" aria-label="Back to chat">
          <IBack />
        </button>
        {conversation.type === "group" && isAdmin ? (
          <button
            type="button"
            onClick={() => setEditingGroup((v) => !v)}
            className="icon-btn"
            title="Edit group name & description"
            aria-label="Edit group"
          >
            <IEdit />
          </button>
        ) : (
          <div className="w-9" />
        )}
      </header>

      <div className="mx-auto w-full max-w-xl px-4 pb-10">
        {/* Centered Header Avatar + Title + Quick Actions */}
        <div className="flex flex-col items-center pb-5 text-center">
          <Avatar
            name={conversation.title}
            color={conversation.avatar_color}
            avatarUrl={conversation.avatar_url}
            size={76}
            online={otherOnline}
            isNoteToSelf={isNoteToSelf}
          />
          <div className="mt-3 flex items-center gap-1.5">
            <h2 className="text-xl font-semibold">{conversation.title}</h2>
            {isNoteToSelf ? <IVerifiedBadge className="h-4 w-4" /> : null}
          </div>

          {other ? (
            <div className="mt-1 space-y-1">
              <p className="text-xs text-[var(--muted)]">
                @{other.username} {other.phone ? `· ${other.phone}` : ""}
              </p>
              {other.about ? <p className="text-sm text-[var(--text)] opacity-85">{other.about}</p> : null}
            </div>
          ) : conversation.type === "group" ? (
            <button
              type="button"
              onClick={() => isAdmin && setEditingGroup((v) => !v)}
              className="mt-1 text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              {conversation.description || (isAdmin ? "Add group description…" : "Group chat")}
            </button>
          ) : null}

          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onComingSoon("Video calls")}
              className="flex w-16 flex-col items-center gap-1 rounded-xl bg-[var(--bg-elevated)] py-2.5 text-xs shadow-xs hover:bg-[var(--hover)] cursor-pointer"
            >
              <IVideo className="h-4 w-4" />
              <span>Video</span>
            </button>
            {other ? (
              <button
                type="button"
                onClick={() => onComingSoon("Audio calls")}
                className="flex w-16 flex-col items-center gap-1 rounded-xl bg-[var(--bg-elevated)] py-2.5 text-xs shadow-xs hover:bg-[var(--hover)] cursor-pointer"
              >
                <IPhone className="h-4 w-4" />
                <span>Audio</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onToggleMute}
              className={`flex w-16 flex-col items-center gap-1 rounded-xl py-2.5 text-xs shadow-xs cursor-pointer ${
                conversation.is_muted
                  ? "bg-[var(--selected)] text-[var(--accent)]"
                  : "bg-[var(--bg-elevated)] hover:bg-[var(--hover)]"
              }`}
            >
              {conversation.is_muted ? <IBellOff /> : <IBell />}
              <span>{conversation.is_muted ? "Muted" : "Mute"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex w-16 flex-col items-center gap-1 rounded-xl bg-[var(--bg-elevated)] py-2.5 text-xs shadow-xs hover:bg-[var(--hover)] cursor-pointer"
            >
              <ISearch />
              <span>Search</span>
            </button>
          </div>
        </div>

        {/* Inline Edit Group Card (Admin only) */}
        {editingGroup && isAdmin ? (
          <div className="mb-4 space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              Edit group name & description
            </div>
            <input
              className="field"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name"
            />
            <textarea
              className="field min-h-16"
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              placeholder="Group description"
            />
            <div className="flex items-center gap-2">
              {GROUP_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setGroupColor(c)}
                  className={`h-6 w-6 rounded-full cursor-pointer ${
                    groupColor === c
                      ? "ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--bg-elevated)]"
                      : ""
                  }`}
                  style={{ background: c }}
                />
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-primary flex-1 text-xs"
                onClick={async () => {
                  await onUpdateGroup({ name: groupName, description: groupDesc, avatar_color: groupColor });
                  setEditingGroup(false);
                }}
              >
                Save changes
              </button>
              <button type="button" className="btn-secondary text-xs" onClick={() => setEditingGroup(false)}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        {/* Contact Nickname Card (for 1-on-1 chats) */}
        {other ? (
          <div className="mb-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <IUser />
                <div>
                  <div className="text-sm font-medium">Nickname</div>
                  <div className="text-xs text-[var(--muted)]">
                    {conversation.nickname || "None set"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingNickname((v) => !v)}
                className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                {editingNickname ? "Cancel" : conversation.nickname ? "Edit" : "Set"}
              </button>
            </div>
            {editingNickname ? (
              <div className="mt-2.5 flex gap-2 border-t border-[var(--border)] pt-2.5">
                <input
                  className="field flex-1"
                  value={nicknameVal}
                  onChange={(e) => setNicknameVal(e.target.value)}
                  placeholder="Enter nickname"
                />
                <button
                  type="button"
                  className="btn-primary text-xs"
                  onClick={async () => {
                    await onSetNickname(other.id, nicknameVal.trim() || null);
                    setEditingNickname(false);
                  }}
                >
                  Save
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Grouped Card 1: Disappearing messages, Chat color, Sounds & notifications */}
        <div className="mb-4 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="flex items-start gap-3">
              <IClock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--muted)]" />
              <div>
                <div className="text-sm font-medium">Disappearing messages</div>
                <div className="text-xs text-[var(--muted)]">
                  When enabled, messages sent and received will disappear after they&apos;ve been seen.
                </div>
              </div>
            </div>
            <select
              className="rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs font-medium outline-none"
              value={conversation.disappearing_seconds}
              onChange={(e) => onSetDisappearing(Number(e.target.value))}
            >
              <option value={0}>Off</option>
              <option value={30}>30 seconds</option>
              <option value={300}>5 minutes</option>
              <option value={3600}>1 hour</option>
              <option value={86400}>24 hours</option>
            </select>
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <IEdit />
              <span className="text-sm font-medium">Chat color</span>
            </div>
            <button
              type="button"
              onClick={() => conversation.type === "group" && isAdmin && setEditingGroup(true)}
              className="h-5 w-5 rounded-full border border-black/10"
              style={{ background: conversation.avatar_color }}
              title={conversation.type === "group" && isAdmin ? "Edit group color" : "Chat color"}
            />
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-[var(--hover)] cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <IBell />
              <span className="text-sm font-medium">Sounds &amp; notifications</span>
            </div>
            <span className="text-xs text-[var(--muted)]">{conversation.is_muted ? "Muted" : "On"}</span>
          </button>
        </div>

        {/* Contact: Groups in common + Add to a group */}
        {other ? (
          <div className="mb-4">
            <div className="mb-2 px-1 text-xs font-semibold text-[var(--muted)]">
              {(conversation.common_groups?.length || 0)} group(s) in common
            </div>
            <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]">
              <div className="px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddToGroup((v) => !v)}
                  className="flex w-full items-center gap-3 py-1 text-left text-sm font-medium hover:text-[var(--accent)] cursor-pointer"
                >
                  <IPlus />
                  <span>Add to a group</span>
                </button>
                {showAddToGroup ? (
                  <div className="mt-2 space-y-1 border-t border-[var(--border)] pt-2">
                    {eligibleGroupsToAdd.length === 0 ? (
                      <p className="py-1 text-xs text-[var(--muted)]">
                        No other admin groups available to add {other.display_name}.
                      </p>
                    ) : (
                      eligibleGroupsToAdd.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={async () => {
                            await onAddPersonToGroup(g.id, other.id);
                            setShowAddToGroup(false);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm hover:bg-[var(--hover)] cursor-pointer"
                        >
                          <Avatar name={g.title} color={g.avatar_color} size={28} />
                          <span className="flex-1 truncate">{g.title}</span>
                          <span className="text-xs font-medium text-[var(--accent)]">+ Add</span>
                        </button>
                      ))
                    )}
                  </div>
                ) : null}
              </div>

              {(conversation.common_groups || []).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onOpenConversation(g.id)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--hover)] cursor-pointer"
                >
                  <Avatar name={g.title} color={g.avatar_color} size={34} />
                  <span className="flex-1 truncate text-sm font-medium">{g.title}</span>
                  <span className="text-xs text-[var(--muted)]">›</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* Group: Members + Group link + Requests & invites + Permissions */}
        {conversation.type === "group" ? (
          <>
            <div className="mb-4">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-[var(--muted)]">
                  {conversation.members.length} members
                </span>
                <input
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search members"
                  className="w-32 rounded-full bg-[var(--bg-input)] px-2.5 py-1 text-xs outline-none"
                />
              </div>

              <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]">
                {isAdmin && nonMembers.length > 0 ? (
                  <div className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => setShowAddMembers((v) => !v)}
                      className="flex w-full items-center gap-3 py-1 text-left text-sm font-medium hover:text-[var(--accent)] cursor-pointer"
                    >
                      <IPlus />
                      <span>Add members</span>
                    </button>
                    {showAddMembers ? (
                      <div className="mt-2 space-y-1 border-t border-[var(--border)] pt-2">
                        {nonMembers.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={async () => {
                              await onAddMembers([p.id]);
                              setShowAddMembers(false);
                            }}
                            className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm hover:bg-[var(--hover)] cursor-pointer"
                          >
                            <Avatar name={p.display_name} color={p.avatar_color} avatarUrl={p.avatar_url} size={28} />
                            <span className="flex-1 truncate">{p.display_name}</span>
                            <span className="text-xs font-medium text-[var(--accent)]">+ Add</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {filteredMembers.map((m) => (
                  <div key={m.user.id} className="flex items-center gap-3 px-4 py-2.5">
                    <Avatar
                      name={m.user.display_name}
                      color={m.user.avatar_color}
                      avatarUrl={m.user.avatar_url}
                      size={36}
                      online={onlineMap[m.user.id] ?? m.user.online}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {m.user.id === currentUser.id ? "You" : m.user.display_name}
                      </div>
                      <div className="truncate text-xs text-[var(--muted)]">
                        @{m.user.username} {m.user.phone ? `· ${m.user.phone}` : ""}
                      </div>
                    </div>
                    <span className="text-xs text-[var(--muted)]">
                      {m.role === "admin" ? "Admin" : ""}
                    </span>
                    {isAdmin && m.user.id !== currentUser.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateMemberRole(m.user.id, m.role === "admin" ? "member" : "admin")
                          }
                          className="rounded-lg bg-[var(--bg-input)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--hover)] cursor-pointer"
                        >
                          {m.role === "admin" ? "Demote" : "Make admin"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveMember(m.user.id)}
                          className="rounded-lg bg-[var(--bg-input)] px-2 py-1 text-[11px] font-medium text-[var(--danger)] hover:bg-red-500/10 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            {/* Group Link, Requests & Invites, Permissions (matching uploaded pics 2 & 4) */}
            <div className="mb-4 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]">
              <div className="px-4 py-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <IGroup />
                    <div>
                      <div className="text-sm font-medium">Group link</div>
                      {conversation.group_link_enabled && conversation.group_link_token ? (
                        <button
                          type="button"
                          onClick={() => {
                            const url = `https://signal.group/#${conversation.group_link_token}`;
                            navigator.clipboard?.writeText(url);
                            onToast("Group invite link copied");
                          }}
                          className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          Copy link (signal.group/#{conversation.group_link_token.slice(0, 8)}…)
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() =>
                      onUpdateGroup({ group_link_enabled: !conversation.group_link_enabled })
                    }
                    className="text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
                  >
                    {conversation.group_link_enabled ? "On" : "Off"}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowRequestsInfo((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-[var(--hover)] cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <IUser />
                  <span className="text-sm font-medium">Requests &amp; invites</span>
                </div>
                <span className="text-xs text-[var(--muted)]">0</span>
              </button>
              {showRequestsInfo ? (
                <div className="bg-[var(--bg-panel)] px-4 py-2.5 text-xs text-[var(--muted)]">
                  No pending join requests or invites for this group.
                </div>
              ) : null}

              <div className="flex items-center justify-between px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <ILock className="h-4 w-4" />
                  <span className="text-sm font-medium">Permissions</span>
                </div>
                <select
                  disabled={!isAdmin}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-2.5 py-1 text-xs outline-none disabled:opacity-60"
                  value={conversation.permissions_mode || "all_members"}
                  onChange={(e) => onUpdateGroup({ permissions_mode: e.target.value })}
                >
                  <option value="all_members">All members</option>
                  <option value="admins_only">Only admins</option>
                </select>
              </div>
            </div>
          </>
        ) : null}

        {/* Safety Number */}
        <div className="mb-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3.5">
          <button
            type="button"
            onClick={() => setShowSafety((v) => !v)}
            className="flex w-full items-center justify-between text-left text-sm font-medium cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <IShield className="h-4 w-4 text-[var(--accent)]" />
              <span>View safety number</span>
            </span>
            <span className="text-xs text-[var(--muted)]">{showSafety ? "Hide" : "›"}</span>
          </button>
          {showSafety ? (
            <div className="mt-2.5 border-t border-[var(--border)] pt-2.5 text-xs text-[var(--muted)]">
              <p className="font-mono tracking-wider text-[var(--text)]">
                48219 03941 88210 55412 19204 66712
              </p>
              <p className="mt-1">
                Compare this safety number with your contact to verify security.
              </p>
            </div>
          ) : null}
        </div>

        {/* Red Danger Actions at bottom matching Signal screenshots */}
        {other ? (
          <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]">
            <button
              type="button"
              onClick={() =>
                conversation.is_blocked ? onUnblockUser(other.id) : onBlockUser(other.id)
              }
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-[var(--danger)] hover:bg-[var(--hover)] cursor-pointer"
            >
              <ILock className="h-4 w-4" />
              <span>{conversation.is_blocked ? "Unblock" : "Block"}</span>
            </button>
            <button
              type="button"
              onClick={() => onReportSpam(other.id)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-[var(--danger)] hover:bg-[var(--hover)] cursor-pointer"
            >
              <ITrash />
              <span>Report spam</span>
            </button>
          </div>
        ) : null}

        {conversation.type === "group" ? (
          <div className="space-y-3">
            <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]">
              <button
                type="button"
                onClick={() => onRemoveMember(currentUser.id)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-[var(--danger)] hover:bg-[var(--hover)] cursor-pointer"
              >
                <ITrash />
                <span>Leave group</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onReportSpam(undefined);
                  await onRemoveMember(currentUser.id);
                }}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-[var(--danger)] hover:bg-[var(--hover)] cursor-pointer"
              >
                <ILock className="h-4 w-4" />
                <span>Block group</span>
              </button>
              <button
                type="button"
                onClick={() => onReportSpam(undefined)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-[var(--danger)] hover:bg-[var(--hover)] cursor-pointer"
              >
                <ITrash />
                <span>Report spam</span>
              </button>
            </div>

            {isAdmin && !conversation.is_ended ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]">
                <button
                  type="button"
                  onClick={onEndGroup}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium text-[var(--danger)] hover:bg-[var(--hover)] cursor-pointer"
                >
                  <ITrash />
                  <span>End group</span>
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
