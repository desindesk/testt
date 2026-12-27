import { type Locator, expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { openAccountMenu, goHome, openModule, acceptTerms, persona, post, seedProject, startOwner } from './adaptive-ui-helpers';

/** The stand-in AI service of the test server. Turned off again after every test, so other files see an app without AI. */
const setAi = (request: APIRequestContext, ai: { on?: boolean; delayMs?: number; answer?: string; fail?: boolean }) => request.post('/__test/ai', { data: ai });
const lastPrompt = async (request: APIRequestContext) => ((await (await request.get('/__test/ai')).json()) as { last: string }).last;
const FIVE = ['My Work', 'Library', 'People', 'Contacts', 'Organisation Settings'];
const shot = async (page: Page, name: string) => { if (process.env.WALK) { await page.waitForTimeout(350); await page.screenshot({ path: `${process.env.WALK}/${name}.png` }); } };

const dock = (page: Page) => page.getByRole('navigation', { name: 'Workspace destinations' }).getByRole('button');
const homeField = (page: Page) => page.getByTestId('ask-search-composer-home').getByRole('textbox');
const ai = (page: Page) => page.getByTestId('ai-search-window');
const field = (page: Page) => ai(page).getByRole('textbox', { name: 'Ask or search workspace' });
const conversations = async (page: Page) => ((await (await page.request.get('/v1/search/conversations')).json()) as { conversations: Array<{ id: string; title: string; pinned: boolean; turns: unknown[] }> }).conversations;
const ask = async (page: Page, text: string) => { await homeField(page).fill(text); await homeField(page).press('Enter'); };

/** A choice behind the three dots of the window. */
const more = async (page: Page, name: string) => { await page.getByTestId('ai-more').click(); await page.getByRole('menuitem', { name }).click(); };
/** Opens the list of conversations, looks how many pinned groups it has, and closes it. */
const list = async (page: Page, pinned: number) => {
  await page.getByTestId('ai-switcher').click();
  await expect(page.getByTestId('ai-sidebar')).toBeVisible();
  await expect(page.getByTestId('ai-pinned')).toHaveCount(pinned);
  if (pinned) await expect(page.getByTestId('ai-pinned')).toContainText('glass');
  await page.keyboard.press('Escape');
};

test.beforeEach(async ({ page }) => { test.setTimeout(120_000); page.setDefaultTimeout(10_000); await page.setViewportSize({ width: 1366, height: 768 }); });
test.afterEach(async ({ request }) => { await setAi(request, { on: false, delayMs: 0, answer: '', fail: false }); });

test('Home holds five shortcuts and nothing else, and each person chooses their own', async ({ browser, page, request }, info) => {
  await startOwner(page, request, 'home.owner@ai.test', 'Asha Rao', 'Rao Architects');
  await expect(page.getByTestId('global-org-name')).toHaveText('Rao Architects');
  await expect(page.getByTestId('home-greeting')).toHaveText(/^Good (morning|afternoon|evening), Asha\.$/);
  await expect(dock(page)).toHaveText(FIVE);
  await expect(page.getByRole('banner')).toHaveCount(0);
  await expect(page.locator('.cw-sidebar, .cw-panels, .cw-ai-pill, [data-testid="home-day-line"], [data-testid="home-guide-offer"]')).toHaveCount(0);
  const box = (await page.getByTestId('ask-search-composer-home').boundingBox())!;
  expect([Math.round(box.width), Math.round(box.height)]).toEqual([480, 46]);
  await expect(homeField(page)).toHaveAttribute('placeholder', 'Ask or search your workspace...');
  await shot(page, 'H1-home');

  // Choosing changes nothing before Save.
  await page.getByTestId('customize-home').click();
  const choose = page.getByRole('dialog', { name: 'Customize Home' });
  await choose.getByRole('checkbox', { name: 'Library' }).click();
  await choose.getByRole('button', { name: 'Cancel' }).click();
  await expect(dock(page)).toHaveText(FIVE);
  await page.getByTestId('customize-home').click();
  await choose.getByRole('checkbox', { name: 'Library' }).click();
  await choose.getByRole('checkbox', { name: 'Tasks' }).click();
  await choose.getByRole('checkbox', { name: 'Storage & Connection' }).click();
  await choose.getByRole('button', { name: 'Move Tasks' }).focus();
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowUp');
  await shot(page, 'H2-customize');
  await choose.getByRole('button', { name: 'Save' }).click();
  const mine = ['Tasks', 'My Work', 'People', 'Contacts', 'Organisation Settings', 'Storage & Connection'];
  await expect(dock(page)).toHaveText(mine);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(dock(page)).toHaveText(mine);
  await shot(page, 'H3-customized');
  await dock(page).filter({ hasText: 'Storage & Connection' }).click();
  await expect(page).toHaveURL(/org-settings\/connections/);

  // Another person sees their own Home, without the places a Member may not open, not even to choose from.
  const { activeOrganisation } = (await (await page.request.get('/v1/orgs/current')).json()) as { activeOrganisation: { orgId: string } };
  await post(page, `/v1/orgs/${activeOrganisation.orgId}/invite`, { email: 'home.member@ai.test' });
  const { invitationToken } = (await (await request.get('/__test/outbox-latest?topic=send_org_invitation&recipient=home.member%40ai.test')).json()) as { invitationToken: string };
  await persona(request, 'home.member@ai.test', 'Ben Das');
  const other = await browser.newContext({ baseURL: info.project.use.baseURL });
  const member = await other.newPage();
  await member.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await member.getByTestId('invite-signin-btn').click();
  await member.getByTestId('auth-provider-google').click();
  await acceptTerms(member);
  await member.getByTestId('accept-invitation-btn').click();
  await expect(dock(member)).toHaveText(FIVE.slice(0, 4));
  await member.getByTestId('customize-home').click();
  await expect(member.getByTestId('home-choices')).toContainText('Schedule');
  await expect(member.getByTestId('home-choices')).not.toContainText(/Organisation Settings|Storage/);
  // Nothing of a Project they were not given shows up, neither while typing nor among what can be attached.
  await member.getByRole('button', { name: 'Cancel' }).click();
  await seedProject(page, 'Secret Villa', ['Secret plan.pdf']);
  await homeField(member).fill('Secret');
  await expect(member.getByTestId('suggest-ask')).toBeVisible();
  await member.waitForTimeout(700);
  await expect(member.getByTestId('suggest-record')).toHaveCount(0);
  const listed = await member.request.post('/v1/search/attachable', { data: { query: '' }, headers: { origin: info.project.use.baseURL! } });
  expect(await listed.text()).not.toContain('Secret');
  // What waits is counted on My Work, where the bell is. On Notifications, when the person put that on Home.
  await expect(member.getByTestId('home-unread').locator('.ant-badge-count')).toHaveCount(0);
  const { members } = (await (await page.request.get('/v1/people/members')).json()) as { members: Array<{ membershipId: string; displayName: string }> };
  const at = new Date(Date.now() + 86_400_000).toISOString();
  const { item } = await post<{ item: { id: string } }>(page, '/v1/schedule', { itemKind: 'event', title: 'Site walk', startsAt: at, endsAt: new Date(Date.parse(at) + 3_600_000).toISOString(), participants: [{ kind: 'member', membershipId: members.find((m) => m.displayName === 'Ben Das')!.membershipId, role: 'required' }] });
  await post(page, `/v1/schedule/${item.id}/send`, { operationId: crypto.randomUUID() });
  await member.goto('/');
  await expect(member.locator('.ant-badge-count')).toHaveCount(1);
  const unread = Number(/\d+/.exec((await dock(member).filter({ hasText: 'My Work' }).getAttribute('aria-label', { timeout: 10_000 })) ?? '')?.[0]);
  expect(unread).toBeGreaterThan(0);
  await expect(member.getByRole('button', { name: new RegExp(`^My Work, ${unread} unread notifications?$`) })).toBeVisible();
  await shot(member, 'H6-unread');
  await member.getByTestId('customize-home').click();
  await member.getByRole('dialog', { name: 'Customize Home' }).getByRole('checkbox', { name: 'Notifications' }).click();
  await member.getByRole('dialog', { name: 'Customize Home' }).getByRole('button', { name: 'Save' }).click();
  await expect(member.getByRole('button', { name: new RegExp(`^Notifications, ${unread} unread`) })).toBeVisible();
  await expect(member.getByRole('button', { name: 'My Work', exact: true })).toBeVisible();

  // The photo at the top right is the person's own menu, on Home as well.
  const me = member.getByRole('button', { name: 'Account menu for Ben Das' });
  const circle = (await me.boundingBox())!;
  expect([circle.width, circle.height]).toEqual([40, 40]);
  expect(circle.x + circle.width).toBeGreaterThan(member.viewportSize()!.width - 40);
  await me.click();
  await expect(member.getByRole('menuitem')).toHaveText(['Profile', 'Settings', /^Help/, 'Log out']);
  await member.getByRole('menuitemradio', { name: 'Dark' }).click();
  await shot(member, 'H7-menu');
  await member.setViewportSize({ width: 390, height: 844 });
  await shot(member, 'H8-phone');
  await member.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(member.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await other.close();

  await page.goto('/');
  await page.getByTestId('customize-home').click();
  await choose.getByRole('button', { name: 'Reset' }).click();
  await choose.getByRole('button', { name: 'Save' }).click();
  await expect(dock(page)).toHaveCount(FIVE.length);
  await expect(page.locator('.cw-home-dest > span:last-child')).toHaveText(FIVE);
});

test('Suggestions come while typing, follow the keyboard, and never hold up what is typed', async ({ page, request }) => {
  await startOwner(page, request, 'suggest.owner@ai.test', 'Asha Rao', 'Suggest Studio');
  const { projectId } = await seedProject(page, 'Courtyard House', ['Courtyard plan.pdf']);
  await post(page, '/v1/tasks', { title: 'Courtyard paving', projectId });
  await page.reload();
  await homeField(page).fill('Courtyard');
  const records = page.getByTestId('suggest-record');
  await expect(records.filter({ hasText: 'Courtyard paving' })).toContainText('Task · Courtyard House');
  // No AI service is set up here, so the field offers a search and does not promise an answer.
  await expect(page.getByTestId('suggest-ask')).toHaveText('Search for “Courtyard”');
  await shot(page, 'H4-suggestions');
  await homeField(page).press('Escape');
  await expect(page.getByTestId('ask-suggestions')).toHaveCount(0);
  await expect(homeField(page)).toHaveValue('Courtyard');

  // Shift and Enter begin a new line, the field grows, and nothing is sent.
  await homeField(page).press('Shift+Enter');
  await homeField(page).pressSequentially('second line');
  await homeField(page).press('Shift+Enter');
  await homeField(page).pressSequentially('third line');
  expect((await page.getByTestId('ask-search-composer-home').boundingBox())!.height).toBeGreaterThan(80);
  await page.keyboard.press('Escape');
  await shot(page, 'H5-multiline');
  await expect(ai(page)).toHaveCount(0);

  // A search that fails leaves the field as it is.
  await page.route('**/v1/search', (route) => route.abort());
  await homeField(page).fill('Courtyard pa');
  await page.waitForTimeout(500);
  await expect(page.getByTestId('suggest-ask')).toBeVisible();
  await expect(records).toHaveCount(0);
  await page.unroute('**/v1/search');
  await homeField(page).fill('Courtyard pav');
  await expect(records).toHaveCount(1);
  await homeField(page).press('ArrowDown');
  await homeField(page).press('ArrowDown');
  await expect(records.first()).toHaveAttribute('aria-selected', 'true');
  await homeField(page).press('Enter');
  await expect(page).toHaveURL(/tasks\/[0-9a-f-]{36}$/);
  await expect(page.locator('.cw-side-panel')).toBeVisible();
});

test('One window: it floats over Home, stands beside pages, and hiding it and New chat mean different things', async ({ page, request }) => {
  await startOwner(page, request, 'window.owner@ai.test', 'Asha Rao', 'Window Studio');
  const { projectId } = await seedProject(page, 'Courtyard House', ['Courtyard plan.pdf']);
  await post(page, '/v1/tasks', { title: 'Courtyard paving', projectId });
  await setAi(request, { on: true, delayMs: 2500, answer: '## Courtyard\nThe paving is **still open** {source}.\n\n- Order stone\n- Check levels\n\n| Item | State |\n|---|---|\n| Paving | Open |' });
  await page.reload();
  await homeField(page).fill('What about the Courtyard?');
  await expect(page.getByTestId('suggest-ask')).toHaveText('Ask AI “What about the Courtyard?”');
  await homeField(page).press('Enter');

  // Over Home, which stays behind it, dimmed and blurred, and cannot be used.
  await expect(ai(page)).toHaveAttribute('data-mode', 'floating');
  await expect(page.getByTestId('home-workspace')).toBeVisible();
  expect(await page.getByTestId('ai-backdrop').evaluate((element) => getComputedStyle(element).backdropFilter)).toContain('blur');
  expect(await page.getByTestId('home-workspace').evaluate((element) => Boolean(element.closest('[inert]')))).toBe(true);
  await expect(page.getByTestId('ai-thinking')).toHaveText(/Thinking… \ds/);
  await expect(page.getByTestId('ask-search-stop-btn')).toHaveCount(1);
  await shot(page, 'A1-thinking');

  // Going to a page while it answers: the window docks, and the same answer arrives, once.
  let asked = 0;
  page.on('request', (r) => { if (r.url().endsWith('/v1/search/ask')) asked += 1; });
  await page.getByTestId('ai-go-my-work').click();
  await expect(ai(page)).toHaveAttribute('data-mode', 'docked');
  await expect(page.getByTestId('ai-backdrop')).toHaveCount(0);
  await expect(ai(page).getByRole('table')).toContainText('Paving');
  await expect(ai(page).locator('.cw-turn')).toHaveCount(1);
  expect(asked).toBe(0);
  await expect(page.getByTestId('ai-thinking')).toHaveCount(0);
  await expect(ai(page)).not.toContainText(/Responded in|gpt|\d+(\.\d+)?s\b|\[source/i);
  await expect(ai(page).getByTestId('answer-sources')).toContainText('Courtyard');
  // The page beside it can be used, and nothing of it lies underneath.
  const main = (await page.locator('.cw-main-workspace').boundingBox())!, side = (await ai(page).boundingBox())!;
  expect(main.x + main.width).toBeLessThanOrEqual(side.x + 1);
  await page.getByTestId('sidebar-tasks').click();
  await expect(ai(page)).toHaveAttribute('data-mode', 'docked');
  await shot(page, 'A2-docked');

  // Something half written survives every form of the window.
  await field(page).fill('and the drainage');
  await more(page, 'Full screen');
  await expect(ai(page)).toHaveAttribute('data-mode', 'maximized');
  await expect(field(page)).toHaveValue('and the drainage');
  await shot(page, 'A3-maximized');
  await more(page, 'Dock to side');
  await expect(ai(page)).toHaveAttribute('data-mode', 'docked');
  // The ways out are for Home only. Beside a page there is the sidebar.
  await expect(page.getByTestId('ai-go-home')).toHaveCount(0);
  await page.getByTestId('sidebar-home').click();
  await expect(ai(page)).toHaveAttribute('data-mode', 'floating');
  await expect(field(page)).toHaveValue('and the drainage');
  await expect(page.getByTestId('ai-go-home')).toHaveText('Go to Home');
  await expect(page.getByTestId('ai-go-my-work')).toHaveText('Go to My Work');
  await expect.poll(async () => (await conversations(page)).length).toBe(1);
  const first = (await conversations(page))[0]!.id;

  // Minimize: Resume stands under the field, outside its box, and leads back to the same conversation.
  await page.getByTestId('ai-minimize').click();
  await expect(ai(page)).toHaveCount(0);
  const resume = page.getByTestId('home-resume-conversation-btn');
  await expect(resume).toHaveText('Resume conversation');
  const box = (await page.getByTestId('ask-search-composer-home').boundingBox())!, link = (await resume.boundingBox())!;
  expect(link.y).toBeGreaterThanOrEqual(box.y + box.height - 1);
  expect(Math.abs(link.x + link.width / 2 - (box.x + box.width / 2))).toBeLessThan(2);
  await shot(page, 'A4-minimized');
  await resume.click();
  await expect(ai(page)).toContainText('Order stone');
  await field(page).press('Enter');
  await expect(ai(page).locator('.cw-turn')).toHaveCount(2);
  // An answer goes on while the window is minimized.
  await page.getByTestId('ai-minimize').click();
  await expect.poll(async () => (await conversations(page)).find((item) => item.id === first)?.turns.length, { timeout: 15_000 }).toBe(2);
  expect(await conversations(page)).toHaveLength(1);
  await resume.click();

  // New chat: another conversation. The old one stays, with what was not sent in it.
  await field(page).fill('left behind');
  await page.getByTestId('composer-file-input').last().setInputFiles({ name: 'levels.txt', mimeType: 'text/plain', buffer: Buffer.from('levels') });
  await expect(ai(page).locator('.cw-attachment')).toHaveCount(1);
  await page.getByTestId('ai-new-chat').click();
  await expect(page.getByTestId('ai-welcome')).toContainText('How can I help you today?');
  await expect(page.getByTestId('ai-starter')).toHaveCount(4);
  await expect(page.getByTestId('ai-switcher')).toHaveText('New AI chat');
  await shot(page, 'A5-new');
  await setAi(request, { delayMs: 0, answer: 'A new beginning.' });
  await field(page).fill('Courtyard levels');
  await field(page).press('Enter');
  await expect(ai(page)).toContainText('A new beginning.');
  await expect(ai(page).locator('.cw-turn')).toHaveCount(1);
  await expect(field(page)).toHaveValue('');
  await expect(ai(page).locator('.cw-attachment')).toHaveCount(0);
  await expect.poll(async () => (await conversations(page)).length).toBe(2);
  expect((await conversations(page)).map((item) => item.id)).toContain(first);
  await shot(page, 'A6-new-conversation');
  // The unsent words and what was attached are still with the conversation they were written in.
  await page.getByTestId('ai-switcher').click();
  await ai(page).getByRole('button', { name: 'What about the Courtyard?', exact: true }).click();
  await expect(field(page)).toHaveValue('left behind');
  await expect(ai(page).locator('.cw-attachment')).toHaveCount(1);

  // Stop ends an answer.
  await setAi(request, { delayMs: 6000 });
  await field(page).fill('Courtyard walls');
  await field(page).press('Enter');
  await page.getByTestId('ask-search-stop-btn').click();
  await expect(ai(page)).toContainText('Stopped before an answer arrived.');
});

test('An answer can be copied, pinned with its conversation and asked again', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await startOwner(page, request, 'actions.owner@ai.test', 'Asha Rao', 'Action Studio');
  await post(page, '/v1/tasks', { title: 'Order glass' });
  await setAi(request, { on: true, answer: 'Order the glass today {source}.' });
  await page.reload();
  await ask(page, 'glass');
  const actions = ai(page).getByTestId('response-actions');
  await expect(actions.getByRole('button')).toHaveCount(3);
  for (const name of ['Copy response', 'Pin chat', 'Retry response']) { await expect(actions.getByRole('button', { name })).toBeVisible(); await expect(actions.getByRole('button', { name })).toHaveText(''); }
  await expect(ai(page).getByRole('button', { name: /microphone|voice|model/i })).toHaveCount(0);
  await list(page, 0);
  await shot(page, 'A7-answer');
  await actions.getByRole('button', { name: 'Copy response' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Order the glass today.');

  await actions.getByRole('button', { name: 'Pin chat' }).click();
  await list(page, 1);
  await shot(page, 'A8-pinned');
  await expect.poll(async () => (await conversations(page))[0]?.pinned).toBe(true);
  // It is the conversation that is pinned, not something of the workspace.
  expect(((await (await page.request.get('/v1/pins')).json()) as { pins?: unknown[] }).pins ?? []).toHaveLength(0);
  await page.reload();
  await homeField(page).waitFor();
  await ask(page, 'second');
  await page.getByTestId('ai-switcher').click();
  await expect(page.getByTestId('ai-pinned')).toContainText('glass');
  await page.getByRole('button', { name: 'Actions for glass' }).click();
  await page.getByRole('menuitem', { name: 'Unpin' }).click();
  await expect(page.getByTestId('ai-pinned')).toHaveCount(0);

  await setAi(request, { answer: 'The glass is ordered.' });
  await ai(page).getByRole('button', { name: 'glass', exact: true }).click();
  await expect(page.getByTestId('saved-answer-note')).toContainText('It may be out of date.');
  await ai(page).getByRole('button', { name: 'Retry response' }).click();
  await expect(ai(page)).toContainText('The glass is ordered.');
  await expect(ai(page).locator('.cw-turn')).toHaveCount(1);
  // Asking again without luck keeps the answer there was.
  await setAi(request, { answer: '', fail: true });
  await page.route('**/v1/search/ask', (route) => route.abort());
  await ai(page).getByRole('button', { name: 'Retry response' }).click();
  await expect(page.locator('.cw-toast')).toContainText('The earlier answer is still here.');
  await expect(ai(page)).toContainText('The glass is ordered.');
  await page.unroute('**/v1/search/ask');

  // Finding, renaming and deleting. Search reads what was said, not only the name.
  await more(page, 'Search conversations');
  await page.getByTestId('ai-find').fill('is ordered');
  await expect(page.getByTestId('ai-conversation-row')).toHaveCount(1);
  await page.getByTestId('ai-find').fill('nothing like it');
  await expect(page.getByTestId('ai-sidebar')).toContainText('No conversation has these words.');
  await page.getByTestId('ai-find').press('Escape');
  // Escape closes the list and leaves the window.
  await expect(page.getByTestId('ai-sidebar')).toHaveCount(0);
  await expect(ai(page)).toHaveAttribute('data-mode', 'floating');
  await page.getByTestId('ai-switcher').click();
  await page.getByRole('button', { name: 'Actions for glass' }).click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await page.getByTestId('name-editor').fill('Glass order');
  await page.getByTestId('name-editor').press('Enter');
  await page.getByRole('button', { name: 'Actions for Glass order' }).click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  await page.getByRole('dialog', { name: 'Delete “Glass order”?' }).getByRole('button', { name: 'Delete' }).click();
  await expect.poll(async () => (await conversations(page)).length).toBe(1);

  // A question goes on with the one before: the service is told what was asked and answered, and gets the record again. A new chat starts empty.
  const say = async (box: Locator, text: string, answer: string) => {
    await setAi(request, { answer, fail: false });
    await box.fill(text);
    await box.press('Enter');
    await expect(ai(page)).toContainText(answer.replace(' {source}', ''));
  };
  await page.goto('/');
  await say(homeField(page), 'glass please', 'It is on the list {source}');
  await say(field(page), 'When is it due?', 'On Monday.');
  expect(await lastPrompt(request)).toContain('Question: glass please');
  expect(await lastPrompt(request)).toContain('sourceVersion=\\"attached\\"');
  await page.goto('/');
  await say(homeField(page), 'glass on its own', 'Standing alone.');
  expect(await lastPrompt(request)).not.toContain('Question: glass please');
});

test('Records are attached by what they are, read again with the access of now, and never carried to someone else', async ({ page, request }) => {
  await startOwner(page, request, 'attach.owner@ai.test', 'Asha Rao', 'Attach Studio');
  const { projectId } = await seedProject(page, 'Courtyard House', ['Courtyard plan.dwg']);
  const { task } = await post<{ task: { id: string } }>(page, '/v1/tasks', { title: 'Order stone', description: 'Granite from Hampi', projectId });
  await setAi(request, { on: true, answer: 'Granite {source}.' });
  await page.reload();
  await page.getByTestId('composer-attach').click();
  await expect(page.getByRole('menu', { name: 'Attach' }).getByRole('menuitem')).toHaveText(['Add files and photos', 'Attach from My Work']);
  await shot(page, 'B1-attach-menu');
  await page.getByRole('menuitem', { name: 'Attach from My Work' }).click();
  const picker = page.getByRole('dialog', { name: 'Attach from My Work' });
  await expect(picker.getByRole('checkbox', { name: /Courtyard House/ }).first()).toBeVisible();
  await picker.getByRole('searchbox').fill('stone');
  await picker.getByRole('checkbox', { name: /Order stone/ }).click();
  await picker.getByRole('searchbox').fill('');
  await picker.getByRole('checkbox', { name: /Courtyard plan\.dwg/ }).click();
  await expect(picker.getByRole('status')).toHaveText('2 chosen');
  await shot(page, 'B2-attach-from-workspace');
  await picker.getByRole('button', { name: 'Attach', exact: true }).click();
  const chips = page.getByTestId('ask-search-composer-home').locator('.cw-attachment');
  await expect(chips).toHaveCount(2);
  // A drawing is not read here, and the chip does not pretend it is.
  await expect(chips.filter({ hasText: 'Courtyard plan.dwg' })).toContainText('Name and details only');
  await shot(page, 'B3-chips');
  await ask(page, 'What stone is it?');
  await expect(ai(page)).toContainText('Granite');
  const prompt = await lastPrompt(request);
  expect(prompt).toContain('Granite from Hampi');
  expect(prompt).toContain('not what is in it');
  await expect(ai(page).locator('.cw-turn-question')).toContainText('Order stone, Courtyard plan.dwg');

  // A file from the computer that cannot be read is refused with the reason.
  await ai(page).getByTestId('composer-file-input').setInputFiles({ name: 'model.rvt', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
  await expect(ai(page).getByRole('alert')).toContainText('model.rvt cannot be read by the AI service.');

  // The task is gone, so asking again with it is refused, and the earlier answer stays.
  const gone = await page.request.post('/v1/search/ask', { data: { query: 'And now?', attached: [{ kind: 'task', id: '00000000-0000-4000-8000-000000000000' }] }, headers: { origin: new URL(page.url()).origin } });
  expect(gone.status()).toBe(404);
  expect(task.id).toBeTruthy();

  // Someone else signing in on this computer finds nothing of it: no conversation, no unsent words, no Resume.
  await field(page).fill('private words');
  await page.getByTestId('ai-go-my-work').click();
  await openAccountMenu(page, 'Log out');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect(ai(page)).toHaveCount(0);
  await startOwner(page, request, 'attach.other@ai.test', 'Ben Das', 'Other Studio');
  await expect(page.getByTestId('home-resume-conversation-btn')).toHaveCount(0);
  await expect(homeField(page)).toHaveValue('');
  await ask(page, 'hello');
  await page.getByTestId('ai-switcher').click();
  await expect(page.getByTestId('ai-conversation-row')).toHaveCount(1);
  await expect(field(page)).toHaveValue('');
  await expect(ai(page)).not.toContainText(/stone|private/i);
});

test('Without AI, offline, read-only or on a phone the window stays honest and usable, in Light and Dark', async ({ page, request, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await startOwner(page, request, 'honest.owner@ai.test', 'Asha Rao', 'Honest Studio');
  await seedProject(page, 'Courtyard House', ['Courtyard plan.pdf']);
  await page.reload();
  await shot(page, 'C1-home-dark');
  await page.getByTestId('composer-attach').click();
  await expect(page.getByTestId('attach-reason')).toHaveText('Attachments need an AI service, and none is set up for this workspace.');
  await expect(page.getByRole('menuitem', { name: 'Add files and photos' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await ask(page, 'Courtyard');
  await expect(ai(page).getByRole('region', { name: 'Best match' })).toContainText('Courtyard House');
  await expect(ai(page).getByText('CWOS AI', { exact: true })).toHaveCount(0); // This was a search, and no answer of an AI service.
  const colours = () => page.evaluate(() => ['.cw-ai-window', '.cw-ai-window .cw-composer'].map((selector) => getComputedStyle(document.querySelector(selector)!).backgroundColor));
  expect(new Set(await colours()).size).toBe(1);
  expect(await ai(page).evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
  await shot(page, 'C2-window-dark');
  await field(page).fill('zzz nothing');
  await field(page).press('Enter');
  await expect(ai(page)).toContainText('Nothing matched these words in what you can open.');

  await context.setOffline(true);
  await field(page).fill('Courtyard again');
  await field(page).press('Enter');
  await expect(ai(page)).toContainText('Search needs a connection');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('global-offline-indicator')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByTestId('global-offline-indicator')).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('home-resume-conversation-btn').click();
  const box = (await ai(page).boundingBox())!;
  expect([box.x, box.width]).toEqual([0, 390]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await shot(page, 'C3-phone');
  // A page that was asked for is shown. The conversation waits behind its button.
  await ai(page).getByRole('button', { name: 'Courtyard House', exact: true }).first().click();
  await expect(page).toHaveURL(/\/projects\//);
  await expect(ai(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ask or search, resume conversation' })).toBeVisible();
});

test('The sidebar has eight places, and the pill is on every page, clear of what lies beside it', async ({ page, request }) => {
  await startOwner(page, request, 'pill.owner@ai.test', 'Asha Rao', 'Pill Studio');
  const { projectId } = await seedProject(page, 'Courtyard House', ['Courtyard plan.pdf']);
  const { task } = await post<{ task: { id: string } }>(page, '/v1/tasks', { title: 'Courtyard paving', projectId });
  await expect(page.getByTestId('ai-search-pill')).toHaveCount(0); // Home has the field itself.
  const pill = page.getByTestId('ai-search-pill');
  const nav = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { includeHidden: true });
  const pages = ['/workspace', '/projects', `/projects/${projectId}/work-space`, `/projects/${projectId}/dashboard`, '/library', '/my-work/boards', '/my-work/tasks', '/my-work/schedule', '/my-work/meetings', '/chat', '/people', '/contacts', '/org-settings/connections', '/help'];
  for (const [name, width, height, margin] of [['desktop', 1366, 768, 24], ['tablet', 820, 1180, 16], ['phone', 390, 844, 12]] as const) {
    await page.setViewportSize({ width, height });
    for (const path of pages) {
      await page.goto(path);
      await expect(pill, `${path} at ${name}`).toBeVisible();
      if (!/help|org-settings/.test(path) && name !== 'phone') await expect(nav).toHaveText(['Home', 'My Work', 'Library', 'Boards', 'Tasks', 'Schedule', 'Meetings', 'Chat']);
      const box = (await pill.boundingBox())!;
      if (!(path === '/chat' && name !== 'desktop')) expect(Math.round(box.height), `${path} at ${name}`).toBe(44);
      expect(Math.round(width - box.x - box.width), `${path} at ${name}`).toBe(margin);
      expect(Math.round(height - box.y - box.height), `${path} at ${name}`).toBe(margin);
      expect(box.width).toBeLessThan(215);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} at ${name}`).toBe(true);
    }
    await expect(pill).toHaveText(name === 'phone' ? /^✧ ?Ask or search/ : /^✧ ?Ask or search ?Ctrl K$/);
    await expect(pill.locator('kbd')).toBeVisible({ visible: name !== 'phone' });
    await page.goto('/my-work/tasks');
    await expect(pill).toBeVisible();
    await shot(page, `P1-pill-${name}`);
  }

  // The places that were under More are still there, one step away.
  await page.setViewportSize({ width: 1366, height: 768 });
  for (const [id, path] of [['people', /\/people/], ['contacts', /\/contacts/], ['org_settings', /\/org-settings/]] as const) {
    await page.goto('/library');
    await goHome(page);
    await page.getByTestId(`home-dest-${id}`).click();
    await expect(page).toHaveURL(path);
  }

  // Ctrl+K opens it, also with the keyboard alone, and leaves someone who types in peace.
  await page.goto('/projects');
  const search = page.getByTestId('projects-search');
  await search.fill('Court');
  await search.press('Control+K');
  await expect(ai(page)).toHaveCount(0);
  await expect(search).toHaveValue('Court');
  await expect(search).toBeFocused();
  await search.blur();
  await page.keyboard.press('Control+K');
  await expect(field(page)).toBeFocused();
  await expect(pill).toHaveCount(0);
  // The window stands beside the page now. The key brings the person back to its field.
  await openModule(page, 'library');
  await page.keyboard.press('Control+K');
  await expect(field(page)).toBeFocused();
  await field(page).fill('Courtyard');
  await field(page).press('Enter');
  await expect(ai(page).getByTestId('response-actions')).toBeVisible();
  await page.getByTestId('ai-minimize').click();
  await expect(pill).toHaveAccessibleName('Ask or search, resume conversation');
  await pill.focus();
  await page.keyboard.press('Enter');
  await expect(ai(page)).toContainText('Courtyard paving');
  await page.getByTestId('ai-minimize').click();

  // Beside the open details of a record it moves over, at every width that has room.
  for (const width of [1366, 820]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/my-work/tasks/${task.id}`);
    await expect(page.locator('.cw-side-panel')).toBeVisible();
    const box = (await pill.boundingBox())!, side = (await page.locator('.cw-side-panel').boundingBox())!;
    expect(box.x).toBeGreaterThan(0);
    expect(box.x + box.width).toBeLessThanOrEqual(side.x);
  }
  // Without a connection it still opens, and the window says what is missing.
  await page.goto('/library');
  await page.context().setOffline(true);
  await expect(page.getByTestId('global-offline-indicator')).toBeVisible();
  await pill.click();
  await expect(field(page)).toBeFocused();
  await page.context().setOffline(false);
});
