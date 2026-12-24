import { describe, expect, it } from 'vitest';
import {
  BOARD_BROWSE_CATEGORIES,
  ELIGIBLE_PIN_KINDS,
  computeDuplicateBoardName,
  isEligiblePinKind,
  sortBoards,
  validatePlacementMove
} from '@cwos/domain';

describe('Phase 16 Domain — Personal Boards & Pinned', () => {
  it('exposes the exact 12 Browse categories for Universal Add Items picker', () => {
    expect(BOARD_BROWSE_CATEGORIES).toEqual([
      'Projects',
      'Project Work Space',
      'Project Documents',
      'Project Notes',
      'Tasks',
      'Schedule',
      'Meetings',
      'Project Library',
      'Library',
      'Members',
      'Teams',
      'Contacts'
    ]);
  });

  it('takes Projects, files, folders, Library files, Documents, Notes, Tasks, Boards and Meetings, and nothing else', () => {
    expect(ELIGIBLE_PIN_KINDS).toHaveLength(10);
    expect(isEligiblePinKind('project')).toBe(true);
    expect(isEligiblePinKind('work_space_file')).toBe(true);
    expect(isEligiblePinKind('work_space_folder')).toBe(true);
    expect(isEligiblePinKind('project_library_item')).toBe(true);
    expect(isEligiblePinKind('organisation_library_item')).toBe(true);
    expect(isEligiblePinKind('project_document')).toBe(true);

    // Excluded categories
    for (const kind of ['schedule_event', 'member', 'team', 'contact_person', 'chat']) expect(isEligiblePinKind(kind), kind).toBe(false);
    for (const kind of ['task', 'meeting', 'project_note', 'board']) expect(isEligiblePinKind(kind), kind).toBe(true);
  });

  it('sorts Boards by Name A-Z (default), Name Z-A, Last edited, and Custom order', () => {
    const boards = [
      { id: '2', name: 'Zeta', description: '', layout: 'stacked' as const, sortOrder: 1, rowRevision: 1, lifecycle: 'active' as const, updatedAt: '2026-12-10T00:00:00Z' },
      { id: '1', name: 'Alpha', description: '', layout: 'stacked' as const, sortOrder: 2, rowRevision: 1, lifecycle: 'active' as const, updatedAt: '2026-12-11T00:00:00Z' }
    ];
    expect(sortBoards(boards, 'name_asc').map((b) => b.name)).toEqual(['Alpha', 'Zeta']);
    expect(sortBoards(boards, 'name_desc').map((b) => b.name)).toEqual(['Zeta', 'Alpha']);
    expect(sortBoards(boards, 'last_edited_desc').map((b) => b.name)).toEqual(['Alpha', 'Zeta']);
    expect(sortBoards(boards, 'custom').map((b) => b.name)).toEqual(['Zeta', 'Alpha']);
  });

  it('generates collision-safe duplicate Board names', () => {
    expect(computeDuplicateBoardName('Moodboard', ['Moodboard'])).toBe('Moodboard (Copy)');
    expect(computeDuplicateBoardName('Moodboard', ['Moodboard', 'Moodboard (Copy)'])).toBe(
      'Moodboard (Copy 2)'
    );
  });

  it('rejects duplicate placement move into the same destination with exact locked copy', () => {
    const existing = [
      { id: 'p1', sectionId: null, targetKind: 'project', targetId: 'proj-1' },
      { id: 'p2', sectionId: 'sec-1', targetKind: 'project', targetId: 'proj-1' }
    ];
    const intoSec = validatePlacementMove(existing, 'p1', 'sec-1');
    expect(intoSec.allowed).toBe(false);
    expect(intoSec.reason).toBe('This section already contains this item.');

    const intoUnsec = validatePlacementMove(existing, 'p2', null);
    expect(intoUnsec.allowed).toBe(false);
    expect(intoUnsec.reason).toBe('This board area already contains this item.');

    const intoOtherSec = validatePlacementMove(existing, 'p1', 'sec-2');
    expect(intoOtherSec.allowed).toBe(true);
  });
});
