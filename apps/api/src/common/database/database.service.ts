import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  DatabaseHandle,
  SqlExecutor,
  createDatabaseHandle,
  runMigrations
} from '@cwos/database';

export type { DatabaseHandle, SqlExecutor };

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private handle: DatabaseHandle | null = null;

  async init(options?: { databaseUrl?: string; pgliteDataDir?: string; autoMigrate?: boolean }): Promise<void> {
    if (this.handle) return;
    this.handle = await createDatabaseHandle({
      databaseUrl: options?.databaseUrl,
      pgliteDataDir: options?.pgliteDataDir
    });
    if (options?.autoMigrate !== false) {
      await runMigrations(this.handle);
    }
  }

  async onModuleInit(): Promise<void> {
    if (!this.handle) {
      await this.init();
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.handle) {
      await this.handle.close();
      this.handle = null;
    }
  }

  get db(): DatabaseHandle {
    if (!this.handle) {
      throw new Error('DatabaseService not initialised');
    }
    return this.handle;
  }

  query<T = Record<string, unknown>>(sql: string, params?: unknown[]) {
    return this.db.query<T>(sql, params);
  }

  withTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
    return this.db.withTransaction(fn);
  }
}
