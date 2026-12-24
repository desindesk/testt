import { Body, Controller, Get, Injectable, Module, Patch, Post, UseGuards } from '@nestjs/common';
import {
  DeletePersonalAccountRequest,
  DeletePersonalAccountSchema,
  OnboardingStateDto,
  UpdateAccountPreferencesRequest,
  UpdateAccountPreferencesSchema
} from '@cwos/api-contracts';
import { DomainError } from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';

import { DEFAULT_EMAIL_CHOICES, DEFAULT_IN_APP_CHOICES } from '../notifications/notify.module';
import { ContinuityReconciliationService } from '../people-teams/continuity-reconciliation.service';
import { PeopleGovernanceSharedModule } from '../people-teams/continuity-reconciliation.service';

const DEFAULT_ONBOARDING: OnboardingStateDto = { enabled: true, guide: 'new', step: 0, tipsSeen: [] };

@Injectable()
export class AccountSettingsService {
  constructor(private readonly db: DatabaseService, private readonly continuity: ContinuityReconciliationService) {}

  async listActiveSessions(auth: AuthenticatedRequestContext) {
    const res = await this.db.query<{
      id: string;
      device_id: string;
      created_at: string;
      last_seen_at: string;
      client_label: string;
    }>(
      `SELECT id, device_id, created_at::text, last_seen_at::text, client_label
         FROM auth_sessions
        WHERE account_id = $1 AND revoked_at IS NULL AND expires_at > now()
        ORDER BY created_at DESC`,
      [auth.accountId]
    );
    return {
      sessions: res.rows.map((s) => ({
        sessionId: s.id,
        deviceId: s.device_id,
        clientLabel: s.client_label,
        isCurrent: s.id === auth.sessionId,
        createdAt: s.created_at,
        lastSeenAt: s.last_seen_at
      }))
    };
  }

  async getPreferences(auth: AuthenticatedRequestContext) {
    const res = await this.db.query<{
      appearance_mode: 'light' | 'dark' | 'system';
      notification_in_app: Record<string, boolean>;
      notification_email: Record<string, boolean>;
      onboarding: Partial<OnboardingStateDto>;
    }>(
      `SELECT appearance_mode, notification_in_app, notification_email, onboarding
         FROM account_preferences WHERE account_id = $1`,
      [auth.accountId]
    );
    const row = res.rows[0];
    return {
      appearanceMode: row?.appearance_mode ?? 'system',
      notificationInApp: { ...DEFAULT_IN_APP_CHOICES, ...(row?.notification_in_app ?? {}) },
      notificationEmail: { ...DEFAULT_EMAIL_CHOICES, ...(row?.notification_email ?? {}) },
      onboarding: { ...DEFAULT_ONBOARDING, ...(row?.onboarding ?? {}) },
      // Mandatory security, ownership, and billing notices cannot be disabled
      mandatoryNoticesLocked: true as const
    };
  }

  async updatePreferences(
    auth: AuthenticatedRequestContext,
    input: UpdateAccountPreferencesRequest
  ) {
    const cur = await this.getPreferences(auth);
    const nextAppearance = input.appearanceMode ?? cur.appearanceMode;
    const nextInApp = { ...cur.notificationInApp, ...(input.notificationInApp ?? {}) };
    const nextEmail = { ...cur.notificationEmail, ...(input.notificationEmail ?? {}) };

    await this.db.query(
      `INSERT INTO account_preferences (account_id, appearance_mode, notification_in_app, notification_email, onboarding, updated_at)
       VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, now())
       ON CONFLICT (account_id)
       DO UPDATE SET appearance_mode = $2, notification_in_app = $3::jsonb, notification_email = $4::jsonb,
                     onboarding = account_preferences.onboarding || $5::jsonb, updated_at = now()`,
      [auth.accountId, nextAppearance, JSON.stringify(nextInApp), JSON.stringify(nextEmail), JSON.stringify(input.onboarding ?? {})]
    );

    return {
      appearanceMode: nextAppearance,
      notificationInApp: nextInApp,
      notificationEmail: nextEmail,
      onboarding: { ...cur.onboarding, ...(input.onboarding ?? {}) },
      mandatoryNoticesLocked: true as const
    };
  }

