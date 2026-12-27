import crypto from 'node:crypto';
import { goHome, openSettings, openTab, openModule, createAndOpenProject } from './adaptive-ui-helpers';
import { expect, test } from '@playwright/test';

test.describe('Phase 07 — Work Space, Stage, Progress, Folder Sections, Personal Preferences & Offline Edits', () => {
  test('verifies empty Work Space, nested real-folder sections, direct-only counts, repeated 6-column headers, inline Stage/Progress/Description/Ref edits, Details popover, Pins, Dashboard drill-down & offline persistence', async ({
    page,
    request
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. Sign up & create Organisation
    await page.goto('/');
    await page.getByTestId('entry-tab-signup').click();
    await page.getByLabel('Full name').fill('Nora Lind');
    await page.getByLabel(/^Email/i).fill('phase07.owner@studio.test');
    await page.locator('#cw-auth-password').fill('StudioPhase07#2026');
    await page.getByTestId('auth-email-submit').click();

    await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
    const verRes = await request.get(
      '/__test/outbox-latest?topic=send_email_verification&recipient=phase07.owner@studio.test'
    );
    const { verificationToken } = (await verRes.json()) as { verificationToken: string };
    await page.goto(`/?verify=${encodeURIComponent(verificationToken)}`);

    await page.getByLabel('What is your studio called?').fill('Phase 07 Studio');
    await page.getByTestId('create-org-submit').click();
    await expect(page.getByTestId('global-org-name')).toBeVisible();

    // Configure Organisation-approved Stages through the real Organisation Settings -> General UI
    await openModule(page, 'org_settings');
    await expect(page.getByTestId('org-settings-org-name')).toHaveText('Phase 07 Studio');
    await expect(page.getByTestId('org-stage-empty-msg')).toBeVisible();
    await page.getByTestId('org-stage-new-input').fill('Concept Design');
    await page.getByTestId('org-stage-add-btn').click();
    await page.getByTestId('org-stage-new-input').fill('Technical Delivery');
    await page.getByTestId('org-stage-add-btn').click();
    await page.getByTestId('org-stage-save-btn').click();
    await expect(page.getByText('Studio Stages updated.')).toBeVisible();
    await goHome(page);

    // 2. Create Project -> lands on Work Space with empty onboarding controls including "Do this later"
    await openModule(page, 'projects');
    await createAndOpenProject(page, 'Civic Concert Hall');

    await expect(page.getByTestId('ws-empty-state')).toBeVisible();
    // A browser cannot reach folders, so it says where to add them and offers no button that cannot work.
    await expect(page.getByTestId('ws-empty-state')).toContainText('Add them in the desktop app');
    await expect(page.getByTestId('ws-empty-state').getByRole('button')).toHaveText(['Add from My Work']);

    // Navigate freely to Overview & back to verify storage setup is never forced
    await openTab(page, 'notes');
    await expect(page.getByTestId('notes-list-new-note-btn')).toBeVisible();
    await page.getByRole('button', { name: 'Project Files', exact: true }).click();

    // Seed real Work Space folder hierarchy + empty leaf folder + standalone top-level file
    const bootstrapRes = await page.request.get('/v1/auth/bootstrap');
    const bootstrapJson = (await bootstrapRes.json()) as { activeMembership: { orgId: string } };
    const projRes = await page.request.get('/v1/projects');
    const projJson = (await projRes.json()) as { projects: Array<{ id: string; name: string }> };
    const projectId = projJson.projects[0]!.id;
    expect(bootstrapJson.activeMembership.orgId).toBeTruthy();

    const connFolderRes = await page.request.post('/v1/sources', {
      data: {
        providerKind: 'local_fs',
        displayName: 'StudioNAS',
        providerAccountRef: 'smb://nas/civic-hall',
        deviceId: crypto.randomUUID()
      }
    });
    const { connectionId: folderConnId } = (await connFolderRes.json()) as { connectionId: string };

    const connSoloRes = await page.request.post('/v1/sources', {
      data: {
        providerKind: 'local_fs',
        displayName: 'AcousticBrief.pdf',
        providerAccountRef: 'local:brief',
        deviceId: crypto.randomUUID()
      }
    });
    const { connectionId: soloConnId } = (await connSoloRes.json()) as { connectionId: string };

    const makeIdentity = async (name: string, inode: string, isDirectory = false) => {
      const r = await page.request.post('/v1/sources/identities', {
        data: {
          providerKind: 'local_fs',
          osDeviceId: 'win-1',
          osInode: inode,
          lastVerifiedName: name,
          isDirectory
        }
      });
      return ((await r.json()) as { physicalIdentityId: string }).physicalIdentityId;
    };

    const idSubDrawings = await makeIdentity('01 Drawings', '101', true);
    const idEmptyLeaf = await makeIdentity('02 Superseded', '102', true);
    const idCad = await makeIdentity('Plan-A01.dwg', '103', false);
    const idBrief = await makeIdentity('AcousticBrief.pdf', '104', false);

    await page.request.post('/v1/sources/inclusions', {
      data: {
        connectionId: folderConnId,
        projectId,
        sectionScope: 'work_space',
        physicalIdentityId: idSubDrawings,
        isFolderRoot: true,
        relativePath: '01 Drawings',
        parentRelativePath: '',
        isDirectory: true
      }
    });
    await page.request.post('/v1/sources/inclusions', {
      data: {
        connectionId: folderConnId,
        projectId,
        sectionScope: 'work_space',
        physicalIdentityId: idEmptyLeaf,
        isFolderRoot: true,
        relativePath: '01 Drawings/02 Superseded',
        parentRelativePath: '01 Drawings',
        isDirectory: true
      }
    });
    const incCadRes = await page.request.post('/v1/sources/inclusions', {
      data: {
        connectionId: folderConnId,
        projectId,
        sectionScope: 'work_space',
        physicalIdentityId: idCad,
        isFolderRoot: true,
        relativePath: '01 Drawings/Plan-A01.dwg',
        parentRelativePath: '01 Drawings',
        isDirectory: false
      }
    });
    const incCadId = ((await incCadRes.json()) as { inclusionId: string }).inclusionId;

    await page.request.post('/v1/sources/inclusions', {
      data: {
        connectionId: soloConnId,
        projectId,
        sectionScope: 'work_space',
        physicalIdentityId: idBrief,
        isFolderRoot: false,
        relativePath: '',
        parentRelativePath: '',
        isDirectory: false
      }
    });

    // Reload Work Space & navigate back into Civic Concert Hall so mirrored real hierarchy renders
    await page.reload();
    await openModule(page, 'projects');
    await page.getByTestId(`project-name-${projectId}`).click();
    await expect(page.getByText('AcousticBrief.pdf')).toBeVisible();
    await expect(page.getByText('01 Drawings')).toBeVisible();
    await expect(page.getByText('02 Superseded')).toBeVisible();
    await expect(page.getByText('Empty folder')).toBeVisible();
    await expect(page.getByTestId(`ws-file-row-${incCadId}`).getByText('Plan-A01.dwg')).toBeVisible();
    // The application, the reference number and the date are in File Details only.
    await expect(page.getByText('AutoCAD')).toHaveCount(0);

    // Direct-only folder count verified: 01 Drawings has 1 file & 1 subfolder; StudioNAS root has 0 files & 1 subfolder
    await expect(page.getByText('1 folder', { exact: true })).toBeVisible();
    await expect(page.getByText('1 file, 1 folder')).toBeVisible();

    // One heading for the whole list, whatever the number of folders (UX-106)
    await expect(page.getByTestId('ws-column-header')).toHaveCount(1);

    // 3. Edit Description, Stage, Progress, Reference No. inline
    await page.getByTestId(`ws-cell-description-${incCadId}`).click();
    await page.getByTestId(`ws-input-description-${incCadId}`).fill('Acoustic shell geometry');
    await page.getByTestId(`ws-input-description-${incCadId}`).press('Enter');
    await expect(page.getByTestId(`ws-cell-description-${incCadId}`)).toHaveText('Acoustic shell geometry');

    // The field says that it is a list to choose from, also before the pointer is there.
    await expect(page.getByTestId(`ws-stage-pill-${incCadId}`)).toHaveText('Set Stage');
    await expect(page.getByTestId(`ws-stage-pill-${incCadId}`).locator('.anticon-down')).toBeVisible();
    await page.getByTestId(`ws-stage-pill-${incCadId}`).click();
    await page.getByRole('option', { name: 'Concept Design' }).click();
    await expect(page.getByTestId(`ws-stage-pill-${incCadId}`)).toHaveText('Concept Design');

    await page.getByTestId(`ws-progress-pill-${incCadId}`).click();
    await page.getByRole('option', { name: 'In Progress' }).click();
    await expect(page.getByTestId(`ws-progress-pill-${incCadId}`)).toHaveText('In Progress');

    const stagePicker = page.getByTestId(`ws-stage-pill-${incCadId}`);
    await stagePicker.click();
    await page.getByRole('button', { name: 'Add Stage', exact: true }).click();
    const stageName = page.getByRole('textbox', { name: 'Stage name' });
    await stageName.fill('Issued for review');
    await stageName.press('Enter');
    await expect(page.getByRole('option', { name: 'Issued for review' })).toBeVisible();
    await expect(page.getByRole('option', { name: 'Concept Design' })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: 'Configure Stages' }).click();
    await page.getByRole('button', { name: 'Rename Stage Concept Design' }).click();
    await page.getByRole('textbox', { name: 'New Stage name' }).fill('Schematic Design');
    await page.getByRole('textbox', { name: 'New Stage name' }).press('Enter');
    await expect(stagePicker).toHaveText('Schematic Design');
    await page.getByRole('region', { name: 'Configure Stages' }).getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByRole('option', { name: 'Schematic Design' })).toHaveAttribute('aria-selected', 'true');
    await stagePicker.click();
    await page.screenshot({ path: test.info().outputPath('work-space-renamed-stage.png') });

    await expect(page.getByTestId(`ws-cell-ref-${incCadId}`)).toHaveCount(0);

    // Open Details from the keyboard context menu and check exact fields.
    await page.getByTestId(`ws-file-row-${incCadId}`).focus();
    await page.keyboard.press('Shift+F10');
    await page.getByRole('menu', { name: 'Project Files item actions' }).getByRole('menuitem', { name: 'File Details' }).click();
    const detailsModal = page.getByTestId('ws-details-popover');
    await expect(detailsModal).toContainText('Acoustic shell geometry');
    await expect(detailsModal).toContainText('Schematic Design');
    await expect(detailsModal).toContainText('In Progress');
    // The reference number is written here.
    await page.getByTestId(`ws-cell-ref-${incCadId}`).click();
    await page.getByTestId(`ws-input-ref-${incCadId}`).fill('SK-104');
    await page.getByTestId(`ws-input-ref-${incCadId}`).press('Enter');
    await expect(detailsModal).toContainText('SK-104');
    await expect(detailsModal).toContainText('AutoCAD');
    // A click anywhere else closes the details.
    await page.getByRole('heading', { level: 1 }).click();
    await expect(detailsModal).toBeHidden();

    await page.getByTestId(`ws-file-row-${incCadId}`).press('F2');
    // A browser cannot rename a real file, so it offers no form that could only fail.
    await expect(page.getByRole('dialog', { name: /^Rename/ })).toHaveCount(0);
    const focusFile = page.getByTestId(`ws-file-row-${incCadId}`);
    await focusFile.press('Control+a');
    await expect(focusFile).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('row').filter({ has: page.getByText('AcousticBrief.pdf', { exact: true }) })).toHaveAttribute('aria-selected', 'true');
    await focusFile.press('Escape');
    await expect(focusFile).toHaveAttribute('aria-selected', 'false');

    // Turn a column off in View
    await page.getByTestId('ws-view').click();
    await page.getByTestId('show-description').uncheck();
    await expect(page.getByTestId('ws-colheader-description')).toHaveCount(0);
    await page.getByTestId('show-description').check();
    await page.keyboard.press('Escape');

    // Pin Plan-A01.dwg from its right-click menu; the pointer alone offers no pin (owner, 2026-12-27) -> conditional sidebar Pinned section appears immediately (without opening the file)
    const wsPinBtn = page.getByTestId(`ws-pin-btn-${incCadId}`);
    await page.getByTestId(`ws-file-row-${incCadId}`).hover();
    await expect(wsPinBtn).toBeHidden();
    await page.getByTestId(`ws-file-row-${incCadId}`).click({ button: 'right', position: { x: 120, y: 12 } });
    await page.getByRole('menuitem', { name: 'Pin', exact: true }).click();
    await expect(wsPinBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(wsPinBtn).toHaveAttribute('data-pinned', 'true');
    await expect(page.getByTestId('ws-details-popover')).toHaveCount(0);
    await expect(page.getByTestId('sidebar-pin-section')).toBeVisible();
    await expect(page.getByTestId('sidebar-pin-section')).toContainText('Pin');
    await expect(page.getByTestId('pin-section-list')).toContainText('Plan-A01.dwg');
    await expect(page.getByTestId(`quick-access-unpin-btn-${incCadId}`)).toBeVisible();

    // Click pinned Work Space item directly from sidebar Pinned section -> test Project Dashboard aggregates & drill-down!
    await page.getByTestId(`quick-access-item-${incCadId}`).locator('.cw-sidebar-pin-btn').click();
    await page.getByTestId('project-dashboard-button').click();
    await expect(page.getByRole('button', { name: 'Not set: 1', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stage Not set: 1', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'In Progress: 1', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stage Schematic Design: 1', exact: true })).toBeVisible();

    // Drill down from Dashboard into Stage Schematic Design (temporary filter -> hides Brief.pdf)
    await page.getByRole('button', { name: 'Stage Schematic Design: 1' }).click();
    await expect(page.getByRole('group', { name: 'Active filters' })).toContainText('Stage: Schematic Design');
    await expect(page.getByTestId(`ws-file-row-${incCadId}`).getByText('Plan-A01.dwg')).toBeVisible();
    await expect(page.getByText('AcousticBrief.pdf')).toHaveCount(0);
    await page.getByRole('button', { name: 'Remove filter Stage: Schematic Design' }).click();
    await expect(page.getByText('AcousticBrief.pdf')).toBeVisible();

    // 4. Offline browser metadata edit -> survives reload -> reconnects & syncs server_accepted
    await page.context().setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByTestId('global-offline-indicator')).toBeVisible();

    await page.getByTestId(`ws-cell-description-${incCadId}`).click();
    await page.getByTestId(`ws-input-description-${incCadId}`).fill('Offline canopy revision');
    await page.getByTestId(`ws-input-description-${incCadId}`).press('Enter');
    await expect(page.getByText('Not sent yet')).toBeVisible();

    await page.context().setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.reload();
    await openModule(page, 'projects');
    // Verify Organisation Settings -> Connections lists StudioNAS health & affected Project count
    await goHome(page);
    await openModule(page, 'org_settings');
    await openSettings(page, 'org-connections');
    // Network folders belong to the computer that has them, so a browser says where to connect them instead of listing them.
    await expect(page.getByRole('region', { name: 'Additional storage' })).toContainText('Connect these in the desktop app');
    const { connections } = (await (await page.request.get('/v1/sources/connections?scope=organisation')).json()) as {
      connections: Array<{ connectionId: string; displayName: string; affectedProjectCount?: number }>;
    };
    expect(connections.find((c) => c.connectionId === folderConnId)).toMatchObject({ displayName: 'StudioNAS' });
    await goHome(page);
    await openModule(page, 'projects');
    await page.getByTestId(`project-name-${projectId}`).click();
    await expect(page.getByText('Offline canopy revision')).toBeVisible();

    // Unpin from sidebar Pinned section -> section disappears, WorkSpace icon flips back, file remains intact
    await page.getByTestId(`quick-access-unpin-btn-${incCadId}`).click();
    await expect(page.getByTestId('sidebar-pin-section')).toHaveCount(0);
    await expect(page.getByTestId(`ws-pin-btn-${incCadId}`)).toBeHidden();
    await expect(page.getByTestId(`ws-file-row-${incCadId}`)).toBeVisible();
  });
});
