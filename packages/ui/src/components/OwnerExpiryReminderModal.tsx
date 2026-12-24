import React from 'react';
import { Modal, Space, Typography } from 'antd';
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
 * Compact Owner-only subscription/trial expiry reminder: an official Ant Design Modal with a warning icon.
 * Preserves existing mandatory Owner/Admin notifications; never shown to Admins or Members.
 */
export const OwnerExpiryReminderModal: React.FC<OwnerExpiryReminderModalProps> = ({
  reminder,
  orgName,
  onManageSubscription,
  onDismiss
}) => {
  const subject = reminder?.isTrial ? 'trial' : 'subscription';
  const heading = !reminder
    ? ''
    : reminder.isExpired
      ? `Your ${subject} has expired`
      : reminder.daysRemaining === 1
        ? `Your ${subject} expires tomorrow`
        : `Your ${subject} expires in ${reminder.daysRemaining} days`;
  const body = !reminder
    ? ''
    : reminder.isExpired
      ? `${orgName} is now in read-only Restricted mode. Your studio files and records remain safe. Renew to restore full editing access.`
      : `${orgName}'s ${subject} ends on ${formatExpiryDate(reminder.expiresAtIso)}. Renew before expiry to avoid interruption and keep full editing access for your studio.`;

  return (
    <Modal
      open={Boolean(reminder)}
      width={420}
      centered
      destroyOnHidden
      mask={{ closable: false }}
      onCancel={onDismiss}
      wrapProps={{ 'data-testid': 'owner-expiry-reminder-backdrop' }}
      modalRender={(node) => <div data-testid="owner-expiry-reminder-popup">{node}</div>}
      title={
        <Space>
          <Typography.Text type="warning" aria-hidden="true">
            <WarningOutlined />
          </Typography.Text>
          {heading}
        </Space>
      }
      footer={
        <Space wrap>
          <Button variant="ghost" size="sm" data-testid="owner-expiry-dismiss-btn" onClick={onDismiss}>
            Dismiss
          </Button>
          <Button variant="primary" size="sm" data-testid="owner-expiry-manage-btn" onClick={onManageSubscription}>
            Manage Subscription
          </Button>
        </Space>
      }
    >
      <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
        {body}
      </Typography.Paragraph>
    </Modal>
  );
};
