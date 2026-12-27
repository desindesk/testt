import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { evaluatePhysicalIdentityConfidence, type PhysicalIdentityEvidence } from '@cwos/domain';
import { describe, expect, it } from 'vitest';
import {
  assertDeviceLocalDbPath,
  FileOperationsBroker,
  SourceCapabilityRegistry
} from '../../apps/desktop/main/index';
import {
  extractFileIdentityEvidence,
  indexObserved,
  matchObservedIdentity,
  normalizeCrossOsRelativePath,
  reconcileCompanionObservations
} from '../../apps/desktop/utility/file-identity/file-identity';
import { executeSafeFileOperation } from '../../apps/desktop/utility/file-operations/executor';
import { inspectMetadataOnly } from '../../apps/desktop/utility/indexing/metadata-indexer';
import { SourceDirectoryMonitor } from '../../apps/desktop/utility/monitoring/monitor';
import { scanDirectoryBounded } from '../../apps/desktop/utility/scanning/scanner';

describe('File Connection Engine Native Validation Harness (FILE-NAS-01)', () => {
  it('scans bounded directory trees, supports cancellation, and handles unavailable mounts honestly', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-nas-scan-'));
    await fs.mkdir(path.join(root, '01 Drawings'), { recursive: true });
    await fs.writeFile(path.join(root, '01 Drawings', 'FloorPlan.dwg'), 'ACAD-DUMMY-HEADER');
    await fs.writeFile(path.join(root, 'Brief.md'), '# Studio Brief');

    const scan = await scanDirectoryBounded({ rootPath: root, providerKind: 'nas_smb', maxEntries: 100 });
    expect(scan.unavailableReason).toBeUndefined();
    expect(scan.entries.map((e) => e.name).sort()).toEqual(['01 Drawings', 'Brief.md', 'FloorPlan.dwg']);

    // Cancelled scan aborts cleanly
    const controller = new AbortController();
    controller.abort();
    const aborted = await scanDirectoryBounded({
      rootPath: root,
      providerKind: 'nas_smb',
      signal: controller.signal
    });
    expect(aborted.truncated).toBe(true);
    expect(aborted.entries).toHaveLength(0);

    // Unavailable mount returns honest unavailableReason rather than claiming deleted
    const missing = await scanDirectoryBounded({
      rootPath: path.join(root, 'disconnected-share'),
      providerKind: 'nas_smb'
    });
    expect(missing.unavailableReason).toBeTruthy();

    await fs.rm(root, { recursive: true, force: true });
  });

  it('tracks verified rename by OS inode/header and flags ambiguous replacement as identity_ambiguous (no filename guessing)', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-nas-id-'));
    const fileA = path.join(root, 'Section-A.pdf');
    await fs.writeFile(fileA, 'PDF-SECTION-CONTENT-V1');

    const monitor = new SourceDirectoryMonitor();
    const initial = await monitor.reconcileSource('conn-1', root, 'nas_smb');
    expect(initial.availability).toBe('available');
    const priorEvidence = await extractFileIdentityEvidence(fileA, 'nas_smb');

    // Rename preserves OS inode + content header => certain match!
    const renamed = path.join(root, 'Section-A-Issued.pdf');
    await fs.rename(fileA, renamed);
    const afterRename = await scanDirectoryBounded({ rootPath: root, providerKind: 'nas_smb' });
    const certainMatch = matchObservedIdentity(priorEvidence, indexObserved(afterRename.entries));
    expect(certainMatch.status).toBe('certain');

    // Replace with brand-new file under the OLD name => different inode => MUST return ambiguous, never certain!
    // The new file exists before the old one goes, because Linux gives a freed inode to the next file at once.
    const replacement = path.join(root, 'incoming.tmp');
    await fs.writeFile(replacement, 'COMPLETELY-DIFFERENT-FILE');
    await fs.unlink(renamed);
    await fs.rename(replacement, fileA);
    const afterSwap = await monitor.reconcileSource('conn-1', root, 'nas_smb');
    expect(afterSwap.availability).toBe('identity_ambiguous');
    expect(afterSwap.ambiguousNames).toContain('Section-A.pdf');

    await fs.rm(root, { recursive: true, force: true });
  });

  it('finds the same matches by lookup as by comparing every file, and stays quick for ten thousand', () => {
    const pick = <T,>(list: T[], n: number) => list[n % list.length]!;
    const evidence = (n: number): PhysicalIdentityEvidence => ({
      providerKind: pick(['local_fs', 'nas_smb', 'google_drive'] as const as never, n),
      ...(n % 5 === 0 ? { providerObjectId: `o${n % 7}` } : {}), ...(n % 4 === 0 ? {} : { osDeviceId: `d${n % 2}`, osInode: `i${n % 11}` }),
      headerSha256: `h${n % 3}`, sizeBytes: n % 2, observedName: `name${n % 9}`
    });
    const entries = Array.from({ length: 300 }, (_, n) => ({ relativePath: `f${n}`, name: `name${n % 13}`, isDirectory: false, evidence: evidence(n * 7 + 3) }));
    const seen = indexObserved(entries);
    for (let n = 0; n < 400; n += 1) {
      const prior = evidence(n);
      const certain = entries.filter((entry) => evaluatePhysicalIdentityConfidence(prior, entry.evidence) === 'certain');
      const expected = certain.length === 1 ? 'certain' : certain.length > 1 || entries.some((entry) => entry.name === prior.observedName) ? 'ambiguous' : 'absent';
      const found = matchObservedIdentity(prior, seen);
      expect(found.status).toBe(expected);
      if (found.status === 'certain') expect(found.match).toBe(certain[0]);
    }
    const many = Array.from({ length: 10_000 }, (_, n) => ({ relativePath: `f${n}`, name: `f${n}`, isDirectory: false, evidence: { providerKind: 'local_fs' as const, osDeviceId: '1', osInode: String(n), observedName: `f${n}` } }));
    const from = performance.now();
    const index = indexObserved(many);
    for (const entry of many) expect(matchObservedIdentity(entry.evidence, index).status).toBe('certain');
    // Comparing each with all took many seconds. The limit is wide, because test computers differ.
    expect(performance.now() - from).toBeLessThan(2_000);
  });

  it('enforces collision Keep Both / Skip / Replace, verified move, and halts without blind delete on partial failure', async () => {
    const srcRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-op-src-'));
    const dstRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-op-dst-'));
    const srcFile = path.join(srcRoot, 'Detail.pdf');
    await fs.writeFile(srcFile, 'DETAIL-SHEET-BYTES');
    await fs.writeFile(path.join(dstRoot, 'Detail.pdf'), 'EXISTING-DESTINATION-BYTES');

    // 1. Keep Both (default) creates 'Detail (1).pdf' and keeps source intact
    const keepBoth = await executeSafeFileOperation({
      operation: 'copy',
      sourcePath: srcFile,
      destinationDir: dstRoot,
      targetName: 'Detail.pdf',
      collisionPolicy: 'keep_both'
    });
    expect(keepBoth.state).toBe('confirmed');
    expect(keepBoth.verifiedSha256Match).toBe(true);
    expect(path.basename(keepBoth.destinationPath!)).toBe('Detail (1).pdf');

    // 2. Skip leaves existing destination untouched
    const skipped = await executeSafeFileOperation({
      operation: 'copy',
      sourcePath: srcFile,
      destinationDir: dstRoot,
      targetName: 'Detail.pdf',
      collisionPolicy: 'skip'
    });
    // Nothing was written, so it is not reported as done.
    expect(skipped.state).toBe('cancelled');
    expect(await fs.readFile(path.join(dstRoot, 'Detail.pdf'), 'utf8')).toBe('EXISTING-DESTINATION-BYTES');

    // 3. Simulated verification fault during cross-root move MUST preserve source (never blind delete!)
    const partialMove = await executeSafeFileOperation({
      operation: 'move',
      sourcePath: srcFile,
      destinationDir: dstRoot,
      targetName: 'Moved-Partial.pdf',
      collisionPolicy: 'keep_both',
      simulateFaultAfterCopy: true
    });
    expect(partialMove.state).toBe('partial_requires_review');
    expect(partialMove.sourceStillExists).toBe(true);

    // 4. Clean verified move deletes source only after SHA-256 verification succeeds
    const cleanMove = await executeSafeFileOperation({
      operation: 'move',
      sourcePath: srcFile,
      destinationDir: dstRoot,
      targetName: 'Moved-Clean.pdf',
      collisionPolicy: 'keep_both'
    });
    expect(cleanMove.state).toBe('confirmed');
    expect(cleanMove.sourceStillExists).toBe(false);
    expect(await fs.readFile(cleanMove.destinationPath!, 'utf8')).toBe('DETAIL-SHEET-BYTES');

    // 5. Metadata-only indexer respects CAD/BIM unsupported geometry boundary (AI-DATA-01)
    expect(inspectMetadataOnly('/nas/Tower.rvt')).toMatchObject({
      detectedApplication: 'Autodesk Revit',
      textExtractionSupported: false,
      metadataOnlyDefault: true
    });
    expect(inspectMetadataOnly('/nas/Spec.pdf')).toMatchObject({
      detectedApplication: 'PDF Document',
      textExtractionSupported: true,
      metadataOnlyDefault: true
    });

    await fs.rm(srcRoot, { recursive: true, force: true });
    await fs.rm(dstRoot, { recursive: true, force: true });
  });

  it('rejects UNC/SMB/Volumes SQLite paths, normalizes Windows/macOS path aliases, and reconciles multi-companion NAS observations (FILE-NAS-01 / OPS-01)', () => {
    expect(() => assertDeviceLocalDbPath('\\\\nas01.studio\\projects\\cwos.sqlite')).toThrow(
      /NAS\/SMB\/network storage/
    );
    expect(() => assertDeviceLocalDbPath('//nas01.studio/projects/cwos.sqlite')).toThrow(
      /NAS\/SMB\/network storage/
    );
    expect(() => assertDeviceLocalDbPath('smb://nas01/share/cwos.sqlite')).toThrow(
      /NAS\/SMB\/network storage/
    );
    expect(() => assertDeviceLocalDbPath('/Volumes/StudioNAS/cwos.sqlite')).toThrow(
      /NAS\/SMB\/network storage/
    );

    expect(normalizeCrossOsRelativePath('\\\\StudioNAS\\Shared\\01 Drawings\\Plan.dwg')).toBe(
      '01 Drawings/Plan.dwg'
    );
    expect(normalizeCrossOsRelativePath('/Volumes/Shared/01 Drawings/Plan.dwg')).toBe(
      '01 Drawings/Plan.dwg'
    );

    const winCompanion = {
      providerKind: 'nas_smb' as const,
      osDeviceId: 'win-smb-1',
      osInode: '101',
      sizeBytes: 4096,
      headerSha256: 'abc123',
      observedName: 'Plan.dwg'
    };
    const macCompanionSameContent = {
      providerKind: 'nas_smb' as const,
      osDeviceId: 'mac-smb-9',
      osInode: '909',
      sizeBytes: 4096,
      headerSha256: 'abc123',
      observedName: 'Plan.dwg'
    };
    const macCompanionDiverged = {
      ...macCompanionSameContent,
      headerSha256: 'different-digest'
    };
    expect(reconcileCompanionObservations(winCompanion, macCompanionSameContent)).toBe('consistent');
    expect(reconcileCompanionObservations(winCompanion, macCompanionDiverged)).toBe(
      'conflict_requires_reconciliation'
    );
    expect(FileOperationsBroker).toBeDefined();
    expect(SourceCapabilityRegistry).toBeDefined();
  });
});
