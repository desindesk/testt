import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, safeStorage, session, shell } from 'electron';
import { OfflineWorkspaceLease } from '@cwos/domain';
import { DesktopAuthBackendClient, DesktopAuthService, DesktopEstablishedSession } from './auth/desktop-auth-service';
import { EphemeralTestKeyProvider, SafeStorageKeyProvider } from './auth/key-provider';
import { DesktopIpcBroker } from './ipc/ipc-broker';
import {
  PRODUCTION_CONTENT_SECURITY_POLICY,
  createSecureBrowserWindowOptions,
  isTrustedNavigationUrl
} from './lifecycle/window-security';
import { LocalSqliteStore } from './local-data/sqlite-store';
import { FileOperationsBroker } from './operations/file-operations-broker';
import { SourceCapabilityRegistry } from './source-registry/capability-registry';
import { DesktopSyncClient } from './sync/desktop-sync-client';
import { HttpSyncTransport } from './sync/http-sync-transport';

export * from './auth/desktop-auth-service';
export * from './auth/key-provider';
export * from './ipc/ipc-broker';
export * from './lifecycle/window-security';
export * from './local-data/sqlite-store';
export * from './operations/file-operations-broker';
export * from './source-registry/capability-registry';
export * from './sync/desktop-sync-client';
export * from './sync/http-sync-transport';

const STATIC_MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

function startBundledRendererServer(rendererDistDir: string): Promise<{ origin: string; close: () => void }> {
  const rootDir = path.resolve(rendererDistDir);
  const server = http.createServer((req, res) => {
    const reqPath = (req.url ?? '/').split('?')[0] || '/';
    const relPath = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
    const candidate = path.resolve(rootDir, relPath);
    if (candidate !== rootDir && !candidate.startsWith(`${rootDir}${path.sep}`)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    const targetFile = fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? candidate
      : path.join(rootDir, 'index.html');
    const ext = path.extname(targetFile).toLowerCase();
    res.writeHead(200, { 'Content-Type': STATIC_MIME_TYPES[ext] ?? 'application/octet-stream' });
    fs.createReadStream(targetFile).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind bundled renderer loopback port'));
        return;
      }
      resolve({
        origin: `http://127.0.0.1:${addr.port}`,
        close: () => server.close()
      });
    });
  });
}

