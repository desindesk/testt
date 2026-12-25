import crypto from 'node:crypto';
import { expect, type APIRequestContext, type Locator, type Page, type TestInfo } from '@playwright/test';
import { theme } from 'antd';
import { LIGHT_ANTD_COLOR_TOKENS } from '../../packages/ui/src/design-system/colorFoundation';

/** A colour as the browser reports it in computed style: rgb(r, g, b) or rgba(r, g, b, a). */
export function cssColour(colour: string): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(colour);
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
  }
  const parts = /^rgba?\(([^)]+)\)$/.exec(colour)?.[1]?.split(',').map((part) => part.trim());
  if (!parts) throw new Error(`Unsupported colour ${colour}`);
  return parts.length === 4 && parts[3] !== '1' ? `rgba(${parts.join(', ')})` : `rgb(${parts.slice(0, 3).join(', ')})`;
}

// Expected colours are resolved from the approved Color Foundation, exactly as the app resolves them.
const LIGHT = theme.getDesignToken({ algorithm: theme.defaultAlgorithm, token: LIGHT_ANTD_COLOR_TOKENS });
const DARK = theme.getDesignToken({ algorithm: theme.darkAlgorithm });
export const TEXT = cssColour(LIGHT.colorText);
export const TEXT_SECONDARY = cssColour(LIGHT.colorTextSecondary);
export const DARK_PRIMARY_BG = cssColour(DARK.colorPrimaryBg);
export const DARK_TEXT = cssColour(DARK.colorText);
export const SELECTED_BG = cssColour(LIGHT.colorPrimaryBg);
export const PRIMARY = cssColour(LIGHT.colorPrimary);
export const PRIMARY_TEXT = cssColour(LIGHT.colorPrimaryText);
export const CLEAR = 'rgba(0, 0, 0, 0)';
export const LONG_NAME = 'Alexandria Montgomery-Featherstonehaugh de la Cruz Villanueva';
export const LONG_STAGE = 'Issued for coordination with structural, acoustic and facade consultants before tender'.slice(0, 79);

export const shot = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });

export async function persona(request: APIRequestContext, email: string, name: string) {
  await request.post('/__test/set-oauth-persona', {
    data: { sub: `google-oauth2|${email}`, email, emailVerified: true, name }
  });
}

/** Someone new who used Sign in instead of Sign up is told about the terms after it. */
export async function acceptTerms(page: Page) {
  await page.getByTestId('terms-accept-btn').click();
}

export async function startOwner(page: Page, request: APIRequestContext, email: string, name: string, org: string) {
  await persona(request, email, name);
  await page.goto('/');
  await page.getByTestId('entry-tab-signup').click();
  await page.getByTestId('auth-provider-google').click();
  await page.getByLabel('What is your studio called?').fill(org);
  await page.getByTestId('create-org-submit').click();
  await expect(page.getByTestId('home-workspace')).toBeVisible();
}

export async function post<T>(page: Page, url: string, data: unknown): Promise<T> {
  const res = await page.request.post(url, { data });
  expect(res.ok(), `${url}: ${res.status()}`).toBe(true);
  return (await res.json()) as T;
}

/** Projects start with a real folder, which only the desktop app can make, so browser tests create them through the API and open them. */
export async function createAndOpenProject(page: Page, name: string, place: { sectionId?: string; subsectionId?: string } = {}) {
  const { projectId } = await post<{ projectId: string }>(page, '/v1/projects', { name, idempotencyKey: crypto.randomUUID(), ...place });
  await page.reload();
  await openProject(page, projectId);
  await expect(page.getByRole('heading', { name })).toBeVisible();
  return projectId;
}

/** The value an Ant Design Select shows for a labelled field. */
export const chosenIn = (scope: Page | Locator, label: string | RegExp) =>
  scope.locator('.ant-select').filter({ has: ('page' in scope ? scope.page() : scope).getByLabel(label) });

export async function seedProject(page: Page, name: string, files: string[]) {
  const { projectId } = await post<{ projectId: string }>(page, '/v1/projects', { name, idempotencyKey: crypto.randomUUID() });
  const { connectionId } = await post<{ connectionId: string }>(page, '/v1/sources', {
    providerKind: 'local_fs', displayName: 'StudioNAS', providerAccountRef: 'smb://nas/adaptive', deviceId: crypto.randomUUID()
  });
  const inclusions: string[] = [];
  for (const [i, file] of files.entries()) {
    const { physicalIdentityId } = await post<{ physicalIdentityId: string }>(page, '/v1/sources/identities', {
      providerKind: 'local_fs', osDeviceId: 'win-1', osInode: `${name}-${i}`, lastVerifiedName: file, isDirectory: false
    });
    const { inclusionId } = await post<{ inclusionId: string }>(page, '/v1/sources/inclusions', {
      connectionId, projectId, sectionScope: 'work_space', physicalIdentityId,
      isFolderRoot: false, relativePath: '', parentRelativePath: '', isDirectory: false
    });
    inclusions.push(inclusionId);
  }
  return { projectId, inclusions };
}

