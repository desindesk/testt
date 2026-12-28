import { expect, test, type Page } from '@playwright/test';
import { chooseOption, openModule, persona, post } from './adaptive-ui-helpers';
import path from 'node:path';

test('copies an invitation and joins the existing studio in an isolated browser session', async ({ page: owner, browser, request }, info) => {
  test.setTimeout(90_000);
  const evidence = process.env.CWOS_LAN_EVIDENCE;
  const capture = async (page: Page, label: string) => {
    if (!evidence) return;
    await page.screenshot({ path: path.join(evidence, label + '.png') });
  };
  const email = 'employee@office-invite.test';
  const baseURL = info.project.use.baseURL!;
  await owner.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await owner.goto('/');
  await capture(owner, '01-owner-sign-in');
  await persona(request, 'owner@office-invite.test', 'Office Owner');
  await owner.getByTestId('entry-tab-signup').click();
  await owner.getByTestId('auth-provider-google').click();
  await owner.getByLabel('What is your studio called?').fill('Ridgeway Office');
  await capture(owner, '02-create-organisation');
  await owner.getByTestId('create-org-submit').click();
  await expect(owner.getByTestId('home-workspace')).toBeVisible();

  await openModule(owner, 'people');
  await capture(owner, '03-people');
  await owner.getByTestId('manage-members-btn').click();
  await owner.getByTestId('open-invite-member-btn').click();
  await owner.getByLabel(/Work or Studio Email/i).fill(email);
  await capture(owner, '04-invite-member');
  await owner.getByTestId('copy-invitation-link').click();
  await expect(owner.getByText('Invitation link copied.')).toBeVisible();
  await capture(owner, '05-copy-confirmation');
  const link = await owner.evaluate(() => navigator.clipboard.readText());
  expect(new URL(link).origin === baseURL).toBe(true);
  expect(new URL(link).hash.startsWith('#invite=cwos_inv_')).toBe(true);
  await owner.getByRole('tab', { name: 'Invitations' }).click();
  await expect(owner.getByText(email)).toBeVisible();
  await capture(owner, '06-invitations');

  const employeeContext = await browser.newContext({ baseURL });
  try {
    const employee = await employeeContext.newPage();
    await employee.goto(link);
    await expect(employee.getByRole('heading', { name: 'You are invited' })).toBeVisible();
    await employee.reload();
    await expect(employee.getByTestId('invite-signup-btn')).toBeVisible();
    await capture(employee, '07-employee-invitation');
    await employee.getByTestId('invite-signup-btn').click();
    await capture(employee, '08-employee-registration');
    await persona(request, email, 'Office Employee');
    await employee.getByTestId('auth-provider-google').click();
    await expect(employee.getByRole('heading', { name: 'Join Ridgeway Office' })).toBeVisible();
    await capture(employee, '09-invitation-acceptance');
    await employee.getByTestId('accept-invitation-btn').click();
    await expect(employee.getByTestId('home-workspace')).toBeVisible();
    await expect(employee.getByLabel('What is your studio called?')).toHaveCount(0);
    await capture(employee, '10-employee-home');

    const { activeOrganisation } = await (await owner.request.get('/v1/orgs/current')).json();
    const { orgId } = activeOrganisation;
    const { members } = await (await owner.request.get('/v1/people/members')).json();
    const employeeMember = members.find((member: { displayName: string }) => member.displayName === 'Office Employee');
    expect(employeeMember).toBeTruthy();
    const { projectId } = await post<{ projectId: string }>(owner, '/v1/projects', {
      name: 'Ridgeway Renovation', idempotencyKey: crypto.randomUUID()
    });
    expect((await employee.request.get(`/v1/projects/${projectId}`)).ok()).toBe(false);
    const grant = await owner.request.put(`/v1/projects/${projectId}/direct-grants/${employeeMember.membershipId}`, { data: { level: 'edit' } });
    expect(grant.ok()).toBe(true);
    await employee.goto(`/projects/${projectId}/work-space`);
    await expect(employee.getByRole('heading', { name: 'Project Files' })).toBeVisible();
    await capture(employee, '11-shared-project-workspace');
    const title = 'Review the floor plan';
    const task = await post<{ id: string }>(owner, `/v1/projects/${projectId}/tasks`, {
      title, assigneeMembershipIds: [employeeMember.membershipId], idempotencyKey: crypto.randomUUID()
    });
    await owner.goto(`/projects/${projectId}/tasks`);
    await employee.goto('/my-work/tasks');
    const row = (page: Page) => page.getByTestId('task-row').filter({ hasText: title });
    await expect(row(owner)).toBeVisible();
    await expect(row(employee)).toBeVisible();
    await capture(employee, '16-employee-assigned-task');
    await chooseOption(employee, row(employee).getByRole('combobox'), 'Done');
    await expect(row(employee)).toHaveCount(0);
    await capture(employee, '17-employee-completed-task');
    await expect(row(owner)).toHaveCount(0, { timeout: 18000 });
    const detail = await (await owner.request.get(`/v1/tasks/${task.id}`)).json();
    expect(detail.task.status).toBe('completed');
    await capture(owner, '18-owner-task-list-updated');

    await employeeContext.setOffline(true);
    await employee.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(employee.getByTestId('global-offline-indicator')).toHaveText('Offline');
    await capture(employee, '19-employee-offline');
    await employeeContext.setOffline(false);
    await employee.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(employee.getByTestId('global-offline-indicator')).toHaveCount(0);
    await capture(employee, '20-employee-reconnected');

    await openModule(owner, 'people');
    await expect(owner.getByText('Office Employee', { exact: true }).first()).toBeVisible();
    await capture(owner, '12-owner-employee-member-list');
    expect((await employee.request.get('/v1/orgs/current')).ok()).toBe(true);
    expect((await owner.request.get('/v1/orgs/current')).ok()).toBe(true);
    expect(orgId).toBeTruthy();
  } finally {
    await employeeContext.close();
  }
});
