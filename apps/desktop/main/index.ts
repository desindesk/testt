import fs from 'node:fs';
import { WindowsAccessKeeper, type WindowsPlan } from './storage/windows-access';
import http from 'node:http';
import path from 'node:path';
import {
  app,
  BrowserWindow,
  dialog,
  nativeImage,
  ipcMain,
  Menu,
  net,
  safeStorage,
  session,
  shell,
  utilityProcess
} from 'electron';
import { OFFICE_DESKTOP_CALLBACK_PORT } from '@cwos/api-contracts';
import { OfflineWorkspaceLease } from '@cwos/domain';
import {
  DesktopAuthBackendClient,
  DesktopAuthService,
  DesktopEstablishedMembership,
  DesktopEstablishedSession
} from './auth/desktop-auth-service';
import { APP_LINK_SCHEME, cwosPackageFromArguments, pageFromArguments, pageOfAppLink } from './app-link';
import { outsideLink } from './outside-link';
import { CloudAccounts } from './storage/cloud-accounts';
import type { CloudStorageProviderKind } from './providers/cloud-oauth';
import { EphemeralTestKeyProvider, SafeStorageKeyProvider } from './auth/key-provider';
import { DesktopIpcBroker } from './ipc/ipc-broker';
import {
  PRODUCTION_CONTENT_SECURITY_POLICY,
  configureSessionPermissions,
  createSecureBrowserWindowOptions,
  createSecureSplashWindowOptions,
  isTrustedNavigationUrl,
  renderSplashHtml
} from './lifecycle/window-security';
import {
  EmbeddedLocalDemo,
  IS_LOCAL_DEMO_EDITION,
  IS_POPULATE_EDITION,
  localDemoServerEnv,
  localDemoWindowTitle,
  startEmbeddedLocalDemo
} from './local-demo';
import { LocalSqliteStore } from './local-data/sqlite-store';
import { choosePersonFolder, openStudio, showShare } from './populate/studio';
import { SHARED_FOLDER } from './populate/studio-share';
import type { LinkedSampleFolder } from './populate/studio';
import { FileOperationsBroker } from './operations/file-operations-broker';
import { SourceCapabilityRegistry, isNetworkUncOrSmbPath } from './source-registry/capability-registry';
import { ProjectStorage } from './storage/project-storage';
import { DesktopSyncClient } from './sync/desktop-sync-client';
import { HttpSyncTransport } from './sync/http-sync-transport';
import { OFFICE_INVITATION_SCHEME, officeDataDirectory, officeInvitationFromArguments, officeServerOrigin, readOfficeServer, saveOfficeServer, testOfficeServer } from './server-connection';
import { UtilityWorkerCoordinator } from './utility/utility-runner';

export * from './auth/desktop-auth-service';
export * from './auth/key-provider';
export * from './ipc/ipc-broker';
export * from './lifecycle/window-security';
export * from './local-data/sqlite-store';
export * from './operations/file-operations-broker';
export * from './providers/storage-providers';
export * from './source-registry/capability-registry';
export * from './storage/project-storage';
export * from './sync/desktop-sync-client';
export * from './sync/http-sync-transport';
export * from './utility/utility-runner';

let showPage: ((page: string) => void) | null = null;
let showOfficeInvitation: ((invitation: NonNullable<ReturnType<typeof officeInvitationFromArguments>>) => void) | null = null;
let pendingCwosPackagePath: string | null = null;
let notifyCwosPackageOpened: (() => void) | null = null;

