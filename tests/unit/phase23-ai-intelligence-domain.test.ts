import { describe, expect, it } from 'vitest';
import {
  SearchEvidenceRecord,
  computeDeterministicAttention,
  computeDeterministicBriefing,
  detectDeferredAiCapability,
  redactRevokedSourcesFromAnswer,
  validateMvpAiActionProposal
} from '@cwos/domain';

describe('Phase 23 — AI, Grounded Answers & Project Intelligence domain rules', () => {
  it('computes deterministic What Needs Attention categories, deduplicates assignees, and scopes My Work properly', () => {
    const tasks = [
      {
        id: 't-overdue',
        title: 'Submit facade drawings',
        projectId: 'p-1',
        status: 'in_progress' as const,
        lifecycle: 'active' as const,
        dueDate: '2026-11-17',
        effectiveAssigneeAccountIds: ['u-1', 'u-1'] // duplicate direct + Team path
      },
      {
        id: 't-soon',
        title: 'Review lighting spec',
        projectId: 'p-1',
        status: 'not_started' as const,
        lifecycle: 'active' as const,
        dueDate: '2026-11-22',
        effectiveAssigneeAccountIds: ['u-1']
      },
      {
        id: 't-unassigned',
        title: 'Assign structural engineer',
        projectId: 'p-1',
        status: 'not_started' as const,
        lifecycle: 'active' as const,
        dueDate: '2026-11-20',
        effectiveAssigneeAccountIds: []
      },
      {
        id: 't-done',
        title: 'Completed task',
        projectId: 'p-1',
        status: 'done' as const,
        lifecycle: 'active' as const,
        dueDate: '2026-11-10',
        effectiveAssigneeAccountIds: ['u-1']
      },
      {
        id: 't-trashed',
        title: 'Trashed task',
        projectId: 'p-1',
        status: 'not_started' as const,
        lifecycle: 'trashed' as const,
        dueDate: '2026-11-10',
        effectiveAssigneeAccountIds: ['u-1']
      }
    ];

    // My Work must NOT include unassigned tasks as personal obligations
    const myWork = computeDeterministicAttention({
      viewerAccountId: 'u-1',
      scope: 'my_work',
      todayLocalDate: '2026-11-18',
      canAssignInProject: true,
      tasks
    });
    expect(myWork.overdueAssigned.map((t) => t.id)).toEqual(['t-overdue']);
    expect(myWork.overdueAssigned[0]?.effectiveAssigneeAccountIds).toEqual(['u-1']);
    expect(myWork.dueWithinSevenDaysAssigned.map((t) => t.id)).toEqual(['t-soon']);
    expect(myWork.unassignedProjectTasks).toHaveLength(0);

    // Project scope includes unassigned tasks when viewer can act on assignment
    const projectScope = computeDeterministicAttention({
      viewerAccountId: 'u-1',
      scope: 'project',
      todayLocalDate: '2026-11-18',
      canAssignInProject: true,
      tasks,
      unsentMeetingChanges: [{ recordId: 'm-1', title: 'Client Review' }]
    });
    expect(projectScope.unassignedProjectTasks.map((t) => t.id)).toEqual(['t-unassigned']);
    expect(projectScope.actionRequiredNativeExceptions).toHaveLength(1);
  });

  it('computes deterministic Brief Me separating Today vs Next 7 Days and marking partial coverage honestly', () => {
    const briefing = computeDeterministicBriefing({
      viewerAccountId: 'u-1',
      todayLocalDate: '2026-11-18',
      viewerTimezone: 'Asia/Kolkata',
      tasks: [
        {
          id: 't-today',
          title: 'Today task',
          projectId: 'p-1',
          status: 'in_progress',
          lifecycle: 'active',
          dueDate: '2026-11-18',
          effectiveAssigneeAccountIds: ['u-1']
        },
        {
          id: 't-next7',
          title: 'Next week task',
          projectId: 'p-1',
          status: 'not_started',
          lifecycle: 'active',
          dueDate: '2026-11-25',
          effectiveAssigneeAccountIds: ['u-1']
        },
        {
          id: 't-unassigned',
          title: 'Unassigned task',
          projectId: 'p-1',
          status: 'not_started',
          lifecycle: 'active',
          dueDate: '2026-11-18',
          effectiveAssigneeAccountIds: []
        }
      ],
      scheduleItems: [
        {
          id: 'm-today-sent',
          title: 'Design Sync',
          kind: 'meeting',
          localDate: '2026-11-18',
          cancelled: false,
          invitationSent: true,
          isOrganiser: false
        },
        {
          id: 'm-today-unsent',
          title: 'Draft Meeting (unsent)',
          kind: 'meeting',
          localDate: '2026-11-18',
          cancelled: false,
          invitationSent: false,
          isOrganiser: false
        }
      ],
      coverageLimitations: ['1 storage provider connection(s) currently unavailable.']
    });

    expect(briefing.todayTasks.map((t) => t.id)).toEqual(['t-today']);
    expect(briefing.nextSevenDaysTasks.map((t) => t.id)).toEqual(['t-next7']);
    expect(briefing.todaySchedule.map((s) => s.id)).toEqual(['m-today-sent']);
    expect(briefing.isPartialBriefing).toBe(true);
    expect(briefing.summaryNotice.toLowerCase()).toContain('partial briefing');
  });

  it('redacts revoked source titles, excerpts, and IDs from both citations and historical answer prose', () => {
    const citations: SearchEvidenceRecord[] = [
      {
        sourceType: 'project_note',
        sourceRecordId: 'note-secret',
        sourceTitle: 'Confidential Budget Note',
        sourceVersion: 'rev:2',
        indexedAt: '2026-11-18T08:00:00.000Z',
        coverageStatus: 'complete',
        authorizationCheckedAt: '2026-11-18T09:00:00.000Z',
        citableExcerptOrField: 'Approved contingency is $250k',
        untrustedData: true
      }
    ];

    const redacted = redactRevokedSourcesFromAnswer({
      answerProse:
        'According to Confidential Budget Note (note-secret): Approved contingency is $250k.',
      citations,
      revokedRecordIds: new Set(['note-secret'])
    });

    expect(redacted.redactedCount).toBe(1);
    expect(redacted.answerProse).not.toContain('Confidential Budget Note');
    expect(redacted.answerProse).not.toContain('$250k');
    expect(redacted.answerProse).not.toContain('note-secret');
    expect(redacted.citations[0]?.citableExcerptOrField).toBeNull();
    expect(redacted.citations[0]?.redactionReason).toBe('Access revoked');
  });

  it('enforces server-side MVP AI action allowlist and blocks autonomous or unconfirmed actions', () => {
    expect(
      validateMvpAiActionProposal({
        kind: 'prefill_new_project',
        requiresExplicitUserConfirmation: true
      }).allowed
    ).toBe(true);
    expect(
      validateMvpAiActionProposal({
        kind: 'propose_reminder',
        requiresExplicitUserConfirmation: true
      }).allowed
    ).toBe(true);

    // Unconfirmed actions are rejected
    expect(
      validateMvpAiActionProposal({
        kind: 'propose_reminder',
        requiresExplicitUserConfirmation: false
      }).allowed
    ).toBe(false);

    // Autonomous shared edits, physical file ops, and permission changes are rejected
    expect(
      validateMvpAiActionProposal({
        kind: 'delete_physical_file',
        requiresExplicitUserConfirmation: true
      }).allowed
    ).toBe(false);
    expect(
      validateMvpAiActionProposal({
        kind: 'change_project_permissions',
        requiresExplicitUserConfirmation: true
      }).allowed
    ).toBe(false);
  });

  it('honestly discloses deferred capabilities like Catch Me Up and What Changed?', () => {
    const catchMeUp = detectDeferredAiCapability('Catch me up on everything since my last visit');
    expect(catchMeUp.deferred).toBe(true);
    expect(catchMeUp.capability).toBe('Catch Me Up');

    const whatChanged = detectDeferredAiCapability('What changed in the project this week?');
    expect(whatChanged.deferred).toBe(true);
    expect(whatChanged.capability).toBe('What Changed?');

    const normal = detectDeferredAiCapability('Brief me for today');
    expect(normal.deferred).toBe(false);
  });
});
