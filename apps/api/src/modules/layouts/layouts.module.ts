import { Body, Controller, Delete, Get, Injectable, Module, Param, Put, UseGuards } from '@nestjs/common';
import { DomainError, PanelLayout } from '@cwos/domain';
import { PanelLayoutSchema } from '@cwos/api-contracts';
import { AuthContextGuard, AuthenticatedRequestContext, CurrentAuth } from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { PolicyModule, PolicyService } from '../policy/policy.module';

/** Arrangements that can be personalised. The key says which screen, never which Project. */
const LAYOUT_KEYS = ['project_dashboard', 'project_overview', 'project_tabs', 'project_row', 'home'];

@Injectable()
export class LayoutsService {
  constructor(private readonly db: DatabaseService, private readonly policy: PolicyService) {}

  private key(value: string) {
    if (!LAYOUT_KEYS.includes(value)) throw new DomainError('NOT_FOUND', 'Layout not found');
    return value;
  }

  async list(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    const res = await this.db.query<{ layout_key: string; layout: PanelLayout }>(
      'SELECT layout_key, layout FROM user_layout_preferences WHERE account_id = $1 AND org_id = $2', [actor.accountId, actor.orgId]);
    return { layouts: Object.fromEntries(res.rows.map((r) => [r.layout_key, r.layout])) };
  }

  async save(auth: AuthenticatedRequestContext, key: string, layout: PanelLayout) {
    const actor = this.policy.toActorContext(auth);
    await this.db.query(
      `INSERT INTO user_layout_preferences (account_id, org_id, layout_key, layout) VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (account_id, org_id, layout_key) DO UPDATE SET layout = EXCLUDED.layout, updated_at = now()`,
      [actor.accountId, actor.orgId, this.key(key), JSON.stringify(layout)]);
    return { layout };
  }

  async reset(auth: AuthenticatedRequestContext, key: string) {
    const actor = this.policy.toActorContext(auth);
    await this.db.query('DELETE FROM user_layout_preferences WHERE account_id = $1 AND org_id = $2 AND layout_key = $3',
      [actor.accountId, actor.orgId, this.key(key)]);
    return { reset: true };
  }
}

@Controller('v1/preferences/layouts')
@UseGuards(AuthContextGuard)
export class LayoutsController {
  constructor(private readonly layouts: LayoutsService) {}

  @Get()
  list(@CurrentAuth() auth: AuthenticatedRequestContext) { return this.layouts.list(auth); }

  @Put(':key')
  save(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('key') key: string, @Body(new ZodValidationPipe(PanelLayoutSchema)) layout: PanelLayout) {
    return this.layouts.save(auth, key, layout);
  }

  @Delete(':key')
  reset(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('key') key: string) { return this.layouts.reset(auth, key); }
}

@Module({ imports: [PolicyModule], controllers: [LayoutsController], providers: [LayoutsService] })
export class LayoutsModule {}
