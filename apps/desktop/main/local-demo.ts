import path from 'node:path';
import type { UtilityProcess } from 'electron';

/**
 * Edition is fixed at build time by the packaging script (esbuild `define`), never by environment variables,
 * so a standard build can't be switched into the Local Demo's built-in sign-in.
 */
declare const __CWOS_EDITION__: string | undefined;
export const IS_POPULATE_EDITION = typeof __CWOS_EDITION__ !== 'undefined' && __CWOS_EDITION__ === 'populate';
export const IS_LOCAL_DEMO_EDITION =
  typeof __CWOS_EDITION__ !== 'undefined' &&
  (__CWOS_EDITION__ === 'local-demo' || __CWOS_EDITION__ === 'populate');

export const LOCAL_DEMO_WINDOW_TITLE = IS_POPULATE_EDITION
  ? 'Populate CWOS'
  : 'Creative Work OS — Local Demo (this computer only)';

/** Window title including the browser address, so the same studio can be opened in a web browser on this PC. */
export const localDemoWindowTitle = (webUrl: string | null) =>
  webUrl ? `${LOCAL_DEMO_WINDOW_TITLE} · Browser: ${webUrl}` : LOCAL_DEMO_WINDOW_TITLE;

/**
 * The embedded server is a local, loopback-only API. Server deployment settings from the user's environment
 * (production mode, real email providers, external database, Auth0 tenant) must not leak into it.
 */
export function localDemoServerEnv(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const blocked = /^(NODE_ENV|DATABASE_URL|WEB_ORIGIN|PORT|CWOS_LAN_BIND_ADDRESS|CWOS_TLS_.*|CWOS_AUTH_MODE|CWOS_API_BASE_URL|CWOS_CONFIG_ENCRYPTION_KEY|CWOS_PLATFORM_ADMIN_ACCOUNT_IDS|CWOS_TEST_EMAIL_RECIPIENTS|EMAIL_.*|RESEND_.*|POSTMARK_SERVER_TOKEN|AUTH0_.*|STRIPE_.*|OPENAI_.*)$/i;
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined && !blocked.test(key)) clean[key] = value;
  }
  return clean;
}

export interface EmbeddedLocalDemo {
  apiUrl: string;
  /** Same server, serving the web app for a browser on this computer; null if the web build wasn't found. */
  webUrl: string | null;
  dataDir: string;
  shutdown: () => Promise<void>;
}

/** Starts the embedded API + local sign-in in an Electron utility process and resolves with its loopback URL. */
export async function startEmbeddedLocalDemo(params: {
  fork: (modulePath: string, args: string[]) => UtilityProcess;
  serverEntryPath: string;
  userDataDir: string;
  webDistDir?: string;
  timeoutMs?: number;
  onProgress?: (text: string) => void;
}): Promise<EmbeddedLocalDemo> {
  const dataDir = path.join(params.userDataDir, IS_POPULATE_EDITION ? 'studio-populate-data' : 'local-demo-data');
  const childArgs = params.webDistDir ? [dataDir, params.webDistDir] : [dataDir];
  if (IS_POPULATE_EDITION) childArgs.push('--populate');
  const child = params.fork(params.serverEntryPath, childArgs);
  let exited = false;
  child.once('exit', () => {
    exited = true;
  });

  let webUrl: string | null = null;
  const apiUrl = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('The local demo server did not start within the expected time.')),
      params.timeoutMs ?? 120_000
    );
    child.on('message', (msg: { type?: string; apiUrl?: string; webUrl?: string | null; message?: string; text?: string }) => {
      if (msg?.type === 'progress' && msg.text) params.onProgress?.(msg.text);
      if (msg?.type === 'ready' && msg.apiUrl) {
        clearTimeout(timer);
        webUrl = msg.webUrl ? msg.webUrl.replace(/\/+$/, '') : null;
        resolve(msg.apiUrl.replace(/\/+$/, ''));
      } else if (msg?.type === 'error') {
        clearTimeout(timer);
        reject(new Error(msg.message ?? 'The local demo server failed to start.'));
      }
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`The local demo server stopped during start-up (exit code ${code}).`));
    });
  });

  return {
    apiUrl,
    webUrl,
    dataDir,
    shutdown: () =>
      new Promise<void>((resolve) => {
        if (exited) return resolve();
        // Ask for a clean database close; fall back to a hard stop (the store also survives that).
        const fallback = setTimeout(() => {
          child.kill();
          resolve();
        }, 5000);
        child.once('exit', () => {
          clearTimeout(fallback);
          resolve();
        });
        child.postMessage({ type: 'shutdown' });
      })
  };
}
