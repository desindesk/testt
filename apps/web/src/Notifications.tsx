import React from 'react';
import { Button, EmptyState, PageHead, PopoverMenu, SegmentedControl, SemanticBanner, formatDate, formatDateTime, formatTime, noticeWords } from '@cwos/ui';
import { webApiClient } from './api/client';
import { Button as AntButton } from 'antd';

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
  return formatDate(timestamp);
}

/** Later today (in three hours), tomorrow and Monday at nine, in this person's own time. */
export function laterTimes(now = new Date()): Array<{ id: string; label: string; at: Date }> {
  const day = (offset: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 9);
  const soon = new Date(now.getTime() + 3 * 3_600_000);
  soon.setMinutes(0, 0, 0);
  return [
    ...(soon.getDate() === now.getDate() ? [{ id: 'later', label: `Remind me today at ${formatTime(soon)}`, at: soon }] : []),
    { id: 'tomorrow', label: 'Remind me tomorrow', at: day(1) },
    { id: 'monday', label: 'Remind me next Monday', at: day(((8 - now.getDay()) % 7) || 7) }
  ];
}

export function Notifications({
  notices,
  offline = false,
  onRead,
  onMarkAllRead,
  onClearRead,
  onOpenTarget,
  onRemindLater,
  onViewAll
}: {
  notices: ConsolidatedNotice[] | null;
  offline?: boolean;
  onRead: (id: string) => Promise<void>;
  onMarkAllRead?: () => Promise<void>;
  onClearRead?: () => Promise<void>;
  onOpenTarget?: (notice: ConsolidatedNotice) => void;
  /** Makes a normal Reminder that links back, at a time that has been resolved already. */
  onRemindLater?: (notice: ConsolidatedNotice, at: Date) => Promise<void>;
  onViewAll?: () => void;
}) {
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const unreadCount = notices?.filter((n) => !n.readAt).length ?? 0;
  const hasReadItems = Boolean(notices?.some((n) => Boolean(n.readAt)));
  const filtered = notices?.filter((n) => !unreadOnly || !n.readAt);
  const visible = filtered && onViewAll ? filtered.slice(0, 6) : filtered;

  const unread = unreadCount > 0
    ? <span data-testid="notifications-unread-summary" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--cw-link)' }}>{unreadCount} unread</span>
    : null;
  const tools = notices && notices.length > 0 ? (
    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
      {onMarkAllRead && unreadCount > 0 ? (
        <Button
          variant="ghost"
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
  ) : null;
  const filter = (
    <SegmentedControl
      mode="group"
      ariaLabel="Notification filter"
      value={unreadOnly ? 'unread' : 'all'}
      onChange={(next) => setUnreadOnly(next === 'unread')}
      options={[
        { id: 'all', label: 'All' },
        { id: 'unread', label: 'Unread' }
      ]}
    />
  );

  return (
    <section
      aria-label="Notification Centre"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
    >
      {onViewAll ? (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
              <h2 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>Notifications</h2>
              {unread}
            </div>
            {tools}
          </div>
          {filter}
        </>
      ) : <PageHead title="Notifications" about="notifications" note={unread} tools={tools}>{filter}</PageHead>}

      {!visible ? (
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
          Notifications are unavailable right now.
        </p>
      ) : visible.length === 0 ? (
        <EmptyState title={unreadOnly ? 'Nothing unread' : 'No notifications'} description="Tasks given to you, Meeting changes, mentions and reminders appear here." />
      ) : (
        <ul className="cw-person-list" style={{ listStyle: 'none' }}>
          {visible.map((n) => {
            const isUnread = !n.readAt;
            return (
              <li key={n.id} className="cw-person-row cw-notice-row" data-testid={`notification-item-${n.id}`}>
                <span className="cw-notice-dot" data-unread={isUnread}>{isUnread ? <span className="cw-sr-only">Unread</span> : null}</span>
                <span className="cw-person-text" style={{ gap: '2px' }}>
                  <AntButton type="text" className="cw-notice-open" style={{ fontWeight: isUnread ? 600 : 400 }} onClick={() => {
                      setError('');
                      if (isUnread && !offline) {
                        void onRead(n.id).catch(() => undefined);
                      }
                      onOpenTarget?.(n);
                    }}>
                    {n.title}
                  </AntButton>
                  <span style={{ color: 'var(--cw-text-secondary)' }}>{noticeWords(n.body)}</span>
                </span>
                <div className="cw-notice-end">
                    <time dateTime={n.createdAt} title={formatDateTime(n.createdAt)}>{formatRelativeTime(n.createdAt)}</time>
                    <PopoverMenu triggerLabel="⋯" inRow disabled={offline} ariaLabel={`Actions for ${n.title}`} items={[
                      ...(isUnread ? [{ id: 'read', label: 'Mark as read', onSelect: () => { setError(''); void onRead(n.id).catch(() => setError('Could not mark this notification as read.')); } }] : []),
                      ...(onRemindLater ? laterTimes().map((time) => ({
                        id: time.id, label: time.label, onSelect: () => {
                          setError('');
                          onRemindLater(n, time.at).then(() => (isUnread ? onRead(n.id) : undefined)).catch(() => setError('The Reminder could not be saved. Try again.'));
                        }
                      })) : [])
                    ]} />
                </div>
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
          <Button variant="ghost" onClick={onViewAll}>
            View All Notifications
          </Button>
        </div>
      ) : null}
    </section>
  );
}
