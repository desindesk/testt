import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatCalendarRangeLabel } from '@cwos/domain';
import { helpPageOf, isSettingsRoute, pageOfRoute, pathOfRoute, routeOfPath, type WorkspaceRoute } from '../../apps/web/src/routes';
import { arrangeResults, matchScore } from '../../apps/web/src/ask/searchResults';
import { laterTimes } from '../../apps/web/src/Notifications';
import { HELP_CATEGORIES, HELP_TOPICS } from '../../apps/web/src/help/helpTopics';
import { pageFromArguments, pageOfAppLink } from '../../apps/desktop/main/app-link';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

describe('Addresses (UX-112)', () => {
  const routes: WorkspaceRoute[] = [
    { view: 'home' }, { view: 'my_work', section: 'tasks' }, { view: 'my_work', section: 'boards', item: A }, { view: 'projects_browser' }, { view: 'library' }, { view: 'library', item: A },
    { view: 'project', origin: 'projects', projectId: A, destination: 'work_space', dashboardOpen: false }, { view: 'project', origin: 'projects', projectId: A, destination: 'project_tasks', dashboardOpen: false, item: B },
    { view: 'project', origin: 'projects', projectId: A, destination: 'work_space', dashboardOpen: true }, { view: 'people', list: 'teams', item: A }, { view: 'contacts', list: 'companies', item: A },
    { view: 'chat', conversationId: A, messageId: B }, { view: 'org_settings', tab: 'billing' }, { view: 'profile', tab: 'shortcuts' }, { view: 'help', topic: 'tasks' }, { view: 'notifications' },
    { view: 'my_work', section: 'tasks', ask: true }
  ];
  it.each(routes.map((route) => [pathOfRoute(route), route] as const))('%s leads back to the same page', (path, route) => {
    const back = routeOfPath(path)!;
    expect(JSON.parse(JSON.stringify(back))).toMatchObject(JSON.parse(JSON.stringify(route)));
    expect(pathOfRoute(back)).toBe(path);
  });
  it('opens links made before Overview became three tabs', () => {
    expect(routeOfPath(`/projects/${A}/overview`)).toMatchObject({ view: 'project', destination: 'about' });
    expect(routeOfPath(`/projects/${A}/project-tasks/${B}`)).toMatchObject({ destination: 'project_tasks', item: B });
  });
  it('takes no names, paths or scripts from an address', () => {
    expect(routeOfPath(`/projects/${A}/work-space/Client%20brief.pdf`)).toMatchObject({ item: undefined });
    expect(routeOfPath('/projects/../../etc')).toBeNull();
    expect(routeOfPath('/help/<script>')).toMatchObject({ topic: undefined });
    expect(routeOfPath('/nowhere')).toBeNull();
  });
  it('knows which pages share a place and which have their own menu', () => {
    expect(pageOfRoute({ view: 'my_work', section: 'tasks', item: A })).toBe(pageOfRoute({ view: 'my_work', section: 'tasks' }));
    expect(isSettingsRoute({ view: 'help' })).toBe(true);
    expect(isSettingsRoute({ view: 'people' })).toBe(false);
  });
});

