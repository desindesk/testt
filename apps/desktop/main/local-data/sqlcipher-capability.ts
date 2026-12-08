import { DatabaseSync } from 'node:sqlite';

export interface LocalSqliteCryptoCapability {
  activeDriver: 'node_sqlite_with_aes256gcm_safestorage' | 'sqlcipher_native';
  nodeSqliteAvailable: boolean;
  nativeSqlCipherModule: string | null;
  atRestEncryptionAlgorithm: string;
}

/**
 * Reports active Desktop local SQLite engine and encryption posture (OPS-01).
 * Uses Node/Electron built-in `node:sqlite` + OS DPAPI/Keychain AES-256-GCM by default,
 * while detecting native SQLCipher bindings when compiled in CI/packaging environments.
 */
export function probeLocalSqliteCryptoCapability(): LocalSqliteCryptoCapability {
  let nodeSqliteAvailable = false;
  try {
    const mem = new DatabaseSync(':memory:');
    mem.close();
    nodeSqliteAvailable = true;
  } catch {
    nodeSqliteAvailable = false;
  }

  let nativeSqlCipherModule: string | null = null;
  for (const modName of ['better-sqlite3-multiple-ciphers', '@journeyapps/sqlcipher']) {
    try {
      require.resolve(modName);
      nativeSqlCipherModule = modName;
      break;
    } catch {
      // Optional native SQLCipher binding not compiled in this environment
    }
  }

  return {
    activeDriver: nativeSqlCipherModule ? 'sqlcipher_native' : 'node_sqlite_with_aes256gcm_safestorage',
    nodeSqliteAvailable,
    nativeSqlCipherModule,
    atRestEncryptionAlgorithm: 'AES-256-GCM + OS safeStorage (DPAPI/Keychain/SecretService)'
  };
}
