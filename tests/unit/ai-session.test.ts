import { describe, expect, it } from 'vitest';
import { aiSessionReducer, type AiEvent, type AiSession } from '../../packages/ui/src/shell/aiSession';

const home = { onHome: true, narrow: false }, page = { onHome: false, narrow: false };
const run = (session: AiSession, ...events: AiEvent[]) => events.reduce(aiSessionReducer, session);
const closed: AiSession = { mode: 'closed', back: 'floating', conversationId: 'a' };

describe('The AI & Search window', () => {
  it('floats over Home, stands beside other pages, and keeps its conversation on the way', () => {
    const asked = run(closed, { type: 'open', ...home });
    expect(asked).toMatchObject({ mode: 'floating', conversationId: 'a' });
    expect(run(asked, { type: 'page_changed', ...page })).toMatchObject({ mode: 'docked', conversationId: 'a' });
    expect(run(asked, { type: 'page_changed', ...page }, { type: 'page_changed', ...home })).toMatchObject({ mode: 'floating', conversationId: 'a' });
    // A phone shows the page that was asked for.
    expect(run(asked, { type: 'page_changed', onHome: false, narrow: true })).toMatchObject({ mode: 'minimized', conversationId: 'a' });
  });

  it('goes to full screen and to the side, and comes back as it was hidden', () => {
    const docked = run(closed, { type: 'open', ...page });
    expect(run(docked, { type: 'maximize' }, { type: 'dock' })).toMatchObject({ mode: 'docked' });
    const back = run(docked, { type: 'maximize' }, { type: 'minimize' }, { type: 'resume', ...page });
    expect(back).toMatchObject({ mode: 'maximized', conversationId: 'a' });
    expect(run(back, { type: 'dock' })).toMatchObject({ mode: 'docked' });
    // Also over Home, where it floats at first.
    expect(run(closed, { type: 'open', ...home }, { type: 'dock' })).toMatchObject({ mode: 'docked' });
    expect(run(closed, { type: 'dock' }).mode).toBe('closed');
  });

  it('keeps the conversation when it is hidden, and forgets it only for another account', () => {
    const open = run(closed, { type: 'open', ...home });
    expect(run(open, { type: 'minimize' }, { type: 'resume', ...home })).toMatchObject({ mode: 'floating', conversationId: 'a' });
    const after = run(open, { type: 'forget', nextConversationId: 'b' });
    expect(after).toEqual({ mode: 'closed', back: 'floating', conversationId: 'b' });
    // Nothing is left to resume.
    expect(run(after, { type: 'resume', ...home }).mode).toBe('closed');
  });

  it('A page change while it is minimized or closed does not open it', () => {
    for (const session of [closed, run(closed, { type: 'open', ...home }, { type: 'minimize' })]) expect(run(session, { type: 'page_changed', ...page }).mode).toBe(session.mode);
  });
});