describe('Reload on a deep address (UX-112)', () => {
  it('loads the built files from the root, so no page under /projects is blank', () => {
    const config = readFileSync(new URL('../../apps/web/vite.config.ts', import.meta.url), 'utf8');
    expect(config).toMatch(/^\s*base: '\/',$/m);
    expect(readFileSync(new URL('../../apps/web/index.html', import.meta.url), 'utf8')).not.toMatch(/(src|href)="\.\.?\//);
  });
});

describe('Links into the desktop app (UX-111)', () => {
  it('moves to a page and does nothing else', () => {
    expect(pageOfAppLink(`creativeworkos://open/projects/${A}/work-space/${B}`)).toBe(`/projects/${A}/work-space/${B}`);
    for (const bad of ['https://open/projects', 'creativeworkos://auth/callback?code=1', 'creativeworkos://open/projects?x=1', 'creativeworkos://open//evil.test', 'creativeworkos://open/a%2e%2e/b', 'creativeworkos://open/../x', 'creativeworkos://open/']) expect(pageOfAppLink(bad)).toBeNull();
    expect(pageFromArguments(['app.exe', '--flag', 'creativeworkos://open/library'])).toBe('/library');
    expect(pageFromArguments(['app.exe'])).toBeNull();
  });
});

describe('Search results (UX-135)', () => {
  const item = (sourceType: string, sourceTitle: string) => ({ sourceType, sourceTitle, sourceRecordId: `${sourceType}:${sourceTitle}` });
  it('puts the closest name first and groups the rest', () => {
    const items = [item('project_note', 'Notes on the harbour'), item('file_metadata', 'Harbour.pdf'), item('project', 'Harbour'), item('task', 'Order harbour glass'), item('person_contact', 'Hari')];
    const { best, groups } = arrangeResults(items, 'harbour');
    expect(best).toMatchObject({ sourceType: 'project' });
    expect(groups.map((g) => g.label)).toEqual(['Files', 'Notes', 'Tasks', 'People']);
    expect(groups.flatMap((g) => g.items)).toHaveLength(items.length - 1);
  });
  it('names no best match when only the text inside a record fits', () => {
    expect(arrangeResults([item('task', 'Order glass'), item('task', 'Survey')], 'harbour').best).toBeNull();
    expect(matchScore(item('task', 'Order harbour glass'), 'glass harbour')).toBe(2);
  });
});

describe('Remind me later (UX-138)', () => {
  it('offers later today only while it is still today, and always a coming Monday at nine', () => {
    expect(laterTimes(new Date(2026, 11, 24, 10, 20)).map((t) => t.id)).toEqual(['later', 'tomorrow', 'monday']);
    expect(laterTimes(new Date(2026, 11, 24, 22, 20)).map((t) => t.id)).toEqual(['tomorrow', 'monday']);
    for (let d = 21; d <= 27; d += 1) {
      const now = new Date(2026, 11, d, 12);
      const monday = laterTimes(now).at(-1)!.at;
      expect([monday.getDay(), monday.getHours()]).toEqual([1, 9]);
      expect(monday.getTime()).toBeGreaterThan(now.getTime());
      expect(monday.getTime() - now.getTime()).toBeLessThanOrEqual(7 * 86_400_000);
    }
  });
});

describe('Help (UX-141)', () => {
  it('has known subjects, one identifier each, and something for every page the ? button names', () => {
    expect(new Set(HELP_TOPICS.map((t) => t.id)).size).toBe(HELP_TOPICS.length);
    for (const topic of HELP_TOPICS) {
      expect(HELP_CATEGORIES).toContain(topic.category);
      expect(`${topic.title} ${topic.summary}`).not.toMatch(/MVP|Recently deleted|My Work|\bTiles view|(?<!Project )Work Space|→|->/);
    }
    const project = (destination: string) => helpPageOf({ view: 'project', projectId: A, destination, dashboardOpen: false } as WorkspaceRoute);
    const pages = [...['boards', 'tasks', 'schedule', 'meetings'].map((section) => helpPageOf({ view: 'my_work', section } as WorkspaceRoute)), ...['work_space', 'about', 'notes', 'documents', 'project_tasks', 'project_schedule', 'project_meetings', 'project_library', 'team', 'contacts'].map(project),
      ...['home', 'workspace', 'projects_browser', 'library', 'people', 'contacts', 'chat', 'notifications', 'org_settings'].map((view) => helpPageOf({ view } as WorkspaceRoute)), ...['info', 'security', 'preferences', 'notifications', 'shortcuts'].map((tab) => helpPageOf({ view: 'profile', tab } as WorkspaceRoute))];
    for (const page of new Set(pages)) expect(HELP_TOPICS.some((t) => t.pages?.includes(page)), page).toBe(true);
  });
});

describe('Dates in the calendar heading (UX-150)', () => {
  const week = (first: string, last: string) => formatCalendarRangeLabel(new Date(`${first}T00:00:00Z`), 'week', [first, '', '', '', '', '', last]);
  it('writes the day first and repeats the month or year only where it changes', () => {
    expect(week('2026-12-21', '2026-12-27')).toBe('21 – 27 Dec 2026');
    expect(week('2026-11-30', '2026-12-06')).toBe('30 Nov – 6 Dec 2026');
    expect(week('2026-12-28', '2027-01-03')).toBe('28 Dec 2026 – 3 Jan 2027');
  });
});
