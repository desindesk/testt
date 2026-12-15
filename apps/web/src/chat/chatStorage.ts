export const CHAT_OUTBOX_PREFIX = 'cwos_chat_outbox_v1:';

/** Unsent chat text must not outlive the session. */
export function clearChatOnSignOut() {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(CHAT_OUTBOX_PREFIX)) sessionStorage.removeItem(key);
  } catch {
    // Nothing was stored.
  }
}
