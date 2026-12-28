import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import type { UtilityProcess } from 'electron';
import {
  IS_LOCAL_DEMO_EDITION,
  localDemoServerEnv,
  startEmbeddedLocalDemo
} from '../../apps/desktop/main/local-demo';

class FakeChild extends EventEmitter {
  sent: unknown[] = [];
  killed = false;
  postMessage(msg: unknown) {
    this.sent.push(msg);
    if ((msg as { type?: string }).type === 'shutdown') setImmediate(() => this.emit('exit', 0));
  }
  kill() {
    this.killed = true;
    this.emit('exit', 1);
    return true;
  }
}

const forkReturning = (child: FakeChild, onFork?: (args: string[]) => void) => (_path: string, args: string[]) => {
  onFork?.(args);
  return child as unknown as UtilityProcess;
};

describe('Local Demo Edition boundaries', () => {
  it('is off unless the packaging step compiles the local-demo edition in (no environment switch)', () => {
    expect(IS_LOCAL_DEMO_EDITION).toBe(false);
  });

  it('strips server deployment settings from the embedded server environment', () => {
    const env = localDemoServerEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://prod',
      CWOS_LAN_BIND_ADDRESS: '192.168.1.10',
      CWOS_TLS_CERT_FILE: 'office-certificate.pem',
      CWOS_TLS_KEY_FILE: 'office-private-key.pem',
      CWOS_AUTH_MODE: 'auth0',
      CWOS_API_BASE_URL: 'https://office.example',
      RESEND_API_KEY: 'k',
      RESEND_WEBHOOK_SECRET: 'webhook-signing-key',
      CWOS_CONFIG_ENCRYPTION_KEY: 'server-root-key',
      CWOS_PLATFORM_ADMIN_ACCOUNT_IDS: 'platform-account-id',
      CWOS_TEST_EMAIL_RECIPIENTS: 'qa@studio.test',
      AUTH0_DOMAIN: 'tenant.auth0.com',
      STRIPE_SECRET_KEY: 's',
      PATH: 'C:\\Windows',
      APPDATA: 'C:\\Users\\x\\AppData\\Roaming'
    });
    expect(env).toEqual({ PATH: 'C:\\Windows', APPDATA: 'C:\\Users\\x\\AppData\\Roaming' });
  });

  it('starts the embedded server in its own data folder, resolves its URL, and shuts it down cleanly', async () => {
    const child = new FakeChild();
    let forkedArgs: string[] = [];
    const pending = startEmbeddedLocalDemo({
      fork: forkReturning(child, (a) => (forkedArgs = a)),
      serverEntryPath: '/app/dist/demo-server/index.js',
      userDataDir: '/users/a/Creative Work OS Local Demo',
      webDistDir: '/app/resources/web/dist'
    });
    child.emit('message', { type: 'ready', apiUrl: 'http://127.0.0.1:47321/', webUrl: 'http://127.0.0.1:47321/' });
    const demo = await pending;
    expect(demo.apiUrl).toBe('http://127.0.0.1:47321');
    expect(demo.webUrl).toBe('http://127.0.0.1:47321');
    expect(forkedArgs[0]).toMatch(/local-demo-data$/);
    expect(forkedArgs[1]).toBe('/app/resources/web/dist');
    await demo.shutdown();
    expect(child.sent).toContainEqual({ type: 'shutdown' });
    expect(child.killed).toBe(false);
  });

  it('fails start-up with the server error, or when the server exits early', async () => {
    const failing = new FakeChild();
    const p1 = startEmbeddedLocalDemo({ fork: forkReturning(failing), serverEntryPath: 'x', userDataDir: 'y' });
    failing.emit('message', { type: 'error', message: 'database folder is locked' });
    await expect(p1).rejects.toThrow('database folder is locked');

    const exiting = new FakeChild();
    const p2 = startEmbeddedLocalDemo({ fork: forkReturning(exiting), serverEntryPath: 'x', userDataDir: 'y' });
    exiting.emit('exit', 3);
    await expect(p2).rejects.toThrow(/exit code 3/);
  });
});