async function bootstrapDesktopApp(): Promise<void> {
  const userDataDir = app.getPath('userData');
  const dbPath = path.join(userDataDir, 'local-store', 'cwos-device.sqlite');
  const keyDir = path.join(userDataDir, 'keys');

  const allowTestKeyring = process.env.CWOS_ALLOW_TEST_KEYRING === 'true' && process.env.NODE_ENV !== 'production';
  const secureStorageAvailable =
    typeof safeStorage.isAsyncEncryptionAvailable === 'function'
      ? await safeStorage.isAsyncEncryptionAvailable()
      : safeStorage.isEncryptionAvailable();
  const safeStorageAdapter = {
    isEncryptionAvailable: () => secureStorageAvailable,
    encryptString: (plainText: string) => safeStorage.encryptString(plainText),
    decryptString: (encrypted: Buffer) => safeStorage.decryptString(encrypted)
  };
  const keyProvider =
    secureStorageAvailable || !allowTestKeyring
      ? new SafeStorageKeyProvider(keyDir, safeStorageAdapter)
      : new EphemeralTestKeyProvider();

  const localStore = new LocalSqliteStore(dbPath, keyProvider);
  const sourceRegistry = new SourceCapabilityRegistry();
  const operationsBroker = new FileOperationsBroker(sourceRegistry, localStore);

  const rendererDistDir = path.resolve(__dirname, '../../../web/dist');
  let rendererServer: { origin: string; close: () => void } | null = null;
  const allowedOrigins: string[] = [];
  if (process.env.CWOS_DEV_RENDERER_URL) {
    allowedOrigins.push(process.env.CWOS_DEV_RENDERER_URL);
  } else {
    rendererServer = await startBundledRendererServer(rendererDistDir);
    allowedOrigins.push(rendererServer.origin);
  }
  const preloadPath = path.resolve(__dirname, '../preload/index.js');

  const apiBaseUrl = (process.env.CWOS_API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '');
  const desktopAuthClient: DesktopAuthBackendClient = {    async startPkce(input) {
      const res = await fetch(`${apiBaseUrl}/v1/auth/pkce/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input)
      });
      if (!res.ok) {
        throw new Error(`Auth start rejected (${res.status})`);
      }
      return (await res.json()) as Awaited<ReturnType<DesktopAuthBackendClient['startPkce']>>;
    },
    async completePkceCallback(input) {
      const res = await fetch(`${apiBaseUrl}/v1/auth/pkce/callback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input)
      });
      if (!res.ok) {
        throw new Error(`Auth callback exchange failed (${res.status})`);
      }
      return (await res.json()) as Awaited<ReturnType<DesktopAuthBackendClient['completePkceCallback']>>;
    },
    async signOut(sessionToken) {
      await fetch(`${apiBaseUrl}/v1/auth/sign-out`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` }
      });
    }
  };

  const syncTransport = new HttpSyncTransport({
    baseUrl: apiBaseUrl,
    getSessionToken: () => desktopAuth.getActiveSessionForMainProcess()?.sessionToken ?? null
  });
  let syncClient: DesktopSyncClient | null = null;

  const fetchActiveMembership = async (
    sessionToken: string
  ): Promise<DesktopEstablishedSession['activeMembership']> => {
    try {
      const res = await fetch(`${apiBaseUrl}/v1/auth/bootstrap`, {
        headers: { Authorization: `Bearer ${sessionToken}` }
      });
      if (!res.ok) return null;
      const body = (await res.json()) as {
        activeMembership?: DesktopEstablishedSession['activeMembership'];
      };
      return body.activeMembership ?? null;
    } catch {
      return null;
    }
  };

  const hydrateLocalWorkspace = async (session: DesktopEstablishedSession): Promise<void> => {
    const membership = session.activeMembership ?? (await fetchActiveMembership(session.sessionToken));
    if (!membership) return;

    localStore.unlockSession({
      accountId: session.accountId,
      orgId: membership.orgId,
      deviceId: session.deviceId,
      activationGeneration: membership.activationGeneration,
      orgLifecycle: membership.orgLifecycle,
      knownRevoked: false,
      role: membership.role,
      authorizationEpoch: membership.authorizationEpoch
    });
    localStore.recoverAuthExpiredOps(session.accountId);

    try {
      const lease = await syncTransport.issueOfflineLease(session.deviceId, membership.orgId);
      localStore.storeOfflineLease(lease as unknown as OfflineWorkspaceLease);
    } catch {
      // Online lease renewal is opportunistic; a previously stored valid lease remains usable offline.
    }

    try {
      await syncClient?.syncNow();
    } catch {
      // Offline start or CURSOR_REBOOTSTRAP_REQUIRED handled gracefully while keeping pending local ops intact.
      await syncClient?.bootstrapAndApply().catch(() => undefined);
    }
  };

  const desktopAuth = new DesktopAuthService({
    storageDirectory: keyDir,
    safeStorage: safeStorageAdapter,
    openExternalUrl: async (url) => {
      await shell.openExternal(url);
    },
    backendClient: desktopAuthClient,
    onLockLocalWorkspace: () => localStore.lockSession(),
    onEstablishedSession: async (session) => {
      await hydrateLocalWorkspace(session);
    }
  });

  syncClient = new DesktopSyncClient(localStore, syncTransport);

  app.on('open-url', (event, url) => {
    event.preventDefault();
    if (url.startsWith('creativeworkos://auth/callback')) {
      void desktopAuth.handleCallbackUrl(url).catch(() => undefined);
    }
  });

  let mainWindow: BrowserWindow | null = null;

  const ipcBroker = new DesktopIpcBroker(
    allowedOrigins,
    localStore,
    sourceRegistry,
    operationsBroker,
    {
      promptFolderSelection: async () => {
        if (!mainWindow) return { cancelled: true };
        const res = await dialog.showOpenDialog(mainWindow, {
          properties: ['openDirectory']
        });
        if (res.canceled || res.filePaths.length === 0) {
          return { cancelled: true };
        }
        return { cancelled: false, folderPath: res.filePaths[0] };
      },
      openPathWithOs: async (verifiedPath: string) => {
        const errMsg = await shell.openPath(verifiedPath);
        return errMsg ? { opened: false, reason: errMsg } : { opened: true };
      }
    },
    desktopAuth,
    syncClient ?? undefined
  );

  // Strict CSP header enforcement on Electron defaultSession
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [PRODUCTION_CONTENT_SECURITY_POLICY]
      }
    });
  });

  // Register only strictly allowlisted IPC channels
  for (const channel of ipcBroker.getAllowedChannels()) {
    ipcMain.handle(channel, async (event, payload) => {
      const senderOriginUrl = event.senderFrame?.url ?? '';
      return ipcBroker.dispatch(channel, { senderOriginUrl }, payload);
    });
  }

  mainWindow = new BrowserWindow(createSecureBrowserWindowOptions(preloadPath));

  // Block untrusted navigations and arbitrary window.open popups
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isTrustedNavigationUrl(targetUrl, allowedOrigins)) {
      event.preventDefault();
    }
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  if (process.env.CWOS_DEV_RENDERER_URL) {
    await mainWindow.loadURL(process.env.CWOS_DEV_RENDERER_URL);
  } else if (rendererServer) {
    await mainWindow.loadURL(`${rendererServer.origin}/`);
  }

  app.on('before-quit', () => {
    void desktopAuth.closeCallbackServer();
    rendererServer?.close();
    localStore.close();
  });

  // Restored encrypted session: rehydrate the device-local workspace and refresh the 14-day lease.
  const restored = desktopAuth.getActiveSessionForMainProcess();
  if (restored) {
    await hydrateLocalWorkspace(restored);
  }
}

// Guard app startup so importing main modules never boots Electron GUI or overwrites session handlers automatically
if (typeof app !== 'undefined' && process.versions.electron && require.main === module) {
  void app.whenReady().then(bootstrapDesktopApp);
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
