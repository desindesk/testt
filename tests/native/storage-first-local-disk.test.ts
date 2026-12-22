import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SourcesController } from '../../apps/api/src/modules/sources/sources.module';

describe('Storage-First Real Local Disk Verification', () => {
  const createdRoots: string[] = [];

  afterEach(() => {
    for (const dir of createdRoots.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  const controller = new SourcesController({} as never);
  const auth = { accountId: 'acct-1', sessionId: 'sess-1' } as never;

  it('verifies a real local disk root, creates a physical Project directory, and blocks duplicates & traversal', async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cwos-storage-first-'));
    createdRoots.push(tempRoot);

    // 1. Verify real writable local directory
    const verified = await controller.verifyStorage(auth, {
      kind: 'local',
      location: tempRoot
    });
    expect(verified.status).toBe('connected');
    expect(verified.writable).toBe(true);
    expect(verified.resolvedPath).toBeTruthy();

    // 2. Reject raw path traversal
    const traversal = await controller.verifyStorage(auth, {
      kind: 'local',
      location: `${tempRoot}${path.sep}..${path.sep}escape`
    });
    expect(traversal.status).toBe('failed');
    expect(traversal.writable).toBe(false);

    // 3. Report unavailable for missing directory
    const missing = await controller.verifyStorage(auth, {
      kind: 'local',
      location: path.join(tempRoot, 'does-not-exist-anywhere')
    });
    expect(missing.status).toBe('unavailable');
    expect(missing.writable).toBe(false);

    // 4. Create a real physical Project directory on local disk
    const created = await controller.createProjectDirectory(auth, {
      rootPath: tempRoot,
      projectName: 'Riverside House'
    });
    expect(created.created).toBe(true);
    expect(fs.existsSync(created.directoryPath)).toBe(true);
    expect(fs.statSync(created.directoryPath).isDirectory()).toBe(true);

    // Put a sentinel file inside to prove duplicate rejection never deletes/overwrites it
    const sentinelFile = path.join(created.directoryPath, 'existing-drawing.txt');
    fs.writeFileSync(sentinelFile, 'keep-me');

    // 5. Duplicate Project name is rejected with 409 Conflict and preserves existing directory
    await expect(
      controller.createProjectDirectory(auth, {
        rootPath: tempRoot,
        projectName: 'Riverside House'
      })
    ).rejects.toThrow(/already exists/i);
    expect(fs.readFileSync(sentinelFile, 'utf8')).toBe('keep-me');

    // 6. Reserved Windows filename is rejected
    await expect(
      controller.createProjectDirectory(auth, {
        rootPath: tempRoot,
        projectName: 'CON'
      })
    ).rejects.toThrow(/invalid or reserved/i);

    // 7. Real directory enumeration & nested browsing (folders first, traversal blocked)
    fs.mkdirSync(path.join(created.directoryPath, '01 Drawings'), { recursive: true });
    fs.writeFileSync(path.join(created.directoryPath, '01 Drawings', 'Ground Floor.pdf'), '%PDF-1.4');
    const rootBrowse = await controller.browseStorage(auth, { rootPath: tempRoot });
    expect(rootBrowse.entries.some((e) => e.name === 'Riverside House' && e.isDirectory)).toBe(true);

    const nestedBrowse = await controller.browseStorage(auth, {
      rootPath: tempRoot,
      relativePath: 'Riverside House/01 Drawings'
    });
    expect(nestedBrowse.parentRelativePath).toBe('Riverside House');
    expect(nestedBrowse.entries.some((e) => e.name === 'Ground Floor.pdf' && !e.isDirectory)).toBe(true);

    await expect(
      controller.browseStorage(auth, { rootPath: tempRoot, relativePath: '../escape' })
    ).rejects.toThrow(/escape/i);
  });
});
