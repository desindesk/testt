export type ChatConversationKind = 'direct' | 'group' | 'project' | 'team';
export type ChatReferenceKind = 'project' | 'task' | 'meeting' | 'note' | 'project_file' | 'library_document';
export type ChatNotifyMode = 'all' | 'mentions' | 'none';

export const CHAT_MAX_BODY = 8000;
export const CHAT_PAGE_SIZE = 40;
export const CHAT_MAX_ATTACHMENTS = 10;
export const CHAT_MAX_GROUP_MEMBERS = 250;
/** Senders can correct a message for a day. Deleting their own message has no limit. */
export const CHAT_EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface ChatPerson {
  accountId: string;
  displayName: string;
}

export interface ChatParticipant extends ChatPerson {
  isOwner: boolean;
  deliveredSeq: number;
  /** Null when either person has turned read receipts off. */
  readSeq: number | null;
}

export interface ChatAttachment {
  id: string;
  kind: 'upload' | 'reference';
  refKind: ChatReferenceKind | null;
  refId: string | null;
  refProjectId: string | null;
  /** Null when the reader cannot open the shared record. */
  label: string | null;
  mediaType: string | null;
  byteSize: number | null;
  accessible: boolean;
}

export interface ChatReaction {
  emoji: string;
  count: number;
  mine: boolean;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  seq: number;
  changeSeq: number;
  sender: ChatPerson;
  body: string;
  replyTo: { id: string; senderName: string; excerpt: string } | null;
  isForwarded: boolean;
  mentions: string[];
  linkedProject: { id: string; name: string } | null;
  pinned: boolean;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  reactions: ChatReaction[];
  attachments: ChatAttachment[];
}

export interface ChatConversation {
  id: string;
  kind: ChatConversationKind;
  title: string;
  projectId: string | null;
  teamId: string | null;
  lastSeq: number;
  changeSeq: number;
  lastMessageAt: string;
  lastMessage: { senderName: string; mine: boolean; excerpt: string } | null;
  readSeq: number;
  /** Capped at 100; show "99+" above 99. */
  unreadCount: number;
  muted: boolean;
  pinned: boolean;
  archived: boolean;
  canPost: boolean;
  canManage: boolean;
}

export interface ChatCapabilities {
  /** `canTurnOn`: this person may allow uploads in Organisation Settings. */
  uploads: { enabled: boolean; reason: string | null; canTurnOn: boolean; maxBytes: number; accept: string[] };
  aiAvailable: boolean;
}

/** Realtime events name a conversation and nothing else. Content always comes from an authorised read. */
export type ChatRealtimeEvent =
  | { type: 'ready' }
  | { type: 'changed'; conversationId: string }
  | { type: 'receipt'; conversationId: string }
  | { type: 'typing'; conversationId: string; accountId: string };

export type ChatDeliveryState = 'pending' | 'failed' | 'sent' | 'delivered' | 'read';

/** Sent means the server stored it. Delivered and read need an acknowledgement from everyone else. */
export function chatDeliveryState(seq: number, others: Pick<ChatParticipant, 'deliveredSeq' | 'readSeq'>[]): ChatDeliveryState {
  if (others.length === 0) return 'sent';
  if (others.every((p) => p.readSeq !== null && p.readSeq >= seq)) return 'read';
  if (others.every((p) => p.deliveredSeq >= seq)) return 'delivered';
  return 'sent';
}

export function chatExcerpt(body: string, attachments = 0): string {
  const text = body.replace(/\s+/g, ' ').trim();
  if (!text) return attachments > 0 ? (attachments === 1 ? 'Attachment' : `${attachments} attachments`) : '';
  return text.length > 120 ? `${text.slice(0, 119)}…` : text;
}

export const chatDirectKey = (a: string, b: string) => [a, b].sort().join(':');

/** A single emoji, including skin tones, flags and joined sequences. */
export const isChatEmoji = (value: string) =>
  value.length <= 32 && /^(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|️|‍\p{Extended_Pictographic})*)$/u.test(value);

/** Merges a page or a change set into ordered messages, replacing older copies of the same message. */
export function mergeChatMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  if (incoming.length === 0) return current;
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const message of incoming) {
    const existing = byId.get(message.id);
    if (!existing || message.changeSeq >= existing.changeSeq) byId.set(message.id, message);
  }
  return [...byId.values()].sort((a, b) => a.seq - b.seq);
}
