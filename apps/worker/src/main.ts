import { DatabaseService } from '@cwos/api';
import { OutboxWorkerProcessor } from './outbox-processor';

export * from './outbox-processor';

if (require.main === module) {
  (async () => {
    const db = new DatabaseService();
    await db.init();
    const processor = new OutboxWorkerProcessor();
    const pollMs = Number(process.env.WORKER_POLL_INTERVAL_MS ?? 1500);
    let stopped = false;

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
