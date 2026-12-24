import React, { useEffect, useState } from 'react';
import type { ChatAttachment, ChatMessage } from '@cwos/domain';
import { AttachIcon, CloseIcon } from '../components/Icons';
import { Avatar as AntAvatar, Button } from 'antd';

export const QUICK_REACTIONS = ['👍', '❤️', '😂', '🎉', '👀', '✅'];
/** A small everyday set. The operating system's emoji keyboard covers the rest. */
export const EMOJI = [
  '😀', '😄', '😂', '🙂', '😉', '😊', '😍', '🤔', '😅', '😮', '😢', '😬', '🙄', '😎', '🤝', '👍', '👎', '👏', '🙌', '🙏', '💪', '👋', '👀', '❤️',
  '🔥', '🎉', '✅', '❌', '⚠️', '❓', '❗', '💡', '📐', '📏', '✏️', '📝', '📅', '⏰', '🏗️', '🏠', '🏢', '🧱', '🪵', '🌿', '☀️', '☕'
];

export const initials = (name: string) => {
  const parts = name.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts.at(-1)![0] : parts[0]?.[1] ?? '')).toUpperCase() || '?';
};

export const Avatar: React.FC<{ name: string; size?: number }> = ({ name, size = 36 }) => (
  <AntAvatar size={size} className="cw-chat-avatar" aria-hidden="true" style={{ backgroundColor: 'var(--cw-avatar-bg)', fontSize: size * 0.36, flexShrink: 0 }}>
    {initials(name)}
  </AntAvatar>
);

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
export function dayLabel(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, now)) return 'Today';
  if (sameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
export const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
export function listTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  return sameDay(date, now) ? timeLabel(iso) : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

const REF_LABEL = { project: 'Project', task: 'Task', meeting: 'Meeting', note: 'Note', project_file: 'Project file', library_document: 'Library document' } as const;
export const referenceLabel = (kind: keyof typeof REF_LABEL) => REF_LABEL[kind];

/** Message text with links and mentions. Everything is rendered as text, never as HTML. */
export const MessageText: React.FC<{
  body: string;
  mentionNames: string[];
  externalLinks: boolean;
  onOpenLink: (url: string) => boolean;
}> = ({ body, mentionNames, externalLinks, onOpenLink }) => {
  const names = mentionNames.map((n) => `@${n}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(https?://[^\\s<>"']+${names.length ? `|${names.join('|')}` : ''})`, 'gu');
  return (
    <>
      {body.split(pattern).map((part, i) => {
        if (i % 2 === 0) return part;
        if (part.startsWith('@')) return <span key={i} className="cw-chat-mention">{part}</span>;
        const internal = typeof window !== 'undefined' && part.startsWith(`${window.location.origin}/`);
        // The desktop window blocks outside pages, so show those addresses as plain text there.
        if (!internal && !externalLinks) return part;
        return (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" onClick={(event) => { if (internal && onOpenLink(part)) event.preventDefault(); }}>
            {part}
          </a>
        );
      })}
    </>
  );
};

export const AttachmentChip: React.FC<{
  name: string;
  detail?: string;
  progress?: number;
  error?: string;
  onRemove?: () => void;
  onOpen?: () => void;
  previewUrl?: string;
}> = ({ name, detail, progress, error, onRemove, onOpen, previewUrl }) => {
  const content = (
    <>
      {previewUrl ? <img src={previewUrl} alt="" width={28} height={28} /> : <AttachIcon size={15} />}
      <span className="cw-attachment-text">
        <span className="cw-attachment-name">{name}</span>
        {error ?? detail ? <span className={error ? 'cw-attachment-error' : 'cw-attachment-detail'} role={error ? 'alert' : undefined}>{error ?? detail}</span> : null}
      </span>
    </>
  );
  return (
    <span className="cw-attachment" title={name}>
      {onOpen ? <Button type="text" className="cw-attachment-open" onClick={onOpen}>{content}</Button> : content}
      {progress !== undefined && !error ? (
        <span className="cw-attachment-progress" role="progressbar" aria-label={`Uploading ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <span style={{ width: `${progress * 100}%` }} />
        </span>
      ) : null}
      {onRemove ? <Button type="text" className="cw-attachment-remove" aria-label={`Remove ${name}`} title="Remove" onClick={onRemove}><CloseIcon size={11} /></Button> : null}
    </span>
  );
};

/** Object URLs for image files, released when the files change or the component goes away. */
export function useImagePreview(file: File | null): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!file || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => { URL.revokeObjectURL(next); setUrl(undefined); };
  }, [file]);
  return url;
}

export const isImageAttachment = (a: ChatAttachment) => a.kind === 'upload' && Boolean(a.mediaType?.startsWith('image/'));
export const canEditMessage = (m: ChatMessage, me: string, windowMs: number) =>
  m.sender.accountId === me && !m.deletedAt && !m.isForwarded && Date.now() - Date.parse(m.createdAt) < windowMs;
