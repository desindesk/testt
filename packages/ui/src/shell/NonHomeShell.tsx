import { anchorPanelEnd } from '../components/anchorPanel';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
import React from 'react';
import { Badge, Button, Layout, Menu, theme, type MenuProps } from 'antd';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { PinToggle } from '../components/PinToggle';
import {
  ArrowLeft,
  DestinationIcon,
  CloseIcon,
  QuickAccessObjectIcon
} from '../components/Icons';
import { AskSearchComposer } from './AskSearchComposer';
import type { PageNavProps } from './PageNav';
import { useShortcutHints, withShortcutHint } from '../components/workspaceShortcuts';
import { GlobalHeader, type GlobalHeaderProps } from './GlobalHeader';
import { ProfileMenu, type ProfileMenuProps } from './ProfileMenu';
import { ContextMenu, isEditableContextTarget, triggerUniversalRefresh } from '../components/Overlays';
import { PageTransition, type PageTransitionDirection } from '../motion/motionPrimitives';

export type MyWorkSection =
  | 'boards'
  | 'tasks'
  | 'schedule'
  | 'meetings';

/** The places of the sidebar. People, Contacts and Organisation Settings are reached from Home and the account menu. */
export type SidebarDestination = 'home' | 'my_work' | 'library' | MyWorkSection | 'chat';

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
  active: SidebarDestination | null;
  onNavigate: (destination: SidebarDestination) => void;
  quickAccessPins?: QuickAccessPinItem[];
  activePinId?: string | null;
  quickAccessRestricted?: boolean;
  onOpenQuickAccessItem?: (pin: QuickAccessPinItem) => void;
  onUnpinQuickAccessItem?: (pin: QuickAccessPinItem) => void;
  onCopyQuickAccessLink?: (pin: QuickAccessPinItem) => void;
  onReorderQuickAccess?: (orderedPinIds: string[]) => void;
  chatUnread?: number;
}

const DESTINATIONS: Array<{ id: SidebarDestination; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'my_work', label: 'My Work' },
  { id: 'library', label: 'Library' },
  { id: 'boards', label: 'Boards' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'meetings', label: 'Meetings' },
  { id: 'chat', label: 'Chat' }
];

const SIDEBAR_WIDTH_KEY = 'cwos-sidebar-width';
const SIDEBAR_DEFAULT = 220;
const SIDEBAR_COLLAPSED = 64;
const clampSidebar = (value: number) => (value > 0 ? Math.max(180, Math.min(360, Math.round(value))) : null);

interface AppSiderProps {
  label: string;
  open: boolean;
  /** On a phone it lies over the page and closes again. */
  mobile?: boolean;
  onClose?: () => void;
  orgName?: string;
  orgLogoUrl?: string | null;
  onOpenHome?: () => void;
  account?: Omit<ProfileMenuProps, 'compact' | 'collapsed'>;
  /** Optional route/destination key for smooth shell-stable page transitions. */
  transitionKey?: string;
  /** Direction of the page transition (forward, back, or fade). */
  transitionDirection?: PageTransitionDirection;
  children: React.ReactNode;
}

