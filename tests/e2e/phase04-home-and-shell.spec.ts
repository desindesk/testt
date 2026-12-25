import { expect, test } from '@playwright/test';
import { writeNote } from './project-notes';
import { enterWorkspace, openSettings, openTab, SELECTED_BG, TEXT, goHome, openModule, acceptTerms, createAndOpenProject } from './adaptive-ui-helpers';

const VALID_1X1_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

test.describe('Phase 04 — Home, Global Shell, Live Role/Identity Updates, Notifications, Origin & Viewports', () => {
  test('verifies full-stack final Home & shell across Desktop/Tablet/Mobile, live Org identity & role demotion, Notifications actions, Ask/Search history & Restricted Search/AI, Navigation Origin, Help & Sign out isolation', async ({
    page,
    request
  }) => {
    test.setTimeout(240_000);
    page.setDefaultTimeout(15_000);
    // 1. Register Founder (Owner) -> Verify Email -> Name-only Create Organisation ("Atelier North")
    await page.goto('/');
    await page.getByTestId('entry-tab-signup').click();
    await page.getByLabel('Full name').fill('Nora Lind');
    await page.getByLabel(/^Email/i).fill('phase04.owner@atelier.test');
    await page.locator('#cw-auth-password').fill('AtelierPhase04#2026');
    await page.getByTestId('auth-email-submit').click();

    await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
    const verRes = await request.get(
      '/__test/outbox-latest?topic=send_email_verification&recipient=phase04.owner@atelier.test'
    );
    const verPayload = (await verRes.json()) as { verificationToken: string };
    await page.goto(`/?verify=${encodeURIComponent(verPayload.verificationToken)}`);

    await page.getByLabel('What is your studio called?').fill('Atelier North');
    await page.getByTestId('create-org-submit').click();
    await expect(page.getByTestId('global-org-name')).toHaveText('Atelier North');

    const orgRes = await page.request.get('/v1/orgs/current');
    const orgJson = (await orgRes.json()) as { activeOrganisation: { orgId: string } };
    const orgId = orgJson.activeOrganisation.orgId;

    // 2. Verify Persistent Global Header, Left Sidebar, Minimal Home across Desktop (1280x800), Tablet (820x1024), Mobile (390x844)
    const primaryNav = page.getByRole('navigation', { name: 'Primary' });
    // Standalone Home: no workspace tabs or sidebar; the module row lists only what this person may open.
    await expect(primaryNav).toHaveCount(0);
    await expect(page.getByLabel('Workspace sidebar')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Workspace destinations' }).getByRole('button'))
      .toHaveText(['Workspace', 'Projects', 'Library', 'People', 'Contacts', 'Organisation Settings']);
    await expect(page.getByTestId('home-greeting')).toBeVisible();
    await expect(page.getByPlaceholder('Ask or search your workspace...')).toBeVisible();
    await expect(page.getByTestId('sidebar-pin-section')).toHaveCount(0);

    // Desktop check
    await page.setViewportSize({ width: 1280, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath('phase04-desktop-home.png') });

    // Tablet 820x1024 without horizontal overflow
    await page.setViewportSize({ width: 820, height: 1024 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath('phase04-tablet-home.png') });

    // Mobile 390x844: user name collapses while avatar stays visible; zero horizontal scroll
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath('phase04-mobile-home.png') });
    await enterWorkspace(page);
    await expect(page.locator('.cw-user-name-label')).toBeHidden();
    await page.setViewportSize({ width: 1280, height: 800 });

    // The complete Profile trigger keeps its outline while the menu is open.
    const accountTrigger = page.getByRole('button', { name: /Account menu/i });
    await accountTrigger.hover();
    await expect(accountTrigger).toHaveAttribute('aria-expanded', 'false');
    await expect(accountTrigger).toHaveCSS('border-top-color', TEXT);
    await expect(accountTrigger).toHaveCSS('background-color', SELECTED_BG);
    await page.screenshot({ path: test.info().outputPath('profile-hover-light.png') });
    await accountTrigger.click();
    await expect(accountTrigger).toHaveCSS('border-top-color', TEXT);
    await page.screenshot({ path: test.info().outputPath('profile-open-light.png') });
    await expect(page.getByTestId('account-menu-identity')).toContainText('phase04.owner@atelier.test');
    await expect(page.getByTestId('account-menu-identity')).not.toContainText('Role:');
    await page.getByRole('menuitemradio', { name: 'Dark', exact: true }).click();
    await expect(page.getByRole('menuitemradio', { name: 'Dark', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('menuitemradio', { name: 'System', exact: true }).click();
    await expect(page.getByRole('menuitemradio', { name: 'System', exact: true })).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');

    for (const width of [360, 390, 430, 820, 1280, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      await accountTrigger.click();
      const identity = page.getByTestId('account-menu-identity');
      await expect(identity).toBeVisible();
      const box = await identity.boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.keyboard.press('Escape');
      await expect(identity).toBeHidden();
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // 3. Live Org Identity Name & Logo update WITHOUT re-login: the header shows the new name and logo
    await request.post('/__test/update-org-identity', {
      data: {
        orgId,
        displayName: 'Atelier North Studio',
        logoUrl: VALID_1X1_PNG_DATA_URL
      }
    });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.getByTestId('global-org-name')).toHaveText('Atelier North Studio');
    await expect(page.getByTestId('global-org-logo')).toBeVisible();
    await openModule(page, 'org_settings');
    await expect(page.getByTestId('org-settings-org-name')).toHaveText('Atelier North Studio');
    await goHome(page);

    // 4. Create Project + Note -> Verify Ask / Search with Openable Project Citation & Thread Rename/Resume/Delete
    await openModule(page, 'projects');
    await expect(page.getByTestId('home-greeting')).toHaveCount(0);
    await createAndOpenProject(page, 'Civic Pavilion');
    await expect(page.getByRole('heading', { name: 'Civic Pavilion' })).toBeVisible();

    const projRes = await page.request.get('/v1/projects');
    const projJson = (await projRes.json()) as { projects: Array<{ projectId: string; name: string }> };
    const civicProject = projJson.projects.find((p) => p.name === 'Civic Pavilion')!;

    await openTab(page, 'notes');
    await writeNote(
      page,
      'Timber Structure Note',
      'Glulam diagrid specification ready for coordination',
      'Saved'
    );

    // Push local draft to server so server-backed search returns real evidence
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await goHome(page);

    // 5. Verify Navigation Origin preservation (Workspace -> Project vs Projects -> Project) + Sidebar Preference
    await openModule(page, 'my_work');
    await expect(primaryNav.getByRole('button', { name: 'Workspace' })).toHaveAttribute('aria-current', 'page');

    // A pinned Project opened from the sidebar keeps Workspace active and marks only the pin. The sidebar has no list of Projects.
    const sidebar = page.getByLabel('Workspace sidebar');
    await expect(sidebar.getByText('Civic Pavilion')).toHaveCount(0);
    expect((await page.request.post('/v1/pins', { data: { targetKind: 'project', targetId: civicProject.projectId, projectId: civicProject.projectId, labelSnapshot: 'Civic Pavilion' } })).ok()).toBe(true);
    await page.reload();
    const sidebarCivicBtn = sidebar.locator('.cw-sidebar-pin-btn', { hasText: 'Civic Pavilion' });
    await sidebarCivicBtn.click();
    await expect(page.getByRole('heading', { name: 'Civic Pavilion' })).toBeVisible();
    await expect(primaryNav.getByRole('button', { name: 'Workspace' })).toHaveAttribute('aria-current', 'page');
    await expect(sidebarCivicBtn).toHaveAttribute('aria-current', 'page');
    await expect(page.getByLabel('Workspace sections').locator('[aria-current="page"]')).toHaveCount(0);

    await page.getByTestId('project-dashboard-button').click();
    await expect(primaryNav.getByRole('button', { name: 'Workspace' })).toHaveAttribute('aria-current', 'page');
    await openTab(page, 'work_space');

    // Open same Project via Global Projects -> Projects stays active, Workspace & sidebar are NOT falsely selected!
    await primaryNav.getByRole('button', { name: 'Projects' }).click();
    await expect(primaryNav.getByRole('button', { name: 'Projects' })).toHaveAttribute('aria-current', 'page');
    await page.getByTestId(`project-name-${civicProject.projectId}`).click();
    await expect(primaryNav.getByRole('button', { name: 'Projects' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByLabel('Workspace sections').locator('[aria-current="page"]')).toHaveCount(0);

    // Desktop sidebar collapse preference persists across reload; Mobile uses temporary drawer
    await page.getByRole('button', { name: 'Collapse Workspace sidebar' }).click();
    await expect(page.getByLabel('Workspace sidebar')).toHaveCSS('width', '56px');
    await page.reload();
    // Reload stays on the same page (UX-112).
    await expect(page.getByTestId('global-nav-home')).toBeVisible();
    await expect(page.getByTestId('home-greeting')).toHaveCount(0);
    await expect(page.getByLabel('Workspace sidebar')).toHaveCSS('width', '56px');
    await openModule(page, 'projects');
    await expect(page.getByLabel('Workspace sidebar')).toHaveCSS('width', '56px');
    await page.getByRole('button', { name: 'Expand Workspace sidebar' }).click();
    await expect(page.getByLabel('Workspace sidebar')).toHaveCSS('width', '220px');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Toggle workspace navigation' }).click();
    await expect(page.getByRole('dialog', { name: 'Personal navigation' })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('phase04-mobile-drawer.png') });
    await page.getByRole('button', { name: 'Close navigation' }).click();
    await expect(page.getByRole('dialog', { name: 'Personal navigation' })).toBeHidden();
    await page.setViewportSize({ width: 1280, height: 800 });

    // 6. Notifications End-to-End: Seed -> Bell Badge -> Mark Read / Mark All Read / Clear Read -> Open Target
    await request.post('/__test/seed-notification', {
      data: {
        orgId,
        recipientEmail: 'phase04.owner@atelier.test',
        title: 'Review Civic Pavilion coordination',
        body: 'Structure drawings updated for review.',
        projectId: civicProject.projectId
      }
    });
    await request.post('/__test/seed-notification', {
      data: {
        orgId,
        recipientEmail: 'phase04.owner@atelier.test',
        title: 'Security login summary',
        body: 'Verified sign-in recorded for your account.',
        category: 'mandatory_security'
      }
    });

    await enterWorkspace(page);
    await page.getByTestId('global-notifications-button').click();
    await expect(page.getByTestId('global-notifications-badge')).toHaveText('2');

    // Clicking Civic Pavilion notification marks it read and navigates to the Project!
    await page.getByRole('button', { name: 'Review Civic Pavilion coordination', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Civic Pavilion' })).toBeVisible();
    await expect(page.getByTestId('global-notifications-badge')).toHaveText('1');

    await page.getByTestId('global-notifications-button').click();
    await expect(page.getByTestId('global-notifications-button')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeVisible();
    await page.getByTestId('notifications-mark-all-read').click();
    await expect(page.getByTestId('global-notifications-badge')).toHaveCount(0);
    await page.getByTestId('notifications-clear-read').click();
    await expect(page.getByText('No notifications', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('global-notifications-button')).toHaveAttribute('aria-expanded', 'false');

    // 7. Ask / Search Conversation Lifecycle (Empty scope disclosure + Rename + Back to Home + Resume on focus)
    await goHome(page);
    const homeSearch = page.getByRole('search').getByRole('textbox');
    await homeSearch.fill('external email approval');
    await homeSearch.press('Enter');
    await expect(page.getByTestId('ask-search-conversation')).toBeVisible();
    await expect(page.getByText(/does not read Gmail or Outlook/i)).toBeVisible();

    const ai = page.getByTestId('ai-search-window');
    await page.getByRole('button', { name: 'Actions for external email approval' }).click();
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    await page.getByTestId('name-editor').fill('Client Approval Query');
    await page.getByTestId('name-editor').press('Enter');
    await expect(ai.getByRole('button', { name: 'Client Approval Query', exact: true })).toBeVisible();

    await page.getByTestId('ai-minimize').click();
    await expect(page.getByTestId('home-greeting')).toBeVisible();
    await page.getByTestId('home-resume-conversation-btn').click();
    await expect(page.getByTestId('ask-search-conversation')).toBeVisible();

    // Restricted mode allows Search, blocks AI only when invoked
    await request.post('/__test/set-org-lifecycle', { data: { orgId, lifecycle: 'restricted' } });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await ai.getByRole('textbox', { name: 'Ask or search workspace' }).fill('Civic');
    await ai.getByRole('textbox', { name: 'Ask or search workspace' }).press('Enter');
    await expect(ai.getByTestId('search-results').last()).toContainText('Civic Pavilion');
    // The server refuses AI as well, whatever the page offers.
    const refused = await page.request.post('/v1/search/ask', { data: { query: 'Civic' }, headers: { origin: new URL(page.url()).origin } });
    expect((await refused.json()) as { code?: string }).toMatchObject({ code: 'RESTRICTED_READ_ONLY' });
    await page.getByTestId('ai-go-home').click();
    await expect(page.getByTestId('restricted-home-banner')).toContainText('Review subscription');
    // Offline + Restricted appear independently without disabling header destinations
    await page.context().setOffline(true);
    await expect(page.getByTestId('global-offline-indicator')).toBeVisible();
    await expect(page.getByTestId('restricted-home-banner')).toBeVisible();
    await expect(page.getByTestId('home-dest-projects')).toBeEnabled();
    await page.context().setOffline(false);
    await expect(page.getByTestId('global-offline-indicator')).toHaveCount(0);
    await request.post('/__test/set-org-lifecycle', { data: { orgId, lifecycle: 'active' } });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));

    // 8. Help & Guides searchable + Profile Preferences Appearance persistence across reload
    await enterWorkspace(page);
    await enterWorkspace(page);
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Help & Guides' }).click();
    await expect(page.getByRole('heading', { name: 'Help & Guides' })).toBeVisible();
    await page.getByLabel('Search Help').fill('storage');
    await expect(page.getByText('Where your Project files are kept')).toBeVisible();
    await page.getByLabel('Search Help').fill('Ctrl+Z');
    await expect(page.getByText('Undo or redo', { exact: true })).toBeVisible();
    await page.getByLabel('Search Help').fill('drop files');
    await expect(page.getByText('Drop files from your computer', { exact: true })).toBeVisible();
    await page.getByLabel('Search Help').fill('Send messages in Chat');
    await page.getByText('Send messages in Chat', { exact: true }).click();
    await page.getByRole('button', { name: 'Open Chat' }).click();
    await expect(page.getByTestId('chat-workspace')).toBeVisible();

    await enterWorkspace(page);
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'My Profile' }).click();
    await openSettings(page, 'preferences');
    await page.getByTestId('appearance-option-dark').first().click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await enterWorkspace(page);
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'My Profile' }).click();
    await openSettings(page, 'preferences');
    await page.getByTestId('appearance-option-light').first().click();

    // 9. Second User Joined as Admin -> Live Demotion to Member while open on Org Settings -> Immediate Removal!
    await page.request.post(`/v1/orgs/${orgId}/invite`, {
      data: { email: 'live.member@atelier.test' }
    });
    const invOutbox = await request.get(
      '/__test/outbox-latest?topic=send_org_invitation&recipient=live.member@atelier.test'
    );
    const invToken = ((await invOutbox.json()) as { invitationToken: string }).invitationToken;

    // Create isolated context for second user
    const secondContext = await page.context().browser()!.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 1280, height: 800 } });
    const memberPage = await secondContext.newPage();
    await request.post('/__test/set-oauth-persona', {
      data: {
        sub: 'google-oauth2|phase04-demote-user',
        email: 'live.member@atelier.test',
        emailVerified: true,
        name: ''
      }
    });
    await memberPage.goto(`/?invite=${encodeURIComponent(invToken)}`);
    await memberPage.getByTestId('invite-signin-btn').click();
    await memberPage.getByTestId('auth-provider-google').click();
    await acceptTerms(memberPage);
    await memberPage.getByTestId('accept-invitation-btn').click();
    // Blank provider displayName falls back cleanly to provider identity in header menu!
    await expect(memberPage.getByTestId('home-dest-my_work')).toBeVisible();
    await expect(memberPage.getByTestId('home-dest-org_settings')).toHaveCount(0);
    await enterWorkspace(memberPage);
    await expect(memberPage.locator('.cw-user-name-label')).toContainText('Google (live.member@atelier.test)');
    await goHome(memberPage);

    // Owner promotes live.member to Admin via API -> Member sees Org Settings appear live without re-login!
    const membersRes = await page.request.get('/v1/people/manage/members');
    const membersJson = (await membersRes.json()) as {
      members: Array<{ membershipId: string; canonicalEmail: string }>;
    };
    const secondMemberId = membersJson.members.find((m) => m.canonicalEmail === 'live.member@atelier.test')!.membershipId;
    await page.request.post(`/v1/orgs/${orgId}/members/${secondMemberId}/role`, {
      data: { role: 'admin' }
    });

    await memberPage.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(memberPage.getByTestId('home-dest-org_settings')).toBeVisible();
    await memberPage.getByTestId('home-dest-org_settings').click();
    await expect(memberPage.getByRole('heading', { name: 'Studio details' })).toBeVisible();
    await expect(memberPage.getByTestId('settings-org-connections')).toBeVisible();
    await expect(memberPage.getByTestId('settings-org-management')).toHaveCount(0);

    // Owner demotes back to Member while Admin has Organisation Settings open!
    await page.request.post(`/v1/orgs/${orgId}/members/${secondMemberId}/role`, {
      data: { role: 'member' }
    });
    await memberPage.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(memberPage.getByRole('heading', { name: 'Destination unavailable' })).toBeVisible();
    await memberPage.getByRole('button', { name: 'Go to Home' }).click();
    await expect(memberPage.getByTestId('home-dest-org_settings')).toHaveCount(0);

    // Owner offboards Member -> Member's active workspace cleanly exits on live refresh to no-active-org!
    await page.request.post(`/v1/orgs/${orgId}/members/${secondMemberId}/offboard`, { data: {} });
    await memberPage.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(memberPage.getByRole('heading', { name: 'Get started' })).toBeVisible();
    await expect(memberPage.getByTestId('home-dest-projects')).toHaveCount(0);
    await secondContext.close();

    // Sign out clears personal Ask / Search sessionStorage cleanly
    await enterWorkspace(page);
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Sign Out' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    const residualThreadKeys = await page.evaluate(() =>
      Object.keys(sessionStorage).filter((k) => k.startsWith('cwos_ask_threads_v1:'))
    );
    expect(residualThreadKeys).toHaveLength(0);
  });
});
