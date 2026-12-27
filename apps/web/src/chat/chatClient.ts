import { linkTo, pageOfLink } from '@cwos/ui';
import { CHAT_OUTBOX_PREFIX } from './chatStorage';
import { mergeRequests } from './mergeRequests';
import type { ChatAttachment, ChatCapabilities, ChatConversation, ChatMessage, ChatParticipant, ChatRealtimeEvent, ChatReferenceKind } from '@cwos/domain';
import type { ChatApi, ChatClientEvent, ChatMessagePage, ChatOutgoing, ChatSearchResult, ChatSettings, ChatShareItem } from '@cwos/ui';
import { ApiClientError, apiFetch, webApiClient } from '../api/client';

const ROOT = '/v1/chat';
const RETRY_STEPS_MS = [1000, 2000, 5000, 10_000, 30_000];
/** The server sends a heartbeat every 25 seconds. */
const SILENCE_LIMIT_MS = 70_000;
const outboxKey = (accountId: string, orgId: string) => `${CHAT_OUTBOX_PREFIX}${accountId}:${orgId}`;
const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

/**
 * Talks to the Chat API for one signed-in person. Messages are kept in memory only. Unsent messages are also kept in
 * this tab's session storage, so a reload does not lose them, and are cleared at sign-out.
 */
