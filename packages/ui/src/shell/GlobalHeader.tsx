import React from 'react';
import { Badge, Button, Input, Layout, theme, Tooltip } from 'antd';
import { ArrowLeft, ArrowRight, BellIcon, HelpIcon, MenuFoldIcon, MenuUnfoldIcon, RefreshIcon, SearchIcon } from '../components/Icons';
import { StatusPill } from '../components/InputsAndPills';
import { useShortcutHints, withShortcutHint } from '../components/workspaceShortcuts';
import { useHeaderSearch } from './headerSearch';

export interface GlobalHeaderProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  /** To what was open before. */
  onBack?: () => void;
  /** Where Back leads when there is nothing before this page. */
  backTitle?: string;
  /** Missing when there is nothing to go forward to. */
  onForward?: () => void;
  /** Refreshes the current view. */
  onRefresh?: () => void | Promise<unknown>;
  /** Searches everything. Used where the open page has no search of its own. */
  onSearch: (query: string) => void;
  isOffline: boolean;
  unreadNotificationsCount: number;
  notificationsOpen?: boolean;
  onOpenNotifications: () => void;
  /** Help for the page that is open. */
  onOpenPageHelp?: () => void;
}

const MAC = /Mac/.test(typeof navigator === 'undefined' ? '' : navigator.platform);
const SIDEBAR_KEY = MAC ? '⌘\\' : 'Ctrl+\\';

/** One field: it filters the open list, or searches everything where there is no list. */
const HeaderSearchField: React.FC<{ onSearch: (query: string) => void }> = ({ onSearch }) => {
  const page = useHeaderSearch();
  const [text, setText] = React.useState(page?.value ?? '');
  React.useEffect(() => setText(page?.value ?? ''), [page?.value, page?.testId]);
  const change = (next: string) => { setText(next); page?.onChange(next); };
  const label = page?.label ?? 'Search everything';
  return (
    <div role="search" className="cw-header-search">
      <Input id="cw-header-search" type="search" allowClear prefix={<SearchIcon size={14} />} aria-label={label} placeholder={label} data-testid={page?.testId ?? 'header-search'} value={text} maxLength={400}
        onChange={(event) => change(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Escape' && text) { event.stopPropagation(); change(''); } }}
        onPressEnter={(event) => { if (page || event.nativeEvent.isComposing || !text.trim()) return; onSearch(text.trim()); setText(''); }} />
    </div>
  );
};

/** The row above every page: the sidebar, Back and Forward, search, Help and notifications. Names and places are in the sidebar. */
export const GlobalHeader: React.FC<GlobalHeaderProps> = ({
  sidebarOpen, onToggleSidebar, onBack, backTitle, onForward, onRefresh, onSearch, isOffline, unreadNotificationsCount, notificationsOpen = false, onOpenNotifications, onOpenPageHelp
}) => {
  useShortcutHints();
  const { token } = theme.useToken();
  const [refreshing, setRefreshing] = React.useState(false);
  const badgeText = unreadNotificationsCount > 99 ? '99+' : String(unreadNotificationsCount);
  const handleRefresh = async () => {
    if (refreshing || isOffline) return;
    if (!onRefresh) {
      window.location.reload();
      return;
    }
    setRefreshing(true);
    const started = Date.now();
    try {
      await Promise.resolve(onRefresh());
    } finally {
      const elapsed = Date.now() - started;
      const wait = Math.max(0, 420 - elapsed);
      window.setTimeout(() => setRefreshing(false), wait);
    }
  };
  return (
    <Layout.Header className="cw-shell-header" style={{ height: 64, padding: 0, background: token.colorBgContainer }}>
      {refreshing ? <div className="cw-header-refresh-bar" role="progressbar" aria-label="Refreshing" /> : null}
      <Tooltip placement="bottomLeft" title={`${sidebarOpen ? 'Hide the names in the' : 'Show the whole'} sidebar (${SIDEBAR_KEY})`}>
        <Button type="text" className="cw-header-trigger" data-testid="sidebar-toggle" aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'} aria-expanded={sidebarOpen}
          icon={sidebarOpen ? <MenuFoldIcon size={16} /> : <MenuUnfoldIcon size={16} />} onClick={onToggleSidebar} style={{ fontSize: 16, width: 64, height: 64 }} />
      </Tooltip>
      <div className="cw-header-steps">
        <Button type="text" data-testid="page-back" aria-label="Back" title={backTitle ?? `Back (${MAC ? 'Cmd+[' : 'Alt+Left'})`} disabled={!onBack} icon={<ArrowLeft size={16} />} onClick={onBack} />
        <Button type="text" data-testid="page-forward" aria-label="Forward" title={`Forward (${MAC ? 'Cmd+]' : 'Alt+Right'})`} disabled={!onForward} icon={<ArrowRight size={16} />} onClick={onForward} />
        <Tooltip title={refreshing ? 'Refreshing…' : 'Refresh'}>
          <Button type="text" data-testid="page-refresh" className={refreshing ? 'cw-refresh-btn--spinning' : undefined} aria-label="Refresh" aria-busy={refreshing || undefined} disabled={isOffline} icon={<RefreshIcon size={15} />} onClick={() => { void handleRefresh(); }} />
        </Tooltip>
      </div>
      <HeaderSearchField onSearch={onSearch} />
      <div className="cw-header-right">
        {isOffline ? (
          <div data-testid="global-offline-indicator">
            <Tooltip title="You see what this device loaded last. Changes to Tasks, Notes and file details are sent when you are connected again."><StatusPill tone="warning">Offline</StatusPill></Tooltip>
          </div>
        ) : null}
        {onOpenPageHelp ? (
          <Tooltip title="Help for this page"><Button type="text" data-testid="page-help" aria-label="Help for this page" icon={<HelpIcon size={17} />} onClick={onOpenPageHelp} /></Tooltip>
        ) : null}
        <Tooltip title={notificationsOpen ? null : withShortcutHint('Notifications', 'openNotifications')}>
          <Button type="text" data-testid="global-notifications-button" aria-haspopup="dialog" aria-expanded={notificationsOpen} aria-label={unreadNotificationsCount > 0 ? `Notifications (${badgeText} unread)` : 'Notifications'} onClick={onOpenNotifications}
            icon={<Badge count={unreadNotificationsCount} overflowCount={99} size="small" data-testid={unreadNotificationsCount > 0 ? 'global-notifications-badge' : undefined}><BellIcon size={18} /></Badge>} />
        </Tooltip>
      </div>
    </Layout.Header>
  );
};
