import { test, type Page } from '@playwright/test';
import path from 'node:path';
import { goHome, openModule, openProject, openSidebar } from '../../../../tests/e2e/adaptive-ui-helpers';
import { seedStudio } from './seed';

const out = path.resolve('docs/ux-upgrade/2026-12-24-0441/evidence/before');
const failed: string[] = [];
async function snap(page: Page, name: string, run?: () => Promise<unknown>) {
  try { await run?.(); await page.waitForTimeout(350); } catch (e) { failed.push(`${name}: ${String(e).split('\n')[0]}`); }
  await page.screenshot({ path: `${out}/${name}.png` });
}

test('before', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  page.setDefaultTimeout(6000);
  const { projectId } = await seedStudio(page, request);
  await page.reload();
  const tab = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await snap(page, 'UX-136-home-hint-before');
  await snap(page, 'UX-113-top-bar-people-before', () => openModule(page, 'people'));
  await snap(page, 'UX-133-members-before', () => page.getByRole('button', { name: /Manage Members/ }).click());
  await goHome(page);
  await snap(page, 'UX-134-contacts-before', () => openModule(page, 'contacts'));
  await snap(page, 'UX-134-add-person-before', () => page.getByRole('button', { name: /Add Person/ }).click());
  await page.reload(); 
  await snap(page, 'UX-112-reload-returns-home-before');
  await openModule(page, 'projects');
  await snap(page, 'UX-137-projects-before');
  await snap(page, 'UX-102-new-project-before', () => page.getByRole('button', { name: /New Project/ }).first().click());
  await page.keyboard.press('Escape');
  await openProject(page, projectId);
  await snap(page, 'UX-115-project-tabs-before', () => page.waitForTimeout(800));
  await snap(page, 'UX-105-view-menu-before', () => page.getByRole('button', { name: /^View/ }).first().click());
  await page.keyboard.press('Escape');
  const file = page.getByRole('row').filter({ hasText: 'A-101 Ground floor.dwg' }).first();
  await snap(page, 'UX-108-multi-select-before', async () => { await page.getByText('A-101 Ground floor.dwg').first().click(); await page.getByText('A-201 Sections.dwg').first().click({ modifiers: ['Shift'] }); });
  await snap(page, 'UX-107-file-details-before', async () => { await file.focus(); await page.keyboard.press('Shift+F10'); await page.getByRole('menuitem', { name: 'Details' }).click(); });
  await page.getByRole('heading', { name: 'Courtyard House' }).first().click().catch(() => undefined);
  await snap(page, 'UX-103-move-before', async () => { await file.focus(); await page.keyboard.press('Shift+F10'); await page.getByRole('menuitem', { name: /^Move/ }).click(); });
  await page.keyboard.press('Escape');
  await snap(page, 'UX-109-hide-before', async () => { await page.getByRole('row').filter({ hasText: 'Material board.psd' }).first().focus(); await page.keyboard.press('Shift+F10'); await page.getByRole('menuitem', { name: /Hide/ }).click(); });
  await snap(page, 'UX-111-open-in-browser-before', () => page.getByText('Client brief.pdf').first().dblclick());
  await snap(page, 'UX-116-overview-before', () => tab('Overview'));
  await snap(page, 'UX-118-dashboard-before', () => page.getByTestId('project-dashboard-button').click());
  await openSidebar(page, 'tasks');
  await snap(page, 'UX-119-tasks-before', () => page.waitForTimeout(600));
  await snap(page, 'UX-120-new-task-before', () => page.getByRole('button', { name: /New Task/ }).first().click());
  await page.reload(); await openSidebar(page, 'tasks');
  await snap(page, 'UX-123-task-detail-before', () => page.getByText('Issue tender drawings').first().click());
  await openSidebar(page, 'schedule');
  await snap(page, 'UX-126-week-overlap-before', () => page.waitForTimeout(600));
  await snap(page, 'UX-125-month-calendar-before', () => page.getByTestId('calendar-view-month').click());
  await snap(page, 'UX-128-new-event-before', () => page.getByRole('button', { name: /New Event/ }).click());
  await page.reload(); await openSidebar(page, 'schedule');
  await snap(page, 'UX-152-reminders-before', () => page.getByRole('radio', { name: 'Reminders' }).or(page.getByRole('tab', { name: 'Reminders' })).first().click());
  await openSidebar(page, 'meetings');
  await snap(page, 'UX-128-new-meeting-before', () => page.getByRole('button', { name: /New Meeting/ }).click());
  await page.reload(); await openSidebar(page, 'meetings');
  await snap(page, 'UX-129-minutes-before', () => page.getByText('Client meeting').first().click());
  await openSidebar(page, 'boards');
  await snap(page, 'UX-130-boards-before', () => page.waitForTimeout(600));
  await snap(page, 'UX-132-templates-before', () => page.getByRole('button', { name: /emplate/ }).first().click());
  await page.reload(); await openSidebar(page, 'boards');
  await snap(page, 'UX-131-board-editor-before', async () => { await page.getByRole('button', { name: /^Open/ }).first().click(); await page.waitForTimeout(800); });
  await page.reload();
  await snap(page, 'UX-135-search-before', async () => { const f = page.getByRole('textbox', { name: 'Ask or search workspace' }); await f.fill('Courtyard'); await f.press('Enter'); await page.waitForTimeout(1500); });
  await page.reload();
  const profile = async (item: string) => { await page.getByRole('button', { name: /^Account menu/ }).click(); await page.getByRole('menuitem', { name: item }).click(); };
  await snap(page, 'UX-140-preferences-before', () => profile('Settings'));
  await snap(page, 'UX-139-sessions-before', () => page.getByRole('tab', { name: /Security/ }).click());
  await snap(page, 'UX-141-help-before', () => profile('Help & Guide'));
  await goHome(page); await openModule(page, 'org_settings');
  await snap(page, 'UX-101-connections-before', () => page.getByRole('tab', { name: 'Connections' }).click());
  await snap(page, 'UX-142-billing-before', () => page.getByRole('tab', { name: /Billing/ }).click());
  await snap(page, 'UX-138-notifications-before', () => page.getByRole('button', { name: /Notifications/ }).first().click());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload(); await openProject(page, projectId);
  await snap(page, 'UX-149-phone-work-space-before', () => page.waitForTimeout(800));
  await openSidebar(page, 'schedule');
  await snap(page, 'UX-149-phone-schedule-before', () => page.waitForTimeout(600));
  console.log('NOT REACHED\n' + failed.join('\n'));
});

// Taken separately, because the first pass had no assigned Tasks and a wrong name for View.
test('before, Tasks and View', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  page.setDefaultTimeout(6000);
  const { projectId } = await seedStudio(page, request);
  await page.reload();
  await openSidebar(page, 'tasks');
  await snap(page, 'UX-119-tasks-before', () => page.getByText('Issue tender drawings').first().waitFor());
  await snap(page, 'UX-120-new-task-before', () => page.getByRole('button', { name: /New Task/ }).first().click());
  await page.reload(); await openSidebar(page, 'tasks');
  await snap(page, 'UX-123-task-detail-before', () => page.getByText('Issue tender drawings').first().click());
  await openProject(page, projectId);
  await snap(page, 'UX-105-view-menu-before', () => page.getByRole('button', { name: 'Work Space sort and filter view options' }).click());
});
