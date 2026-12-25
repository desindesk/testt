// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { dayWords, placeTime, ProjectDashboardView, type ProjectDashboardPayload } from '../../packages/ui/src';

afterEach(cleanup);
beforeEach(() => localStorage.clear());

const data = (over: Partial<ProjectDashboardPayload> = {}, files: Partial<ProjectDashboardPayload['workSpace']> = {}): ProjectDashboardPayload => ({
  projectId: 'p', computedAt: new Date().toISOString(), upNext: [], needsAttention: [],
  workSpace: { totalFiles: 0, hasSources: false, coverageIncomplete: false, unavailableConnections: 0, chartType: 'pie', progressBuckets: [], stageBuckets: [], ...files },
  tasks: { activeCount: 0, overdueCount: 0, dueThisWeekCount: 0, unassignedCount: 0, highPriorityCount: 0 },
  responsibility: { projectTeamMemberCount: 0, visibleEntities: [], omittedAssigneeCount: 0 }, ...over
} as ProjectDashboardPayload);

describe('Project Dashboard', () => {
  it('offers the first steps in an empty Project, only to people who may take them', () => {
    const add = vi.fn();
    render(<ProjectDashboardView projectName="Pier" chartsKey="k" data={data()} onAddFiles={add} onAddTask={add} onPlanMeeting={add} />);
    for (const name of ['Add files', 'Add a Task', 'Plan a Meeting']) fireEvent.click(screen.getByRole('button', { name }));
    expect(add).toHaveBeenCalledTimes(3);
    expect(screen.queryByText(/overdue/)).toBeNull();
    cleanup();
    render(<ProjectDashboardView projectName="Pier" chartsKey="k" data={data()} />);
    expect(screen.getByText('Nothing to show yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add files' })).toBeNull();
  });

  it('keeps the colour of a Stage when others come and go, and hides both charts with one button', () => {
    const files = (stageBuckets: Array<{ label: string; count: number; position: number }>) => data({}, { totalFiles: 3, hasSources: true, stageBuckets });
    const colourOf = (label: string) => screen.getByRole('button', { name: new RegExp(`^Stage ${label}:`) }).querySelector<HTMLElement>('[aria-hidden]')!.style.background;
    render(<ProjectDashboardView projectName="Pier" chartsKey="k" data={files([{ label: 'Tender', count: 3, position: 2 }])} />);
    const before = colourOf('Tender');
    cleanup();
    render(<ProjectDashboardView projectName="Pier" chartsKey="k" data={files([{ label: 'Concept', count: 1, position: 0 }, { label: 'Tender', count: 2, position: 2 }, { label: 'Handover', count: 1, position: 8 }])} />);
    expect(colourOf('Tender')).toBe(before);
    expect(new Set(['Concept', 'Tender', 'Handover'].map(colourOf)).size).toBe(3);
    fireEvent.click(screen.getByRole('button', { name: 'Hide charts' }));
    expect(screen.queryByTestId('dashboard-stage-pie')).toBeNull();
    expect(screen.getByRole('button', { name: 'Stage Tender: 2' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show charts' })).toBeTruthy();
  });

  it('opens a Meeting and an Event from their whole row, with the day in words', () => {
    const start = new Date(); start.setDate(start.getDate() + 1); start.setHours(11, 0, 0, 0);
    const [meeting, event] = [vi.fn(), vi.fn()];
    const at = { startsAt: start.toISOString(), endsAt: start.toISOString(), isAllDay: false };
    render(<ProjectDashboardView projectName="Pier" chartsKey="k" onOpenMeeting={meeting} onOpenEvent={event}
      data={data({ upNext: [{ id: 'm', itemKind: 'meeting', title: 'Client review', ...at }, { id: 'e', itemKind: 'event', title: 'Site visit', ...at }] as never })} />);
    fireEvent.click(screen.getByRole('button', { name: /Client review.*Tomorrow, 11:00/ }));
    fireEvent.click(screen.getByRole('button', { name: /Site visit.*Tomorrow, 11:00/ }));
    expect(meeting).toHaveBeenCalledWith('m');
    expect(event).toHaveBeenCalledWith('e');
    expect(dayWords('2027-01-12', new Date(2026, 11, 25))).toBe('on 12 Jan 2027');
  });
});

it('names the place of a time zone, also under its present name', () => {
  expect(['Asia/Calcutta', 'America/Argentina/Buenos_Aires', 'UTC', 'Etc/GMT+3'].map((zone) => placeTime(zone, 'GMT'))).toEqual(['Kolkata time', 'Buenos Aires time', 'GMT', 'GMT']);
});
