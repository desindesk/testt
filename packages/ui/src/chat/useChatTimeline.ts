import { useCallback, useEffect, useRef, useState } from 'react';
import { mergeChatMessages, type ChatMessage, type ChatParticipant } from '@cwos/domain';
import type { ChatApi, ChatOutgoing } from './chatApi';

const TYPING_VISIBLE_MS = 5000;
/** Older messages are dropped from memory past this point and load again on scroll. */
const MAX_IN_MEMORY = 600;

/** One open conversation: history, live changes, people and unsent messages. */
export function useChatTimeline(api: ChatApi, conversationId: string, focusMessageId: string | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [participants, setParticipants] = useState<ChatParticipant[]>([]);
  const [outgoing, setOutgoing] = useState<ChatOutgoing[]>(() => api.outgoing(conversationId));
  const [typing, setTyping] = useState<string[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'unavailable'>('loading');
  const [hasMore, setHasMore] = useState(false);
  /** False after opening an old message by link, until the newest messages are loaded. */
  const [atLatest, setAtLatest] = useState(true);
  const cursor = useRef(0);
  const syncing = useRef<'idle' | 'running' | 'again'>('idle');
  const latest = useRef(atLatest);
  latest.current = atLatest;

  const statusOf = (error: unknown) => (error as { statusCode?: number } | null)?.statusCode;

  const load = useCallback(async (around: string | null) => {
    setState('loading');
    try {
      const page = await api.messages(conversationId, around ? { around } : {});
      const newest = around ? await api.conversation(conversationId) : null;
      cursor.current = page.changeSeq;
      setMessages(page.messages);
      setHasMore(page.hasMore);
      setAtLatest(!newest || (page.messages.at(-1)?.seq ?? 0) >= newest.lastSeq);
      setState('ready');
    } catch (error) {
      setState(statusOf(error) === 404 ? 'unavailable' : 'error');
    }
  }, [api, conversationId]);

  const sync = useCallback(async () => {
    if (syncing.current !== 'idle') {
      syncing.current = 'again';
      return;
    }
    syncing.current = 'running';
    try {
      for (;;) {
        const page = await api.messages(conversationId, { after: cursor.current });
        cursor.current = Math.max(cursor.current, page.changeSeq);
        const authors = new Set(page.messages.map((m) => m.sender.accountId));
        setTyping((current) => (current.some((a) => authors.has(a)) ? current.filter((a) => !authors.has(a)) : current));
        setMessages((current) => {
          // While reading old history, only update what is on screen.
          const known = new Set(current.map((m) => m.id));
          const incoming = latest.current ? page.messages : page.messages.filter((m) => known.has(m.id));
          const first = current[0]?.seq ?? 0;
          const merged = mergeChatMessages(current, incoming.filter((m) => known.has(m.id) || m.seq > first));
          return latest.current ? merged.slice(-MAX_IN_MEMORY) : merged;
        });
        if (!page.hasMore && (syncing.current as string) !== 'again') break;
        syncing.current = 'running';
      }
    } catch (error) {
      if (statusOf(error) === 404) setState('unavailable');
    } finally {
      syncing.current = 'idle';
    }
  }, [api, conversationId]);

  const refreshPeople = useCallback(() => {
    void api.participants(conversationId).then(setParticipants, () => undefined);
  }, [api, conversationId]);

  useEffect(() => {
    void load(focusMessageId);
    refreshPeople();
  }, [load, refreshPeople, focusMessageId]);

  useEffect(() => {
    const timers = new Map<string, number>();
    let people: number | undefined;
    const stop = api.subscribe((event) => {
      if (event.type === 'ready') void sync();
      if (event.type === 'outbox') setOutgoing(api.outgoing(conversationId));
      if (event.type === 'message' && event.message.conversationId === conversationId) {
        setMessages((current) => (latest.current ? mergeChatMessages(current, [event.message]) : current));
      }
      if (!('conversationId' in event) || event.conversationId !== conversationId) return;
      if (event.type === 'changed') void sync();
      if (event.type === 'receipt' && people === undefined) {
        people = window.setTimeout(() => { people = undefined; refreshPeople(); }, 400);
      }
      if (event.type === 'typing') {
        const { accountId } = event;
        window.clearTimeout(timers.get(accountId));
        timers.set(accountId, window.setTimeout(() => setTyping((current) => current.filter((a) => a !== accountId)), TYPING_VISIBLE_MS));
        setTyping((current) => (current.includes(accountId) ? current : [...current, accountId]));
      }
    });
    return () => {
      stop();
      window.clearTimeout(people);
      for (const timer of timers.values()) window.clearTimeout(timer);
    };
  }, [api, conversationId, sync, refreshPeople]);

  const loadOlder = useCallback(async () => {
    const first = messages[0];
    if (!first || !hasMore) return;
    const page = await api.messages(conversationId, { before: first.seq });
    setMessages((current) => mergeChatMessages(current, page.messages));
    setHasMore(page.hasMore);
  }, [api, conversationId, messages, hasMore]);

  const replace = useCallback((message: ChatMessage) => setMessages((current) => mergeChatMessages(current, [message])), []);

  return { messages, participants, outgoing, typing, state, hasMore, atLatest, loadOlder, reload: () => load(null), replace, refreshPeople };
}
