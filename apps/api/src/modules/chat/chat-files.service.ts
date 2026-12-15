import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { DomainError } from '@cwos/domain';

export interface ChatOptions {
  /** A folder the customer controls, such as a server volume or NAS share. Uploads are unavailable without it. */
  storageDir?: string;
  /** 32 bytes, base64. Encrypts files at rest with AES-256-GCM. */
  encryptionKey?: string;
  maxUploadBytes?: number;
}
export const CHAT_OPTIONS = Symbol('CHAT_OPTIONS');
export const CHAT_UPLOAD_HARD_LIMIT = 50 * 1024 * 1024;

@Injectable()
export class ChatFilesService {
  private readonly dir: string | undefined;
  private readonly key: Buffer | null;
  readonly maxBytes: number;

  constructor(@Optional() @Inject(CHAT_OPTIONS) options?: ChatOptions) {
    this.dir = options?.storageDir ?? process.env.CWOS_CHAT_STORAGE_DIR;
    const key = Buffer.from(options?.encryptionKey ?? process.env.CWOS_CHAT_STORAGE_KEY ?? '', 'base64');
    this.key = key.length === 32 ? key : null;
    const megabytes = Number(process.env.CWOS_CHAT_MAX_FILE_MB);
    this.maxBytes = Math.min(
      options?.maxUploadBytes ?? (megabytes > 0 ? megabytes * 1024 * 1024 : 20 * 1024 * 1024), CHAT_UPLOAD_HARD_LIMIT);
  }

  get configured() {
    return Boolean(this.dir && this.key);
  }

  private resolve(storageKey: string) {
    if (!this.dir || !this.key) throw new DomainError('PRECONDITION_FAILED', 'Chat file storage is not configured.');
    if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}$/.test(storageKey)) throw new DomainError('NOT_FOUND', 'File not found');
    return { file: path.join(this.dir, storageKey), key: this.key };
  }

  async write(orgId: string, bytes: Buffer): Promise<string> {
    const storageKey = `${orgId}/${crypto.randomUUID()}`;
    const { file, key } = this.resolve(storageKey);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(storageKey));
    const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(`${file}.tmp`, Buffer.concat([iv, cipher.getAuthTag(), body]), { mode: 0o600 });
    await fs.rename(`${file}.tmp`, file);
    return storageKey;
  }

  async read(storageKey: string): Promise<Buffer> {
    const { file, key } = this.resolve(storageKey);
    const stored = await fs.readFile(file).catch(() => {
      throw new DomainError('NOT_FOUND', 'This file is no longer in chat storage.');
    });
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, stored.subarray(0, 12));
    decipher.setAAD(Buffer.from(storageKey));
    decipher.setAuthTag(stored.subarray(12, 28));
    return Buffer.concat([decipher.update(stored.subarray(28)), decipher.final()]);
  }

  async remove(storageKey: string) {
    if (!this.configured) return;
    await fs.rm(this.resolve(storageKey).file, { force: true }).catch(() => undefined);
  }
}
