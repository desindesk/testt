import type { CreativeWorkDesktopApi } from '@cwos/desktop-contracts';

export interface DesktopRendererHost {
  creativeWorkDesktop?: CreativeWorkDesktopApi;
}

export function getDesktopBridge(): CreativeWorkDesktopApi | null {
  const host = globalThis as unknown as DesktopRendererHost;
  return host.creativeWorkDesktop ?? null;
}
