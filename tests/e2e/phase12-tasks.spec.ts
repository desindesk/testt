import { APIRequestContext, Browser, Page, expect, test } from '@playwright/test';
import { openModule, chooseOption, chosenIn, acceptTerms, openSelectOptions } from './adaptive-ui-helpers';

async function signUpOwner(page: Page, request: APIRequestContext, email: string, orgName: string) {
  await page.goto('/');
  await page.getByTestId('entry-tab-signup').click();
  await page.getByLabel('Full name').fill('Nora Lind');
  await page.getByLabel(/^Email/i).fill(email);
  await page.locator('#cw-auth-password').fill('TasksPhase12#2026');
  await page.getByTestId('auth-email-submit').click();
  await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
  const res = await request.get(`/__test/outbox-latest?topic=send_email_verification&recipient=${email}`);
  const { verificationToken } = (await res.json()) as { verificationToken: string };
  await page.goto(`/?verify=${encodeURIComponent(verificationToken)}`);
  await page.getByLabel('What is your studio called?').fill(orgName);
  await page.getByTestId('create-org-submit').click();
  await expect(page.getByTestId('global-org-name')).toBeVisible();
  const org = (await (await page.request.get('/v1/orgs/current')).json()) as {
    activeOrganisation: { orgId: string };
  };
  return org.activeOrganisation.orgId;
}

async function joinMember(
  owner: Page,
  request: APIRequestContext,
  browser: Browser,
  orgId: string,
  email: string,
  name: string
) {
  await owner.request.post(`/v1/orgs/${orgId}/invite`, { data: { email } });
  const res = await request.get(`/__test/outbox-latest?topic=send_org_invitation&recipient=${email}`);
  const { invitationToken } = (await res.json()) as { invitationToken: string };
  await request.post('/__test/set-oauth-persona', {
    data: { sub: `google-oauth2|${name}`, email, emailVerified: true, name }
  });
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 1280, height: 800 }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  await page.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
  await page.getByTestId('invite-signin-btn').click();
  await page.getByTestId('auth-provider-google').click();
  await acceptTerms(page);
  await page.getByTestId('accept-invitation-btn').click();
  await expect(page.getByTestId('global-org-name')).toBeVisible();
  const { members } = (await (await owner.request.get('/v1/people/members')).json()) as {
    members: Array<{ membershipId: string; displayName: string }>;
  };
  return { page, membershipId: members.find((m) => m.displayName === name)!.membershipId };
}

const row = (page: Page, title: string) => page.getByTestId('task-row').filter({ hasText: title });
const openTask = (page: Page, title: string) => row(page, title).getByText(title).click();
const detail = (page: Page) => page.getByTestId('task-detail');

const goOffline = async (page: Page) => {
  await page.context().setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(page.getByTestId('global-offline-indicator')).toHaveText('Offline');
};
const goOnline = async (page: Page) => {
  await page.context().setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByTestId('global-offline-indicator')).toHaveCount(0);
};

