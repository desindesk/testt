import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SAMPLE_ORG_SVG_LOGO = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="176" height="48" viewBox="0 0 176 48"><rect x="1" y="1" width="174" height="46" rx="10" fill="#F4F5FA"/><rect x="8" y="8" width="32" height="32" rx="8" fill="#182137"/><circle cx="24" cy="24" r="7" fill="#5046C8"/><text x="52" y="30" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="600" fill="#182137">Meridian Studio</text></svg>'
)}`;

const SCREENSHOT_DIR = path.resolve(__dirname, '../../screenshots/final-home');

test.describe('Final Approved Home Screen — Visual, Functional & Accessibility Verification', () => {
  test('verifies exact Home reference geometry, states, Pin conditional visibility, Ask/Search, Light/Dark, and captures all 10 screenshots', async ({
    page,
    request
  }) => {
    test.setTimeout(120_000);
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1200, height: 740 });

    // 1. Register Owner -> Verify -> Create Org -> lands directly on Home inside shell
    await page.goto('/');
    await page.getByTestId('entry-tab-signup').click();
    await page.getByLabel(/^Email/i).fill('final.home@studio.test');
    await page.locator('#cw-auth-password').fill('FinalHome#2026!');
    await page.getByTestId('signup-terms-checkbox').check();
    await page.getByTestId('auth-email-submit').click();

    await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
    const verRes = await request.get(
      '/__test/outbox-latest?topic=send_email_verification&recipient=final.home@studio.test'
    );
    const { verificationToken } = (await verRes.json()) as { verificationToken: string };
    await page.goto(`/?verify=${encodeURIComponent(verificationToken)}`);
    await page.getByLabel(/Organisation name/i).fill('Testing');
    await page.getByTestId('create-org-submit').click();

    // Verify text-only Creative Work OS branding before and after Profile update
    await expect(page.getByTestId('global-product-name')).toHaveText('Creative Work OS');
    await expect(page.locator('.cw-header-left img, .cw-header-left svg')).toHaveCount(0);

    // Update display name so greeting uses real authenticated display name
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Profile' }).click();
    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel(/Name/i).fill('Udhayakumar');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.cw-user-name-label')).toContainText('Udhayakumar');

    // Return to Home (zero org logo initially -> logo area omitted completely)
    await page.getByTestId('global-nav-home').click();
    await expect(page.getByTestId('home-org-logo-wrap')).toHaveCount(0);
    await expect(page.getByTestId('home-date')).toBeVisible();
    await expect(page.getByTestId('home-greeting')).toContainText(/^Good (morning|afternoon|evening), Udhayakumar\.$/);

    // Seed 1 unread notification so header badge renders cleanly
    const orgJson = (await (await page.request.get('/v1/orgs/current')).json()) as {
      activeOrganisation: { orgId: string };
    };
    const orgId = orgJson.activeOrganisation.orgId;
    await request.post('/__test/seed-notification', {
      data: {
        orgId,
        recipientEmail: 'final.home@studio.test',
        title: 'Home verification alert',
        body: 'Unread notification count check.'
      }
    });
    await page.reload();
    await expect(page.getByTestId('global-notifications-badge')).toHaveText('1');

    // Check Header navigation order & active Indigo treatment
    const navButtons = page.getByRole('navigation', { name: 'Primary' }).getByRole('button');
    await expect(navButtons).toHaveText([
      'Home',
      'My Work',
      'Projects',
      'Chat',
      'Library',
      'People',
      'Contacts',
      'Organisation Settings'
    ]);
    await expect(page.getByTestId('global-nav-home')).toHaveAttribute('aria-current', 'page');

    // Check Sidebar order & Pin absent initially
    await expect(page.locator('[aria-label="My Work sections"] [data-testid^="sidebar-"]')).toHaveText([
      'My Projects',
      'Boards',
      'Tasks',
      'Schedule',
      'Meetings'
    ]);
    await expect(page.getByTestId('sidebar-pin-section')).toHaveCount(0);

    // Verify no widgets, no Customise Home, no Mail Inbox, no Integrations, no SpectralEdge
    const forbiddenTexts = ['Customise Home', 'Add Widget', 'Mail Inbox', 'Integrations', 'Welcome back'];
    for (const label of forbiddenTexts) {
      await expect(page.getByText(label, { exact: false })).toHaveCount(0);
    }
    await expect(page.locator('.cw-spectral-edge')).toHaveCount(0);

    // Verify exact layout proportions at 1200x740
    const metricsExpanded = await page.evaluate(() => {
      const header = document.querySelector('.cw-shell-header')!.getBoundingClientRect();
      const sidebar = document.querySelector('.cw-sidebar')!.getBoundingClientRect();
      const main = document.querySelector('.cw-main-workspace--home')!.getBoundingClientRect();
      const composer = document.querySelector('[data-testid="ask-search-composer-home"]')!.getBoundingClientRect();
      const sendBtn = document.querySelector('[data-testid="ask-search-send-btn"]')!;
      const sendCs = getComputedStyle(sendBtn);
      const sendBox = sendBtn.getBoundingClientRect();
      const sendIcon = sendBtn.querySelector('.anticon-send');
      const arrowRightCount = sendBtn.querySelectorAll('.anticon-arrow-right').length;
      const activeNav = getComputedStyle(document.querySelector('[data-testid="global-nav-home"]')!);
      const mainCenter = main.left + main.width / 2;
      const composerCenter = composer.left + composer.width / 2;
      return {
        headerHeight: Math.round(header.height),
        sidebarWidth: Math.round(sidebar.width),
        sidebarBg: getComputedStyle(document.querySelector('.cw-sidebar')!).backgroundColor,
        mainBg: getComputedStyle(document.querySelector('.cw-home-stage')!).backgroundColor,
        composerWidth: Math.round(composer.width),
        composerHeight: Math.round(composer.height),
        composerBorderRadius: getComputedStyle(document.querySelector('[data-testid="ask-search-composer-home"]')!).borderRadius,
        centerDeltaPx: Math.abs(mainCenter - composerCenter),
        sendWidth: Math.round(sendBox.width),
        sendHeight: Math.round(sendBox.height),
        sendRadius: sendCs.borderRadius,
        sendDisabledBg: sendCs.backgroundColor,
        sendDisabledColor: sendCs.color,
        hasSendOutlined: Boolean(sendIcon),
        sendIconFontSize: sendIcon ? getComputedStyle(sendIcon).fontSize : null,
        arrowRightCount,
        activeNavBg: activeNav.backgroundColor,
        activeNavColor: activeNav.color,
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 2
      };
    });

    expect(metricsExpanded.headerHeight).toBe(58);
    expect(metricsExpanded.sidebarWidth).toBe(220);
    expect(metricsExpanded.sidebarBg).toBe('rgb(250, 250, 252)');
    expect(metricsExpanded.mainBg).toBe('rgb(255, 255, 255)');
    expect(metricsExpanded.composerWidth).toBe(730);
    expect(metricsExpanded.composerHeight).toBe(64);
    expect(metricsExpanded.composerBorderRadius).toBe('11px');
    expect(metricsExpanded.centerDeltaPx).toBeLessThanOrEqual(2);
    expect(metricsExpanded.sendWidth).toBe(36);
    expect(metricsExpanded.sendHeight).toBe(36);
    expect(metricsExpanded.sendDisabledBg).toBe('rgb(240, 241, 244)');
    expect(metricsExpanded.sendDisabledColor).toBe('rgb(162, 169, 184)');
    expect(metricsExpanded.hasSendOutlined).toBe(true);
    expect(metricsExpanded.sendIconFontSize).toBe('18px');
    expect(metricsExpanded.arrowRightCount).toBe(0);
    expect(metricsExpanded.activeNavBg).toBe('rgb(243, 242, 252)');
    expect(metricsExpanded.activeNavColor).toBe('rgb(80, 70, 200)');
    expect(metricsExpanded.overflowX).toBe(false);

    // Empty AI input & Pin absent screenshots (also light appearance baseline)
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-pin-absent.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-empty-ai-input.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-light-appearance.png') });

    // Seed Projects & Pin items -> Pin present + Final Home + Expanded sidebar screenshots
    const proj1Res = await page.request.post('/v1/projects', {
      data: { name: 'Residential Villa', idempotencyKey: crypto.randomUUID() }
    });
    const proj1Id = ((await proj1Res.json()) as { projectId: string }).projectId;
    const proj2Res = await page.request.post('/v1/projects', {
      data: { name: 'Working Drawings', idempotencyKey: crypto.randomUUID() }
    });
    const proj2Id = ((await proj2Res.json()) as { projectId: string }).projectId;

    await page.request.post('/v1/pins', {
      data: { targetKind: 'project', targetId: proj1Id, projectId: proj1Id, labelSnapshot: 'Residential Villa' }
    });
    await page.request.post('/v1/pins', {
      data: { targetKind: 'project', targetId: proj2Id, projectId: proj2Id, labelSnapshot: 'Working Drawings' }
    });

    await page.reload();
    await expect(page.getByTestId('sidebar-pin-section')).toBeVisible();
    await expect(page.getByTestId('pin-section-list')).toContainText('Residential Villa');
    await expect(page.getByTestId('pin-section-list')).toContainText('Working Drawings');

    // Upload Organisation logo via testing helper -> updates Home logo cleanly without appearing in header
    await request.post('/__test/update-org-identity', {
      data: {
        orgId,
        displayName: 'Testing',
        logoUrl: SAMPLE_ORG_SVG_LOGO
      }
    });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const homeOrgLogo = page.getByTestId('home-org-logo');
    await expect(homeOrgLogo).toBeVisible();
    const logoGeometry = await page.evaluate(() => {
      const main = document.querySelector('.cw-main-workspace--home')!.getBoundingClientRect();
      const logoEl = document.querySelector('[data-testid="home-org-logo"]') as HTMLImageElement;
      const logoRect = logoEl.getBoundingClientRect();
      const dateRect = document.querySelector('[data-testid="home-date"]')!.getBoundingClientRect();
      const cs = getComputedStyle(logoEl);
      return {
        centerDelta: Math.abs(main.left + main.width / 2 - (logoRect.left + logoRect.width / 2)),
        aboveDate: logoRect.bottom <= dateRect.top,
        width: logoRect.width,
        height: logoRect.height,
        objectFit: cs.objectFit,
        filter: cs.filter,
        headerHasLogo: document.querySelectorAll('.cw-header-left img, .cw-header-left svg').length
      };
    });
    expect(logoGeometry.centerDelta).toBeLessThanOrEqual(2);
    expect(logoGeometry.aboveDate).toBe(true);
    expect(logoGeometry.width).toBeLessThanOrEqual(220);
    expect(logoGeometry.height).toBeLessThanOrEqual(80);
    expect(logoGeometry.objectFit).toBe('contain');
    expect(logoGeometry.filter).toBe('none');
    expect(logoGeometry.headerHasLogo).toBe(0);

    await page.waitForTimeout(300);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-final-home.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-expanded-sidebar.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-pin-present.png') });

    // Collapse sidebar -> verify automatic re-centering & screenshot
    await page.getByTestId('sidebar-collapse-btn').click();
    await expect(page.getByLabel('My Work sidebar')).toBeHidden();
    await page.waitForTimeout(280);
    const collapsedCenterDelta = await page.evaluate(() => {
      const main = document.querySelector('.cw-main-workspace--home')!.getBoundingClientRect();
      const composer = document.querySelector('[data-testid="ask-search-composer-home"]')!.getBoundingClientRect();
      return Math.abs(main.left + main.width / 2 - (composer.left + composer.width / 2));
    });
    expect(collapsedCenterDelta).toBeLessThanOrEqual(2);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-collapsed-sidebar.png') });

    // Expand sidebar back
    await page.getByTestId('sidebar-expand-btn').click();
    await expect(page.getByLabel('My Work sidebar')).toBeVisible();
    await page.waitForTimeout(280);

    // Focused AI input screenshot
    const input = page.getByRole('search').getByRole('textbox');
    await input.focus();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-focused-ai-input.png') });

    // Whitespace-only keeps send disabled
    await input.fill('   ');
    await expect(page.getByTestId('ask-search-send-btn')).toBeDisabled();

    // Active AI input -> Ready state (#F0EAF8 / #7650A8), Hover (#E5D9F4), Pressed (#7650A8 / #FFFFFF)
    await input.fill('Find Residential Villa drawings');
    const sendBtn = page.getByTestId('ask-search-send-btn');
    await expect(sendBtn).toBeEnabled();
    await expect(sendBtn).toHaveCSS('background-color', 'rgb(240, 234, 248)');
    await expect(sendBtn).toHaveCSS('color', 'rgb(118, 80, 168)');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-active-ai-input.png') });

    await sendBtn.hover();
    await expect(sendBtn).toHaveCSS('background-color', 'rgb(229, 217, 244)');
    await expect(sendBtn).toHaveCSS('color', 'rgb(118, 80, 168)');

    // Verify pressed state (#7650A8 bg, #FFFFFF icon) while holding pointer down on send button
    const sendBox = await sendBtn.boundingBox();
    expect(sendBox).toBeTruthy();
    await page.mouse.move(sendBox!.x + sendBox!.width / 2, sendBox!.y + sendBox!.height / 2);
    await page.mouse.down();
    await expect(sendBtn).toHaveCSS('background-color', 'rgb(118, 80, 168)');
    await expect(sendBtn).toHaveCSS('color', 'rgb(255, 255, 255)');
    await page.mouse.up();

    // Verify Ask / Search submission opened conversation inside shell -> Back to Home restores minimal Home
    await expect(page.getByTestId('ask-search-conversation')).toBeVisible();
    await expect(page.getByLabel('My Work sidebar')).toBeVisible();
    await expect(page.getByTestId('global-nav-home')).toHaveAttribute('aria-current', 'page');

    await page.getByRole('button', { name: 'Back to Home' }).click();
    await expect(page.getByTestId('home-greeting')).toBeVisible();
    await expect(page.getByTestId('ask-search-conversation')).toHaveCount(0);

    // Part A: Refined Sidebar Selection Style verification across ALL items (My Projects, nested Project, Boards, Tasks, Schedule, Meetings, Pin)
    const readSidebarItemStyles = async (locator: ReturnType<typeof page.locator>) =>
      locator.evaluate((el) => {
        const cs = getComputedStyle(el);
        const iconEl = el.querySelector('.cw-sidebar-nav-icon');
        const beforeCs = getComputedStyle(el, '::before');
        return {
          bg: cs.backgroundColor,
          color: cs.color,
          iconColor: iconEl ? getComputedStyle(iconEl).color : null,
          fontWeight: cs.fontWeight,
          borderTopWidth: cs.borderTopWidth,
          boxShadow: cs.boxShadow,
          beforeContent: beforeCs.content
        };
      });

    // 1. Select My Projects directly -> #F2F0F9 bg, #5046C8 text & icon, regular weight 400, no line/border/shadow
    const sidebarMyProjectsBtn = page.getByTestId('sidebar-my_projects');
    const sidebarBoardsBtn = page.getByTestId('sidebar-boards');
    await sidebarMyProjectsBtn.click();
    await expect(sidebarMyProjectsBtn).toHaveAttribute('aria-current', 'page');
    await expect(sidebarMyProjectsBtn).toHaveCSS('background-color', 'rgb(242, 240, 249)');
    const myProjectsActive = await readSidebarItemStyles(sidebarMyProjectsBtn);
    expect(myProjectsActive.bg).toBe('rgb(242, 240, 249)');
    expect(myProjectsActive.color).toBe('rgb(80, 70, 200)');
    expect(myProjectsActive.iconColor).toBe('rgb(80, 70, 200)');
    expect(myProjectsActive.fontWeight).toBe('400');
    expect(myProjectsActive.borderTopWidth).toBe('0px');
    expect(myProjectsActive.boxShadow).toBe('none');
    expect(myProjectsActive.beforeContent).toBe('none');

    // Maintain selected #F2F0F9 appearance on hover; unselected item has #F0F1F4 hover & #182137/#646B78 text/icon
    await sidebarMyProjectsBtn.hover();
    await page.waitForTimeout(160);
    await expect(sidebarMyProjectsBtn).toHaveCSS('background-color', 'rgb(242, 240, 249)');

    const boardsNormal = await readSidebarItemStyles(sidebarBoardsBtn);
    expect(boardsNormal.bg).toBe('rgba(0, 0, 0, 0)');
    expect(boardsNormal.color).toBe('rgb(24, 33, 55)');
    expect(boardsNormal.iconColor).toBe('rgb(100, 107, 120)');
    expect(boardsNormal.fontWeight).toBe('400');
    await sidebarBoardsBtn.hover();
    await expect(sidebarBoardsBtn).toHaveCSS('background-color', 'rgb(240, 241, 244)');
    await page.mouse.move(0, 0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11a-sidebar-my-projects-selection.png') });

    // 2. Select nested Project item -> ONLY child is #F2F0F9 / #5046C8 / 400; parent My Projects stays neutral
    const sidebarVillaBtn = page
      .getByRole('navigation', { name: 'My Work sections' })
      .getByRole('button', { name: 'Residential Villa', exact: true });
    await sidebarVillaBtn.click();
    await expect(page.getByRole('heading', { name: 'Residential Villa' })).toBeVisible();
    await expect(sidebarVillaBtn).toHaveAttribute('aria-current', 'page');
    await expect(sidebarMyProjectsBtn).not.toHaveAttribute('aria-current', 'page');
    await expect(sidebarVillaBtn).toHaveCSS('background-color', 'rgb(242, 240, 249)');
    const villaStyles = await readSidebarItemStyles(sidebarVillaBtn);
    expect(villaStyles.bg).toBe('rgb(242, 240, 249)');
    expect(villaStyles.color).toBe('rgb(80, 70, 200)');
    expect(villaStyles.fontWeight).toBe('400');
    expect(villaStyles.beforeContent).toBe('none');
    const parentWhenChildActive = await readSidebarItemStyles(sidebarMyProjectsBtn);
    expect(parentWhenChildActive.bg).toBe('rgba(0, 0, 0, 0)');
    expect(parentWhenChildActive.color).toBe('rgb(24, 33, 55)');
    expect(parentWhenChildActive.iconColor).toBe('rgb(100, 107, 120)');
    await expect(page.locator('[data-testid="ask-search-send-btn"] .anticon-send')).toBeVisible();
    await page.mouse.move(0, 0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11-sidebar-project-selection.png') });

    // 3. Verify Boards, Tasks, Schedule, Meetings each receive exact #F2F0F9 / #5046C8 / 400 selection
    for (const secId of ['boards', 'tasks', 'schedule', 'meetings'] as const) {
      const btn = page.getByTestId(`sidebar-${secId}`);
      await btn.click();
      await page.mouse.move(0, 0);
      await expect(btn).toHaveAttribute('aria-current', 'page');
      await expect(btn).toHaveCSS('background-color', 'rgb(242, 240, 249)');
      const s = await readSidebarItemStyles(btn);
      expect(s.bg).toBe('rgb(242, 240, 249)');
      expect(s.color).toBe('rgb(80, 70, 200)');
      expect(s.iconColor).toBe('rgb(80, 70, 200)');
      expect(s.fontWeight).toBe('400');
      expect(s.beforeContent).toBe('none');
      if (secId === 'boards') {
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11b-sidebar-boards-selection.png') });
      }
    }

    // 4. Verify Pin item selection uses identical #F2F0F9 / #5046C8 / 400 styling without parent/child double highlight
    const pinVillaRow = page.getByTestId(`quick-access-item-${proj1Id}`);
    const pinVillaBtn = pinVillaRow.locator('.cw-sidebar-pin-btn');
    await pinVillaBtn.click();
    await page.mouse.move(0, 0);
    await expect(pinVillaBtn).toHaveAttribute('aria-current', 'page');
    await expect(pinVillaRow).toHaveAttribute('data-active', 'true');
    await expect(pinVillaRow).toHaveCSS('background-color', 'rgb(242, 240, 249)');
    await expect(sidebarVillaBtn).not.toHaveAttribute('aria-current', 'page');
    await expect(sidebarMyProjectsBtn).not.toHaveAttribute('aria-current', 'page');
    const pinStyles = await readSidebarItemStyles(pinVillaBtn);
    expect(pinStyles.color).toBe('rgb(80, 70, 200)');
    expect(pinStyles.iconColor).toBe('rgb(80, 70, 200)');
    expect(pinStyles.fontWeight).toBe('400');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11c-sidebar-pin-selection.png') });

    await sidebarVillaBtn.click();
    await expect(page.getByRole('heading', { name: 'Residential Villa' })).toBeVisible();

    // Part B: Project Dashboard cards have neutral borders (no coloured top accent lines) + SendOutlined composer
    await page.getByTestId('project-dashboard-button').click();
    await expect(page.locator('[data-testid="ask-search-composer-dashboard"] [data-testid="ask-search-send-btn"] .anticon-send')).toBeVisible();
    const dashBorders = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.cw-dash-section, .cw-metric-card.ant-card')];
      return cards.map((el) => {
        const cs = getComputedStyle(el);
        return {
          topWidth: cs.borderTopWidth,
          topColor: cs.borderTopColor,
          leftColor: cs.borderLeftColor
        };
      });
    });
    expect(dashBorders.length).toBeGreaterThan(0);
    for (const card of dashBorders) {
      expect(card.topWidth).toBe('1px');
      expect(card.topColor).toBe(card.leftColor);
    }
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '12-project-dashboard-neutral-cards.png') });

    // Part C: Active / Archived / Trash segmented control uses Indigo active highlight
    await page.getByTestId('global-nav-projects').click();
    await page.mouse.move(0, 0);
    await expect(page.getByTestId('global-nav-projects')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('global-nav-my_work')).not.toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('global-nav-projects')).toHaveCSS('background-color', 'rgb(243, 242, 252)');
    await expect(page.getByTestId('global-nav-my_work')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(sidebarVillaBtn).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    const activeTab = page.getByTestId('projects-filter-active');
    const archivedTab = page.getByTestId('projects-filter-archived');
    await expect(activeTab).toHaveAttribute('aria-selected', 'true');
    const activeTabStyle = await activeTab.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, color: cs.color, border: cs.borderTopColor };
    });
    expect(activeTabStyle.bg).toBe('rgb(243, 242, 252)');
    expect(activeTabStyle.color).toBe('rgb(80, 70, 200)');
    expect(activeTabStyle.border).toBe('rgb(220, 216, 255)');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '13-projects-segmented-control.png') });
    await archivedTab.click();
    await expect(archivedTab).toHaveAttribute('aria-selected', 'true');
    await expect(activeTab).toHaveAttribute('aria-selected', 'false');

    // Switch to Dark appearance -> verify Dark mode on Home & capture screenshot
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Profile' }).click();
    await page.getByRole('tab', { name: 'Preferences' }).click();
    await page.getByTestId('appearance-option-dark').first().click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.cwosMode)).toBe('dark');
    await page.getByTestId('global-nav-home').click();
    await expect(page.getByTestId('home-greeting')).toBeVisible();
    await expect(page.getByTestId('home-org-logo')).toBeVisible();
    await page.waitForTimeout(300);
    const darkBg = await page.evaluate(() => getComputedStyle(document.querySelector('.cw-home-stage')!).backgroundColor);
    const darkLogoFilter = await page.evaluate(
      () => getComputedStyle(document.querySelector('[data-testid="home-org-logo"]')!).filter
    );
    expect(darkBg).toBe('rgb(17, 21, 33)');
    expect(darkLogoFilter).toBe('none');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '10-dark-appearance.png') });

    // Dark mode sidebar selection uses mode-specific dark equivalent tokens (not Light #F2F0F9)
    await sidebarBoardsBtn.click();
    await page.mouse.move(0, 0);
    await expect(sidebarBoardsBtn).toHaveAttribute('aria-current', 'page');
    await expect(sidebarBoardsBtn).toHaveCSS('background-color', 'rgba(121, 113, 228, 0.16)');
    await expect(sidebarBoardsBtn).toHaveCSS('color', 'rgb(181, 176, 247)');
    await expect(sidebarBoardsBtn).toHaveCSS('font-weight', '400');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '10b-dark-sidebar-selection.png') });

    expect(pageErrors).toEqual([]);
  });

  test('verifies Quick Access Pin/Pinned interactions, Task click & right-click Delete Task ACLs, and Light/Dark screenshots', async ({
    browser,
    page,
    request
  }) => {
    test.setTimeout(120_000);
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });

    // Sign up Owner -> Verify -> Create Org
    const ownerEmail = 'pintask.owner@studio.test';
    await page.goto('/');
    await page.getByTestId('entry-tab-signup').click();
    await page.getByLabel(/^Email/i).fill(ownerEmail);
    await page.locator('#cw-auth-password').fill('PinTask#2026!');
    await page.getByTestId('signup-terms-checkbox').check();
    await page.getByTestId('auth-email-submit').click();
    await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
    const verRes = await request.get(
      `/__test/outbox-latest?topic=send_email_verification&recipient=${encodeURIComponent(ownerEmail)}`
    );
    const { verificationToken } = (await verRes.json()) as { verificationToken: string };
    await page.goto(`/?verify=${encodeURIComponent(verificationToken)}`);
    await page.getByLabel(/Organisation name/i).fill('Atelier North');
    await page.getByTestId('create-org-submit').click();
    await expect(page.getByTestId('global-product-name')).toHaveText('Creative Work OS');

    const orgInfo = (await (await page.request.get('/v1/orgs/current')).json()) as {
      activeOrganisation: { orgId: string };
    };
    const orgId = orgInfo.activeOrganisation.orgId;

    // Seed two Projects + two Tasks (including one assigned to an invited member without Project access)
    const p1Res = await page.request.post('/v1/projects', {
      data: { name: 'Harbor Pavilion', idempotencyKey: crypto.randomUUID() }
    });
    const projectId = ((await p1Res.json()) as { projectId: string }).projectId;

    const p2Res = await page.request.post('/v1/projects', {
      data: { name: 'Timber Archive', idempotencyKey: crypto.randomUUID() }
    });
    expect(p2Res.ok()).toBe(true);

    // Invite Member who gets assigned to a Project Task but NOT granted access to Harbor Pavilion (cannot Delete Task)
    const memberEmail = 'pintask.member@studio.test';
    await page.request.post(`/v1/orgs/${orgId}/invite`, { data: { email: memberEmail } });
    const invRes = await request.get(
      `/__test/outbox-latest?topic=send_org_invitation&recipient=${encodeURIComponent(memberEmail)}`
    );
    const { invitationToken } = (await invRes.json()) as { invitationToken: string };
    await request.post('/__test/set-oauth-persona', {
      data: { sub: 'google-oauth2|pin-task-member', email: memberEmail, emailVerified: true, name: 'Maya Collab' }
    });
    const memberContext = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
      viewport: { width: 1280, height: 800 }
    });
    const memberPage = await memberContext.newPage();
    await memberPage.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
    await memberPage.getByTestId('invite-signin-btn').click();
    await memberPage.getByTestId('auth-provider-google').click();
    await memberPage.getByTestId('accept-invitation-btn').click();
    await expect(memberPage.getByTestId('global-product-name')).toHaveText('Creative Work OS');
    const membersRes = (await (await page.request.get('/v1/people/members')).json()) as {
      members: Array<{ membershipId: string; accountId?: string; displayName: string }>;
    };
    const mayaMembership = membersRes.members.find((m) => m.displayName === 'Maya Collab');
    expect(mayaMembership).toBeTruthy();

    // Create Tasks via UI in Project Tasks + My Work Tasks
    await page.goto(`/projects/${projectId}/tasks`);
    await page.getByRole('button', { name: '+ New Task' }).click();
    const createDialog = page.getByRole('complementary', { name: 'New Task' });
    await createDialog.getByLabel('Title *').fill('Review structural drawings');
    await createDialog.getByRole('checkbox', { name: 'Maya Collab' }).check();
    await createDialog.getByRole('button', { name: 'Create Task' }).click();
    await page.getByRole('button', { name: 'Close' }).click();

    await page.getByRole('button', { name: '+ New Task' }).click();
    await createDialog.getByLabel('Title *').fill('Approve facade stone sample');
    await createDialog.getByRole('button', { name: 'Create Task' }).click();
    await page.getByRole('button', { name: 'Close' }).click();

    // --- PART A: Unpinned -> Pinned (Windows Quick Access) -> Sidebar Pinned -> Last Unpin ---
    await page.getByTestId('global-nav-projects').click();
    const harborRowBtn = page.getByTestId(`project-row-${projectId}`);
    await expect(harborRowBtn).toBeVisible();
    const projectPinBtn = page.getByTestId(`project-pin-btn-${projectId}`);
    await harborRowBtn.hover();
    await expect(projectPinBtn).toHaveAttribute('data-pinned', 'false');
    await expect(projectPinBtn).toHaveAttribute('title', 'Pin');
    await expect(projectPinBtn.locator('.anticon-pushpin')).toBeVisible();
    await expect(page.getByTestId('sidebar-pin-section')).toHaveCount(0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '14-pin-unpinned-item.png') });

    // Single click pins immediately without opening Project or confirmation menu
    await projectPinBtn.click();
    await expect(projectPinBtn).toHaveAttribute('data-pinned', 'true');
    await expect(projectPinBtn).toHaveAttribute('title', 'Unpin');
    await expect(page.getByTestId('global-nav-projects')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('sidebar-pin-section')).toBeVisible();
    await expect(page.getByTestId('sidebar-pin-section')).toContainText('Pinned');
    await expect(page.getByTestId(`quick-access-unpin-btn-${projectId}`)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '15-pin-populated-pinned-sidebar.png') });

    // Unpin last item from Pinned sidebar -> section vanishes immediately; Project stays untouched
    await page.getByTestId(`quick-access-unpin-btn-${projectId}`).click();
    await expect(page.getByTestId('sidebar-pin-section')).toHaveCount(0);
    await expect(projectPinBtn).toHaveAttribute('data-pinned', 'false');
    await expect(harborRowBtn).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '16-pin-empty-sidebar-after-last-unpin.png') });

    // Re-pin Harbor Pavilion so Dark screenshot later shows both Pinned + Tasks together
    await projectPinBtn.click();
    await expect(page.getByTestId('sidebar-pin-section')).toBeVisible();

    // --- PART B: Task list without three-dot menus, direct open, authorised vs unauthorised right-click ---
    await page.getByTestId('sidebar-tasks').click();
    const stoneRow = page.getByTestId('task-row').filter({ hasText: 'Approve facade stone sample' });
    await expect(stoneRow).toBeVisible();
    await expect(page.getByRole('button', { name: /Actions for / })).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: 'Actions' })).toHaveCount(0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '17-tasks-no-three-dots.png') });

    // Inline StatusControl click opens dropdown without opening Task detail panel
    await stoneRow.getByRole('combobox').selectOption('in_progress');
    await expect(page.getByLabel('Task details')).toHaveCount(0);

    // Direct single-click opens Task details
    await stoneRow.getByText('Approve facade stone sample').click();
    await expect(page.getByLabel('Task details')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '18-tasks-direct-open.png') });
    await page.getByLabel('Task details').getByRole('button', { name: 'Close' }).click();

    // Authorised right-click shows Red Delete Task ONLY
    await stoneRow.click({ button: 'right' });
    const authMenu = page.getByRole('menu', { name: /Task context actions for Approve facade stone sample/ });
    await expect(authMenu).toBeVisible();
    await expect(authMenu.getByRole('menuitem')).toHaveText(['Delete Task']);
    const deleteColor = await authMenu
      .getByRole('menuitem', { name: 'Delete Task' })
      .evaluate((el) => getComputedStyle(el).color);
    expect(deleteColor).toBe('rgb(169, 46, 67)');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '19-tasks-authorised-right-click-delete.png') });
    await page.keyboard.press('Escape');

    // Unauthorised member (assigned to Task, no Delete permission): right-click shows NO Delete Task menu
    await memberPage.getByTestId('sidebar-tasks').click();
    const memberTaskRow = memberPage.getByTestId('task-row').filter({ hasText: 'Review structural drawings' });
    await expect(memberTaskRow).toBeVisible();
    const nativePrevented = await memberTaskRow.evaluate((el) => {
      const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 60 });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(nativePrevented).toBe(false);
    await expect(memberPage.getByRole('menuitem', { name: 'Delete Task' })).toHaveCount(0);
    await memberPage.screenshot({ path: path.join(SCREENSHOT_DIR, '20-tasks-unauthorised-right-click.png') });
    await memberContext.close();

    // Dark appearance verification on Tasks + Pinned sidebar + Delete Task menu
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Profile' }).click();
    await page.getByRole('tab', { name: 'Preferences' }).click();
    await page.getByTestId('appearance-option-dark').first().click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.cwosMode)).toBe('dark');
    await page.getByTestId('sidebar-tasks').click();
    const darkStoneRow = page.getByTestId('task-row').filter({ hasText: 'Approve facade stone sample' });
    await darkStoneRow.click({ button: 'right' });
    await expect(
      page.getByRole('menu', { name: /Task context actions for Approve facade stone sample/ })
    ).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '21-dark-pinned-and-tasks.png') });

    expect(pageErrors).toEqual([]);
  });
});