/** Says which app a sign-in came from, so the person finds this computer in Active sessions. */
const APP_AGENT = `CreativeWorkOS (${process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'Macintosh' : 'Linux'})`;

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
  // Remove default Electron application menu (File / Edit / View / Window) on Windows & Linux.
  // On macOS, preserve minimal App + Edit menu for standard OS clipboard/editing shortcuts.
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        { role: 'appMenu' },
        {
          label: 'Edit',
          submenu: [
            { role: 'undo' },
            { role: 'redo' },
            { type: 'separator' },
            { role: 'cut' },
            { role: 'copy' },
            { role: 'paste' },
            { role: 'selectAll' }
          ]
        }
      ])
    );
  } else {
    Menu.setApplicationMenu(null);
  }

  let splashWindow: BrowserWindow | null = null;
  const updateSplashStage = (stageText: string) => {
    if (!splashWindow || splashWindow.isDestroyed()) return;
    const html = renderSplashHtml(stageText, IS_LOCAL_DEMO_EDITION);
    void splashWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`).catch(() => undefined);
  };
  const closeSplash = () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
    }
    splashWindow = null;
  };

  try {
    splashWindow = new BrowserWindow(createSecureSplashWindowOptions());
    splashWindow.removeMenu();
    updateSplashStage('Starting Creative Work OS...');

  const installedData = app.getPath('userData');
  const officeEdition = IS_LOCAL_DEMO_EDITION && !IS_POPULATE_EDITION;
  const connectionFile = path.join(installedData, 'office-server.json');
  const officeOrigin = officeEdition ? readOfficeServer(connectionFile) : null;
  const userDataDir = officeOrigin ? officeDataDirectory(installedData, officeOrigin) : installedData;
  const dbPath = path.join(userDataDir, 'local-store', 'cwos-device.sqlite');
  // Copies for reading of the last visit. A program may still hold one while the app closes, so they go at the next start.
  const readingFolder = path.join(userDataDir, 'reading');
  void fs.promises.rm(readingFolder, { recursive: true, force: true }).catch(() => undefined);
  const keyDir = path.join(userDataDir, 'keys');

  // Dev/test-only overrides are ignored in packaged builds so environment variables cannot weaken a release.
  const allowTestKeyring =
    !app.isPackaged && process.env.CWOS_ALLOW_TEST_KEYRING === 'true' && process.env.NODE_ENV !== 'production';
  const devRendererUrl = app.isPackaged ? undefined : process.env.CWOS_DEV_RENDERER_URL;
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
  const utilityWorker = new UtilityWorkerCoordinator(
    path.resolve(__dirname, '../utility/worker-entry.js'),
    {
      fork: (modulePath, args, opts) => utilityProcess.fork(modulePath, args, opts)
    }
  );
  // App registrations at the providers. They name this app and are no secret of a person. Without one, the folder that the
  // provider's own app keeps on this computer is used instead.
  const cloudClient = (id?: string, secret?: string) =>
    id?.trim() ? { clientId: id.trim(), clientSecret: secret?.trim() || undefined } : undefined;
  const cloudAccounts = new CloudAccounts(localStore, {
    clients: {
      google_drive: cloudClient(process.env.CWOS_GOOGLE_DRIVE_CLIENT_ID, process.env.CWOS_GOOGLE_DRIVE_CLIENT_SECRET),
      onedrive: cloudClient(process.env.CWOS_ONEDRIVE_CLIENT_ID),
      dropbox: cloudClient(process.env.CWOS_DROPBOX_CLIENT_ID)
    },
    openExternal: (url) => shell.openExternal(url)
  });
  const cloudAdapter = (connectionId: string, providerKind: CloudStorageProviderKind, accountId?: string) =>
    cloudAccounts.adapter(providerKind, () => accountId ?? sourceRegistry.getConnection(connectionId).providerAccountRef);
  const sourceRegistry: SourceCapabilityRegistry = new SourceCapabilityRegistry(utilityWorker, cloudAdapter);
  const operationsBroker = new FileOperationsBroker(sourceRegistry, localStore, {
    trashItemFn: async (targetPath: string) => {
      await shell.trashItem(targetPath);
    },
    utilityWorker,
    cloudAdapterFactory: cloudAdapter
  });

  const rendererDistDir = path.resolve(__dirname, '../../../web/dist');
  let rendererServer: { origin: string; close: () => void } | null = null;
  const allowedOrigins: string[] = [];
  if (devRendererUrl) {
    allowedOrigins.push(devRendererUrl);
  } else {
    rendererServer = await startBundledRendererServer(rendererDistDir);
    allowedOrigins.push(rendererServer.origin);
  }
  const preloadPath = path.resolve(__dirname, '../preload/index.js');

  // Local Demo Edition: run the API and local sign-in inside the app instead of connecting to a server.
  let localDemo: EmbeddedLocalDemo | null = null;
  let studio: Awaited<ReturnType<typeof openStudio>> = null;
  if (IS_LOCAL_DEMO_EDITION && !officeOrigin) {
    updateSplashStage('Preparing local workspace...');
    const startHere = (dataFolder = userDataDir) => startEmbeddedLocalDemo({
        fork: (modulePath, args) =>
          utilityProcess.fork(modulePath, args, {
            serviceName: 'Creative Work OS Local Demo server',
            env: localDemoServerEnv()
          }),
        serverEntryPath: path.resolve(__dirname, '../demo-server/index.js'),
        userDataDir: dataFolder,
        webDistDir: rendererDistDir,
        onProgress: updateSplashStage
      });
    try {
      if (IS_POPULATE_EDITION) {
        studio = await openStudio({ startHere, say: updateSplashStage, showSplash: (shown) => (shown ? splashWindow?.show() : splashWindow?.hide()) });
        if (!studio) return app.quit();
        localDemo = studio.here;
      } else localDemo = await startHere();
    } catch (err) {
      dialog.showErrorBox(
        `${app.getName()} could not start`,
        `${err instanceof Error ? err.message : String(err)}\n\nYour demo data is kept in:\n${userDataDir}`
      );
      app.quit();
      return;
    }
  }
  const apiBaseUrl = officeOrigin ?? (studio
    ? studio.apiUrl
    : localDemo
    ? localDemo.apiUrl
    : (process.env.CWOS_API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, ''));
  const requestApi: typeof fetch = officeOrigin
    ? (input, init) => net.fetch(input instanceof URL ? input.href : input, { ...init, redirect: 'error', credentials: 'omit' })
    : fetch;
  const desktopAuthClient: DesktopAuthBackendClient = {    async startPkce(input) {
      const res = await requestApi(`${apiBaseUrl}/v1/auth/pkce/start`, {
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
      const res = await requestApi(`${apiBaseUrl}/v1/auth/pkce/callback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': APP_AGENT },
        body: JSON.stringify(input)
      });
      if (!res.ok) {
        throw new Error(`Auth callback exchange failed (${res.status})`);
      }
      return (await res.json()) as Awaited<ReturnType<DesktopAuthBackendClient['completePkceCallback']>>;
    },
    async proveIdentity({ purpose, provider, sessionToken, ...proof }) {
      const res = await requestApi(`${apiBaseUrl}/v1/auth/${purpose === 'link' ? 'link-method' : 'reauthenticate'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
        body: JSON.stringify(purpose === 'link'
          ? { newProviderCode: proof, providerKind: provider, reauthAssertion: 'session', explicitUserConfirmation: true }
          : proof)
      });
      if (res.ok) return { proven: true };
      const body = (await res.json().catch(() => ({}))) as { message?: string };
      return { proven: false, message: body.message ?? 'That could not be confirmed. Try again.' };
    },
    async signOut(sessionToken) {
      await requestApi(`${apiBaseUrl}/v1/auth/sign-out`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` }
      });
    }
  };

  const syncTransport = new HttpSyncTransport({
    baseUrl: apiBaseUrl,
    fetchImpl: requestApi,
    getSessionToken: () => desktopAuth.getActiveSessionForMainProcess()?.sessionToken ?? null
  });
  let syncClient: DesktopSyncClient | null = null;

  let mainWindow: BrowserWindow | null = null;

  const projectStorage = new ProjectStorage(localStore, sourceRegistry, async ({ title, defaultPath }) => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, { title, defaultPath, properties: ['openDirectory', 'createDirectory'] });
    return res.canceled ? null : (res.filePaths[0] ?? null);
  }, cloudAccounts);
  let publishSoon: NodeJS.Timeout | undefined;
  projectStorage.onSourcesChanged = () => {
    clearTimeout(publishSoon);
    publishSoon = setTimeout(() => void publishProjectFolders(), 1500);
  };
  const publishProjectFolders = async () => {
    const sessionToken = desktopAuth.getActiveSessionForMainProcess()?.sessionToken;
    if (!sessionToken) return;
    await projectStorage.publish(async (route, body) => {
      const res = await requestApi(apiBaseUrl + route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
        body: JSON.stringify(body)
      });
      if (!res.ok) throw Object.assign(new Error(`Project folder registration refused (${res.status})`), { status: res.status });
      return (await res.json()) as Record<string, unknown>;
    });
  };

  const fetchActiveMembership = async (
    sessionToken: string
  ): Promise<DesktopEstablishedSession['activeMembership']> => {
    try {
      const res = await requestApi(`${apiBaseUrl}/v1/auth/bootstrap`, {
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

  /** One request of the main process itself, as the person who is signed in. */
  const askApi = async <T>(method: string, route: string, body?: unknown): Promise<T> => {
    const sessionToken = desktopAuth.getActiveSessionForMainProcess()?.sessionToken;
    if (!sessionToken) throw new Error('Nobody is signed in');
    const res = await requestApi(apiBaseUrl + route, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(`Refused (${res.status})`);
    return (await res.json()) as T;
  };
  let folderAccessAt = 0;
  /** Which folders are closed to this person. The last answer is kept, so they stay closed without a connection too. */
  const refreshFolderAccess = async (olderThan = 5000): Promise<void> => {
    if (localStore.isLocked() || Date.now() - folderAccessAt < olderThan) return;
    folderAccessAt = Date.now();
    const { accountId } = localStore.getActiveSession();
    try {
      const { closed } = await askApi<{ closed: string[] }>('GET', '/v1/sources/closed-folders');
      if (localStore.isLocked() || localStore.getActiveSession().accountId !== accountId) return;
      const before = localStore.readClosedFolders();
      localStore.saveClosedFolders(closed);
      sourceRegistry.setClosedFolders(closed);
      if ([...before].sort().join() !== [...closed].sort().join()) mainWindow?.webContents.send('cwos:app:files-changed');
    } catch { /* The last answer stays. */ }
  };
  const windowsAccess = process.platform === 'win32'
    ? new WindowsAccessKeeper(path.join(userDataDir, 'windows-access'), async (connectionIds) => (await askApi<{ plans: WindowsPlan[] }>('POST', '/v1/sources/windows-plans', { connectionIds })).plans)
    : undefined;
  setInterval(() => {
    if (localStore.isLocked()) return;
    void refreshFolderAccess();
    void windowsAccess?.refresh(localStore.getActiveSession().accountId).catch(() => undefined);
  }, 30_000).unref();

  const openLocalWorkspace = (session: Pick<DesktopEstablishedSession, 'accountId' | 'deviceId'>, membership: DesktopEstablishedMembership): void => {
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
    sourceRegistry.setClosedFolders(localStore.readClosedFolders());
    projectStorage.restore();
  };

  const hydrateLocalWorkspace = async (session: DesktopEstablishedSession): Promise<void> => {
    const membership = session.activeMembership ?? (await fetchActiveMembership(session.sessionToken));
    if (!membership) return;
    openLocalWorkspace(session, membership);
    await refreshFolderAccess(0);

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
    void publishProjectFolders();
    if (studio) linking = linkSampleFolders(session.accountId, membership.orgId, studio.samplesFor(session.sessionToken)).catch(() => undefined);
  };

  let linking: Promise<void> = Promise.resolve(), shareWanted = true;
  /** Populate CWOS: every computer has the files of the studio, so what the lists show opens here as well. */
  const linkSampleFolders = async (accountId: string, orgId: string, samples: Promise<LinkedSampleFolder[]>) => {
    for (const sample of (await samples).filter((one) => one.orgId === orgId)) {
      const session = localStore.isLocked() ? null : localStore.getActiveSession();
      // Someone else signed in meanwhile.
      if (session?.accountId !== accountId || session.orgId !== orgId) return;
      // The folder can have moved: from a copy on this computer to the shared folder of the main computer, or back.
      for (const id of sourceRegistry.idsHere(sample.connectionId)) if (sourceRegistry.getConnection(id).rootPath !== path.resolve(sample.folder)) sourceRegistry.forgetConnection(id);
      if (!sourceRegistry.hasPlaceFor(sample.connectionId) && operationsBroker.mayRead(sample.contextId, sample.section))
        await sourceRegistry.connectFolder({ contextId: sample.contextId, folderPath: sample.folder, providerKind: isNetworkUncOrSmbPath(sample.folder) ? 'nas_smb' : 'local_fs', sectionScope: sample.section, mapsConnectionId: sample.connectionId }).catch(() => undefined);
    }
    mainWindow?.webContents.send('cwos:app:files-changed');
    // On the main computer the shared folder follows the access of the app from here on.
    const followed = new Set((await windowsAccess?.list(accountId))?.map((one) => one.connectionId));
    for (const sample of await samples) {
      if (!shareWanted) return;
      if (!windowsAccess || sample.orgId !== orgId || followed.has(sample.connectionId) || sample.section === 'personal_workspace' || !sample.folder.startsWith(`${SHARED_FOLDER}${path.sep}`)) continue;
      await windowsAccess.turnOn(accountId, sample.connectionId, sample.folder).catch(() => undefined);
    }
  };

  const desktopAuth = new DesktopAuthService({
    storageDirectory: keyDir,
    loopbackCallbackPort: officeOrigin ? OFFICE_DESKTOP_CALLBACK_PORT : undefined,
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

  /** A link from the browser moves the open window to that page. The link carries no command. */
  showPage = (page) => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    mainWindow.webContents.send('cwos:app:open-page', page);
  };

  app.on('open-url', (event, url) => {
    event.preventDefault();
    const page = pageOfAppLink(url);
    if (page) showPage?.(page);
    if (url.startsWith('creativeworkos://auth/callback')) {
      void desktopAuth.handleCallbackUrl(url).catch(() => undefined);
    }
  });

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
      promptFilesSelection: async () => {
        if (!mainWindow) return { cancelled: true };
        const res = await dialog.showOpenDialog(mainWindow, {
          properties: ['openFile', 'multiSelections']
        });
        if (res.canceled || res.filePaths.length === 0) {
          return { cancelled: true };
        }
        return { cancelled: false, filePaths: res.filePaths };
      },
      thumbnailOf: async (verifiedPath) => {
        if (process.platform === 'linux') return null;
        const picture = await nativeImage.createThumbnailFromPath(verifiedPath, { width: 1000, height: 1000 }).catch(() => null);
        return picture && !picture.isEmpty() ? picture.toDataURL() : null;
      },
      openWebPage: async (url) => {
        await shell.openExternal(url);
        return { opened: true };
      },
      readingFolder: () => readingFolder,
      openPathWithOs: async (verifiedPath: string) => {
        const errMsg = await shell.openPath(verifiedPath);
        return errMsg ? { opened: false, reason: errMsg } : { opened: true };
      },
      showItemInFolder: async (verifiedPath: string) => {
        shell.showItemInFolder(verifiedPath);
        return { shown: true };
      },
      consumePendingCwosPackage: async () => {
        const filePath = pendingCwosPackagePath;
        pendingCwosPackagePath = null;
        if (!filePath || !/\.cwos$/i.test(filePath)) return null;
        const stat = await fs.promises.stat(filePath).catch(() => null);
        if (!stat || !stat.isFile() || stat.size > 48 * 1024 * 1024) {
          throw new Error('The selected .cwos file could not be read or exceeds the supported size limit.');
        }
        const bytes = await fs.promises.readFile(filePath);
        return { fileName: path.basename(filePath), packageBase64: bytes.toString('base64') };
      }
    },
    desktopAuth,
    syncClient ?? undefined,
    projectStorage,
    publishProjectFolders,
    () => refreshFolderAccess(),
    windowsAccess
  );

  // Strict CSP header & default-deny Chromium permission handlers on Electron defaultSession
  configureSessionPermissions(session.defaultSession);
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

  // Intercept bundled renderer API calls within Electron's session. The public loopback
  // static server never receives a credential and cannot act as an authenticated proxy.
  if (rendererServer) {
    const origin = rendererServer.origin;
    session.defaultSession.protocol.handle('http', async request => {
      const url = new URL(request.url);
      if (url.origin !== origin || !url.pathname.startsWith('/v1/')) {
        return net.fetch(request, { bypassCustomProtocolHandlers: true });
      }
      if (!request.referrer || new URL(request.referrer).origin !== origin ||
          !['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method)) {
        return new Response(null, { status: 403 });
      }
      const authRoute = url.pathname.startsWith('/v1/auth/');
      const emailLogin = ['/v1/auth/login/email', '/v1/auth/signup/email'].includes(url.pathname);
      const allowedAuth = ['/v1/auth/bootstrap', '/v1/auth/sign-out', '/v1/auth/verify-email',
        '/v1/auth/resend-verification', '/v1/auth/reset-password', '/v1/auth/forgot-password',
        '/v1/auth/accept-terms', '/v1/auth/entry-config', '/v1/auth/reauthenticate', '/v1/auth/link-method',
        '/v1/auth/change-password', '/v1/auth/change-email', '/v1/auth/change-email/confirm', '/v1/auth/revoke-session'];
      if (authRoute ? !emailLogin && !allowedAuth.includes(url.pathname) :
          !/^\/v1\/(orgs|invitations|projects|navigation|profile|people|teams|notifications|sync|search|sources|preferences|contacts|tasks|schedule|meetings|reminders|boards|visual-boards|pins|my-work|billing|chat|exports)(\/|$)/.test(url.pathname)) {
        return new Response(null, { status: 404 });
      }
      const current = desktopAuth.getActiveSessionForMainProcess();
      const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': APP_AGENT };
      if (current && !emailLogin) headers.Authorization = 'Bearer ' + current.sessionToken;
      try {
        if (current && !localStore.isLocked() && (url.pathname === '/v1/pins' || url.pathname.startsWith('/v1/pins/'))) {
          const method = request.method;
          const body = method === 'POST' && url.pathname === '/v1/pins'
            ? await request.clone().json() as { targetId?: string; projectId?: string; targetKind?: string }
            : null;
          const localSession = localStore.getActiveSession();
          const membership = await fetchActiveMembership(current.sessionToken);
          const active = () => desktopAuth.getActiveSessionForMainProcess()?.sessionToken === current.sessionToken &&
            !localStore.isLocked() && localStore.getActiveSession() === localSession;
          if (membership && active() && current.accountId === localSession.accountId &&
            membership.orgId === localSession.orgId && !localSession.knownRevoked &&
            (membership.orgLifecycle === 'active' || membership.orgLifecycle === 'restricted')) {
            const stored = localStore.listNativeProjectPins();
            const readablePin = async (targetId: string, projectId: string) => {
              try {
                const inclusion = sourceRegistry.getInclusion(targetId);
                if (inclusion.contextId !== projectId || inclusion.isDisconnected || inclusion.hiddenFromSection) return null;
                const kinds = { work_space: 'work_space_file', project_documents: 'project_document', project_library: 'project_library_item' } as const;
                const section = inclusion.sectionScope;
                if (section !== 'work_space' && section !== 'project_documents' && section !== 'project_library') return null;
                const project = await requestApi(`${apiBaseUrl}/v1/projects/${encodeURIComponent(projectId)}`, { headers, redirect: 'error' });
                if (!project.ok) return null;
                const record = await project.json() as { orgId: string; lifecycle: string };
                if (record.orgId !== membership.orgId || record.lifecycle === 'trashed') return null;
                await sourceRegistry.verifyReadableForOpen(inclusion.physicalIdentityId, projectId);
                const source = sourceRegistry.getConnection(inclusion.connectionId);
                if (source.scopeOwnership !== 'organisation' || source.contextId !== projectId) return null;
                const isFolder = source.entriesByIdentityId.get(inclusion.physicalIdentityId)?.entry.isDirectory ?? inclusion.isFolderRoot;
                return {
                  id: targetId, targetId, projectId, sectionScope: section,
                  targetKind: isFolder && section === 'work_space' ? 'work_space_folder' : kinds[section],
                  isFolder, label: inclusion.displayName, status: 'active'
                };
              } catch {
                return null;
              }
            };

            if (body && typeof body.targetId === 'string' && typeof body.projectId === 'string' &&
              ['work_space_file', 'work_space_folder', 'project_document', 'project_library_item'].includes(body.targetKind ?? '')) {
              const pin = await readablePin(body.targetId, body.projectId);
              if (pin && pin.targetKind === body.targetKind && active()) {
                if (membership.orgLifecycle !== 'active') return Response.json({ message: 'Organisation is read-only.' }, { status: 403 });
                localStore.setNativeProjectPin(pin.targetId, pin.projectId);
                return Response.json(pin, { status: 201 });
              }
            }
            if (method === 'DELETE') {
              const pin = stored.find((row) => url.pathname === `/v1/pins/${row.targetId}`);
              if (pin && active()) {
                if (membership.orgLifecycle !== 'active') return Response.json({ message: 'Organisation is read-only.' }, { status: 403 });
                localStore.setNativeProjectPin(pin.targetId, null);
                return Response.json({ removed: true });
              }
            }
            if (method === 'GET' && url.pathname === '/v1/pins' && stored.length) {
              const response = await requestApi(apiBaseUrl + url.pathname, { headers, redirect: 'error' });
              if (!response.ok) return response;
              const remote = await response.json() as { pins: unknown[] };
              const native = await Promise.all(stored.map(async (row, index) => {
                const pin = await readablePin(row.targetId, row.projectId);
                return pin && { ...pin, createdAt: row.createdAt, sortOrder: index - stored.length };
              }));
              if (!active()) return new Response(null, { status: 403 });
              return Response.json({ pins: [...native.filter(Boolean), ...remote.pins] }, { headers: { 'Cache-Control': 'no-store' } });
            }
          }
        }
        // Files go out with their own content type. Everything else stays JSON.
        const contentType = request.headers.get('content-type') ?? '';
        const isUpload = contentType.startsWith('multipart/form-data;') &&
          /^\/v1\/(chat\/conversations\/[0-9a-f-]{36}\/attachments|search\/ask-files)$/.test(url.pathname);
        if (isUpload) headers['Content-Type'] = contentType;
        // Chat's event stream and files are passed through as they are; the session stays in this process.
        const passThrough = request.method === 'GET' && /^\/v1\/(chat\/(events$|attachments\/)|exports\/[0-9a-f-]{36}\/download$)/.test(url.pathname);
        if (passThrough) headers.Accept = '*/*';
        const response = await requestApi(apiBaseUrl + url.pathname + url.search, {
          method: request.method, headers, redirect: 'error', signal: passThrough ? request.signal : undefined,
          body: request.method === 'GET' ? undefined : isUpload ? await request.arrayBuffer() : await request.text()
        });
        if (passThrough && response.ok) {
          const passed = new Headers({ 'Cache-Control': 'no-store' });
          for (const name of ['content-type', 'content-disposition', 'x-content-type-options', 'content-security-policy']) {
            const value = response.headers.get(name);
            if (value) passed.set(name, value);
          }
          return new Response(response.body, { status: response.status, headers: passed });
        }
        if (current && url.pathname === '/v1/auth/bootstrap' && response.ok) {
          const data = (await response.json()) as {
            account?: {
              displayName?: string | null;
              providerIdentity?: string | null;
              emailVerified?: boolean;
            };
            activeMembership?: DesktopEstablishedMembership | null;
          };
          await desktopAuth.refreshBackendMembership(
            current.sessionToken,
            data.activeMembership ?? null,
            data.account
          );
          return Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
        }
        if (emailLogin && response.ok) {
          const established = (await response.json()) as Awaited<
            ReturnType<DesktopAuthBackendClient['completePkceCallback']>
          >;
          await desktopAuth.acceptBackendSession(established);
          return Response.json({ expiresAt: established.expiresAt, bootstrap: established.bootstrap });
        }
        return new Response(response.body, { status: response.status,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
      } catch {
        return Response.json({ message: 'Workspace service unavailable.' }, { status: 503 });
      }
    });
  }

  // Open the local workspace before the page can ask for it. This needs no connection.
  const restored = desktopAuth.getActiveSessionForMainProcess();
  const known = desktopAuth.getKnownIdentity();
  if (known?.activeMembership) {
    openLocalWorkspace(known, known.activeMembership);
    // Without a session that still runs, only the 14-day lease opens the work on this device.
    if (!restored && !localStore.evaluateCurrentOfflineLease().status.valid) localStore.lockSession();
  }

  updateSplashStage('Loading workspace...');
  mainWindow = new BrowserWindow(createSecureBrowserWindowOptions(preloadPath));
  if (process.platform !== 'darwin') {
    mainWindow.removeMenu();
  }
  if (IS_LOCAL_DEMO_EDITION) {
    // Keep the edition visible: the page title would otherwise replace the window title.
    mainWindow.setTitle(officeOrigin ? 'Creative Work OS · ' + officeOrigin : studio?.title ?? localDemoWindowTitle(localDemo?.webUrl ?? null));
    mainWindow.on('page-title-updated', (event) => event.preventDefault());
  }

  if (officeEdition && rendererServer) {
    const rendererOrigin = rendererServer.origin;
    const settingsUrl = rendererOrigin + '/?server-connection=1';
    mainWindow.setMenu(Menu.buildFromTemplate([{
      label: 'Server Connection',
      click: () => { void mainWindow?.loadURL(settingsUrl); }
    }]));
    mainWindow.setMenuBarVisibility(true);
    ipcMain.handle('cwos:office-connection', async (event, input: { action?: unknown; address?: unknown } | null) => {
      const frame = event.senderFrame;
      if (!mainWindow || !frame || frame !== mainWindow.webContents.mainFrame || frame.url !== settingsUrl) {
        throw new Error('Open Server Connection from the application menu.');
      }
      if (input?.action === 'get') return { address: officeOrigin };
      if (input?.action !== 'test' && input?.action !== 'save' && input?.action !== 'local') {
        throw new Error('Choose a connection action.');
      }
      const address = input.action === 'local' ? null : officeServerOrigin(input.address);
      if (address) await testOfficeServer(address, (input, init) => net.fetch(input, init));
      if (input.action === 'test' || address === officeOrigin) return { address };

      const answer = await dialog.showMessageBox(mainWindow, {
        type: 'question',
        message: address ? 'Connect to this office server?' : 'Return to the local demo?',
        detail: address ? address + '\nCreative Work OS will restart and use the workspace for this server.' : 'Creative Work OS will restart and open the workspace stored on this computer.',
        buttons: ['Save and Restart', 'Cancel'], defaultId: 1, cancelId: 1
      });
      if (answer.response !== 0) throw new Error('The server connection was not changed.');
      saveOfficeServer(connectionFile, address);
      app.relaunch({ args: process.argv.slice(1).filter((arg) => !arg.startsWith(OFFICE_INVITATION_SCHEME + ':')) });
      app.quit();
      return { address };
    });
    showOfficeInvitation = (invitation) => {
      if (invitation.origin !== officeOrigin) {
        dialog.showMessageBoxSync(mainWindow!, {
          type: 'info', message: 'This invitation is for another server',
          detail: 'Open it in your browser, or open Server Connection and connect to ' + invitation.origin + ' first.'
        });
        return;
      }
      void mainWindow?.loadURL(rendererOrigin + '/#invite=' + encodeURIComponent(invitation.token));
    };
  }

  // Block untrusted navigations and arbitrary window.open popups
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isTrustedNavigationUrl(targetUrl, allowedOrigins)) {
      event.preventDefault();
    }
  });
  // New windows stay blocked. A link to a website, such as a video call, opens in the system browser after the person agreed.
  const trustedPlaces = new Set(['billing.stripe.com', 'checkout.stripe.com']);
  const openLink = async (link: string) => {
    const { terms, webAddress } = await requestApi(`${apiBaseUrl}/v1/auth/entry-config`).then((r) => r.json() as Promise<{ terms: { termsUrl: string | null; privacyUrl: string | null }; webAddress: string | null }>)
      .catch(() => ({ terms: { termsUrl: null, privacyUrl: null }, webAddress: null }));
    const page = webAddress && link.startsWith(`${webAddress}/`) ? pageOfAppLink(`${APP_LINK_SCHEME}://open${new URL(link).pathname}`) : pageOfAppLink(link);
    if (page) return showPage?.(page);
    const target = outsideLink(link);
    if (!target || !mainWindow) return;
    const published = [terms.termsUrl, terms.privacyUrl].some((u) => u?.startsWith('https://') && new URL(u).href === target.url);
    if (!published && !trustedPlaces.has(target.place)) {
      const answer = await dialog.showMessageBox(mainWindow, {
        type: 'question', message: `Open ${target.place}?`, detail: target.url.startsWith('mailto:') ? 'Your email app opens.' : `It opens in your browser:\n${target.url}`,
        buttons: ['Open', 'Cancel'], defaultId: 0, cancelId: 1, checkboxLabel: 'Do not ask again for this address until the app closes'
      });
      if (answer.response !== 0) return;
      if (answer.checkboxChecked) trustedPlaces.add(target.place);
    }
    await shell.openExternal(target.url);
  };
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void openLink(url).catch(() => undefined);
    return { action: 'deny' };
  });

  mainWindow.once('ready-to-show', () => {
    closeSplash();
    mainWindow?.show();
  });

  const firstPage = pageFromArguments(process.argv) ?? '/';
  const firstCwosPackage = cwosPackageFromArguments(process.argv);
  if (firstCwosPackage) pendingCwosPackagePath = firstCwosPackage;

  notifyCwosPackageOpened = () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('cwos:app:open-cwos-package');
    }
  };

  if (devRendererUrl) {
    await mainWindow.loadURL(firstPage === '/' ? devRendererUrl : new URL(firstPage, devRendererUrl).href);
  } else if (rendererServer) {
    await mainWindow.loadURL(`${rendererServer.origin}${firstPage}`);
  }
  if (pendingCwosPackagePath) notifyCwosPackageOpened();
  const firstInvitation = officeEdition && officeInvitationFromArguments(process.argv);
  if (firstInvitation) showOfficeInvitation?.(firstInvitation);

  if (studio?.here) {
    const { demo } = (await requestApi(`${apiBaseUrl}/v1/auth/entry-config`).then((r) => r.json()).catch(() => ({}))) as { demo?: { password: string } };
    const changed = async (on: boolean) => {
      const now = desktopAuth.getActiveSessionForMainProcess();
      const membership = now ? await fetchActiveMembership(now.sessionToken) : null;
      shareWanted = on;
      await linking;
      if (!on && now) for (const one of (await windowsAccess?.list(now.accountId)) ?? []) await windowsAccess!.turnOff(one.connectionId).catch(() => undefined);
      if (on && now && membership) linking = linkSampleFolders(now.accountId, membership.orgId, studio.samplesFor(now.sessionToken)).catch(() => undefined);
    };
    const open = (onlyOnce = false) => void showShare(demo?.password ?? '', changed, onlyOnce).catch(() => undefined);
    mainWindow.setMenu(Menu.buildFromTemplate([{ label: 'Shared folder and sign-ins', click: () => open() }]));
    mainWindow.setMenuBarVisibility(true);
    if (process.platform === 'win32' && process.env.NODE_ENV !== 'test') open(true);
  }

  let localDemoStopped = false;
  app.on('before-quit', (event) => {
    closeSplash();
    studio?.close();
    if (localDemo && !localDemoStopped) {
      // Let the embedded database close cleanly first, then quit for real (this handler runs again).
      event.preventDefault();
      void localDemo.shutdown().finally(() => {
        localDemoStopped = true;
        app.quit();
      });
      return;
    }
    void utilityWorker.shutdown();
    void desktopAuth.closeCallbackServer();
    rendererServer?.close();
    localStore.close();
  });

  // Restored encrypted session: refresh the 14-day lease and sync.
  if (restored) {
    await hydrateLocalWorkspace(restored);
  }
  } catch (err) {
    closeSplash();
    const message = err instanceof Error ? err.message : String(err);
    dialog.showErrorBox(
      'Creative Work OS could not start',
      `Startup failed cleanly without discarding local data.\n\n${message}`
    );
    app.quit();
  }
}

