import path from 'node:path';
import { defineConfig } from 'vitest/config';

const aliases = {
  '@cwos/domain': path.resolve(import.meta.dirname, './packages/domain/src/index.ts'),
  '@cwos/api-contracts': path.resolve(import.meta.dirname, './packages/api-contracts/src/index.ts'),
  '@cwos/sync-contracts': path.resolve(import.meta.dirname, './packages/sync-contracts/src/index.ts'),
  '@cwos/desktop-contracts': path.resolve(import.meta.dirname, './packages/desktop-contracts/src/index.ts'),
  '@cwos/ui': path.resolve(import.meta.dirname, './packages/ui/src/index.ts'),
  '@cwos/database': path.resolve(import.meta.dirname, './database/migrate.ts'),
  '@cwos/api': path.resolve(import.meta.dirname, './apps/api/src/index.ts'),
  '@cwos/worker': path.resolve(import.meta.dirname, './apps/worker/src/outbox-processor.ts'),
  '@cwos/mobile': path.resolve(import.meta.dirname, './apps/mobile/src/index.ts')
};

export default defineConfig({
  resolve: { alias: aliases },
  test: {
    projects: [
      {
        resolve: { alias: aliases },
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.{ts,tsx}'],
          setupFiles: ['tests/unit/setup-dom.ts'],
          environment: 'node'
        }
      },
      {
        resolve: { alias: aliases },
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          setupFiles: ['tests/integration/setup-accepted-terms.ts'],
          environment: 'node',
          testTimeout: 30_000,
          hookTimeout: 30_000
        }
      },
      {
        resolve: { alias: aliases },
        test: {
          name: 'security',
          include: ['tests/security/**/*.test.ts'],
          environment: 'node',
          testTimeout: 20_000
        }
      },
      {
        resolve: { alias: aliases },
        test: {
          name: 'native',
          include: ['tests/native/**/*.test.ts'],
          globalSetup: ['tests/native/electron-binary.setup.ts'],
          environment: 'node',
          testTimeout: 30_000
        }
      }
    ]
  }
});