/** Opens a module from wherever the page is: the Home destination row, or the top navigation inside the workspace. */
export async function openModule(page: Page, id: 'my_work' | 'projects' | 'library' | 'people' | 'contacts' | 'org_settings') {
  const fromHome = page.getByTestId(`home-dest-${id}`);
  const fromTop = page.getByTestId(`global-nav-${id}`);
  await fromHome.or(page.getByTestId('global-nav-home')).first().waitFor({ state: 'attached' });
  if (await fromTop.isVisible()) return fromTop.click();
  // People, Contacts and Organisation Settings are under More (UX-113).
  if (await page.getByTestId('global-nav-more').isVisible()) { await page.getByTestId('global-nav-more').click(); return fromTop.click(); }
  if (!(await fromHome.isVisible())) await goHome(page);
  await fromHome.click();
}

type ProjectTab = 'work_space' | 'about' | 'notes' | 'documents' | 'project_tasks' | 'project_schedule' | 'project_meetings' | 'project_library' | 'team' | 'contacts';
/** Opens a page of the open Project: its tab, or its place under More (UX-115). */
export async function openTab(page: Page, id: ProjectTab) {
  await page.getByTestId('project-tabs-more').waitFor();
  // Notes and Documents are parts of Overview.
  if (id === 'notes' || id === 'documents') {
    await openTab(page, 'about');
    return page.getByTestId(`overview-${id}-view-all-btn`).click();
  }
  const tab = page.getByTestId(`project-tab-${id}`);
  if (await tab.isVisible()) return tab.click();
  await page.getByTestId('project-tabs-more').click();
  await page.getByTestId(`more-tab-${id}`).click();
}

/** Settings pages are in the menu at the side, not in tabs (UX-140). */
export const openSettings = (page: Page, id: 'info' | 'security' | 'preferences' | 'notifications' | 'shortcuts' | 'org-general' | 'org-connections' | 'org-billing' | 'org-management') =>
  page.getByTestId(`settings-${id}`).click();

