import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PhysicalIdentityEvidence, evaluatePhysicalIdentityConfidence } from '@cwos/domain';

export interface ObservedFileEntry {
  relativePath: string;
  name: string;
  isDirectory: boolean;
  evidence: PhysicalIdentityEvidence;
}

const HEADER_BYTES_LIMIT = 65_536;

/**
 * What two pieces of evidence must share before evaluatePhysicalIdentityConfidence can call them certain. Looking up by
 * these keeps a folder of ten thousand files quick. The rule itself still decides.
 */
export function identityKeys(evidence: PhysicalIdentityEvidence): string[] {
  const keys: string[] = [];
  if (evidence.providerObjectId) keys.push(JSON.stringify([evidence.providerKind, evidence.providerObjectId]));
  if (evidence.osDeviceId && evidence.osInode) keys.push(JSON.stringify([evidence.providerKind, evidence.osDeviceId, evidence.osInode]));
  return keys;
}

export interface ObservedIndex { byKey: Map<string, ObservedFileEntry[]>; names: Set<string> }

export function indexObserved(entries: readonly ObservedFileEntry[]): ObservedIndex {
  const byKey = new Map<string, ObservedFileEntry[]>();
  for (const entry of entries) {
    for (const key of identityKeys(entry.evidence)) {
      const same = byKey.get(key);
      if (same) same.push(entry); else byKey.set(key, [entry]);
    }
  }
  return { byKey, names: new Set(entries.map((entry) => entry.name)) };
}

export async function extractFileIdentityEvidence(
  targetPath: string,
  providerKind: 'local_fs' | 'nas_smb' = 'local_fs'
): Promise<PhysicalIdentityEvidence> {
  const stat = await fs.stat(targetPath);
  const name = path.basename(targetPath);

  let headerSha256: string | undefined;
  if (stat.isFile()) {
    const fh = await fs.open(targetPath, 'r');
    try {
      const readLen = Math.min(stat.size, HEADER_BYTES_LIMIT);
      const buffer = Buffer.alloc(readLen);
      if (readLen > 0) {
        await fh.read(buffer, 0, readLen, 0);
      }
      headerSha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    } finally {
      await fh.close();
    }
  }

  return {
    providerKind,
    osDeviceId: String(stat.dev),
    osInode: String(stat.ino),
    sizeBytes: stat.size,
    headerSha256,
    observedName: name,
    lastModifiedAt: stat.mtime.toISOString()
  };
}

export async function computeFullFileSha256(targetPath: string): Promise<string> {
  const data = await fs.readFile(targetPath);
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function matchObservedIdentity(
  prior: PhysicalIdentityEvidence,
  candidates: ObservedIndex
): { status: 'certain'; match: ObservedFileEntry } | { status: 'ambiguous' | 'absent' } {
  const matches = [...new Set(identityKeys(prior).flatMap((key) => candidates.byKey.get(key) ?? []))].filter(
    (cand) => evaluatePhysicalIdentityConfidence(prior, cand.evidence) === 'certain'
  );
  if (matches.length === 1) {
    return { status: 'certain', match: matches[0]! };
  }
  if (matches.length > 1) {
    return { status: 'ambiguous' };
  }

  // Even if an identically named file exists without verified OS/provider identity,
  // NEVER auto-relink by filename alone (Product §15; Tech §7.2)!
  if (candidates.names.has(prior.observedName)) {
    return { status: 'ambiguous' };
  }

  return { status: 'absent' };
}

/**
 * Normalizes Windows UNC/backslash and macOS/POSIX share-relative paths into comparable segments
 * for cross-companion observation correlation without inferring identity from path alone.
 */
export function normalizeCrossOsRelativePath(
  inputPath: string,
  shareBasePrefix?: string
): string {
  let normalized = inputPath.replace(/\\/g, '/');
  if (shareBasePrefix) {
    const cleanPrefix = shareBasePrefix.replace(/\\/g, '/').replace(/\/+$/, '');
    const lowerNorm = normalized.toLowerCase();
    const lowerPrefix = cleanPrefix.toLowerCase();
    if (lowerNorm === lowerPrefix) {
      return '';
    }
    if (lowerNorm.startsWith(`${lowerPrefix}/`)) {
      normalized = normalized.slice(cleanPrefix.length);
    }
  }
  return normalized
    .replace(/^(?:smb:\/\/[^/]+\/[^/]+|\/\/[^/]+\/[^/]+|\/Volumes\/[^/]+|\/mnt\/[^/]+|[A-Za-z]:)/i, '')
    .replace(/\/+/g, '/')
    .replace(/^\/+/, '');
}

/**
 * Multi-companion NAS observation merger (Tech Spec §37.1, FILE-NAS-01):
 * Confirms matching identity across Windows/macOS path aliases ONLY when content fingerprint/object ID agrees;
 * flags conflicting header digests or sizes as ambiguous rather than picking newest timestamp.
 */
export function reconcileCompanionObservations(
  primary: PhysicalIdentityEvidence,
  secondary: PhysicalIdentityEvidence
): 'consistent' | 'conflict_requires_reconciliation' {
  if (primary.providerKind !== secondary.providerKind) {
    return 'conflict_requires_reconciliation';
  }
  if (
    primary.providerObjectId &&
    secondary.providerObjectId &&
    primary.providerObjectId !== secondary.providerObjectId
  ) {
    return 'conflict_requires_reconciliation';
  }
  if (
    primary.sizeBytes !== undefined &&
    secondary.sizeBytes !== undefined &&
    primary.sizeBytes !== secondary.sizeBytes
  ) {
    return 'conflict_requires_reconciliation';
  }
  if (
    primary.headerSha256 &&
    secondary.headerSha256 &&
    primary.headerSha256 !== secondary.headerSha256
  ) {
    return 'conflict_requires_reconciliation';
  }
  if (
    evaluatePhysicalIdentityConfidence(primary, secondary) === 'certain' ||
    (primary.headerSha256 && secondary.headerSha256 && primary.sizeBytes === secondary.sizeBytes)
  ) {
    return 'consistent';
  }
  return 'conflict_requires_reconciliation';
}
