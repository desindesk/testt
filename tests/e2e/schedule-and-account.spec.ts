import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { openSettings, goHome, openModule, openSidebar, post, seedProject, shot, startOwner } from './adaptive-ui-helpers';

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const pick = async (page: Page, field: string, option: string) => {
  await page.getByRole('combobox', { name: field, exact: true }).click();
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option', { hasText: option }).first().click();
};

test.beforeEach(async ({ page }) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('plans, edits, sends, deletes and restores an Event, and works with its files and reminders', async ({ page, request }, info) => {
  await startOwner(page, request, 'schedule.owner@plan.test', 'Asha Rao', 'Plan Studio');
  const { projectId } = await seedProject(page, 'Tower', ['Facade.pdf']);
  await openSidebar(page, 'schedule');

  // Create through the form, with a repeat, a reminder and someone outside the Organisation.
  await page.getByTestId('schedule-new').click();
  await page.getByRole('menuitem', { name: 'Event' }).click();
  const panel = page.locator('.cw-side-panel');
  await panel.getByLabel('Title *').fill('Site walk');
  await panel.getByLabel('Location').fill('Gate 4');
  await panel.getByRole('combobox', { name: 'Participants' }).fill('client@outside.test');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(panel.getByRole('list', { name: 'Chosen participants' })).toContainText('client@outside.test');
  await panel.getByRole('button', { name: 'More options' }).click();
  await pick(page, 'Repeat', 'Weekly');
  await pick(page, 'Repeat ends', 'After');
  await panel.getByRole('spinbutton', { name: 'Number of times' }).fill('3');
  await pick(page, 'Project', 'Tower');
  await pick(page, 'Remind me', '1 hour before');
  await page.keyboard.press('Escape');
  await shot(page, info, '01-new-event');
  await panel.getByRole('button', { name: 'Save' }).click();
  await expect(panel).toContainText('Every week, 3 times');
  await expect(panel).toContainText('1 person has not been invited yet.');
  await page.getByTestId('calendar-view-agenda').click();
  await expect(page.getByTestId('calendar-agenda-view').getByText('Site walk')).toHaveCount(3);

  // Nothing leaves before the review.
  await panel.getByRole('button', { name: 'Send invitations…' }).click();
  await expect(page.getByTestId('send-review')).toContainText('New invitations');
  await expect(page.getByTestId('send-review')).toContainText('client@outside.test');
  await shot(page, info, '02-send-review');
  await page.getByRole('dialog').getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByTestId('send-review')).toBeHidden();
  await expect(panel.getByRole('button', { name: 'Send invitations…' })).toHaveCount(0);

  // Reminder and a real file.
  await panel.getByRole('button', { name: 'Show more' }).click();
  await expect(panel.getByRole('region', { name: 'Reminders' })).toContainText('1 hour before');
  await panel.getByTestId('add-attachment-btn').click();
  await page.getByRole('button', { name: 'Add Facade.pdf' }).click();
  await expect(panel.getByTestId('item-attachments')).toContainText('Facade.pdf');

  // Change only one date.
  await panel.getByRole('button', { name: 'Edit', exact: true }).click();
  await panel.getByLabel('Title *').fill('Site walk with crane');
  await panel.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('radio', { name: 'Entire series' })).toBeVisible();
  await page.locator('.ant-modal').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('calendar-agenda-view').getByText('Site walk with crane')).toHaveCount(1);
  await expect(page.getByTestId('calendar-agenda-view').getByText('Site walk', { exact: true })).toHaveCount(2);

  // Delete the series and bring it back.
  await panel.getByRole('button', { name: /^Actions for/ }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('radio', { name: 'Entire series' }).check();
  await page.locator('.ant-modal').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByTestId('calendar-agenda-view')).not.toContainText('Site walk');
  await page.getByRole('button', { name: 'Trash' }).click();
  await page.getByRole('button', { name: /^Restore Site walk/ }).click();
  await expect(page.getByTestId('schedule-recently-deleted')).toContainText('Nothing was deleted');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByTestId('calendar-agenda-view').getByText(/Site walk/)).toHaveCount(3);
  expect(projectId).toBeTruthy();
});

