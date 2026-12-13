"use client";

import { useState } from "react";
import { apiUrl } from "@/lib/api";

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function Avatar({
  name,
  color,
  avatarUrl,
  size = 36,
  online,
  isNoteToSelf = false,
}: {
  name: string;
  color: string;
  avatarUrl?: string | null;
  size?: number;
  online?: boolean;
  isNoteToSelf?: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(avatarUrl) && !imgError;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {isNoteToSelf ? (
        <div className="flex h-full w-full items-center justify-center rounded-full bg-[#e9e2ce] text-[#5e5237]">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-[52%] w-[52%]"
          >
            <rect x="5" y="4" width="14" height="16" rx="2" />
            <line x1="8.5" y1="9" x2="15.5" y2="9" />
            <line x1="8.5" y1="13" x2="15.5" y2="13" />
            <line x1="8.5" y1="17" x2="12.5" y2="17" />
          </svg>
        </div>
      ) : showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={apiUrl(avatarUrl!)}
          alt={name}
          onError={() => setImgError(true)}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center rounded-full font-semibold text-white select-none"
          style={{ background: color || "#2C6BED", fontSize: Math.max(11, size * 0.36) }}
        >
          {initials(name || "?")}
        </div>
      )}
      {online ? (
        <span
          className="absolute bottom-0 right-0 rounded-full border-2 border-[var(--bg-list)] bg-[#2ad158]"
          style={{ width: Math.max(9, size * 0.25), height: Math.max(9, size * 0.25) }}
          title="Online"
        />
      ) : null}
    </div>
  );
}
