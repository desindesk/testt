import React from 'react';
import { OrganisationLifecycle, OrganisationRole } from '@cwos/domain';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { ChevronDown, ChevronRight, DestinationIcon, More, QuickAccessObjectIcon } from '../components/Icons';
import { HierarchyNode, HierarchyTree } from '../components/StructureAndForms';
import { AskSearchComposer } from './AskSearchComposer';

export type MyWorkSection =
  | 'my_projects'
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
  myProjectsHierarchy: HierarchyNode[];
  selectedProjectId?: string | null;
  onSelectProject: (projectId: string) => void;
  quickAccessPins?: QuickAccessPinItem[];
  quickAccessStorageKey?: string;
  quickAccessRestricted?: boolean;
  onOpenQuickAccessItem?: (pin: QuickAccessPinItem) => void;
  onUnpinQuickAccessItem?: (pin: QuickAccessPinItem) => void;
  onCopyQuickAccessLink?: (pin: QuickAccessPinItem) => void;
  onReorderQuickAccess?: (orderedPinIds: string[]) => void;
  onClose?: () => void;
  mobile?: boolean;
}

const MY_WORK_SIDEBAR_ORDER: Array<{ id: MyWorkSection; label: string }> = [
  { id: 'my_projects', label: 'My Projects' },
  { id: 'boards', label: 'Boards' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'meetings', label: 'Meetings' }
];