/** On phones the sidebar is a drawer behind Menu. Just after a resize it may still be on its way out, so look again until it holds. */
async function clickSidebar(page: Page, testId: string) {
  const item = page.getByTestId(testId);
  await expect(async () => {
    if (!(await item.isVisible())) await page.getByRole('button', { name: 'Toggle workspace navigation' }).click({ timeout: 2_000 });
    await item.click({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/** Opens a Workspace sidebar section, going into the workspace first when on Home and opening the phone drawer when needed. */
export async function openSidebar(page: Page, id: 'boards' | 'tasks' | 'schedule' | 'meetings') {
  await page.getByTestId('home-workspace').or(page.getByTestId(`sidebar-${id}`)).or(page.getByTestId('settings-back')).first().waitFor({ state: 'attached' });
  if (await page.getByTestId('home-workspace').isVisible()) await page.getByTestId('home-dest-my_work').click();
  // Settings and Help show their own menu instead of the sidebar (UX-114).
  else if (await page.getByTestId('settings-back').isVisible()) await page.getByTestId('global-nav-my_work').click();
  await page.getByTestId(`sidebar-${id}`).waitFor({ state: 'attached' });
  await clickSidebar(page, `sidebar-${id}`);
}

/** Home has no header, so the account menu, Notifications and Help are reached from a page of the workspace. */
export async function enterWorkspace(page: Page) {
  await page.getByTestId('home-workspace').or(page.getByTestId('global-nav-home')).first().waitFor({ state: 'attached' });
  if (await page.getByTestId('home-workspace').isVisible()) await page.getByTestId('home-dest-my_work').click();
  await page.getByTestId('global-nav-home').waitFor({ state: 'attached' });
}

/** Back to the standalone Home from wherever the page is. */
export async function goHome(page: Page) {
  await page.getByTestId('home-workspace').or(page.getByTestId('global-nav-home')).first().waitFor({ state: 'attached' });
  // The AI & Search window lies over Home, so Home cannot be used before it is closed.
  if (await page.getByTestId('ai-search-window').isVisible()) await page.getByTestId('ai-close').click();
  if (await page.getByTestId('home-workspace').isVisible()) return;
  await page.getByTestId('global-nav-home').click();
  await page.getByTestId('home-workspace').waitFor();
}

/** Opens Chat from the workspace sidebar, going into the workspace first when on Home. */
export async function openChat(page: Page) {
  // Wait for the page to settle on Home or inside the workspace before deciding which way to go.
  await page.getByTestId('home-workspace').or(page.getByTestId('sidebar-chat')).or(page.getByTestId('settings-back')).first().waitFor({ state: 'attached' });
  if (await page.getByTestId('home-workspace').isVisible()) await page.getByTestId('home-dest-my_work').click();
  else if (await page.getByTestId('settings-back').isVisible()) await page.getByTestId('global-nav-my_work').click();
  await page.getByTestId('sidebar-chat').waitFor({ state: 'attached' });
  await clickSidebar(page, 'sidebar-chat');
}

export async function openProject(page: Page, projectId: string) {
  await openModule(page, 'projects');
  await page.getByTestId(`project-name-${projectId}`).click();
}

export const look = (el: Locator) => el.evaluate((node) => {
  const s = getComputedStyle(node);
  const r = node.getBoundingClientRect();
  const name = getComputedStyle(node.querySelector('.cw-user-name-label')!);
  return {
    border: s.borderTopColor, borderWidth: s.borderTopWidth, background: s.backgroundColor, radius: parseFloat(s.borderTopLeftRadius),
    nameColour: name.color, box: [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10)
  };
});

export async function insideViewport(page: Page, panel: Locator) {
  await expect.poll(async () => {
    const box = await panel.boundingBox();
    const view = page.viewportSize()!;
    return Boolean(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width && box.y + box.height <= view.height);
  }).toBe(true);
}

/** Finds page overflow, controls pushed off-screen outside a scroll area, and overlapping header controls. */
export const scanLayout = (page: Page) => page.evaluate(() => {
  const view = document.documentElement.clientWidth;
  const scrolls = (el: Element) => {
    // Ant Design Tabs moves tabs that do not fit behind its own visible "more" menu, which lists every one of them.
    const tabs = el.closest('.ant-tabs-nav');
    const more = tabs?.querySelector('.ant-tabs-nav-operations:not(.ant-tabs-nav-operations-hidden) .ant-tabs-nav-more');
    if (el.closest('.ant-tabs-nav-wrap') && more && more.getBoundingClientRect().right <= view + 1) return true;
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true;
    }
    return false;
  };
  const label = (el: Element) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40);
  const unreachable = [...document.querySelectorAll('button, a[href], input, select, textarea, [role="tab"]')].filter((el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0' &&
      (r.right > view + 1 || r.left < -1) && !scrolls(el);
  }).map(label);
  const header = [...document.querySelectorAll('.cw-shell-header button, .cw-product-brand')]
    .filter((el) => !el.closest('nav') && el.getBoundingClientRect().width > 0);
  const overlaps: string[] = [];
  header.forEach((a, i) => header.slice(i + 1).forEach((b) => {
    const x = a.getBoundingClientRect();
    const y = b.getBoundingClientRect();
    if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) overlaps.push(`${label(a)} / ${label(b)}`);
  }));
  return { pageOverflow: document.documentElement.scrollWidth - view, unreachable: [...new Set(unreachable)].slice(0, 6), overlaps };
});

/** The open Ant Design Select dropdown's options. */
export const openSelectOptions = (page: Page) =>
  page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option');

/** Opens an Ant Design Select (the combobox, its label or its wrapper) and picks an option by its visible label. */
export async function chooseOption(page: Page, select: Locator, label: string | RegExp) {
  const combobox = (await select.getAttribute('role')) === 'combobox' ? select : select.getByRole('combobox').first();
  await combobox.click();
  const exact = typeof label === 'string' ? new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) : label;
  const option = openSelectOptions(page).filter({ hasText: exact }).first();
  await openSelectOptions(page).first().waitFor();
  // A long list draws only what is in view, so scroll until the option exists.
  for (let step = 0; step < 60 && !(await option.count()); step += 1) {
    await openSelectOptions(page).last().hover();
    await page.mouse.wheel(0, step === 0 ? -20_000 : 200);
    await page.waitForTimeout(50);
  }
  await option.click();
  await expect(openSelectOptions(page)).toHaveCount(0);
}
