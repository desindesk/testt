import { Injectable, Module } from '@nestjs/common';
import { SqlExecutor } from '@cwos/database';
import { DatabaseService } from '../../common/database/database.service';
import { deploymentEncryptionKey, sealDeploymentSecret } from '../../common/config/deployment-secrets';

export interface AppendAuditEventInput {
  orgId: string;
  actorAccountId: string;
  targetKind: string;
  targetId: string;
  action: string;
  rowRevision?: number;
  metadata?: Record<string, unknown>;
}

export interface EnqueueOutboxJobInput {
  orgId?: string | null;
  topic: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
}

@Injectable()
export class AuditJobsService {
  constructor(private readonly db: DatabaseService) {}

  async appendAudit(tx: Pick<SqlExecutor, 'query'>, input: AppendAuditEventInput): Promise<void> {
    await tx.query(
      `INSERT INTO audit_events (org_id, actor_account_id, target_kind, target_id, action, row_revision, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        input.orgId,
        input.actorAccountId,
        input.targetKind,
        input.targetId,
        input.action,
        input.rowRevision ?? null,
        JSON.stringify(input.metadata ?? {})
      ]
    );
  }

  async enqueueOutbox(tx: Pick<SqlExecutor, 'query'>, input: EnqueueOutboxJobInput): Promise<void> {
    const payload = { ...input.payload };
    const key = deploymentEncryptionKey();
    for (const field of ['invitationToken', 'verificationToken', 'resetToken']) {
      const value = payload[field];
      if (typeof value === 'string' && key) {
        payload[field + 'Encrypted'] = sealDeploymentSecret(value, key, input.idempotencyKey + ':' + field);
        delete payload[field];
      }
    }
    await tx.query(
      `INSERT INTO transactional_outbox (org_id, topic, idempotency_key, payload, status)
       VALUES ($1, $2, $3, $4::jsonb, 'pending')
       ON CONFLICT (idempotency_key) DO NOTHING`,
      [input.orgId ?? null, input.topic, input.idempotencyKey, JSON.stringify(payload)]
    );
  }

  async listRecentAuditForOrg(orgId: string, limit = 50) {
    const res = await this.db.query(
      `SELECT id, target_kind, target_id, action, row_revision, metadata, created_at
         FROM audit_events
        WHERE org_id = $1
        ORDER BY created_at DESC
        LIMIT $2`,
      [orgId, limit]
    );
    return res.rows;
  }
}

@Module({
  providers: [AuditJobsService],
  exports: [AuditJobsService]
})
export class AuditJobsModule {}
