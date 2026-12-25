import crypto from 'node:crypto';
import { expect, test } from '@playwright/test';
import { openTab, openModule, openProject, post, startOwner, chooseOption, openSelectOptions } from './adaptive-ui-helpers';

test('Universal shortcuts work from any screen and use the real actions', async ({ page, request }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await startOwner(page, request, 'keys@shortcuts.test', 'Kim Keys', 'Keys Studio');
  const { projectId } = await post<{ projectId: string }>(page, '/v1/projects', { name: 'Dock Hall', idempotencyKey: crypto.randomUUID() });
  await post(page, '/v1/tasks', { title: 'Check drainage', projectId });
  await page.reload();
  const blur = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  // Navigation from Home, which has no sidebar or tabs.
  await expect(page.getByTestId('home-workspace')).toBeVisible();
  await blur();
  await page.keyboard.press('Alt+Shift+4');
  await expect(page.getByTestId('visual-boards-home')).toBeVisible();
  await page.keyboard.press('Alt+Shift+0');
  await expect(page.getByTestId('chat-workspace')).toBeVisible();
  await page.keyboard.press('Alt+Shift+1');
  await expect(page.getByTestId('home-workspace')).toBeVisible();

  // Creation from a screen that is not Tasks opens the normal Task form.
  await openModule(page, 'library');
  await blur();
  await page.keyboard.press('Alt+Shift+T');
  await expect(page.getByRole('dialog', { name: 'New Task' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Inside a Project: Files, section switching and Ctrl/Cmd+K reaching the Project's own search.
  await openProject(page, projectId);
  await openTab(page, 'notes');
  await blur();
  await page.keyboard.press('Alt+Shift+W');
  await expect(page.locator('button[aria-current="page"]').filter({ hasText: /^Files$/ })).toBeVisible();
  await page.keyboard.press('Alt+PageDown');
  await expect(page.locator('button[aria-current="page"]').filter({ hasText: /^Overview$/ })).toBeVisible();
  await page.keyboard.press('Alt+PageUp');
  await expect(page.locator('button[aria-current="page"]').filter({ hasText: /^Files$/ })).toBeVisible();
  await page.keyboard.press('Control+K');
  await expect(page.getByTestId('ai-search-window').getByRole('textbox', { name: 'Ask or search workspace' })).toBeFocused();
  await expect(page.getByTestId('ask-search-conversation')).toContainText(/about .+ only/);
  await page.keyboard.press('Escape');

  // Delete on a focused Task moves it to Trash at once, because Undo brings it straight back (UX-122).
  await openTab(page, 'project_tasks');
  const row = page.getByTestId('task-row').filter({ hasText: 'Check drainage' });
  await row.focus();
  await page.keyboard.press('Delete');
  await expect(row).toHaveCount(0);
  await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
  await expect(row).toBeVisible();

  // Pin the focused Project row, then open Notifications.
  await openModule(page, 'projects');
  await page.getByTestId(`project-row-${projectId}`).focus();
  await page.keyboard.press('Alt+Shift+D');
  await expect(page.getByTestId('sidebar-pin-section')).toContainText('Dock Hall');
  await blur();
  await page.keyboard.press('Alt+Shift+O');
  await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeVisible();
  await page.keyboard.press('Escape');

  // ? opens the shortcut list with its search focused; a taken key names its command.
  await blur();
  await page.keyboard.press('Shift+Slash');
  const list = page.getByTestId('shortcut-preferences');
  await expect(page.getByRole('searchbox', { name: 'Search shortcuts' })).toBeFocused();
  await page.getByRole('searchbox', { name: 'Search shortcuts' }).fill('files');
  await expect(list.getByText('Go to Files of the Project')).toBeVisible();
  await expect(list.getByText('Go to Chat', { exact: true })).toHaveCount(0);
  // The key list names the command that already uses a key.
  await list.getByLabel('Go to Files of the Project').click();
  await expect(openSelectOptions(page).filter({ hasText: 'Alt+Shift+K (used by Go to Projects)' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  // Turning a shortcut off stops it at once.
  await chooseOption(page, list.getByLabel('Go to Files of the Project'), 'Disabled');
  await openProject(page, projectId);
  await openTab(page, 'notes');
  await blur();
  await page.keyboard.press('Alt+Shift+W');
  await expect(page.getByTestId('page-nav').locator('[aria-current="page"]')).toHaveText('Notes');
});
