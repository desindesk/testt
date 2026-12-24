import { expect, test } from '@playwright/test';
import { CLEAR, DARK_TEXT, PRIMARY, PRIMARY_TEXT, SELECTED_BG, TEXT, LONG_NAME, LONG_STAGE, insideViewport, look, openModule, openProject, openSidebar, persona, post, seedProject, shot, startOwner, acceptTerms } from './adaptive-ui-helpers';

test.use({ video: process.env.CWOS_E2E_VIDEO === '1' ? 'on' : 'off', viewport: { width: 1280, height: 800 } });

test('Profile trigger, dropdown and inline Theme', async ({ page, request }, info) => {
  test.setTimeout(90_000);
  await startOwner(page, request, 'profile.owner@adaptive.test', LONG_NAME, 'Adaptive Profile');
  const trigger = page.getByRole('button', { name: /Account menu/ });
  const menu = page.getByRole('menu', { name: /Account menu/ });
  const bell = page.getByTestId('global-notifications-button');
  const away = () => page.mouse.move(400, 500);

  await away();
  const rest = await look(trigger);
  const bellAt = await bell.boundingBox();
  expect(rest).toMatchObject({ border: CLEAR, borderWidth: '1px', background: CLEAR, nameColour: TEXT });
  await shot(page, info, 'profile-1-rest');

  // Hover anywhere: avatar, name and arrow are one control.
  for (const part of [0.06, 0.5, 0.95]) {
    await away();
    await page.mouse.move(rest.box[0]! + rest.box[2]! * part, rest.box[1]! + rest.box[3]! / 2);
    await expect(trigger).toHaveCSS('border-top-color', TEXT);
    await expect(trigger).toHaveCSS('background-color', SELECTED_BG);
  }
  const hover = await look(trigger);
  expect(hover.nameColour).toBe(TEXT);
  expect(hover.box).toEqual(rest.box);
  expect(hover.radius).toBeGreaterThanOrEqual(hover.box[3]! / 2);
  await expect(trigger).toHaveCSS('cursor', 'pointer');
  await page.waitForTimeout(600);
  await expect(menu).toHaveCount(0);
  await shot(page, info, 'profile-2-hover');

  await trigger.click();
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Help & Guides' }).hover();
  await expect(trigger).toHaveCSS('border-top-color', TEXT);
  await expect(trigger).toHaveCSS('background-color', SELECTED_BG);
  expect((await look(trigger)).box).toEqual(rest.box);
  expect(await bell.boundingBox()).toEqual(bellAt);
  await expect(page.getByTestId('account-menu-identity')).toContainText(LONG_NAME);
  await expect(page.getByTestId('account-menu-identity')).toContainText('profile.owner@adaptive.test');
  await expect(trigger).toHaveAttribute('title', LONG_NAME);
  expect(await menu.getByRole('menuitem').allInnerTexts()).toEqual(['My Profile', 'Settings', 'Help & Guides', 'Sign Out']);
  await expect(menu.locator('.anticon')).toHaveCount(7);
  const width = (await page.getByTestId('account-menu-identity').locator('xpath=../..').boundingBox())!.width;
  expect(width).toBeGreaterThanOrEqual(260);
  expect(width).toBeLessThanOrEqual(280);
  await shot(page, info, 'profile-3-open');

  // Theme applies at once, keeps the menu open and restores after a reload.
  const theme = (name: string) => menu.getByRole('menuitemradio', { name, exact: true });
  await theme('Light').click();
  await away();
  await expect(theme('Light')).toHaveCSS('background-color', SELECTED_BG);
  await expect(theme('Light')).toHaveCSS('color', PRIMARY);
  await theme('Dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(menu).toBeVisible();
  await away();
  await expect(theme('Dark')).toHaveAttribute('aria-checked', 'true');
  await expect(trigger).toHaveCSS('border-top-color', DARK_TEXT);
  await shot(page, info, 'profile-4-dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByTestId('home-workspace')).toBeVisible();
  await trigger.click();
  await theme('System').click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-cwos-mode', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-cwos-mode', 'light');

  await page.mouse.click(400, 600);
  await expect(menu).toHaveCount(0);
  await expect(trigger).toHaveCSS('border-top-color', CLEAR);
  await expect(trigger).toHaveCSS('background-color', CLEAR);
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(menu.getByRole('menuitem', { name: 'My Profile' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(theme('Light')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await trigger.evaluate((n) => getComputedStyle(n).outlineStyle)).toBe('solid');
  await shot(page, info, 'profile-5-keyboard-focus');
});

test('A saved Dark theme is applied before the app bundle runs', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('cwos-appearance-preference', 'dark'));
  await page.route('**/src/main.tsx*', async (route) => { await new Promise((r) => setTimeout(r, 2500)); await route.continue(); });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark', { timeout: 1000 });
});

test('Stages: inline add, validate, rename, reorder, deactivate, sync and permissions', async ({ page, request, browser }, info) => {
  test.setTimeout(150_000);
  await startOwner(page, request, 'stage.owner@adaptive.test', 'Stage Owner', 'Adaptive Stages');
  const files = Array.from({ length: 14 }, (_, i) => `Plan-A${String(i + 1).padStart(2, '0')}.dwg`);
  const { projectId, inclusions } = await seedProject(page, 'Stage Project', files);
  await post(page, '/v1/sources/orgs/stages', { stages: [{ label: 'Concept Design', sortOrder: 0, isActive: true }] });
  await page.reload();
  await openProject(page, projectId);
  const pill = (i: number) => page.getByTestId(`ws-stage-pill-${inclusions[i]}`);
  const stages = async () => ((await (await page.request.get('/v1/sources/orgs/stages?includeInactive=true')).json()) as {
    stages: Array<{ id: string; label: string; isActive: boolean }>;
  }).stages;

  await pill(0).click();
  const picker = page.locator('.cw-stage-picker');
  await page.getByRole('option', { name: 'Concept Design' }).click();
  await expect(pill(0)).toHaveText('Concept Design');
  await pill(0).click();
  await expect(page.getByRole('option', { name: 'Concept Design' })).toHaveCSS('background-color', SELECTED_BG);
  await expect(page.getByRole('option', { name: 'Concept Design' })).toHaveCSS('color', PRIMARY_TEXT);
  await shot(page, info, 'stage-1-picker');

  // Empty, duplicate, outside click with a draft, Escape, then one request for a double submit.
  await page.getByRole('button', { name: 'Add Stage', exact: true }).click();
  const name = page.getByRole('textbox', { name: 'Stage name', exact: true });
  await expect(name).toBeFocused();
  await name.press('Enter');
  await expect(picker.getByRole('alert')).toHaveText('Enter a Stage name.');
  await name.fill('  concept design ');
  await name.press('Enter');
  await expect(picker.getByRole('alert')).toHaveText('A Stage with that name already exists.');
  await shot(page, info, 'stage-2-duplicate');
  await page.getByRole('heading', { name: 'Stage Project' }).click();
  await expect(name).toHaveValue('  concept design ');
  await name.press('Escape');
  await expect(page.getByRole('button', { name: 'Add Stage', exact: true })).toBeVisible();
  expect(await stages()).toHaveLength(1);
  await page.getByRole('button', { name: 'Add Stage', exact: true }).click();
  let saves = 0;
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/orgs/stages')) saves += 1; });
  await name.fill(LONG_STAGE);
  await name.evaluate((node: HTMLInputElement) => { const form = node.form!; form.requestSubmit(); form.requestSubmit(); });
  await expect(page.getByRole('option', { name: LONG_STAGE })).toBeVisible();
  expect(saves).toBe(1);
  await insideViewport(page, picker);
  await shot(page, info, 'stage-3-added-long-name');

  // Rename keeps the assignment, then keyboard and drag reorder, then deactivate.
  await page.getByRole('button', { name: 'Configure Stages' }).click();
  await page.getByRole('button', { name: 'Rename Stage Concept Design' }).click();
  await page.getByRole('textbox', { name: 'New Stage name' }).fill('Schematic Design');
  await page.getByRole('textbox', { name: 'New Stage name' }).press('Enter');
  await expect(pill(0)).toHaveText('Schematic Design');
  await name.fill('Tender');
  await name.press('Enter');
  await page.getByRole('button', { name: 'Move Tender up' }).focus();
  await page.keyboard.press('Enter');
  const rows = picker.locator('li');
  await expect(rows.nth(1)).toContainText('Tender');
  await rows.nth(1).dragTo(rows.nth(0));
  await expect(rows.nth(0)).toContainText('Tender');
  await page.getByRole('button', { name: 'Deactivate Schematic Design' }).click();
  await insideViewport(page, picker);
  await shot(page, info, 'stage-4-configure');
  await picker.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('option', { name: 'Tender' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Schematic Design' })).toHaveCount(0);
  expect((await stages()).map((s) => [s.label, s.isActive])).toEqual([['Tender', true], ['Schematic Design', false], [LONG_STAGE, true]]);
  await page.keyboard.press('Escape');
  await page.reload();
  await openProject(page, projectId);
  await expect(pill(0)).toHaveText('Schematic Design');

  // The picker stays whole near the bottom edge, after a resize and at phone width.
  await page.setViewportSize({ width: 1280, height: 620 });
  const last = pill(files.length - 1);
  await last.scrollIntoViewIfNeeded();
  await last.click();
  await insideViewport(page, picker);
  await shot(page, info, 'stage-5-bottom-edge');
  await page.setViewportSize({ width: 900, height: 560 });
  await insideViewport(page, picker);
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 780 });
  await pill(2).scrollIntoViewIfNeeded();
  await pill(2).click();
  await page.getByRole('button', { name: 'Configure Stages' }).click();
  await expect(rows.first()).toBeVisible();
  await insideViewport(page, picker);
  await shot(page, info, 'stage-6-mobile-width');
  await page.setViewportSize({ width: 1280, height: 800 });

  // A Member with Edit can assign a Stage, but cannot configure Stages in the UI or through the API.
  const { activeOrganisation } = (await (await page.request.get('/v1/orgs/current')).json()) as { activeOrganisation: { orgId: string } };
  const email = 'stage.member@adaptive.test';
  await page.request.post(`/v1/orgs/${activeOrganisation.orgId}/invite`, { data: { email } });
  const { invitationToken } = (await (await request.get(
    `/__test/outbox-latest?topic=send_org_invitation&recipient=${encodeURIComponent(email)}`
  )).json()) as { invitationToken: string };
  await persona(request, email, 'Stage Member');
  const memberContext = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const member = await memberContext.newPage();
  await member.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await member.getByTestId('invite-signin-btn').click();
  await member.getByTestId('auth-provider-google').click();
  await acceptTerms(member);
  await member.getByTestId('accept-invitation-btn').click();
  await expect(member.getByTestId('global-org-name')).toBeVisible();
  const { members } = (await (await page.request.get('/v1/people/manage/members')).json()) as {
    members: Array<{ membershipId: string; canonicalEmail: string }>;
  };
  const membershipId = members.find((m) => m.canonicalEmail === email)!.membershipId;
  const grant = async (accessLevel: string) => {
    const res = await page.request.put(`/v1/projects/${projectId}/direct-grants/${membershipId}`, { data: { level: accessLevel } });
    expect(res.ok(), await res.text()).toBe(true);
  };
  await grant('edit');
  await member.reload();
  await openProject(member, projectId);
  const memberPill = member.getByTestId(`ws-stage-pill-${inclusions[1]}`);
  await memberPill.click();
  await expect(member.getByRole('option', { name: 'Tender' })).toBeVisible();
  await expect(member.getByRole('button', { name: 'Add Stage' })).toHaveCount(0);
  await expect(member.getByRole('button', { name: 'Configure Stages' })).toHaveCount(0);
  await shot(member, info, 'stage-7-member-picker');
  await member.getByRole('option', { name: 'Tender' }).click();
  await expect(memberPill).toHaveText('Tender');
  const before = await stages();
  expect((await member.request.post('/v1/sources/orgs/stages', { data: { stages: [{ label: 'Hijack', sortOrder: 0, isActive: true }] } })).status()).toBe(403);
  expect((await member.request.patch(`/v1/sources/orgs/stages/${before[0]!.id}`, { data: { expectedLabel: 'Tender', label: 'Hijack' } })).status()).toBe(403);
  expect(await stages()).toEqual(before);

  // A rename by the Owner reaches the Member's session. View access cannot assign.
  await page.reload();
  await openProject(page, projectId);
  await expect(pill(1)).toHaveText('Tender');
  const renamed = await page.request.patch(`/v1/sources/orgs/stages/${before[0]!.id}`, { data: { expectedLabel: 'Tender', label: 'Tender Issue' } });
  expect(renamed.ok()).toBe(true);
  await grant('view');
  await member.reload();
  await openProject(member, projectId);
  await expect(memberPill).toHaveText('Tender Issue');
  await expect(memberPill.getByRole('button')).toHaveCount(0);
  await memberContext.close();
});

test('AI & Search: suggestions, processing, cancel, retry, and loading versus empty', async ({ page, request }, info) => {
  test.setTimeout(120_000);
  await startOwner(page, request, 'search.owner@adaptive.test', 'Search Owner', 'Adaptive Search');
  const { projectId } = await seedProject(page, 'Harbour Pavilion', ['Harbour-Plan.dwg']);
  await page.reload();
  const suggestion = page.locator('.cw-composer-suggestion');
  const composer = page.getByTestId('ask-search-composer-home');
  await expect(composer).toBeVisible();
  await page.mouse.click(40, 700);
  await page.waitForTimeout(600);
  const box = await composer.boundingBox();
  const seen = new Set<string>();
  for (let i = 0; i < 12; i += 1) {
    seen.add(await suggestion.innerText());
    expect(await composer.boundingBox()).toEqual(box);
    await page.waitForTimeout(1000);
  }
  expect(seen.size).toBeGreaterThanOrEqual(3);
  await shot(page, info, 'search-1-suggestion');
  const input = composer.getByRole('textbox', { name: 'Ask or search workspace' });
  await input.focus();
  await expect(suggestion).toHaveCount(0);
  const paused = await input.getAttribute('placeholder');
  await page.waitForTimeout(4500);
  expect(await input.getAttribute('placeholder')).toBe(paused);
  await input.blur();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(suggestion).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // Cancel ends the request, and a second search is not blocked by it.
  let hold = true;
  let calls = 0;
  await page.route('**/v1/search', async (route) => {
    calls += 1;
    if (hold) await new Promise((r) => setTimeout(r, 4000));
    await route.continue().catch(() => undefined);
  });
  await input.fill('Harbour');
  await input.evaluate((node: HTMLTextAreaElement) => { const form = node.form!; form.requestSubmit(); form.requestSubmit(); });
  await expect(page.getByText('Searching your workspace…')).toBeVisible();
  await shot(page, info, 'search-2-processing');
  expect(calls).toBe(1);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByText('Stopped before results arrived.')).toBeVisible();
  await expect(page.getByText('Searching your workspace…')).toHaveCount(0);
  await shot(page, info, 'search-3-cancelled');
  hold = false;
  await page.getByRole('button', { name: 'Search again' }).click();
  await expect(page.getByText('Harbour Pavilion').first()).toBeVisible();

  await page.unroute('**/v1/search');
  await page.route('**/v1/search', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"Search is busy"}' }));
  await input.fill('Harbour plan');
  await input.press('Enter');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await shot(page, info, 'search-4-error');
  await page.unroute('**/v1/search');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);

  // Project scope uses Project suggestions.
  await openProject(page, projectId);
  await page.keyboard.press('Control+K');
  await expect(page.getByRole('textbox', { name: 'Ask or search this Project' })).toBeFocused();
  // Suggestions rotate only while nobody is typing.
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.mouse.move(700, 60);
  await expect(suggestion).toHaveText(/^Find a project drawing/, { timeout: 9000 });
  // The panel floats over the page until it is closed.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('textbox', { name: 'Ask or search this Project' })).toHaveCount(0);

  // Slow lists show loading, then empty. Failures show Try again.
  await page.route('**/v1/**/meetings*', async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
  await openModule(page, 'my_work');
  await openSidebar(page, 'meetings');
  await expect(page.getByRole('status', { name: 'Loading Meetings' })).toBeVisible();
  await expect(page.getByText('No upcoming Meetings', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('sidebar-tasks')).toBeEnabled();
  await shot(page, info, 'loading-1-meetings');
  await expect(page.getByText('No upcoming Meetings', { exact: true })).toBeVisible();
  await page.route('**/v1/contacts/**', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
  await openModule(page, 'contacts');
  await expect(page.getByText(/Contacts could not be loaded/)).toBeVisible();
  await shot(page, info, 'loading-2-error');
  await page.unroute('**/v1/contacts/**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('No people yet', { exact: true })).toBeVisible();
});

test('Touch: tap, dismiss and Theme with finger-sized targets (browser emulation)', async ({ browser, request }, info) => {
  const context = await browser.newContext({
    baseURL: info.project.use.baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2
  });
  const page = await context.newPage();
  await startOwner(page, request, 'touch.owner@adaptive.test', LONG_NAME, 'Adaptive Touch');
  const menu = page.getByRole('menu', { name: /Account menu/ });
  const trigger = page.getByRole('button', { name: /Account menu/ });
  await expect(trigger).toHaveAccessibleName(`Account menu for ${LONG_NAME}`);
  await trigger.tap();
  await expect(menu).toBeVisible();
  await insideViewport(page, menu);
  for (const item of await menu.getByRole('menuitem').or(menu.getByRole('menuitemradio')).all()) {
    expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await menu.getByRole('menuitemradio', { name: 'Dark', exact: true }).tap();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(menu).toBeVisible();
  await shot(page, info, 'touch-1-menu-dark');
  await page.touchscreen.tap(60, 700);
  await expect(menu).toHaveCount(0);
  await page.getByTestId('home-dest-my_work').tap();
  await page.getByRole('button', { name: 'Toggle workspace navigation' }).tap();
  await expect(page.getByTestId('sidebar-tasks')).toBeVisible();
  await shot(page, info, 'touch-2-drawer');
  await page.getByTestId('sidebar-tasks').tap();
  await expect(page.getByRole('heading', { name: 'Tasks', exact: true })).toBeVisible();
  // A keyboard that shortens the viewport keeps the composer reachable.
  await page.setViewportSize({ width: 390, height: 420 });
  await page.getByRole('button', { name: /AI (and|&) Search/ }).last().tap();
  await page.getByRole('textbox', { name: 'Ask or search workspace' }).tap();
  await insideViewport(page, page.getByTestId('ask-search-composer-bottom'));
  await context.close();
});
