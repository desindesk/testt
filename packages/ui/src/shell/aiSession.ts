/** Where the one AI & Search window is. Docked stands beside the page and leaves it usable, floating and maximized lie over it. */
export type AiMode = 'closed' | 'floating' | 'docked' | 'maximized' | 'minimized';

export interface AiSession {
  mode: AiMode;
  /** What Restore and Resume go back to. */
  back: 'floating' | 'docked' | 'maximized';
  /** The conversation the window shows. A new one has its id before its first question. */
  conversationId: string;
}

/** Where the page is, because the window floats over Home and stands beside every other page. A phone has no room beside a page. */
export interface AiPlace { onHome: boolean; narrow: boolean }

export type AiEvent =
  | ({ type: 'open'; conversationId?: string } & AiPlace)
  | ({ type: 'page_changed' } & AiPlace)
  | { type: 'maximize' }
  | ({ type: 'restore' } & AiPlace)
  | { type: 'minimize' }
  | ({ type: 'resume' } & AiPlace)
  | { type: 'show'; conversationId: string }
  | { type: 'close'; nextConversationId: string };

const beside = ({ onHome }: AiPlace) => (onHome ? 'floating' : 'docked');

/**
 * Minimize and Close are two different things and share nothing. Minimize hides the window and keeps the conversation it shows.
 * Close lets go of it, so the next question starts a new one.
 */
export function aiSessionReducer(session: AiSession, event: AiEvent): AiSession {
  switch (event.type) {
    case 'open': {
      const conversationId = event.conversationId ?? session.conversationId;
      if (session.mode === 'closed' || session.mode === 'minimized') return { mode: beside(event), back: beside(event), conversationId };
      return conversationId === session.conversationId ? session : { ...session, conversationId };
    }
    case 'page_changed':
      if (session.mode === 'closed' || session.mode === 'minimized') return { ...session, back: beside(event) };
      // On a phone the window covers the page, so the page that was asked for could not be seen.
      if (event.narrow && !event.onHome) return { ...session, mode: 'minimized', back: 'docked' };
      return { ...session, mode: beside(event), back: beside(event) };
    case 'maximize':
      return session.mode === 'floating' || session.mode === 'docked' ? { ...session, mode: 'maximized', back: session.mode } : session;
    case 'restore':
      return session.mode === 'maximized' ? { ...session, mode: session.back === 'maximized' ? beside(event) : session.back } : session;
    case 'minimize':
      return session.mode === 'closed' || session.mode === 'minimized' ? session : { ...session, mode: 'minimized', back: session.mode };
    case 'resume':
      return session.mode === 'minimized' ? { ...session, mode: session.back, back: beside(event) } : session;
    case 'show':
      return { ...session, conversationId: event.conversationId };
    case 'close':
      return { mode: 'closed', back: 'floating', conversationId: event.nextConversationId };
  }
}
