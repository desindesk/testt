import crypto from 'node:crypto';
import { expect, type APIRequestContext, type Locator, type Page, type TestInfo } from '@playwright/test';

export const CARBON = 'rgb(24, 33, 55)';
export const LAVENDER = 'rgb(242, 240, 249)';
export const INDIGO = 'rgb(80, 70, 200)';
export const CLEAR = 'rgba(0, 0, 0, 0)';
export const LONG_NAME = 'Alexandria Montgomery-Featherstonehaugh de la Cruz Villanueva';
export const LONG_STAGE = 'Issued for coordination with structural, acoustic and facade consultants before tender'.slice(0, 79);

export const shot = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });

export async function persona(request: APIRequestContext, email: string, name: string) {
  await request.post('/__test/set-oauth-persona', {
    data: { sub: `google-oauth2|${email}`, email, emailVerified: true, name }
  });
}

export async function startOwner(page: Page, request: APIRequestContext, email: string, name: string, org: string) {
  await persona(request, email, name);
  await page.goto('/');
  await page.getByTestId('entry-tab-signup').click();
  await page.getByTestId('signup-terms-checkbox').check();
  await page.getByTestId('auth-provider-google').click();
  await page.getByLabel(/Organisation name/i).fill(org);
  await page.getByTestId('create-org-submit').click();
  await expect(page.getByTestId('home-workspace')).toBeVisible();
}

export async function post<T>(page: Page, url: string, data: unknown): Promise<T> {
  const res = await page.request.post(url, { data });
  expect(res.ok(), `${url}: ${res.status()}`).toBe(true);
  return (await res.json()) as T;
}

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

export async function openProject(page: Page, projectId: string) {
  await page.getByTestId('global-nav-projects').click();
  await page.getByTestId(`project-row-${projectId}`).click();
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
