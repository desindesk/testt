import { describe, expect, it } from 'vitest';
import {
  evaluateNotificationDeliveryChannels,
  isMandatoryNotificationCategory,
  redactNotificationForRevokedSource
} from '@cwos/domain';

describe('Phase 20 Domain — Notifications, Preferences & Revocation Redaction', () => {
  it('enforces mandatory channel override for security, ownership, and billing notices', () => {
    expect(isMandatoryNotificationCategory('mandatory_security')).toBe(true);
    expect(isMandatoryNotificationCategory('ownership_governance')).toBe(true);
    expect(isMandatoryNotificationCategory('task_activity')).toBe(false);

    const mandatory = evaluateNotificationDeliveryChannels({
      category: 'mandatory_security',
      inAppPrefs: { tasks: false, mentions: false },
      emailPrefs: { tasks: false, mentions: false }
    });
    expect(mandatory).toEqual({ sendInApp: true, sendEmail: true, isMandatory: true });
  });

  it('evaluates In-app and Email optional preferences independently', () => {
    const res = evaluateNotificationDeliveryChannels({
      category: 'task_assignment',
      inAppPrefs: { tasks: true },
      emailPrefs: { tasks: false }
    });
    expect(res).toEqual({ sendInApp: true, sendEmail: false, isMandatory: false });

    const res2 = evaluateNotificationDeliveryChannels({
      category: 'reminder_due',
      inAppPrefs: { reminders: false },
      emailPrefs: { reminders: true }
    });
    expect(res2).toEqual({ sendInApp: false, sendEmail: true, isMandatory: false });
  });

  it('redacts protected title, body, and projectId when source access is revoked', () => {
    const redacted = redactNotificationForRevokedSource(
      { id: 'n1', title: 'Secret Bridge updated', body: 'Budget details', projectId: 'p1' },
      false
    );
    expect(redacted.sourceAccessible).toBe(false);
    expect(redacted.projectId).toBeNull();
    expect(redacted.title).not.toContain('Secret Bridge');
    expect(redacted.body).not.toContain('Budget');
  });
});
