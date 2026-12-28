import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {
  CWOS_PACKAGE_CURRENT_VERSION,
  CWOS_PACKAGE_FORMAT_ID,
  CWOS_PACKAGE_MIN_APP_VERSION,
  DomainError,
  type CwosPackageHeader,
  type CwosPackagePayload
} from '@cwos/domain';

const MAGIC = Buffer.from([0x43, 0x57, 0x4f, 0x53, 0x50, 0x4b, 0x47, 0x00]); // "CWOSPKG\0"
const TAG_LENGTH = 16;
const SALT_LENGTH = 32;
const IV_LENGTH = 12;
const MAX_HEADER_BYTES = 2 * 1024 * 1024;
const MAX_PAYLOAD_BYTES = 128 * 1024 * 1024;

/**
 * Derives a per-organisation, per-package AES-256 key via standard HKDF-SHA256.
 * No universal decryption key is embedded inside the exported file or renderer.
 */
function derivePackageKey(masterSecret: string, orgId: string, formatVersion: number, salt: Buffer): Buffer {
  const info = Buffer.from(`cwos-package:v${formatVersion}:org:${orgId}`, 'utf8');
  return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(masterSecret, 'utf8'), salt, info, 32));
}

export function resolveExportMasterSecret(): string {
  const envKey = process.env.CWOS_EXPORT_MASTER_KEY?.trim()
    || process.env.CWOS_SESSION_SECRET?.trim()
    || process.env.CWOS_ENCRYPTION_KEY?.trim();
  if (envKey && envKey.length >= 16) return envKey;
  // Deterministic deployment-scoped fallback for local demo / test environments when env secret is unset.
  return crypto.createHash('sha256').update(`cwos-local-export-key:${process.env.CWOS_DATA_DIR ?? 'default'}`).digest('hex');
}

/**
 * Encodes a structured CWOS project snapshot into an authenticated, compressed, AES-256-GCM encrypted `.cwos` binary package.
 * Binary layout:
 *   [8B Magic "CWOSPKG\0"][2B Version uint16 BE][4B HeaderLen uint32 BE][Header JSON UTF-8]
 *   [4B CipherLen uint32 BE][AES-256-GCM Ciphertext][16B GCM Auth Tag]
 * The Magic + Version + HeaderLen + Header bytes are bound as Additional Authenticated Data (AAD).
 */
