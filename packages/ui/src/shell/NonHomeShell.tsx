import { anchorPanelEnd } from '../components/anchorPanel';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
import React from 'react';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { PinToggle } from '../components/PinToggle';
import {
  ArrowLeft,
  BellIcon,
  DestinationIcon,
  HelpIcon,
  More,
  PanelIcon,
  QuickAccessObjectIcon
} from '../components/Icons';
import { MenuFoldOutlined, MenuUnfoldOutlined, SearchOutlined } from '@ant-design/icons';
import { StatusPill } from '../components/InputsAndPills';
import { AskSearchComposer } from './AskSearchComposer';
import { AccountMenu, type AccountMenuProps } from './GlobalHeader';
import { PageNav, type PageNavProps } from './PageNav';
import { useShortcutHints, withShortcutHint, type WorkspaceShortcut } from '../components/workspaceShortcuts';
import { Badge, Button, Input, Layout, Menu, Tooltip, theme, type MenuProps } from 'antd';

const { Header, Sider, Content } = Layout;

export type MyWorkSection =
  | 'boards'
  | 'tasks'
  | 'schedule'
  | 'meetings';

export interface QuickAccessPinItem {
  id: string;
  targetKind: string;
  targetId: string;
  projectId: string | null;
  label: string;
  sortOrder?: number;
  status?: 'active' | 'unavailable';
  sectionScope?: string | null;
  isFolder?: boolean;
}

export interface MyWorkSidebarProps {
  open: boolean;
  activeSection: MyWorkSection | null;
  onSelectSection: (section: MyWorkSection) => void;
  quickAccessPins?: QuickAccessPinItem[];
  activePinId?: string | null;
  quickAccessRestricted?: boolean;
  onOpenQuickAccessItem?: (pin: QuickAccessPinItem) => void;
  onUnpinQuickAccessItem?: (pin: QuickAccessPinItem) => void;
  onCopyQuickAccessLink?: (pin: QuickAccessPinItem) => void;
  onReorderQuickAccess?: (orderedPinIds: string[]) => void;
  onToggleCollapse?: () => void;
  onClose?: () => void;
  mobile?: boolean;
  /** Organisation identity shown at the top-left of the sidebar. */
  orgName?: string;
  orgLogoUrl?: string | null;
  /** Opens workspace search / AI above Home. */
  onOpenSearch?: () => void;
  /** Primary navigation items in the sidebar. */
  onOpenHome?: () => void;
  homeActive?: boolean;
  /** Leads to My Work (personal files + Projects/Others). */
  onOpenWorkspace?: () => void;
  workspaceActive?: boolean;
  /** Library sits in the sidebar. Omit to hide it. */
  onOpenLibrary?: () => void;
  libraryActive?: boolean;
  /** Chat sits below Meetings and above Pin. Omit to hide it. */
  onOpenChat?: () => void;
  chatActive?: boolean;
  chatUnread?: number;
  /** Account menu pinned at the bottom of the sidebar. */
  account?: AccountMenuProps;
}

const MY_WORK_SIDEBAR_ORDER: Array<{ id: MyWorkSection; label: string }> = [
  { id: 'boards', label: 'Boards' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'meetings', label: 'Meetings' }
];

const SECTION_COMMANDS: Record<MyWorkSection, WorkspaceShortcut> = {
  boards: 'goBoards', tasks: 'goTasks', schedule: 'goSchedule', meetings: 'goMeetings'
};

const SIDEBAR_KEY = /Mac/.test(typeof navigator === 'undefined' ? '' : navigator.platform) ? '⌘\\' : 'Ctrl+\\';
const SIDEBAR_WIDTH_KEY = 'cwos-sidebar-width';
const SIDEBAR_DEFAULT = 220;
const clampSidebar = (value: number) => (value > 0 ? Math.max(180, Math.min(360, Math.round(value))) : null);

