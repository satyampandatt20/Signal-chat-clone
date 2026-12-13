"use client";

import {
  IChat,
  IMenu,
  IPhone,
  ISettings,
  IStories,
} from "./Icons";

export type NavTab = "chats" | "contacts" | "archived" | "settings";

export function SidebarNav({
  navTab,
  railCollapsed,
  onToggleCollapse,
  onSelectTab,
  unreadTotal,
  onComingSoon,
  mobileHidden,
}: {
  navTab: NavTab;
  railCollapsed: boolean;
  onToggleCollapse: () => void;
  onSelectTab: (tab: NavTab) => void;
  unreadTotal: number;
  onComingSoon: (title: string) => void;
  mobileHidden?: boolean;
}) {
  const railBtn = (active: boolean) =>
    `relative flex h-10 w-10 items-center justify-center rounded-xl transition cursor-pointer ${
      active
        ? "bg-[var(--selected)] text-[var(--text)]"
        : "text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
    }`;

  const isChatsActive = navTab === "chats" || navTab === "contacts" || navTab === "archived";

  // When collapsed on desktop, hide the entire icon rail bar except the top-left 3-line toggle
  if (railCollapsed) {
    return null;
  }

  return (
    <nav
      className={`${
        mobileHidden ? "hidden md:flex" : "flex"
      } w-full md:w-[58px] shrink-0 flex-row md:flex-col items-center justify-around md:justify-between border-t md:border-t-0 md:border-r border-[var(--border)] bg-[var(--bg-rail)] px-2 py-1.5 md:py-3 order-2 md:order-1`}
      aria-label="Primary Navigation"
    >
      <div className="flex flex-row md:flex-col items-center gap-1.5 md:gap-2">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden md:flex h-10 w-10 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)] cursor-pointer"
          title="Hide navigation bar"
          aria-label="Hide navigation bar"
        >
          <IMenu />
        </button>

        <button
          type="button"
          onClick={() => onSelectTab("chats")}
          className={railBtn(isChatsActive)}
          title="Chats"
          aria-label="Chats"
        >
          <IChat filled={isChatsActive} />
          {unreadTotal > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 min-w-[17px] rounded-full bg-[var(--accent)] px-1 text-center text-[10px] font-semibold leading-[17px] text-white">
              {unreadTotal > 99 ? "99+" : unreadTotal}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => onComingSoon("Calls")}
          className={railBtn(false)}
          title="Calls"
          aria-label="Calls"
        >
          <IPhone className="h-[19px] w-[19px]" />
        </button>

        <button
          type="button"
          onClick={() => onComingSoon("Stories")}
          className={railBtn(false)}
          title="Stories"
          aria-label="Stories"
        >
          <IStories />
        </button>
      </div>

      <div className="flex flex-row md:flex-col items-center">
        <button
          type="button"
          onClick={() => onSelectTab(navTab === "settings" ? "chats" : "settings")}
          className={railBtn(navTab === "settings")}
          title="Settings"
          aria-label="Settings"
        >
          <ISettings />
        </button>
      </div>
    </nav>
  );
}
