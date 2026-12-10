import type { BrowserWindowConstructorOptions } from 'electron';

export const PRODUCTION_CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self';";

export function createSecureBrowserWindowOptions(preloadPath: string): BrowserWindowConstructorOptions {
  return {
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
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
