import React from 'react';
import { BoardsIcon, FileIcon, FileTextOutlinedIcon, FolderIcon, ProfileIcon, ScheduleIcon, SearchIcon, TasksIcon } from '@cwos/ui';
import type { SearchEvidence } from '../api/client';

export const RESULT_GROUPS = ['Projects', 'Files', 'Notes', 'Tasks', 'Meetings and Events', 'Reminders', 'People', 'Boards', 'Other'] as const;
export type ResultGroup = (typeof RESULT_GROUPS)[number];

const GROUP_OF: Record<string, ResultGroup> = {
  project: 'Projects', project_about: 'Projects', file_metadata: 'Files', file_content: 'Files', note_attachment: 'Files', project_note: 'Notes', task: 'Tasks', meeting: 'Meetings and Events', event: 'Meetings and Events', reminder: 'Reminders',
  member: 'People', team: 'People', person_contact: 'People', company_contact: 'People', personal_board: 'Boards'
};
export const groupOf = (item: SearchEvidence): ResultGroup => GROUP_OF[item.sourceType ?? ''] ?? 'Other';

const ICONS: Record<ResultGroup, typeof FolderIcon> = { Projects: FolderIcon, Files: FileIcon, Notes: FileTextOutlinedIcon, Tasks: TasksIcon, 'Meetings and Events': ScheduleIcon, Reminders: ScheduleIcon, People: ProfileIcon, Boards: BoardsIcon, Other: SearchIcon };
export const ResultIcon: React.FC<{ item: SearchEvidence }> = ({ item }) => { const Icon = item.isFolder ? FolderIcon : ICONS[groupOf(item)]; return <Icon size={16} />; };

/** What a found record is, in one word. */
const KIND_NAMES: Record<string, string> = {
  project: 'Project', project_about: 'Project description', project_note: 'Note', note_attachment: 'File of a Note', task: 'Task', meeting: 'Meeting', event: 'Event', reminder: 'Reminder', file_metadata: 'File', file_content: 'File',
  member: 'Member', team: 'Team', person_contact: 'Contact', company_contact: 'Company', personal_board: 'Board'
};

export const kindName = (item: SearchEvidence) => (item.isFolder ? 'Folder' : KIND_NAMES[item.sourceType ?? '']);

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

/** The closest names first. */
export const rankResults = (items: SearchEvidence[], query: string) => items.map((item, index) => ({ item, index, score: matchScore(item, query) })).sort((a, b) => b.score - a.score || a.index - b.index).map(({ item }) => item);

/** Best match first, then the rest by kind, the closest name first inside each kind. */
export function arrangeResults(items: SearchEvidence[], query: string): { best: SearchEvidence | null; groups: Array<{ label: ResultGroup; items: SearchEvidence[] }> } {
  const ranked = items.map((item, index) => ({ item, index, score: matchScore(item, query) })).sort((a, b) => b.score - a.score || a.index - b.index);
  const best = ranked[0] && ranked[0].score >= 3 && items.length > 1 ? ranked[0].item : null;
  return {
    best,
    groups: RESULT_GROUPS.map((label) => ({ label, items: ranked.map((r) => r.item).filter((item) => item !== best && groupOf(item) === label) })).filter((group) => group.items.length)
  };
}