// Guard app startup so importing main modules never boots Electron GUI or overwrites session handlers automatically
if (typeof app !== 'undefined' && process.versions.electron && require.main === module) {
  // One window per data folder: a second start, for example from a link in the browser, goes to the open one. Two Local
  // Demo windows must also never open the same embedded database at once.
  if (!(IS_POPULATE_EDITION ? choosePersonFolder() : app.requestSingleInstanceLock())) {
    app.quit();
  } else {
    if (app.isPackaged && !IS_LOCAL_DEMO_EDITION) app.setAsDefaultProtocolClient(APP_LINK_SCHEME);
    app.on('second-instance', (_event, args) => {
      // Starting Populate CWOS once more opens one more window, for one more person.
      if (IS_POPULATE_EDITION) return;
      const win = BrowserWindow.getAllWindows()[0];
      if (win) {
        if (win.isMinimized()) win.restore();
        win.focus();
      }
      const page = pageFromArguments(args);
      if (page) showPage?.(page);
      const cwosPkg = cwosPackageFromArguments(args);
      if (cwosPkg) {
        pendingCwosPackagePath = cwosPkg;
        notifyCwosPackageOpened?.();
      }
      const invitation = officeInvitationFromArguments(args);
      if (invitation) showOfficeInvitation?.(invitation);
    });
    app.on('open-file', (event, filePath) => {
      if (!/\.cwos$/i.test(filePath)) return;
      event.preventDefault();
      pendingCwosPackagePath = filePath;
      notifyCwosPackageOpened?.();
    });
    void app.whenReady().then(bootstrapDesktopApp);
  }
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
