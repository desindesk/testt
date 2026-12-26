import { describe, expect, it } from 'vitest';
import { answerBlocks, citedIds, withoutCitations } from '../../apps/web/src/ask/AnswerText';
import { mergeConversations } from '../../apps/web/src/ask/useSavedConversations';
import type { ConversationThread, ConversationTurn } from '../../apps/web/src/WorkspaceConversation';

const turn = (id: string, status: ConversationTurn['status'], answer?: string): ConversationTurn => ({ id, query: id, status, answer, askRequested: false, evidence: [] });
const thread = (id: string, ...turns: ConversationTurn[]): ConversationThread => ({ id, title: id, scopeKey: 'workspace', pinned: false, updatedAt: '2026-12-25T10:00:00.000Z', turns });

describe('Conversations read again from the server', () => {
  it('take the version of the server, and keep what it does not have yet', () => {
    const merged = mergeConversations(
      [thread('new', turn('n1', 'loading')), thread('known', turn('k1', 'ready', 'old words'), turn('k2', 'loading')), thread('deleted elsewhere', turn('d1', 'saved'))],
      [thread('known', turn('k1', 'saved'))]
    );
    expect(merged.map((item) => item.id)).toEqual(['new', 'known']);
    // The answer the server took away does not come back. The running question is still there.
    expect(merged[1]!.turns).toEqual([turn('k1', 'saved'), turn('k2', 'loading')]);
  });
});

describe('The text of an answer', () => {
  it('has paragraphs, lists and tables, and names its sources once', () => {
    const answer = '# Stone\nGranite [source:a1@rev:2].\nStill open.\n\n1. Order\n2. Check\n- Note\n\n| Item | State |\n|:--|--:|\n| Paving | Open |\nEnd [source:a1@rev:2][source:b2@v1]';
    expect(answerBlocks(answer).map((block) => block.kind)).toEqual(['heading', 'text', 'list', 'list', 'table', 'text']);
    expect(answerBlocks(answer)[4]).toEqual({ kind: 'table', head: ['Item', 'State'], rows: [['Paving', 'Open']] });
    expect(citedIds(answer)).toEqual(['a1', 'b2']);
    expect(withoutCitations('Granite [source:a1@rev:2].')).toBe('Granite.');
    // A line with a bar in it is not a table.
    expect(answerBlocks('a | b')).toEqual([{ kind: 'text', lines: ['a | b'] }]);
  });
});
