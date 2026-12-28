import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isPrivateLanAddress, readLanDeployment } from '../../apps/api/src/lan-deployment';
import { officeDataDirectory, officeInvitationFromArguments, officeServerOrigin, readOfficeServer, saveOfficeServer, testOfficeServer } from '../../apps/desktop/main/server-connection';

describe('office server configuration', () => {
  it('selects a private listener and refuses plaintext, development auth or an embedded database', () => {
    expect(isPrivateLanAddress('192.168.1.20')).toBe(true);
    for (const address of ['0.0.0.0', '127.0.0.1', '198.51.100.1', '::1']) expect(isPrivateLanAddress(address)).toBe(false);
    expect(readLanDeployment({})).toBeUndefined();
    const settings = {
      CWOS_LAN_BIND_ADDRESS: '192.168.1.20', WEB_ORIGIN: 'https://cwos.office.example:8443',
      NODE_ENV: 'production', CWOS_AUTH_MODE: 'auth0', AUTH0_DOMAIN: 'identity.example',
      AUTH0_CLIENT_ID: 'test-client', AUTH0_AUDIENCE: 'https://api.example', DATABASE_URL: 'postgres://localhost/cwos',
      CWOS_TLS_CERT_FILE: __filename, CWOS_TLS_KEY_FILE: __filename
    };
    expect(readLanDeployment(settings)).toMatchObject({ host: '192.168.1.20', port: 8443 });
    expect(() => readLanDeployment({ ...settings, NODE_ENV: 'development' })).toThrow('production');
    expect(() => readLanDeployment({ ...settings, WEB_ORIGIN: 'http://cwos.office.example' })).toThrow('HTTPS');
    expect(() => readLanDeployment({ ...settings, DATABASE_URL: 'pglite://memory' })).toThrow('PostgreSQL');
  });

  it('persists a canonical HTTPS address and isolates per-server data folders', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cwos-office-'));
    try {
      const file = path.join(dir, 'connection.json');
      expect(readOfficeServer(file)).toBeNull();
      saveOfficeServer(file, 'https://OFFICE.example/');
      expect(readOfficeServer(file)).toBe('https://office.example');
      expect(officeDataDirectory(dir, 'https://office.example')).not.toEqual(officeDataDirectory(dir, 'https://other.example'));
      expect(() => officeServerOrigin('https://user:password@office.example')).toThrow();
      expect(() => officeServerOrigin('http://office.example')).toThrow();
      saveOfficeServer(file, null);
      expect(readOfficeServer(file)).toBeNull();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('validates invitation targets separately from saving a server and fails a wrong server identity', async () => {
    const origin = 'https://office.example';
    const token = 'cwos_inv_' + 'A'.repeat(32);
    const link = 'creativeworkos-demo://invite?' + new URLSearchParams({ server: origin, token });
    expect(officeInvitationFromArguments([link])).toEqual({ origin, token });
    expect(officeInvitationFromArguments([link.replace('https', 'http')])).toBeNull();
    const verify = (address: string) => testOfficeServer(origin, async (url, options) => {
      expect(options).toMatchObject({ redirect: 'error', credentials: 'omit' });
      return Response.json(url.endsWith('/health') ? { dbConnected: true, version: 'v1', service: 'api' } : { webAddress: address });
    });
    await expect(verify(origin)).resolves.toBeUndefined();
    await expect(verify('https://different.example')).rejects.toThrow('could not be verified');
  });
});
