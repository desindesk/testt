import { describe, expect, it } from 'vitest';
import {
  computeDashboardNeedsAttention,
  computeDashboardResponsibility,
  computeDashboardTasksSummary,
  computeDashboardUpNext,
  resolveDashboardChartType
} from '@cwos/domain';

describe('Phase 17 Domain — Project Dashboard', () => {
  it('enforces the shared chart rule: <= 6 Stage buckets use pie, >= 7 switch both to horizontal_bar', () => {
    expect(resolveDashboardChartType(0)).toBe('pie');
    expect(resolveDashboardChartType(6)).toBe('pie');
    expect(resolveDashboardChartType(7)).toBe('horizontal_bar');
  });

  it('returns the next 3 future active Project Events/Meetings only (chronological, deduplicated)', () => {
    const now = '2026-12-11T10:00:00.000Z';
    const items = [
      { id: 'past', itemKind: 'meeting' as const, title: 'Past', startsAt: '2026-12-10T10:00:00.000Z', endsAt: '2026-12-10T11:00:00.000Z', isAllDay: false, status: 'scheduled' as const, lifecycle: 'active' as const },
      { id: 'canc', itemKind: 'event' as const, title: 'Cancelled', startsAt: '2026-12-11T12:00:00.000Z', endsAt: '2026-12-11T13:00:00.000Z', isAllDay: false, status: 'cancelled' as const, lifecycle: 'active' as const },
      { id: 'u4', itemKind: 'event' as const, title: 'Fourth', startsAt: '2026-12-15T10:00:00.000Z', endsAt: '2026-12-15T11:00:00.000Z', isAllDay: false, status: 'scheduled' as const, lifecycle: 'active' as const },
      { id: 'u2', itemKind: 'meeting' as const, title: 'Second', startsAt: '2026-12-12T10:00:00.000Z', endsAt: '2026-12-12T11:00:00.000Z', isAllDay: false, status: 'scheduled' as const, lifecycle: 'active' as const },
      { id: 'u1', itemKind: 'event' as const, title: 'First', startsAt: '2026-12-11T14:00:00.000Z', endsAt: '2026-12-11T15:00:00.000Z', isAllDay: false, status: 'scheduled' as const, lifecycle: 'active' as const },
      { id: 'u3', itemKind: 'meeting' as const, title: 'Third', startsAt: '2026-12-13T10:00:00.000Z', endsAt: '2026-12-13T11:00:00.000Z', isAllDay: false, status: 'scheduled' as const, lifecycle: 'active' as const }
    ];
    expect(computeDashboardUpNext(items, now).map((i) => i.id)).toEqual(['u1', 'u2', 'u3']);
  });

  it('computes date-only Tasks metrics and counts active empty Team assignment as assigned', () => {
    const today = '2026-12-11'; // Friday; week ends Sunday 2026-12-13
    const tasks = [
      { status: 'open' as const, priority: 'high' as const, dueDate: '2026-12-10', lifecycle: 'active' as const, directAssignees: [], assignedTeams: [] },
      { status: 'in_progress' as const, priority: 'none' as const, dueDate: '2026-12-12', lifecycle: 'active' as const, directAssignees: [], assignedTeams: [{ teamId: 't1', teamName: 'Empty Team' }] },
      { status: 'completed' as const, priority: 'high' as const, dueDate: '2026-12-01', lifecycle: 'active' as const, directAssignees: [], assignedTeams: [] }
    ];
    const m = computeDashboardTasksSummary(tasks, today);
    expect(m.activeCount).toBe(2);
    expect(m.overdueCount).toBe(1);
    expect(m.dueThisWeekCount).toBe(1);
    expect(m.unassignedCount).toBe(1); // Empty Team task is NOT unassigned
    expect(m.highPriorityCount).toBe(1);
  });

  it('keeps Team Tasks under the Team entity and allows multi-assignee counts to exceed activeCount', () => {
    const tasks = [
      {
        status: 'in_progress' as const,
        lifecycle: 'active' as const,
        directAssignees: [
          { membershipId: 'm1', accountId: 'a1', displayName: 'Ana' },
          { membershipId: 'm2', accountId: 'a2', displayName: 'Ben' }
        ],
        assignedTeams: [{ teamId: 't1', teamName: 'Facade Team' }]
      }
    ];
    const resp = computeDashboardResponsibility(tasks, 4, 2);
    expect(resp.projectTeamMemberCount).toBe(4);
    expect(resp.visibleEntities).toHaveLength(2);
    expect(resp.omittedAssigneeCount).toBe(1);
    // Total entity counts = 3 > 1 active Task!
    expect(resp.visibleEntities.reduce((s, e) => s + e.activeTaskCount, 0) + resp.omittedAssigneeCount).toBe(3);
  });

  it('returns residual Needs Attention only for unsent invitations and omits when none exist', () => {
    expect(
      computeDashboardNeedsAttention([
        { id: '1', title: 'Sent', status: 'scheduled', lifecycle: 'active', hasPendingSend: false }
      ])
    ).toHaveLength(0);

    const attn = computeDashboardNeedsAttention([
      { id: '2', title: 'Client Review', status: 'scheduled', lifecycle: 'active', hasPendingSend: true }
    ]);
    expect(attn).toHaveLength(1);
    expect(attn[0]?.kind).toBe('unsent_invitation');
    expect(computeDashboardNeedsAttention([
      { id: '3', title: 'Site visit', status: 'scheduled', lifecycle: 'active', hasPendingSend: false, review: 'organiser_left' },
      { id: '4', title: 'Off', status: 'cancelled', lifecycle: 'active', hasPendingSend: false, review: 'people_left' }
    ]).map((one) => [one.kind, one.targetId])).toEqual([['someone_left', '3']]);
  });
});