export const MyWorkSidebar: React.FC<MyWorkSidebarProps> = ({
  open,
  activeSection,
  onSelectSection,
  quickAccessPins = [],
  activePinId = null,
  quickAccessRestricted = false,
  onOpenQuickAccessItem,
  onUnpinQuickAccessItem,
  onCopyQuickAccessLink,
  onReorderQuickAccess,
  onToggleCollapse: _onToggleCollapse,
  onClose,
  mobile,
  orgName,
  orgLogoUrl,
  onOpenSearch: _onOpenSearch,
  onOpenHome,
  homeActive,
  onOpenWorkspace,
  workspaceActive,
  onOpenLibrary,
  libraryActive,
  onOpenChat,
  chatActive,
  chatUnread,
  account
}) => {
  useShortcutHints();
  const [openMenuPinId, setOpenMenuPinId] = React.useState<string | null>(null);
  const [logoFailed, setLogoFailed] = React.useState(false);
  React.useEffect(() => setLogoFailed(false), [orgLogoUrl]);
  const [dragPinId, setDragPinId] = React.useState<string | null>(null);
  const [dragOverPinId, setDragOverPinId] = React.useState<string | null>(null);
  const menuContainerRef = React.useRef<HTMLDivElement>(null);
  const drawer = React.useRef<HTMLDialogElement>(null);

  useTemporaryOverlay(Boolean(openMenuPinId), {
    contains: (path) => menuContainerRef.current !== null && path.includes(menuContainerRef.current),
    dismiss: (reason) => {
      if (reason === 'escape') menuContainerRef.current?.querySelector<HTMLElement>('[aria-haspopup="menu"]')?.focus();
      setOpenMenuPinId(null);
    }
  });

  const movePinByDelta = (pinId: string, delta: -1 | 1) => {
    if (quickAccessRestricted || !onReorderQuickAccess) return;
    const ids = quickAccessPins.map((p) => p.id);
    const idx = ids.indexOf(pinId);
    const nextIdx = idx + delta;
    if (idx < 0 || nextIdx < 0 || nextIdx >= ids.length) return;
    const next = [...ids];
    const [moved] = next.splice(idx, 1);
    if (moved !== undefined) {
      next.splice(nextIdx, 0, moved);
      onReorderQuickAccess(next);
    }
  };

  const handleDropOnPin = (targetPinId: string) => {
    if (quickAccessRestricted || !onReorderQuickAccess || !dragPinId || dragPinId === targetPinId) {
      setDragPinId(null);
      setDragOverPinId(null);
      return;
    }
    const ids = quickAccessPins.map((p) => p.id);
    const fromIdx = ids.indexOf(dragPinId);
    const toIdx = ids.indexOf(targetPinId);
    if (fromIdx >= 0 && toIdx >= 0) {
      const next = [...ids];
      const [moved] = next.splice(fromIdx, 1);
      if (moved !== undefined) {
        next.splice(toIdx, 0, moved);
        onReorderQuickAccess(next);
      }
    }
    setDragPinId(null);
    setDragOverPinId(null);
  };

  React.useEffect(() => {
    const dialog = drawer.current;
    if (!dialog) return;
    if (mobile && open) {
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
    return () => {
      if (dialog.open) {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      }
    };
  }, [open, mobile]);

  // Width suits this screen, so it stays on this device.
  const [width, setWidth] = React.useState<number | null>(() => {
    try { return clampSidebar(Number(localStorage.getItem(SIDEBAR_WIDTH_KEY))); } catch { return null; }
  });
  const changeWidth = (next: number | null) => {
    setWidth(next);
    try {
      if (next === null) localStorage.removeItem(SIDEBAR_WIDTH_KEY);
      else localStorage.setItem(SIDEBAR_WIDTH_KEY, String(next));
    } catch { /* optional preference */ }
  };

  /** Closed on a computer, the sidebar collapses to Ant Design's 80px icon rail. */
  const rail = !mobile && !open;
  const orgTitle = (orgName ?? '').trim() || 'Creative Work OS';
  const orgInitial = orgTitle.slice(0, 1).toUpperCase();

  const selectedMenuKeys: string[] = [];
  if (homeActive) selectedMenuKeys.push('home');
  else if (workspaceActive) selectedMenuKeys.push('workspace');
  else if (libraryActive) selectedMenuKeys.push('library');
  else if (activeSection) selectedMenuKeys.push(activeSection);
  else if (chatActive) selectedMenuKeys.push('chat');

  const menuItems: MenuProps['items'] = [];
  if (onOpenHome) {
    menuItems.push({
      key: 'home',
      icon: <DestinationIcon kind="home" size={16} />,
      label: <span data-testid="sidebar-home">Home</span>,
      title: withShortcutHint('Home', 'goHome'),
      onClick: onOpenHome
    });
  }
  if (onOpenWorkspace) {
    menuItems.push({
      key: 'workspace',
      icon: <DestinationIcon kind="my_work" size={16} />,
      label: <span data-testid="sidebar-workspace">My Work</span>,
      title: withShortcutHint('My Work', 'goMyWork'),
      onClick: onOpenWorkspace
    });
  }
  if (onOpenLibrary) {
    menuItems.push({
      key: 'library',
      icon: <DestinationIcon kind="library" size={16} />,
      label: <span data-testid="sidebar-library">Library</span>,
      title: withShortcutHint('Library', 'goLibrary'),
      onClick: onOpenLibrary
    });
  }
  for (const item of MY_WORK_SIDEBAR_ORDER) {
    menuItems.push({
      key: item.id,
      icon: <DestinationIcon kind={item.id} size={16} />,
      label: <span data-testid={`sidebar-${item.id}`}>{item.label}</span>,
      title: withShortcutHint(item.label, SECTION_COMMANDS[item.id]),
      onClick: () => {
        onSelectSection(item.id);
        if (mobile) onClose?.();
      }
    });
  }
  if (onOpenChat) {
    menuItems.push({
      key: 'chat',
      icon: (
        <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
          <DestinationIcon kind="chat" size={16} />
          {rail && chatUnread ? (
            <Badge dot status="processing" style={{ position: 'absolute', top: -2, right: -4 }} />
          ) : null}
        </span>
      ),
      label: (
        <span data-testid="sidebar-chat" style={{ display: 'inline-flex', alignItems: 'center', width: '100%', gap: '8px' }}>
          <span>Chat</span>
          {!rail && chatUnread ? (
            <Badge count={chatUnread} overflowCount={99} size="small" className="cw-sidebar-badge" data-testid="chat-unread-badge" />
          ) : null}
        </span>
      ),
      title: withShortcutHint('Chat', 'goChat'),
      onClick: onOpenChat
    });
  }

  const brandBlock = (() => {
    const brandContent = (
      <>
        {orgLogoUrl && !logoFailed ? (
          <img src={orgLogoUrl} alt="" data-testid="global-org-logo" className="cw-org-logo" onError={() => setLogoFailed(true)} />
        ) : rail ? (
          <span className="cw-sider-logo-monogram" aria-hidden="true">{orgInitial}</span>
        ) : null}
        {rail ? null : <span data-testid="global-org-name" className="cw-sider-logo-name" title={orgTitle}>{orgTitle}</span>}
      </>
    );
    const trigger = onOpenHome ? (
      <button
        type="button"
        data-testid="global-org-identity"
        className="cw-sider-logo"
        aria-label={`${orgTitle}, Home`}
        title={rail ? undefined : withShortcutHint('Home', 'goHome')}
        onClick={onOpenHome}
      >
        {brandContent}
      </button>
    ) : (
      <div data-testid="global-org-identity" className="cw-sider-logo">{brandContent}</div>
    );
    return rail ? <Tooltip title={orgTitle} placement="right">{trigger}</Tooltip> : trigger;
  })();

  const siderInner = (
    <>
      {!mobile && open ? (
        <div className="cw-sidebar-resize" role="separator" aria-orientation="vertical" aria-label="Sidebar width" tabIndex={0}
          aria-valuemin={180} aria-valuemax={360} aria-valuenow={width ?? SIDEBAR_DEFAULT} title="Drag to resize. Double-click to reset."
          onDoubleClick={() => changeWidth(null)}
          onKeyDown={(event) => {
            const step = event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0;
            if (!step) return;
            event.preventDefault();
            changeWidth(clampSidebar((width ?? SIDEBAR_DEFAULT) + step));
          }}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            const handle = event.currentTarget;
            const left = handle.parentElement!.getBoundingClientRect().left;
            let latest = width;
            handle.setPointerCapture(event.pointerId);
            const move = (e: PointerEvent) => { latest = clampSidebar(e.clientX - left); setWidth(latest); };
            const stop = () => {
              handle.removeEventListener('pointermove', move);
              handle.removeEventListener('pointerup', stop);
              handle.removeEventListener('pointercancel', stop);
              changeWidth(latest);
            };
            handle.addEventListener('pointermove', move);
            handle.addEventListener('pointerup', stop);
            handle.addEventListener('pointercancel', stop);
          }} />
      ) : null}

      <div className="cw-sider-top">
        {brandBlock}
        {mobile ? (
          <Button type="text" className="cw-sider-close-btn" aria-label="Close navigation" onClick={onClose}>
            <PanelIcon size={16} />
          </Button>
        ) : null}
      </div>

      <div className="cw-sidebar-scroll">
        <Menu
          theme="light"
          mode="inline"
          className="cw-sider-menu"
          selectedKeys={selectedMenuKeys}
          items={menuItems}
        />

    {/* Conditional Sidebar Pin section (Product §5.1, UX §27): rendered ONLY when >= 1 pin exists */}
    {quickAccessPins.length > 0 ? (
    <section
      aria-label="Pin"
      data-testid="sidebar-pin-section"
      ref={menuContainerRef}
      style={{
        marginTop: '14px',
        padding: '12px 12px 0',
        borderTop: '1px solid var(--cw-border-subtle)'
      }}
    >
      {/* What someone pinned is always there. It cannot be folded away (owner, 2026-12-25). */}
      {rail ? null : <h2 className="cw-sidebar-heading" data-testid="pin-section-heading">Pin</h2>}

          <div
            role="list"
            aria-label="Pin"
            data-testid="pin-section-list"
            style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '4px' }}
          >
            {quickAccessPins.map((pin, idx) => {
              const menuOpen = openMenuPinId === pin.id;
              const isPinActive = activePinId === pin.id;
              const canReorder = !quickAccessRestricted && quickAccessPins.length > 1 && Boolean(onReorderQuickAccess);
              return (
                <div
                  key={pin.id}
                  role="listitem"
                  className="cw-qa-row"
                  data-testid={`quick-access-item-${pin.targetId}`}
                  data-pin-id={pin.id}
                  data-active={isPinActive ? 'true' : 'false'}
                  data-drag-over={dragOverPinId === pin.id ? 'true' : 'false'}
                  draggable={canReorder}
                  onDragStart={(e) => {
                    if (!canReorder) return;
                    setDragPinId(pin.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', pin.id);
                  }}
                  onDragOver={(e) => {
                    if (!canReorder || !dragPinId || dragPinId === pin.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setDragOverPinId(pin.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverPinId === pin.id) setDragOverPinId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropOnPin(pin.id);
                  }}
                  onDragEnd={() => {
                    setDragPinId(null);
                    setDragOverPinId(null);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setOpenMenuPinId(pin.id);
                  }}
                >
                  <Button type="text" title={pin.label} aria-label={rail ? pin.label : undefined} className="cw-sidebar-pin-btn" aria-current={isPinActive ? 'page' : undefined} onClick={() => {
                      onOpenQuickAccessItem?.(pin);
                      if (mobile) onClose?.();
                    }} onKeyDown={(e) => {
                      if (e.altKey && e.key === 'ArrowUp') {
                        e.preventDefault();
                        movePinByDelta(pin.id, -1);
                      } else if (e.altKey && e.key === 'ArrowDown') {
                        e.preventDefault();
                        movePinByDelta(pin.id, 1);
                      }
                    }}>
                    <span aria-hidden="true" className="cw-sidebar-nav-icon">
                      <QuickAccessObjectIcon
                        targetKind={pin.targetKind}
                        isFolder={pin.isFolder}
                        size={14}
                      />
                    </span>
                    {rail ? null : (
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          flex: 1,
                          minWidth: 0
                        }}
                      >
                        {pin.label}
                      </span>
                    )}
                  </Button>

                  <div className="cw-sidebar-qa-actions">
                    <Button type="text" className="cw-qa-more" aria-label={`More actions for ${pin.label}`} aria-haspopup="menu" aria-expanded={menuOpen} data-testid={`quick-access-menu-btn-${pin.targetId}`} onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuPinId((prev) => (prev === pin.id ? null : pin.id));
                      }} style={{ flexShrink: 0 }}>
                      <More size={14} />
                    </Button>
                    <PinToggle
                      pinned
                      visibility="always"
                      size={14}
                      disabled={quickAccessRestricted}
                      itemLabel={pin.label}
                      testId={`quick-access-unpin-btn-${pin.targetId}`}
                      onToggle={() => {
                        if (!quickAccessRestricted) onUnpinQuickAccessItem?.(pin);
                      }}
                    />
                  </div>

                  {menuOpen ? (
                    <div
                      ref={anchorPanelEnd}
                      role="menu"
                      aria-label={`Pin actions for ${pin.label}`}
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: 'calc(100% + 2px)',
                        minWidth: '172px',
                        background: 'var(--cw-bg-surface)',
                        border: '1px solid var(--cw-border-strong)',
                        borderRadius: 'var(--cw-radius-md)',
                        boxShadow: 'var(--cw-shadow-md)',
                        padding: '4px',
                        zIndex: 40
                      }}
                    >
                      {canReorder && idx > 0 ? (
                        <button
                          type="button"
                          role="menuitem"
                          className="cw-menu-item"
                          onClick={() => {
                            setOpenMenuPinId(null);
                            movePinByDelta(pin.id, -1);
                          }}
                          style={{
                            display: 'block',
                            width: '100%',
                            textAlign: 'left',
                            padding: '6px 10px',
                            border: 'none',
                            borderRadius: 'var(--cw-radius-sm)',
                            background: 'transparent',
                            color: 'var(--cw-text-primary)',
                            font: 'inherit',
                            fontSize: '13px',
                            cursor: 'pointer'
                          }}
                        >
                          Move up
                        </button>
                      ) : null}
                      {canReorder && idx < quickAccessPins.length - 1 ? (
                        <button
                          type="button"
                          role="menuitem"
                          className="cw-menu-item"
                          onClick={() => {
                            setOpenMenuPinId(null);
                            movePinByDelta(pin.id, 1);
                          }}
                          style={{
                            display: 'block',
                            width: '100%',
                            textAlign: 'left',
                            padding: '6px 10px',
                            border: 'none',
                            borderRadius: 'var(--cw-radius-sm)',
                            background: 'transparent',
                            color: 'var(--cw-text-primary)',
                            font: 'inherit',
                            fontSize: '13px',
                            cursor: 'pointer'
                          }}
                        >
                          Move down
                        </button>
                      ) : null}
                      {onCopyQuickAccessLink ? (
                        <button
                          type="button"
                          role="menuitem"
                          className="cw-menu-item"
                          onClick={() => {
                            setOpenMenuPinId(null);
                            onCopyQuickAccessLink(pin);
                          }}
                          style={{
                            display: 'block',
                            width: '100%',
                            textAlign: 'left',
                            padding: '6px 10px',
                            border: 'none',
                            borderRadius: 'var(--cw-radius-sm)',
                            background: 'transparent',
                            color: 'var(--cw-text-primary)',
                            font: 'inherit',
                            fontSize: '13px',
                            cursor: 'pointer'
                          }}
                        >
                          Copy Link
                        </button>
                      ) : null}
                      <button
                        type="button"
                        role="menuitem"
                        className="cw-menu-item"
                        disabled={quickAccessRestricted}
                        onClick={() => {
                          setOpenMenuPinId(null);
                          if (!quickAccessRestricted) onUnpinQuickAccessItem?.(pin);
                        }}
                        style={{
                          display: 'block',
                          width: '100%',
                          textAlign: 'left',
                          padding: '6px 10px',
                          border: 'none',
                          borderRadius: 'var(--cw-radius-sm)',
                          background: 'transparent',
                          color: quickAccessRestricted ? 'var(--cw-text-muted)' : 'var(--cw-text-primary)',
                          font: 'inherit',
                          fontSize: '13px',
                          cursor: quickAccessRestricted ? 'not-allowed' : 'pointer'
                        }}
                      >
                        Unpin
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
    </section>
    ) : null}
      </div>

      {account ? (
        <div className="cw-sidebar-footer" data-testid="sidebar-account-footer">
          <AccountMenu {...account} align="start" inSidebar />
        </div>
      ) : null}
    </>
  );

  if (mobile) {
    return (
      <dialog
        className="cw-drawer"
        ref={drawer}
        aria-label="Personal navigation"
        onCancel={onClose}
        onClick={(e) => { if (e.target === drawer.current) onClose?.(); }}
      >
        <aside className="cw-antd-sider cw-antd-sider--mobile" data-open={open ? 'true' : 'false'} aria-hidden={!open ? true : undefined} aria-label="Workspace sidebar">
          {siderInner}
        </aside>
      </dialog>
    );
  }

  return (
    <Sider
      trigger={null}
      collapsible
      collapsed={!open}
      width={width ?? SIDEBAR_DEFAULT}
      collapsedWidth={80}
      theme="light"
      className="cw-antd-sider"
      data-open={open ? 'true' : 'false'}
      aria-label="Workspace sidebar"
    >
      {siderInner}
    </Sider>
  );
};

