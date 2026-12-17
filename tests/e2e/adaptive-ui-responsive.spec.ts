import fs from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { LONG_NAME, LONG_STAGE, openModule, openProject, post, scanLayout, seedProject, shot, startOwner, goHome, openSidebar, openChat } from './adaptive-ui-helpers';

// 844x390 is a phone in landscape; 640x400 is a 1280x800 window at 200% zoom.
const SIZES = [
  [1920, 1080], [1440, 900], [1366, 768], [1280, 800], [1024, 768], [768, 1024], [430, 932], [390, 844], [360, 740], [844, 390], [640, 400]
] as const;

test('Every destination fits every target width', async ({ page, request }, info) => {
  test.setTimeout(500_000);
  page.setDefaultTimeout(8_000);
  await startOwner(page, request, 'fit.owner@adaptive.test', LONG_NAME, 'Adaptive Responsive Architecture and Interiors Studio');
  const { projectId, inclusions } = await seedProject(page, 'Maritime Museum Pavilion and Boardwalk Extension', [
    'Very-long-coordinated-drawing-file-name-Level-03-Reflected-Ceiling-Plan-Revision-C.dwg', 'Brief.pdf'
  ]);
  await post(page, '/v1/sources/orgs/stages', { stages: [{ label: LONG_STAGE, sortOrder: 0, isActive: true }] });
  for (let i = 0; i < 6; i += 1) {
    await post(page, '/v1/tasks', { title: `Coordinate acoustic louvres with the MEP consultant, package ${i + 1}`, projectId, priority: 'high', status: 'open' });
  }
  const day = new Date().toISOString().slice(0, 10);
  await post(page, '/v1/schedule', {
    itemKind: 'meeting', title: 'Weekly design coordination critique with the facade team', projectId,
    startsAt: `${day}T10:00:00.000Z`, endsAt: `${day}T11:00:00.000Z`, isAllDay: false, timezone: 'UTC',
    description: '', isOrgWide: false, participants: []
  });
  await page.reload();
  await openProject(page, projectId);
  await page.getByTestId(`ws-stage-pill-${inclusions[0]}`).click();
  await page.getByRole('option').first().click();

  const nav = (id: 'home' | 'my_work' | 'projects' | 'library' | 'people' | 'contacts' | 'org_settings') => async () => {
    if (id === 'home') await goHome(page);
    else await openModule(page, id);
  };
  const sidebar = (id: 'boards' | 'tasks' | 'schedule' | 'meetings') => async () => { await openSidebar(page, id); };
  const inProject = (go?: () => Promise<void>) => async () => { await openProject(page, projectId); await go?.(); };
  const account = (item: string) => async () => {
    await page.getByRole('button', { name: /Account menu/ }).click();
    await page.getByRole('menuitem', { name: item }).click();
  };
  const views: Record<string, () => Promise<void>> = {
    Home: nav('home'),
    'My Projects': nav('my_work'),
    Boards: sidebar('boards'), Tasks: sidebar('tasks'), Schedule: sidebar('schedule'), Meetings: sidebar('meetings'),
    Chat: async () => { await openChat(page); },
    Projects: nav('projects'),
    'Project Work Space': inProject(),
    'Project Overview': inProject(async () => { await page.getByRole('button', { name: 'Overview', exact: true }).click(); }),
    'Project Dashboard': inProject(async () => { await page.getByTestId('project-dashboard-button').click(); }),
    Library: nav('library'), People: nav('people'), Contacts: nav('contacts'), 'Organisation Settings': nav('org_settings'),
    'Profile settings': account('Settings'), 'Help & Guide': account('Help & Guide'),
    'AI conversation': async () => {
      await nav('home')();
      await page.getByRole('textbox', { name: 'Ask or search workspace' }).fill('Maritime');
      await page.keyboard.press('Enter');
      await page.locator('.cw-answer-card').getByText(/Maritime Museum/).last().waitFor();
    }
  };
  const rows: Array<Record<string, unknown>> = [];
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    for (const [name, go] of Object.entries(views)) {
      let problem = '';
      try {
        await go();
      } catch (error) {
        problem = String(error).split('\n')[0]!.slice(0, 160);
        await page.keyboard.press('Escape');
      }
      await page.waitForTimeout(250);
      const result = await scanLayout(page);
      const ok = !problem && result.pageOverflow <= 0 && result.unreachable.length === 0 && result.overlaps.length === 0;
      rows.push({ width, height, view: name, status: ok ? 'PASS' : 'FAIL', problem, ...result });
      if (!ok) console.info(`FAIL ${name} at ${width}x${height}: ${problem || JSON.stringify(result)}`.slice(0, 400));
      await shot(page, info, `fit-${width}-${name.replace(/\W+/g, '-').toLowerCase()}`);
    }
  }
  await fs.writeFile(info.outputPath('responsive.json'), JSON.stringify(rows, null, 2));
  expect(rows.filter((row) => row.status === 'FAIL')).toEqual([]);
});
