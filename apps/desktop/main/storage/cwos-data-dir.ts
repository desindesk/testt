import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface CwosDataPaths {
  root: string;
  database: string;
  accounts: string;
  sync: string;
  drafts: string;
  recovery: string;
  cache: string;
  indexes: string;
  settings: string;
  logs: string;
  intelligence: {
    root: string;
    models: string;
    embeddings: string;
    manifests: string;
    runtime: string;
  };
}

/**
 * Resolves the platform-appropriate per-device `.cwos` application-data root
 * (Master Directive §14). Never assumes a fixed Windows drive or installation folder.
 */
export function resolveCwosDataRoot(customBaseDir?: string): string {
  if (customBaseDir && path.isAbsolute(customBaseDir)) {
    return path.join(customBaseDir, '.cwos');
  }
  const platform = process.platform;
  if (platform === 'win32') {
    const appData = process.env.LOCALAPPDATA || process.env.APPDATA || os.homedir();
    return path.join(appData, 'Creative Work OS', '.cwos');
  }
  if (platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Creative Work OS', '.cwos');
  }
  const xdg = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  return path.join(xdg, 'creative-work-os', '.cwos');
}

export function getCwosDataPaths(customBaseDir?: string): CwosDataPaths {
  const root = resolveCwosDataRoot(customBaseDir);
  const intelligenceRoot = path.join(root, 'intelligence');
  return {
    root,
    database: path.join(root, 'database'),
    accounts: path.join(root, 'accounts'),
    sync: path.join(root, 'sync'),
    drafts: path.join(root, 'drafts'),
    recovery: path.join(root, 'recovery'),
    cache: path.join(root, 'cache'),
    indexes: path.join(root, 'indexes'),
    settings: path.join(root, 'settings'),
    logs: path.join(root, 'logs'),
    intelligence: {
      root: intelligenceRoot,
      models: path.join(intelligenceRoot, 'models'),
      embeddings: path.join(intelligenceRoot, 'embeddings'),
      manifests: path.join(intelligenceRoot, 'manifests'),
      runtime: path.join(intelligenceRoot, 'runtime')
    }
  };
}

/**
 * Ensures the `.cwos` directory hierarchy exists on disk with owner-only permissions where supported.
 */
export function ensureCwosDataDirectories(customBaseDir?: string): CwosDataPaths {
  const paths = getCwosDataPaths(customBaseDir);
  const allDirs = [
    paths.root,
    paths.database,
    paths.accounts,
    paths.sync,
    paths.drafts,
    paths.recovery,
    paths.cache,
    paths.indexes,
    paths.settings,
    paths.logs,
    paths.intelligence.root,
    paths.intelligence.models,
    paths.intelligence.embeddings,
    paths.intelligence.manifests,
    paths.intelligence.runtime
  ];
  for (const dir of allDirs) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return paths;
}

/**
 * Resolves an isolated per-account + per-organisation directory inside `.cwos/accounts/`.
 * Rejects path traversal in accountId or orgId.
 */
export function resolveScopedAccountOrgDir(
  paths: CwosDataPaths,
  accountId: string,
  orgId: string
): string {
  const safePattern = /^[a-zA-Z0-9_-]{1,128}$/;
  if (!safePattern.test(accountId) || !safePattern.test(orgId)) {
    throw new Error('Invalid accountId or orgId for scoped .cwos storage');
  }
  const target = path.join(paths.accounts, accountId, orgId);
  fs.mkdirSync(target, { recursive: true, mode: 0o700 });
  return target;
}
