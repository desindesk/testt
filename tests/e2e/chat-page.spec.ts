import crypto from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { acceptTerms, persona, post, seedProject, startOwner } from './adaptive-ui-helpers';

const shot = async (page: Page, name: string) => { if (process.env.WALK) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.WALK}/${name}.png` }); } };
/** A dialog that still grows into place moves away from under a click. */
const opened = (page: Page) => expect.poll(() => page.locator('.ant-modal').evaluateAll((all) => all.length > 0 && all.every((one) => one.getAnimations({ subtree: true }).length === 0))).toBe(true);
const row = (page: Page, name: string) => page.getByTestId('chat-conversation').filter({ has: page.locator('.cw-chat-row-title', { hasText: name }) });

test('Chat page: one list, pins on top, one click to start, actions on a message, and room on a phone', async ({ page, request, browser }, info) => {
  test.setTimeout(150_000);
  page.setDefaultTimeout(10_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1366, height: 768 });
  await startOwner(page, request, 'asha@chatpage.test', 'Asha Rao', 'Rao Architects');
  const { projectId } = await seedProject(page, 'Hill View Villa', ['Ground floor.pdf']);
  await page.goto('/chat');
  await expect(page.getByText('No chats yet. Write to someone in your studio.')).toBeVisible();
  await shot(page, 'D1-empty');
  // Alone in the studio, it says so and does not look broken.
  await page.getByRole('button', { name: 'Message a person' }).click();
  await expect(page.getByRole('dialog')).toContainText('No one else is in your studio yet');
  await page.keyboard.press('Escape');

  const { activeOrganisation } = (await (await page.request.get('/v1/orgs/current')).json()) as { activeOrganisation: { orgId: string } };
  const people: Array<{ page: Page }> = [];
  for (const [email, name] of [['ben@chatpage.test', 'Ben Das'], ['gita@chatpage.test', 'Gita Bose']] as const) {
    await post(page, `/v1/orgs/${activeOrganisation.orgId}/invite`, { email });
    const { invitationToken } = (await (await request.get(`/__test/outbox-latest?topic=send_org_invitation&recipient=${encodeURIComponent(email)}`)).json()) as { invitationToken: string };
    await persona(request, email, name);
    const other = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage();
    await other.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
    await other.getByTestId('invite-signin-btn').click();
    await other.getByTestId('auth-provider-google').click();
    await acceptTerms(other);
    await other.getByTestId('accept-invitation-btn').click();
    await expect(other.getByTestId('home-workspace')).toBeVisible();
    people.push({ page: other });
  }
  const members = ((await (await page.request.get('/v1/people/manage/members')).json()) as { members: Array<{ membershipId: string; canonicalEmail: string }> }).members;
  const [ben, gita] = people as [{ page: Page }, { page: Page }];
  await page.request.put(`/v1/projects/${projectId}/direct-grants/${members.find((m) => m.canonicalEmail === 'ben@chatpage.test')!.membershipId}`, { data: { level: 'view' } });
  const say = async (who: Page, id: string, body: string) => expect((await who.request.post(`/v1/chat/conversations/${id}/messages`, { data: { id: crypto.randomUUID(), body } })).ok()).toBe(true);

  // One click on a name opens the chat. Opening it again does not make a second one.
  await page.reload();
  for (let i = 0; i < 2; i += 1) {
    await page.getByRole('button', { name: 'New', exact: true }).click();
    await opened(page);
    await page.getByRole('dialog').getByRole('button', { name: /Gita Bose/ }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Gita Bose' })).toBeVisible();
  }
  await expect(row(page, 'Gita Bose')).toHaveCount(1);
  const gitaChat = page.url().match(/chat\/([0-9a-f-]{36})/)![1]!;
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await shot(page, 'D2-new');
  await opened(page);
  await page.getByRole('dialog').getByRole('button', { name: /Ben Das/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Ben Das' })).toBeVisible();
  const benChat = page.url().match(/chat\/([0-9a-f-]{36})/)![1]!;
  await say(page, benChat, 'Morning Ben, did the stone samples come?');
  await say(ben.page, benChat, 'Yes, three of them. The grey one is the closest to the drawing, and it costs a little less than the one we had in the first list, so I would take it.');
  await say(ben.page, benChat, 'I put them on your desk.');
  // The open chat counts as read once the server knows. Only then does the count of the others mean something.
  await expect(page.getByTestId('chat-message').filter({ hasText: 'on your desk' })).toBeVisible();
  await expect.poll(async () => ((await (await page.request.get('/v1/chat/unread')).json()) as { unread: number }).unread).toBe(0);
  const project = await post<{ id: string }>(page, '/v1/chat/conversations', { kind: 'project', projectId });
  await say(ben.page, project.id, 'The ground floor plan is ready.');
  await say(gita.page, gitaChat, 'Can we move the site visit to 4 pm?');

  // All kinds are in one list, and each filter says where the unread ones are.
  await page.goto('/my-work/tasks');
  await page.getByTestId('sidebar-chat').click();
  await expect(page.getByTestId('chat-conversation')).toHaveCount(3);
  // The last chat stands open beside the list. Those with something unread wait for a click, and Back leaves Chat at once.
  await expect(page.getByRole('heading', { level: 2, name: 'Ben Das' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/chat/${benChat}`));
  expect(((await (await page.request.get('/v1/chat/unread')).json()) as { unread: number }).unread).toBeGreaterThan(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/my-work\/tasks$/);
  await page.goto('/chat');
  await expect(page.getByTestId('chat-conversation')).toHaveCount(3);
  // A Project is told from a person at a glance.
  await expect(row(page, 'Hill View Villa').locator('.cw-chat-mark[data-kind="project"]')).toBeVisible();
  await expect(row(page, 'Ben Das').locator('.cw-chat-mark')).toHaveCount(0);
  await page.getByTestId('chat-filter-project').hover();
  await expect(page.getByTestId('about-card')).toContainText('One chat for each Project');
  await shot(page, 'D2b-hover');
  await page.mouse.move(700, 700);
  await expect(page.getByTestId('page-back')).toHaveCount(1);
  const filter = (id: string) => page.getByTestId(`chat-filter-${id}`);
  const total = Number(await page.getByTestId('chat-unread-badge').innerText());
  await expect(filter('all')).toHaveText(`All${total}`);
  await expect(filter('project')).toHaveText('Projects1');
  await expect(filter('group')).toHaveText('Groups');
  await expect(filter('team')).toBeInViewport({ ratio: 1 });
  expect(await page.getByPlaceholder('Write a message').evaluate((node) => node.scrollHeight - node.clientHeight)).toBe(0);
  // All five stand in one row, with their counts.
  const tops = await Promise.all(['all', 'direct', 'group', 'project', 'team'].map(async (id) => Math.round((await filter(id).boundingBox())!.y)));
  expect(Math.max(...tops) - Math.min(...tops), tops.join()).toBeLessThan(4);
  await shot(page, 'D3-list');

  // A pinned chat stands on top and stays there with every filter, after a reload too.
  await row(page, 'Hill View Villa').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Pin to the top' }).click();
  const pinned = page.getByRole('region', { name: 'Pinned chats' });
  await expect(pinned).toContainText('Hill View Villa');
  await page.reload();
  for (const id of ['direct', 'group', 'team', 'project', 'all']) {
    await filter(id).click();
    await expect(pinned, id).toContainText('Hill View Villa');
    await expect(row(page, 'Ben Das')).toHaveCount(id === 'direct' || id === 'all' ? 1 : 0);
  }
  await expect(page.getByTestId('chat-conversation').first()).toContainText('Hill View Villa');

  // Archived chats are behind the three dots, and there is one way back.
  await row(page, 'Gita Bose').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Archive' }).click();
  await expect(row(page, 'Gita Bose')).toHaveCount(0);
  // The count in the sidebar and in the list stay the same number.
  await expect(filter('all')).toHaveText('All1');
  await expect(page.getByTestId('chat-unread-badge')).toHaveText('1');
  await page.getByRole('button', { name: 'Chat options' }).click();
  await page.getByRole('menuitem', { name: 'Archived chats' }).click();
  await expect(page.getByRole('heading', { name: 'Archived chats' })).toBeVisible();
  await expect(page.getByTestId('chat-conversation')).toHaveCount(1);
  await page.getByRole('button', { name: 'Back to all chats' }).click();
  await expect(page.getByTestId('chat-conversation')).toHaveCount(2);

  // A message shows what can be done with it, and nothing moves when it does.
  await row(page, 'Ben Das').click();
  await expect(page.locator('.cw-chat-title small')).toHaveText('');
  await expect(page.locator('.cw-chat-sender')).toHaveCount(0);
  const long = page.getByTestId('chat-message').filter({ hasText: 'three of them' });
  const before = await long.boundingBox();
  // A short message stays on one line.
  expect((await page.getByTestId('chat-message').filter({ hasText: 'on your desk' }).locator('p').boundingBox())!.height).toBeLessThan(24);
  await long.hover();
  await long.getByRole('button', { name: 'React 👍' }).click();
  await expect(long.getByRole('button', { name: '👍 1' })).toBeVisible();
  const bubble = (await long.locator('.cw-chat-bubble').boundingBox())!, quick = (await long.locator('.cw-chat-quick').boundingBox())!;
  expect(quick.x).toBeGreaterThanOrEqual(bubble.x + bubble.width - 1);
  expect(quick.y).toBeLessThan(bubble.y + bubble.height);
  expect((await long.boundingBox())!.width).toBeCloseTo(before!.width, 0);
  await long.getByRole('button', { name: 'Reply', exact: true }).click();
  await expect(page.locator('.cw-chat-context')).toContainText('Reply to Ben Das');
  await page.keyboard.press('Escape');
  await shot(page, 'D4-conversation');
  await long.locator('.cw-chat-bubble').click({ button: 'right' });
  await expect(page.getByRole('menu', { name: 'Message actions' }).locator('li[role="menuitem"]')).toContainText(['Reply', 'Forward…', 'Copy text', 'Copy message link', 'Create Task…', 'Link to Project…', 'Pin message']);
  await expect(page.getByRole('menu', { name: 'Message actions' }).locator('.ant-menu-item-divider')).toHaveCount(2);
  await shot(page, 'D5-menu');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add attachment' }).click();
  await shot(page, 'D6-attach');
  await page.keyboard.press('Escape');

  // On a phone the message box is the last row, with Ask or search beside it.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/chat');
  await shot(page, 'D7-phone-list');
  await row(page, 'Ben Das').click();
  const pill = (await page.getByTestId('ai-search-pill').boundingBox())!, send = (await page.getByRole('button', { name: 'Send message' }).boundingBox())!;
  const messages = (await page.locator('.cw-chat-messages').boundingBox())!;
  expect(send.y + send.height).toBeGreaterThan(815);
  expect(pill.x).toBeGreaterThanOrEqual(send.x + send.width);
  expect(messages.y).toBeLessThan(180);
  expect(messages.height).toBeGreaterThan(580);
  // The arrow of the header, because on a phone that row is the way to the other pages, and the one that leads to the list of chats.
  await expect(page.getByRole('button', { name: /back/i })).toHaveCount(2);
  await shot(page, 'D8-phone');
  expect(errors).toEqual([]);
});
