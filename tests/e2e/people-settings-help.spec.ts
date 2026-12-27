import { expect, test, type Page } from '@playwright/test';
import { acceptTerms, persona, post, startOwner } from './adaptive-ui-helpers';

const shot = async (page: Page, name: string) => { if (process.env.WALK) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.WALK}/${name}.png` }); } };
const watch = (page: Page) => { const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message)); return errors; };

test('People: invite from the page, several at once, one clear card for a person, and a message in one click', async ({ page, request, browser }, info) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  const errors = watch(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await startOwner(page, request, 'asha@people.test', 'Asha Rao', 'Rao Architects');
  await page.goto('/people');
  await expect(page.getByRole('main').getByText('Asha Rao (you)')).toBeVisible();
  await expect(page.locator('[data-testid^="member-row-"]')).toContainText('Owner');

  // Two at once. The address that is refused stays in the field, and the reason is in the dialog.
  await page.getByTestId('invite-member-btn').click();
  await page.getByLabel(/Work or Studio Email/).fill('ben@people.test, asha@people.test');
  await page.getByTestId('confirm-send-invite').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('asha@people.test');
  await expect(page.getByLabel(/Work or Studio Email/)).toHaveValue('asha@people.test');
  await expect(page.getByRole('alert')).toHaveCount(1);
  await shot(page, 'Q1-invite');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.getByTestId('manage-members-btn').click();
  await expect(page).toHaveURL(/\/people\/manage$/);
  await page.getByRole('tab', { name: 'Invitations' }).click();
  await expect(page.locator('[data-testid^="manage-invite-row-"]')).toHaveCount(1);
  await shot(page, 'Q2-manage');
  // Back leaves Manage Members, not People.
  await page.getByTestId('page-back').click();
  await expect(page).toHaveURL(/\/people$/);

  const { invitationToken } = (await (await request.get('/__test/outbox-latest?topic=send_org_invitation&recipient=ben%40people.test')).json()) as { invitationToken: string };
  await persona(request, 'ben@people.test', 'Ben Das');
  const ben = await (await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1366, height: 768 } })).newPage();
  await ben.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await ben.getByTestId('invite-signin-btn').click();
  await ben.getByTestId('auth-provider-google').click();
  await acceptTerms(ben);
  await ben.getByTestId('accept-invitation-btn').click();
  await expect(ben.getByTestId('home-workspace')).toBeVisible();

  const { members } = (await (await page.request.get('/v1/people/manage/members')).json()) as { members: Array<{ membershipId: string; canonicalEmail: string }> };
  const benId = members.find((m) => m.canonicalEmail === 'ben@people.test')!.membershipId;
  const { teamId } = await post<{ teamId: string }>(page, '/v1/teams', { name: 'Site crew' });
  await page.request.post(`/v1/teams/${teamId}/members`, { data: { membershipIds: [benId] } });
  await page.reload();
  // Email and phone are in the list, and an icon leads straight to Chat. Nobody writes to themselves.
  const benRow = page.getByTestId(`member-row-${benId}`);
  await expect(benRow.getByRole('link', { name: 'ben@people.test' })).toHaveAttribute('href', 'mailto:ben@people.test');
  const write = page.getByTestId(`member-chat-${benId}`);
  await page.mouse.move(0, 0);
  await expect(write).toHaveCSS('opacity', '0');
  await benRow.hover();
  await expect(write).toHaveCSS('opacity', '1');
  await shot(page, 'Q2b-members');
  await expect(page.locator('[data-testid^="member-chat-"]')).toHaveCount(1);
  await write.click();
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}/);
  await expect(page.getByRole('heading', { level: 2, name: 'Ben Das' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/people$/);
  await benRow.getByText('Ben Das').click();
  const card = page.getByTestId('member-details-panel');
  await expect(card.getByRole('button', { name: /close/i })).toHaveCount(1);
  await expect(card.getByRole('link', { name: 'ben@people.test' })).toHaveAttribute('href', 'mailto:ben@people.test');
  await shot(page, 'Q3-person');
  await card.getByRole('button', { name: 'Site crew' }).click();
  await expect(page.getByTestId('team-details-panel')).toContainText('Ben Das');
  await shot(page, 'Q4-team');
  // What removing someone means is said in words, not in counts of relationships.
  await page.getByTestId('team-details-panel').getByRole('button', { name: 'Remove' }).click();
  const remove = page.getByRole('dialog', { name: 'Remove Ben Das from Site crew?' });
  await expect(remove).toContainText('linked to no Project, so access does not change');
  await remove.getByRole('button', { name: 'Cancel' }).click();

  // A reminder for a Team is for the people in it who can open the Event, each by name.
  const at = new Date(Date.now() + 3 * 86_400_000).toISOString();
  const { item } = await post<{ item: { id: string } }>(page, '/v1/schedule', { itemKind: 'event', title: 'Site walk', startsAt: at, endsAt: new Date(Date.parse(at) + 3_600_000).toISOString(), isAllDay: false, timezone: 'UTC', location: '', linkUrl: '', isOrgWide: true, participants: [] });
  await page.goto(`/my-work/schedule/${item.id}`);
  await page.getByRole('button', { name: 'Show more' }).click();
  await page.getByRole('button', { name: '+ Add reminder' }).click();
  // By keyboard: while the list slides open, the test tool scrolls the page to reach it and the click misses.
  await page.getByLabel('Who is reminded').fill('Site crew');
  await expect(page.getByTitle('Site crew (Team)')).toBeVisible();
  await page.getByLabel('Who is reminded').press('Enter');
  await expect(page.locator('.ant-select-selection-item').filter({ hasText: 'Ben Das' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('combobox', { name: 'Remind me' }).click();
  // A list that still slides open moves away from under the click.
  await expect.poll(() => page.locator('.ant-select-dropdown:visible').evaluateAll((lists) => lists.length > 0 && lists.every((list) => list.getAnimations().length === 0))).toBe(true);
  await page.getByTitle('1 hour before').click();
  await expect(page.getByText('For Ben Das')).toBeVisible();

  // A new role can be taken back at once.
  await page.goto('/people/manage');
  const row = page.getByTestId(`manage-member-row-${benId}`);
  await row.getByRole('button', { name: 'Actions for Ben Das' }).click();
  await page.getByRole('menuitem', { name: 'Promote to Admin' }).click();
  await expect(row).toContainText('Admin');
  await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
  await expect(row).toContainText('Member');

  // A Member sees whom to ask, cannot manage, and writes to that person in one click.
  await ben.goto('/people/manage');
  await expect(ben.getByRole('heading', { level: 1, name: 'People' })).toBeVisible();
  await expect(ben.getByTestId('manage-members-btn')).toHaveCount(0);
  await expect(ben.getByTestId('invite-member-btn')).toHaveCount(0);
  await ben.locator('[data-testid^="member-row-"]').filter({ hasText: 'Asha Rao' }).getByText('Asha Rao').click();
  await expect(ben.getByTestId('member-details-panel').getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await ben.getByTestId('member-message-btn').click();
  await expect(ben).toHaveURL(/\/chat\/[0-9a-f-]{36}/);
  await expect(ben.getByRole('heading', { level: 2, name: 'Asha Rao' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Contacts: an open Contact has the page to itself, a save that fails says so, and archiving can be undone', async ({ page, request }) => {
  page.setDefaultTimeout(10_000);
  const errors = watch(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await startOwner(page, request, 'asha@contacts.test', 'Asha Rao', 'Rao Architects');
  const { company } = await post<{ company: { id: string } }>(page, '/v1/contacts/companies', { name: 'Mehta Stones', website: 'mehta.example', phone: '+91 98450 11111', generalEmail: 'sales@mehta.example' });
  await post(page, '/v1/contacts/companies', { name: 'Odd Site', website: 'javascript:alert(1)' });
  await page.goto('/contacts');
  await expect(page.getByText('No people yet')).toBeVisible();
  await shot(page, 'Q5-contacts-empty');

  // The server refuses once: what was typed stays, and the reason is in the form.
  await page.getByTestId('add-person-contact-btn').click();
  const form = page.getByTestId('contact-panel');
  await form.getByLabel('Person Name').fill('Ravi Mason');
  await form.getByLabel('Designation').fill('Contractor');
  await page.route('**/v1/contacts/people', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"The server is busy. Try again."}' }) : route.continue()));
  await form.getByRole('button', { name: 'Create' }).click();
  await expect(form.getByRole('alert')).toBeVisible();
  await expect(form.getByLabel('Person Name')).toHaveValue('Ravi Mason');
  await page.unroute('**/v1/contacts/people');
  await form.getByRole('button', { name: 'Create' }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByTestId('toast')).toContainText('Ravi Mason is saved.');

  // Initials for a person, a building for a Company, and a long address is there to its end.
  await post(page, '/v1/contacts/people', { name: 'Anita Fernandes', designation: 'Structural Engineer', companyId: company.id, phones: ['+91-98000-10035'], emails: ['anita.fernandes@oak-iron-joinery.example'] });
  await page.reload();
  const anita = page.getByTestId('contact-row').filter({ hasText: 'Anita Fernandes' });
  await expect(anita.locator('.cw-chat-avatar')).toHaveText('AF');
  const whole = () => anita.getByRole('link', { name: /^anita\.fernandes@/ }).evaluate((node) => node.scrollWidth <= node.clientWidth);
  expect(await whole()).toBe(true);
  await page.setViewportSize({ width: 1280, height: 768 });
  await expect.poll(whole).toBe(true);
  // The name stays on one line too.
  expect(await anita.getByText('Anita Fernandes', { exact: true }).evaluate((node) => node.getClientRects().length)).toBe(1);
  await shot(page, 'Q5b-people');
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole('tab', { name: 'Companies' }).click();
  await expect(page.getByTestId('contact-row').filter({ hasText: 'Mehta Stones' }).locator('.cw-chat-mark[data-kind="company"]')).toBeVisible();
  await page.getByRole('tab', { name: 'People' }).click();

  await page.getByTestId('contact-row').filter({ hasText: 'Ravi Mason' }).click();
  const details = page.getByTestId('person-contact-details');
  await expect(details.getByRole('heading', { level: 1, name: 'Ravi Mason' })).toBeVisible();
  // The list, its search and its buttons are away, and one word is used for the role.
  await expect(page.getByTestId('add-person-contact-btn')).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('searchbox')).toHaveCount(0);
  await expect(details).toContainText('Contractor');
  await expect(details).not.toContainText('Designation');
  await expect(details).not.toContainText('—');
  await expect(details.getByRole('button')).toHaveCount(2);
  await shot(page, 'Q6-contact');
  await page.getByRole('button', { name: 'More actions for Ravi Mason' }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Archive', 'Report duplicate…', 'Merge duplicate…', 'Delete Permanently…']);
  await page.getByRole('menuitem', { name: 'Archive' }).click();
  await expect(details.getByText('Archived')).toBeVisible();
  await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
  await expect(details.getByText('Archived')).toHaveCount(0);

  // A website opens, and only a real web address is a link.
  await page.goto(`/contacts/companies/${company.id}`);
  await expect(page.getByTestId('company-contact-details').getByRole('link', { name: 'mehta.example', exact: true })).toHaveAttribute('href', 'https://mehta.example/');
  await shot(page, 'Q7-company');
  await page.goto('/contacts/companies');
  await shot(page, 'Q8-companies');
  await page.getByTestId('contact-row').filter({ hasText: 'Odd Site' }).click();
  await expect(page.getByTestId('company-contact-details')).toContainText('javascript:alert(1)');
  await expect(page.getByTestId('company-contact-details').getByRole('link')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Settings and Help: the studio gets a new name, words are plain, and Help is short and asks AI when it has no topic', async ({ page, request }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  const errors = watch(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await startOwner(page, request, 'asha@settings.test', 'Asha Rao', 'Rao Architects');
  await page.goto('/org-settings/general');
  const main = page.getByRole('main');
  await expect(main).not.toContainText(/General —|Portability|Global header|Basic Organisation/);
  await expect(page.getByTestId('org-stage-save-btn')).toBeDisabled();
  await page.getByTestId('org-rename-btn').click();
  await page.getByLabel('Studio name').fill('  ');
  await expect(page.getByTestId('org-rename-save-btn')).toBeDisabled();
  await page.getByLabel('Studio name').fill('Rao & Daughters');
  await page.getByTestId('org-rename-save-btn').click();
  await expect(page.getByTestId('org-settings-org-name')).toHaveText('Rao & Daughters');
  await expect(page.getByTestId('global-org-name')).toHaveText('Rao & Daughters');
  await page.reload();
  await expect(page.getByTestId('global-org-name')).toHaveText('Rao & Daughters');
  await shot(page, 'Q9-studio');
  await page.goto('/profile/info');
  await expect(main).not.toContainText('—');
  await expect(main).toContainText('Not set');
  await shot(page, 'Q10-profile');
  for (const [name, path] of [['Q11-security', '/profile/security'], ['Q12-general', '/profile/preferences'], ['Q13-shortcuts', '/profile/shortcuts'], ['Q14-management', '/org-settings/management'], ['Q15-billing', '/org-settings/billing']] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await shot(page, name);
  }

  // One subject at a time. A link to a topic opens its subject.
  await page.goto('/help');
  const topics = page.locator('[data-topic]');
  await expect(topics.first()).toBeVisible();
  expect(await topics.count()).toBeLessThan(10);
  await shot(page, 'Q16-help');
  await page.getByRole('group', { name: 'Subjects' }).getByRole('button', { name: 'Chat' }).click();
  await expect(page.locator('[data-topic="chat_files"]')).toBeVisible();
  await page.goto('/help/library_use');
  await expect(page.getByRole('button', { name: 'Projects and files' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Open Library' })).toBeInViewport();
  await page.getByLabel('Search Help').fill('zebra crossing');
  await expect(page.getByText('No topic matches')).toBeVisible();
  await page.getByTestId('help-ask').click();
  await expect(page.getByTestId('ai-search-window')).toContainText('zebra crossing');

  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, path] of [['Q17', '/people'], ['Q18', '/contacts'], ['Q19', '/org-settings/general'], ['Q20', '/profile/shortcuts'], ['Q21', '/help']] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
    await shot(page, name);
  }
  expect(errors).toEqual([]);
});
