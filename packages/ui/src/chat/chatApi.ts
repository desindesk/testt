import type {
  ChatAttachment, ChatCapabilities, ChatConversation, ChatMessage, ChatNotifyMode, ChatParticipant, ChatRealtimeEvent, ChatReferenceKind
} from '@cwos/domain';

export interface ChatShareItem {
  kind: ChatReferenceKind;
  id: string;
  label: string;
}

export interface ChatDraft {
  body: string;
  replyToId?: string | null;
  mentions: string[];
  attachments: ChatAttachment[];
  references: ChatShareItem[];
}

/** A message this device has not had confirmed by the server. */
export interface ChatOutgoing extends ChatDraft {
  id: string;
  conversationId: string;
  createdAt: string;
  state: 'pending' | 'failed';
  error?: string;
}

export type ChatClientEvent =
  | ChatRealtimeEvent
  /** Null means the conversation is no longer available to this person. */
  | { type: 'conversation'; conversationId: string; conversation: ChatConversation | null }
  | { type: 'message'; message: ChatMessage }
  | { type: 'outbox' }
  | { type: 'unread'; unread: number }
  | { type: 'connection'; online: boolean };

export interface ChatSettings {
  shareReadReceipts: boolean;
  notify: ChatNotifyMode;
}

export interface ChatMessagePage {
  messages: ChatMessage[];
  hasMore: boolean;
  changeSeq: number;
}

export interface ChatSearchResult {
  messageId: string;
  conversationId: string;
  conversationTitle: string;
  senderName: string;
  excerpt: string;
  createdAt: string;
}

export type ChatNewConversation =
  | { kind: 'direct'; accountId: string }
  | { kind: 'group'; title: string; accountIds: string[] }
  | { kind: 'project'; projectId: string }
  | { kind: 'team'; teamId: string };

/** Everything the Chat screen needs. Each call is authorised by the server. */
export interface ChatApi {
  subscribe(listener: (event: ChatClientEvent) => void): () => void;
  outgoing(conversationId: string): ChatOutgoing[];
  send(conversationId: string, draft: ChatDraft): void;
  retry(id: string): void;
  discard(id: string): void;
  capabilities(): Promise<ChatCapabilities>;
  conversations(query: { cursor?: string | null; archived?: boolean; q?: string }): Promise<{ conversations: ChatConversation[]; nextCursor: string | null }>;
  conversation(id: string): Promise<ChatConversation>;
  create(input: ChatNewConversation): Promise<ChatConversation>;
  updateGroup(id: string, input: { title?: string; addAccountIds?: string[]; removeAccountIds?: string[] }): Promise<void>;
  setState(id: string, input: { muted?: boolean; pinned?: boolean; archived?: boolean }): Promise<void>;
  participants(id: string): Promise<ChatParticipant[]>;
  messages(id: string, query: { before?: number; after?: number; around?: string; pinned?: boolean }): Promise<ChatMessagePage>;
  acknowledge(id: string, input: { readSeq?: number; deliveredSeq?: number }): Promise<void>;
  typing(id: string): Promise<void>;
  edit(id: string, messageId: string, body: string, mentions: string[]): Promise<ChatMessage>;
  remove(id: string, messageId: string): Promise<void>;
  react(id: string, messageId: string, emoji: string, active: boolean): Promise<ChatMessage>;
  pin(id: string, messageId: string, pinned: boolean): Promise<ChatMessage>;
  linkProject(id: string, messageId: string, projectId: string | null): Promise<ChatMessage>;
  forward(conversationId: string, messageId: string): Promise<void>;
  search(q: string, conversationId?: string): Promise<ChatSearchResult[]>;
  findRecords(q: string): Promise<ChatShareItem[]>;
  upload(id: string, file: File, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<ChatAttachment>;
  discardUpload(attachmentId: string): Promise<void>;
  attachmentUrl(attachmentId: string): string;
  summarise(id: string, messageIds: string[], mode: 'summary' | 'tasks', requestId: string): Promise<string>;
  link(conversationId: string, messageId: string): string;
}
