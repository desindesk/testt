/**
 * Phase 20 — Notifications, Preferences & Reliable Delivery Domain Rules
 * Authority: Product §§3A.5-3A.7, 16.1-16.3, 17.4, 20.1-20.2, 22-23; UX §§2, 11, 39.3, 40.1-40.4
 */

export const MANDATORY_NOTIFICATION_CATEGORIES = [
  'mandatory_security',
  'ownership_governance',
  'billing_expiry',
  'member_offboarded'
] as const;

export type MandatoryNotificationCategory = (typeof MANDATORY_NOTIFICATION_CATEGORIES)[number];

export type OptionalPreferenceBucket = 'tasks' | 'comments' | 'mentions' | 'schedule' | 'reminders';

export type DeliveryReceiptState =
  | 'queued'
  | 'attempted'
  | 'sent'
  | 'provider_acknowledged'
  | 'failed'
  | 'unverified';

export function isMandatoryNotificationCategory(category: string): boolean {
  return (MANDATORY_NOTIFICATION_CATEGORIES as readonly string[]).includes(category);
}

export function mapCategoryToPreferenceBucket(category: string): OptionalPreferenceBucket | null {
  if (category === 'task_assignment' || category === 'task_activity' || category === 'task_reassignment_request') {
    return 'tasks';
  }
  if (category === 'task_mention' || category === 'meeting_mention') return 'mentions';
  if (
    category === 'schedule_invitation' ||
    category === 'schedule_update' ||
    category === 'schedule_cancellation'
  ) {
    return 'schedule';
  }
  if (category === 'reminder_due') return 'reminders';
  return null;
}

/**
 * Authoritative channel delivery decision (Product §20.1; UX §39.3):
 * - Mandatory security, ownership, and billing/expiry notices ALWAYS override optional preferences.
 * - Optional categories evaluate In-app and Email independently (disabling one never disables the other).
 */
export function evaluateNotificationDeliveryChannels(params: {
  category: string;
  inAppPrefs: Record<string, boolean>;
  emailPrefs: Record<string, boolean>;
}): { sendInApp: boolean; sendEmail: boolean; isMandatory: boolean } {
  if (isMandatoryNotificationCategory(params.category)) {
    return { sendInApp: true, sendEmail: true, isMandatory: true };
  }
  const bucket = mapCategoryToPreferenceBucket(params.category);
  if (!bucket) {
    return { sendInApp: true, sendEmail: false, isMandatory: false };
  }
  return {
    sendInApp: params.inAppPrefs[bucket] !== false,
    sendEmail: params.emailPrefs[bucket] === true,
    isMandatory: false
  };
}

/**
 * Redacts protected source details when a recipient no longer has source access.
 */
export function redactNotificationForRevokedSource<
  T extends { title: string; body: string; projectId: string | null }
>(
  item: T,
  sourceAccessible: boolean
): T & { sourceAccessible: boolean } {
  if (sourceAccessible) {
    return { ...item, sourceAccessible: true };
  }
  return {
    ...item,
    title: 'Notification (source unavailable)',
    body: 'You no longer have access to the referenced item.',
    projectId: null,
    sourceAccessible: false
  };
}