export interface SettingsMenuProps {
  title: string;
  /** Where the person was before. */
  backLabel: string;
  onBack: () => void;
  groups: Array<{ label?: string; items: Array<{ id: string; label: string; active: boolean; onSelect: () => void }> }>;
  orgName?: string;
  orgLogoUrl?: string | null;
  onOpenHome?: () => void;
  account?: AccountMenuProps;
}

/** Settings, Profile and Help have their own menu instead of the Workspace sidebar (UX-114). */
const SettingsMenu: React.FC<SettingsMenuProps & { collapsed?: boolean; mobile?: boolean }> = ({
  title, backLabel, onBack, groups, orgName, orgLogoUrl, onOpenHome, account, collapsed = false, mobile = false
}) => {
  const nav = React.useRef<HTMLElement>(null);
  const [logoFailed, setLogoFailed] = React.useState(false);
  React.useEffect(() => setLogoFailed(false), [orgLogoUrl]);
  const open = groups.flatMap((group) => group.items).find((item) => item.active)?.id;
  // On a phone the menu is one row that scrolls sideways, so the open page is brought into view.
  React.useEffect(() => { nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [open]);
  const name = (orgName ?? '').trim() || 'Creative Work OS';
  const orgInitial = name.slice(0, 1).toUpperCase();

  if (mobile) {
    return (
      <aside className="cw-sidebar cw-settings-menu" data-open="true" aria-label={`${title} menu`}>
        <Button type="text" className="cw-sidebar-nav-btn" data-testid="settings-back" onClick={onBack}><ArrowLeft size={14} /><span>{backLabel}</span></Button>
        <nav ref={nav} aria-label={title}>
          {groups.map((group, index) => (
            <div key={group.label ?? index}>
              {group.label ? <h2 className="cw-sidebar-heading">{group.label}</h2> : null}
              {group.items.map((item) => (
                <Button key={item.id} type="text" className="cw-sidebar-nav-btn" data-testid={`settings-${item.id}`} aria-current={item.active ? 'page' : undefined} onClick={item.onSelect}>{item.label}</Button>
              ))}
            </div>
          ))}
        </nav>
      </aside>
    );
  }

  const settingsMenuItems: MenuProps['items'] = groups.map((group, idx) => ({
    type: 'group' as const,
    key: group.label ?? `group-${idx}`,
    label: collapsed ? null : group.label,
    children: group.items.map((item) => ({
      key: item.id,
      label: <span data-testid={`settings-${item.id}`}>{item.label}</span>,
      onClick: item.onSelect
    }))
  }));

  return (
    <Sider
      trigger={null}
      collapsible
      collapsed={collapsed}
      width={SIDEBAR_DEFAULT}
      collapsedWidth={80}
      theme="light"
      className="cw-antd-sider"
      data-open={collapsed ? 'false' : 'true'}
      aria-label={`${title} menu`}
    >
      <div className="cw-sider-top">
        {onOpenHome ? (
          <button type="button" data-testid="global-org-identity" className="cw-sider-logo" aria-label={`${name}, Home`} title={withShortcutHint('Home', 'goHome')} onClick={onOpenHome}>
            {orgLogoUrl && !logoFailed ? <img src={orgLogoUrl} alt="" data-testid="global-org-logo" className="cw-org-logo" onError={() => setLogoFailed(true)} /> : collapsed ? <span className="cw-sider-logo-monogram">{orgInitial}</span> : null}
            {collapsed ? null : <span data-testid="global-org-name" className="cw-sider-logo-name" title={name}>{name}</span>}
          </button>
        ) : (
          <div data-testid="global-org-identity" className="cw-sider-logo">
            {orgLogoUrl && !logoFailed ? <img src={orgLogoUrl} alt="" data-testid="global-org-logo" className="cw-org-logo" onError={() => setLogoFailed(true)} /> : collapsed ? <span className="cw-sider-logo-monogram">{orgInitial}</span> : null}
            {collapsed ? null : <span data-testid="global-org-name" className="cw-sider-logo-name" title={name}>{name}</span>}
          </div>
        )}
      </div>
      <div className="cw-sidebar-scroll">
        <button type="button" className="cw-sider-back-btn" data-testid="settings-back" onClick={onBack} style={collapsed ? { width: 44, marginInline: 'auto', paddingInline: 0, justifyContent: 'center' } : undefined}>
          <ArrowLeft size={14} />
          {collapsed ? null : <span className="cw-sidebar-search-label">{backLabel}</span>}
        </button>
        <Menu
          theme="light"
          mode="inline"
          className="cw-sider-menu"
          selectedKeys={open ? [open] : []}
          items={settingsMenuItems}
        />
      </div>
      {account ? (
        <div className="cw-sidebar-footer" data-testid="sidebar-account-footer">
          <AccountMenu {...account} align="start" inSidebar />
        </div>
      ) : null}
    </Sider>
  );
};

export interface HeaderSearchProps {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  testId?: string;
}

export interface NonHomeShellProps {
  /** Back, Up and the path, at the head of every page. */
  pageNav?: PageNavProps;
  /** Optional Ant Design search input rendered in the header beside Back/Forward. */
  headerSearch?: HeaderSearchProps | null;
  /** Set on settings pages. The Workspace sidebar is then not shown. */
  settingsMenu?: SettingsMenuProps | null;
  sidebarOpen: boolean;
  mobile?: boolean;
  /** The content fills the area and scrolls inside itself, as Chat does. */
  fill?: boolean;
  /** Hides the top-right utility bar (e.g. on Chat). */
  hideTopBar?: boolean;
  onToggleSidebar: () => void;
  onCloseSidebar?: () => void;
  activeSidebarSection: MyWorkSection | null;
  onSelectSidebarSection: (section: MyWorkSection) => void;
  quickAccessPins?: QuickAccessPinItem[];
  activePinId?: string | null;
  onOpenQuickAccessItem?: (pin: QuickAccessPinItem) => void;
  onUnpinQuickAccessItem?: (pin: QuickAccessPinItem) => void;
  onCopyQuickAccessLink?: (pin: QuickAccessPinItem) => void;
  onReorderQuickAccess?: (orderedPinIds: string[]) => void;
  orgLifecycle: OrganisationLifecycle;
  role: OrganisationRole;
  onReviewSubscription?: () => void;
  orgName?: string;
  orgLogoUrl?: string | null;
  onOpenSearch?: () => void;
  isOffline?: boolean;
  unreadNotificationsCount?: number;
  notificationsOpen?: boolean;
  onOpenNotifications?: () => void;
  onOpenPageHelp?: () => void;
  onOpenHome?: () => void;
  homeActive?: boolean;
  onOpenWorkspace?: () => void;
  workspaceActive?: boolean;
  onOpenLibrary?: () => void;
  libraryActive?: boolean;
  onOpenChat?: () => void;
  chatActive?: boolean;
  chatUnread?: number;
  account?: AccountMenuProps;
  isHome?: boolean;
  /** Shows a field for questions under the page, where there is no AI & Search window. */
  onSubmitAskSearch?: (query: string) => void;
  children: React.ReactNode;
}

export const NonHomeShell: React.FC<NonHomeShellProps> = ({
  pageNav, headerSearch, settingsMenu, sidebarOpen, mobile, fill, hideTopBar = false,
  onToggleSidebar,
  onCloseSidebar,
  activeSidebarSection,
  onSelectSidebarSection,
  quickAccessPins,
  activePinId,
  onOpenQuickAccessItem,
  onUnpinQuickAccessItem,
  onCopyQuickAccessLink,
  onReorderQuickAccess,
  orgLifecycle,
  role,
  onReviewSubscription,
  orgName,
  orgLogoUrl,
  onOpenSearch,
  isOffline = false,
  unreadNotificationsCount = 0,
  notificationsOpen = false,
  onOpenNotifications,
  onOpenPageHelp,
  onOpenHome,
  homeActive,
  onOpenWorkspace,
  workspaceActive,
  onOpenLibrary,
  libraryActive,
  onOpenChat,
  chatActive,
  chatUnread,
  account,
  isHome = false,
  onSubmitAskSearch,
  children
}) => {
  const isAdminOrOwner = role === 'admin' || role === 'owner';
  const badgeText = unreadNotificationsCount > 99 ? '99+' : String(unreadNotificationsCount);
  const showTopActions = !hideTopBar && Boolean(isOffline || onOpenPageHelp || onOpenNotifications);
  const {
    token: { colorBgContainer, borderRadiusLG }
  } = theme.useToken();

  return (
    <Layout className="cw-nonhome-body" hasSider>
      {settingsMenu && !mobile ? (
        <SettingsMenu
          {...settingsMenu}
          collapsed={!sidebarOpen}
          orgName={orgName}
          orgLogoUrl={orgLogoUrl}
          onOpenHome={onOpenHome}
          account={account}
        />
      ) : (
        <MyWorkSidebar
          open={sidebarOpen}
          mobile={mobile}
          orgName={orgName}
          orgLogoUrl={orgLogoUrl}
          onOpenSearch={onOpenSearch}
          onToggleCollapse={onToggleSidebar}
          onClose={onCloseSidebar ?? (() => {
            if (sidebarOpen) onToggleSidebar();
          })}
          activeSection={activeSidebarSection}
          onSelectSection={onSelectSidebarSection}
          quickAccessPins={quickAccessPins}
          activePinId={activePinId}
          quickAccessRestricted={orgLifecycle === 'restricted'}
          onOpenQuickAccessItem={onOpenQuickAccessItem}
          onUnpinQuickAccessItem={onUnpinQuickAccessItem}
          onCopyQuickAccessLink={onCopyQuickAccessLink}
          onReorderQuickAccess={onReorderQuickAccess}
          onOpenHome={onOpenHome}
          homeActive={homeActive}
          onOpenWorkspace={onOpenWorkspace}
          workspaceActive={workspaceActive}
          onOpenLibrary={onOpenLibrary}
          libraryActive={libraryActive}
          onOpenChat={onOpenChat}
          chatActive={chatActive}
          chatUnread={chatUnread}
          account={account}
        />
      )}

      <Layout
        className={`cw-main-workspace cw-antd-main-layout${isHome ? ' cw-main-workspace--home' : ''}${fill ? ' cw-main-workspace--fill' : ''}`}
        data-sidebar-open={sidebarOpen ? 'true' : 'false'}
      >
        {isHome ? (
          children
        ) : (
          <>
            {!hideTopBar || mobile ? (
              <Header
                className="cw-antd-header"
                style={{
                  padding: '0 16px 0 0',
                  background: colorBgContainer,
                  height: 64,
                  lineHeight: 'normal',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  position: 'sticky',
                  top: 0,
                  zIndex: 20
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                  <Tooltip title={`${sidebarOpen ? 'Collapse' : 'Expand'} sidebar (${SIDEBAR_KEY})`}>
                    <Button
                      type="text"
                      data-testid={sidebarOpen ? 'sidebar-collapse-btn' : 'sidebar-expand-btn'}
                      aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
                      aria-expanded={sidebarOpen}
                      icon={sidebarOpen ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
                      onClick={onToggleSidebar}
                      style={{
                        fontSize: '16px',
                        width: 64,
                        height: 64,
                        borderRadius: 0,
                        flexShrink: 0
                      }}
                    />
                  </Tooltip>
                  {!hideTopBar && pageNav ? <PageNav {...pageNav} /> : null}
                  {!hideTopBar && headerSearch ? (
                    <Input
                      allowClear
                      className="cw-header-search"
                      prefix={<SearchOutlined style={{ color: 'var(--cw-text-muted)' }} />}
                      placeholder={headerSearch.placeholder}
                      aria-label={headerSearch.placeholder}
                      value={headerSearch.value}
                      onChange={(e) => headerSearch.onChange(e.target.value)}
                      data-testid={headerSearch.testId ?? 'header-search'}
                    />
                  ) : null}
                </div>

                {showTopActions ? (
                  <div className="cw-top-actions">
                    {isOffline ? (
                      <div data-testid="global-offline-indicator">
                        <Tooltip title="You see what this device loaded last. Changes to Tasks, Notes and file details are sent when you are connected again."><StatusPill tone="warning">Offline</StatusPill></Tooltip>
                      </div>
                    ) : null}
                    {onOpenPageHelp ? (
                      <Tooltip title="Help for this page">
                        <Button type="text" data-testid="page-help" aria-label="Help for this page" onClick={onOpenPageHelp} style={{ width: 34 }}><HelpIcon size={17} /></Button>
                      </Tooltip>
                    ) : null}
                    {onOpenNotifications ? (
                      <Tooltip title={notificationsOpen ? null : withShortcutHint('Notifications', 'openNotifications')}>
                        <Button type="text" data-testid="global-notifications-button" aria-haspopup="dialog" aria-expanded={notificationsOpen} aria-label={
                            unreadNotificationsCount > 0
                              ? `Notifications (${badgeText} unread)`
                              : 'Notifications'
                          } onClick={onOpenNotifications} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '34px' }}>
                          <Badge count={unreadNotificationsCount} overflowCount={99} size="small" data-testid={unreadNotificationsCount > 0 ? 'global-notifications-badge' : undefined}>
                            <BellIcon size={18} />
                          </Badge>
                        </Button>
                      </Tooltip>
                    ) : null}
                  </div>
                ) : null}
              </Header>
            ) : null}

            <Content
              className={fill ? 'cw-antd-content cw-antd-content--fill' : 'cw-antd-content'}
              style={fill ? {
                margin: hideTopBar ? 0 : '16px',
                padding: 0,
                minHeight: 0,
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                background: colorBgContainer,
                borderRadius: hideTopBar ? 0 : borderRadiusLG
              } : {
                margin: '24px 16px',
                padding: 24,
                minHeight: 280,
                background: colorBgContainer,
                borderRadius: borderRadiusLG
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', ...(fill ? { flex: 1, minHeight: 0 } : {}) }}>
                {orgLifecycle === 'restricted' ? (
                  <div data-testid="restricted-nonhome-banner">
                    <SemanticBanner
                      tone="advisory"
                      announce
                      title="This organisation is read-only. You can still view and search existing work."
                      action={
                        isAdminOrOwner && onReviewSubscription ? (
                          <Button type="text" onClick={onReviewSubscription}>
                            Review subscription
                          </Button>
                        ) : undefined
                      }
                    />
                  </div>
                ) : null}

                {settingsMenu && mobile ? <SettingsMenu {...settingsMenu} mobile orgName={orgName} orgLogoUrl={orgLogoUrl} onOpenHome={onOpenHome} /> : null}
                {children}
              </div>

              {onSubmitAskSearch && !isHome ? <div className="cw-bottom-composer-bar"><AskSearchComposer variant="bottom" onSubmit={onSubmitAskSearch} /></div> : null}
            </Content>
          </>
        )}
      </Layout>
    </Layout>
  );
};