  async deletePersonalAccount(
    auth: AuthenticatedRequestContext,
    _input: DeletePersonalAccountRequest
  ) {
    if (!auth.recentlyReauthenticated) {
      throw new DomainError(
        'REAUTH_REQUIRED',
        'Fresh security reauthentication is required to delete your account'
      );
    }

    return this.db.withTransaction(async (tx) => {
      // Primary Owner MUST complete an accepted Primary Ownership transfer before deleting their account!
      const primaryRes = await tx.query<{ org_id: string }>(
        `SELECT o.id AS org_id
           FROM organisations o
           JOIN memberships m ON m.id = o.primary_owner_membership_id
          WHERE m.account_id = $1 AND m.state = 'active' AND o.lifecycle <> 'deleted'`,
        [auth.accountId]
      );
      if (primaryRes.rows.length > 0) {
        throw new DomainError(
          'CONFLICT',
          'Primary Owner must complete an accepted Primary Ownership transfer before deleting their personal account'
        );
      }

      // Ends the membership the same way Leave does: access, Teams and seats go, shared work and attribution stay.
      const membership = auth.activeMembership;
      if (membership) {
        await this.continuity.executeMemberOffboardingInTx(tx, {
          orgId: membership.orgId, actorAccountId: auth.accountId, targetMembershipId: membership.membershipId,
          reason: 'self_left', actorIsPrimaryOwner: false
        });
      }
      // Personal data goes. The name stays, because shared records still show who wrote them.
      for (const table of ['user_pins', 'board_placements', 'private_boards'] as const) {
        await tx.query(`DELETE FROM ${table} WHERE owner_account_id = $1`, [auth.accountId]);
      }
      for (const table of ['ask_conversations', 'account_preferences', 'user_workspace_preferences', 'user_layout_preferences'] as const) {
        await tx.query(`DELETE FROM ${table} WHERE account_id = $1`, [auth.accountId]);
      }
      await tx.query(`UPDATE reminders SET lifecycle = 'deleted', updated_at = now() WHERE owner_account_id = $1`, [auth.accountId]);
      await tx.query(`UPDATE accounts SET avatar_url = NULL, phone = NULL, designation = NULL, marketing_opt_in = false WHERE id = $1`, [auth.accountId]);

      // Mark personal account pending_deletion & revoke active sessions;
      // NEVER deletes Organisation-owned Projects, Notes, Tasks, Meetings, Contacts, or physical files!
      await tx.query(
        `UPDATE accounts SET account_status = 'pending_deletion', updated_at = now() WHERE id = $1`,
        [auth.accountId]
      );
      await tx.query(
        `UPDATE auth_sessions SET revoked_at = now() WHERE account_id = $1 AND revoked_at IS NULL`,
        [auth.accountId]
      );

      return {
        accountId: auth.accountId,
        status: 'pending_deletion' as const,
        organisationWorkPreserved: true,
        physicalFilesPreserved: true
      };
    });
  }
}

@Controller('v1/profile')
@UseGuards(AuthContextGuard)
export class AccountSettingsController {
  constructor(private readonly service: AccountSettingsService) {}

  @Get('sessions')
  listSessions(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.service.listActiveSessions(auth);
  }

  @Get('preferences')
  getPrefs(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.service.getPreferences(auth);
  }

  @Patch('preferences')
  updatePrefs(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(UpdateAccountPreferencesSchema))
    body: UpdateAccountPreferencesRequest
  ) {
    return this.service.updatePreferences(auth, body);
  }

  @Post('delete-account')
  deleteAccount(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(DeletePersonalAccountSchema)) body: DeletePersonalAccountRequest
  ) {
    return this.service.deletePersonalAccount(auth, body);
  }
}

@Module({
  imports: [PeopleGovernanceSharedModule],
  controllers: [AccountSettingsController],
  providers: [AccountSettingsService],
  exports: [AccountSettingsService]
})
export class AccountSettingsModule {}
