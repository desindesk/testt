import crypto from 'node:crypto';
import { expect, test } from '@playwright/test';
import { enterWorkspace, acceptTerms, goHome, persona, post, seedProject, shot, startOwner } from './adaptive-ui-helpers';

const at = (days: number, hour: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
const localDay = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

test.beforeEach(async ({ page }) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('opens exactly what was found, and answers fixed requests without guessing', async ({ page, request }, info) => {
  await startOwner(page, request, 'search.owner@find.test', 'Asha Rao', 'Find Studio');
  await seedProject(page, 'Harbour', ['Harbour facade.pdf']);
  const { item } = await post<{ item: { id: string } }>(page, '/v1/schedule', { itemKind: 'meeting', title: 'Harbour review', startsAt: at(1, 10), endsAt: at(1, 11) });
  await post(page, '/v1/tasks', { title: 'Order harbour glass', dueDate: localDay(0) });
  await post(page, '/v1/tasks', { title: 'Late survey', dueDate: localDay(-2) });
  await page.reload();
  const ask = async (text: string) => {
    // The open window has its own field, and Home waits behind it.
    const inWindow = page.getByTestId('ai-search-window').getByRole('textbox', { name: /Ask or search/ });
    const input = (await inWindow.count()) ? inWindow : page.getByRole('textbox', { name: /Ask or search/ }).first();
    await input.fill(text);
    await input.press('Enter');
  };
  const latest = page.getByTestId('ask-search-conversation').locator('article').last();

  await ask('Harbour');
  await expect(latest.getByRole('region', { name: 'Best match' })).toContainText('Harbour');
  await expect(latest.getByRole('region', { name: 'Files' })).toContainText('Harbour facade.pdf');
  await expect(latest.getByRole('region', { name: 'Meetings and Events' })).toContainText('Harbour review');
  await expect(latest).toContainText('10:00');
  await shot(page, info, '01-results');
  await latest.getByRole('button', { name: 'Harbour review' }).click();
  await expect(page.getByRole('heading', { name: 'Harbour review' })).toBeVisible();
  expect(item.id).toBeTruthy();

  await goHome(page);
  await ask('What needs attention?');
  await expect(latest.getByRole('region', { name: 'Overdue' })).toContainText('Late survey');
  await expect(latest.getByRole('region', { name: 'Due in the next 7 days' })).toContainText('Order harbour glass');
  await ask('Brief me');
  await expect(latest.getByRole('region', { name: 'Today: Tasks due' })).toContainText('Order harbour glass');
  await expect(latest.getByRole('region', { name: 'Next 7 days: Schedule' })).toContainText('Harbour review');
  await shot(page, info, '02-brief');
  await ask('Catch me up');
  await expect(latest).toContainText('This is not available yet.');

  // A reminder opens the normal form. Nothing exists until Save.
  await ask('Remind me to call the client tomorrow at 5pm');
  const form = page.getByTestId('reminder-editor');
  await expect(form.getByLabel('Description *')).toHaveValue('call the client');
  await expect(form.getByRole('textbox', { name: 'Time', exact: true })).toHaveValue('17:00');
  const count = async () => ((await (await page.request.get('/v1/reminders')).json()) as { upcoming: unknown[] }).upcoming.length;
  expect(await count()).toBe(0);
  await page.locator('.cw-side-panel').getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  expect(await count()).toBe(1);

  // The conversation is kept with the account, as a dated snapshot.
  await expect.poll(async () => ((await (await page.request.get('/v1/search/conversations')).json()) as { conversations: unknown[] }).conversations.length).toBeGreaterThan(0);
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await ask('Harbour');
  await page.getByTestId('ai-switcher').click();
  await page.getByTestId('ai-conversation-row').nth(1).getByRole('button').first().click();
  await expect(page.getByTestId('saved-answer-note').first()).toContainText('It may be out of date.');
});

test('an invitation in Notifications opens the item, where the person can answer', async ({ browser, page, request }, info) => {
  await startOwner(page, request, 'invite.owner@find.test', 'Omar Ali', 'Invite Studio');
  const { activeOrganisation } = (await (await page.request.get('/v1/orgs/current')).json()) as { activeOrganisation: { orgId: string } };
  await post(page, `/v1/orgs/${activeOrganisation.orgId}/invite`, { email: 'invite.guest@find.test' });
  const { invitationToken } = (await (await request.get('/__test/outbox-latest?topic=send_org_invitation&recipient=invite.guest%40find.test')).json()) as { invitationToken: string };
  await persona(request, 'invite.guest@find.test', 'Gita Bose');
  const guestContext = await browser.newContext({ baseURL: info.project.use.baseURL });
  const guest = await guestContext.newPage();
  await guest.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await guest.getByTestId('invite-signin-btn').click();
  await guest.getByTestId('auth-provider-google').click();
  await acceptTerms(guest);
  await guest.getByTestId('accept-invitation-btn').click();
  await expect(guest.getByTestId('global-org-name').or(guest.getByTestId('home-workspace')).first()).toBeVisible();
  const { members } = (await (await page.request.get('/v1/people/members')).json()) as { members: Array<{ membershipId: string; displayName: string }> };
  const membershipId = members.find((m) => m.displayName === 'Gita Bose')!.membershipId;
  const { item } = await post<{ item: { id: string } }>(page, '/v1/schedule', {
    itemKind: 'event', title: 'Crane lift', startsAt: at(1, 9), endsAt: at(1, 10), participants: [{ kind: 'member', membershipId, role: 'required' }]
  });
  await post(page, `/v1/schedule/${item.id}/send`, { operationId: crypto.randomUUID() });
  await guest.reload();
  await enterWorkspace(guest);
  await guest.getByRole('button', { name: /Notifications/ }).first().click();
  await guest.getByText('Invitation: Crane lift').click();
  const panel = guest.locator('.cw-side-panel');
  await panel.getByRole('button', { name: 'Accept' }).click();
  await expect(panel.getByRole('button', { name: 'Accept' })).toHaveAttribute('aria-pressed', 'true');
  await shot(guest, info, '01-invited');
  await guestContext.close();
});

test('Ask answers how to do something from Help, and Find related starts from the open record', async ({ page, request }) => {
  await startOwner(page, request, 'helpful.owner@ask.test', 'Asha Rao', 'Helpful Studio');
  await post(page, '/v1/tasks', { title: 'Kitchen tiles' });
  await post(page, '/v1/tasks', { title: 'Kitchen grout' });
  const ask = page.getByRole('textbox', { name: /ask|search/i }).first();
  await ask.fill('How do I create a Project?');
  await ask.press('Enter');
  await expect(page.getByTestId('ask-search-conversation')).toContainText('Create your first Project');
  await page.getByRole('button', { name: 'Open in Help & Guides' }).click();
  await expect(page).toHaveURL(/\/help\/create_project/);

  await page.goto('/my-work/tasks');
  await page.getByText('Kitchen tiles').first().click();
  await page.getByRole('button', { name: 'Task actions' }).click();
  // No AI service is set up here, so a summary is not offered.
  await expect(page.getByRole('menuitem', { name: /Summarise/ })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Find related' }).click();
  await expect(page.getByTestId('ask-search-conversation')).toContainText('Also has “kitchen” or “tiles”');
  await expect(page.getByTestId('ask-search-conversation')).toContainText('Kitchen grout');
});
