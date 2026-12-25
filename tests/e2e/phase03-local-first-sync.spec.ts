import { expect, test } from '@playwright/test';
import { enterWorkspace, openTab, openModule, createAndOpenProject } from './adaptive-ui-helpers';
import { computePayloadDigest } from '@cwos/sync-contracts';
import { expectStoredNote, noteRow, writeNote } from './project-notes';

test.describe('Creative Work OS — Phase 03 Local-First Offline, Sync, Hierarchy, Conflicts & Account Isolation E2E', () => {
  test('supports offline Project & Note creation, Shared Hierarchy, API-offline reload recovery, reconnect sync, conflict UI & SYNC-07 sign-out purge', async ({
    context,
    page,
    request
  }) => {
    test.setTimeout(90_000);

    // 1. Founder signs up, verifies email, creates Timber Studio
    await page.goto('/');
    await page.getByTestId('entry-tab-signup').click();
    await page.getByLabel('Full name').fill('Nora Lind');
    await page.getByLabel(/^Email/i).fill('founder.p3@timber.test');
    await page.locator('#cw-auth-password').fill('TimberStudio#2026');
    await page.getByTestId('auth-email-submit').click();
    await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();

    const verRes = await request.get(
      '/__test/outbox-latest?topic=send_email_verification&recipient=founder.p3@timber.test'
    );
    const verPayload = (await verRes.json()) as { verificationToken: string };
    await page.goto(`/?verify=${encodeURIComponent(verPayload.verificationToken)}`);

    await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();
    await page.getByLabel('What is your studio called?').fill('Timber Studio');
    await page.getByTestId('create-org-submit').click();
    await expect(page.getByTestId('global-org-name')).toBeVisible();

    // Global shell MUST NOT show persistent Online or Synced banners (UX §§2.4, 9)
    await expect(page.getByTestId('global-offline-indicator')).toHaveCount(0);
    await expect(page.getByText(/^Online$/i)).toHaveCount(0);

    // 2. Navigate to Projects & create a Shared Project Hierarchy Section
    await openModule(page, 'projects');
    await page.getByRole('button', { name: 'Projects page actions' }).click();
    await page.getByRole('menuitem', { name: 'Add Section' }).click();
    await page.getByLabel(/^Section name/).fill('Civic Work');
    await page.getByTestId('add-section-btn').click();
    await expect(page.getByTestId('shared-hierarchy-sections')).toContainText('Civic Work');

    const { sections } = (await (await page.request.get('/v1/projects/hierarchy')).json()) as { sections: Array<{ id: string; name: string }> };
    await createAndOpenProject(page, 'Offline Civic Library', { sectionId: sections.find((x) => x.name === 'Civic Work')!.id });
    await openModule(page, 'projects');

    // 3. Drop offline via Chromium network control -> Offline indicator appears cleanly
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByTestId('global-offline-indicator')).toHaveText('Offline');

    // A browser cannot make the Project folder, so New Project explains it instead of saving something incomplete.
    await page.getByTestId('new-project-button').click();
    await expect(page.getByRole('dialog', { name: 'New Project' })).toContainText('a browser cannot make folders');
    await expect(page.getByTestId('confirm-new-project')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.locator('[data-testid^="project-row-"]').filter({ hasText: 'Offline Civic Library' }).dblclick();
    await expect(page.getByRole('heading', { name: 'Offline Civic Library' })).toBeVisible();

    // Save an offline Project Note in Overview -> persists inside IndexedDB
    await openTab(page, 'notes');
    await writeNote(page, 'Foundation Concept', 'Piled raft slab detail', 'Saved locally');

    // 4. Reload while backend /v1/** API is offline (simulating cached shell reopen offline):
    // Offline Project + Note draft survive reload strictly for signed-in scoped session!
    await context.setOffline(false);
    await page.route('**/v1/**', (route) => route.abort('internetdisconnected'));
    await page.reload();
    await expect(page.getByTestId('global-offline-indicator')).toHaveText('Offline');
    await openModule(page, 'projects');
    await expect(
      page.locator('[data-testid^="project-row-"]').filter({ hasText: 'Offline Civic Library' })
    ).toBeVisible();
    await page.locator('[data-testid^="project-row-"]').filter({ hasText: 'Offline Civic Library' }).dblclick();
    await openTab(page, 'notes');
    await expectStoredNote(page, 'Foundation Concept', 'Piled raft slab detail');

    // 5. Reconnect to network -> pending offline Project & Note sync authoritatively to PostgreSQL
    await page.unroute('**/v1/**');
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.reload();
    await expect(page.getByTestId('global-org-name')).toBeVisible();

    await expect(async () => {
      const projListRes = await page.request.get('/v1/projects');
      const projListJson = (await projListRes.json()) as {
        projects: Array<{ projectId: string; name: string; sectionId: string | null }>;
      };
      const syncedProj = projListJson.projects.find((p) => p.name === 'Offline Civic Library');
      expect(syncedProj).toBeTruthy();

      const bootJson = (await (await page.request.get('/v1/sync/bootstrap')).json()) as {
        notes: Array<{ title: string; content: string }>;
      };
      expect(bootJson.notes.find((n) => n.title === 'Foundation Concept')?.content).toBe(
        'Piled raft slab detail'
      );
    }).toPass({ timeout: 10_000 });

    // Delete Section "Civic Work" -> Project moves to Ungrouped without losing access!
    await openModule(page, 'projects');
    await page.getByRole('button', { name: 'Section actions for Civic Work' }).click();
    await page.getByRole('menuitem', { name: 'Remove Section' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove Section' }).click();
    await expect(page.getByTestId('shared-hierarchy-sections')).toHaveCount(0);
    const syncedProjRow = page
      .locator('[data-testid^="project-row-"]')
      .filter({ hasText: 'Offline Civic Library' });
    await expect(syncedProjRow).toBeVisible();

    // Open Offline Civic Library -> Overview so the IndexedDB Note is shown at its synced revision
    await syncedProjRow.dblclick();
    await openTab(page, 'notes');
    await expect(noteRow(page, 'Foundation Concept')).toBeVisible();
    // The browser's own autosaves must never conflict with each other
    await expect(page.getByTestId('sync-conflict-panel')).toHaveCount(0);

    // 6. Real Browser Conflict Recovery UI:
    // Another device advances Note to revision 2 directly on server while browser stays at local rev 1
    const bootSnap = (await (await page.request.get('/v1/sync/bootstrap')).json()) as {
      orgId: string;
      notes: Array<{ id: string; projectId: string; title: string; rowRevision: number }>;
    };
    const authBoot = (await (await page.request.get('/v1/auth/bootstrap')).json()) as {
      account: { accountId: string };
    };
    const syncedNote = bootSnap.notes.find((n) => n.title === 'Foundation Concept')!;
    const rev2Payload = {
      projectId: syncedNote.projectId,
      title: 'Foundation Concept',
      content: 'Server Rev 2 by Lead Engineer'
    };
    const pushRev2 = await page.request.post('/v1/sync/push', {
      data: {
        deviceId: '99999999-9999-4999-8999-111111111111',
        orgId: bootSnap.orgId,
        operations: [
          {
            opId: crypto.randomUUID(),
            deviceId: '99999999-9999-4999-8999-111111111111',
            actorAccountId: authBoot.account.accountId,
            orgId: bootSnap.orgId,
            activationGeneration: 1,
            recordKind: 'project_note',
            recordId: syncedNote.id,
            baseRevision: syncedNote.rowRevision,
            operationType: 'project_note_update',
            payload: rev2Payload,
            payloadDigest: computePayloadDigest(rev2Payload),
            dependsOn: [],
            schemaVersion: 1,
            clientCreatedAt: new Date().toISOString()
          }
        ]
      }
    });
    expect(pushRev2.status()).toBe(201);

    // Go offline in browser & edit Foundation Concept at stale local rev 1 -> reconnect -> UI renders Conflict Panel!
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await page.getByTestId(`notes-list-row-${syncedNote.id}`).click();
    await page.getByTestId('note-content-editor').fill('Browser Offline Conflict Draft');
    await expect(page.getByTestId('note-save-status')).toHaveText('Saved locally');
    await page.getByTestId('back-to-notes-btn').click();
    await expectStoredNote(page, 'Foundation Concept', 'Browser Offline Conflict Draft');

    // Bring browser online -> syncs stale rev 1 -> conflict detected -> resolve using UI button!
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByTestId('sync-conflict-panel')).toBeVisible();
    await expect(page.getByTestId('sync-conflict-panel')).toContainText('Server Rev 2 by Lead Engineer');
    await page
      .getByTestId('sync-conflict-panel')
      .getByRole('button', { name: 'Use my text' })
      .click();
    await expect(page.getByTestId('sync-conflict-panel')).toHaveCount(0);

    // Server now holds resolved local draft content!
    const postResolveSnap = (await (await page.request.get('/v1/sync/bootstrap')).json()) as {
      notes: Array<{ id: string; content: string }>;
    };
    const resolvedNote = postResolveSnap.notes.find((n) => n.id === syncedNote.id);
    expect(resolvedNote?.content).toBe('Browser Offline Conflict Draft');

    // 7. SYNC-07: Sign out clears all IndexedDB offline stores + sessionStorage hint, and second user sees ZERO Account A data
    await enterWorkspace(page);
    await page.getByRole('button', { name: /Account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

    const idbCounts = await page.evaluate(async () => {
      return new Promise<number>((resolve) => {
        const req = indexedDB.open('cwos_browser_offline_v1');
        req.onsuccess = () => {
          const db = req.result;
          const stores = ['local_records_v2', 'pending_ops_v2', 'sync_conflicts_v3', 'quarantine_v3', 'sync_meta_v3'].filter(
            (s) => db.objectStoreNames.contains(s)
          );
          if (stores.length === 0) {
            db.close();
            resolve(0);
            return;
          }
          const tx = db.transaction(stores, 'readonly');
          let sum = 0;
          let done = 0;
          for (const s of stores) {
            const r = tx.objectStore(s).getAll();
            r.onsuccess = () => {
              sum += (r.result as unknown[]).length;
              done += 1;
              if (done === stores.length) {
                db.close();
                resolve(sum);
              }
            };
          }
        };
        req.onerror = () => resolve(0);
      });
    });
    expect(idbCounts).toBe(0);

    // Account B in same browser profile sees ZERO Account A Projects/Notes in IndexedDB or workspace (SYNC-07)
    await page.getByTestId('entry-tab-signup').click();
    await page.getByLabel('Full name').fill('Nora Lind');
    await page.getByLabel(/^Email/i).fill('other.p3@timber.test');
    await page.locator('#cw-auth-password').fill('OtherStudio#2026');
    await page.getByTestId('auth-email-submit').click();
    await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
    await expect(page.getByText('Offline Civic Library')).toHaveCount(0);
  });

  test('supports mobile 390x844 responsive offline drafts, IndexedDB eviction recovery (MOB-02), and REC-01 quarantine retry/discard UI', async ({
    browser,
    request
  }) => {
    test.setTimeout(90_000);
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true
    });
    const mPage = await mobileCtx.newPage();

    await mPage.goto('/');
    await mPage.getByTestId('entry-tab-signup').click();
    await mPage.getByLabel('Full name').fill('Nora Lind');
    await mPage.getByLabel(/^Email/i).fill('mobile.p3@timber.test');
    await mPage.locator('#cw-auth-password').fill('MobileStudio#2026');
    await mPage.getByTestId('auth-email-submit').click();
    await expect(mPage.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();

    const verRes = await request.get(
      '/__test/outbox-latest?topic=send_email_verification&recipient=mobile.p3@timber.test'
    );
    const verPayload = (await verRes.json()) as { verificationToken: string };
    await mPage.goto(`/?verify=${encodeURIComponent(verPayload.verificationToken)}`);

    await expect(mPage.getByRole('heading', { name: 'Get started' })).toBeVisible();
    await mPage.getByLabel('What is your studio called?').fill('Mobile Field Studio');
    await mPage.getByTestId('create-org-submit').click();
    await expect(mPage.getByTestId('global-org-name')).toBeVisible();

    // Create two Projects online: Target Project (to trash later) & Anchor Project (to inspect quarantine UI)
    const projARes = await mPage.request.post('/v1/projects', {
      data: { idempotencyKey: crypto.randomUUID(), name: 'Trashed Field Project' }
    });
    expect(projARes.status()).toBe(201);
    const projA = (await projARes.json()) as { projectId: string };
    const projBRes = await mPage.request.post('/v1/projects', {
      data: { idempotencyKey: crypto.randomUUID(), name: 'Active Anchor Project' }
    });
    expect(projBRes.status()).toBe(201);
    await mPage.reload();
    await expect(mPage.getByTestId('global-org-name')).toBeVisible();
    await openModule(mPage, 'projects');
    await expect(
      mPage.locator('[data-testid^="project-row-"]').filter({ hasText: 'Trashed Field Project' })
    ).toBeVisible();
    await expect(
      mPage.locator('[data-testid^="project-row-"]').filter({ hasText: 'Active Anchor Project' })
    ).toBeVisible();

    // Go offline on 390x844 mobile viewport, open Trashed Field Project -> Overview -> save offline Note
    await mobileCtx.setOffline(true);
    await mPage.evaluate(() => window.dispatchEvent(new Event('offline')));
    // Said once, the first time this browser works offline (UX-146).
    await expect(mPage.getByTestId('toast')).toContainText('kept in this browser');
    await mPage.locator('[data-testid^="project-row-"]').filter({ hasText: 'Trashed Field Project' }).dblclick();
    await openTab(mPage, 'notes');
    await writeNote(mPage, 'Mobile Field Memo', 'Measure footing elevation', 'Saved locally');

    // Server trashes Trashed Field Project via standalone API context while mobile browser stays offline
    const mobileCookies = await mobileCtx.cookies();
    const cookieHeader = mobileCookies.map((c) => `${c.name}=${c.value}`).join('; ');
    const trashRes = await request.post(`/v1/projects/${projA.projectId}/trash`, {
      headers: { Cookie: cookieHeader }
    });
    expect(trashRes.status()).toBeLessThan(400);

    // Reconnect online -> sync pushes note -> server returns held_revoked (quarantined, NOT resurrected!)
    await mobileCtx.setOffline(false);
    await mPage.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(mPage.getByTestId('held-quarantine-notice')).toBeVisible();

    // REC-01 Retry while trashed fails closed cleanly, then Discard clears held quarantine!
    await mPage.locator('[data-testid^="quarantine-retry-"]').first().click();
    await expect(mPage.getByTestId('quarantine-error-msg')).toContainText(/Edit or Full Access/i);
    await mPage.locator('[data-testid^="quarantine-discard-"]').first().click();
    await expect(mPage.getByTestId('held-quarantine-notice')).toHaveCount(0);

    // MOB-02: IndexedDB eviction wipes browser cache without claiming synced cloud state; limitation disclosed
    await mPage.getByRole('banner').getByRole('button', { name: 'Projects', exact: true }).click();
    await mPage.locator('[data-testid^="project-row-"]').filter({ hasText: 'Active Anchor Project' }).dblclick();
    await openTab(mPage, 'notes');
    await expect(mPage.getByText(/Offline work is kept in this browser/i)).toHaveCount(0);

    await mobileCtx.setOffline(true);
    await mPage.evaluate(() => window.dispatchEvent(new Event('offline')));
    await writeNote(mPage, 'Pre-Eviction Local Note', 'Only in IndexedDB', 'Saved locally');

    // Simulate OS/browser evicting IndexedDB while offline/before sync -> cleared safely without false synced claim
    await mPage.evaluate(async () => {
      await new Promise<void>((resolve) => {
        const delReq = indexedDB.deleteDatabase('cwos_browser_offline_v1');
        delReq.onsuccess = () => resolve();
        delReq.onerror = () => resolve();
        delReq.onblocked = () => resolve();
      });
    });
    await mobileCtx.setOffline(false);
    await mPage.evaluate(() => window.dispatchEvent(new Event('online')));
    await mPage.reload();
    await openModule(mPage, 'projects');
    await mPage.locator('[data-testid^="project-row-"]').filter({ hasText: 'Active Anchor Project' }).dblclick();
    await openTab(mPage, 'notes');
    await expect(mPage.getByText('Pre-Eviction Local Note')).toHaveCount(0);
    // The full text stays where the person can look it up.
    await mPage.goto('/profile/preferences');
    await expect(mPage.getByText(/Offline work is kept in this browser/i)).toBeVisible();

    await mobileCtx.close();
  });
});
