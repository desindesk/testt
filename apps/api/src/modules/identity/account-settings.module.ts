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

const DEFAULT_IN_APP = {
  tasks: true,
  comments: true,
  mentions: true,
  schedule: true,
  reminders: true
};

const DEFAULT_EMAIL = {
  tasks: true,
  comments: false,
  mentions: true,
  schedule: true,
  reminders: true
};

const DEFAULT_ONBOARDING: OnboardingStateDto = { enabled: true, guide: 'new', step: 0, tipsSeen: [] };

@Injectable()
export class AccountSettingsService {
  constructor(private readonly db: DatabaseService) {}

  async listActiveSessions(auth: AuthenticatedRequestContext) {
    const res = await this.db.query<{
      id: string;
      device_id: string;
      created_at: string;
      last_seen_at: string;
    }>(
      `SELECT id, device_id, created_at::text, created_at::text AS last_seen_at
         FROM auth_sessions
        WHERE account_id = $1 AND revoked_at IS NULL
        ORDER BY created_at DESC`,
      [auth.accountId]
    );
    return {
      sessions: res.rows.map((s) => ({
        sessionId: s.id,
        deviceId: s.device_id,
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
      notificationInApp: { ...DEFAULT_IN_APP, ...(row?.notification_in_app ?? {}) },
      notificationEmail: { ...DEFAULT_EMAIL, ...(row?.notification_email ?? {}) },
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
  controllers: [AccountSettingsController],
  providers: [AccountSettingsService],
  exports: [AccountSettingsService]
})
export class AccountSettingsModule {}
