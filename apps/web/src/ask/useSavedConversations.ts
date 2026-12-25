import { useCallback, useEffect, useRef } from 'react';
import type { ConversationThread, ConversationTurn } from '../WorkspaceConversation';
import { webApiClient, type SavedConversation, type SearchEvidence } from '../api/client';

const SAVE_DELAY_MS = 800;
/** Only turns with a result are worth keeping. A search in progress or a failed one is not history. */
const isKept = (turn: ConversationTurn) => turn.status === 'ready' || turn.status === 'saved' || turn.status === 'restricted_ai';

const toEvidence = ({ sourceType, sourceRecordId, projectId, sourceTitle, citableExcerptOrField, section, startsAt }: SearchEvidence): SearchEvidence =>
  ({ sourceType, sourceRecordId, projectId, section, startsAt, sourceTitle: sourceTitle?.slice(0, 500), citableExcerptOrField: citableExcerptOrField?.slice(0, 2000) });

function toSaved(thread: ConversationThread): Omit<SavedConversation, 'id' | 'updatedAt'> {
  return {
    scopeKey: thread.scopeKey,
    title: thread.title.slice(0, 200),
    pinned: thread.pinned,
    turns: thread.turns.filter(isKept).slice(-100).map(({ id, query, askedAt, answer, fileNames, attached, evidence, redacted }) => ({
      id, query, askedAt, redacted, answer: answer?.slice(0, 20_000), fileNames, attached: attached?.map(toEvidence), evidence: evidence.slice(0, 100).map(toEvidence)
    }))
  };
}

/**
 * The server decides what of a kept answer may still be shown, so its version wins. What it does not have yet stays:
 * a conversation of this visit, and in a known one a question that is running, was stopped or failed.
 */
export function mergeConversations(current: ConversationThread[], known: ConversationThread[]): ConversationThread[] {
  const here = new Map(current.map((thread) => [thread.id, thread]));
  return [
    ...current.filter((thread) => thread.turns.some((turn) => turn.status !== 'saved') && !known.some((other) => other.id === thread.id)),
    ...known.map((thread) => {
      const open = (here.get(thread.id)?.turns ?? []).filter((turn) => !isKept(turn) && !thread.turns.some((other) => other.id === turn.id));
      return open.length ? { ...thread, turns: [...thread.turns, ...open] } : thread;
    })
  ];
}

/** Keeps a person's Ask and Search conversations with their account, so they are there on every device (UX §42.3). */
export function useSavedConversations({ ready, isOffline, threads, setThreads }: {
  ready: boolean;
  isOffline: boolean;
  threads: ConversationThread[];
  setThreads: React.Dispatch<React.SetStateAction<ConversationThread[]>>;
}) {
  /** What the server already has, by conversation. */
  const stored = useRef(new Map<string, string>());

  const reload = useCallback(async () => {
    const { conversations } = await webApiClient.listAskConversations();
    stored.current.clear();
    const known = conversations.map(({ id, scopeKey, title, pinned, updatedAt, turns }): ConversationThread => {
      const thread: ConversationThread = { id, scopeKey, title, pinned, updatedAt, turns: turns.map((turn) => ({ ...turn, askRequested: Boolean(turn.answer), status: 'saved' })) };
      stored.current.set(id, JSON.stringify(toSaved(thread)));
      return thread;
    });
    setThreads((current) => mergeConversations(current, known));
  }, [setThreads]);

  useEffect(() => {
    if (ready && !isOffline) void reload().catch(() => undefined);
  }, [ready, isOffline, reload]);

  useEffect(() => {
    if (!ready || isOffline) return;
    const timer = setTimeout(() => {
      for (const thread of threads) {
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
  }, [ready, isOffline, threads]);

  const remove = useCallback(async (id: string) => {
    stored.current.delete(id);
    await webApiClient.deleteAskConversation(id).catch(() => undefined);
  }, []);

  /** A question that goes on with a conversation is answered from what the server has of it, so that comes first. */
  const saveNow = useCallback(async (thread: ConversationThread) => {
    const saved = toSaved(thread), text = JSON.stringify(saved);
    if (!saved.turns.length || stored.current.get(thread.id) === text) return;
    await webApiClient.saveAskConversation(thread.id, saved).then(() => { stored.current.set(thread.id, text); }, () => undefined);
  }, []);

  return { reload, remove, saveNow };
}
