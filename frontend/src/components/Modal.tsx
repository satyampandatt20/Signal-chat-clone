"use client";

import { useEffect } from "react";
import { IClose } from "./Icons";

export function Modal({
  title,
  children,
  onClose,
  maxWidth = "max-w-md",
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  maxWidth?: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className={`animate-fade-up w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5 text-[var(--text)] shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <IClose />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
