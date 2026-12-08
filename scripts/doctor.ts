import { createDatabaseHandle, runMigrations } from '@cwos/database';
import { validateRuntimeConfig } from '../apps/api/src/common/config/runtime-preflight';
import { probeLocalSqliteCryptoCapability } from '../apps/desktop/main/local-data/sqlcipher-capability';

async function main() {
  const report = validateRuntimeConfig(process.env);
  const sqliteCap = probeLocalSqliteCryptoCapability();

  console.info('=== Creative Work OS Environment & Readiness Doctor ===');
  console.info(`Mode             : ${report.mode}`);
  console.info(`Database Config  : ${report.databaseMode}`);
  console.info(`Email Adapter    : ${report.emailAdapterMode}`);
  console.info(`Desktop SQLite   : ${sqliteCap.activeDriver} (${sqliteCap.atRestEncryptionAlgorithm})`);

  for (const issue of report.issues) {
    const tag = issue.severity.toUpperCase();
    console.warn(`[${tag}][${issue.gate}][${issue.code}] ${issue.message}`);
    console.warn(`  Fix -> ${issue.remediation}`);
  }

  // Test PostgreSQL reachability cleanly
  try {
    const db = await createDatabaseHandle();
    try {
      const applied = await runMigrations(db);
      console.info(
        `PostgreSQL Check : OK (engine=${db.engine}, newlyApplied=${applied.length})`
      );
    } finally {
      await db.close();
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`PostgreSQL Check : FAILED (${msg})`);
    if (report.databaseMode === 'external_postgres') {
      console.error(
        '  Fix -> Start PostgreSQL (`docker compose up -d postgres`) or unset DATABASE_URL to use embedded @electric-sql/pglite.'
      );
    }
    process.exitCode = 1;
  }

  // Optional live Auth0 JWKS network check when --check-network is requested
  if (process.argv.includes('--check-network') && process.env.AUTH0_DOMAIN) {
    const jwksUrl = `https://${process.env.AUTH0_DOMAIN.replace(/^https?:\/\//, '')}/.well-known/jwks.json`;
    try {
      const res = await fetch(jwksUrl, { signal: AbortSignal.timeout(5000) });
      console.info(`Auth0 JWKS Probe : ${res.ok ? 'OK' : `HTTP ${res.status}`} (${jwksUrl})`);
      if (!res.ok) process.exitCode = 1;
    } catch (err) {
      console.error(`Auth0 JWKS Probe : FAILED (${err instanceof Error ? err.message : String(err)})`);
      process.exitCode = 1;
    }
  }

  if (!report.ok) {
    process.exitCode = 1;
  }
}

void main();
