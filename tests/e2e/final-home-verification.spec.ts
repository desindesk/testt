import fs from 'node:fs';
import { COLOR_FOUNDATION, SEMANTIC_COLOR_TOKENS } from '../../packages/ui/src/design-system/colorFoundation';
import { openSettings, CLEAR, cssColour, DARK_PRIMARY_BG, DARK_TEXT, TEXT_SECONDARY, PRIMARY_TEXT, SELECTED_BG, openModule, goHome, openSidebar, chooseOption, acceptTerms } from './adaptive-ui-helpers';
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

    // 1. Register Owner -> Verify -> Create Org -> lands directly on the standalone Home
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
    // Header shows the Organisation name; with no logo uploaded, no image is reserved for one.
    await expect(page.getByTestId('global-org-name')).toHaveText('Testing');
    await expect(page.locator('.cw-header-left img, .cw-header-left svg')).toHaveCount(0);

    // Update display name so greeting uses real authenticated display name
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Profile' }).click();
    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel(/Name/i).fill('Udhayakumar');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.cw-user-name-label')).toContainText('Udhayakumar');

    // Return to Home (zero org logo initially -> logo area omitted completely)
    await goHome(page);
    await expect(page.getByTestId('home-org-logo-wrap')).toHaveCount(0);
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

    // Standalone Home: no workspace tabs or sidebar; the module row in its approved order
    const navButtons = page.getByRole('navigation', { name: 'Primary' }).getByRole('button');
    await expect(navButtons).toHaveCount(0);
    await expect(page.locator('.cw-sidebar')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Workspace destinations' }).getByRole('button')).toHaveText([
      'My Work', 'Projects', 'Library', 'People', 'Contacts', 'Organisation Settings'
    ]);

    // Inside the workspace: header navigation order & active Indigo treatment, sidebar order with Chat, Pin absent initially
    await page.getByTestId('home-dest-my_work').click();
    await expect(navButtons).toHaveText(['Home', 'My Work', 'Projects', 'Library', 'More']);
    await expect(page.getByTestId('global-nav-my_work')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('[aria-label="My Work sections"] [data-testid^="sidebar-"]')).toHaveText([
      'My Projects',
      'Boards',
      'Tasks',
      'Schedule',
      'Meetings',
      'Chat'
    ]);
    await expect(page.getByTestId('sidebar-pin-section')).toHaveCount(0);
    const workspaceChrome = await page.evaluate(() => {
      const sidebar = document.querySelector('.cw-sidebar')!;
      const activeNav = getComputedStyle(document.querySelector('[data-testid="global-nav-my_work"]')!);
      return {
        sidebarWidth: Math.round(sidebar.getBoundingClientRect().width),
        sidebarBg: getComputedStyle(sidebar).backgroundColor,
        activeNavBg: activeNav.backgroundColor,
        activeNavColor: activeNav.color
      };
    });
    expect.soft(workspaceChrome.sidebarWidth).toBe(220);
    expect.soft(workspaceChrome.sidebarBg).toBe('rgb(250, 250, 252)');
    expect.soft(workspaceChrome.activeNavBg).toBe(SELECTED_BG);
    expect.soft(workspaceChrome.activeNavColor).toBe(PRIMARY_TEXT);
    await goHome(page);
    await expect(page.getByTestId('home-workspace')).toBeVisible();

    // Verify no widgets, no Customise Home, no Mail Inbox, no Integrations, no SpectralEdge
    const forbiddenTexts = ['Customise Home', 'Add Widget', 'Mail Inbox', 'Integrations', 'Welcome back'];
    for (const label of forbiddenTexts) {
      await expect(page.getByText(label, { exact: false })).toHaveCount(0);
    }
    await expect(page.locator('.cw-spectral-edge')).toHaveCount(0);

    // Verify exact layout proportions at 1200x740
    const metricsExpanded = await page.evaluate(() => {
      const header = document.querySelector('.cw-shell-header')!.getBoundingClientRect();
      const main = document.querySelector('.cw-home-stage')!.getBoundingClientRect();
      const composer = document.querySelector('[data-testid="ask-search-composer-home"]')!.getBoundingClientRect();
      const sendBtn = document.querySelector('[data-testid="ask-search-send-btn"]')!;
      const sendCs = getComputedStyle(sendBtn);
      const sendBox = sendBtn.getBoundingClientRect();
      const sendIcon = sendBtn.querySelector('.anticon-send');
      const arrowRightCount = sendBtn.querySelectorAll('.anticon-arrow-right').length;
      const dock = document.querySelector('.cw-home-dock')!.getBoundingClientRect();
      const greeting = document.querySelector('[data-testid="home-greeting"]')!.getBoundingClientRect();
      const mainCenter = main.left + main.width / 2;
      const composerCenter = composer.left + composer.width / 2;
      return {
        headerHeight: Math.round(header.height),
        mainWidth: Math.round(main.width),
        orderOk: greeting.bottom <= composer.top && composer.bottom <= dock.top,
        dockCenterDeltaPx: Math.abs(mainCenter - (dock.left + dock.width / 2)),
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
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 2
      };
    });

    expect.soft(metricsExpanded.headerHeight).toBe(64);
    // Home uses the full window width: no sidebar takes space from it.
    expect.soft(metricsExpanded.mainWidth).toBe(1200);
    expect.soft(metricsExpanded.orderOk).toBe(true);
    expect.soft(metricsExpanded.dockCenterDeltaPx).toBeLessThanOrEqual(2);
    expect.soft(metricsExpanded.mainBg).toBe('rgb(250, 250, 252)');
    expect.soft(metricsExpanded.composerWidth).toBe(730);
    expect.soft(metricsExpanded.composerHeight).toBe(64);
    expect.soft(metricsExpanded.composerBorderRadius).toBe('11px');
    expect.soft(metricsExpanded.centerDeltaPx).toBeLessThanOrEqual(2);
    expect.soft(metricsExpanded.sendWidth).toBe(36);
    expect.soft(metricsExpanded.sendHeight).toBe(36);
    expect.soft(metricsExpanded.sendDisabledBg).toBe(CLEAR);
    expect.soft(metricsExpanded.sendDisabledColor).toBe('rgb(162, 169, 184)');
    expect.soft(metricsExpanded.hasSendOutlined).toBe(true);
    expect.soft(metricsExpanded.sendIconFontSize).toBe('18px');
    expect.soft(metricsExpanded.arrowRightCount).toBe(0);
    expect.soft(metricsExpanded.overflowX).toBe(false);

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
    // Pinned belongs to the workspace sidebar, never to Home.
    await expect(page.getByTestId('home-workspace')).toBeVisible();
    await expect(page.getByTestId('sidebar-pin-section')).toHaveCount(0);
    await page.getByTestId('home-dest-my_work').click();
    await expect(page.getByTestId('sidebar-pin-section')).toBeVisible();
    await expect(page.getByTestId('pin-section-list')).toContainText('Residential Villa');
    await expect(page.getByTestId('pin-section-list')).toContainText('Working Drawings');
    // Chat sits between Meetings and Pinned.
    const sidebarOrder = await page.evaluate(() => {
      const top = (sel: string) => document.querySelector(sel)!.getBoundingClientRect().top;
      return top('[data-testid="sidebar-meetings"]') < top('[data-testid="sidebar-chat"]') &&
        top('[data-testid="sidebar-chat"]') < top('[data-testid="sidebar-pin-section"]');
    });
    expect(sidebarOrder).toBe(true);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-expanded-sidebar.png') });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-pin-present.png') });

    // Collapse and expand the sidebar inside the workspace.
    await page.getByTestId('sidebar-collapse-btn').click();
    await expect(page.getByLabel('My Work sidebar')).toBeHidden();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-collapsed-sidebar.png') });
    await page.getByTestId('sidebar-expand-btn').click();
    await expect(page.getByLabel('My Work sidebar')).toBeVisible();

    // An Organisation logo change shows up in the header without sign-out.
    await goHome(page);
    await request.post('/__test/update-org-identity', {
      data: {
        orgId,
        displayName: 'Testing',
        logoUrl: SAMPLE_ORG_SVG_LOGO
      }
    });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    // The uploaded logo appears in the header beside the name, contained and unfiltered; Home itself stays minimal.
    await expect(page.getByTestId('global-org-name')).toHaveText('Testing');
    await expect(page.getByTestId('global-org-logo')).toBeVisible();
    const headerLogo = await page.getByTestId('global-org-logo').evaluate((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { width: r.width, height: r.height, objectFit: cs.objectFit, filter: cs.filter };
    });
    expect(headerLogo.width).toBeLessThanOrEqual(44);
    expect(headerLogo.height).toBeLessThanOrEqual(38);
    expect(headerLogo.objectFit).toBe('contain');
    expect(headerLogo.filter).toBe('none');
    await expect(page.getByTestId('home-org-logo')).toHaveCount(0);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-final-home.png') });

    // Focused AI input screenshot
    const input = page.getByRole('search').getByRole('textbox');
    await input.focus();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-focused-ai-input.png') });

    // Whitespace-only keeps send disabled
    await input.fill('   ');
    await expect(page.getByTestId('ask-search-send-btn')).toBeDisabled();

    // Ready, hover and pressed use the Color Foundation's Indigo for AI with a white icon.
    await input.fill('Find Residential Villa drawings');
    const sendBtn = page.getByTestId('ask-search-send-btn');
    await expect(sendBtn).toBeEnabled();
    await expect(sendBtn).toHaveCSS('background-color', cssColour(SEMANTIC_COLOR_TOKENS.innovation.fg));
    await expect(sendBtn).toHaveCSS('color', 'rgb(255, 255, 255)');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-active-ai-input.png') });

    await sendBtn.hover();
    await expect(sendBtn).toHaveCSS('background-color', cssColour(SEMANTIC_COLOR_TOKENS.innovation.deep));
    await expect(sendBtn).toHaveCSS('color', 'rgb(255, 255, 255)');

    // Verify pressed state (#7650A8 bg, #FFFFFF icon) while holding pointer down on send button
    const sendBox = await sendBtn.boundingBox();
    expect(sendBox).toBeTruthy();
    await page.mouse.move(sendBox!.x + sendBox!.width / 2, sendBox!.y + sendBox!.height / 2);
    await page.mouse.down();
    await expect(sendBtn).toHaveCSS('background-color', cssColour(SEMANTIC_COLOR_TOKENS.innovation.deep));
    await expect(sendBtn).toHaveCSS('color', 'rgb(255, 255, 255)');
    await page.mouse.up();

    // Ask / Search opens its conversation on Home's own page (no sidebar) -> Back to Home restores minimal Home
    await expect(page.getByTestId('ask-search-conversation')).toBeVisible();
    await expect(page.getByLabel('My Work sidebar')).toHaveCount(0);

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
          borderTopColor: cs.borderTopColor,
          boxShadow: cs.boxShadow,
          beforeContent: beforeCs.content
        };
      });

    // 1. Select My Projects directly -> the foundation's selected background, text & icon, regular weight 400, no line/border/shadow
    await page.getByTestId('home-dest-my_work').click();
    const sidebarMyProjectsBtn = page.getByTestId('sidebar-my_projects');
    const sidebarBoardsBtn = page.getByTestId('sidebar-boards');
    await sidebarMyProjectsBtn.click();
    await expect(sidebarMyProjectsBtn).toHaveAttribute('aria-current', 'page');
    await expect.soft(sidebarMyProjectsBtn).toHaveCSS('background-color', SELECTED_BG);
    const myProjectsActive = await readSidebarItemStyles(sidebarMyProjectsBtn);
    expect.soft(myProjectsActive.bg).toBe(SELECTED_BG);
    expect.soft(myProjectsActive.color).toBe(PRIMARY_TEXT);
    expect.soft(myProjectsActive.iconColor).toBe(PRIMARY_TEXT);
    expect.soft(myProjectsActive.fontWeight).toBe('400');
    expect.soft(myProjectsActive.borderTopColor).toBe(CLEAR);
    expect.soft(myProjectsActive.boxShadow).toBe('none');
    expect.soft(myProjectsActive.beforeContent).toBe('none');

    // Maintain selected selected appearance on hover; unselected item has #F0F1F4 hover & #182137/#646B78 text/icon
    await sidebarMyProjectsBtn.hover();
    await page.waitForTimeout(160);
    await expect.soft(sidebarMyProjectsBtn).toHaveCSS('background-color', SELECTED_BG);

    const boardsNormal = await readSidebarItemStyles(sidebarBoardsBtn);
    expect.soft(boardsNormal.bg).toBe('rgba(0, 0, 0, 0)');
    expect.soft(boardsNormal.color).toBe('rgb(24, 33, 55)');
    expect.soft(boardsNormal.iconColor).toBe(TEXT_SECONDARY);
    expect.soft(boardsNormal.fontWeight).toBe('400');
    await sidebarBoardsBtn.hover();
    await expect.soft(sidebarBoardsBtn).toHaveCSS('background-color', cssColour(COLOR_FOUNDATION.neutral.sectionHover));
    await page.mouse.move(0, 0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11a-sidebar-my-projects-selection.png') });

    // 2. Select nested Project item -> ONLY child is selected background / text / 400; parent My Projects stays neutral
    const sidebarVillaBtn = page
      .getByRole('navigation', { name: 'My Work sections' })
      .getByRole('treeitem', { name: 'Residential Villa', exact: true });
    await sidebarVillaBtn.click();
    await expect(page.getByRole('heading', { name: 'Residential Villa' })).toBeVisible();
    await expect(sidebarVillaBtn).toHaveAttribute('aria-current', 'page');
    await expect(sidebarMyProjectsBtn).not.toHaveAttribute('aria-current', 'page');
    await expect.soft(sidebarVillaBtn).toHaveCSS('background-color', SELECTED_BG);
    const villaStyles = await readSidebarItemStyles(sidebarVillaBtn);
    expect.soft(villaStyles.bg).toBe(SELECTED_BG);
    expect.soft(villaStyles.color).toBe(PRIMARY_TEXT);
    expect.soft(villaStyles.fontWeight).toBe('400');
    expect.soft(villaStyles.beforeContent).toBe('none');
    const parentWhenChildActive = await readSidebarItemStyles(sidebarMyProjectsBtn);
    expect.soft(parentWhenChildActive.bg).toBe('rgba(0, 0, 0, 0)');
    expect.soft(parentWhenChildActive.color).toBe('rgb(24, 33, 55)');
    expect.soft(parentWhenChildActive.iconColor).toBe(TEXT_SECONDARY);
    // Inside a Project, AI & Search waits behind its own button.
    await expect(page.getByRole('button', { name: 'Open AI and Search' })).toBeVisible();
    await page.mouse.move(0, 0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11-sidebar-project-selection.png') });

    // 3. Verify Boards, Tasks, Schedule, Meetings each receive exact selected background / text / 400 selection
    for (const secId of ['boards', 'tasks', 'schedule', 'meetings'] as const) {
      const btn = page.getByTestId(`sidebar-${secId}`);
      await btn.click();
      await page.mouse.move(0, 0);
      await expect(btn).toHaveAttribute('aria-current', 'page');
      await expect.soft(btn).toHaveCSS('background-color', SELECTED_BG);
      const s = await readSidebarItemStyles(btn);
      expect.soft(s.bg).toBe(SELECTED_BG);
      expect.soft(s.color).toBe(PRIMARY_TEXT);
      expect.soft(s.iconColor).toBe(PRIMARY_TEXT);
      expect.soft(s.fontWeight).toBe('400');
      expect.soft(s.beforeContent).toBe('none');
      if (secId === 'boards') {
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11b-sidebar-boards-selection.png') });
      }
    }

    // 4. Verify Pin item selection uses identical selected background / text / 400 styling without parent/child double highlight
    const pinVillaRow = page.getByTestId(`quick-access-item-${proj1Id}`);
    const pinVillaBtn = pinVillaRow.locator('.cw-sidebar-pin-btn');
    await pinVillaBtn.click();
    await page.mouse.move(0, 0);
    await expect(pinVillaBtn).toHaveAttribute('aria-current', 'page');
    await expect(pinVillaRow).toHaveAttribute('data-active', 'true');
    await expect.soft(pinVillaRow).toHaveCSS('background-color', SELECTED_BG);
    await expect(sidebarVillaBtn).not.toHaveAttribute('aria-current', 'page');
    await expect(sidebarMyProjectsBtn).not.toHaveAttribute('aria-current', 'page');
    // Waits for the short colour change to finish.
    await expect(pinVillaBtn).toHaveCSS('color', PRIMARY_TEXT);
    const pinStyles = await readSidebarItemStyles(pinVillaBtn);
    expect.soft(pinStyles.color).toBe(PRIMARY_TEXT);
    expect.soft(pinStyles.iconColor).toBe(PRIMARY_TEXT);
    expect.soft(pinStyles.fontWeight).toBe('400');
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
    await openModule(page, 'projects');
    await page.mouse.move(0, 0);
    await expect(page.getByTestId('global-nav-projects')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('global-nav-my_work')).not.toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('global-nav-projects')).toHaveCSS('background-color', SELECTED_BG);
    await expect(page.getByTestId('global-nav-my_work')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect.soft(sidebarVillaBtn).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    const activeTab = page.getByRole('tab', { name: 'Active', exact: true });
    const archivedTab = page.getByRole('tab', { name: 'Archived', exact: true });
    await expect(activeTab).toHaveAttribute('aria-selected', 'true');
    // Official Ant Design tabs: the active one has the brand colour and no box.
    await expect(activeTab).toHaveCSS('color', PRIMARY_TEXT);
    await expect(activeTab).toHaveCSS('background-color', CLEAR);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '13-projects-segmented-control.png') });
    await archivedTab.click();
    await expect(archivedTab).toHaveAttribute('aria-selected', 'true');
    await expect(activeTab).toHaveAttribute('aria-selected', 'false');

    // Switch to Dark appearance -> verify Dark mode on Home & capture screenshot
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Profile' }).click();
    await openSettings(page, 'preferences');
    await page.getByTestId('appearance-option-dark').first().click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.cwosMode)).toBe('dark');
    await goHome(page);
    await expect(page.getByTestId('home-greeting')).toBeVisible();
    await page.waitForTimeout(300);
    const darkHome = await page.evaluate(() => ({
      bg: getComputedStyle(document.querySelector('.cw-home-stage')!).backgroundColor,
      // Module icons use the official dark text colour.
      myWorkIcon: getComputedStyle(document.querySelector('[data-testid="home-dest-my_work"] .cw-home-tile-icon')!).color
    }));
    expect.soft(darkHome.bg).toBe('rgb(0, 0, 0)');
    expect.soft(darkHome.myWorkIcon).toBe(DARK_TEXT);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '10-dark-appearance.png') });

    // Dark mode sidebar selection uses mode-specific dark equivalent tokens (not Light #F2F0F9)
    await page.getByTestId('home-dest-my_work').click();
    await sidebarBoardsBtn.click();
    await page.mouse.move(0, 0);
    await expect(sidebarBoardsBtn).toHaveAttribute('aria-current', 'page');
    await expect.soft(sidebarBoardsBtn).toHaveCSS('background-color', DARK_PRIMARY_BG);
    await expect.soft(sidebarBoardsBtn).toHaveCSS('color', 'rgb(101, 169, 243)');
    await expect.soft(sidebarBoardsBtn).toHaveCSS('font-weight', '400');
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
    await expect(page.getByTestId('global-org-name')).toBeVisible();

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
    await acceptTerms(memberPage);
    await memberPage.getByTestId('accept-invitation-btn').click();
    await expect(memberPage.getByTestId('global-org-name')).toBeVisible();
    const membersRes = (await (await page.request.get('/v1/people/members')).json()) as {
      members: Array<{ membershipId: string; accountId?: string; displayName: string }>;
    };
    const mayaMembership = membersRes.members.find((m) => m.displayName === 'Maya Collab');
    expect(mayaMembership).toBeTruthy();

    // Create Tasks via UI in Project Tasks + My Work Tasks
    await page.goto(`/projects/${projectId}/tasks`);
    await page.getByRole('button', { name: '+ New Task' }).click();
    const createDialog = page.getByRole('dialog', { name: 'New Task' });
    await createDialog.getByLabel('Title *').fill('Review structural drawings');
    await createDialog.getByRole('combobox', { name: 'Assignee' }).click();
    await page.locator('.ant-select-item-option', { hasText: 'Maya Collab' }).click();
    await page.keyboard.press('Escape');
    await createDialog.getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByRole('dialog', { name: 'Task' }).getByRole('button', { name: 'Close' }).click();

    await page.getByRole('button', { name: '+ New Task' }).click();
    await createDialog.getByLabel('Title *').fill('Approve facade stone sample');
    await createDialog.getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByRole('dialog', { name: 'Task' }).getByRole('button', { name: 'Close' }).click();

    // --- PART A: Unpinned -> Pinned (Windows Quick Access) -> Sidebar Pinned -> Last Unpin ---
    await openModule(page, 'projects');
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
    await expect(page.getByTestId('sidebar-pin-section')).toContainText('Pin');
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
    // My Work > Tasks lists personal Tasks and Tasks assigned to you; this unassigned Project Task is listed in its Project.
    await page.goto(`/projects/${projectId}/tasks`);
    const stoneRow = page.getByTestId('task-row').filter({ hasText: 'Approve facade stone sample' });
    await expect(stoneRow).toBeVisible();
    await expect(stoneRow.getByRole('button', { name: /Actions for / })).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: 'Actions' })).toHaveCount(0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '17-tasks-no-three-dots.png') });

    // Inline StatusControl click opens dropdown without opening Task detail panel
    await chooseOption(page, stoneRow.getByRole('combobox'), 'In Progress');
    await expect(page.getByRole('dialog', { name: 'Task' })).toHaveCount(0);

    // Direct single-click opens Task details
    await stoneRow.getByText('Approve facade stone sample').click();
    await expect(page.getByRole('dialog', { name: 'Task' })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '18-tasks-direct-open.png') });
    await page.getByRole('dialog', { name: 'Task' }).getByRole('button', { name: 'Close' }).click();

    // Someone who may delete the Task sees Delete Task
    await stoneRow.click({ button: 'right' });
    const authMenu = page.getByRole('menu', { name: /Task context actions for Approve facade stone sample/ });
    await expect(authMenu).toBeVisible();
    // The same actions as in the Task, with Delete Task last and its Delete key hint.
    await expect(authMenu.getByRole('menuitem')).toHaveText([/^Open/, /^Select/, /^Add to Board/, /^Delete Task/]);
    await expect(authMenu.getByRole('menuitem', { name: 'Delete Task' }).locator('kbd')).toHaveText('Del');
    // Undo and Trash bring a Task back, so it is not red (UX-152).
    await expect(authMenu.getByRole('menuitem', { name: 'Delete Task' })).not.toHaveClass(/danger/);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '19-tasks-authorised-right-click-delete.png') });
    await page.keyboard.press('Escape');

    // Unauthorised member (assigned to Task, no Delete permission): right-click shows NO Delete Task menu
    await openSidebar(memberPage, 'tasks');
    const memberTaskRow = memberPage.getByTestId('task-row').filter({ hasText: 'Review structural drawings' });
    await expect(memberTaskRow).toBeVisible();
    const nativePrevented = await memberTaskRow.evaluate((el) => {
      const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 60 });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(nativePrevented).toBe(true);
    await expect(memberPage.getByRole('menuitem', { name: 'Open' })).toBeVisible();
    await expect(memberPage.getByRole('menuitem', { name: 'Delete Task' })).toHaveCount(0);
    await memberPage.screenshot({ path: path.join(SCREENSHOT_DIR, '20-tasks-unauthorised-right-click.png') });
    await memberContext.close();

    // Dark appearance verification on Tasks + Pinned sidebar + Delete Task menu
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Profile' }).click();
    await openSettings(page, 'preferences');
    await page.getByTestId('appearance-option-dark').first().click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.cwosMode)).toBe('dark');
    await page.goto(`/projects/${projectId}/tasks`);
    const darkStoneRow = page.getByTestId('task-row').filter({ hasText: 'Approve facade stone sample' });
    await darkStoneRow.click({ button: 'right' });
    await expect(
      page.getByRole('menu', { name: /Task context actions for Approve facade stone sample/ })
    ).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '21-dark-pinned-and-tasks.png') });

    expect(pageErrors).toEqual([]);
  });
});
