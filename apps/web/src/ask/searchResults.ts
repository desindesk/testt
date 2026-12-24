import type { SearchEvidence } from '../api/client';

export const RESULT_GROUPS = ['Projects', 'Files', 'Notes', 'Tasks', 'Meetings and Events', 'People', 'Boards', 'Other'] as const;
export type ResultGroup = (typeof RESULT_GROUPS)[number];

const GROUP_OF: Record<string, ResultGroup> = {
  project: 'Projects', project_about: 'Projects', file_metadata: 'Files', file_content: 'Files', note_attachment: 'Files', project_note: 'Notes', task: 'Tasks', meeting: 'Meetings and Events', event: 'Meetings and Events',
  member: 'People', team: 'People', person_contact: 'People', company_contact: 'People', personal_board: 'Boards'
};
export const groupOf = (item: SearchEvidence): ResultGroup => GROUP_OF[item.sourceType ?? ''] ?? 'Other';

/** How closely the name fits the words: the whole name, its start, every word in it, or only somewhere in the record. */
export function matchScore(item: SearchEvidence, query: string): number {
  const name = (item.sourceTitle ?? '').toLowerCase();
  const wanted = query.trim().toLowerCase();
  if (!name || !wanted) return 0;
  // A Project named like the search beats a file of the same name, and its description is only a text match.
  const project = item.sourceType === 'project' ? 0.5 : 0;
  if (name === wanted || name.replace(/\.[a-z0-9]{1,5}$/, '') === wanted) return 4 + project;
  if (name.startsWith(wanted)) return 3 + project;
  if (wanted.split(/\s+/).every((word) => name.includes(word))) return (item.sourceType === 'project_about' ? 1 : 2) + project;
  return 1;
}

/** Best match first, then the rest by kind, the closest name first inside each kind. */
export function arrangeResults(items: SearchEvidence[], query: string): { best: SearchEvidence | null; groups: Array<{ label: ResultGroup; items: SearchEvidence[] }> } {
  const ranked = items.map((item, index) => ({ item, index, score: matchScore(item, query) })).sort((a, b) => b.score - a.score || a.index - b.index);
  const best = ranked[0] && ranked[0].score >= 3 && items.length > 1 ? ranked[0].item : null;
  return {
    best,
    groups: RESULT_GROUPS.map((label) => ({ label, items: ranked.map((r) => r.item).filter((item) => item !== best && groupOf(item) === label) })).filter((group) => group.items.length)
  };
}
