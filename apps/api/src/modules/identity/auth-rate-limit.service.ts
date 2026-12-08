import { Injectable } from '@nestjs/common';
import { DomainError } from '@cwos/domain';
import { DatabaseService } from '../../common/database/database.service';

@Injectable()
export class AuthRateLimitService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Fixed-window PostgreSQL throttle protecting public auth endpoints against brute-force
   * and account-enumeration bursts without external Redis requirements in Phase 01.
   */
  async assertWithinLimit(
    bucketKey: string,
    maxRequests: number,
    windowSeconds: number
  ): Promise<void> {
    const allowed = await this.db.withTransaction(async (tx) => {
      const res = await tx.query<{ request_count: number; window_started_at: string }>(
        `INSERT INTO auth_rate_limits (bucket_key, window_started_at, request_count)
         VALUES ($1, now(), 1)
         ON CONFLICT (bucket_key) DO UPDATE SET
           window_started_at = CASE
             WHEN auth_rate_limits.window_started_at + make_interval(secs => $2) <= now()
             THEN now()
             ELSE auth_rate_limits.window_started_at
           END,
           request_count = CASE
             WHEN auth_rate_limits.window_started_at + make_interval(secs => $2) <= now()
             THEN 1
             ELSE auth_rate_limits.request_count + 1
           END
         RETURNING request_count, window_started_at::text`,
        [bucketKey, windowSeconds]
      );
      return Number(res.rows[0]?.request_count ?? 1) <= maxRequests;
    });

    if (!allowed) {
      throw new DomainError(
        'RATE_LIMITED',
        'Too many authentication attempts. Wait briefly before trying again.',
        { retryable: true }
      );
    }
  }
}
