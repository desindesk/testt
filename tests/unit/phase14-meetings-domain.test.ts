import { describe, expect, it } from 'vitest';
import {
  MEETING_AGENDA_PLACEHOLDER,
  MEETING_MINUTES_PLACEHOLDER,
  computeProjectMeetingsOrientation,
  isAllowedMeetingRelatedKind,
  partitionAndSortMeetings,
  resolveDefaultMeetingTab
} from '@cwos/domain';

describe('Phase 14 Domain — Meetings, Agenda, Minutes & Related Tasks', () => {
  it('uses exact locked empty placeholders for Agenda and Minutes', () => {
    expect(MEETING_AGENDA_PLACEHOLDER).toBe('Add topics, questions, or decisions to discuss…');
    expect(MEETING_MINUTES_PLACEHOLDER).toBe('Record key discussion and decisions…');
  });

  it('defaults to Agenda before Meeting start, Minutes at/after start, and honours explicit deep-link tabs', () => {
    expect(resolveDefaultMeetingTab('2026-12-12T10:00:00Z', '2026-12-12T09:59:00Z')).toBe('agenda');
    expect(resolveDefaultMeetingTab('2026-12-12T10:00:00Z', '2026-12-12T10:00:00Z')).toBe('minutes');
    expect(resolveDefaultMeetingTab('2026-12-12T10:00:00Z', '2026-12-12T12:00:00Z')).toBe('minutes');
    expect(
      resolveDefaultMeetingTab('2026-12-12T10:00:00Z', '2026-12-12T09:00:00Z', 'related_tasks')
    ).toBe('related_tasks');
  });

  it('partitions Upcoming (nearest first) and Past (most recent first) derived from When, hiding cancelled by default', () => {
    const now = '2026-12-11T10:00:00Z';
    const list = [
      { id: 'u2', title: 'Later', startsAt: '2026-12-15T10:00:00Z', status: 'scheduled' as const, lifecycle: 'active' as const },
      { id: 'u1', title: 'Soon', startsAt: '2026-12-12T10:00:00Z', status: 'scheduled' as const, lifecycle: 'active' as const },
      { id: 'c1', title: 'Cancelled', startsAt: '2026-12-12T09:00:00Z', status: 'cancelled' as const, lifecycle: 'active' as const },
      { id: 'p1', title: 'Older', startsAt: '2026-12-01T10:00:00Z', status: 'scheduled' as const, lifecycle: 'active' as const },
      { id: 'p2', title: 'Recent', startsAt: '2026-12-10T10:00:00Z', status: 'scheduled' as const, lifecycle: 'active' as const }
    ];

    const { upcoming, past } = partitionAndSortMeetings(list, now, false);
    expect(upcoming.map((m) => m.id)).toEqual(['u1', 'u2']);
    expect(past.map((m) => m.id)).toEqual(['p2', 'p1']);

    const orientation = computeProjectMeetingsOrientation(list, now);
    expect(orientation).toBe('2 upcoming · Next: Soon 2026-12-12 10:00');
  });

  it('strictly restricts Generic Related kinds to the 5 accepted object types', () => {
    expect(isAllowedMeetingRelatedKind('work_space_file')).toBe(true);
    expect(isAllowedMeetingRelatedKind('project_library_item')).toBe(true);
    expect(isAllowedMeetingRelatedKind('organisation_library_item')).toBe(true);
    expect(isAllowedMeetingRelatedKind('project_document')).toBe(true);
    expect(isAllowedMeetingRelatedKind('schedule_event')).toBe(true);

    expect(isAllowedMeetingRelatedKind('task')).toBe(false);
    expect(isAllowedMeetingRelatedKind('project')).toBe(false);
    expect(isAllowedMeetingRelatedKind('person')).toBe(false);
    expect(isAllowedMeetingRelatedKind('meeting')).toBe(false);
  });
});
