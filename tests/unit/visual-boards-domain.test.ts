import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_BOARD_TEMPLATES,
  computeAlignedPositions,
  computeDistributedPositions,
  evaluateBoardTableFormula,
  exportBoardToMarkdown,
  exportBoardToPlainText,
  exportBoardToWordHtml,
  hexToRgbString,
  normalizeHexColor,
  wouldCreateBoardCycle,
  type VisualBoardWorkspacePayload
} from '@cwos/domain';

describe('Visual Boards Domain — Formula Evaluator, Geometry, Templates & Export', () => {
  it('evaluates spreadsheet formulas safely without code execution and guards cycles & divide-by-zero', () => {
    const rows = [
      ['10', '20', '=A1*B1'],
      ['5', '40', '=A2*B2'],
      ['Total', '=AVG(B1:B2)', '=SUM(C1:C2)']
    ];
    expect(evaluateBoardTableFormula('=A1*B1', rows)).toBe('200');
    expect(evaluateBoardTableFormula('=SUM(C1:C2)', rows)).toBe('400');
    expect(evaluateBoardTableFormula('=AVG(B1:B2)', rows)).toBe('30');
    expect(evaluateBoardTableFormula('=MIN(A1:A2)', rows)).toBe('5');
    expect(evaluateBoardTableFormula('=MAX(B1:B2)', rows)).toBe('40');
    expect(evaluateBoardTableFormula('=COUNT(A1:B2)', rows)).toBe('4');
    expect(evaluateBoardTableFormula('=10/0', rows)).toBe('#DIV/0!');
    // Malicious JS payload must fail safely as #ERROR
    expect(evaluateBoardTableFormula('=process.exit(1)', rows)).toBe('#ERROR');

    // Circular reference detection
    const cyclicRows = [['=B1', '=A1']];
    expect(evaluateBoardTableFormula('=A1', cyclicRows)).toBe('#CYCLE!');
  });

  it('normalizes HEX colours and converts to RGB accurately', () => {
    expect(normalizeHexColor('abc')).toBe('#AABBCC');
    expect(normalizeHexColor('#5046c8')).toBe('#5046C8');
    expect(hexToRgbString('#5046C8')).toBe('rgb(80, 70, 200)');
  });

  it('prevents cyclic nested Board relationships', () => {
    const parents = new Map<string, string | null>([
      ['b1', null],
      ['b2', 'b1'],
      ['b3', 'b2']
    ]);
    expect(wouldCreateBoardCycle('b1', 'b1', parents)).toBe(true);
    expect(wouldCreateBoardCycle('b1', 'b3', parents)).toBe(true);
    expect(wouldCreateBoardCycle('b3', 'b1', parents)).toBe(false);
  });

  it('computes alignment and even distribution for multi-selected cards', () => {
    const rects = [
      { id: '1', x: 100, y: 50, width: 100, height: 80 },
      { id: '2', x: 300, y: 120, width: 100, height: 80 },
      { id: '3', x: 600, y: 200, width: 100, height: 80 }
    ];
    const aligned = computeAlignedPositions(rects, 'left');
    expect(aligned.map((r) => r.x)).toEqual([100, 100, 100]);
    const distributed = computeDistributedPositions(rects, 'horizontal');
    expect(distributed.map((r) => r.x)).toEqual([100, 350, 600]);
  });

  it('ships 12 built-in studio templates and exports permission-safe Markdown/Text/Word', () => {
    expect(BUILT_IN_BOARD_TEMPLATES.length).toBe(12);

    const workspace: VisualBoardWorkspacePayload = {
      board: {
        id: 'b1',
        name: 'Harbor Pavilion Concept',
        description: 'Material & massing study',
        parentBoardId: null,
        projectId: null,
        icon: 'architecture',
        coverColor: '#182137',
        backgroundStyle: 'dots',
        sharingMode: 'private',
        accessLevel: 'owner',
        sortOrder: 0,
        rowRevision: 1,
        lifecycle: 'active',
        updatedAt: '2026-12-14T00:00:00Z'
      },
      breadcrumbs: [{ id: 'b1', name: 'Harbor Pavilion Concept' }],
      items: [
        {
          id: 'i1',
          boardId: 'b1',
          kind: 'note',
          x: 60,
          y: 60,
          width: 260,
          height: null,
          zIndex: 1,
          rotation: 0,
          locked: false,
          groupId: null,
          parentColumnId: null,
          columnSortOrder: 0,
          inUnsorted: false,
          syncedNoteGroupId: null,
          linkedBoardId: null,
          sourceTargetKind: null,
          sourceTargetId: null,
          sourceProjectId: null,
          payload: { title: 'Daylight Thesis', content: 'North-facing sawtooth clerestory.' },
          rowRevision: 1,
          updatedAt: '2026-12-14T00:00:00Z'
        },
        {
          id: 'i2',
          boardId: 'b1',
          kind: 'cwos_record',
          x: 340,
          y: 60,
          width: 260,
          height: null,
          zIndex: 2,
          rotation: 0,
          locked: false,
          groupId: null,
          parentColumnId: null,
          columnSortOrder: 0,
          inUnsorted: false,
          syncedNoteGroupId: null,
          linkedBoardId: null,
          sourceTargetKind: 'project',
          sourceTargetId: 'secret-id',
          sourceProjectId: 'secret-id',
          sourceStatus: 'unavailable',
          payload: { label: 'SECRET LEAK SHOULD NOT APPEAR' },
          rowRevision: 1,
          updatedAt: '2026-12-14T00:00:00Z'
        }
      ],
      connectors: [],
      shares: [],
      comments: []
    };

    const md = exportBoardToMarkdown(workspace);
    expect(md).toContain('# Harbor Pavilion Concept');
    expect(md).toContain('Daylight Thesis');
    expect(md).toContain('Unavailable source reference');
    expect(md).not.toContain('SECRET LEAK');
    expect(exportBoardToPlainText(workspace)).toContain('North-facing sawtooth clerestory.');
    expect(exportBoardToWordHtml(workspace)).toContain('<h1>Harbor Pavilion Concept</h1>');
  });
});
