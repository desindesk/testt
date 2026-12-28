import { DatabaseService, validateRuntimeConfig } from '@cwos/api';
import { OutboxWorkerProcessor } from './outbox-processor';

export * from './outbox-processor';

if (require.main === module) {
  (async () => {
    const preflight = validateRuntimeConfig();
    if (!preflight.ok) throw new Error(preflight.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message).join(' '));
    const db = new DatabaseService();
    await db.init();
    const processor = new OutboxWorkerProcessor();
    const pollMs = Number(process.env.WORKER_POLL_INTERVAL_MS ?? 1500);
    if (!Number.isInteger(pollMs) || pollMs < 250 || pollMs > 60_000) {
      throw new Error('WORKER_POLL_INTERVAL_MS must be between 250 and 60000.');
    }
    let stopped = false;
    let lastHeartbeat = 0;

    const shutdown = async () => {
      stopped = true;
      await db.onModuleDestroy();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

    console.info(`[worker] started outbox polling (${pollMs}ms)`);
    while (!stopped) {
      try {
        const processed = await processor.processNextBatch(db);
        if (Date.now() - lastHeartbeat >= 15_000) {
          await db.query(
            'INSERT INTO email_worker_health (id, last_seen) VALUES (1, now()) ON CONFLICT (id) DO UPDATE SET last_seen = excluded.last_seen'
          );
          lastHeartbeat = Date.now();
        }
        if (processed.length > 0) {
          console.info(`[worker] processed ${processed.length} outbox job(s)`);
        }
      } catch (err) {
        console.error('[worker] batch failure:', err instanceof Error ? err.message : 'unknown');
      }
      await new Promise((resolve) => setTimeout(resolve, pollMs));
    }
  })().catch((err) => {
    console.error('[worker] fatal:', err);
    process.exit(1);
  });
}
