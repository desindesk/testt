export type RuntimePlatformKind =
  | 'desktop_electron'
  | 'web_browser'
  | 'mobile_capacitor';

export type PlatformCapabilityKey =
  | 'native_file_selection'
  | 'native_file_open'
  | 'local_nas_monitoring'
  | 'cloud_provider_operations'
  | 'durable_native_sqlite'
  | 'indexeddb_persistence'
  | 'os_secure_credentials'
  | 'offline_native_editing'
  | 'deep_link_entry'
  | 'signed_desktop_updates';

export interface PlatformCapabilityProfile {
  platform: RuntimePlatformKind;
  capabilities: Record<PlatformCapabilityKey, boolean>;
  durabilityDisclosure: string;
  fileInteractionMode: 'desktop_pointer_keyboard' | 'touch_first';
}

const PLATFORM_PROFILES: Record<RuntimePlatformKind, PlatformCapabilityProfile> = {
  desktop_electron: {
    platform: 'desktop_electron',
    capabilities: {
      native_file_selection: true,
      native_file_open: true,
      local_nas_monitoring: true,
      cloud_provider_operations: true,
      durable_native_sqlite: true,
      indexeddb_persistence: false,
      os_secure_credentials: true,
      offline_native_editing: true,
      deep_link_entry: true,
      signed_desktop_updates: true
    },
    durabilityDisclosure: 'Account-scoped device-local SQLite with OS-protected key material.',
    fileInteractionMode: 'desktop_pointer_keyboard'
  },
  web_browser: {
    platform: 'web_browser',
    capabilities: {
      native_file_selection: false,
      native_file_open: false,
      local_nas_monitoring: false,
      cloud_provider_operations: true,
      durable_native_sqlite: false,
      indexeddb_persistence: true,
      os_secure_credentials: false,
      offline_native_editing: true,
      deep_link_entry: true,
      signed_desktop_updates: false
    },
    durabilityDisclosure:
      'Browser IndexedDB persistence is subject to browser quota, private-browsing, and eviction limits.',
    fileInteractionMode: 'desktop_pointer_keyboard'
  },
  mobile_capacitor: {
    platform: 'mobile_capacitor',
    capabilities: {
      native_file_selection: false,
      native_file_open: false,
      local_nas_monitoring: false,
      cloud_provider_operations: true,
      durable_native_sqlite: true,
      indexeddb_persistence: false,
      os_secure_credentials: true,
      offline_native_editing: true,
      deep_link_entry: true,
      signed_desktop_updates: false
    },
    durabilityDisclosure:
      'Installed mobile native SQLite persistence with opportunistic background sync on resume.',
    fileInteractionMode: 'touch_first'
  }
};

/**
 * Phase 26 §6: Explicit validated platform capability profile (never inferred solely from user-agent).
 */
export function getPlatformCapabilityProfile(
  platform: RuntimePlatformKind
): PlatformCapabilityProfile {
  return PLATFORM_PROFILES[platform];
}

export function evaluatePlatformCapability(
  platform: RuntimePlatformKind,
  capability: PlatformCapabilityKey
): { supported: boolean; limitationReason?: string } {
  const profile = PLATFORM_PROFILES[platform];
  if (profile.capabilities[capability]) {
    return { supported: true };
  }
  return {
    supported: false,
    limitationReason: `Capability "${capability}" is not supported on ${platform}; use an authorised alternative pathway where available.`
  };
}

/**
 * Phase 26 §31: Client/protocol version-skew compatibility check.
 */
export function evaluateClientProtocolCompatibility(params: {
  clientProtocolVersion: number;
  minSupportedProtocolVersion: number;
  maxSupportedProtocolVersion: number;
}): { compatible: boolean; action: 'allow' | 'upgrade_required' | 'unsupported_newer_client' } {
  if (params.clientProtocolVersion < params.minSupportedProtocolVersion) {
    return { compatible: false, action: 'upgrade_required' };
  }
  if (params.clientProtocolVersion > params.maxSupportedProtocolVersion) {
    return { compatible: false, action: 'unsupported_newer_client' };
  }
  return { compatible: true, action: 'allow' };
}
