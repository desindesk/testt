import type { BrowserWindowConstructorOptions } from 'electron';

export const PRODUCTION_CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self';";

export function createSecureBrowserWindowOptions(preloadPath: string): BrowserWindowConstructorOptions {
  return {
    width: 1280,
    height: 820,
    minWidth: 720,
    minHeight: 540,
    show: false,
    autoHideMenuBar: false,
    title: 'Creative Work OS',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      preload: preloadPath
    }
  };
}

export function createSecureSplashWindowOptions(): BrowserWindowConstructorOptions {
  return {
    width: 440,
    height: 270,
    frame: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    center: true,
    show: true,
    backgroundColor: '#182137',
    title: 'Creative Work OS',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  };
}

export function renderSplashHtml(statusText: string, isLocalDemo: boolean): string {
  const safeStatus = statusText.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;"><style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#182137;color:#FFFFFF;overflow:hidden;user-select:none}
.card{display:flex;flex-direction:column;justify-content:space-between;height:100%;padding:32px 34px;border:1px solid rgba(255,255,255,0.12)}
.brand{display:flex;align-items:center;gap:14px}
.mark{width:44px;height:44px;border-radius:10px;background:#FFFFFF;color:#182137;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;letter-spacing:-0.03em}
.name{font-size:21px;font-weight:700;letter-spacing:-0.02em;line-height:1.2}
.sub{font-size:12px;color:#CBD5E1;margin-top:3px}
.foot{display:flex;flex-direction:column;gap:10px}
.status{font-size:12.5px;color:#E2E8F0}
.bar{height:3px;width:100%;background:rgba(255,255,255,0.16);border-radius:99px;overflow:hidden;position:relative}
.bar::after{content:'';position:absolute;inset:0;width:38%;background:#FFFFFF;border-radius:99px;animation:slide 1.15s ease-in-out infinite}
@keyframes slide{0%{transform:translateX(-110%)}100%{transform:translateX(290%)}}
@media(prefers-reduced-motion:reduce){.bar::after{animation:none;width:100%;opacity:0.65}}
</style></head><body><div class="card"><div class="brand"><div class="mark">CW</div><div><div class="name">Creative Work OS</div><div class="sub">${isLocalDemo ? 'Local Demo Edition' : 'Studio Workspace'}</div></div></div><div class="foot"><div id="status" class="status">${safeStatus}</div><div class="bar" role="progressbar" aria-label="Loading Creative Work OS"></div></div></div></body></html>`;
}

export function isTrustedNavigationUrl(targetUrl: string, allowedOrigins: readonly string[]): boolean {
  try {
    const target = new URL(targetUrl);
    return allowedOrigins.some(origin => new URL(origin).origin === target.origin);
  } catch {
    return false;
  }
}

/**
 * Default-deny Electron Chromium permission requests/checks so bundled renderer code
 * cannot acquire OS/browser permissions outside allowlisted IPC brokers (§40 / T-DESK-01).
 */
export function isAllowedSessionPermission(_permission: string): boolean {
  return false;
}

export function configureSessionPermissions(targetSession: {
  setPermissionRequestHandler: (
    handler: (
      webContents: unknown,
      permission: string,
      callback: (permissionGranted: boolean) => void
    ) => void
  ) => void;
  setPermissionCheckHandler: (
    handler: (webContents: unknown, permission: string) => boolean
  ) => void;
}): void {
  targetSession.setPermissionCheckHandler((_webContents, permission) =>
    isAllowedSessionPermission(permission)
  );
  targetSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(isAllowedSessionPermission(permission));
  });
}
