import { expect, test } from '@playwright/test';
import { createAndOpenProject, post, startOwner } from './adaptive-ui-helpers';

test('An invitation stays in sight, and says when no email could be sent', async ({ page, request }) => {
  await startOwner(page, request, 'easy.owner@explorer.test', 'Asha Rao', 'Clear Studio');
  await page.goto('/people');
  await expect(page.getByTestId('people-waiting')).toHaveCount(0);
  await page.getByTestId('invite-member-btn').click();
  await page.getByLabel(/Work or Studio Email/i).fill('ravi@clear.test');
  await page.getByTestId('confirm-send-invite').click();
  await expect(page.getByText('ravi@clear.test is invited, but no email was sent')).toBeVisible();
  await expect(page.getByTestId('people-waiting')).toContainText('1 invitation is waiting for an answer.');
  await page.getByTestId('people-waiting').getByRole('button', { name: 'See invitations' }).click();
  await expect(page.locator('[data-testid^="manage-invite-row-"]')).toContainText('ravi@clear.test');
});

test('A notice reads as a sentence, in one list, at the time of the reader', async ({ page, request }) => {
  await startOwner(page, request, 'easy.notice@explorer.test', 'Asha Rao', 'Notice Studio');
  const { activeOrganisation: { orgId } } = await (await page.request.get('/v1/orgs/current')).json() as { activeOrganisation: { orgId: string } };
  await request.post('/__test/seed-notification', { data: { orgId, recipientEmail: 'easy.notice@explorer.test', title: 'Invitation: Design review', body: '2031-12-31 13:30–14:30 (Asia/Kolkata) · Room 2' } });
  await page.goto('/notifications');
  const row = page.locator('[data-testid^="notification-item-"]');
  const shown = await page.evaluate(() => {
    const time = (at: string) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return `${time('2031-12-31T08:00:00Z')}–${time('2031-12-31T09:00:00Z')}`;
  });
  await expect(row).toContainText(`31 Dec 2031, ${shown} · Room 2`);
  await expect(row).not.toContainText('Asia/Kolkata');
  // The whole row opens it, not only the words of its title.
  const saved = page.waitForResponse((response) => /notifications\/[^/]+\/read$/.test(response.url()) && response.ok());
  await row.click({ position: { x: 300, y: 40 } });
  await saved;
  await page.goto('/notifications');
  await expect(row.locator('.cw-notice-dot')).toHaveAttribute('data-unread', 'false');
});

test('On a phone no text lies over another, and the head of a Project is one line', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startOwner(page, request, 'easy.phone@explorer.test', 'Asha Rao', 'Phone Studio');
  await page.goto('/profile/shortcuts');
  await expect(page.getByText('Fixed keys')).toBeVisible();
  const overlaps = await page.locator('.cw-keys').last().evaluate((grid) => {
    const cells = [...grid.children].filter((cell) => getComputedStyle(cell).display !== 'none').map((cell) => cell.getBoundingClientRect());
    return cells.filter((cell, i) => i % 2 === 0 && (cell.width < 100 || cell.right > cells[i + 1]!.left + 1)).length;
  });
  expect(overlaps).toBe(0);

  const projectId = await createAndOpenProject(page, 'Courtyard House');
  const middle = async (name: string | RegExp) => { const box = (await page.getByRole('button', { name }).first().boundingBox())!; return box.y + box.height / 2; };
  expect(Math.abs((await middle('Dashboard')) - (await middle('Actions for Courtyard House')))).toBeLessThan(6);
  await post(page, `/v1/projects/${projectId}/notes`, { title: 'Questions for the structural engineer', content: '<p>Can the beam be 450 mm?</p>', idempotencyKey: crypto.randomUUID() });
  await page.goto(`/projects/${projectId}/notes`);
  const cell = page.locator('[data-testid^="notes-list-row-"] td').first();
  await expect(cell).toContainText('Questions for the structural engineer');
  expect(await cell.evaluate((td) => td.scrollWidth - td.clientWidth)).toBeLessThanOrEqual(1);
});