/** Ant Design's Sider: the Organisation at the top, the menu, and the person at the foot. */
const AppSider: React.FC<AppSiderProps> = ({ label, open, mobile, onClose, orgName, orgLogoUrl, onOpenHome, account, children }) => {
  useShortcutHints();
  const drawer = React.useRef<HTMLDialogElement>(null);
  // A logo that cannot load is left out rather than shown broken.
  const [logoFailed, setLogoFailed] = React.useState(false);
  React.useEffect(() => setLogoFailed(false), [orgLogoUrl]);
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
  // Temporary sidebar resize resets to the default layout on refresh/reopen.
  const [width, setWidth] = React.useState<number | null>(() => {
    try { localStorage.removeItem(SIDEBAR_WIDTH_KEY); } catch { /* ignore */ }
    return null;
  });
  const changeWidth = (next: number | null) => {
    setWidth(next);
  };
  /** Closed on a computer, it stays as a narrow row of icons with their names on hover. */
  const rail = !mobile && !open;
  const name = (orgName ?? '').trim() || 'Creative Work OS';
  const logo = orgLogoUrl && !logoFailed;
  const sider = (
    <Layout.Sider theme="light" trigger={null} collapsible collapsed={rail} width={mobile ? '100%' : width ?? SIDEBAR_DEFAULT} collapsedWidth={SIDEBAR_COLLAPSED} className="cw-sidebar" data-open={open ? 'true' : 'false'} aria-label={label}>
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
      <div className="cw-sider-org">
        <Button type="text" data-testid="global-org-identity" className="cw-org-identity" aria-label={`${name}, Home`} title={rail ? name : withShortcutHint('Home', 'goHome')} disabled={!onOpenHome} onClick={onOpenHome}>
          {logo ? <img src={orgLogoUrl!} alt="" data-testid="global-org-logo" className="cw-org-logo" onError={() => setLogoFailed(true)} />
            : rail ? <span className="cw-org-monogram" aria-hidden="true">{[...name][0]!.toUpperCase()}</span> : null}
          {rail ? null : <span data-testid="global-org-name" className="cw-org-name" title={name}>{name}</span>}
        </Button>
        {mobile ? <Button type="text" aria-label="Close navigation" icon={<CloseIcon size={14} />} onClick={onClose} /> : null}
      </div>
      <div className="cw-sider-menu">{children}</div>
      {account ? <div className="cw-sider-account"><ProfileMenu {...account} collapsed={rail} /></div> : null}
    </Layout.Sider>
  );
  return mobile ? <dialog className="cw-drawer" ref={drawer} aria-label={label}
    onCancel={onClose} onClick={e => { if (e.target === drawer.current) onClose?.(); }}>{sider}</dialog> : sider;
};

/**
 * Ant Design keeps the icon and hides the words when the Sider is collapsed. The entries are links of a navigation. A menu
 * would be something that is open over the page, and that holds back the keyboard shortcuts.
 */
const SiderMenu: React.FC<{ label: string; active: string | null; items: NonNullable<MenuProps['items']>; onSelect: (key: string) => void }> = ({ label, active, items, onSelect }) => (
  <nav aria-label={label}><Menu theme="light" mode="inline" inlineIndent={14} role="group" aria-label={label} selectedKeys={active ? [active] : []} items={items} onClick={({ key }) => onSelect(key)} /></nav>
);

