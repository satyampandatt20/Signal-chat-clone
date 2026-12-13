"use client";

import { useState, useSyncExternalStore } from "react";
import { ChatApp } from "@/components/ChatApp";
import { Onboarding } from "@/components/Onboarding";
import { getToken } from "@/lib/api";

const emptySubscribe = () => () => {};

export default function Home() {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const [authed, setAuthed] = useState<boolean | null>(null);

  if (!isClient) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f5f7] text-[#686b73]">
        Loading Signal…
      </div>
    );
  }

  const isLoggedIn = authed ?? Boolean(getToken());

  if (!isLoggedIn) {
    return (
      <Onboarding
        onAuthed={() => {
          setAuthed(true);
        }}
      />
    );
  }

  return (
    <ChatApp
      onLoggedOut={() => {
        setAuthed(false);
      }}
    />
  );
}
