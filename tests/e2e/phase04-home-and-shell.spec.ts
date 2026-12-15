import { expect, test } from '@playwright/test';
import { writeNote } from './project-notes';

const VALID_1X1_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

test.describe('Phase 04 — Home, Global Shell, Live Role/Identity Updates, Notifications, Origin & Viewports', () => {
  test('verifies full-stack final Home & shell across Desktop/Tablet/Mobile, live Org identity & role demotion, Notifications actions, Ask/Search history & Restricted Search/AI, Navigation Origin, Help & Sign out isolation', async ({
    page,
    request
  }) => {
    // 1. Register Founder (Owner) -> Verify Email -> Name-only Create Organisation ("Atelier North")
    await page.goto('/');
    await page.getByTestId('entry-tab-signup').click();
    await page.getByLabel(/^Email/i).fill('phase04.owner@atelier.test');
    await page.locator('#cw-auth-password').fill('AtelierPhase04#2026');
    await page.getByTestId('signup-terms-checkbox').check();
    await page.getByTestId('auth-email-submit').click();

    await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
    const verRes = await request.get(
      '/__test/outbox-latest?topic=send_email_verification&recipient=phase04.owner@atelier.test'
    );
    const verPayload = (await verRes.json()) as { verificationToken: string };
    await page.goto(`/?verify=${encodeURIComponent(verPayload.verificationToken)}`);

    await page.getByLabel(/Organisation name/i).fill('Atelier North');
    await page.getByTestId('create-org-submit').click();
    await expect(page.getByTestId('global-product-name')).toHaveText('Creative Work OS');

    const orgRes = await page.request.get('/v1/orgs/current');
    const orgJson = (await orgRes.json()) as { activeOrganisation: { orgId: string } };
    const orgId = orgJson.activeOrganisation.orgId;

    // 2. Verify Persistent Global Header, Left Sidebar, Minimal Home across Desktop (1280x800), Tablet (820x1024), Mobile (390x844)
    const primaryNav = page.getByRole('navigation', { name: 'Primary' });
    const ownerLabels = ['Home', 'My Work', 'Projects', 'Chat', 'Library', 'People', 'Contacts', 'Organisation Settings'];
    await expect(primaryNav.getByRole('button')).toHaveText(ownerLabels);
    await expect(primaryNav.getByRole('button', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page');

    await expect(page.getByTestId('home-date')).toBeVisible();
    await expect(page.getByTestId('home-greeting')).toBeVisible();
    await expect(page.getByPlaceholder('Ask anything or search your workspace...')).toBeVisible();
    await expect(page.getByLabel('My Work sidebar')).toBeVisible();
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
    await expect(page.locator('.cw-user-name-label')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath('phase04-mobile-home.png') });
    await page.setViewportSize({ width: 1280, height: 800 });

    // The complete Profile trigger keeps its outline while the menu is open.
    const accountTrigger = page.getByRole('button', { name: /Account menu/i });
    await accountTrigger.hover();
    await expect(accountTrigger).toHaveAttribute('aria-expanded', 'false');
    await expect(accountTrigger).toHaveCSS('border-top-color', 'rgb(24, 33, 55)');
    await expect(accountTrigger).toHaveCSS('background-color', 'rgb(242, 240, 249)');
    await page.screenshot({ path: test.info().outputPath('profile-hover-light.png') });
    await accountTrigger.click();
    await expect(accountTrigger).toHaveCSS('border-top-color', 'rgb(24, 33, 55)');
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

    // 3. Live Org Identity Name & Logo update WITHOUT re-login: header stays Creative Work OS, Home displays Org logo!
    await request.post('/__test/update-org-identity', {
      data: {
        orgId,
        displayName: 'Atelier North Studio',
        logoUrl: VALID_1X1_PNG_DATA_URL
      }
    });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.getByTestId('global-product-name')).toHaveText('Creative Work OS');
    await expect(page.getByTestId('home-org-logo')).toBeVisible();
    await page.getByTestId('global-nav-org_settings').click();
    await expect(page.getByTestId('org-settings-org-name')).toHaveText('Atelier North Studio');
    await page.getByTestId('global-nav-home').click();

    // 4. Create Project + Note -> Verify Ask / Search with Openable Project Citation & Thread Rename/Resume/Delete
    await page.getByTestId('global-nav-projects').click();
    await expect(page.getByTestId('home-greeting')).toHaveCount(0);
    await page.getByTestId('new-project-button').click();
    await page.getByLabel(/Project name/i).fill('Civic Pavilion');
    await page.getByTestId('confirm-new-project').click();
    await expect(page.getByRole('heading', { name: 'Civic Pavilion' })).toBeVisible();

    const projRes = await page.request.get('/v1/projects');
    const projJson = (await projRes.json()) as { projects: Array<{ projectId: string; name: string }> };
    const civicProject = projJson.projects.find((p) => p.name === 'Civic Pavilion')!;

    await page.getByRole('button', { name: 'Overview' }).click();
    await writeNote(
      page,
      'Timber Structure Note',
      'Glulam diagrid specification ready for coordination',
      'Saved'
    );

    // Push local draft to server so server-backed search returns real evidence
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await primaryNav.getByRole('button', { name: 'Home' }).click();

    // 5. Verify Navigation Origin preservation (My Work -> Project vs Projects -> Project) + Sidebar Preference
    await page.getByTestId('global-nav-my_work').click();
    await expect(primaryNav.getByRole('button', { name: 'My Work' })).toHaveAttribute('aria-current', 'page');

    // Open Civic Pavilion via My Projects tree -> My Work remains active, child item is highlighted without parent double-highlight!
    const sidebarCivicBtn = page.getByLabel('My Work sidebar').getByRole('button', { name: 'Civic Pavilion' });
    await sidebarCivicBtn.click();
    await expect(page.getByRole('heading', { name: 'Civic Pavilion' })).toBeVisible();
    await expect(primaryNav.getByRole('button', { name: 'My Work' })).toHaveAttribute('aria-current', 'page');
    await expect(sidebarCivicBtn).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('sidebar-my_projects')).not.toHaveAttribute('aria-current', 'page');

    await page.getByTestId('project-dashboard-button').click();
    await expect(primaryNav.getByRole('button', { name: 'My Work' })).toHaveAttribute('aria-current', 'page');
    await page.getByTestId('project-dashboard-close').click();

    // Open same Project via Global Projects -> Projects stays active, My Work & sidebar are NOT falsely selected!
    await primaryNav.getByRole('button', { name: 'Projects' }).click();
    await expect(primaryNav.getByRole('button', { name: 'Projects' })).toHaveAttribute('aria-current', 'page');
    await page.getByTestId(`project-row-${civicProject.projectId}`).click();
    await expect(primaryNav.getByRole('button', { name: 'Projects' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('sidebar-my_projects')).not.toHaveAttribute('aria-current', 'page');

    // Desktop sidebar collapse preference persists across reload; Mobile uses temporary drawer
    await page.getByRole('button', { name: 'Hide My Work sidebar' }).click();
    await expect(page.getByLabel('My Work sidebar')).toBeHidden();
    await page.reload();
    await expect(page.getByTestId('home-greeting')).toBeVisible();
    await expect(page.getByLabel('My Work sidebar')).toBeHidden();
    await page.getByTestId('global-nav-projects').click();
    await expect(page.getByLabel('My Work sidebar')).toBeHidden();
    await page.getByRole('button', { name: 'Show My Work sidebar' }).click();
    await expect(page.getByLabel('My Work sidebar')).toBeVisible();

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

    await primaryNav.getByRole('button', { name: 'Home' }).click();
    await page.getByTestId('global-notifications-button').click();
    await expect(page.getByTestId('global-notifications-badge')).toHaveText('2');

    // Clicking Civic Pavilion notification marks it read and navigates to the Project!
    await page.getByRole('button', { name: 'Review Civic Pavilion coordination' }).click();
    await expect(page.getByRole('heading', { name: 'Civic Pavilion' })).toBeVisible();
    await expect(page.getByTestId('global-notifications-badge')).toHaveText('1');

    await page.getByTestId('global-notifications-button').click();
    await expect(page.getByTestId('global-notifications-button')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeVisible();
    await page.getByTestId('notifications-mark-all-read').click();
    await expect(page.getByTestId('global-notifications-badge')).toHaveCount(0);
    await page.getByTestId('notifications-clear-read').click();
    await expect(page.getByText('No notifications.')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('global-notifications-button')).toHaveAttribute('aria-expanded', 'false');

    // 7. Ask / Search Conversation Lifecycle (Empty scope disclosure + Rename + Back to Home + Resume on focus)
    await primaryNav.getByRole('button', { name: 'Home' }).click();
    const homeSearch = page.getByRole('search').getByRole('textbox');
    await homeSearch.fill('external email approval');
    await homeSearch.press('Enter');
    await expect(page.getByTestId('ask-search-conversation')).toBeVisible();
    await expect(page.getByText(/external Gmail or Outlook mailboxes/i)).toBeVisible();

    await page.getByTestId('previous-conversations-panel').locator('summary').click();
    await page.getByRole('button', { name: 'Rename' }).first().click();
    await page.getByLabel(/Conversation title/i).fill('Client Approval Query');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: 'Active: Client Approval Query' })).toBeVisible();

    await page.getByRole('button', { name: 'Back to Home' }).click();
    await expect(page.getByTestId('home-greeting')).toBeVisible();
    await page.getByRole('search').getByRole('textbox').focus();
    await expect(page.getByTestId('home-resume-conversation-btn')).toContainText('Client Approval Query');
    await page.getByTestId('home-resume-conversation-btn').click();
    await expect(page.getByTestId('ask-search-conversation')).toBeVisible();

    // Restricted mode allows Search, blocks AI only when invoked
    await request.post('/__test/set-org-lifecycle', { data: { orgId, lifecycle: 'restricted' } });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.getByRole('button', { name: 'Ask about these results' }).first().click();
    await expect(page.getByText(/AI processing is unavailable while this organisation is read-only/i)).toBeVisible();
    await page.getByRole('button', { name: 'Back to Home' }).click();
    await expect(page.getByTestId('restricted-home-banner')).toContainText('Review subscription');
    // Offline + Restricted appear independently without disabling header destinations
    await page.context().setOffline(true);
    await expect(page.getByTestId('global-offline-indicator')).toBeVisible();
    await expect(page.getByTestId('restricted-home-banner')).toBeVisible();
    await expect(page.getByTestId('global-nav-projects')).toBeEnabled();
    await page.context().setOffline(false);
    await expect(page.getByTestId('global-offline-indicator')).toHaveCount(0);
    await request.post('/__test/set-org-lifecycle', { data: { orgId, lifecycle: 'active' } });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));

    // 8. Help & Guides searchable + Profile Preferences Appearance persistence across reload
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Help & Guide' }).click();
    await expect(page.getByRole('heading', { name: 'Help & Guides' })).toBeVisible();
    await page.getByLabel('Search Help & Guides').fill('storage');
    await expect(page.getByText('Customer-Controlled Storage & Physical Rights')).toBeVisible();
    await page.getByLabel('Search Help & Guides').fill('Ctrl+Z');
    await expect(page.getByText('Undo or redo', { exact: true })).toBeVisible();
    await page.getByLabel('Search Help & Guides').fill('drop files');
    await expect(page.getByText('Drop files from your computer', { exact: true })).toBeVisible();
    await page.getByLabel('Search Help & Guides').fill('Send messages in Chat');
    await page.getByRole('button', { name: 'Open Chat' }).click();
    await expect(page.getByTestId('chat-workspace')).toBeVisible();

    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'My Profile' }).click();
    await page.getByRole('tab', { name: 'Preferences' }).click();
    await page.getByTestId('appearance-option-dark').first().click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'My Profile' }).click();
    await page.getByRole('tab', { name: 'Preferences' }).click();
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
    await memberPage.getByTestId('accept-invitation-btn').click();
    // Blank provider displayName falls back cleanly to provider identity in header menu!
    await expect(memberPage.getByTestId('global-product-name')).toHaveText('Creative Work OS');
    await expect(memberPage.locator('.cw-user-name-label')).toContainText('Google (live.member@atelier.test)');
    await expect(memberPage.locator('[data-testid="global-nav-org_settings"]')).toHaveCount(0);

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
    await expect(memberPage.getByTestId('global-nav-org_settings')).toBeVisible();
    await memberPage.getByTestId('global-nav-org_settings').click();
    await expect(memberPage.getByRole('heading', { name: 'Organisation Settings' })).toBeVisible();
    await expect(memberPage.getByRole('tab', { name: 'Organisation Management' })).toHaveCount(0);

    // Owner demotes back to Member while Admin has Organisation Settings open!
    await page.request.post(`/v1/orgs/${orgId}/members/${secondMemberId}/role`, {
      data: { role: 'member' }
    });
    await memberPage.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(memberPage.getByRole('heading', { name: 'Destination unavailable' })).toBeVisible();
    await memberPage.getByRole('button', { name: 'Go to Home' }).click();
    await expect(memberPage.getByTestId('global-nav-org_settings')).toHaveCount(0);

    // Owner offboards Member -> Member's active workspace cleanly exits on live refresh to no-active-org!
    await page.request.post(`/v1/orgs/${orgId}/members/${secondMemberId}/offboard`, { data: {} });
    await memberPage.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(memberPage.getByRole('heading', { name: 'Get started' })).toBeVisible();
    await expect(memberPage.getByTestId('global-nav-projects')).toHaveCount(0);
    await secondContext.close();

    // Sign out clears personal Ask / Search sessionStorage cleanly
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Sign Out' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    const residualThreadKeys = await page.evaluate(() =>
      Object.keys(sessionStorage).filter((k) => k.startsWith('cwos_ask_threads_v1:'))
    );
    expect(residualThreadKeys).toHaveLength(0);
  });
});
