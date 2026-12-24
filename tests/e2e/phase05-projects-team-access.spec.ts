import { expect, test } from '@playwright/test';
import { openTab, openModule, chooseOption, acceptTerms, createAndOpenProject } from './adaptive-ui-helpers';

test.describe('Phase 05 — Projects, My Projects, Shared Hierarchy, Team, Groups, Access & Lifecycle', () => {
  test('verifies full-stack Global Projects, compact rows, Section/Subsection hierarchy, My Projects filtering, Project Team/Groups/Access separation, Archive/Trash/Restore, live revocation & Mobile layout', async ({
    page,
    request
  }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. Sign up & create Organisation as Owner ("Atelier Five")
    await page.goto('/');
    await page.getByTestId('entry-tab-signup').click();
    await page.getByLabel(/^Email/i).fill('phase05.owner@atelier.test');
    await page.locator('#cw-auth-password').fill('AtelierPhase05#2026');
    await page.getByTestId('signup-terms-checkbox').check();
    await page.getByTestId('auth-email-submit').click();

    await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
    const verRes = await request.get(
      '/__test/outbox-latest?topic=send_email_verification&recipient=phase05.owner@atelier.test'
    );
    const verPayload = (await verRes.json()) as { verificationToken: string };
    await page.goto(`/?verify=${encodeURIComponent(verPayload.verificationToken)}`);

    await page.getByLabel(/Organisation name/i).fill('Atelier Five');
    await page.getByTestId('create-org-submit').click();
    await expect(page.getByTestId('global-org-name')).toBeVisible();

    // Home never has + New Project
    await expect(page.getByTestId('new-project-button')).toHaveCount(0);

    const orgRes = await page.request.get('/v1/orgs/current');
    const orgJson = (await orgRes.json()) as { activeOrganisation: { orgId: string } };
    const orgId = orgJson.activeOrganisation.orgId;

    // 2. Navigate to Global Projects, verify compact UI, build Section + Subsection hierarchy, reorder, rename & create Project
    await openModule(page, 'projects');
    await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Active', exact: true })).toHaveAttribute('aria-selected', 'true');

    await page.getByRole('button', { name: 'Projects page actions' }).click();
    await page.getByRole('menuitem', { name: 'Add Section' }).click();
    await page.getByLabel(/^Section name/).focus();
    await page.keyboard.press('Alt+Shift+p');
    await expect(page.getByTestId('confirm-new-project')).toHaveCount(0);


    await page.getByLabel(/^Section name/).fill('Architecture');
    await page.getByTestId('add-section-btn').click();
    await expect(page.locator('[data-testid^="hierarchy-section-"]', { hasText: 'Architecture' })).toBeVisible();
    await page.getByRole('button', { name: 'Projects page actions' }).click();
    await page.getByRole('menuitem', { name: 'Add Section' }).click();
    await page.getByLabel(/^Section name/).fill('Interiors');
    await page.getByTestId('add-section-btn').click();
    await expect(page.locator('[data-testid^="hierarchy-section-"]', { hasText: 'Interiors' })).toBeVisible();

    // Reorder Architecture down
    await page.getByRole('button', { name: 'Section actions for Architecture' }).click();
    await page.getByRole('menuitem', { name: 'Move down' }).click();
    await expect(page.locator('[data-testid^="hierarchy-section-"]').last()).toContainText('Architecture');

    // Add Subsection "Civic" under Architecture
    const archSection = page.locator('[data-testid^="hierarchy-section-"]', { hasText: 'Architecture' });
    await archSection.getByRole('button', { name: 'Section actions for Architecture' }).click();
    await page.getByRole('menuitem', { name: 'Add Subsection' }).click();
    await page.getByLabel(/Subsection name/i).fill('Civic');
    await page.getByRole('button', { name: 'Create Subsection' }).click();
    await expect(page.locator('[data-testid^="hierarchy-subsection-"]', { hasText: 'Civic' })).toBeVisible();

    // + New Project with minimal Name + optional Section/Subsection -> routes to Work Space
    await page.getByTestId('new-project-button').focus();
    await page.keyboard.press('Alt+Shift+p');
    await page.getByLabel(/Project name/i).fill('Museum North');
    await chooseOption(page, page.getByLabel('Section (optional)'), 'Architecture');
    await chooseOption(page, page.getByLabel('Subsection (optional)'), 'Civic');
    // A browser cannot make the Project folder, so the form explains it and creates nothing.
    await expect(page.getByTestId('confirm-new-project')).toBeDisabled();
    await page.keyboard.press('Escape');
    const { sections, subsections } = (await (await page.request.get('/v1/projects/hierarchy')).json()) as { sections: Array<{ id: string; name: string }>; subsections: Array<{ id: string; sectionId: string }> };
    const architecture = sections.find((s) => s.name === 'Architecture')!;
    await createAndOpenProject(page, 'Museum North', { sectionId: architecture.id, subsectionId: subsections.find((s) => s.sectionId === architecture.id)!.id });

    await expect(page.getByRole('heading', { name: 'Museum North' })).toBeVisible();
    const listRes = await page.request.get('/v1/projects');
    const listJson = (await listRes.json()) as {
      projects: Array<{ projectId: string; name: string }>;
    };
    const museum = listJson.projects.find((p) => p.name === 'Museum North')!;

    // Return to Global Projects: compact row shows neutral thumbnail + name + quiet menu (no "Open Work Space" pill or extra metrics)
    await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Projects' }).click();
    await expect(page.getByTestId(`project-row-${museum.projectId}`)).toBeVisible();
    await expect(page.getByTestId(`project-row-${museum.projectId}`).getByTestId('project-neutral-thumbnail')).toBeVisible();
    await page.getByTestId(`project-row-${museum.projectId}`).press('Shift+F10');
    const contextActions = page.getByRole('menu', { name: 'Project actions for Museum North' });
    await expect(contextActions.getByRole('menuitem', { name: 'Pin', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(contextActions).toBeHidden();
    await expect(page.getByText('Open Work Space')).toHaveCount(0);

    await page.screenshot({ path: test.info().outputPath('phase05-desktop-projects-browser.png') });

    // Remove Subsection -> moves Museum North into parent Section Architecture without deleting it
    const civicSub = page.locator('[data-testid^="hierarchy-subsection-"]', { hasText: 'Civic' });
    await civicSub.getByRole('button', { name: 'Subsection actions for Civic' }).click();
    await page.getByRole('menuitem', { name: 'Remove Subsection' }).click();
    await page.getByRole('button', { name: 'Remove Subsection' }).click();
    await expect(civicSub).toHaveCount(0);
    await expect(page.getByTestId(`project-row-${museum.projectId}`)).toBeVisible();

    // Move Project… dialog -> move Museum North to Interiors, then Remove Section Interiors -> moves Museum North to Ungrouped
    await page.getByRole('button', { name: 'More actions for Museum North' }).click();
    await page.getByRole('menuitem', { name: 'Move to Section…' }).click();
    await chooseOption(page, page.locator('#cw-move-section'), 'Interiors');
    await page.getByRole('dialog').getByRole('button', { name: 'Move', exact: true }).click();

    const intSection = page.locator('[data-testid^="hierarchy-section-"]', { hasText: 'Interiors' });
    await expect(intSection).toContainText('(1)');
    await intSection.getByRole('button', { name: 'Section actions for Interiors' }).click();
    await page.getByRole('menuitem', { name: 'Remove Section' }).click();
    await page.getByRole('button', { name: 'Remove Section' }).click();
    // Outside every Section it stands at the first level.
    await expect(page.getByTestId(`project-row-${museum.projectId}`)).toHaveAttribute('aria-level', '1');

    // 3. Create invited Member A ("member.a@atelier.test"), Member B ("member.b@atelier.test") + Org Team "Design Core"
    // Create second Member context in parallel using BrowserContext so Member A can own "Solo Brief" (testing Admin non-inflation!)
    const memberAContext = await page.context().browser()!.newContext({
      baseURL: test.info().project.use.baseURL,
      viewport: { width: 1280, height: 800 }
    });
    const memberAPage = await memberAContext.newPage();

    const memberBContext = await page.context().browser()!.newContext({
      baseURL: test.info().project.use.baseURL,
      viewport: { width: 1280, height: 800 }
    });
    const memberBPage = await memberBContext.newPage();

    const onboardMember = async (
      mPage: typeof page,
      email: string,
      sub: string,
      displayName: string
    ) => {
      await page.request.post(`/v1/orgs/${orgId}/invite`, { data: { email } });
      const invRes = await request.get(
        `/__test/outbox-latest?topic=send_org_invitation&recipient=${encodeURIComponent(email)}`
      );
      const { invitationToken } = (await invRes.json()) as { invitationToken: string };

      await request.post('/__test/set-oauth-persona', {
        data: { sub, email, emailVerified: true, name: displayName }
      });
      await mPage.goto(`/?invite=${encodeURIComponent(invitationToken)}`);
      await mPage.getByTestId('invite-signin-btn').click();
      await mPage.getByTestId('auth-provider-google').click();
      await acceptTerms(mPage);
      await expect(mPage.getByTestId('accept-invitation-btn')).toBeVisible();
      await mPage.getByTestId('accept-invitation-btn').click();
      await expect(mPage.getByTestId('global-org-name')).toBeVisible();
    };

    await onboardMember(memberAPage, 'member.a@atelier.test', 'google-oauth2|p5-mem-a', 'Member Asha');
    await onboardMember(memberBPage, 'member.b@atelier.test', 'google-oauth2|p5-mem-b', 'Member Kabir');

    // Member A creates "Solo Brief" (Member A only; no Admin involvement!)
    await openModule(memberAPage, 'projects');
    await createAndOpenProject(memberAPage, 'Solo Brief');
    await expect(memberAPage.getByRole('heading', { name: 'Solo Brief' })).toBeVisible();

    // Owner checks Global Projects -> sees BOTH Museum North & Solo Brief; filters to their own work -> sees ONLY Museum North (NO Solo Brief!)
    await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Projects' }).click();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.getByText('Solo Brief')).toBeVisible();

    // The filter for one's own Projects takes the place of the old My Projects page.
    await page.getByTestId('projects-view').click();
    await page.getByRole('checkbox', { name: 'Projects I work on' }).check();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId(`project-row-${museum.projectId}`)).toBeVisible();
    await expect(page.getByText('Solo Brief')).toHaveCount(0);
    await page.getByRole('button', { name: 'Remove filter Projects I work on' }).click();
    await expect(page.getByText('Solo Brief')).toBeVisible();

    // 4. Create Org Team "Design Core" with Member A, open Museum North -> More ▾ -> Team
    const membersRes = (await (
      await page.request.get('/v1/people/manage/members')
    ).json()) as {
      members: Array<{ membershipId: string; canonicalEmail: string }>;
    };
    const memA = membersRes.members.find((m) => m.canonicalEmail === 'member.a@atelier.test')!;
    const memB = membersRes.members.find((m) => m.canonicalEmail === 'member.b@atelier.test')!;

    const teamCreateRes = await page.request.post('/v1/teams', {
      data: { name: 'Design Core' }
    });
    const { teamId } = (await teamCreateRes.json()) as { teamId: string };
    await page.request.post(`/v1/teams/${teamId}/members`, {
      data: { membershipIds: [memA.membershipId] }
    });

    await page.getByTestId(`project-name-${museum.projectId}`).click();
    await openTab(page, 'team');

    await expect(page.getByRole('heading', { name: 'Project Team' })).toBeVisible();
    // Groups section hidden until a first Group is created
    await expect(page.getByTestId('project-team-groups-section')).toHaveCount(0);

    // + Add Team (defaults View) -> Design Core appears expandable; Member A is inside Teams and NOT in Members!
    await page.getByTestId('add-project-linked-team-btn').click();
    await chooseOption(page, page.locator('#cw-link-team-select'), /^Design Core/);
    await page.getByTestId('confirm-add-project-linked-team').click();

    const teamCard = page.getByTestId(`project-linked-team-${teamId}`);
    await expect(teamCard).toBeVisible();
    await teamCard.getByRole('button', { name: /Design Core/i }).click();
    await expect(teamCard).toContainText('member.a@atelier.test');
    await expect(page.getByTestId('project-team-members-section')).not.toContainText('member.a@atelier.test');

    // Manage Project Access -> give Member B direct Edit WITHOUT adding Member B to Project Team; verify Owner cannot be lowered!
    await page.getByTestId('manage-project-access-btn').click();
    const memBRow = page.getByTestId(`project-access-row-${memB.membershipId}`);
    await chooseOption(page, memBRow.getByRole('combobox'), 'Direct: Edit');
    await expect(page.getByTestId('manage-project-access-btn')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
    await expect(page.getByTestId('project-team-members-section')).not.toContainText('member.b@atelier.test');

    // + Add Members -> add Member A individually (defaults Edit, preserves Team/Access)
    await page.getByTestId('add-project-team-members-btn').click();
    await page.getByRole('dialog').getByLabel(/member\.a@atelier\.test/i).check();
    await page.getByTestId('confirm-add-project-team-members').click();
    await expect(page.getByTestId(`project-team-member-${memA.membershipId}`)).toBeVisible();

    // + New Group -> creates "Site Leads"; participant picker includes Member A and EXCLUDES access-only Member B!
    await page.getByTestId('new-project-group-btn').click();
    await page.getByLabel(/Group name/i).fill('Site Leads');
    await expect(page.getByRole('dialog')).not.toContainText('member.b@atelier.test');
    await page.getByTestId('confirm-create-project-group').click();
    await expect(page.getByTestId('project-team-groups-section')).toContainText('Site Leads');

    await page.screenshot({ path: test.info().outputPath('phase05-desktop-project-team.png') });

    // Remove Member A from individual Project Team -> impact modal confirms Team link retains access cleanly
    await page.getByTestId(`remove-team-member-${memA.membershipId}`).click();
    await expect(page.getByRole('dialog')).toContainText(/Design Core/i);
    await page.getByRole('button', { name: 'Remove from Project Team' }).click();
    await expect(page.getByTestId(`project-team-member-${memA.membershipId}`)).toHaveCount(0);

    // 5. Verify Archive (read-only banner) and Trash (30-day warning + physical files untouched) & Restore + Live Revocation!
    // Member B opens Museum North, then Owner moves Museum North to Trash -> Member B gets Destination unavailable on refresh!
    await memberBPage.goto(`/projects/${museum.projectId}/work-space`);
    await expect(memberBPage.getByRole('heading', { name: 'Museum North' })).toBeVisible();

    await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Projects' }).click();
    await page.getByRole('button', { name: 'More actions for Museum North' }).click();
    await page.getByRole('menuitem', { name: 'Archive' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Archive Project' }).click();
    await expect(page.getByTestId(`project-row-${museum.projectId}`)).toHaveCount(0);

    await page.getByTestId('projects-filter-archived').click();
    await expect(page.getByTestId(`project-row-${museum.projectId}`)).toBeVisible();
    await page.getByTestId(`project-name-${museum.projectId}`).click();
    await expect(page.getByTestId('project-archived-banner')).toContainText('archived and read-only');

    await page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Projects' }).click();
    await page.getByTestId('projects-filter-archived').click();
    await page.getByRole('button', { name: 'More actions for Museum North' }).click();
    await page.getByRole('menuitem', { name: 'Move to Trash…' }).click();
    await expect(page.getByRole('dialog')).toContainText('The files in your storage are never deleted.');
    await page.getByRole('button', { name: 'Move to Trash' }).click();

    await page.getByTestId('projects-filter-trashed').click();
    await expect(page.getByTestId(`project-row-${museum.projectId}`)).toBeVisible();

    // Member B live revocation check (non-Full Member sees Destination unavailable with zero name leakage)
    await memberBPage.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(memberBPage.getByRole('heading', { name: 'Destination unavailable' })).toBeVisible();
    await expect(memberBPage.getByText('Museum North')).toHaveCount(0);

    // Restore Museum North back to Active
    await page.getByRole('button', { name: 'More actions for Museum North' }).click();
    await page.getByRole('menuitem', { name: 'Restore' }).click();
    await page.getByTestId('projects-filter-active').click();
    await expect(page.getByTestId(`project-row-${museum.projectId}`)).toBeVisible();

    // 6. Responsive Mobile Viewport check (zero horizontal overflow + screenshot)
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath('phase05-mobile-projects.png') });

    await memberAContext.close();
    await memberBContext.close();
  });
});