export const MyWorkSidebar: React.FC<MyWorkSidebarProps> = ({
  open,
  activeSection,
  onSelectSection,
  myProjectsHierarchy,
  selectedProjectId,
  onSelectProject,
  quickAccessPins = [],
  quickAccessStorageKey,
  quickAccessRestricted = false,
  onOpenQuickAccessItem,
  onUnpinQuickAccessItem,
  onCopyQuickAccessLink,
  onReorderQuickAccess,
  onClose,
  mobile
}) => {
  const [expanded, setExpanded] = React.useState(true);
  const [quickAccessOpen, setQuickAccessOpen] = React.useState<boolean>(() => {
    if (!quickAccessStorageKey) return true;
    try {
      const saved = localStorage.getItem(quickAccessStorageKey);
      return saved === null ? true : saved !== 'false';
    } catch {
      return true;
    }
  });
  const [openMenuPinId, setOpenMenuPinId] = React.useState<string | null>(null);
  const [dragPinId, setDragPinId] = React.useState<string | null>(null);
  const [dragOverPinId, setDragOverPinId] = React.useState<string | null>(null);
  const menuContainerRef = React.useRef<HTMLDivElement>(null);
  const drawer = React.useRef<HTMLDialogElement>(null);

  React.useEffect(() => {
    if (!quickAccessStorageKey) return;
    try {
      const saved = localStorage.getItem(quickAccessStorageKey);
      setQuickAccessOpen(saved === null ? true : saved !== 'false');
    } catch {
      setQuickAccessOpen(true);
    }
  }, [quickAccessStorageKey]);

  const toggleQuickAccess = () => {
    setQuickAccessOpen((prev) => {
      const next = !prev;
      if (quickAccessStorageKey) {
        try {
          localStorage.setItem(quickAccessStorageKey, String(next));
        } catch {
          /* ignore storage failures */
        }
      }
      return next;
    });
  };

  React.useEffect(() => {
    if (!openMenuPinId) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuPinId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuPinId(null);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuPinId]);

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

  const sidebar = (
  <aside
    className="cw-sidebar"
    data-open={open ? 'true' : 'false'}
    aria-label="My Work sidebar"
    style={{ display: open ? 'block' : 'none' }}
  >
    {mobile ? (
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
        <button
          type="button"
          onClick={onClose}
          style={{
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-sm)',
            background: 'var(--cw-bg-surface)',
            color: 'var(--cw-text-secondary)',
            font: 'inherit',
            fontSize: '12px',
            padding: '4px 8px',
            cursor: 'pointer'
          }}
        >
          Close navigation
        </button>
      </div>
    ) : null}
    <nav aria-label="My Work sections" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {MY_WORK_SIDEBAR_ORDER.map((item) => {
        const isActive = activeSection === item.id;
        return (
          <div key={item.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
              <button
                type="button"
                className="cw-sidebar-nav-btn"
                data-testid={`sidebar-${item.id}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectSection(item.id)}
              >
                <DestinationIcon kind={item.id} size={16} />
                <span>{item.label}</span>
              </button>

              {item.id === 'my_projects' ? (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-label={expanded ? 'Collapse project hierarchy' : 'Expand project hierarchy'}
                  onClick={() => setExpanded((prev) => !prev)}
                  style={{
                    padding: '6px 8px',
                    border: 'none',
                    borderRadius: 'var(--cw-radius-sm)',
                    background: 'transparent',
                    color: 'var(--cw-text-secondary)',
                    font: 'inherit',
                    fontSize: '12px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    cursor: 'pointer'
                  }}
                >
                  {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </button>
              ) : null}
            </div>
            {item.id === 'my_projects' && expanded && myProjectsHierarchy.length > 0 ? (
              <div style={{ marginTop: '4px', marginBottom: '6px' }}>
                <HierarchyTree
                  nodes={myProjectsHierarchy}
                  selectedProjectId={selectedProjectId}
                  onSelectProject={onSelectProject}
                />
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>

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
      <button
        type="button"
        data-testid="pin-section-toggle"
        aria-expanded={quickAccessOpen}
        onClick={toggleQuickAccess}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          padding: '4px 10px',
          border: 'none',
          borderRadius: 'var(--cw-radius-sm)',
          background: 'transparent',
          color: 'var(--cw-text-secondary)',
          font: 'inherit',
          fontSize: '12px',
          fontWeight: 600,
          letterSpacing: '0.02em',
          textAlign: 'left',
          cursor: 'pointer'
        }}
      >
        <span>Pin</span>
        <span aria-hidden="true" style={{ display: 'inline-flex', alignItems: 'center' }}>
          {quickAccessOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </span>
      </button>

      {quickAccessOpen ? (
          <div
            role="list"
            aria-label="Pinned shortcuts"
            data-testid="pin-section-list"
            style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '4px' }}
          >
            {quickAccessPins.map((pin, idx) => {
              const menuOpen = openMenuPinId === pin.id;
              const canReorder = !quickAccessRestricted && quickAccessPins.length > 1 && Boolean(onReorderQuickAccess);
              return (
                <div
                  key={pin.id}
                  role="listitem"
                  className="cw-qa-row"
                  data-testid={`quick-access-item-${pin.targetId}`}
                  data-pin-id={pin.id}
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
                  <button
                    type="button"
                    title={pin.label}
                    onClick={() => {
                      onOpenQuickAccessItem?.(pin);
                      if (mobile) onClose?.();
                    }}
                    onKeyDown={(e) => {
                      if (e.altKey && e.key === 'ArrowUp') {
                        e.preventDefault();
                        movePinByDelta(pin.id, -1);
                      } else if (e.altKey && e.key === 'ArrowDown') {
                        e.preventDefault();
                        movePinByDelta(pin.id, 1);
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flex: 1,
                      minWidth: 0,
                      padding: '6px 6px 6px 10px',
                      border: 'none',
                      borderRadius: 'var(--cw-radius-md)',
                      background: 'transparent',
                      color: 'var(--cw-text-primary)',
                      font: 'inherit',
                      fontSize: '13px',
                      fontWeight: 500,
                      textAlign: 'left',
                      cursor: 'pointer'
                    }}
                  >
                    <QuickAccessObjectIcon
                      targetKind={pin.targetKind}
                      isFolder={pin.isFolder}
                      size={14}
                    />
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
                  </button>

                  <button
                    type="button"
                    className="cw-qa-more"
                    aria-label={`More actions for ${pin.label}`}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    data-testid={`quick-access-menu-btn-${pin.targetId}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenuPinId((prev) => (prev === pin.id ? null : pin.id));
                    }}
                    style={{
                      flexShrink: 0,
                      padding: '4px 6px',
                      border: 'none',
                      borderRadius: 'var(--cw-radius-sm)',
                      background: 'transparent',
                      color: 'var(--cw-text-secondary)',
                      font: 'inherit',
                      fontSize: '13px',
                      lineHeight: 1,
                      cursor: 'pointer'
                    }}
                  >
                    <More size={14} />
                  </button>

                  {menuOpen ? (
                    <div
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
      ) : null}
    </section>
    ) : null}
  </aside>
  );
  return mobile ? <dialog className="cw-drawer" ref={drawer} aria-label="Personal navigation"
    onCancel={onClose} onClick={e => { if (e.target === drawer.current) onClose?.(); }}>{sidebar}</dialog> : sidebar;
};

export interface NonHomeShellProps {
  sidebarOpen: boolean;
  mobile?: boolean;
  composerPlaceholder?: string;
  onToggleSidebar: () => void;
  onCloseSidebar?: () => void;
  activeSidebarSection: MyWorkSection | null;
  onSelectSidebarSection: (section: MyWorkSection) => void;
  myProjectsHierarchy: HierarchyNode[];
  selectedProjectId?: string | null;
  onSelectProject: (projectId: string) => void;
  quickAccessPins?: QuickAccessPinItem[];
  quickAccessStorageKey?: string;
  onOpenQuickAccessItem?: (pin: QuickAccessPinItem) => void;
  onUnpinQuickAccessItem?: (pin: QuickAccessPinItem) => void;
  onCopyQuickAccessLink?: (pin: QuickAccessPinItem) => void;
  onReorderQuickAccess?: (orderedPinIds: string[]) => void;
  orgLifecycle: OrganisationLifecycle;
  role: OrganisationRole;
  onReviewSubscription?: () => void;
  hideBottomAskSearch?: boolean;
  onSubmitAskSearch: (query: string) => void;
  children: React.ReactNode;
}

export const NonHomeShell: React.FC<NonHomeShellProps> = ({
  sidebarOpen, mobile, composerPlaceholder,
  onToggleSidebar,
  onCloseSidebar,
  activeSidebarSection,
  onSelectSidebarSection,
  myProjectsHierarchy,
  selectedProjectId,
  onSelectProject,
  quickAccessPins,
  quickAccessStorageKey,
  onOpenQuickAccessItem,
  onUnpinQuickAccessItem,
  onCopyQuickAccessLink,
  onReorderQuickAccess,
  orgLifecycle,
  role,
  onReviewSubscription,
  hideBottomAskSearch = false,
  onSubmitAskSearch,
  children
}) => {
  const isAdminOrOwner = role === 'admin' || role === 'owner';

  return (
    <div className="cw-nonhome-body">
      <MyWorkSidebar
        open={sidebarOpen}
        mobile={mobile}
        onClose={onCloseSidebar ?? (() => {
          if (sidebarOpen) onToggleSidebar();
        })}
        activeSection={activeSidebarSection}
        onSelectSection={onSelectSidebarSection}
        myProjectsHierarchy={myProjectsHierarchy}
        selectedProjectId={selectedProjectId}
        onSelectProject={onSelectProject}
        quickAccessPins={quickAccessPins}
        quickAccessStorageKey={quickAccessStorageKey}
        quickAccessRestricted={orgLifecycle === 'restricted'}
        onOpenQuickAccessItem={onOpenQuickAccessItem}
        onUnpinQuickAccessItem={onUnpinQuickAccessItem}
        onCopyQuickAccessLink={onCopyQuickAccessLink}
        onReorderQuickAccess={onReorderQuickAccess}
      />
      <main className="cw-main-workspace">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
          {!mobile ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                onClick={onToggleSidebar}
                style={{
                  background: 'transparent',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-sm)',
                  padding: '4px 8px',
                  color: 'var(--cw-text-muted)',
                  font: 'inherit',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                {sidebarOpen ? 'Hide My Work sidebar' : 'Show My Work sidebar'}
              </button>
            </div>
          ) : null}

          {orgLifecycle === 'restricted' ? (
            <div data-testid="restricted-nonhome-banner">
              <SemanticBanner
                tone="advisory"
                announce
                title="This organisation is read-only. You can still view and search existing work."
                action={
                  isAdminOrOwner && onReviewSubscription ? (
                    <button
                      type="button"
                      onClick={onReviewSubscription}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--cw-link, #2458AE)',
                        fontWeight: 600,
                        cursor: 'pointer',
                        font: 'inherit'
                      }}
                    >
                      Review subscription →
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : null}

          {children}
        </div>

        {!hideBottomAskSearch ? (
          <AskSearchComposer placeholder={composerPlaceholder} variant="bottom" onSubmitQuery={onSubmitAskSearch} />
        ) : null}
      </main>
    </div>
  );
};
