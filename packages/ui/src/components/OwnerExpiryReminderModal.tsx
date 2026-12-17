import React, { useEffect, useRef } from 'react';
import { WarningOutlined } from '@ant-design/icons';
import { OwnerExpiryReminderEvaluation } from '@cwos/domain';
import { Button } from './Button';

export interface OwnerExpiryReminderModalProps {
  reminder: OwnerExpiryReminderEvaluation | null;
  orgName: string;
  onManageSubscription: () => void;
  onDismiss: () => void;
}

function formatExpiryDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso.slice(0, 10);
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }).format(new Date(ts));
  } catch {
    return iso.slice(0, 10);
  }
}

/**
 * Compact Owner-only subscription/trial expiry reminder popup.
 * Preserves existing mandatory Owner/Admin notifications; never shown to Admins or Members.
 */
const FOCUSABLE =
  'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export const OwnerExpiryReminderModal: React.FC<OwnerExpiryReminderModalProps> = ({
  reminder,
  orgName,
  onManageSubscription,
  onDismiss
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!reminder) return;
    const prev = document.activeElement as HTMLElement | null;
    const focusables = () => Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    (focusables()[0] ?? panelRef.current)?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismissRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const firstEl = items[0]!;
      const lastEl = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      } else if (!panelRef.current?.contains(document.activeElement)) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (prev?.isConnected) prev.focus();
    };
  }, [reminder]);

  if (!reminder) return null;

  const subject = reminder.isTrial ? 'trial' : 'subscription';
  const heading = reminder.isExpired
    ? `Your ${subject} has expired`
    : reminder.daysRemaining === 1
      ? `Your ${subject} expires tomorrow`
      : `Your ${subject} expires in ${reminder.daysRemaining} days`;

  const formattedDate = formatExpiryDate(reminder.expiresAtIso);
  const body = reminder.isExpired
    ? `${orgName} is now in read-only Restricted mode. Your studio files and records remain safe. Renew to restore full editing access.`
    : `${orgName}'s ${subject} ends on ${formattedDate}. Renew before expiry to avoid interruption and keep full editing access for your studio.`;

  return (
    <div
      role="presentation"
      data-testid="owner-expiry-reminder-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(24, 33, 55, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--cw-space-4)'
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cw-owner-expiry-title"
        data-testid="owner-expiry-reminder-popup"
        style={{
          width: 'min(420px, 100%)',
          background: 'var(--cw-bg-surface)',
          color: 'var(--cw-text-primary)',
          border: '1px solid var(--cw-border-subtle)',
          borderRadius: 'var(--cw-radius-lg)',
          boxShadow: 'var(--cw-shadow-lg)',
          padding: '22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span
            aria-hidden="true"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'var(--cw-status-warning-bg)',
              color: 'var(--cw-status-warning-text)',
              border: '1px solid var(--cw-status-warning-border)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              fontSize: '16px'
            }}
          >
            <WarningOutlined />
          </span>
          <h2
            id="cw-owner-expiry-title"
            style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: 'var(--cw-text-primary)' }}
          >
            {heading}
          </h2>
        </div>

        <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.55, color: 'var(--cw-text-secondary)' }}>
          {body}
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)', flexWrap: 'wrap', marginTop: '4px' }}>
          <Button
            variant="ghost"
            size="sm"
            data-testid="owner-expiry-dismiss-btn"
            onClick={onDismiss}
          >
            Dismiss
          </Button>
          <Button
            variant="primary"
            size="sm"
            data-testid="owner-expiry-manage-btn"
            onClick={onManageSubscription}
          >
            Manage Subscription
          </Button>
        </div>
      </div>
    </div>
  );
};
