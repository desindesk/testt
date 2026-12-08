import React from 'react';
import { Button } from '@cwos/ui';
import { webApiClient } from './api/client';

type Notices = Awaited<ReturnType<typeof webApiClient.listConsolidatedNotifications>>['notifications'];
export function Notifications({ notices, onRead, onViewAll }: {
  notices: Notices | null; onRead: (id: string) => Promise<void>; onViewAll?: () => void;
}) {
  const [unread, setUnread] = React.useState(false);
  const [error, setError] = React.useState('');
  const filtered = notices?.filter(n => !unread || !n.readAt);
  return <section aria-label="Notification Centre">
    <h2>Notifications</h2>
    <Button variant="ghost" aria-pressed={!unread} onClick={() => setUnread(false)}>All</Button>
    <Button variant="ghost" aria-pressed={unread} onClick={() => setUnread(true)}>Unread</Button>
    {!filtered ? <p>Notifications are unavailable.</p> : !filtered.length ?
      <p>{unread ? 'No unread notifications.' : 'No notifications.'}</p> : <ul>
        {(onViewAll ? filtered.slice(0, 6) : filtered).map(n => <li key={n.id}>
          <strong>{n.title}</strong><p>{n.body}</p>{!n.readAt && <Button variant="ghost" onClick={() =>
            void onRead(n.id).catch(() => setError('Could not mark this notification as read.'))}>Mark as read</Button>}
        </li>)}</ul>}
    {error && <p role="status">{error}</p>}
    {onViewAll && <Button variant="ghost" onClick={onViewAll}>View All Notifications</Button>}
  </section>;
}
