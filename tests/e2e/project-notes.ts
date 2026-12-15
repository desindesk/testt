import { expect, type Locator, type Page } from '@playwright/test';

export function noteRow(page: Page, title: string): Locator {
  return page.locator('[data-testid^="overview-note-row-"]').filter({ hasText: title });
}

/** Reopens a Note from Overview to prove the stored copy holds the content, then returns to Overview. */
export async function expectStoredNote(page: Page, title: string, content: string): Promise<void> {
  await noteRow(page, title).click();
  await expect(page.getByTestId('note-title-input')).toHaveValue(title);
  await expect(page.getByTestId('note-content-editor')).toHaveText(content);
  await page.getByTestId('back-to-notes-btn').click();
}

/** Writes a Note through the autosaving Overview editor and waits for the expected save state. */
export async function writeNote(
  page: Page,
  title: string,
  content: string,
  savedAs: 'Saved locally' | 'Saved'
): Promise<void> {
  await page.getByTestId('overview-new-note-btn').click();
  await page.getByTestId('note-title-input').fill(title);
  await page.getByTestId('note-content-editor').fill(content);
  await expect(page.getByTestId('note-save-status')).toHaveText(savedAs);
  await page.getByTestId('back-to-notes-btn').click();
  await expectStoredNote(page, title, content);
}
