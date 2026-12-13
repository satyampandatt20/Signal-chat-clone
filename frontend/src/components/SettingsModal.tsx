"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import type { User, UserSettings } from "@/lib/types";
import { Avatar } from "./Avatar";
import {
  IBack,
  IBell,
  IChat,
  IClock,
  IEdit,
  IHeart,
  ILaptop,
  ILock,
  ILogout,
  IMenu,
  IMoon,
  IMore,
  IPhone,
  ISettings,
  IUser,
} from "./Icons";

const COLORS = ["#2C6BED", "#4F6DF5", "#C73939", "#3A9A4A", "#C79339", "#9B59B6", "#1ABC9C", "#E67E22"];

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {description ? <div className="text-xs text-[var(--muted)]">{description}</div> : null}
      </div>
      <div className="relative inline-flex shrink-0 items-center">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <div className="h-5 w-9 rounded-full bg-[var(--border)] transition peer-checked:bg-[var(--accent)]" />
        <div className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
      </div>
    </label>
  );
}

type SettingsTab =
  | "profile"
  | "account"
  | "donate"
  | "general"
  | "appearance"
  | "chats"
  | "calls"
  | "notifications"
  | "privacy"
  | "data"
  | "backups";

export function SettingsView({
  user,
  settings,
  railCollapsed,
  onToggleRail,
  onBackToChats,
  onUserUpdated,
  onSettingsUpdated,
  onLogout,
  onToast,
}: {
  user: User;
  settings: UserSettings;
  railCollapsed: boolean;
  onToggleRail: () => void;
  onBackToChats: () => void;
  onUserUpdated: (user: User) => void;
  onSettingsUpdated: (settings: UserSettings) => void;
  onLogout: () => void;
  onToast: (msg: string) => void;
}) {
  const [tab, setTab] = useState<SettingsTab>("profile");
  const [name, setName] = useState(user.display_name);
  const [about, setAbout] = useState(user.about);
  const [color, setColor] = useState(user.avatar_color);
  const [saving, setSaving] = useState(false);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [changingPhone, setChangingPhone] = useState(false);
  const [newPhone, setNewPhone] = useState(user.phone || "");
  const [phoneOtp, setPhoneOtp] = useState("123456");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const profileDirty =
    name.trim() !== user.display_name ||
    about.trim() !== user.about ||
    color !== user.avatar_color;

  async function saveProfile() {
    if (!name.trim()) {
      onToast("Display name cannot be empty");
      return;
    }
    setSaving(true);
    try {
      const updated = await api.updateMe({
        display_name: name.trim(),
        about: about.trim(),
        avatar_color: color,
      });
      onUserUpdated(updated);
      onToast("Profile saved");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  async function patchSetting(patch: Partial<UserSettings>) {
    try {
      const updated = await api.updateSettings(patch);
      onSettingsUpdated(updated);
      onToast("Settings saved");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not save settings");
    }
  }

  const selectTab = (id: SettingsTab) => {
    setTab(id);
    setMobileShowDetail(true);
  };

  const navItem = (id: SettingsTab, label: string, icon: React.ReactNode) => (
    <button
      key={id}
      type="button"
      onClick={() => selectTab(id)}
      className={`flex w-full items-center gap-3.5 rounded-xl px-3 py-2 text-left text-[14px] transition cursor-pointer ${
        tab === id
          ? "bg-[var(--selected)] font-medium text-[var(--text)]"
          : "text-[var(--text)] hover:bg-[var(--hover)]"
      }`}
    >
      <span className="text-[var(--text)] opacity-80">{icon}</span>
      <span>{label}</span>
    </button>
  );

  const tabTitle: Record<SettingsTab, string> = {
    profile: "Profile",
    account: "Account",
    donate: "Donate to Signal",
    general: "General",
    appearance: "Appearance",
    chats: "Chats",
    calls: "Calls",
    notifications: "Notifications",
    privacy: "Privacy",
    data: "Data usage",
    backups: "Backups",
  };

  return (
    <div className="flex h-full min-w-0 flex-1 overflow-hidden bg-[var(--bg-panel)] text-[var(--text)]">
      {/* Left Settings Sidebar matching official Signal Desktop photo */}
      <aside
        className={`w-full md:w-[320px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-list)] px-3 py-3 overflow-y-auto ${
          mobileShowDetail ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="mb-3 flex items-center justify-between px-1">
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
            <h1 className="text-[22px] font-bold tracking-tight">Settings</h1>
          </div>
          <button
            type="button"
            onClick={onBackToChats}
            className="icon-btn md:hidden"
            aria-label="Back to chats"
          >
            <IBack />
          </button>
        </div>

        <button
          type="button"
          onClick={() => selectTab("profile")}
          className={`mb-2 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition cursor-pointer ${
            tab === "profile" ? "bg-[var(--selected)]" : "hover:bg-[var(--hover)]"
          }`}
        >
          <Avatar
            name={user.display_name}
            color={user.avatar_color}
            avatarUrl={user.avatar_url}
            size={44}
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14.5px] font-semibold">{user.display_name}</div>
            <div className="truncate text-xs text-[var(--muted)]">
              {user.phone || `@${user.username}`}
            </div>
          </div>
        </button>

        <div className="space-y-0.5">
          {navItem("account", "Account", <IUser />)}
          {navItem("donate", "Donate to Signal", <IHeart />)}
        </div>

        <div className="my-2.5 border-t border-[var(--border)]" />

        <div className="space-y-0.5">
          {navItem("general", "General", <ISettings />)}
          {navItem("appearance", "Appearance", <IMoon />)}
          {navItem("chats", "Chats", <IChat />)}
          {navItem("calls", "Calls", <IPhone className="h-4 w-4" />)}
          {navItem("notifications", "Notifications", <IBell />)}
          {navItem("privacy", "Privacy", <ILock className="h-4 w-4" />)}
          {navItem("data", "Data usage", <IClock className="h-4 w-4" />)}
          {navItem("backups", "Backups", <ILaptop />)}
        </div>
      </aside>

      {/* Right Settings Content */}
      <div
        className={`flex-1 flex-col overflow-y-auto bg-[var(--bg-panel)] px-5 py-5 ${
          mobileShowDetail ? "flex" : "hidden md:flex"
        }`}
      >
        <div className="mx-auto flex w-full max-w-xl items-center justify-between pb-6">
          <button
            type="button"
            onClick={() => setMobileShowDetail(false)}
            className="icon-btn md:hidden"
            aria-label="Back"
          >
            <IBack />
          </button>
          <h2 className="flex-1 text-center text-[15.5px] font-semibold">{tabTitle[tab]}</h2>
          <div className="w-9 md:hidden" />
        </div>

        {/* Profile Page matching user uploaded Signal photo */}
        {tab === "profile" ? (
          <div className="mx-auto w-full max-w-[490px] space-y-4">
            <div className="flex flex-col items-center pb-2">
              <label className="group relative cursor-pointer text-center" title="Edit photo">
                <Avatar
                  name={name || user.display_name}
                  color={color}
                  avatarUrl={user.avatar_url}
                  size={74}
                />
                <span className="mt-2 block text-[13px] font-medium text-[var(--text)] group-hover:text-[var(--accent)]">
                  Edit photo
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const updated = await api.uploadAvatar(file);
                      onUserUpdated(updated);
                      onToast("Photo updated");
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : "Upload failed");
                    }
                    e.target.value = "";
                  }}
                />
              </label>

              <div className="mt-2.5 flex items-center gap-1.5">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`h-4 w-4 rounded-full cursor-pointer transition ${
                      color === c
                        ? "ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--bg-panel)]"
                        : "opacity-75 hover:opacity-100"
                    }`}
                    style={{ background: c }}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
            </div>

            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
              <div className="flex items-center gap-3.5 px-4 py-3">
                <span className="text-[var(--muted)]">
                  <IUser />
                </span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && profileDirty) saveProfile();
                  }}
                  placeholder="Your name"
                  className="w-full bg-transparent text-[14.5px] outline-none"
                />
              </div>
              <div className="flex items-center gap-3.5 px-4 py-3">
                <span className="text-[var(--muted)]">
                  <IEdit />
                </span>
                <input
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && profileDirty) saveProfile();
                  }}
                  placeholder="About"
                  className="w-full bg-transparent text-[14.5px] outline-none"
                />
              </div>
            </div>

            <p className="px-1 text-[12px] leading-relaxed text-[var(--muted)]">
              Your profile and changes to it will be visible to people you message, contacts and groups.
            </p>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <span className="text-[15px] font-medium text-[var(--muted)]">@</span>
                  <div>
                    <div className="text-[14.5px]">@{user.username}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(`@${user.username}`);
                    onToast(`Copied @${user.username}`);
                  }}
                  className="icon-btn h-8 w-8"
                  title="Copy username"
                  aria-label="Copy username"
                >
                  <IMore />
                </button>
              </div>
            </div>

            <p className="px-1 text-[12px] leading-relaxed text-[var(--muted)]">
              People can now message you using your optional username so you don&apos;t have to give out your phone number.
            </p>

            {profileDirty ? (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={saveProfile}
                  className="btn-primary px-5 py-2 text-sm"
                >
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            ) : null}

            {/* Media auto-download on Profile page */}
            <div className="pt-2">
              <div className="mb-2 px-1 text-xs font-semibold text-[var(--muted)]">
                Media auto-download
              </div>
              <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
                <ToggleRow
                  label="Photos"
                  checked={settings.auto_download_photos}
                  onChange={(auto_download_photos) => patchSetting({ auto_download_photos })}
                />
                <ToggleRow
                  label="Videos"
                  checked={settings.auto_download_videos}
                  onChange={(auto_download_videos) => patchSetting({ auto_download_videos })}
                />
                <ToggleRow
                  label="Audio"
                  checked={settings.auto_download_audio}
                  onChange={(auto_download_audio) => patchSetting({ auto_download_audio })}
                />
                <ToggleRow
                  label="Documents"
                  checked={settings.auto_download_documents}
                  onChange={(auto_download_documents) => patchSetting({ auto_download_documents })}
                />
              </div>
            </div>
          </div>
        ) : null}

        {tab === "account" ? (
          <div className="mx-auto w-full max-w-lg space-y-4">
            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
              <div className="px-4 py-3.5 text-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium">Change phone number</div>
                    <div className="text-xs text-[var(--muted)]">{user.phone || "No phone set"}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChangingPhone((v) => !v)}
                    className="rounded-lg bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--hover)] cursor-pointer"
                  >
                    {changingPhone ? "Cancel" : "Change"}
                  </button>
                </div>
                {changingPhone ? (
                  <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
                    <input
                      className="field"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                    />
                    <div className="flex gap-2">
                      <input
                        className="field w-32 font-mono"
                        value={phoneOtp}
                        onChange={(e) => setPhoneOtp(e.target.value)}
                        placeholder="OTP 123456"
                      />
                      <button
                        type="button"
                        className="btn-primary flex-1 text-xs"
                        onClick={async () => {
                          try {
                            const updated = await api.changePhone(newPhone, phoneOtp);
                            onUserUpdated(updated);
                            setChangingPhone(false);
                            onToast("Phone number updated");
                          } catch (err) {
                            onToast(err instanceof Error ? err.message : "Could not change phone");
                          }
                        }}
                      >
                        Update phone number
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-between px-4 py-3.5 text-sm">
                <span className="font-medium">Username</span>
                <span className="text-[var(--muted)]">@{user.username}</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3.5 text-sm">
                <span className="font-medium">Linked devices</span>
                <span className="text-xs text-[var(--muted)]">Coming soon</span>
              </div>
            </div>

            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
              <button
                type="button"
                onClick={onLogout}
                className="flex w-full items-center justify-center gap-2 py-3 text-sm font-medium text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
              >
                <ILogout />
                <span>Log out</span>
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex w-full items-center justify-center gap-2 py-3 text-sm font-medium text-[var(--danger)] hover:bg-[var(--hover)] cursor-pointer"
                >
                  <span>Delete account</span>
                </button>
              ) : (
                <div className="space-y-2 p-4 text-center">
                  <p className="text-xs text-[var(--muted)]">
                    Permanently delete your account, contacts, and messages? This cannot be undone.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="btn-secondary flex-1 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.deleteAccount();
                          onToast("Account deleted");
                          onLogout();
                        } catch (err) {
                          onToast(err instanceof Error ? err.message : "Failed to delete account");
                        }
                      }}
                      className="flex-1 rounded-xl bg-[var(--danger)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                    >
                      Confirm delete account
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}

        {tab === "general" ? (
          <div className="mx-auto w-full max-w-lg space-y-4">
            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
              <div className="flex items-center justify-between px-4 py-3.5 text-sm">
                <span className="font-medium">Phone Number</span>
                <span className="text-[var(--muted)]">{user.phone || "Not set"}</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3.5 text-sm">
                <span className="font-medium">Device Name</span>
                <span className="text-[var(--muted)]">Windows</span>
              </div>
            </div>
          </div>
        ) : null}

        {tab === "appearance" ? (
          <div className="mx-auto w-full max-w-lg">
            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
              <div className="flex items-center justify-between px-4 py-3.5">
                <span className="text-sm font-medium">Theme</span>
                <select
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-3 py-1.5 text-sm outline-none"
                  value={settings.theme}
                  onChange={(e) =>
                    patchSetting({ theme: e.target.value as "light" | "dark" | "system" })
                  }
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="system">System</option>
                </select>
              </div>
              <div className="flex items-center justify-between px-4 py-3.5">
                <span className="text-sm font-medium">Chat color</span>
                <span className="h-5 w-5 rounded-full bg-[#2C6BED]" />
              </div>
            </div>
          </div>
        ) : null}

        {tab === "chats" ? (
          <div className="mx-auto w-full max-w-lg divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
            <ToggleRow
              label="Enter key sends message"
              description="Disable to insert newlines with Enter"
              checked={settings.enter_to_send}
              onChange={(enter_to_send) => patchSetting({ enter_to_send })}
            />
          </div>
        ) : null}

        {tab === "notifications" ? (
          <div className="mx-auto w-full max-w-lg divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
            <ToggleRow
              label="Message notifications"
              description="Show alerts for incoming messages"
              checked={settings.notifications_enabled}
              onChange={(notifications_enabled) => patchSetting({ notifications_enabled })}
            />
            <ToggleRow
              label="Notification sounds"
              checked={settings.sound_enabled}
              onChange={(sound_enabled) => patchSetting({ sound_enabled })}
            />
            <ToggleRow
              label="Show name and message"
              checked={settings.message_preview}
              onChange={(message_preview) => patchSetting({ message_preview })}
            />
          </div>
        ) : null}

        {tab === "privacy" ? (
          <div className="mx-auto w-full max-w-lg space-y-4">
            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
              <ToggleRow
                label="Read receipts"
                description="If disabled, you won't send or receive read receipts"
                checked={settings.read_receipts_enabled}
                onChange={(read_receipts_enabled) => patchSetting({ read_receipts_enabled })}
              />
              <ToggleRow
                label="Typing indicators"
                description="See and share when messages are being typed"
                checked={settings.typing_indicators_enabled}
                onChange={(typing_indicators_enabled) => patchSetting({ typing_indicators_enabled })}
              />
              <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div>
                  <div className="text-sm font-medium">Default timer for new chats</div>
                  <div className="text-xs text-[var(--muted)]">
                    Set a default disappearing message timer
                  </div>
                </div>
                <select
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs outline-none"
                  value={settings.default_disappearing_seconds}
                  onChange={(e) =>
                    patchSetting({ default_disappearing_seconds: Number(e.target.value) })
                  }
                >
                  <option value={0}>Off</option>
                  <option value={30}>30 seconds</option>
                  <option value={300}>5 minutes</option>
                  <option value={3600}>1 hour</option>
                </select>
              </div>
            </div>
          </div>
        ) : null}

        {tab === "data" ? (
          <div className="mx-auto w-full max-w-lg space-y-4">
            <div className="px-1 text-xs font-semibold text-[var(--muted)]">
              Media auto-download
            </div>
            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]">
              <ToggleRow
                label="Photos"
                checked={settings.auto_download_photos}
                onChange={(auto_download_photos) => patchSetting({ auto_download_photos })}
              />
              <ToggleRow
                label="Videos"
                checked={settings.auto_download_videos}
                onChange={(auto_download_videos) => patchSetting({ auto_download_videos })}
              />
              <ToggleRow
                label="Audio"
                checked={settings.auto_download_audio}
                onChange={(auto_download_audio) => patchSetting({ auto_download_audio })}
              />
              <ToggleRow
                label="Documents"
                checked={settings.auto_download_documents}
                onChange={(auto_download_documents) => patchSetting({ auto_download_documents })}
              />
            </div>
            <p className="px-1 text-xs text-[var(--muted)]">
              Voice messages and stickers are always auto-downloaded.
            </p>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3.5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium">Sent media quality</div>
                  <div className="text-xs text-[var(--muted)]">
                    Sending high quality media will use more data.
                  </div>
                </div>
                <select
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs outline-none"
                  value={settings.media_quality}
                  onChange={(e) => patchSetting({ media_quality: e.target.value })}
                >
                  <option value="standard">Standard</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>
          </div>
        ) : null}

        {tab === "donate" || tab === "calls" || tab === "backups" ? (
          <div className="mx-auto flex w-full max-w-md flex-col items-center rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-8 text-center">
            <h4 className="font-semibold">{tabTitle[tab]}</h4>
            <p className="mt-1.5 text-xs text-[var(--muted)]">Coming Soon</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
