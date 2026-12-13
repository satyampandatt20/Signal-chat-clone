"use client";

import { useEffect, useState } from "react";
import { fetchAuthorizedBlobUrl } from "@/lib/api";

export function AuthImage({
  src,
  alt = "",
  className = "",
  onClick,
}: {
  src: string;
  alt?: string;
  className?: string;
  onClick?: () => void;
}) {
  const isDirectSrc = src.startsWith("data:") || src.startsWith("blob:");
  const [blobResult, setBlobResult] = useState<{ src: string; url: string | null; failed: boolean }>({
    src,
    url: null,
    failed: false,
  });

  useEffect(() => {
    if (isDirectSrc) return;
    let cancelled = false;
    fetchAuthorizedBlobUrl(src)
      .then((url) => {
        if (!cancelled) setBlobResult({ src, url, failed: false });
      })
      .catch(() => {
        if (!cancelled) setBlobResult({ src, url: null, failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, [src, isDirectSrc]);

  const resolved = isDirectSrc ? src : blobResult.src === src ? blobResult.url : null;
  const failed = !isDirectSrc && blobResult.src === src && blobResult.failed;

  if (failed) {
    return (
      <div className="flex h-36 w-56 items-center justify-center rounded-lg bg-black/20 text-xs text-[var(--muted)]">
        Image unavailable
      </div>
    );
  }

  if (!resolved) {
    return <div className="h-44 w-60 animate-pulse rounded-lg bg-black/20" />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={resolved} alt={alt} className={className} onClick={onClick} />
  );
}
