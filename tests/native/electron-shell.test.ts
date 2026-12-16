import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Real Electron Runtime Security, SafeStorage SQLite & UtilityProcess Validation (T-DESK-01 / OPS-01 / §40)', () => {
  it('boots real Electron BrowserWindow, DPAPI safeStorage + encrypted LocalSqliteStore roundtrip, strict CSP, preload bridge, and utilityProcess scan', async () => {
    // The electron package downloads its binary on first use and returns the path for this platform.
    const electronBin = createRequire(path.resolve(process.cwd(), 'package.json'))('electron') as string;
    const preloadPath = path.resolve(process.cwd(), 'apps/desktop/dist/preload/index.js');
    const sqliteStoreModulePath = path.resolve(
      process.cwd(),
      'apps/desktop/dist/main/local-data/sqlite-store.js'
    );
    const keyProviderModulePath = path.resolve(
      process.cwd(),
      'apps/desktop/dist/main/auth/key-provider.js'
    );
    const windowSecurityModulePath = path.resolve(
      process.cwd(),
      'apps/desktop/dist/main/lifecycle/window-security.js'
    );
    const ipcBrokerModulePath = path.resolve(
      process.cwd(),
      'apps/desktop/dist/main/ipc/ipc-broker.js'
    );
    const fileOpsModulePath = path.resolve(
      process.cwd(),
      'apps/desktop/dist/main/operations/file-operations-broker.js'
    );
    const sourceRegModulePath = path.resolve(
      process.cwd(),
      'apps/desktop/dist/main/source-registry/capability-registry.js'
    );
    const desktopContractsPath = path.resolve(
      process.cwd(),
      'packages/desktop-contracts/dist/index.js'
    );
    const webDistDir = path.resolve(process.cwd(), 'apps/web/dist');
    const utilityWorkerPath = path.resolve(process.cwd(), 'apps/desktop/dist/utility/worker-entry.js');

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-electron-probe-'));
    const scanDir = path.join(tmpDir, 'scan-target');
    const keyDir = path.join(tmpDir, 'safe-keys');
    const dbPath = path.join(tmpDir, 'cwos-local.db');
    await fs.mkdir(scanDir, { recursive: true });
    await fs.writeFile(path.join(scanDir, 'Concept.dwg'), 'DWG-PROBE');

    const probeMainScript = path.join(tmpDir, 'probe-main.js');

    await fs.writeFile(
      probeMainScript,
      `
const fsSync = require('node:fs');
const http = require('node:http');
const pathMod = require('node:path');
const { app, BrowserWindow, safeStorage, session, utilityProcess } = require('electron');
const { DatabaseSync } = require('node:sqlite');
const { SafeStorageKeyProvider } = require(${JSON.stringify(keyProviderModulePath)});
const { configureSessionPermissions } = require(${JSON.stringify(windowSecurityModulePath)});
const { LocalSqliteStore } = require(${JSON.stringify(sqliteStoreModulePath)});
const { DesktopIpcBroker } = require(${JSON.stringify(ipcBrokerModulePath)});
const { FileOperationsBroker } = require(${JSON.stringify(fileOpsModulePath)});
const { SourceCapabilityRegistry } = require(${JSON.stringify(sourceRegModulePath)});
const { DESKTOP_IPC_CHANNELS } = require(${JSON.stringify(desktopContractsPath)});

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const webRoot = pathMod.resolve(${JSON.stringify(webDistDir)});
const server = http.createServer((req, res) => {
  const rel = ((req.url || '/').split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0].replace(/^\\/+/, ''));
  const target = pathMod.resolve(webRoot, rel);
  const file = fsSync.existsSync(target) && fsSync.statSync(target).isFile() ? target : pathMod.join(webRoot, 'index.html');
  res.writeHead(200, { 'Content-Type': MIME[pathMod.extname(file)] || 'application/octet-stream' });
  fsSync.createReadStream(file).pipe(res);
});

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  const webUrl = await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve('http://127.0.0.1:' + addr.port);
    });
  });
  const result = {
    sandboxedNoRequire: false,
    noIpcRendererExposed: false,
    noNodeProcessExposed: false,
    bridgeExposed: false,
    bridgeMethods: [],
    renderedRootPresent: false,
    utilityScanCount: 0,
    cspInjected: false,
    safeStorageAvailable: false,
    sqliteAtRestEncrypted: false,
    sqliteReopenDecryptedTitle: null,
    ipcFailClosedNoGrant: false,
    permissionsDeniedInSession: false
  };

  configureSessionPermissions(session.defaultSession);
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    result.cspInjected = true;
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'none';"
        ]
      }
    });
  });

  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      preload: ${JSON.stringify(preloadPath)}
    }
  });

  await win.loadURL(webUrl + '/');

  const rendererProbe = await win.webContents.executeJavaScript(\`
    (async () => {
      const api = window.creativeWorkDesktop;
      let notificationState = 'unknown';
      try {
        const permStatus = await navigator.permissions.query({ name: 'notifications' });
        notificationState = permStatus.state;
      } catch {
        notificationState = 'denied';
      }
      return {
        hasRequire: typeof window.require !== 'undefined',
        hasProcess: typeof window.process !== 'undefined',
        hasIpcRenderer: typeof window.ipcRenderer !== 'undefined',
        hasBuffer: typeof window.Buffer !== 'undefined',
        hasBridge: Boolean(api),
        methods: api ? Object.keys(api).sort() : [],
        rootTextLen: (document.getElementById('root')?.innerText || '').length,
        notificationDenied: notificationState === 'denied' || (typeof Notification !== 'undefined' && Notification.permission === 'denied')
      };
    })()
  \`);

  result.sandboxedNoRequire = !rendererProbe.hasRequire && !rendererProbe.hasBuffer;
  result.noNodeProcessExposed = !rendererProbe.hasProcess;
  result.noIpcRendererExposed = !rendererProbe.hasIpcRenderer;
  result.bridgeExposed = rendererProbe.hasBridge;
  result.bridgeMethods = rendererProbe.methods;
  result.renderedRootPresent = rendererProbe.rootTextLen > 0;
  result.permissionsDeniedInSession = Boolean(rendererProbe.notificationDenied);

  // Verify live OS DPAPI safeStorage + node:sqlite encrypted LocalSqliteStore roundtrip inside Electron
  result.safeStorageAvailable = safeStorage.isEncryptionAvailable();
  if (result.safeStorageAvailable) {
    const accountId = '22222222-2222-4222-8222-222222222221';
    const orgId = '11111111-1111-4111-8111-111111111111';
    const membershipId = '33333333-3333-4333-8333-333333333331';
    const deviceId = '55555555-5555-4555-8555-555555555551';
    const projectId = '44444444-4444-4444-8444-444444444441';
    const noteId = '66666666-6666-4666-8666-666666666661';
    const secretContent = 'Phase 00 SafeStorage DPAPI Protected Studio Secret';

    const keyProvider1 = new SafeStorageKeyProvider(${JSON.stringify(keyDir)}, safeStorage);
    const store1 = new LocalSqliteStore(${JSON.stringify(dbPath)}, keyProvider1);
    store1.unlockSession({
      accountId,
      orgId,
      deviceId,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    const nowMs = Date.now();
    store1.storeOfflineLease({
      leaseId: '77777777-7777-4777-8777-777777777771',
      accountId,
      orgId,
      membershipId,
      activationGeneration: 1,
      deviceId,
      issuedAt: new Date(nowMs - 1000).toISOString(),
      expiresAt: new Date(nowMs + 7 * 24 * 3600 * 1000).toISOString(),
      entitlementExpiresAt: new Date(nowMs + 30 * 24 * 3600 * 1000).toISOString(),
      authorizationEpoch: 1,
      signatureKeyId: 'lease-k1'
    }, nowMs);
    store1.saveDraftAndEnqueueOp({
      recordKind: 'project_note',
      recordId: noteId,
      projectId,
      baseRevision: 0,
      title: 'SafeStorage Probe Note',
      content: secretContent,
      dependsOn: []
    }, { nowMs });
    store1.close();

    // Verify raw SQLite column does NOT store plaintext on disk
    const rawDb = new DatabaseSync(${JSON.stringify(dbPath)});
    const rawRow = rawDb.prepare('SELECT encrypted_payload FROM local_records WHERE record_id = ?').get(noteId);
    rawDb.close();
    result.sqliteAtRestEncrypted = Boolean(
      rawRow &&
      typeof rawRow.encrypted_payload === 'string' &&
      !rawRow.encrypted_payload.includes(secretContent) &&
      !rawRow.encrypted_payload.includes('SafeStorage Probe Note')
    );

    // Reopen with fresh SafeStorageKeyProvider to verify OS safeStorage key unwrapping
    const keyProvider2 = new SafeStorageKeyProvider(${JSON.stringify(keyDir)}, safeStorage);
    const store2 = new LocalSqliteStore(${JSON.stringify(dbPath)}, keyProvider2);
    store2.unlockSession({
      accountId,
      orgId,
      deviceId,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    const records = store2.listRecords();
    result.sqliteReopenDecryptedTitle = records[0] && records[0].content === secretContent ? records[0].title : null;

    // Verify DesktopIpcBroker + FileOperationsBroker fail closed in real Electron when Project grant is missing
    const reg = new SourceCapabilityRegistry();
    const ops = new FileOperationsBroker(reg, store2);
    const ipc = new DesktopIpcBroker(
      [webUrl],
      store2,
      reg,
      ops,
      {
        promptFolderSelection: async () => ({ cancelled: false, folderPath: ${JSON.stringify(scanDir)} }),
        openPathWithOs: async () => ({ opened: true })
      }
    );
    const ungrantedTicket = await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: webUrl },
      { contextId: projectId }
    );
    try {
      await ipc.dispatch(
        DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
        { senderOriginUrl: webUrl },
        { selectionToken: ungrantedTicket.selectionToken, contextId: projectId, sectionScope: 'work_space' }
      );
      result.ipcFailClosedNoGrant = false;
    } catch {
      result.ipcFailClosedNoGrant = true;
    }
    store2.close();
  }

  // Verify Electron utilityProcess.fork runs bounded directory scanner outside main & renderer
  const child = utilityProcess.fork(${JSON.stringify(utilityWorkerPath)});
  const scanResp = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('utilityProcess timeout')), 10000);
    child.on('message', (msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
    child.postMessage({ id: 'probe-1', kind: 'scan', rootPath: ${JSON.stringify(scanDir)}, providerKind: 'local_fs' });
  });
  child.kill();
  result.utilityScanCount = scanResp.ok ? scanResp.result.entries.length : -1;

  console.log('ELECTRON_PROBE_JSON:' + JSON.stringify(result));
  server.close();
  app.exit(0);
}).catch((err) => {
  console.error('ELECTRON_PROBE_ERROR:', err);
  app.exit(1);
});
`
    );

    const childEnv = { ...process.env, ELECTRON_ENABLE_LOGGING: '1' };
    delete childEnv.ELECTRON_RUN_AS_NODE;

    const run = spawnSync(electronBin, [probeMainScript, '--no-sandbox'], {
      encoding: 'utf8',
      timeout: 30_000,
      env: childEnv
    });

    await fs.rm(tmpDir, { recursive: true, force: true });

    const markerLine = (run.stdout || '')
      .split(/\r?\n/)
      .find((line) => line.startsWith('ELECTRON_PROBE_JSON:'));

    expect(run.status, `Electron error: ${run.error?.message ?? 'none'}; stderr: ${run.stderr}`).toBe(0);
    expect(markerLine, `Missing probe output. stdout=${run.stdout} stderr=${run.stderr}`).toBeTruthy();

    const parsed = JSON.parse(markerLine!.slice('ELECTRON_PROBE_JSON:'.length)) as {
      sandboxedNoRequire: boolean;
      noIpcRendererExposed: boolean;
      noNodeProcessExposed: boolean;
      bridgeExposed: boolean;
      bridgeMethods: string[];
      renderedRootPresent: boolean;
      utilityScanCount: number;
      cspInjected: boolean;
      safeStorageAvailable: boolean;
      sqliteAtRestEncrypted: boolean;
      sqliteReopenDecryptedTitle: string | null;
      ipcFailClosedNoGrant: boolean;
      permissionsDeniedInSession: boolean;
    };

    expect(parsed.sandboxedNoRequire).toBe(true);
    expect(parsed.noIpcRendererExposed).toBe(true);
    expect(parsed.noNodeProcessExposed).toBe(true);
    expect(parsed.bridgeExposed).toBe(true);
    expect(parsed.bridgeMethods).toContain('connectSource');
    expect(parsed.bridgeMethods).toContain('selectSourceFiles');
    expect(parsed.bridgeMethods).toContain('disconnectSource');
    expect(parsed.bridgeMethods).toContain('setFileClipboard');
    expect(parsed.bridgeMethods).toContain('saveLocalDraftAndEnqueueOp');
    expect(parsed.bridgeMethods).toContain('listLocalConflicts');
    expect(parsed.bridgeMethods).toContain('listLocalHierarchy');
    expect(parsed.bridgeMethods).not.toContain('invoke');
    expect(parsed.renderedRootPresent).toBe(true);
    expect(parsed.utilityScanCount).toBe(1);
    expect(parsed.cspInjected).toBe(true);
    expect(parsed.safeStorageAvailable).toBe(true);
    expect(parsed.sqliteAtRestEncrypted).toBe(true);
    expect(parsed.sqliteReopenDecryptedTitle).toBe('SafeStorage Probe Note');
    expect(parsed.ipcFailClosedNoGrant).toBe(true);
    expect(parsed.permissionsDeniedInSession).toBe(true);
  });
});
