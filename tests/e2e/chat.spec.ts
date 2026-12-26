import { expect, test, type Page } from '@playwright/test';
import { goHome, openChat, openProject, persona, post, scanLayout, seedProject, shot, startOwner, acceptTerms } from './adaptive-ui-helpers';

test.use({ video: process.env.CWOS_E2E_VIDEO === '1' ? 'on' : 'off', viewport: { width: 1280, height: 800 } });

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('Chat between two people: live messages, receipts, sharing, files, tasks, offline queue and links', async ({ page, request, browser }, info) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startOwner(page, request, 'olive@chat.test', 'Olive Owner', 'Chat Studio');
  const { projectId } = await seedProject(page, 'Harbour Pavilion', ['Harbour-Plan.dwg']);
  const { activeOrganisation } = (await (await page.request.get('/v1/orgs/current')).json()) as { activeOrganisation: { orgId: string } };
  await page.request.post(`/v1/orgs/${activeOrganisation.orgId}/invite`, { data: { email: 'ben@chat.test' } });
  const { invitationToken } = (await (await request.get('/__test/outbox-latest?topic=send_org_invitation&recipient=ben%40chat.test')).json()) as { invitationToken: string };
  await persona(request, 'ben@chat.test', 'Ben Member');
  const benContext = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const ben = await benContext.newPage();
  ben.on('pageerror', (e) => errors.push(e.message));
  // A step that hangs names itself instead of using up the whole test's time.
  for (const p of [page, ben]) p.setDefaultTimeout(30_000);
  await ben.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await ben.getByTestId('invite-signin-btn').click();
  await ben.getByTestId('auth-provider-google').click();
  await acceptTerms(ben);
  await ben.getByTestId('accept-invitation-btn').click();
  await expect(ben.getByTestId('global-org-name')).toBeVisible();

  const box = (p: Page) => p.getByRole('textbox', { name: 'Message', exact: true });
  const bubble = (p: Page, text: string) => p.getByTestId('chat-message').filter({ hasText: text });
  const menu = async (p: Page, text: string, item: string | RegExp) => {
    await bubble(p, text).first().locator('.cw-chat-bubble').click({ button: 'right' });
    await p.getByRole('menu', { name: 'Message actions' }).getByRole('menuitem', { name: item }).click();
  };

  // Start a direct conversation. Nothing is claimed as delivered before the other side confirms it.
  await openChat(page);
  await expect(page.getByText('No chats yet. Write to someone in your studio.')).toBeVisible();
  await page.getByRole('button', { name: 'Message a person' }).click();
  // One click on the name opens the chat.
  await page.getByRole('dialog', { name: 'New conversation' }).getByRole('button', { name: /Ben Member/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await ben.goto('about:blank');
  await box(page).fill('Morning Ben, see https://example.com/spec <b>not bold</b>');
  await box(page).press('Enter');
  await expect(bubble(page, 'Morning Ben')).toBeVisible();
  await expect(page.getByTestId('chat-status').last()).toContainText('Sent');
  await expect(page.locator('.cw-chat-bubble b')).toHaveCount(0);
  await ben.goto('/');
  // Home stays free of Chat; the unread count is on Chat in the workspace sidebar.
  await expect(ben.getByTestId('home-workspace')).toBeVisible();
  await expect(ben.getByTestId('chat-unread-badge')).toHaveCount(0);
  await ben.getByTestId('home-dest-my_work').click();
  await expect(ben.getByTestId('chat-unread-badge')).toHaveText('1');
  await expect(page.getByTestId('chat-status').last()).toContainText('Delivered');
  await openChat(ben);
  await ben.getByTestId('chat-conversation').click();
  await ben.bringToFront();
  await expect(bubble(ben, 'Morning Ben')).toBeVisible();
  await expect(ben.getByTestId('chat-unread-badge')).toHaveCount(0);
  await expect(page.getByTestId('chat-status').last()).toContainText('Read');

  // Live reply, typing, reaction and edit.
  await box(ben).pressSequentially('Hi');
  await expect(page.getByText('Ben Member is typing…')).toBeVisible();
  await box(ben).fill('Hi Olive, panels arrive Tuesday');
  await box(ben).press('Enter');
  await expect(bubble(page, 'panels arrive Tuesday').first()).toBeVisible();
  await menu(page, 'panels arrive', 'React 👍');
  await expect(bubble(ben, 'panels arrive').getByRole('button', { name: '👍 1' })).toBeVisible();
  await menu(page, 'panels arrive', 'Reply');
  await box(page).fill('Great, thank you');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(bubble(ben, 'Great, thank you').locator('.cw-chat-quote')).toContainText('panels arrive Tuesday');
  await box(page).press('ArrowUp');
  await expect(box(page)).toHaveValue('Great, thank you');
  await box(page).fill('Great, thank you!');
  await box(page).press('Enter');
  await expect(bubble(ben, 'Great, thank you!')).toContainText('Edited');
  await shot(page, info, 'chat-1-conversation');

  // Sharing names the record only for someone who may open it.
  await page.getByRole('button', { name: 'Add attachment' }).click();
  await page.getByRole('menuitem', { name: 'File, Task or Project from here' }).click();
  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill('Harbour');
  await page.getByRole('button', { name: /Harbour Pavilion Project$/ }).click();
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByTestId('chat-message').last()).toContainText('Harbour Pavilion');
  await expect(ben.getByTestId('chat-message').last()).toContainText('Project unavailable');
  await expect(ben.getByTestId('chat-message').last()).not.toContainText('Harbour');

  // Uploads are off until an Owner approves them.
  await page.getByRole('button', { name: 'Add attachment' }).click();
  await expect(page.getByRole('menuitem', { name: 'Upload a file' })).toBeDisabled();
  // An Owner gets there in one click, with the choice on screen. A Member is told whom to ask.
  await ben.getByRole('button', { name: 'Add attachment' }).click();
  await expect(ben.getByRole('menu', { name: 'Add attachment' })).toContainText('Ask your Owner or Admin');
  await expect(ben.getByRole('menuitem', { name: 'Turn on in Settings' })).toHaveCount(0);
  await ben.keyboard.press('Escape');
  await page.getByRole('menuitem', { name: 'Turn on in Settings' }).click();
  await expect(page.getByRole('checkbox', { name: 'Allow file uploads in Chat' })).toBeInViewport();
  await page.getByRole('checkbox', { name: 'Allow file uploads in Chat' }).check();
  await expect(page.getByRole('checkbox', { name: 'Allow file uploads in Chat' })).toBeChecked();
  await openChat(page);
  await page.getByTestId('chat-conversation').first().click();
  await page.locator('.cw-chat-composer input[type="file"]').setInputFiles([
    { name: 'site.png', mimeType: 'image/png', buffer: PNG }, { name: 'plan.dwg', mimeType: 'application/acad', buffer: Buffer.from('AC1032') }]);
  await expect(page.getByText('This file type is not supported')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send message' })).toBeDisabled();
  await page.getByRole('button', { name: 'Remove plan.dwg' }).click();
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(ben.locator('.cw-chat-image img')).toBeVisible();
  await expect.poll(() => ben.locator('.cw-chat-image img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);

  // A Task from a message is reviewed first, then saved through the normal Task form.
  await menu(page, 'panels arrive', 'Create Task…');
  const form = page.getByRole('dialog', { name: 'New Task' });
  await expect(form.getByLabel('Title *')).toHaveValue('Hi Olive, panels arrive Tuesday');
  expect(((await (await page.request.get('/v1/tasks/my-work')).json().catch(() => ({ tasks: [] }))) as { tasks?: unknown[] }).tasks ?? []).toHaveLength(0);
  await form.getByLabel('Title *').fill('Receive panels');
  await form.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(page.locator('.cw-attachment-list')).toContainText('Receive panels');
  await page.getByRole('button', { name: 'Send message' }).click();
  await page.getByTestId('chat-message').last().getByRole('button', { name: /Receive panels/ }).click();
  await expect(page.getByRole('heading', { name: 'Tasks', exact: true })).toBeVisible();
  await expect(page.getByText('Receive panels').first()).toBeVisible();

  // Messages written without a connection wait, survive a reload and arrive once, in order.
  await ben.route('**/messages', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
  await box(ben).fill('Queued one');
  await box(ben).press('Enter');
  await box(ben).fill('Queued two');
  await box(ben).press('Enter');
  await expect(ben.getByTestId('chat-outgoing')).toHaveCount(2);
  await ben.unroute('**/messages');
  await ben.reload();
  await openChat(ben);
  await ben.getByTestId('chat-conversation').first().click();
  await expect(ben.getByTestId('chat-outgoing')).toHaveCount(0);
  await openChat(page);
  await page.getByTestId('chat-conversation').first().click();
  await expect(bubble(page, 'Queued two')).toBeVisible();
  const texts = await page.getByTestId('chat-message').allInnerTexts();
  expect(texts.filter((t) => t.includes('Queued')).map((t) => t.match(/Queued \w+/)![0])).toEqual(['Queued one', 'Queued two']);

  // Search, message link, delete.
  await page.getByRole('searchbox', { name: 'Search conversations and messages' }).fill('panel');
  await page.getByTestId('chat-search-hit').first().click();
  await expect(page.locator('.cw-chat-message[data-focus="true"]')).toContainText('panels arrive');
  // R on a focused message replies to it, through the same action as the menu; Escape cancels the reply.
  await page.locator('.cw-chat-message[data-focus="true"]').focus();
  await page.keyboard.press('r');
  await expect(page.locator('.cw-chat-context')).toContainText('Reply to');
  await page.keyboard.press('Escape');
  await expect(page.locator('.cw-chat-context')).toHaveCount(0);
  await menu(ben, 'Queued one', 'Copy message link');
  const link = await ben.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/chat\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/);
  await ben.goto(link);
  await expect(ben.locator('.cw-chat-message[data-focus="true"]')).toContainText('Queued one');
  await menu(ben, 'Queued one', 'Delete…');
  await ben.getByRole('button', { name: 'Delete message' }).click();
  await expect(page.getByText('Message deleted').first()).toBeVisible();
  await expect(bubble(page, 'Queued one')).toHaveCount(0);

  // Losing Project access closes the Project conversation.
  const { members } = (await (await page.request.get('/v1/people/manage/members')).json()) as { members: Array<{ membershipId: string; canonicalEmail: string }> };
  const benMembership = members.find((m) => m.canonicalEmail === 'ben@chat.test')!.membershipId;
  await page.request.put(`/v1/projects/${projectId}/direct-grants/${benMembership}`, { data: { level: 'view' } });
  const projectChat = await post<{ id: string }>(page, '/v1/chat/conversations', { kind: 'project', projectId });
  await ben.goto(`/chat/${projectChat.id}`);
  await expect(ben.getByRole('heading', { name: 'Harbour Pavilion' })).toBeVisible();
  await box(ben).fill('Project hello');
  await box(ben).press('Enter');
  await expect(bubble(ben, 'Project hello')).toBeVisible();
  await page.request.delete(`/v1/projects/${projectId}/direct-grants/${benMembership}`);
  await box(ben).fill('Still here?');
  await box(ben).press('Enter');
  await expect(ben.getByText(/no longer available to you|Not sent/).first()).toBeVisible();

  // Keyboard, phone layout and dark appearance.
  await goHome(page);
  await page.keyboard.press('Alt+Shift+0');
  await expect(page.getByTestId('chat-workspace')).toBeVisible();
  await page.keyboard.press('Alt+Shift+J');
  await expect(page.getByRole('dialog', { name: 'New conversation' })).toBeVisible();
  await page.keyboard.press('Escape');
  for (const [width, height] of [[1920, 1080], [1024, 768], [768, 1024], [390, 844], [360, 740]] as const) {
    await page.setViewportSize({ width, height });
    await openChat(page);
    expect(await scanLayout(page), `list at ${width}`).toMatchObject({ pageOverflow: 0, unreachable: [], overlaps: [] });
    await page.getByTestId('chat-conversation').filter({ hasText: 'Ben Member', hasNotText: 'Harbour Pavilion' }).click();
    await expect(box(page)).toBeInViewport();
    expect(await scanLayout(page), `conversation at ${width}`).toMatchObject({ pageOverflow: 0, unreachable: [], overlaps: [] });
    await shot(page, info, `chat-fit-${width}`);
  }
  await page.getByRole('button', { name: 'Back to conversations' }).click();
  await expect(page.getByTestId('chat-conversation').first()).toBeVisible();
  await openProject(page, projectId);
  expect(errors).toEqual([]);
  await benContext.close();
});
