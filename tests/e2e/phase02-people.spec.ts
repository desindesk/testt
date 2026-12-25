import { expect, test } from '@playwright/test';
import { enterWorkspace, openSettings, openModule } from './adaptive-ui-helpers';

test.describe('Creative Work OS — Phase 02 People, Member Details, Manage Members, Teams, Leave & Former Members E2E', () => {
  test('executes People directory, shared Member Details <-> Profile edits, Invitations, Roles, Teams impact/archive/restore, Offboarding -> Former Reinvite & Leave Organisation', async ({
    browser,
    page,
    request
  }) => {
    test.setTimeout(90_000);

    // 1. Founder creates Studio Atlas Architects
    await page.goto('/');
    await page.getByTestId('entry-tab-signup').click();
    await page.getByLabel('Full name').fill('Nora Lind');
    await page.getByLabel(/^Email/i).fill('founder.p2@atlas.test');
    await page.locator('#cw-auth-password').fill('AtlasStudio#2026');
    await page.getByTestId('auth-email-submit').click();
    await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();

    const verFounderRes = await request.get(
      '/__test/outbox-latest?topic=send_email_verification&recipient=founder.p2@atlas.test'
    );
    const verFounder = (await verFounderRes.json()) as { verificationToken: string };
    await page.goto(`/?verify=${encodeURIComponent(verFounder.verificationToken)}`);

    await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();
    await page.getByLabel('What is your studio called?').fill('Atlas Architects');
    await page.getByTestId('create-org-submit').click();
    await expect(page.getByTestId('global-org-name')).toBeVisible();

    // 2. Navigate to People -> sees Members default, Teams tab, Manage Members button
    await openModule(page, 'people');
    await expect(page.getByRole('heading', { name: /^People$/i })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Members' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Teams' })).toBeVisible();
    await expect(page.getByTestId('manage-members-btn')).toBeVisible();

    // 3. Open Manage Members -> Invite Member (Email only) -> Resend
    await page.getByTestId('manage-members-btn').click();
    await page.getByTestId('open-invite-member-btn').click();
    await page.getByLabel(/Work or Studio Email/i).fill('kiran.p2@atlas.test');
    await page.getByTestId('confirm-send-invite').click();
    await expect(page.getByText(/Invitation sent to kiran\.p2@atlas\.test/i)).toBeVisible();

    await page.getByRole('tab', { name: 'Invitations' }).click();
    await expect(
      page.locator('[data-testid^="manage-invite-row-"]').filter({ hasText: 'kiran.p2@atlas.test' })
    ).toBeVisible();
    await page.getByRole('button', { name: /^Actions for the invitation to kiran\.p2@atlas\.test/ }).click();
    await page.getByRole('menuitem', { name: 'Send again' }).click();
    await expect(page.getByText(/Invitation sent again to kiran\.p2@atlas\.test/i)).toBeVisible();

    const invOutbox = await request.get(
      '/__test/outbox-latest?topic=send_org_invitation&recipient=kiran.p2@atlas.test'
    );
    const invPayload = (await invOutbox.json()) as { invitationToken: string };

    // Pending invitee must NOT appear in active Members directory yet
    await page.getByTestId('page-nav').getByRole('button', { name: 'People', exact: true }).click();
    await expect(
      page.locator('[data-testid^="member-row-"]').filter({ hasText: 'kiran.p2@atlas.test' })
    ).toHaveCount(0);

    // 4. Separate browser context for Kiran signup, verification & invitation acceptance
    const memberContext = await browser.newContext();
    const memberPage = await memberContext.newPage();
    try {
      await memberPage.goto(`/?invite=${encodeURIComponent(invPayload.invitationToken)}`);
      await memberPage.getByTestId('invite-signup-btn').click();
      await memberPage.getByLabel('Full name').fill('Nora Lind');
      await memberPage.getByLabel(/^Email/i).fill('kiran.p2@atlas.test');
      await memberPage.locator('#cw-auth-password').fill('KiranAtlas#2026');
      await memberPage.getByTestId('auth-email-submit').click();
      await expect(memberPage.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();

      const verMemberRes = await request.get(
        '/__test/outbox-latest?topic=send_email_verification&recipient=kiran.p2@atlas.test'
      );
      const verMember = (await verMemberRes.json()) as { verificationToken: string };
      await memberPage.goto(`/?verify=${encodeURIComponent(verMember.verificationToken)}`);
      await expect(memberPage.getByRole('heading', { name: 'Get started' })).toBeVisible();
      await memberPage.locator('[data-testid^="accept-pending-invite-"]').first().click();
      await expect(memberPage.getByTestId('global-org-name')).toBeVisible();

      // Kiran updates own Profile -> Profile Information (Single authoritative record!)
      await enterWorkspace(memberPage);
      await memberPage.getByRole('button', { name: /Account menu/i }).click();
      await memberPage.getByRole('menuitem', { name: 'Profile' }).click();
      await memberPage.getByRole('button', { name: 'Edit' }).click();
      await memberPage.getByLabel(/Name/i).fill('Kiran Joshi');
      await memberPage.getByLabel(/Designation/i).fill('Structural Lead');
      await memberPage.getByLabel(/Phone/i).fill('+91-9000012345');
      await memberPage.getByRole('button', { name: 'Save' }).click();
      await expect(memberPage.getByText('Kiran Joshi', { exact: false }).first()).toBeVisible();

      // Ordinary Member navigates to People -> sees Member Details, does NOT see Manage Members
      await memberPage.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: 'Home' }).click();
      await openModule(memberPage, 'people');
      await expect(memberPage.getByTestId('manage-members-btn')).toHaveCount(0);
      await memberPage.locator('[data-testid^="member-row-"]').filter({ hasText: 'Kiran Joshi' }).first().click();
      await expect(memberPage.getByTestId('member-details-panel')).toContainText('+91-9000012345');

      // 5. Founder sees Kiran Joshi's unified profile, edits org-managed Employee ID & Extension
      await page.getByLabel(/Search Members/i).fill('Kiran');
      const founderKiranRow = page.locator('[data-testid^="member-row-"]').filter({ hasText: 'Kiran Joshi' }).first();
      await expect(founderKiranRow).toBeVisible();
      await founderKiranRow.click();
      await page.getByTestId('member-details-panel').getByRole('button', { name: 'Edit' }).click();
      await page.getByLabel('Extension').fill('312');
      await page.getByLabel('Employee ID').fill('AT-014');
      await page.getByTestId('member-details-panel').getByRole('button', { name: 'Save' }).click();
      await expect(page.getByTestId('member-details-panel')).toContainText('AT-014');

      // 6. Teams flow: Create empty Team -> Rename -> Add Member -> Remove -> Archive -> Archived -> Restore
      await page.getByRole('tab', { name: 'Teams' }).click();
      await page.getByTestId('new-team-btn').click();
      await page.getByLabel(/Team Name/i).fill('Structures');
      await page.getByTestId('confirm-create-team').click();
      await expect(page.getByTestId('team-details-panel')).toContainText('No Members yet');

      const teamMenu = page.getByTestId('team-details-panel').getByRole('button', { name: /^Actions for/ });
      await teamMenu.click();
      await page.getByRole('menuitem', { name: 'Rename' }).click();
      await page.getByLabel(/Team Name/i).fill('Structural Studio');
      await page.locator('.ant-modal').getByRole('button', { name: 'Save' }).click();
      await expect(page.getByTestId('team-details-panel')).toContainText('Structural Studio');

      await page.getByTestId('team-add-members-btn').click();
      await page.getByLabel(/Kiran Joshi/i).check();
      await page.getByRole('button', { name: /Add Selected \(1\)/i }).click();
      await expect(page.getByTestId('team-details-panel')).toContainText('Members (1)');

      await teamMenu.click();
      await page.getByTestId('archive-team-btn').click();
      await page.locator('.ant-modal').getByRole('button', { name: 'Archive Team' }).click();
      await expect(page.getByText(/Team "Structural Studio" archived/i)).toBeVisible();

      await page.getByTestId('toggle-archived-teams-btn').click();
      await expect(
        page.locator('[data-testid^="team-row-"]').filter({ hasText: 'Structural Studio' })
      ).toBeVisible();
      await page.getByRole('button', { name: 'Restore' }).first().click();
      await expect(page.getByText(/Restored "Structural Studio"/i)).toBeVisible();

      // 7. Manage Members -> Promote to Admin -> Remove from Organisation -> Former Members -> Reinvite
      await page.getByTestId('manage-members-btn').click();
      const kiranManageRow = page.locator('[data-testid^="manage-member-row-"]').filter({ hasText: 'Kiran Joshi' });
      await kiranManageRow.getByRole('button', { name: /^Actions for/ }).click();
      await page.getByRole('menuitem', { name: 'Promote to Admin' }).click();
      await expect(kiranManageRow).toContainText('Admin');

      await kiranManageRow.getByRole('button', { name: /^Actions for/ }).click();
      await page.getByRole('menuitem', { name: 'Remove from Organisation' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Remove from Organisation' }).click();
      await expect(page.getByText(/Member removed from Organisation/i)).toBeVisible();

      await page.getByRole('tab', { name: 'Former Members' }).click();
      const formerRow = page.locator('[data-testid^="former-member-row-"]').filter({ hasText: 'Kiran Joshi' });
      await expect(formerRow).toContainText('AT-014');
      await formerRow.getByRole('button', { name: 'Reinvite' }).click();
      await expect(page.getByText(/Reinvitation sent to kiran\.p2@atlas\.test/i)).toBeVisible();

      const reinvOutbox = await request.get(
        '/__test/outbox-latest?topic=send_org_invitation&recipient=kiran.p2@atlas.test'
      );
      const reinvPayload = (await reinvOutbox.json()) as { invitationToken: string };

      // 8. Kiran accepts Reinvite -> returns as active Member -> then leaves via Profile -> Leave Atlas Architects
      await memberPage.goto(`/?invite=${encodeURIComponent(reinvPayload.invitationToken)}`);
      await expect(memberPage.getByRole('heading', { name: 'Join Atlas Architects' })).toBeVisible();
      await memberPage.getByTestId('accept-invitation-btn').click();
      await expect(memberPage.getByTestId('global-org-name')).toBeVisible();

      await enterWorkspace(memberPage);
      await memberPage.getByRole('button', { name: /Account menu/i }).click();
      await memberPage.getByRole('menuitem', { name: 'Profile' }).click();
      await openSettings(memberPage, 'security');
      await memberPage.getByTestId('leave-organisation-btn').click();
      await memberPage.getByRole('dialog').getByRole('button', { name: /Leave Atlas Architects/i }).click();

      // Returned cleanly to verified no-active-Org Pre-Home without deleting personal account!
      await expect(memberPage.getByRole('heading', { name: 'Get started' })).toBeVisible();
    } finally {
      await memberContext.close();
    }
  });
});
