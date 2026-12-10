import crypto from 'node:crypto';
import { DomainError } from '@cwos/domain';

export type CloudStorageProviderKind = 'google_drive' | 'onedrive' | 'dropbox';

export interface CloudOAuthEndpointConfig {
  providerKind: CloudStorageProviderKind;
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  authorizeUrl?: string;
  tokenUrl?: string;
  scope?: string;
}

export interface CloudOAuthTokenPayload {
  accessToken: string;
  refreshToken: string | null;
  scope: string | null;
  expiresAt: string | null;
}

export interface CloudOAuthPkceChallenge {
  state: string;
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
}

const DEFAULT_OAUTH_ENDPOINTS: Record<
  CloudStorageProviderKind,
  { authorizeUrl: string; tokenUrl: string; defaultScope: string }
> = {
  google_drive: {
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    defaultScope: 'https://www.googleapis.com/auth/drive'
  },
  onedrive: {
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    defaultScope: 'Files.ReadWrite offline_access User.Read'
  },
  dropbox: {
    authorizeUrl: 'https://www.dropbox.com/oauth2/authorize',
    tokenUrl: 'https://api.dropboxapi.com/oauth2/token',
    defaultScope: 'files.metadata.write files.content.write files.content.read account_info.read'
  }
};

export function resolveCloudOAuthEndpoints(providerKind: CloudStorageProviderKind): {
  authorizeUrl: string;
  tokenUrl: string;
  defaultScope: string;
} {
  return DEFAULT_OAUTH_ENDPOINTS[providerKind];
}

export function createCloudOAuthPkceChallenge(): CloudOAuthPkceChallenge {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const state = crypto.randomBytes(24).toString('base64url');
  return {
    state,
    codeVerifier,
    codeChallenge,
    codeChallengeMethod: 'S256'
  };
}

/**
 * Generates an explicit storage-only OAuth 2.0 + PKCE authorisation URL.
 * Never reuses login identity scopes as implicit cloud-storage authorisation (Product §3A.6).
 */
export function buildCloudOAuthAuthorizeUrl(
  config: CloudOAuthEndpointConfig,
  challenge: CloudOAuthPkceChallenge
): string {
  if (!config.clientId.trim()) {
    throw new DomainError(
      'PRECONDITION_FAILED',
      `OAuth clientId is required to authorise '${config.providerKind}'`
    );
  }
  const defaults = resolveCloudOAuthEndpoints(config.providerKind);
  const url = new URL(config.authorizeUrl ?? defaults.authorizeUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('scope', config.scope ?? defaults.defaultScope);
  url.searchParams.set('state', challenge.state);
  url.searchParams.set('code_challenge', challenge.codeChallenge);
  url.searchParams.set('code_challenge_method', challenge.codeChallengeMethod);
  if (config.providerKind === 'google_drive') {
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent');
  } else if (config.providerKind === 'dropbox') {
    url.searchParams.set('token_access_type', 'offline');
  }
  return url.toString();
}

export async function exchangeCloudOAuthCode(
  config: CloudOAuthEndpointConfig,
  params: { code: string; codeVerifier: string },
  fetchImpl: typeof globalThis.fetch = globalThis.fetch
): Promise<CloudOAuthTokenPayload> {
  const defaults = resolveCloudOAuthEndpoints(config.providerKind);
  const tokenUrl = config.tokenUrl ?? defaults.tokenUrl;
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: config.redirectUri,
    client_id: config.clientId,
    code_verifier: params.codeVerifier
  });
  if (config.clientSecret) {
    body.set('client_secret', config.clientSecret);
  }

  const response = await fetchImpl(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json'
    },
    body: body.toString(),
    redirect: 'error'
  });

  if (!response.ok) {
    throw new DomainError(
      response.status === 401 || response.status === 403 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
      `Cloud OAuth code exchange failed for ${config.providerKind} (HTTP ${response.status})`
    );
  }

  const json = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    scope?: string;
    expires_in?: number;
  };
  if (!json.access_token) {
    throw new DomainError('PRECONDITION_FAILED', `Missing access_token from ${config.providerKind} OAuth server`);
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? null,
    scope: json.scope ?? config.scope ?? defaults.defaultScope,
    expiresAt:
      typeof json.expires_in === 'number' && json.expires_in > 0
        ? new Date(Date.now() + json.expires_in * 1000).toISOString()
        : null
  };
}

export async function refreshCloudOAuthToken(
  config: CloudOAuthEndpointConfig,
  refreshToken: string,
  fetchImpl: typeof globalThis.fetch = globalThis.fetch
): Promise<CloudOAuthTokenPayload> {
  const defaults = resolveCloudOAuthEndpoints(config.providerKind);
  const tokenUrl = config.tokenUrl ?? defaults.tokenUrl;
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: config.clientId
  });
  if (config.clientSecret) {
    body.set('client_secret', config.clientSecret);
  }

  const response = await fetchImpl(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json'
    },
    body: body.toString(),
    redirect: 'error'
  });

  if (!response.ok) {
    throw new DomainError(
      'UNAUTHENTICATED',
      `Cloud OAuth token refresh rejected for ${config.providerKind} (HTTP ${response.status})`
    );
  }

  const json = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    scope?: string;
    expires_in?: number;
  };
  if (!json.access_token) {
    throw new DomainError('UNAUTHENTICATED', 'Cloud OAuth token refresh returned no access token');
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? refreshToken,
    scope: json.scope ?? config.scope ?? null,
    expiresAt:
      typeof json.expires_in === 'number' && json.expires_in > 0
        ? new Date(Date.now() + json.expires_in * 1000).toISOString()
        : null
  };
}
