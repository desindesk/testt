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
  return allowedOrigins.some((origin) => targetUrl.startsWith(origin));
}
