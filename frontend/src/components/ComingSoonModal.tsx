"use client";

import { ILaptop, IPhone, IStories, IVideo } from "./Icons";
import { Modal } from "./Modal";

export function ComingSoonModal({
  feature,
  onClose,
}: {
  feature: string;
  onClose: () => void;
}) {
  const icon =
    feature.toLowerCase().includes("voice") || feature === "Calls" ? (
      <IPhone />
    ) : feature.toLowerCase().includes("video") ? (
      <IVideo />
    ) : feature === "Stories" ? (
      <IStories />
    ) : (
      <ILaptop />
    );

  return (
    <Modal title={feature} onClose={onClose}>
      <div className="flex flex-col items-center py-4 text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent)]/12 text-[var(--accent)]">
          {icon}
        </div>
        <h3 className="text-base font-semibold">Coming Soon</h3>
        <p className="mt-1.5 max-w-xs text-sm text-[var(--muted)]">
          {feature} will be available in a future update.
        </p>
        <button type="button" onClick={onClose} className="btn-primary mt-5 px-6">
          OK
        </button>
      </div>
    </Modal>
  );
}
