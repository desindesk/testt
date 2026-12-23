/**
 * The terms people accept. `draft` means no published document is configured yet: the production check reports
 * it as an error, and everyone is asked again once a real version is set.
 */
export function currentTerms(env: NodeJS.ProcessEnv = process.env) {
  return {
    version: env.CWOS_TERMS_VERSION?.trim() || 'draft',
    termsUrl: env.CWOS_TERMS_URL?.trim() || null,
    privacyUrl: env.CWOS_PRIVACY_URL?.trim() || null
  };
}