test('moves an Event by drag and by keyboard, and draws its real length', async ({ page, request }, info) => {
  await startOwner(page, request, 'schedule.drag@plan.test', 'Dev Shah', 'Drag Studio');
  await post(page, '/v1/schedule', { itemKind: 'event', title: 'Review', startsAt: new Date(`${day(0)}T09:00:00`).toISOString(), endsAt: new Date(`${day(0)}T11:00:00`).toISOString() });
  await post(page, '/v1/schedule', { itemKind: 'event', title: 'Overlap', startsAt: new Date(`${day(0)}T10:00:00`).toISOString(), endsAt: new Date(`${day(0)}T11:00:00`).toISOString() });
  await openSidebar(page, 'schedule');
  const review = page.getByTestId('calendar-week-view').getByRole('button', { name: /^Review/ });
  const overlap = page.getByTestId('calendar-week-view').getByRole('button', { name: /^Overlap/ });
  const [a, b] = [(await review.boundingBox())!, (await overlap.boundingBox())!];
  expect(a.height).toBeGreaterThan(b.height * 1.8);
  expect(b.x).toBeGreaterThanOrEqual(a.x + a.width - 1);
  await shot(page, info, '01-week');
  await review.focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(review).toContainText('09:30');
  // Two hours further down in the same column.
  const box = (await review.boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 12, box.y + 60, { steps: 4 });
  const hour = (await page.locator('[data-slot$="-10"]').first().boundingBox())!.height;
  await page.mouse.move(box.x + 12, box.y + hour * 4.2, { steps: 6 });
  await page.mouse.up();
  await expect(review).toContainText('13:30');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(review).toContainText('09:30');
});

test('writes a Meeting, keeps the text, and links a Task and a file', async ({ page, request }, info) => {
  await startOwner(page, request, 'meeting.owner@plan.test', 'Mira Nair', 'Meet Studio');
  await seedProject(page, 'Tower', ['Minutes template.docx']);
  await post(page, '/v1/tasks', { title: 'Order glass' });
  await openSidebar(page, 'meetings');
  await page.getByRole('button', { name: '+ New Meeting' }).click();
  await page.getByLabel('Title *').fill('Design review');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Design review' })).toBeVisible();
  const agenda = page.getByRole('textbox', { name: 'Agenda' });
  await agenda.click();
  await page.keyboard.type('Facade colour');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  // Naming someone who can open the Meeting. The server test proves who is told; here one colleague is offered.
  const membershipId = '5f0f7c1e-1111-4111-8111-111111111111';
  await page.route('**/v1/schedule/*/people', (route) => route.fulfill({ json: { members: [{ membershipId, displayName: 'Dev Rao' }] } }));
  await page.getByRole('button', { name: '@ Mention' }).click();
  await page.keyboard.type('de');
  await expect(page.getByRole('option', { name: 'Dev Rao' })).toHaveAttribute('aria-selected', 'true');
  const sent = page.waitForRequest((req) => req.method() === 'PATCH' && req.url().endsWith('/content') && req.postDataJSON().mentionMembershipIds.length > 0);
  await page.keyboard.press('Enter');
  await expect(agenda).toContainText('Facade colour @Dev Rao');
  expect((await sent).postDataJSON().mentionMembershipIds).toEqual([membershipId]);
  await page.unroute('**/v1/schedule/*/people');
  await page.getByRole('tab', { name: 'Related Tasks' }).or(page.getByRole('radio', { name: 'Related Tasks' })).first().click();
  await page.getByRole('button', { name: 'Add existing Task' }).click();
  await page.getByRole('button', { name: 'Add Order glass' }).click();
  await expect(page.getByRole('cell', { name: 'Order glass' })).toBeVisible();
  await page.getByTestId('add-attachment-btn').click();
  await page.getByRole('button', { name: 'Add Minutes template.docx' }).click();
  await expect(page.getByTestId('item-attachments')).toContainText('Minutes template.docx');
  await page.getByTestId('meeting-add-related-btn').click();
  await page.getByRole('button', { name: 'Add Minutes template.docx' }).click();
  await expect(page.getByTestId('meeting-related-section')).toContainText('Minutes template.docx');
  await shot(page, info, '01-meeting');
  // The link opens the same Meeting again.
  const { upcoming } = (await (await page.request.get('/v1/meetings')).json()) as { upcoming: Array<{ id: string }> };
  await page.goto(`/my-work/meetings/${upcoming[0]!.id}`);
  await expect(page.getByRole('textbox', { name: 'Agenda' })).toContainText('Facade colour');
});

