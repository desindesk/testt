import { describe, expect, it } from 'vitest';
import { moveNoteInOrder, sortProjectNotes } from '@cwos/domain';

const note = (id: string, updatedAt: string) => ({ id, title: id, categoryName: null, updatedAt });

describe('My order for Project Notes', () => {
  const notes = [note('a', '2026-01-01T00:00:00Z'), note('b', '2026-01-02T00:00:00Z'), note('c', '2026-01-03T00:00:00Z'), note('new', '2026-01-04T00:00:00Z')];

  it('puts Notes not yet arranged first, newest first, then the saved order', () => {
    expect(sortProjectNotes(notes, 'manual', ['b', 'a', 'c']).map((n) => n.id)).toEqual(['new', 'b', 'a', 'c']);
  });

  it('ignores the saved order for every other sort', () => {
    expect(sortProjectNotes(notes, 'last_edited_desc', ['a', 'b', 'c']).map((n) => n.id)).toEqual(['new', 'c', 'b', 'a']);
  });

  it('moves a Note to the place of another, in either direction, and ignores unknown ids', () => {
    expect(moveNoteInOrder(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
    expect(moveNoteInOrder(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'c', 'a', 'd']);
    expect(moveNoteInOrder(['a', 'b'], 'x', 'a')).toEqual(['a', 'b']);
  });
});
