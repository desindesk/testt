import crypto from 'node:crypto';
import { expect, test } from '@playwright/test';
import { post } from './adaptive-ui-helpers';
import { explorerStudio } from './explorer-seed';

test('Progress of a file and status of a Task change on a Board card, with Undo and without overwriting someone else', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const s = await explorerStudio(page, request, 'mira.boards@explorer.test');
  const file = s.items['01 Drawings/Floor Plans/Ground floor.dwg']!;
  const { task } = await post<{ task: { id: string } }>(page, '/v1/tasks', { title: 'Send the plan', projectId: s.projectId, idempotencyKey: crypto.randomUUID() });
  const { board } = await post<{ board: { id: string } }>(page, '/v1/boards', { name: 'Review', layout: 'stacked' });
  const card = async (sourceTargetKind: string, sourceTargetId: string, label: string, x: number) =>
    (await post<{ id: string }>(page, `/v1/visual-boards/${board.id}/items`, { kind: 'cwos_record', x, y: 60, width: 260, sourceTargetKind, sourceTargetId, sourceProjectId: s.projectId, payload: { label } })).id;
  await card('work_space_file', file, 'Ground floor.dwg', 40);
  await card('task', task.id, 'Send the plan', 340);
  await card('project', s.projectId, 'Hill View Villa', 640);
  const progress = async () => (await (await page.request.get(`/v1/sources/projects/${s.projectId}/work-space`)).json() as { entries: Array<{ primaryInclusionId: string; contextMetadata: { progress: string } }> })
    .entries.find((one) => one.primaryInclusionId === file)!.contextMetadata.progress;

  await page.goto(`/my-work/boards/${board.id}`);
  const ofFile = page.getByRole('combobox', { name: 'Progress of Ground floor.dwg' }), ofTask = page.getByRole('combobox', { name: 'Status of Send the plan' });
  const box = (label: string) => page.locator('.cw-board-progress').filter({ has: page.getByRole('combobox', { name: label }) });
  await expect(box('Progress of Ground floor.dwg')).toContainText('In Progress');
  await expect(box('Status of Send the plan')).toContainText('Not Started');
  await expect(page.locator('.cw-board-progress')).toHaveCount(2);

  await ofFile.click();
  await page.locator('.ant-select-item-option').filter({ hasText: 'Nearly Complete' }).click();
  await expect(page.getByTestId('toast')).toContainText('Ground floor.dwg is updated');
  await expect(box('Progress of Ground floor.dwg')).toContainText('Nearly Complete');
  expect(await progress()).toBe('Nearly Complete');
  await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('toast')).toContainText('is as before');
  expect(await progress()).toBe('In Progress');

  // By keyboard, and the card stays where it is.
  await ofTask.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(box('Status of Send the plan')).toContainText('In Progress');
  expect((await (await page.request.get(`/v1/tasks/${task.id}`)).json() as { task: { status: string } }).task.status).toBe('in_progress');

  // The list of the Task closes before the next one opens, so only one is on the screen.
  await expect(page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')).toHaveCount(0);
  // Changed on another page in the meantime: the newer value stays and shows.
  expect((await page.request.patch(`/v1/sources/inclusions/${file}/metadata`, { data: { progress: 'Complete' } })).status()).toBe(200);
  await ofFile.click();
  await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').filter({ hasText: 'Not Started' }).click();
  await expect(page.getByTestId('toast')).toContainText('Someone else changed Ground floor.dwg');
  await expect(box('Progress of Ground floor.dwg')).toContainText('Complete');
  expect(await progress()).toBe('Complete');

  await page.reload();
  await expect(box('Status of Send the plan')).toContainText('In Progress');
  expect(errors).toEqual([]);
});
