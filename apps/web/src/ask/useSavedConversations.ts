import { useCallback, useEffect, useRef } from 'react';
import type { ConversationThread, ConversationTurn } from '../WorkspaceConversation';
import { webApiClient, type SavedConversation } from '../api/client';

type Threads = Record<string, ConversationThread[]>;
const SAVE_DELAY_MS = 800;
/** Only turns with a result are worth keeping. A search in progress or a failed one is not history. */
const isKept = (turn: ConversationTurn) => turn.status === 'ready' || turn.status === 'saved' || turn.status === 'restricted_ai';

function toSaved(thread: ConversationThread): Omit<SavedConversation, 'id' | 'updatedAt'> {
  return {
    scopeKey: thread.scopeKey,
    title: thread.title.slice(0, 200),
    turns: thread.turns.filter(isKept).slice(-100).map(({ id, query, askedAt, answer, fileNames, evidence, redacted }) => ({
      id, query, askedAt, redacted, answer: answer?.slice(0, 20_000), fileNames,
      evidence: evidence.slice(0, 100).map(({ sourceType, sourceRecordId, projectId, sourceTitle, citableExcerptOrField, section, startsAt }) => ({
        sourceType, sourceRecordId, projectId, section, startsAt, sourceTitle: sourceTitle?.slice(0, 500), citableExcerptOrField: citableExcerptOrField?.slice(0, 2000)
      }))
    }))
  };
}

/** Keeps a person's Ask and Search conversations with their account, so they are there on every device (UX §42.3). */
export function useSavedConversations({ ready, isOffline, threadsByScope, setThreadsByScope }: {
  ready: boolean;
  isOffline: boolean;
  threadsByScope: Threads;
  setThreadsByScope: React.Dispatch<React.SetStateAction<Threads>>;
}) {
  /** What the server already has, by conversation. */
  const stored = useRef(new Map<string, string>());

  const reload = useCallback(async () => {
    const { conversations } = await webApiClient.listAskConversations();
    const next: Threads = {};
    stored.current.clear();
    for (const { id, scopeKey, title, updatedAt, turns } of conversations) {
      const thread: ConversationThread = {
        id, scopeKey, title, updatedAt, turns: turns.map((turn) => ({ ...turn, askRequested: Boolean(turn.answer), status: 'saved' }))
      };
      stored.current.set(id, JSON.stringify(toSaved(thread)));
      (next[scopeKey] ??= []).push(thread);
    }
    setThreadsByScope((current) => {
      // Keep a conversation that began before the list arrived.
      for (const [scope, threads] of Object.entries(current)) {
        const fresh = threads.filter((thread) => thread.turns.some((turn) => turn.status !== 'saved') && !next[scope]?.some((known) => known.id === thread.id));
        next[scope] = [...fresh, ...(next[scope] ?? [])];
      }
      return next;
    });
  }, [setThreadsByScope]);

  useEffect(() => {
    if (ready && !isOffline) void reload().catch(() => undefined);
  }, [ready, isOffline, reload]);

  useEffect(() => {
    if (!ready || isOffline) return;
    const timer = setTimeout(() => {
      for (const thread of Object.values(threadsByScope).flat()) {
        if (!thread.turns.some(isKept)) continue;
        const saved = toSaved(thread);
        const text = JSON.stringify(saved);
        if (stored.current.get(thread.id) === text) continue;
        const before = stored.current.get(thread.id);
        stored.current.set(thread.id, text);
        webApiClient.saveAskConversation(thread.id, saved).catch(() => {
          // The next change, or the next visit online, tries again.
          if (before === undefined) stored.current.delete(thread.id);
          else stored.current.set(thread.id, before);
        });
      }
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [ready, isOffline, threadsByScope]);

  const remove = useCallback(async (id: string) => {
    stored.current.delete(id);
    await webApiClient.deleteAskConversation(id).catch(() => undefined);
  }, []);

  return { reload, remove };
}