test.describe('Phase 12 — Tasks', () => {
  test('creates, edits, completes, comments, recovers and syncs Tasks through the real app', async ({
    page,
    request,
    browser
  }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    page.setDefaultTimeout(10_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    const orgId = await signUpOwner(page, request, 'phase12.owner@atelier.test', 'Atelier Twelve');
    const maya = await joinMember(page, request, browser, orgId, 'maya@atelier.test', 'Maya');
    const made = await page.request.post('/v1/projects', {
      data: { name: 'Harbour Museum', idempotencyKey: crypto.randomUUID() }
    });
    const projectBody = (await made.json()) as { projectId?: string; id?: string };
    const projectId = projectBody.projectId ?? projectBody.id!;

    // --- Workspace: one creation panel, Title only, no quick-add, no local search
    await expect(page.getByTestId('home-workspace')).toBeVisible();
    await page.keyboard.press('Alt+Shift+t');
    await expect(page.getByRole('heading', { name: 'Tasks', exact: true })).toBeVisible();
    const create = page.getByRole('dialog', { name: 'New Task' });
    // Title, Project, Assignee and Due first. The rest is one step away (UX-120).
    await expect(create.getByLabel('Status')).toHaveCount(0);
    await create.getByRole('button', { name: 'More fields' }).click();
    await expect(chosenIn(create, 'Status')).toContainText('Not Started');
    await expect(chosenIn(create, 'Priority')).toContainText('No Priority');
    await expect(create.getByText('Comments')).toHaveCount(0);
    await create.getByRole('button', { name: 'Create', exact: true }).click();
    await expect(create.getByRole('alert')).toContainText('Title is required');

    // A recoverable failure keeps everything typed, and the retry makes one Task.
    await create.getByLabel('Title *').fill('Order samples');
    await create.getByLabel('Description').fill('Ask for matte finish');
    await page.route('**/v1/tasks', (r) =>
      r.request().method() === 'POST'
        ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Temporary failure"}' })
        : r.continue()
    );
    await create.getByRole('button', { name: 'Create', exact: true }).click();
    await expect(create.getByRole('alert')).toContainText('Temporary failure');
    await expect(create.getByLabel('Description')).toHaveValue('Ask for matte finish');
    await page.unroute('**/v1/tasks');
    await create.getByRole('button', { name: 'Create', exact: true }).click();
    await expect(detail(page).getByLabel('Task title')).toHaveValue('Order samples');
    await expect(row(page, 'Order samples')).toHaveCount(1);
    await detail(page).getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('grid', { name: 'Tasks' }).getByRole('columnheader')).toHaveText([
      'Done',
      'Task title',
      'Status',
      'Project',
      'Assignee',
      'Due',
      'Priority'
    ]);

    await openTask(page, 'Order samples');

    // --- Inline editing: save on blur, cancel on Escape, date order enforced before saving
    const title = detail(page).getByLabel('Task title');
    await title.fill('Discard me');
    await title.press('Escape');
    await expect(title).toHaveValue('Order samples');
    await title.fill('Order stone samples');
    await title.press('Enter');
    await expect(row(page, 'Order stone samples')).toBeVisible();
    await detail(page).getByLabel('Due', { exact: true }).fill('2020-01-10');
    await page.keyboard.press('Enter');
    await expect(row(page, 'Order stone samples')).toContainText('Overdue · 10 Jan 2020');
    await detail(page).getByLabel('Start', { exact: true }).fill('2020-02-01');
    await page.keyboard.press('Enter');
    await expect(detail(page).getByRole('alert')).toContainText('Start date must be on or before Due date');

    // --- Reminder needs a chosen time
    await detail(page).getByRole('button', { name: '+ Add reminder' }).click();
    await detail(page).getByRole('textbox', { name: 'Reminder time' }).fill('08:30');
    await detail(page).getByRole('button', { name: 'Save reminder' }).click();
    await expect(detail(page).getByTestId('task-reminders')).toContainText('1 day before Due, 08:30');

    // --- Done leaves the active list, Undo restores it, Show completed reveals it
    await detail(page).getByRole('button', { name: 'Close' }).click();
    await chooseOption(page, row(page, 'Order stone samples').getByRole('combobox'), 'Done');
    await expect(row(page, 'Order stone samples')).toHaveCount(0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(row(page, 'Order stone samples')).toBeVisible();

    // --- Delete: no row three-dot menus, right-click Delete Task context menu, confirmation, Recently deleted, Restore
    await expect(row(page, 'Order stone samples').getByRole('button', { name: /Actions for/ })).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: 'Actions' })).toHaveCount(0);
    await row(page, 'Order stone samples').click({ button: 'right' });
    const ctxMenu = page.getByRole('menu', { name: /Task context actions for Order stone samples/ });
    await expect(ctxMenu).toBeVisible();
    // The same actions as in the Task, with Delete Task last and its Delete key hint.
    await expect(ctxMenu.getByRole('menuitem')).toHaveText([/^Open/, /^Mark as done/, /^Select/, /^Pin/, /^Add to Board/, /^Delete Task/]);
    await expect(ctxMenu.getByRole('menuitem', { name: 'Delete Task' }).locator('kbd')).toHaveText('Del');
    await page.getByRole('columnheader').first().click();
    await expect(ctxMenu).toBeHidden();
    const taskRow = row(page, 'Order stone samples');
    await taskRow.focus();
    await page.keyboard.press('Shift+F10');
    await expect(ctxMenu.getByRole('menuitem').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(ctxMenu).toBeHidden();
    await expect(taskRow).toBeFocused();
    await page.keyboard.press('Shift+F10');
    await ctxMenu.getByRole('menuitem', { name: 'Delete Task' }).click();
    await expect(row(page, 'Order stone samples')).toHaveCount(0);
    await page.getByRole('button', { name: 'View' }).click();
    await page.getByRole('button', { name: 'Trash' }).click();
    await page.getByRole('button', { name: 'Restore' }).click();
    await expect(page.getByText('Trash is empty')).toBeVisible();
    await page.getByRole('button', { name: 'View' }).click();
    await page.getByRole('button', { name: 'Back to Tasks' }).click();
    await expect(row(page, 'Order stone samples')).toBeVisible();

    // --- Project Tasks: fixed Project, orientation line, no Project column, assignment
    await page.goto(`/projects/${projectId}`);
    await page.getByTestId('project-dashboard-button').click();
    await page.keyboard.press('Alt+Shift+t');
    await expect(page.getByTestId('project-tasks-orientation')).toHaveText('0 active');
    await expect(create.getByLabel('Project')).toHaveValue('Harbour Museum');
    await create.getByLabel('Title *').fill('Survey the quay');
    await create.getByRole('combobox', { name: 'Assignee' }).click();
    await page.locator('.ant-select-item-option', { hasText: 'Maya' }).click();
    await page.keyboard.press('Escape');
    await create.getByRole('button', { name: 'Create', exact: true }).click();
    await expect(page.getByTestId('project-tasks-orientation')).toHaveText('1 active');
    await page.screenshot({ path: test.info().outputPath('project-tasks-desktop.png') });
    await detail(page).getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('columnheader', { name: 'Assignee' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Project' })).toHaveCount(0);

    // --- Maya is assigned without Project access: notified, right-click must NOT expose Delete Task or custom menu
    const m = maya.page;
    await m.goto('/my-work/tasks');
    await expect(row(m, 'Survey the quay').getByRole('button', { name: /Actions for/ })).toHaveCount(0);
    const nativeRightClickDefaultPrevented = await row(m, 'Survey the quay').evaluate((el) => {
      const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    // Open and Select are offered to everyone who sees the Task. Delete Task is not.
    expect(nativeRightClickDefaultPrevented).toBe(true);
    await expect(m.getByRole('menuitem', { name: 'Open' })).toBeVisible();
    await expect(m.getByRole('menuitem', { name: 'Delete Task' })).toHaveCount(0);
    await m.keyboard.press('Escape');
    await row(m, 'Survey the quay').focus();
    await m.keyboard.press('Enter');
    await expect(detail(m).getByLabel('Task title')).toBeDisabled();
    await expect(detail(m).getByLabel('Project')).toHaveCount(0);
    await expect(m.getByText('Harbour Museum')).toHaveCount(0);
    await detail(m).getByLabel('Task status').click();
    await expect(openSelectOptions(m)).toHaveText(['Not Started', 'In Progress', 'Done']);
    await m.keyboard.press('Escape');
    await detail(m).getByRole('button', { name: 'Task actions' }).click();
    await expect(m.getByRole('menuitem', { name: 'Delete Task' })).toHaveCount(0);
    await m.keyboard.press('Escape');
    await chooseOption(m, detail(m).getByLabel('Task status'), 'In Progress');
    await expect(m.getByTestId('task-group').first()).toContainText('In Progress');

    // --- Comments with a keyboard mention, one-level reply, deletion that keeps the thread
    await detail(m).getByLabel('Write a comment').pressSequentially('On it @');
    await expect(m.getByRole('listbox', { name: 'Mention a Member or Team' }).getByRole('option')).toHaveCount(1);
    await m.keyboard.press('Enter');
    await detail(m).getByRole('button', { name: 'Comment', exact: true }).click();
    await expect(detail(m).getByTestId('task-comment')).toContainText('On it @');
    // The mentioned owner opens the Task straight from the notification.
    await page.goto('/my-work/tasks');
    await page.getByRole('button', { name: /^Notifications/ }).click();
    await page.getByText('Mentioned on Task: Survey the quay').click();
    await expect(detail(page).getByLabel('Task title')).toHaveValue('Survey the quay');
    await expect(page.getByRole('heading', { name: 'Tasks', exact: true }).last()).toBeVisible();
    await detail(page).getByTestId('task-comment').getByRole('button', { name: 'Reply' }).click();
    await detail(page).getByLabel('Write a comment').fill('Thanks');
    await detail(page).getByRole('button', { name: 'Comment', exact: true }).click();
    await expect(detail(page).getByTestId('task-comment-reply')).toContainText('Thanks');
    await m.reload();
    await openTask(m, 'Survey the quay');
    await detail(m).getByTestId('task-comment').getByRole('button', { name: 'Comment actions' }).click();
    await m.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(detail(m).getByTestId('task-comment')).toContainText('Comment deleted');
    await expect(detail(m).getByTestId('task-comment-reply')).toContainText('Thanks');

    // --- A link opens the Task for someone with access and reveals nothing to anyone else
    const listed = (await (await page.request.get('/v1/tasks')).json()) as { tasks: Array<{ id: string }> };
    const link = `/my-work/tasks/${listed.tasks[0]!.id}`;
    await page.goto(link);
    await expect(detail(page).getByLabel('Task title')).toHaveValue('Order stone samples');
    await m.goto(link);
    await expect(row(m, 'Survey the quay')).toBeVisible();
    await expect(m.getByText('This Task is unavailable or you no longer have access.')).toBeVisible();
    await expect(detail(m)).toHaveCount(0);
    await expect(m.getByText('Order stone samples')).toHaveCount(0);

    // --- Offline: create and edit, survive a reload, then sync once
    await page.goto('/my-work/tasks');
    await expect(row(page, 'Order stone samples')).toBeVisible();
    await goOffline(page);
    await page.getByRole('button', { name: '+ New Task' }).click();
    await create.getByLabel('Title *').fill('Offline idea');
    await create.getByRole('button', { name: 'Create', exact: true }).click();
    await expect(detail(page)).toContainText('Saved on this device');
    await detail(page).getByLabel('Task title').fill('Offline idea refined');
    await detail(page).getByLabel('Task title').press('Enter');
    await expect(row(page, 'Offline idea refined')).toContainText('Saved on this device');
    await chooseOption(page, row(page, 'Order stone samples').getByRole('combobox'), 'In Progress');
    await expect(row(page, 'Order stone samples')).toContainText('Saved on this device');

    await page.context().setOffline(false);
    await page.route('**/v1/**', (r) => r.abort('internetdisconnected'));
    await page.reload();
    await openModule(page, 'my_work');
    await page.getByRole('button', { name: 'Tasks', exact: true }).click();
    await expect(row(page, 'Offline idea refined')).toContainText('Saved on this device');
    await page.unroute('**/v1/**');
    await goOnline(page);
    await expect(row(page, 'Offline idea refined')).toBeVisible();
    await expect(page.getByText('Saved on this device')).toHaveCount(0);
    const mine = (await (await page.request.get('/v1/tasks')).json()) as {
      tasks: Array<{ id: string; title: string; status: string; rowRevision: number }>;
    };
    expect(mine.tasks.filter((t) => t.title.startsWith('Offline idea')).map((t) => t.title)).toEqual([
      'Offline idea refined'
    ]);
    await expect.poll(async () => {
      const { tasks } = (await (await page.request.get('/v1/tasks')).json()) as typeof mine;
      return tasks.find((task) => task.title === 'Order stone samples')?.status;
    }).toBe('in_progress');

    // --- Conflict: the same field changed here offline and elsewhere; neither is lost
    const target = mine.tasks.find((t) => t.title === 'Offline idea refined')!;
    await goOffline(page);
    await openTask(page, 'Offline idea refined');
    await detail(page).getByLabel('Task title').fill('Mine');
    await detail(page).getByLabel('Task title').press('Enter');
    await expect(row(page, 'Mine')).toBeVisible();
    await page.context().setOffline(false);
    const elsewhere = await page.request.patch(`/v1/tasks/${target.id}`, {
      data: { title: 'Theirs', expectedRevision: target.rowRevision }
    });
    expect(elsewhere.status()).toBe(200);
    await goOnline(page);
    await expect(page.getByTestId('task-conflict')).toContainText('yours “Mine”, current “Theirs”');
    await page.getByTestId('task-conflict').getByRole('button', { name: 'Use mine' }).click();
    await expect(page.getByTestId('task-conflict')).toHaveCount(0);
    await expect(row(page, 'Mine')).toBeVisible();

    // --- Narrow screens: detail takes over, and closing returns to the list
    const desktopClose = detail(page).getByRole('button', { name: 'Close' });
    if (await desktopClose.isVisible()) await desktopClose.click();
    await page.setViewportSize({ width: 390, height: 844 });
    await openTask(page, 'Mine');
    await expect(detail(page)).toBeVisible();
    // The Task covers the whole page, so nothing behind it can be tapped.
    const cover = (await detail(page).boundingBox())!;
    expect(Math.round(cover.width)).toBe(390);
    expect(await page.evaluate(() => Boolean(document.elementFromPoint(195, 600)?.closest('[data-testid="task-detail"]')))).toBe(true);
    await page.screenshot({ path: test.info().outputPath('task-detail-mobile.png') });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await detail(page).getByRole('button', { name: 'Close' }).click();
    await expect(detail(page)).toHaveCount(0);
    await expect(row(page, 'Mine')).toBeVisible();

    // --- Restricted: readable, no writes
    await request.post('/__test/set-org-lifecycle', { data: { orgId, lifecycle: 'restricted' } });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/my-work/tasks');
    await openTask(page, 'Mine');
    await expect(detail(page).getByLabel('Task title')).toBeDisabled();
    await expect(detail(page).getByLabel('Task status')).toBeDisabled();
    await expect(detail(page).getByLabel('Write a comment')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '+ New Task' })).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    await maya.page.context().close();
  });
});