export const MyWorkSidebar: React.FC<MyWorkSidebarProps & { rail: boolean }> = ({
  rail, active, onNavigate, quickAccessPins = [], activePinId = null, quickAccessRestricted = false, onOpenQuickAccessItem, onUnpinQuickAccessItem, onCopyQuickAccessLink, onReorderQuickAccess, chatUnread
}) => {
  const [openMenuPinId, setOpenMenuPinId] = React.useState<string | null>(null);
  const [dragPinId, setDragPinId] = React.useState<string | null>(null);
  const [dragOverPinId, setDragOverPinId] = React.useState<string | null>(null);
  const menuContainerRef = React.useRef<HTMLDivElement>(null);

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


  const unread = chatUnread ? (chatUnread > 99 ? '99+' : String(chatUnread)) : null;
  return (
    <>
    <SiderMenu label="Main" active={active} onSelect={(key) => onNavigate(key as SidebarDestination)} items={DESTINATIONS.map(({ id, label }) => {
      const badge = id === 'chat' && chatUnread ? <Badge count={chatUnread} overflowCount={99} size="small" className="cw-sidebar-badge" data-testid="chat-unread-badge" /> : null;
      return {
        key: id, role: 'link', 'data-about': id, 'data-testid': `sidebar-${id}`, 'aria-label': badge ? `Chat, ${unread} unread` : label, 'aria-current': active === id ? 'page' : undefined,
        icon: <span className="cw-sidebar-nav-icon"><DestinationIcon kind={id} size={16} />{rail ? badge : null}</span>,
        label: <span className="cw-sider-label">{label}{rail ? null : badge}</span>
      };
    })} />

    {/* Conditional Sidebar Pin section (Product §5.1, UX §27): rendered ONLY when >= 1 pin exists */}
    {quickAccessPins.length > 0 ? (
    <section
      aria-label="Pin"
      data-testid="sidebar-pin-section"
      ref={menuContainerRef}
      style={{
        marginTop: '14px',
        paddingTop: '12px',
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
                    }} onKeyDown={(e) => {
                      if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') {
                        e.preventDefault();
                        setOpenMenuPinId(pin.id);
                      } else if (e.altKey && e.key === 'ArrowUp') {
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
                  </Button>

                  <div className="cw-sidebar-qa-actions">
                    <PinToggle
                      pinned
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
    </>
  );
};

export interface SettingsMenuProps {
  title: string;
  /** Where the person was before. */
  backLabel: string;
  onBack: () => void;
  groups: Array<{ label?: string; items: Array<{ id: string; label: string; icon: React.ReactNode; active: boolean; onSelect: () => void }> }>;
}

/** On a phone the menu of Settings, Profile and Help is one row that scrolls sideways, with the open page in view. */
const SettingsRow: React.FC<SettingsMenuProps> = ({ title, backLabel, onBack, groups }) => {
  const nav = React.useRef<HTMLElement>(null);
  const open = groups.flatMap((group) => group.items).find((item) => item.active)?.id;
  React.useEffect(() => { nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [open]);
  return (
    <div className="cw-settings-row">
      <Button type="text" data-testid="settings-back" icon={<ArrowLeft size={14} />} onClick={onBack}>{backLabel}</Button>
      <nav ref={nav} aria-label={title}>
        {groups.flatMap((group) => group.items).map((item) => (
          <Button key={item.id} type="text" data-testid={`settings-${item.id}`} aria-current={item.active ? 'page' : undefined} onClick={item.onSelect}>{item.label}</Button>
        ))}
      </nav>
    </div>
  );
};

/** On a computer Settings, Profile and Help have their own menu in the sidebar (UX-114). */
const SettingsMenu: React.FC<SettingsMenuProps & { rail: boolean }> = ({ title, backLabel, onBack, groups, rail }) => {
  const all = groups.flatMap((group) => group.items);
  const active = all.find((item) => item.active)?.id ?? null;
  return (
    <SiderMenu label={title} active={active} onSelect={(key) => (key === 'back' ? onBack() : all.find((item) => item.id === key)?.onSelect())} items={[
      { key: 'back', role: 'link', label: backLabel, title: backLabel, icon: <ArrowLeft size={14} />, 'data-testid': 'settings-back' } as NonNullable<MenuProps['items']>[number],
      ...groups.map((group, index) => ({
        type: 'group' as const, key: `group-${index}`, label: rail ? null : group.label,
        children: group.items.map((item) => ({ key: item.id, role: 'link', 'data-about': `settings-${item.id}`, label: item.label, icon: item.icon, 'data-testid': `settings-${item.id}`, 'aria-current': item.active ? 'page' as const : undefined }))
      }))
    ]} />
  );
};

export interface NonHomeShellProps extends MyWorkSidebarProps, Pick<AppSiderProps, 'orgName' | 'orgLogoUrl' | 'account'> {
  /** The row above the page. Left out where the page needs the whole height. */
  header?: Omit<GlobalHeaderProps, 'sidebarOpen' | 'onToggleSidebar'> | null;
  /** Shown inside a folder. */
  pageNav?: PageNavProps;
  /** Set on settings pages. Its menu then stands in the sidebar. */
  settingsMenu?: SettingsMenuProps | null;
  sidebarOpen: boolean;
  mobile?: boolean;
  /** The content fills the area and scrolls inside itself, as Chat and an open Board do. */
  fill?: boolean;
  onToggleSidebar: () => void;
  onCloseSidebar?: () => void;
  orgLifecycle: OrganisationLifecycle;
  role: OrganisationRole;
  onReviewSubscription?: () => void;
  /** Shows a field for questions under the page, where there is no AI & Search window. */
  onSubmitAskSearch?: (query: string) => void;
  /** Optional route/destination key for smooth shell-stable page transitions. */
  transitionKey?: string;
  /** Direction of the page transition (forward, back, or fade). */
  transitionDirection?: PageTransitionDirection;
  children: React.ReactNode;
}

/** Every page but Home: Ant Design's Layout with the Sider on the left, and the header and the page beside it. */
export const NonHomeShell: React.FC<NonHomeShellProps> = ({
  header, settingsMenu, sidebarOpen, mobile, fill, onToggleSidebar, onCloseSidebar, orgName, orgLogoUrl, account, orgLifecycle, role, onReviewSubscription, onSubmitAskSearch, transitionKey, transitionDirection = 'forward', children, ...sidebar
}) => {
  const { token } = theme.useToken();
  const isAdminOrOwner = role === 'admin' || role === 'owner';
  const rail = !mobile && !sidebarOpen;
  const settings = settingsMenu && !mobile;
  const [shellMenu, setShellMenu] = React.useState<{ x: number; y: number } | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'F5' || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (isEditableContextTarget(event.target)) return;
      event.preventDefault();
      triggerUniversalRefresh();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <Layout hasSider className="cw-app">
      <AppSider label={settings ? `${settingsMenu.title} sidebar` : 'Main sidebar'} open={sidebarOpen} mobile={mobile} onClose={onCloseSidebar ?? (() => { if (sidebarOpen) onToggleSidebar(); })}
        orgName={orgName} orgLogoUrl={orgLogoUrl} onOpenHome={() => sidebar.onNavigate('home')} account={account}>
        {settings ? <SettingsMenu {...settingsMenu} rail={rail} /> : <MyWorkSidebar {...sidebar} rail={rail} quickAccessRestricted={orgLifecycle === 'restricted'} />}
      </AppSider>
      <Layout className="cw-app-main">
        {header ? <GlobalHeader {...header} sidebarOpen={sidebarOpen} onToggleSidebar={onToggleSidebar} /> : null}
        <Layout.Content
          className={`cw-main-workspace${fill ? ' cw-main-workspace--fill' : ''}`}
          data-sidebar-open={sidebarOpen ? 'true' : 'false'}
          style={fill ? { background: token.colorBgContainer, display: 'flex', flexDirection: 'column' } : { margin: mobile ? '8px' : '24px 16px', padding: mobile ? 12 : 24, minHeight: 280, background: token.colorBgContainer, borderRadius: token.borderRadiusLG, display: 'flex', flexDirection: 'column' }}
          onContextMenu={(event) => {
            if (event.defaultPrevented || isEditableContextTarget(event.target)) return;
            event.preventDefault();
            if (event.target instanceof Element && event.target.closest('[role="menuitem"]')) return;
            setShellMenu({ x: event.clientX, y: event.clientY });
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)', flex: 1, minHeight: 0 }}>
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

            {settingsMenu && mobile ? <SettingsRow {...settingsMenu} /> : null}
            <PageTransition
              transitionKey={transitionKey ?? (sidebar.active ?? (typeof window !== 'undefined' ? window.location.pathname : 'page'))}
              direction={transitionDirection}
            >
              {children}
            </PageTransition>
          </div>
          {onSubmitAskSearch ? <div className="cw-bottom-composer-bar"><AskSearchComposer variant="bottom" onSubmit={onSubmitAskSearch} /></div> : null}
          <ContextMenu
            open={Boolean(shellMenu)}
            x={shellMenu?.x ?? 0}
            y={shellMenu?.y ?? 0}
            ariaLabel="Page actions"
            onClose={() => setShellMenu(null)}
            items={[
              { id: 'shell-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setShellMenu(null); triggerUniversalRefresh(); } }
            ]}
          />
        </Layout.Content>
      </Layout>
    </Layout>
  );
};
