import React, { useState } from 'react';
import type { BoardCanvasItem, BoardCanvasItemKind } from '@cwos/domain';
import { Button } from '../components/Button';
import { CloseIcon, Sparkle } from '../components/Icons';

export interface BoardAiProposedCard {
  kind: BoardCanvasItemKind;
  title: string;
  previewText: string;
  width?: number;
  payload: Record<string, unknown>;
}

export interface BoardAiAssistPanelProps {
  boardName: string;
  selectedItems: BoardCanvasItem[];
  allItems: BoardCanvasItem[];
  canEdit: boolean;
  onClose: () => void;
  onApplyCards: (cards: BoardAiProposedCard[]) => Promise<void>;
  onCreateProposedTask?: (title: string) => Promise<{ taskId: string } | null>;
}

function extractCardSummaryText(item: BoardCanvasItem): string {
  const p = item.payload;
  const parts = [p.title, p.content, p.text, p.caption, p.label, p.fileName, p.name]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim());
  return parts.join(' — ');
}

/**
 * AI-Powered Creative Workflow Panel (Phase 12):
 * Always shows AI proposals as explicit previews first. Users must click "Add to Board"
 * to approve adding content; never modifies existing Board elements autonomously.
 */
export const BoardAiAssistPanel: React.FC<BoardAiAssistPanelProps> = ({
  boardName,
  selectedItems,
  allItems,
  canEdit,
  onClose,
  onApplyCards,
  onCreateProposedTask
}) => {
  const [proposals, setProposals] = useState<BoardAiProposedCard[]>([]);
  const [heading, setHeading] = useState<string>('');
  const [applying, setApplying] = useState(false);
  const [appliedNote, setAppliedNote] = useState<string | null>(null);

  const scopeItems = selectedItems.length > 0 ? selectedItems : allItems;

  const generateIdeas = () => {
    setAppliedNote(null);
    setHeading(`Creative directions for “${boardName}”`);
    setProposals([
      {
        kind: 'note',
        title: 'Design Direction & Concept Brief',
        previewText: `Core spatial thesis, natural light strategy, and material rhythm for ${boardName}.`,
        width: 280,
        payload: {
          title: 'Design Direction & Concept Brief',
          content: `• Spatial intent for ${boardName}\n• Natural light & shadow study\n• Key tactile material contrast`
        }
      },
      {
        kind: 'sticky_note',
        title: 'Key Question to Resolve',
        previewText: 'What is the primary focal moment upon entry?',
        width: 220,
        payload: { text: 'Key question: What is the primary focal moment upon entry?', color: '#FFF4C4' }
      },
      {
        kind: 'todo_list',
        title: 'Next Creative Milestones',
        previewText: '3 proposed checklist steps for concept review',
        width: 260,
        payload: {
          title: 'Next Creative Milestones',
          items: [
            { id: 'ai-1', text: 'Curate 5 primary material references', done: false },
            { id: 'ai-2', text: 'Validate spatial proportions & sightlines', done: false },
            { id: 'ai-3', text: 'Prepare studio pin-up summary', done: false }
          ]
        }
      }
    ]);
  };

  const suggestPalette = () => {
    setAppliedNote(null);
    setHeading('Proposed Material & Colour Palette');
    setProposals([
      { kind: 'swatch', title: 'Warm Limestone', previewText: '#E8E2D5 — Primary architectural base', width: 200, payload: { hex: '#E8E2D5', name: 'Warm Limestone', description: 'Primary architectural base' } },
      { kind: 'swatch', title: 'Charcoal Slate', previewText: '#2A303C — Structural contrast', width: 200, payload: { hex: '#2A303C', name: 'Charcoal Slate', description: 'Structural contrast' } },
      { kind: 'swatch', title: 'Terracotta Clay', previewText: '#C67B5C — Warm tactile accent', width: 200, payload: { hex: '#C67B5C', name: 'Terracotta Clay', description: 'Warm tactile accent' } },
      { kind: 'swatch', title: 'Sage Moss', previewText: '#6F8B74 — Landscape harmony', width: 200, payload: { hex: '#6F8B74', name: 'Sage Moss', description: 'Landscape harmony' } }
    ]);
  };

  const summariseSelection = () => {
    setAppliedNote(null);
    const lines = scopeItems
      .map(extractCardSummaryText)
      .filter(Boolean)
      .slice(0, 8);
    const body = lines.length > 0
      ? lines.map((line) => `• ${line.slice(0, 120)}`).join('\n')
      : `Board “${boardName}” currently has ${scopeItems.length} item(s) ready for synthesis.`;
    setHeading(selectedItems.length > 0 ? `Summary of ${selectedItems.length} selected items` : `Summary of “${boardName}”`);
    setProposals([
      {
        kind: 'note',
        title: 'Board Summary',
        previewText: body,
        width: 300,
        payload: { title: 'Board Summary', content: body }
      }
    ]);
  };

  const suggestOrganisation = () => {
    setAppliedNote(null);
    setHeading('Suggested Board Organisation');
    setProposals([
      { kind: 'column', title: 'References & Inspiration', previewText: 'Organisational Section for visual & material references', width: 300, payload: { title: 'References & Inspiration', color: '#F7F8FA', collapsed: false } },
      { kind: 'column', title: 'Active Decisions', previewText: 'Organisational Section for open design decisions & notes', width: 300, payload: { title: 'Active Decisions', color: '#F7F8FA', collapsed: false } }
    ]);
  };

  const handleApproveAll = async () => {
    if (!canEdit || proposals.length === 0 || applying) return;
    setApplying(true);
    try {
      await onApplyCards(proposals);
      setAppliedNote(`Added ${proposals.length} approved ${proposals.length === 1 ? 'item' : 'items'} to the Board.`);
      setProposals([]);
    } finally {
      setApplying(false);
    }
  };

  return (
    <aside
      data-testid="board-ai-assist-panel"
      aria-label="Board AI Assist"
      className="cw-board-drawer"
      style={{ width: 320 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13.5 }}>
          <Sparkle size={16} />
          <span>Board AI Assist</span>
        </span>
        <Button variant="ghost" aria-label="Close AI Assist" onClick={onClose}>
          <CloseIcon size={14} />
        </Button>
      </div>
      <p className="cw-quiet" style={{ margin: 0, fontSize: 12 }}>
        Proposals are shown as previews first. Nothing is added or changed on the Board until you approve it.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <Button variant="secondary" data-testid="board-ai-ideas" onClick={generateIdeas}>
          Generate creative brief &amp; ideas
        </Button>
        <Button variant="secondary" data-testid="board-ai-palette" onClick={suggestPalette}>
          Suggest colour palette
        </Button>
        <Button variant="secondary" data-testid="board-ai-summarise" onClick={summariseSelection}>
          {selectedItems.length > 0 ? `Summarise ${selectedItems.length} selected` : 'Summarise this Board'}
        </Button>
        <Button variant="secondary" data-testid="board-ai-organise" onClick={suggestOrganisation}>
          Suggest content organisation
        </Button>
        {onCreateProposedTask && selectedItems.length > 0 && canEdit ? (
          <Button
            variant="secondary"
            data-testid="board-ai-propose-task"
            onClick={() => {
              const firstText = extractCardSummaryText(selectedItems[0]!) || `Follow up on ${boardName}`;
              void onCreateProposedTask(firstText.slice(0, 120)).then((res) => {
                if (res) setAppliedNote(`Created Task from selected card.`);
              });
            }}
          >
            Propose Task from selection
          </Button>
        ) : null}
      </div>

      {appliedNote ? (
        <p role="status" style={{ margin: 0, fontSize: 12, color: 'var(--cw-success-text)' }}>
          {appliedNote}
        </p>
      ) : null}

      {proposals.length > 0 ? (
        <div data-testid="board-ai-preview" style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 8, borderTop: '1px solid var(--cw-border-subtle)' }}>
          <strong style={{ fontSize: 12.5 }}>{heading}</strong>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
            {proposals.map((card, idx) => (
              <div
                key={`${card.kind}-${idx}`}
                style={{
                  padding: 8,
                  borderRadius: 'var(--cw-radius-md)',
                  border: '1px solid var(--cw-border-subtle)',
                  background: 'var(--cw-bg-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {card.kind === 'swatch' && typeof card.payload.hex === 'string' ? (
                    <span style={{ width: 14, height: 14, borderRadius: 3, background: card.payload.hex, border: '1px solid var(--cw-border-subtle)', flexShrink: 0 }} />
                  ) : null}
                  <strong style={{ fontSize: 12.5 }}>{card.title}</strong>
                </div>
                <span style={{ fontSize: 12, color: 'var(--cw-text-secondary)', whiteSpace: 'pre-line' }}>
                  {card.previewText}
                </span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
            <Button variant="secondary" disabled={applying} onClick={() => setProposals([])}>
              Discard
            </Button>
            {canEdit ? (
              <Button variant="primary" data-testid="board-ai-approve-btn" disabled={applying} onClick={() => void handleApproveAll()}>
                {applying ? 'Adding…' : 'Add to Board'}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </aside>
  );
};