export function encodeCwosPackage(
  payload: CwosPackagePayload,
  counts: Record<string, number>,
  masterSecret: string = resolveExportMasterSecret()
): Buffer {
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const compressed = zlib.gzipSync(plaintext, { level: 6 });
  const payloadSha256 = crypto.createHash('sha256').update(compressed).digest('hex');
  const salt = crypto.randomBytes(SALT_LENGTH);
  const iv = crypto.randomBytes(IV_LENGTH);

  const header: CwosPackageHeader = {
    format: CWOS_PACKAGE_FORMAT_ID,
    formatVersion: CWOS_PACKAGE_CURRENT_VERSION,
    minAppVersion: CWOS_PACKAGE_MIN_APP_VERSION,
    exportedAt: payload.exportedAt,
    orgId: payload.orgId,
    orgName: payload.orgName,
    exportedByAccountId: payload.exportedBy.accountId,
    projectCount: payload.projects.length,
    projectIds: payload.projects.map((p) => p.id),
    cipher: 'aes-256-gcm',
    compression: 'gzip',
    keyDerivation: 'hkdf-sha256-org-authorized',
    saltB64: salt.toString('base64'),
    ivB64: iv.toString('base64'),
    payloadSha256,
    manifestSummary: {
      counts,
      partialOrCompleteStatus: payload.sourceUnavailableIds.length > 0 ? 'partial' : 'complete',
      excludedPhysicalBinaries: true,
      sourceUnavailableCount: payload.sourceUnavailableIds.length
    }
  };

  const headerBuf = Buffer.from(JSON.stringify(header), 'utf8');
  const prefix = Buffer.alloc(MAGIC.length + 2 + 4);
  MAGIC.copy(prefix, 0);
  prefix.writeUInt16BE(CWOS_PACKAGE_CURRENT_VERSION, MAGIC.length);
  prefix.writeUInt32BE(headerBuf.length, MAGIC.length + 2);
  const aad = Buffer.concat([prefix, headerBuf]);

  const key = derivePackageKey(masterSecret, payload.orgId, CWOS_PACKAGE_CURRENT_VERSION, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const cipherLenBuf = Buffer.alloc(4);
  cipherLenBuf.writeUInt32BE(ciphertext.length, 0);

  return Buffer.concat([aad, cipherLenBuf, ciphertext, authTag]);
}

export function parseCwosPackageEnvelope(buffer: Buffer): {
  version: number;
  header: CwosPackageHeader;
  aad: Buffer;
  ciphertext: Buffer;
  authTag: Buffer;
} {
  const minSize = MAGIC.length + 2 + 4 + 4 + TAG_LENGTH;
  if (!Buffer.isBuffer(buffer) || buffer.length < minSize) {
    throw new DomainError('VALIDATION_ERROR', 'This file is not a valid Creative Work OS (.cwos) package.');
  }
  if (!buffer.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new DomainError('VALIDATION_ERROR', 'This file is not a Creative Work OS (.cwos) package.');
  }
  const version = buffer.readUInt16BE(MAGIC.length);
  if (version < 1 || version > CWOS_PACKAGE_CURRENT_VERSION) {
    throw new DomainError(
      'PRECONDITION_FAILED',
      `This .cwos package uses format version ${version}, which is not supported by this version of Creative Work OS. Please update the application.`
    );
  }
  const headerLen = buffer.readUInt32BE(MAGIC.length + 2);
  const headerStart = MAGIC.length + 6;
  if (headerLen === 0 || headerLen > MAX_HEADER_BYTES || headerStart + headerLen + 4 + TAG_LENGTH > buffer.length) {
    throw new DomainError('VALIDATION_ERROR', 'This .cwos package is corrupted or incomplete.');
  }
  const headerBuf = buffer.subarray(headerStart, headerStart + headerLen);
  let header: CwosPackageHeader;
  try {
    header = JSON.parse(headerBuf.toString('utf8')) as CwosPackageHeader;
  } catch {
    throw new DomainError('VALIDATION_ERROR', 'This .cwos package header is corrupted.');
  }
  if (header.format !== CWOS_PACKAGE_FORMAT_ID || header.formatVersion !== version || header.cipher !== 'aes-256-gcm') {
    throw new DomainError('VALIDATION_ERROR', 'This .cwos package header is invalid or unsupported.');
  }
  const cipherLenOffset = headerStart + headerLen;
  const cipherLen = buffer.readUInt32BE(cipherLenOffset);
  const cipherStart = cipherLenOffset + 4;
  if (cipherLen > MAX_PAYLOAD_BYTES || cipherStart + cipherLen + TAG_LENGTH !== buffer.length) {
    throw new DomainError('VALIDATION_ERROR', 'This .cwos package is truncated or corrupted.');
  }
  const aad = buffer.subarray(0, cipherLenOffset);
  const ciphertext = buffer.subarray(cipherStart, cipherStart + cipherLen);
  const authTag = buffer.subarray(cipherStart + cipherLen);
  return { version, header, aad, ciphertext, authTag };
}

/**
 * Verifies container integrity, checks Organisation authorisation binding, decrypts AEAD AES-256-GCM payload,
 * verifies SHA-256 payload digest, and returns the verified read-only snapshot.
 */
export function decodeAndVerifyCwosPackage(
  buffer: Buffer,
  expectedOrgId: string,
  masterSecret: string = resolveExportMasterSecret()
): { header: CwosPackageHeader; payload: CwosPackagePayload } {
  const { version, header, aad, ciphertext, authTag } = parseCwosPackageEnvelope(buffer);

  if (header.orgId !== expectedOrgId) {
    throw new DomainError(
      'FORBIDDEN',
      'Access denied. This .cwos package belongs to a different Organisation and cannot be opened with your current account.'
    );
  }

  const salt = Buffer.from(header.saltB64, 'base64');
  const iv = Buffer.from(header.ivB64, 'base64');
  if (salt.length !== SALT_LENGTH || iv.length !== IV_LENGTH) {
    throw new DomainError('VALIDATION_ERROR', 'This .cwos package cryptographic parameters are corrupted.');
  }

  const key = derivePackageKey(masterSecret, expectedOrgId, version, salt);
  let compressed: Buffer;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(aad);
    decipher.setAuthTag(authTag);
    compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    throw new DomainError(
      'VALIDATION_ERROR',
      'Integrity verification failed. This .cwos package is corrupted, tampered with, or encrypted for another deployment.'
    );
  }

  const actualHash = crypto.createHash('sha256').update(compressed).digest('hex');
  if (actualHash !== header.payloadSha256) {
    throw new DomainError('VALIDATION_ERROR', 'This .cwos package failed integrity verification.');
  }

  let payload: CwosPackagePayload;
  try {
    const jsonBuf = zlib.gunzipSync(compressed);
    payload = JSON.parse(jsonBuf.toString('utf8')) as CwosPackagePayload;
  } catch {
    throw new DomainError('VALIDATION_ERROR', 'This .cwos package payload could not be decompressed.');
  }

  if (payload.format !== CWOS_PACKAGE_FORMAT_ID || payload.orgId !== expectedOrgId || !Array.isArray(payload.projects)) {
    throw new DomainError('VALIDATION_ERROR', 'This .cwos package content structure is invalid.');
  }

  return { header, payload };
}
