import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DomainError } from '@cwos/domain';

export interface LocalEncryptionKeyProvider {
  isSecureBackendAvailable(): boolean;
  getOrCreateAccountDataKey(accountId: string): Buffer;
  rotateAccountDataKey(accountId: string): { previousKey: Buffer; nextKey: Buffer };
  commitRotatedAccountDataKey(accountId: string, nextKey: Buffer): void;
  lockAccountKey(accountId: string): void;
  lockAll(): void;
}

export interface SafeStorageBackend {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

/**
 * OS-backed key wrapper using Electron `safeStorage`.
 * IMPORTANT (OPS-01 / Tech Spec §40.2):
 * `safeStorage` alone is NOT SQLite encryption; it protects per-account 32-byte AES-256-GCM keys
 * used to encrypt sensitive local records, drafts, pending operations, and quarantine entries.
 * Fails closed whenever the OS secure storage backend is unavailable.
 */
export class SafeStorageKeyProvider implements LocalEncryptionKeyProvider {
  private readonly unlockedKeys = new Map<string, Buffer>();

  constructor(
    private readonly keyDirectory: string,
    private readonly safeStorage: SafeStorageBackend
  ) {}

  isSecureBackendAvailable(): boolean {
    return this.safeStorage.isEncryptionAvailable();
  }

  getOrCreateAccountDataKey(accountId: string): Buffer {
    if (!this.isSecureBackendAvailable()) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        'OS secure credential storage is unavailable; refusing unencrypted local database downgrade'
      );
    }

    const cached = this.unlockedKeys.get(accountId);
    if (cached) {
      return cached;
    }

    fs.mkdirSync(this.keyDirectory, { recursive: true });
    const keyFile = path.join(this.keyDirectory, `${accountId.replace(/[^a-zA-Z0-9_-]/g, '_')}.key.enc`);

    if (fs.existsSync(keyFile)) {
      const wrapped = fs.readFileSync(keyFile);
      const hex = this.safeStorage.decryptString(wrapped);
      const key = Buffer.from(hex, 'hex');
      if (key.length !== 32) {
        throw new DomainError('PRECONDITION_FAILED', 'Corrupted wrapped local encryption key');
      }
      this.unlockedKeys.set(accountId, key);
      return key;
    }

    const freshKey = crypto.randomBytes(32);
    const wrapped = this.safeStorage.encryptString(freshKey.toString('hex'));
    fs.writeFileSync(keyFile, wrapped, { mode: 0o600 });
    this.unlockedKeys.set(accountId, freshKey);
    return freshKey;
  }

  rotateAccountDataKey(accountId: string): { previousKey: Buffer; nextKey: Buffer } {
    const previousKey = this.getOrCreateAccountDataKey(accountId);
    const nextKey = crypto.randomBytes(32);
    return { previousKey, nextKey };
  }

  commitRotatedAccountDataKey(accountId: string, nextKey: Buffer): void {
    if (!this.isSecureBackendAvailable()) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        'OS secure credential storage is unavailable during key rotation commit'
      );
    }
    fs.mkdirSync(this.keyDirectory, { recursive: true });
    const keyFile = path.join(this.keyDirectory, `${accountId.replace(/[^a-zA-Z0-9_-]/g, '_')}.key.enc`);
    const wrapped = this.safeStorage.encryptString(nextKey.toString('hex'));
    fs.writeFileSync(keyFile, wrapped, { mode: 0o600 });
    const prev = this.unlockedKeys.get(accountId);
    if (prev && prev !== nextKey) {
      prev.fill(0);
    }
    this.unlockedKeys.set(accountId, nextKey);
  }

  lockAccountKey(accountId: string): void {
    const existing = this.unlockedKeys.get(accountId);
    if (existing) {
      existing.fill(0);
      this.unlockedKeys.delete(accountId);
    }
  }

  lockAll(): void {
    for (const [id] of this.unlockedKeys) {
      this.lockAccountKey(id);
    }
  }
}

/**
 * Isolated test-only key provider that explicitly refuses non-test environments.
 */
export class EphemeralTestKeyProvider implements LocalEncryptionKeyProvider {
  private readonly keys = new Map<string, Buffer>();
  private available = true;

  constructor(options?: { simulateUnavailable?: boolean }) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('EphemeralTestKeyProvider cannot be constructed in production');
    }
    this.available = !options?.simulateUnavailable;
  }

  setAvailable(available: boolean): void {
    this.available = available;
  }

  isSecureBackendAvailable(): boolean {
    return this.available;
  }

  getOrCreateAccountDataKey(accountId: string): Buffer {
    if (!this.available) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        'OS secure credential storage is unavailable; refusing plaintext downgrade'
      );
    }
    let key = this.keys.get(accountId);
    if (!key) {
      key = crypto.randomBytes(32);
      this.keys.set(accountId, key);
    }
    return key;
  }

  rotateAccountDataKey(accountId: string): { previousKey: Buffer; nextKey: Buffer } {
    const previousKey = this.getOrCreateAccountDataKey(accountId);
    const nextKey = crypto.randomBytes(32);
    return { previousKey, nextKey };
  }

  commitRotatedAccountDataKey(accountId: string, nextKey: Buffer): void {
    const prev = this.keys.get(accountId);
    if (prev && prev !== nextKey) {
      prev.fill(0);
    }
    this.keys.set(accountId, nextKey);
  }

  lockAccountKey(accountId: string): void {
    const key = this.keys.get(accountId);
    if (key) {
      key.fill(0);
      this.keys.delete(accountId);
    }
  }

  lockAll(): void {
    for (const [id] of this.keys) {
      this.lockAccountKey(id);
    }
  }
}

export function encryptPayloadAesGcm(key: Buffer, aad: string, plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    v: 1,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: encrypted.toString('base64')
  });
}

export function decryptPayloadAesGcm(key: Buffer, aad: string, encoded: string): string {
  const parsed = JSON.parse(encoded) as { v: number; iv: string; tag: string; ct: string };
  if (parsed.v !== 1) {
    throw new DomainError('PRECONDITION_FAILED', 'Unsupported encrypted local payload version');
  }
  const iv = Buffer.from(parsed.iv, 'base64');
  const tag = Buffer.from(parsed.tag, 'base64');
  const ct = Buffer.from(parsed.ct, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}
