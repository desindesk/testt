import React from 'react';
import { Button, SegmentedControl, SemanticBanner } from '@cwos/ui';
import { webApiClient } from './api/client';

export type ConsolidatedNotice = Awaited<
  ReturnType<typeof webApiClient.listConsolidatedNotifications>
>['notifications'][number];

function formatRelativeTime(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ${diffHr === 1 ? 'hr' : 'hrs'} ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays} ${diffDays === 1 ? 'day' : 'days'} ago`;
  return new Date(timestamp).toLocaleDateString();
}

export function Notifications({
  notices,
  offline = false,
  onRead,
  onMarkAllRead,
  onClearRead,
  onOpenTarget,
  onViewAll
}: {
  notices: ConsolidatedNotice[] | null;
  offline?: boolean;
  onRead: (id: string) => Promise<void>;
  onMarkAllRead?: () => Promise<void>;
  onClearRead?: () => Promise<void>;
  onOpenTarget?: (notice: ConsolidatedNotice) => void;
  onViewAll?: () => void;
}) {
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const unreadCount = notices?.filter((n) => !n.readAt).length ?? 0;
  const hasReadItems = Boolean(notices?.some((n) => Boolean(n.readAt)));
  const filtered = notices?.filter((n) => !unreadOnly || !n.readAt);
  const visible = filtered && onViewAll ? filtered.slice(0, 6) : filtered;

  return (
    <section
      aria-label="Notification Centre"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
          <h2 style={{ margin: 0, fontSize: onViewAll ? '14px' : '20px', letterSpacing: onViewAll ? '0.03em' : undefined }}>
            {onViewAll ? 'NOTIFICATIONS' : 'Notifications'}
          </h2>
          {unreadCount > 0 ? (
            <span
              data-testid="notifications-unread-summary"
              style={{ fontSize: '12px', fontWeight: 600, color: 'var(--cw-link)' }}
            >
              {unreadCount} unread
            </span>
          ) : null}
        </div>
        {notices && notices.length > 0 ? (
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {onMarkAllRead && unreadCount > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={offline || busy}
                data-testid="notifications-mark-all-read"
                onClick={() => {
                  setError('');
                  setBusy(true);
                  void onMarkAllRead()
                    .catch(() => setError('Could not mark all notifications as read.'))
                    .finally(() => setBusy(false));
                }}
              >
                Mark all as read
              </Button>
            ) : null}
            {onClearRead && hasReadItems ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={offline || busy}
                data-testid="notifications-clear-read"
                onClick={() => {
                  setError('');
                  setBusy(true);
                  void onClearRead()
                    .catch(() => setError('Could not clear read notifications.'))
                    .finally(() => setBusy(false));
                }}
              >
                Clear read
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <SegmentedControl
        mode="group"
        size="sm"
        ariaLabel="Notification filter"
        value={unreadOnly ? 'unread' : 'all'}
        onChange={(next) => setUnreadOnly(next === 'unread')}
        options={[
          { id: 'all', label: 'All' },
          { id: 'unread', label: 'Unread' }
        ]}
      />

      {!visible ? (
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
          Notifications are unavailable right now.
        </p>
      ) : visible.length === 0 ? (
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
          {unreadOnly ? 'No unread notifications.' : 'No notifications.'}
        </p>
      ) : (
        <ul className="cw-notification-feed" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
          {visible.map((n) => {
            const isUnread = !n.readAt;
            return (
              <li
                key={n.id}
                data-testid={`notification-item-${n.id}`}
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--cw-radius-md)',
                  border: `1px solid ${isUnread ? 'var(--cw-link-border)' : 'var(--cw-border-subtle)'}`,
                  boxShadow: isUnread ? 'inset 3px 0 0 var(--cw-link-accent)' : undefined,
                  background: isUnread ? 'var(--cw-link-bg)' : 'var(--cw-bg-surface)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--cw-space-2)' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      if (isUnread && !offline) {
                        void onRead(n.id).catch(() => undefined);
                      }
                      onOpenTarget?.(n);
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      margin: 0,
                      textAlign: 'left',
                      color: 'var(--cw-text-primary)',
                      font: 'inherit',
                      fontWeight: isUnread ? 600 : 500,
                      cursor: onOpenTarget ? 'pointer' : 'default'
                    }}
                  >
                    {n.title}
                  </button>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    {isUnread ? (
                      <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--cw-link)' }}>
                        Unread
                      </span>
                    ) : (
                      <span style={{ fontSize: '11px', color: 'var(--cw-text-muted)' }}>Read</span>
                    )}
                    <time
                      dateTime={n.createdAt}
                      title={new Date(n.createdAt).toLocaleString()}
                      style={{ fontSize: '11px', color: 'var(--cw-text-muted)' }}
                    >
                      {formatRelativeTime(n.createdAt)}
                    </time>
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>{n.body}</p>
                {isUnread ? (
                  <div>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={offline}
                      onClick={() => {
                        setError('');
                        void onRead(n.id).catch(() =>
                          setError('Could not mark this notification as read.')
                        );
                      }}
                    >
                      Mark as read
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {error ? (
        <SemanticBanner tone="error" announce title={error} />
      ) : null}

      {onViewAll ? (
        <div style={{ borderTop: '1px solid var(--cw-border-subtle)', paddingTop: '8px' }}>
          <Button variant="ghost" size="sm" onClick={onViewAll}>
            View All Notifications
          </Button>
        </div>
      ) : null}
    </section>
  );
}