export function createChatClient(accountId: string, orgId: string) {
  const listeners = new Set<(event: ChatClientEvent) => void>();
  const emit = (event: ChatClientEvent) => { for (const listener of [...listeners]) listener(event); };
  const storageKey = outboxKey(accountId, orgId);
  let outbox: ChatOutgoing[] = [];
  try {
    outbox = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]') as ChatOutgoing[];
  } catch {
    // Storage can be unavailable; messages still queue in memory.
  }
  let stopped = true;
  let stream: AbortController | null = null;
  let attempt = 0;
  let retryTimer: number | undefined;
  let flushing = false;

  const saveOutbox = () => {
    try {
      if (outbox.length) sessionStorage.setItem(storageKey, JSON.stringify(outbox));
      else sessionStorage.removeItem(storageKey);
    } catch {
      // Still queued in memory.
    }
    emit({ type: 'outbox' });
  };

  const refreshUnread = mergeRequests(async () => {
    const { unread } = await apiFetch<{ unread: number }>(`${ROOT}/unread`);
    emit({ type: 'unread', unread });
  }, 400);

  /** One read per burst of changes. It updates the list and confirms delivery to this device. */
  const refreshers = new Map<string, () => void>();
  const refreshConversation = (id: string) => {
    let refresh = refreshers.get(id);
    if (!refresh) {
      refresh = mergeRequests(async () => {
        try {
          const conversation = await api.conversation(id);
          emit({ type: 'conversation', conversationId: id, conversation });
          if (conversation.unreadCount > 0) await api.acknowledge(id, { deliveredSeq: conversation.lastSeq });
        } catch (error) {
          if (error instanceof ApiClientError && error.statusCode === 404) emit({ type: 'conversation', conversationId: id, conversation: null });
        } finally {
          refreshers.delete(id);
        }
      }, 150);
      refreshers.set(id, refresh);
    }
    refresh();
  };

  /** After time away: brings the recent list up to date and confirms delivery of what was missed. */
  const catchUp = mergeRequests(async () => {
    const { conversations } = await api.conversations({});
    for (const item of conversations) {
      emit({ type: 'conversation', conversationId: item.id, conversation: item });
      if (item.unreadCount > 0) await api.acknowledge(item.id, { deliveredSeq: item.lastSeq }).catch(() => undefined);
    }
  }, 100);

  const flush = async () => {
    if (flushing || stopped) return;
    flushing = true;
    try {
      // Oldest first, and a conversation waits behind its own failure so order is never changed.
      const blocked = new Set(outbox.filter((m) => m.state === 'failed').map((m) => m.conversationId));
      for (let next = outbox.find((m) => !blocked.has(m.conversationId)); next; next = outbox.find((m) => !blocked.has(m.conversationId))) {
        const item = next;
        try {
          const message = await apiFetch<ChatMessage>(`${ROOT}/conversations/${item.conversationId}/messages`, json('POST', {
            id: item.id, body: item.body, replyToId: item.replyToId ?? null, mentions: item.mentions,
            attachmentIds: item.attachments.map((a) => a.id), references: item.references.map(({ kind, id }) => ({ kind, id }))
          }));
          emit({ type: 'message', message });
          outbox = outbox.filter((m) => m.id !== item.id);
          saveOutbox();
        } catch (error) {
          const status = error instanceof ApiClientError ? error.statusCode : 0;
          // No answer, or a busy server: the same identifier makes another attempt safe.
          if (status === 0 || status === 429 || status >= 500) {
            window.setTimeout(() => void flush(), status === 429 ? 5000 : 3000);
            break;
          }
          blocked.add(item.conversationId);
          outbox = outbox.map((m) => (m.id === item.id ? { ...m, state: 'failed', error: error instanceof Error ? error.message : undefined } : m));
          saveOutbox();
        }
      }
    } finally {
      flushing = false;
    }
  };

  const receive = (event: ChatRealtimeEvent) => {
    emit(event);
    if (event.type === 'changed') { refreshConversation(event.conversationId); refreshUnread(); }
    if (event.type === 'ready') { refreshUnread(); catchUp(); void flush(); }
    if (event.type === 'receipt') refreshUnread();
  };

  const connect = async () => {
    if (stopped || stream) return;
    const current = new AbortController();
    stream = current;
    let silence: number | undefined;
    const alive = () => { window.clearTimeout(silence); silence = window.setTimeout(() => current.abort(), SILENCE_LIMIT_MS); };
    try {
      const response = await fetch(`${ROOT}/events`, { credentials: 'include', headers: { Accept: 'text/event-stream' }, signal: current.signal });
      if (response.status === 401 || response.status === 403) { stopped = true; return; }
      if (!response.ok || !response.body) throw new Error('Chat stream unavailable');
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      alive();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        alive();
        buffer += value;
        for (let end = buffer.indexOf('\n\n'); end >= 0; end = buffer.indexOf('\n\n')) {
          const frame = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          if (!frame.startsWith('data: ')) continue;
          if (attempt || frame.includes('"ready"')) { attempt = 0; emit({ type: 'connection', online: true }); }
          receive(JSON.parse(frame.slice(6)) as ChatRealtimeEvent);
        }
      }
    } catch {
      // Falls through to reconnect.
    } finally {
      window.clearTimeout(silence);
      stream = null;
      if (!stopped) {
        emit({ type: 'connection', online: false });
        // Spread out, so every client does not return at once after a restart.
        const wait = RETRY_STEPS_MS[Math.min(attempt, RETRY_STEPS_MS.length - 1)]! * (0.7 + Math.random() * 0.6);
        attempt += 1;
        retryTimer = window.setTimeout(() => void connect(), wait);
      }
    }
  };
  const wake = () => {
    if (stopped) return;
    window.clearTimeout(retryTimer);
    attempt = 0;
    void connect();
    void flush();
  };

  const page = (query: Record<string, string | number | boolean | null | undefined>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== null && value !== false) params.set(key, String(value));
    return params.size ? `?${params}` : '';
  };
  const conversation = (id: string) => `${ROOT}/conversations/${id}`;
  const message = (id: string, messageId: string) => `${conversation(id)}/messages/${messageId}`;

  const api: ChatApi = {
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    outgoing: (id) => outbox.filter((m) => m.conversationId === id),
    send(conversationId, draft) {
      outbox = [...outbox, { ...draft, id: crypto.randomUUID(), conversationId, createdAt: new Date().toISOString(), state: 'pending' }];
      saveOutbox();
      void flush();
    },
    retry(id) {
      outbox = outbox.map((m) => (m.id === id ? { ...m, state: 'pending', error: undefined } : m));
      saveOutbox();
      void flush();
    },
    discard(id) {
      outbox = outbox.filter((m) => m.id !== id);
      saveOutbox();
      void flush();
    },
    capabilities: () => apiFetch<ChatCapabilities>(`${ROOT}/capabilities`),
    conversations: ({ cursor, archived, q }) => apiFetch(`${ROOT}/conversations${page({ cursor, archived, q })}`),
    conversation: (id) => apiFetch<ChatConversation>(conversation(id)),
    create: (input) => apiFetch<ChatConversation>(`${ROOT}/conversations`, json('POST', input)),
    updateGroup: async (id, input) => { await apiFetch(conversation(id), json('PATCH', input)); },
    setState: async (id, input) => { await apiFetch(`${conversation(id)}/state`, json('PATCH', input)); },
    participants: async (id) => (await apiFetch<{ participants: ChatParticipant[] }>(`${conversation(id)}/participants`)).participants,
    messages: (id, query) => apiFetch<ChatMessagePage>(`${conversation(id)}/messages${page(query)}`),
    acknowledge: async (id, input) => { await apiFetch(`${conversation(id)}/receipts`, json('POST', input)); if (input.readSeq) refreshConversation(id); },
    typing: async (id) => { await apiFetch(`${conversation(id)}/typing`, json('POST', {})); },
    edit: (id, messageId, body, mentions) => apiFetch<ChatMessage>(message(id, messageId), json('PATCH', { body, mentions })),
    remove: async (id, messageId) => { await apiFetch(message(id, messageId), { method: 'DELETE' }); },
    react: (id, messageId, emoji, active) => apiFetch<ChatMessage>(`${message(id, messageId)}/reactions`, json('PUT', { emoji, active })),
    pin: (id, messageId, pinned) => apiFetch<ChatMessage>(`${message(id, messageId)}/pin`, json('PUT', { pinned })),
    linkProject: (id, messageId, projectId) => apiFetch<ChatMessage>(`${message(id, messageId)}/project`, json('PUT', { projectId })),
    forward: async (id, messageId) => { await apiFetch(`${conversation(id)}/messages`, json('POST', { id: crypto.randomUUID(), forwardMessageId: messageId })); },
    search: async (q, conversationId) => (await apiFetch<{ results: ChatSearchResult[] }>(`${ROOT}/search${page({ q, conversationId })}`)).results,
    findRecords: async (q) => {
      const { evidence } = await webApiClient.queryWorkspace(q, undefined, false, AbortSignal.timeout(15_000));
      const kinds: Record<string, ChatReferenceKind> = { project: 'project', task: 'task', meeting: 'meeting', project_note: 'note' };
      const items = evidence.flatMap((item): ChatShareItem[] => {
        const kind = item.sourceType === 'file_metadata' ? (item.projectId ? 'project_file' : 'library_document') : kinds[item.sourceType ?? ''];
        return kind ? [{ kind, id: item.sourceRecordId, label: item.sourceTitle ?? 'Untitled' }] : [];
      });
      return [...new Map(items.map((i) => [`${i.kind}:${i.id}`, i])).values()];
    },
    upload: (id, file, onProgress, signal) => new Promise<ChatAttachment>((resolve, reject) => {
      // fetch cannot report upload progress.
      const request = new XMLHttpRequest();
      const data = new FormData();
      data.append('file', file);
      request.open('POST', `${conversation(id)}/attachments`);
      request.withCredentials = true;
      request.responseType = 'json';
      request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(event.loaded / event.total); };
      request.onload = () => (request.status < 300 ? resolve(request.response as ChatAttachment)
        : reject(new Error((request.response as { message?: string } | null)?.message ?? 'Upload failed')));
      request.onerror = () => reject(new Error('Upload failed. Check your connection.'));
      request.onabort = () => reject(new DOMException('Cancelled', 'AbortError'));
      signal.addEventListener('abort', () => request.abort(), { once: true });
      request.send(data);
    }),
    discardUpload: async (id) => { await apiFetch(`${ROOT}/attachments/${id}`, { method: 'DELETE' }); },
    attachmentUrl: (id) => `${ROOT}/attachments/${id}`,
    summarise: async (id, messageIds, mode, requestId) => (await apiFetch<{ answer: string }>(`${conversation(id)}/summarise`, json('POST', { messageIds, mode, requestId }))).answer,
    link: (id, messageId) => linkTo(`/chat/${id}/${messageId}`)
  };

  return {
    api,
    start() {
      stopped = false;
      window.addEventListener('online', wake);
      void connect();
    },
    stop() {
      stopped = true;
      window.removeEventListener('online', wake);
      window.clearTimeout(retryTimer);
      stream?.abort();
    },
    settings: () => apiFetch<ChatSettings>(`${ROOT}/settings`),
    updateSettings: (input: Partial<ChatSettings>) => apiFetch<ChatSettings>(`${ROOT}/settings`, json('PUT', input))
  };
}
export type ChatClient = ReturnType<typeof createChatClient>;

export interface ChatOrgSettings { uploadsEnabled: boolean; retentionDays: number | null; storageConfigured: boolean }
export const getChatOrgSettings = () => apiFetch<ChatOrgSettings>(`${ROOT}/org-settings`);
export const updateChatOrgSettings = (input: Partial<Pick<ChatOrgSettings, 'uploadsEnabled' | 'retentionDays'>>) =>
  apiFetch<ChatOrgSettings>(`${ROOT}/org-settings`, json('PUT', input));

/** Reads `/chat/<conversation>/<message>` from a pasted or shared link. */
export function parseChatLink(url: string): { conversationId: string; messageId: string | null } | null {
  const id = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  const match = new RegExp(`^/chat/(${id})(?:/(${id}))?/?$`, 'i').exec(pageOfLink(url) ?? '');
  return match ? { conversationId: match[1]!, messageId: match[2] ?? null } : null;
}
