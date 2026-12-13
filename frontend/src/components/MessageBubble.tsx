"use client";

import { useState } from "react";
import { downloadAttachmentFile } from "@/lib/api";
import type { Conversation, Message } from "@/lib/types";
import { AuthImage } from "./AuthImage";
import {
  ICircledCheck,
  IClock,
  ICopy,
  IDownload,
  IEdit,
  IFile,
  IHeartPlus,
  IMore,
  IReply,
  ITrash,
} from "./Icons";

const EMOJIS = ["❤️", "👍", "👎", "😂", "😮", "😢"];

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MessageBubble({
  message,
  conversation,
  currentUserId,
  isFirstInGroup = true,
  isLastInGroup = true,
  highlighted = false,
  autoDownloadPhotos = true,
  onReply,
  onEdit,
  onDelete,
  onReact,
  onCopy,
  onJumpToMessage,
  onPreviewImage,
  onToast,
}: {
  message: Message;
  conversation: Conversation;
  currentUserId: number;
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
  highlighted?: boolean;
  autoDownloadPhotos?: boolean;
  onReply: (m: Message) => void;
  onEdit: (m: Message) => void;
  onDelete: (m: Message) => void;
  onReact: (messageId: number, emoji: string) => void;
  onCopy: (text: string) => void;
  onJumpToMessage: (messageId: number) => void;
  onPreviewImage: (src: string, name?: string) => void;
  onToast: (msg: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [reactOpen, setReactOpen] = useState(false);
  const [manualDownload, setManualDownload] = useState(false);

  if (message.message_type === "system") {
    return (
      <div className="my-3 flex justify-center">
        <span className="rounded-full bg-[var(--banner)] px-3 py-1 text-center text-xs text-[var(--muted)]">
          {message.body}
        </span>
      </div>
    );
  }

  const mine = message.sender_id === currentUserId;
  const sender = conversation.members.find((x) => x.user.id === message.sender_id)?.user;
  const isDeleted = Boolean(message.deleted_at);
  const imgSrc = message.attachment?.is_image ? message.attachment.url : message.image_data;

  // Signal-style stacked bubble radius
  let radiusClass = "rounded-[18px]";
  if (mine) {
    if (!isFirstInGroup && !isLastInGroup) radiusClass = "rounded-[18px] rounded-r-[5px]";
    else if (isFirstInGroup && !isLastInGroup) radiusClass = "rounded-[18px] rounded-br-[5px]";
    else if (!isFirstInGroup && isLastInGroup) radiusClass = "rounded-[18px] rounded-tr-[5px]";
  } else {
    if (!isFirstInGroup && !isLastInGroup) radiusClass = "rounded-[18px] rounded-l-[5px]";
    else if (isFirstInGroup && !isLastInGroup) radiusClass = "rounded-[18px] rounded-bl-[5px]";
    else if (!isFirstInGroup && isLastInGroup) radiusClass = "rounded-[18px] rounded-tl-[5px]";
  }

  const isSimpleText =
    !isDeleted &&
    !message.reply_preview &&
    !imgSrc &&
    !message.attachment &&
    message.body.length < 48 &&
    !message.body.includes("\n");

  return (
    <div
      id={`msg-${message.id}`}
      className={`group relative flex ${mine ? "justify-end" : "justify-start"} ${
        isLastInGroup ? "mb-2.5" : "mb-[2px]"
      } ${message.reactions.length > 0 ? "mb-4" : ""}`}
      onMouseLeave={() => {
        setMenuOpen(false);
        setReactOpen(false);
      }}
    >
      <div
        className={`relative flex max-w-[78%] sm:max-w-[66%] flex-col ${
          mine ? "items-end" : "items-start"
        }`}
      >
        {!mine && conversation.type === "group" && isFirstInGroup ? (
          <div
            className="mb-0.5 pl-3 text-[11.5px] font-semibold"
            style={{ color: sender?.avatar_color || "var(--accent)" }}
          >
            {sender?.display_name || message.sender_name || "Member"}
          </div>
        ) : null}

        <div className={`relative flex items-center gap-1.5 ${mine ? "flex-row-reverse" : "flex-row"}`}>
          <div
            onContextMenu={(e) => {
              e.preventDefault();
              if (!isDeleted) {
                setReactOpen(false);
                setMenuOpen((v) => !v);
              }
            }}
            className={`relative px-3.5 py-1.5 ${radiusClass} ${
              mine
                ? "bg-[var(--bubble-out)] text-[var(--bubble-out-text)]"
                : "bg-[var(--bubble-in)] text-[var(--bubble-in-text)]"
            } ${highlighted ? "ring-2 ring-amber-400" : ""}`}
          >
            {isDeleted ? (
              <p className="py-0.5 text-sm italic opacity-70">This message was deleted</p>
            ) : (
              <>
                {message.reply_preview ? (
                  <button
                    type="button"
                    onClick={() => onJumpToMessage(message.reply_preview!.id)}
                    className={`mb-1.5 block w-full rounded-lg border-l-[3px] px-2.5 py-1 text-left text-xs cursor-pointer ${
                      mine
                        ? "border-white/80 bg-black/15 text-white/95"
                        : "border-[var(--accent)] bg-black/5 text-[var(--text)]"
                    }`}
                  >
                    <div className="font-semibold opacity-95">{message.reply_preview.sender_name}</div>
                    <div className="truncate opacity-80">{message.reply_preview.body}</div>
                  </button>
                ) : null}

                {imgSrc ? (
                  mine || autoDownloadPhotos || manualDownload ? (
                    <div className="my-0.5 overflow-hidden rounded-xl">
                      <AuthImage
                        src={imgSrc}
                        alt={message.attachment?.original_filename || "Image attachment"}
                        className="max-h-72 w-auto cursor-pointer rounded-xl object-contain transition hover:opacity-95"
                        onClick={() =>
                          onPreviewImage(imgSrc, message.attachment?.original_filename || "Image")
                        }
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setManualDownload(true)}
                      className="my-1 flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--accent)] hover:bg-[var(--hover)] cursor-pointer"
                    >
                      <IDownload />
                      <span>
                        Download photo ({message.attachment ? formatBytes(message.attachment.file_size) : "Image"})
                      </span>
                    </button>
                  )
                ) : null}

                {message.attachment && !message.attachment.is_image ? (
                  <div
                    className={`my-1 flex items-center gap-3 rounded-xl px-3 py-2 ${
                      mine ? "bg-black/15" : "bg-[var(--bg-elevated)]"
                    }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)]/15 text-current">
                      <IFile className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {message.attachment.original_filename}
                      </div>
                      <div className="text-[11px] opacity-75">
                        {formatBytes(message.attachment.file_size)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadAttachmentFile(
                          message.attachment!.url,
                          message.attachment!.original_filename,
                        )
                      }
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-black/10 cursor-pointer"
                      title="Download file"
                      aria-label="Download file"
                    >
                      <IDownload />
                    </button>
                  </div>
                ) : null}

                {isSimpleText ? (
                  <div className="flex items-end gap-2">
                    <span className="whitespace-pre-wrap break-words text-[14.5px] leading-[20px]">
                      {message.body}
                    </span>
                    {(isLastInGroup || mine) ? (
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 pb-[1px] text-[10.5px] ${
                          mine ? "text-white/80" : "text-[var(--muted)]"
                        }`}
                      >
                        {message.edited_at ? <span>edited</span> : null}
                        {message.expires_at ? <IClock className="h-2.5 w-2.5" /> : null}
                        <span>{formatTime(message.created_at)}</span>
                        {mine ? <ICircledCheck status={message.status} className="h-3.5 w-4" /> : null}
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <>
                    {message.body ? (
                      <p className="whitespace-pre-wrap break-words text-[14.5px] leading-[20px]">
                        {message.body}
                      </p>
                    ) : null}
                    <div
                      className={`mt-1 flex items-center justify-end gap-1 text-[10.5px] ${
                        mine ? "text-white/80" : "text-[var(--muted)]"
                      }`}
                    >
                      {message.edited_at ? <span>edited</span> : null}
                      {message.expires_at ? <IClock className="h-2.5 w-2.5" /> : null}
                      <span>{formatTime(message.created_at)}</span>
                      {mine ? <ICircledCheck status={message.status} className="h-3.5 w-4" /> : null}
                    </div>
                  </>
                )}
              </>
            )}

            {message.reactions.length > 0 && !isDeleted ? (
              <div className={`absolute -bottom-3.5 ${mine ? "right-2" : "left-2"} z-10 flex gap-1`}>
                {message.reactions.map((r) => {
                  const reactedByMe = r.user_ids.includes(currentUserId);
                  return (
                    <button
                      key={r.emoji}
                      type="button"
                      onClick={() => onReact(message.id, r.emoji)}
                      className={`flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-xs shadow-sm cursor-pointer ${
                        reactedByMe
                          ? "border-[var(--accent)] bg-[var(--selected)] text-[var(--text)]"
                          : "border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)]"
                      }`}
                    >
                      <span>{r.emoji}</span>
                      {r.user_ids.length > 1 ? (
                        <span className="text-[10px] font-semibold">{r.user_ids.length}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {!isDeleted && message.id > 0 ? (
            <div
              className={`flex items-center gap-0.5 transition ${
                menuOpen || reactOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setReactOpen((v) => !v);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)] cursor-pointer"
                title="React"
                aria-label="React"
              >
                <IHeartPlus />
              </button>
              <button
                type="button"
                onClick={() => onReply(message)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)] cursor-pointer"
                title="Reply"
                aria-label="Reply"
              >
                <IReply />
              </button>
              <button
                type="button"
                onClick={() => {
                  setReactOpen(false);
                  setMenuOpen((v) => !v);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)] cursor-pointer"
                title="More"
                aria-label="More options"
              >
                <IMore />
              </button>
            </div>
          ) : null}
        </div>

        {/* Signal floating pill reaction bar (as seen in user screenshot 1) */}
        {reactOpen && !isDeleted ? (
          <div
            className={`animate-fade-up absolute -top-12 z-30 flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1.5 shadow-xl ${
              mine ? "right-0" : "left-0"
            }`}
          >
            {EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onReact(message.id, emoji);
                  setReactOpen(false);
                }}
                className="rounded-full p-1 text-lg leading-none transition hover:scale-125 hover:bg-[var(--hover)] cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>
        ) : null}

        {/* Signal dropdown context menu (as seen in user screenshot 3) */}
        {menuOpen && !isDeleted ? (
          <div
            className={`animate-fade-up absolute top-full z-30 mt-1 w-44 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-1.5 shadow-2xl ${
              mine ? "right-8" : "left-8"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                onReply(message);
                setMenuOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
            >
              <IReply />
              <span>Reply</span>
            </button>
            {message.body ? (
              <button
                type="button"
                onClick={() => {
                  onCopy(message.body);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
              >
                <ICopy />
                <span>Copy text</span>
              </button>
            ) : null}
            {mine && message.message_type === "text" ? (
              <button
                type="button"
                onClick={() => {
                  onEdit(message);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
              >
                <IEdit />
                <span>Edit</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                onToast(`Sent ${new Date(message.created_at).toLocaleString()} · Status: ${message.status}`);
                setMenuOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--hover)] cursor-pointer"
            >
              <IClock />
              <span>Info</span>
            </button>
            {mine ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(message);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-[var(--danger)] hover:bg-[var(--hover)] cursor-pointer"
              >
                <ITrash />
                <span>Delete</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
