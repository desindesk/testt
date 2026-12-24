import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ensureCwosDataDirectories,
  resolveScopedAccountOrgDir
} from '../../apps/desktop/main/storage/cwos-data-dir';

describe('WP03 — Official .cwos Local Application-Data Directory', () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const r of roots.splice(0)) {
      fs.rmSync(r, { recursive: true, force: true });
    }
  });

  it('creates the complete .cwos directory hierarchy and enforces account/org isolation', () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cwos-wp03-'));
    roots.push(base);

    const paths = ensureCwosDataDirectories(base);
    expect(fs.statSync(paths.database).isDirectory()).toBe(true);
    expect(fs.statSync(paths.accounts).isDirectory()).toBe(true);
    expect(fs.statSync(paths.sync).isDirectory()).toBe(true);
    expect(fs.statSync(paths.drafts).isDirectory()).toBe(true);
    expect(fs.statSync(paths.recovery).isDirectory()).toBe(true);
    expect(fs.statSync(paths.intelligence.models).isDirectory()).toBe(true);
    expect(fs.statSync(paths.intelligence.embeddings).isDirectory()).toBe(true);
    expect(fs.statSync(paths.intelligence.manifests).isDirectory()).toBe(true);
    expect(fs.statSync(paths.intelligence.runtime).isDirectory()).toBe(true);

    const scoped = resolveScopedAccountOrgDir(paths, 'acct-101', 'org-202');
    expect(fs.statSync(scoped).isDirectory()).toBe(true);

    expect(() => resolveScopedAccountOrgDir(paths, '../escape', 'org-202')).toThrow(/Invalid accountId/);
  });
});
