import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { SqlExecutor } from '@cwos/database';

export function deploymentEncryptionKey(env: NodeJS.ProcessEnv = process.env): Buffer | null {
  const value = env.CWOS_CONFIG_ENCRYPTION_KEY?.trim();
  if (!value) return null;
  if (!/^[A-Za-z0-9+/]{43}=$/.test(value)) throw new Error('CWOS_CONFIG_ENCRYPTION_KEY must be a base64-encoded 32-byte key.');
  return Buffer.from(value, 'base64');
}

/** Purpose binding prevents moving a ciphertext between deployment settings and outbox jobs. */
export function sealDeploymentSecret(value: string, key: Buffer, purpose: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(purpose));
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((item) => item.toString('base64url')).join('.');
}

export function openDeploymentSecret(envelope: string, key: Buffer, purpose: string): string {
  const parts = envelope.split('.');
  if (parts.length !== 3) throw new Error('Invalid encrypted deployment setting.');
  const iv = Buffer.from(parts[0]!, 'base64url');
  const tag = Buffer.from(parts[1]!, 'base64url');
  const encrypted = Buffer.from(parts[2]!, 'base64url');
  if (tag.length !== 16 || iv.length !== 12) throw new Error('Invalid encrypted deployment setting.');
  const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  decipher.setAAD(Buffer.from(purpose));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

export async function effectiveResendKey(db: Pick<SqlExecutor, 'query'>): Promise<string | undefined> {
  const root = deploymentEncryptionKey();
  const row = (await db.query<{ encrypted_api_key: string }>(
    "SELECT encrypted_api_key FROM deployment_email_configuration WHERE provider = 'resend'"
  )).rows[0];
  if (!row) return process.env.RESEND_API_KEY?.trim();
  if (!root) throw new Error('CWOS_CONFIG_ENCRYPTION_KEY is required to read the active Resend credential.');
  return openDeploymentSecret(row.encrypted_api_key, root, 'resend_api_key');
}

export function resendSender(address: string, name?: string): string {
  const display = name?.replace(/[\r\n<>"]/g, '').trim();
  return display ? display + ' <' + address + '>' : address;
}

export async function submitResendEmail(
  apiKey: string,
  message: Record<string, unknown>,
  idempotencyKey: string,
  options?: { endpoint?: string; fetchImpl?: typeof fetch }
): Promise<string> {
  const response = await (options?.fetchImpl ?? fetch)(options?.endpoint ?? 'https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: 'Bearer ' + apiKey,
      'Idempotency-Key': idempotencyKey
    },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(8000),
    redirect: 'error'
  });
  if (!response.ok) throw new Error('Resend rejected the email (' + response.status + ').');
  const body = await response.json().catch(() => ({})) as { id?: unknown };
  if (typeof body.id !== 'string' || !body.id.trim()) throw new Error('Resend did not return a message ID.');
  return body.id;
}
