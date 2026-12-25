import { OrganisationLifecycle, OrganisationRole } from '../types';

export type AuthEntryIntent = 'signin' | 'signup';
export type AuthEntryMethod = 'google' | 'microsoft' | 'apple' | 'email';

export type PreHomeRouteDestination =
  | 'entry'
  | 'terms_required'
  | 'verification_required'
  | 'no_active_org'
  | 'workspace_home'
  | 'workspace_restricted'
  | 'org_pending_deletion_recovery'
  | 'org_pending_deletion_blocked'
  | 'deep_link_authorized'
  | 'deep_link_unavailable';

const ALLOWED_DEEP_LINK_PREFIXES = [
  '/home',
  '/workspace',
  '/my-work',
  '/projects',
  '/chat',
  '/library',
  '/people',
  '/contacts',
  '/org-settings',
  '/profile',
  '/notifications',
  '/help'
] as const;

/**
 * Validates and normalises a protected in-app deep link so open redirects, protocol-relative URLs,
 * backslashes, and unrecognised query payloads never leak or bypass origin bounds (Phase 01 §21).
 */
export function sanitizeProtectedDeepLinkPath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    trimmed.includes('\0') ||
    trimmed.includes('..') ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
  ) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, 'https://cwos.invalid');
  } catch {
    return null;
  }

  if (parsed.origin !== 'https://cwos.invalid') {
    return null;
  }

  const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
  if (pathname === '/') {
    return '/';
  }

  const allowed = ALLOWED_DEEP_LINK_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (!allowed) {
    return null;
  }

  return `${pathname}${parsed.search}`;
}

/**
 * Extracts a UUID project ID if a sanitized deep link targets `/projects/<uuid>(/...)`.
 */
export function extractProjectIdFromDeepLink(sanitizedPath: string): string | null {
  const match = /^\/projects\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:\/|$)/i.exec(
    sanitizedPath
  );
  return match?.[1] ?? null;
}

/**
 * Authoritative post-authentication route decision tree (Product §3A.1, §3A.5; UX §41; Phase 01 §13).
 */
export function resolveAuthoritativeWorkspaceDestination(params: {
  emailVerified: boolean;
  activeMembership: {
    orgLifecycle: OrganisationLifecycle;
    role: OrganisationRole;
    isPrimaryOwner: boolean;
  } | null;
  sanitizedDeepLink?: string | null;
  deepLinkAuthorized?: boolean;
}): PreHomeRouteDestination {
  if (!params.emailVerified) {
    return 'verification_required';
  }

  const membership = params.activeMembership;
  if (!membership || membership.orgLifecycle === 'deleted') {
    return 'no_active_org';
  }

  if (membership.orgLifecycle === 'pending_deletion') {
    return membership.isPrimaryOwner
      ? 'org_pending_deletion_recovery'
      : 'org_pending_deletion_blocked';
  }

  if (params.sanitizedDeepLink && params.sanitizedDeepLink !== '/') {
    return params.deepLinkAuthorized ? 'deep_link_authorized' : 'deep_link_unavailable';
  }

  if (membership.orgLifecycle === 'restricted') {
    return 'workspace_restricted';
  }

  return 'workspace_home';
}
