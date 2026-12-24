import { describe, expect, it } from 'vitest';
import {
  evaluateClientProtocolCompatibility,
  evaluatePlatformCapability,
  getPlatformCapabilityProfile
} from '@cwos/domain';
import {
  createSecureBrowserWindowOptions,
  isAllowedSessionPermission
} from '../../apps/desktop/main/lifecycle/window-security';

describe('Phase 26 — Cross-Platform Integration, Offline Reliability & Packaging', () => {
  it('enforces explicit platform capability boundaries across desktop, web, and mobile', () => {
    expect(evaluatePlatformCapability('desktop_electron', 'local_nas_monitoring').supported).toBe(true);
    expect(evaluatePlatformCapability('desktop_electron', 'durable_native_sqlite').supported).toBe(true);

    const webNas = evaluatePlatformCapability('web_browser', 'local_nas_monitoring');
    expect(webNas.supported).toBe(false);
    expect(webNas.limitationReason).toContain('not supported');

    const webProfile = getPlatformCapabilityProfile('web_browser');
    expect(webProfile.capabilities.indexeddb_persistence).toBe(true);
    expect(webProfile.durabilityDisclosure.toLowerCase()).toContain('eviction');

    const mobileProfile = getPlatformCapabilityProfile('mobile_capacitor');
    expect(mobileProfile.capabilities.durable_native_sqlite).toBe(true);
    expect(mobileProfile.capabilities.local_nas_monitoring).toBe(false);
    expect(mobileProfile.fileInteractionMode).toBe('touch_first');
  });

  it('enforces Electron production BrowserWindow security defaults and default-deny session permissions', () => {
    const opts = createSecureBrowserWindowOptions('/preload/index.js');
    expect(opts.webPreferences?.nodeIntegration).toBe(false);
    expect(opts.webPreferences?.contextIsolation).toBe(true);
    expect(opts.webPreferences?.sandbox).toBe(true);
    expect(opts.webPreferences?.webSecurity).toBe(true);
    expect(opts.webPreferences?.allowRunningInsecureContent).toBe(false);

    expect(isAllowedSessionPermission('media')).toBe(false);
    expect(isAllowedSessionPermission('geolocation')).toBe(false);
    expect(isAllowedSessionPermission('notifications')).toBe(false);
  });

  it('validates client/protocol version-skew compatibility safely', () => {
    expect(
      evaluateClientProtocolCompatibility({
        clientProtocolVersion: 2,
        minSupportedProtocolVersion: 1,
        maxSupportedProtocolVersion: 3
      })
    ).toEqual({ compatible: true, action: 'allow' });

    expect(
      evaluateClientProtocolCompatibility({
        clientProtocolVersion: 1,
        minSupportedProtocolVersion: 2,
        maxSupportedProtocolVersion: 3
      })
    ).toEqual({ compatible: false, action: 'upgrade_required' });

    expect(
      evaluateClientProtocolCompatibility({
        clientProtocolVersion: 4,
        minSupportedProtocolVersion: 1,
        maxSupportedProtocolVersion: 3
      })
    ).toEqual({ compatible: false, action: 'unsupported_newer_client' });
  });
});
