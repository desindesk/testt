import { expect, test } from '@playwright/test';
import { enterWorkspace, openTab, acceptTerms, createAndOpenProject } from './adaptive-ui-helpers';
import { writeNote } from './project-notes';

test.describe('Creative Work OS — Phase 01 Full-Stack Auth, Pre-Home, Invitations & Final Home Shell E2E', () => {
  test('executes Pre-Home Email signup, verification, Name-only Create Org (30-day trial), Home & IndexedDB, Sign out, Google PKCE, Invite mismatch/acceptance & Deep Links', async ({
    page,
    request
  }) => {
    // 1. Unauthenticated visit renders calm Entry screen (NO workspace chrome or confidential Org data)
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    await expect(page.getByTestId('global-org-identity')).toHaveCount(0);

    // 2. Switch to Sign up & create Email+Password account -> lands on Email Verification Required
    await page.getByTestId('entry-tab-signup').click();
    await page.getByLabel('Full name').fill('Nora Lind');
    await page.getByLabel(/^Email/i).fill('founder.e2e@studio-north.test');
    await page.locator('#cw-auth-password').fill('StudioNorth#2026');
    await page.getByTestId('auth-email-submit').click();

    await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
    await expect(page.getByTestId('dev-verification-code')).toContainText('cwos_verify_');

    // Resend verification email updates dev code & consumes real verification link
    await expect(page.getByText('no email was sent')).toBeVisible();
    await page.getByText('Show the code').click();
    await page.getByTestId('resend-verification-btn').click();
    await expect(page.getByTestId('verification-status-message')).toBeVisible();

    const verOutboxRes = await request.get(
      '/__test/outbox-latest?topic=send_email_verification&recipient=founder.e2e@studio-north.test'
    );
    const verPayload = (await verOutboxRes.json()) as { verificationToken: string };
    await expect(page.getByTestId('dev-verification-code')).toHaveText(verPayload.verificationToken);
    await page.goto(`/?verify=${encodeURIComponent(verPayload.verificationToken)}`);

    // 3. Verified no-active-Org sees Name-only Create Organisation form + 30-day trial notice
    await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();
    await expect(page.getByText(/Free for 30 days, no payment card needed\./)).toBeVisible();
    await page.getByLabel('What is your studio called?').fill('Studio North');
    await page.getByTestId('create-org-submit').click();

    // 4. Enters the standalone Home: name, greeting, composer and module row; no sidebar or workspace tabs
    await expect(page.getByTestId('global-org-name')).toHaveText('Studio North');
    await expect(page.getByRole('heading', { name: /^Home$/i })).toHaveCount(0);
    const primary = page.getByRole('navigation', { name: 'Primary' });
    const dock = page.getByRole('navigation', { name: 'Workspace destinations' });
    await expect(primary).toHaveCount(0);
    await expect(page.locator('.cw-sidebar')).toHaveCount(0);
    const ownerNav = ['Workspace', 'Projects', 'Library', 'People', 'Contacts', 'Organisation Settings'];
    const memberNav = ['Workspace', 'Projects', 'Library', 'People', 'Contacts'];
    await expect(dock.getByRole('button')).toHaveText(ownerNav);
    await expect(page.getByTestId('home-greeting')).toBeVisible();
    await expect(page.getByPlaceholder('Ask or search your workspace...')).toBeVisible();

    for (const [name, width] of [['desktop', 1280], ['tablet', 820], ['mobile', 375]] as const) {
      await page.setViewportSize({ width, height: 800 });
      await expect(dock.getByRole('button')).toHaveText(ownerNav);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: test.info().outputPath(name + '-home.png') });
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const bootstrapUrl = '**/v1/auth/bootstrap*';
    await page.route(bootstrapUrl, async intercepted => {
      const original = await intercepted.fetch();
      const dto = await original.json();
      dto.activeMembership.role = 'member';
      dto.activeMembership.isPrimaryOwner = false;
      dto.activeMembership.orgLifecycle = 'restricted';
      dto.nextDestination = 'workspace_restricted';
      await intercepted.fulfill({ json: dto });
    });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(dock.getByRole('button')).toHaveText(memberNav);
    await expect(page.getByTestId('restricted-home-banner')).toContainText('This organisation is read-only. You can still view and search existing work.');
    await expect(page.getByRole('button', { name: /Review subscription/i })).toHaveCount(0);
    await page.context().setOffline(true);
    await expect(page.getByTestId('global-offline-indicator')).toBeVisible();
    await expect(page.getByTestId('restricted-home-banner')).toBeVisible();
    for (const button of await dock.getByRole('button').all()) await expect(button).toBeEnabled();
    await page.unroute(bootstrapUrl);
    await page.context().setOffline(false);
    await expect(page.getByTestId('global-offline-indicator')).toHaveCount(0);
    await expect(dock.getByRole('button')).toHaveText(ownerNav);

    const composer = page.getByRole('search').getByRole('textbox');
    await composer.fill('material selection');
    await composer.press('Enter');
    await expect(page.getByTestId('ai-search-window')).toContainText('Nothing matched these words');
    await page.getByTestId('ai-new-chat').click();
    await expect(page.getByTestId('ask-search-conversation')).toContainText('Type words to find something');
    await page.getByTestId('ai-close').click();
    await dock.getByRole('button', { name: 'Workspace' }).click();
    await page.getByTestId('global-notifications-button').click();
    await expect(page.getByRole('radiogroup', { name: 'Notification filter' }).getByText('Unread', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'View All Notifications' }).click();
    await primary.getByRole('button', { name: 'Home' }).click();

    // Navigate to Projects -> Create Project -> ProjectShell + Dashboard + Overview IndexedDB persistence
    await page.getByTestId('home-dest-projects').click();
    await expect(primary).toBeVisible();
    await expect(page.getByLabel('Workspace sidebar')).toBeVisible();

    await expect(page.locator('[aria-label="Workspace sections"] [data-testid^="sidebar-"]')).toHaveText(['My Files', 'Boards', 'Tasks', 'Schedule', 'Meetings', 'Chat']);
    await expect(page.getByTestId('sidebar-pin-section')).toHaveCount(0);
    await page.getByRole('button', { name: 'Collapse Workspace sidebar' }).click();
    // The sidebar stays as a narrow row of icons, each with its name for a screen reader.
    await expect(page.getByLabel('Workspace sidebar')).toHaveCSS('width', '56px');
    await expect(page.getByRole('button', { name: 'Schedule', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Expand Workspace sidebar' }).click();
    await expect(page.getByLabel('Workspace sidebar')).toHaveCSS('width', '220px');
    await createAndOpenProject(page, 'Harbour Gallery');

    await expect(page.getByRole('heading', { name: 'Harbour Gallery' })).toBeVisible();

    await page.getByTestId('project-dashboard-button').click();
    // The tabs stay, so the way back is where it always is (UX-118).
    await expect(page.getByRole('navigation', { name: 'Project destinations' })).toBeVisible();
    await expect(page.getByTestId('project-dashboard-button')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('textbox', { name: 'Ask or search this Project' })).toBeVisible();
    const dashSearch = page.getByRole('search').getByRole('textbox');
    await expect(dashSearch).toHaveCount(1);
    await dashSearch.fill('materials');
    await dashSearch.press('Enter');
    await expect(page.getByText(/^Nothing matched these words/)).toBeVisible();
    await expect(page.getByTestId('ai-search-window')).toHaveAttribute('data-mode', 'docked');
    await page.getByTestId('ai-close').click();
    await openTab(page, 'notes');
    await writeNote(page, 'Facade Material Note', 'Terracotta rainscreen panel', 'Saved');

    // Profile dirty guard -> Cancel -> Discard
    await enterWorkspace(page);
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Profile' }).click();
    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel(/Name/i).fill('Asha Edited');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('You have unsaved changes.')).toBeVisible();
    await page.getByRole('button', { name: 'Discard', exact: true }).click();

    // Create an Invitation as Owner via authenticated API cookie before signing out
    const orgRes = await page.request.get('/v1/orgs/current');
    const orgJson = (await orgRes.json()) as { activeOrganisation: { orgId: string } };
    const createdOrgId = orgJson.activeOrganisation.orgId;

    await page.request.post(`/v1/orgs/${createdOrgId}/invite`, {
      data: { email: 'google-e2e@studio.test' }
    });
    const invOutboxRes = await request.get(
      '/__test/outbox-latest?topic=send_org_invitation&recipient=google-e2e@studio.test'
    );
    const invPayload = (await invOutboxRes.json()) as { invitationToken: string };

    // 5. Sign out clears IndexedDB, revokes session, and prevents reload restoration
    await enterWorkspace(page);
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

    const idbCountAfterSignOut = await page.evaluate(async () => {
      return new Promise<number>((resolve) => {
        const req = indexedDB.open('cwos_browser_offline_v1');
        req.onsuccess = () => {
          const db = req.result;
          const storesToCheck = ['local_records_v2', 'pending_ops_v2', 'sync_conflicts_v3', 'quarantine_v3'].filter(
            (name) => db.objectStoreNames.contains(name)
          );
          if (storesToCheck.length === 0) {
            resolve(0);
            return;
          }
          const tx = db.transaction(storesToCheck, 'readonly');
          let total = 0;
          let completed = 0;
          for (const storeName of storesToCheck) {
            const getAll = tx.objectStore(storeName).getAll();
            getAll.onsuccess = () => {
              total += (getAll.result as unknown[]).length;
              completed += 1;
              if (completed === storesToCheck.length) resolve(total);
            };
            getAll.onerror = () => {
              completed += 1;
              if (completed === storesToCheck.length) resolve(total);
            };
          }
        };
        req.onerror = () => resolve(0);
      });
    });
    expect(idbCountAfterSignOut).toBe(0);

    // 6. Protected deep link to unauthorised project while signed out -> hidden before auth, safe unavailable after login
    await page.goto('/projects/99999999-9999-4999-8999-999999999999/work-space');
    await expect(page.getByTestId('preserved-deeplink-notice')).toBeVisible();
    await page.getByLabel(/^Email/i).fill('founder.e2e@studio-north.test');
    await page.locator('#cw-auth-password').fill('StudioNorth#2026');
    await page.getByTestId('auth-email-submit').click();
    await expect(page.getByTestId('deep-link-unavailable-view')).toBeVisible();
    await page.getByTestId('deeplink-go-home-btn').click();
    await expect(page.getByTestId('global-org-name')).toHaveText('Studio North');

    // Sign out again and test Invitation Arrival -> Mismatch -> Switch Account -> Google PKCE -> Accept!
    await page.getByTestId('home-dest-my_work').click();
    await enterWorkspace(page);
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();

    await page.goto(`/?invite=${encodeURIComponent(invPayload.invitationToken)}`);
    await expect(page.getByTestId('invitation-acceptance-view')).toBeVisible();
    await page.getByTestId('invite-signin-btn').click();
    await expect(page.getByTestId('preserved-invite-notice')).toBeVisible();

    // Sign in with wrong account -> identity_mismatch shown
    await page.getByLabel(/^Email/i).fill('founder.e2e@studio-north.test');
    await page.locator('#cw-auth-password').fill('StudioNorth#2026');
    await page.getByTestId('auth-email-submit').click();
    await expect(page.getByText(/sent to another email address/i)).toBeVisible();

    // Switch account -> sign in via Google OAuth PKCE redirect as invited email -> accept invitation!
    await page.getByTestId('switch-account-btn').click();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

    await request.post('/__test/set-oauth-persona', {
      data: {
        sub: 'google-oauth2|e2e-google-1',
        email: 'google-e2e@studio.test',
        emailVerified: true,
        cancel: false
      }
    });
    await page.getByTestId('auth-provider-google').click();
    await acceptTerms(page);

    // Should land on eligible Invitation acceptance showing Studio North & Accept Invitation!
    await expect(page.getByRole('heading', { name: 'Join Studio North' })).toBeVisible();
    await page.getByTestId('accept-invitation-btn').click();

    // Member joins Studio North -> enters Home without Org Settings visibility!
    await expect(page.getByTestId('global-org-name')).toHaveText('Studio North');
    await expect(page.getByTestId('home-dest-my_work')).toBeVisible();
    await expect(page.getByTestId('home-dest-org_settings')).toHaveCount(0);
  });
});
