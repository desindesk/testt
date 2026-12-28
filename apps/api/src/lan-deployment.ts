import { isIPv4 } from 'node:net';
import { readFileSync } from 'node:fs';

export function isPrivateLanAddress(address: string): boolean {
  if (!isIPv4(address)) return false;
  const [first, second] = address.split('.').map(Number);
  return first === 10 || (first === 172 && second! >= 16 && second! <= 31) || (first === 192 && second === 168);
}

export function readLanDeployment(env: NodeJS.ProcessEnv = process.env) {
  if (!env.CWOS_LAN_BIND_ADDRESS) return undefined;
  const host = env.CWOS_LAN_BIND_ADDRESS.trim();
  if (!isPrivateLanAddress(host)) throw new Error('CWOS_LAN_BIND_ADDRESS must be the private IPv4 address of this computer.');

  const web = new URL(env.WEB_ORIGIN ?? '');
  if (web.protocol !== 'https:' || web.href !== `${web.origin}/` || web.hostname === 'localhost' || web.hostname.startsWith('127.')) {
    throw new Error('WEB_ORIGIN must be the single HTTPS address used by office clients.');
  }
  if (env.NODE_ENV !== 'production' || env.CWOS_AUTH_MODE !== 'auth0' ||
      !env.AUTH0_DOMAIN?.trim() || !env.AUTH0_CLIENT_ID?.trim() || !env.AUTH0_AUDIENCE?.trim()) {
    throw new Error('Office mode requires production settings and an Auth0 application.');
  }
  if (!/^postgres(?:ql)?:\/\//.test(env.DATABASE_URL ?? '')) throw new Error('Office mode requires a PostgreSQL DATABASE_URL.');
  if (!env.CWOS_TLS_CERT_FILE || !env.CWOS_TLS_KEY_FILE) throw new Error('Office mode requires a certificate and private key.');
  const port = Number(env.PORT ?? (web.port || 443));
  if (!Number.isInteger(port) || port < 1 || port > 65535 || port !== Number(web.port || 443)) {
    throw new Error('PORT must match the port in WEB_ORIGIN.');
  }

  return { host, port, web, httpsOptions: {
    cert: readFileSync(env.CWOS_TLS_CERT_FILE),
    key: readFileSync(env.CWOS_TLS_KEY_FILE),
    minVersion: 'TLSv1.2' as const
  } };
}