test('sets, changes, repeats and removes a reminder', async ({ page, request }, info) => {
  await startOwner(page, request, 'reminder.owner@plan.test', 'Ravi Iyer', 'Remind Studio');
  await openSidebar(page, 'schedule');
  await page.getByRole('radio', { name: 'Reminders' }).or(page.getByRole('tab', { name: 'Reminders' })).first().click();
  await page.getByTestId('schedule-new').click();
  await page.getByRole('menuitem', { name: 'Reminder' }).click();
  const form = page.getByTestId('reminder-editor');
  await form.getByLabel('Description *').fill('Water samples');
  await page.locator('.cw-side-panel').getByRole('button', { name: 'Save' }).click();
  await expect(form).toContainText('Enter a description, a date and a time.');
  await form.getByRole('textbox', { name: 'Time', exact: true }).fill('23:50');
  await page.keyboard.press('Tab');
  await pick(page, 'Repeat', 'Daily');
  await page.locator('.cw-side-panel').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('reminder-row')).toContainText('Every day');
  await page.getByRole('button', { name: 'Actions for Water samples' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await form.getByLabel('Description *').fill('Water samples, tank B');
  await page.locator('.cw-side-panel').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('reminder-row')).toContainText('tank B');
  await shot(page, info, '01-reminders');
  await page.getByRole('button', { name: /^Actions for/ }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('No reminders', { exact: true })).toBeVisible();
});

test('downloads a real export and proves who is asking before a sensitive change', async ({ page, request }, info) => {
  await startOwner(page, request, 'account.owner@plan.test', 'Nila Das', 'Account Studio');
  await seedProject(page, 'Export me', ['Plan.pdf']);
  await openModule(page, 'org_settings');
  await openSettings(page, 'org-management');
  await expect(page.getByTestId('org-management-panel')).toBeVisible();
  await page.getByRole('button', { name: 'Export Organisation Data First' }).click();
  await page.getByRole('button', { name: 'Prepare Export' }).click();
  await expect(page.getByTestId('export-ready')).toBeVisible();
  await shot(page, info, '01-export');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download', exact: true }).click()]);
  const zip = await readFile(await file.path());
  expect(zip.subarray(0, 2).toString()).toBe('PK');
  expect(zip.includes('manifest.json')).toBe(true);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).last().click();

  await page.getByTestId('profile-trigger').or(page.getByRole('button', { name: /Nila Das/ })).first().click();
  await page.getByRole('menuitem', { name: 'Profile', exact: true }).click();
  await openSettings(page, 'security');
  await expect(page.getByTestId('active-sessions')).toContainText('this device');
  await shot(page, info, '02-security');

  // Deleting the Organisation asks who it is first, with a fresh Google sign in. The old session alone is not enough.
  await post(page, '/__test/expire-reauthentication', {});
  await goHome(page);
  await openModule(page, 'org_settings');
  await openSettings(page, 'org-management');
  const remove = async () => {
    await page.getByRole('button', { name: 'Delete Organisation' }).click();
    await page.getByRole('dialog').getByRole('textbox').fill('Account Studio');
    await page.getByRole('dialog').getByRole('button', { name: /^Delete/ }).click();
  };
  await remove();
  await expect(page.getByTestId('reauthentication-form')).toBeVisible();
  await page.getByTestId('reauthentication-form').getByRole('button', { name: /Google/ }).click();
  await expect(page.getByText('You are confirmed for 15 minutes. Choose the action again.')).toBeVisible();
  await remove();
  await expect(page.getByTestId('org-pending-deletion-recovery')).toBeVisible();
  await shot(page, info, '03-waiting-to-be-deleted');
  await page.getByRole('button', { name: 'Recover Organisation' }).click();
  await expect(page.getByTestId('home-workspace')).toBeVisible();
});
