import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Client, Pool, PoolClient } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface SqlExecutor {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
}

export interface DatabaseHandle extends SqlExecutor {
  engine: 'pg' | 'pglite';
  withTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
  /** Receives NOTIFY payloads from every API instance on this database. Resolves with an unsubscribe function. */
  listen(channel: string, onPayload: (payload: string) => void): Promise<() => Promise<void>>;
  close(): Promise<void>;
}

const LISTEN_RETRY_MS = 2000;

/** Keeps one dedicated connection listening, and reconnects if it drops. */
async function listenWithReconnect(connectionString: string, channel: string, onPayload: (payload: string) => void) {
  let stopped = false;
  let client: Client | null = null;
  const connect = async (): Promise<void> => {
    const next = new Client({ connectionString });
    next.on('notification', (message) => onPayload(message.payload ?? ''));
    next.on('error', () => undefined);
    next.on('end', () => {
      if (!stopped) setTimeout(() => void retry(), LISTEN_RETRY_MS).unref();
    });
    await next.connect();
    await next.query(`LISTEN ${channel}`);
    client = next;
  };
  const retry = async () => {
    if (stopped) return;
    await connect().catch(() => setTimeout(() => void retry(), LISTEN_RETRY_MS).unref());
  };
  await connect();
  return async () => {
    stopped = true;
    await client?.end().catch(() => undefined);
  };
}

export async function createDatabaseHandle(options?: {
  databaseUrl?: string;
  pgliteDataDir?: string;
}): Promise<DatabaseHandle> {
  const databaseUrl = options?.databaseUrl ?? process.env.DATABASE_URL;

  if (databaseUrl && !databaseUrl.startsWith('pglite://')) {
    const pool = new Pool({ connectionString: databaseUrl });
    await pool.query('SELECT 1');
    return {
      engine: 'pg',
      async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
        const res = await pool.query(sql, params);
        return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
      },
      async exec(sql: string) {
        await pool.query(sql);
      },
      async withTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
        const client: PoolClient = await pool.connect();
        try {
          await client.query('BEGIN');
          const tx: SqlExecutor = {
            async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []) {
              const res = await client.query(sql, params);
              return { rows: res.rows as R[], rowCount: res.rowCount ?? res.rows.length };
            },
            async exec(sql: string) {
              await client.query(sql);
            }
          };
          const result = await fn(tx);
          await client.query('COMMIT');
          return result;
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      },
      listen: (channel, onPayload) => listenWithReconnect(databaseUrl, channel, onPayload),
      async close() {
        await pool.end();
      }
    };
  }

  const pglite = new PGlite({
    dataDir: options?.pgliteDataDir,
    extensions: { citext, pgcrypto }
  });

  // Serialise transactions on single-connection embedded PGlite instance
  let txQueue = Promise.resolve();

  return {
    engine: 'pglite',
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      const res = await pglite.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
    },
    async exec(sql: string) {
      await pglite.exec(sql);
    },
    async withTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      const run = txQueue.then(async () =>
        pglite.transaction(async (pgTx) => {
          const tx: SqlExecutor = {
            async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []) {
              const res = await pgTx.query<R>(sql, params);
              return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
            },
            async exec(sql: string) {
              await pgTx.exec(sql);
            }
          };
          return fn(tx);
        })
      );
      txQueue = run.then(
        () => undefined,
        () => undefined
      );
      return run;
    },
    listen: (channel, onPayload) => pglite.listen(channel, onPayload),
    async close() {
      await pglite.close();
    }
  };
}

function defaultMigrationsDir(): string {
  const direct = path.resolve(__dirname, 'migrations');
  if (fs.existsSync(direct)) {
    return direct;
  }
  return path.resolve(__dirname, '..', 'migrations');
}

/** PostgreSQL / PGlite "undefined_table" (SQLSTATE 42P01). */
function isUndefinedTableError(err: unknown): boolean {
  const e = err as { code?: unknown; message?: unknown } | null;
  return e?.code === '42P01' || /relation "?schema_migrations"? does not exist/i.test(String(e?.message ?? ''));
}

export async function runMigrations(
  db: DatabaseHandle,
  migrationsDir = defaultMigrationsDir()
): Promise<string[]> {
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const appliedNow: string[] = [];

  for (const file of files) {
    const fullPath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(fullPath, 'utf8');
    const checksum = crypto.createHash('sha256').update(sql).digest('hex');

    let existing: { rows: Array<{ checksum: string }> };
    try {
      existing = await db.query<{ checksum: string }>(
        'SELECT checksum FROM schema_migrations WHERE version = $1',
        [file]
      );
    } catch (err) {
      // Only "schema_migrations does not exist yet" (before 0001 has run) means not applied; anything else is a real failure.
      if (!isUndefinedTableError(err)) throw err;
      existing = { rows: [] };
    }

    if (existing.rows.length > 0) {
      // An applied migration whose file changed must stop start-up, never be re-run against existing data.
      if (existing.rows[0]!.checksum !== checksum) {
        throw new Error(`Migration checksum mismatch for ${file}`);
      }
      continue;
    }

    await db.withTransaction(async (tx) => {
      await tx.exec(sql);
      await tx.query(
        'INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2) ON CONFLICT (version) DO NOTHING',
        [file, checksum]
      );
    });
    appliedNow.push(file);
  }

  return appliedNow;
}

if (require.main === module) {
  (async () => {
    const db = await createDatabaseHandle();
    try {
      const applied = await runMigrations(db);
      console.info(`[db:migrate] engine=${db.engine} applied=${applied.join(', ') || 'none'}`);
    } finally {
      await db.close();
    }
  })().catch((err) => {
    console.error('[db:migrate] failed:', err);
    process.exit(1);
  });
}
