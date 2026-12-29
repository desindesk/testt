import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  AskSearchComposer,
  ContextualState,
  HomeHub,
  NonHomeShell,
  ProjectDashboardView, ProjectShell, type ProjectDashboardPayload,
  SegmentedControl
} from '@cwos/ui';

const DASHBOARD = {
  projectId: 'p', computedAt: '2026-12-24T08:00:00Z', upNext: [], needsAttention: [],
  workSpace: { totalFiles: 2, hasSources: true, coverageIncomplete: false, unavailableConnections: 0, chartType: 'pie', progressBuckets: [{ label: 'Not set', count: 1 }, { label: 'Not Started', count: 0 }, { label: 'In Progress', count: 1 }], stageBuckets: [{ label: 'Schematic Design', count: 1 }, { label: 'Not set', count: 1 }] },
  tasks: { activeCount: 0, overdueCount: 0, dueThisWeekCount: 0, unassignedCount: 0, highPriorityCount: 0 }, responsibility: { projectTeamMemberCount: 1, visibleEntities: [], omittedAssigneeCount: 0 }
} as ProjectDashboardPayload;
import { MobileAppShell } from '../../apps/mobile/src/App';

describe('Phase 04 — Global Shell, Minimal Home, Role Visibility & Non-Home Navigation Rules', () => {
  const shell = (props: Partial<React.ComponentProps<typeof NonHomeShell>> = {}) => renderToStaticMarkup(React.createElement(NonHomeShell, {
    sidebarOpen: true, onToggleSidebar: () => undefined, active: 'boards', onNavigate: () => undefined, orgName: 'Atelier North', orgLifecycle: 'active', role: 'member',
    header: { onSearch: () => undefined, isOffline: false, unreadNotificationsCount: 0, onOpenNotifications: () => undefined },
    account: { userDisplayName: 'Nadia Patel', userEmail: 'nadia@atelier.test', userRole: 'member', onOpenProfile: () => undefined, onOpenHelp: () => undefined, onSignOut: () => undefined },
    ...props
  } as React.ComponentProps<typeof NonHomeShell>, React.createElement('div', null, 'Page body')));

  it('has the Organisation at the top of the sidebar, the person with their role at its foot, and a capped unread badge in the header', () => {
    const account = { userDisplayName: '', userProviderIdentity: 'Google (aisha@atelier.test)', userEmail: 'aisha@atelier.test', userRole: 'owner' as const, onOpenProfile: () => undefined, onOpenHelp: () => undefined, onSignOut: () => undefined };
    const html = shell({ account, header: { onSearch: () => undefined, isOffline: false, unreadNotificationsCount: 105, onOpenNotifications: () => undefined } });
    expect(html).toContain('data-testid="global-org-name"');
    expect(html).toContain('Atelier North');
    // With no logo set, no image is shown.
    expect(html).not.toContain('data-testid="global-org-logo"');
    expect(html).not.toContain('<img');
    expect(html).toContain('Google (aisha@atelier.test)');
    expect(html).toContain('<small>Owner</small>');
    expect(html).toContain('99+');
    expect(html).not.toContain('global-offline-indicator');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('>AI<');
    expect(html).not.toContain('>G(<');
    // Identity, places, person: from the top of the sidebar to its foot. The bell is in the header beside it.
    const at = ['global-org-identity', 'sidebar-home', 'aria-label="Account menu', 'global-notifications-button'].map((part) => html.indexOf(part));
    expect(at.every((place) => place > -1)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));

    // The email stands in when there is neither a name nor a provider identity.
    const offline = shell({ orgLogoUrl: 'data:image/png;base64,iVBORw0KGgo=', account: { ...account, userDisplayName: ' ', userProviderIdentity: null, userEmail: 'member@atelier.test', userRole: 'member' }, header: { onSearch: () => undefined, isOffline: true, unreadNotificationsCount: 4, onOpenNotifications: () => undefined } });
    expect(offline.indexOf('global-org-logo')).toBeGreaterThan(-1);
    expect(offline.indexOf('global-org-logo')).toBeLessThan(offline.indexOf('global-org-name'));
    expect(offline).toContain('member@atelier.test');
    expect(offline).toContain('data-testid="global-offline-indicator"');
    expect(offline).toContain('>4<');

    // The small sidebar has the first letter instead of the name, and the photo alone.
    const rail = shell({ sidebarOpen: false });
    expect(rail).not.toContain('data-testid="global-org-name"');
    expect(rail).toContain('cw-org-monogram');
    expect(rail).toContain('cw-profile-circle');
  });

  it('has Back, Forward, one search field, Help and the bell in the header, and no path', () => {
    const html = shell();
    for (const part of ['sidebar-toggle', 'page-back', 'page-forward', 'cw-header-search', 'global-notifications-button']) expect(html, part).toContain(part);
    expect(html).not.toContain('ant-breadcrumb');
    // Nothing to go forward to.
    expect(html).toMatch(/disabled=""[^>]*data-testid="page-forward"|data-testid="page-forward"[^>]*disabled=""/);
    // Chat has the whole height.
    expect(shell({ header: null })).not.toContain('cw-shell-header');
  });

  it('renders the standalone Home: greeting, composer and authorised module row only (no widgets or Customise Home)', () => {
    const fixedDate = new Date(2026, 11, 15, 14, 30);
    const activeHome = renderToStaticMarkup(
      React.createElement(HomeHub, {
        role: 'owner',
        orgName: 'Atelier North',
        orgLifecycle: 'active',
        userDisplayName: 'Google E2E User',
        now: fixedDate,
        onNavigate: () => undefined,
        onSubmit: () => undefined
      })
    );

    // Organisation Name is hidden on Home by default unless enabled in Organisation Settings > Branding.
    expect(activeHome).not.toContain('Atelier North');
    expect(activeHome).not.toContain('data-testid="home-org-logo"');
    expect(activeHome).not.toContain('data-testid="home-date"');
    expect(activeHome).toContain('data-testid="home-greeting"');
    expect(activeHome).toContain('Good afternoon, Google.');
    expect(activeHome).toContain('data-testid="ask-search-composer-home"');
    // Greeting, then composer, then the module row.
    expect(activeHome.indexOf('home-greeting')).toBeLessThan(activeHome.indexOf('ask-search-composer-home'));
    expect(activeHome.indexOf('ask-search-composer-home')).toBeLessThan(activeHome.indexOf('home-dest-my_work'));
    const order = [...activeHome.matchAll(/data-testid="home-dest-([a-z_]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(['my_work', 'library', 'people', 'contacts', 'org_settings']);
    expect(activeHome).not.toContain('Customise Home');
    expect(activeHome).not.toContain('Add Widget');
    expect(activeHome).not.toContain('Mail Inbox');
    expect(activeHome).not.toContain('Integrations');
    expect(activeHome).not.toContain('Needs Attention');
    expect(activeHome).not.toContain('+ New Project');
    expect(activeHome).not.toContain('Welcome back');

    // Restricted Home banner omits Review subscription for Members and shows it for Admin/Owner
    const restrictedMember = renderToStaticMarkup(
      React.createElement(HomeHub, {
        role: 'member',
        orgLifecycle: 'restricted',
        now: fixedDate,
        onReviewSubscription: () => undefined,
        onSubmit: () => undefined
      })
    );
    expect(restrictedMember).toContain('This organisation is read-only. You can still view and search existing work.');
    expect(restrictedMember).not.toContain('Review subscription');

    const restrictedOwner = renderToStaticMarkup(
      React.createElement(HomeHub, {
        role: 'owner',
        orgLifecycle: 'restricted',
        now: fixedDate,
        onReviewSubscription: () => undefined,
        onSubmit: () => undefined
      })
    );
    expect(restrictedOwner).toContain('This organisation is read-only. You can still view and search existing work.');
    expect(restrictedOwner).toContain('Review subscription');
  });

  it('enforces the ordered sidebar with conditional Pin, and Home/Project composer rules', () => {
    // Bottom composer appears normally in NonHomeShell, hidden on Home or when Dashboard overrides it
    const nonHomeNormal = renderToStaticMarkup(
      React.createElement(
        NonHomeShell,
        {
          sidebarOpen: true,
          onToggleSidebar: () => undefined,
          active: 'boards',
          onNavigate: () => undefined,
          orgLifecycle: 'active',
          role: 'member',
          chatUnread: 3,
          onSubmitAskSearch: () => undefined
        },
        React.createElement('div', null, 'Workspace body')
      )
    );
    const labels = [...nonHomeNormal.matchAll(/data-testid="sidebar-([a-z_]+)"[^>]*aria-label="([^"]+)"/g)].map((m) => m[2]);
    // One list for everybody. Projects, People, Contacts and Organisation Settings are reached another way.
    expect(labels).toEqual(['Home', 'My Work', 'Library', 'Boards', 'Tasks', 'Schedule', 'Meetings', 'Chat, 3 unread']);
    expect(nonHomeNormal).toMatch(/aria-current="page"[^>]*data-testid="sidebar-boards"|data-testid="sidebar-boards"[^>]*aria-current="page"/);
    expect(nonHomeNormal).toContain('data-testid="chat-unread-badge"');
    // Conditional visibility: with zero pins, NO Pin section, heading, divider, or empty state exists
    expect(nonHomeNormal).not.toContain('data-testid="sidebar-pin-section"');
    expect(nonHomeNormal).not.toContain('Quick Access');
    expect(nonHomeNormal).toContain('cw-bottom-composer-bar');

    // Home is a standalone page: it is never wrapped in the workspace shell, so it has no sidebar, tabs or bottom composer.
    const standaloneHome = renderToStaticMarkup(
      React.createElement(HomeHub, {
        role: 'member',
        orgLifecycle: 'active',
        userDisplayName: 'Member User',
        now: new Date(2026, 11, 15, 14, 0),
        onNavigate: () => undefined,
        onSubmit: () => undefined
      })
    );
    expect(standaloneHome).not.toContain('cw-sidebar');
    expect(standaloneHome).not.toContain('aria-label="Primary"');
    expect(standaloneHome).not.toContain('cw-bottom-composer-bar');
    expect(standaloneHome).not.toContain('home-dest-org_settings');
    expect([...standaloneHome.matchAll(/data-testid="home-dest-([a-z_]+)"/g)].map((m) => m[1]))
      .toEqual(['my_work', 'library', 'people', 'contacts']);

    // With >= 1 pin, exact "Pin" heading appears immediately below Meetings with filled unpin control
    const nonHomeWithPin = renderToStaticMarkup(
      React.createElement(
        NonHomeShell,
        {
          sidebarOpen: true,
          onToggleSidebar: () => undefined,
          active: 'boards',
          onNavigate: () => undefined,
          quickAccessPins: [
            { id: 'p1', targetKind: 'project', targetId: 'proj-1', projectId: 'proj-1', label: 'Harbor Pavilion' }
          ],
          orgLifecycle: 'active',
          role: 'member',
          onSubmitAskSearch: () => undefined
        },
        React.createElement('div', null, 'Workspace body')
      )
    );
    expect(nonHomeWithPin).toContain('data-testid="sidebar-pin-section"');
    expect(nonHomeWithPin.indexOf('data-testid="sidebar-meetings"')).toBeLessThan(nonHomeWithPin.indexOf('data-testid="sidebar-chat"'));
    expect(nonHomeWithPin.indexOf('data-testid="sidebar-chat"')).toBeLessThan(nonHomeWithPin.indexOf('data-testid="sidebar-pin-section"'));
    expect(nonHomeWithPin).toContain('data-testid="pin-section-heading">Pin<');
    expect(nonHomeWithPin).toContain('quick-access-unpin-btn-proj-1');
    expect(nonHomeWithPin).toContain('anticon-pushpin');
    expect(nonHomeWithPin).toContain('Harbor Pavilion');

    const nonHomeDashboardMode = renderToStaticMarkup(
      React.createElement(
        NonHomeShell,
        {
          sidebarOpen: true,
          onToggleSidebar: () => undefined,
          active: null,
          onNavigate: () => undefined,
          orgLifecycle: 'active',
          role: 'member'
        },
        React.createElement(
          ProjectShell,
          {
            projectName: 'Harbour Gallery',
            activeDestination: 'work_space',
            dashboardOpen: true,
            onOpenDashboard: () => undefined,
            onSelectDestination: () => undefined,
            dashboardContent: React.createElement(ProjectDashboardView, { projectName: 'Harbour Gallery', chartsKey: 'test', data: DASHBOARD })
          },
          React.createElement('div', null, 'Work Space view')
        )
      )
    );
    expect(nonHomeDashboardMode).not.toContain('cw-bottom-composer-bar');
    expect(nonHomeDashboardMode).not.toContain('Work Space view');
    expect(nonHomeDashboardMode).toContain('Up Next');
    expect(nonHomeDashboardMode).toContain('Who is doing what');
    expect(nonHomeDashboardMode).not.toContain('cw-dash-section--');
    // The tabs stay beside the Dashboard, and its button shows that it is open (UX-118).
    expect(nonHomeDashboardMode).toContain('aria-label="Project destinations"');
    expect(nonHomeDashboardMode).toMatch(/data-testid="project-dashboard-button"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-testid="project-dashboard-button"/);

    // The Projects are in the page itself, so the sidebar holds no second list of them.
    expect(nonHomeNormal).not.toContain('role="tree"');
    // Closed, it stays as icons, each with its name.
    const rail = renderToStaticMarkup(
      React.createElement(NonHomeShell, {
        sidebarOpen: false, onToggleSidebar: () => undefined, active: 'tasks', onNavigate: () => undefined, orgLifecycle: 'active', role: 'member', onSubmitAskSearch: () => undefined
      }, React.createElement('div', null, 'Tasks'))
    );
    expect(rail).toMatch(/data-testid="sidebar-tasks"[^>]*aria-label="Tasks"/);
    expect(rail).toContain('ant-menu-inline-collapsed');

    // Active Pin selection marks only the Pin item with shared aria-current / data-active without double highlight
    const sidebarPinSelected = renderToStaticMarkup(
      React.createElement(
        NonHomeShell,
        {
          sidebarOpen: true,
          onToggleSidebar: () => undefined,
          active: null,
          onNavigate: () => undefined,
          selectedProjectId: null,
          quickAccessPins: [
            { id: 'pin-1', targetKind: 'project', targetId: 'proj-1', projectId: 'proj-1', label: 'Harbor Pavilion' }
          ],
          activePinId: 'pin-1',
          orgLifecycle: 'active',
          role: 'member',
          onSubmitAskSearch: () => undefined
        },
        React.createElement('div', null, 'Pinned Project')
      )
    );
    expect(sidebarPinSelected).toContain('data-pin-id="pin-1" data-active="true"');
    const pinBtnMatch = sidebarPinSelected.match(/<button[^>]*class="[^"]*\bcw-sidebar-pin-btn\b[^"]*"[^>]*>/);
    expect(pinBtnMatch).toBeTruthy();
    expect(pinBtnMatch![0]).toContain('aria-current="page"');
    // Shared SegmentedControl (tablist mode) renders official Ant Design Tabs with the current tab selected
    const segmentedHtml = renderToStaticMarkup(
      React.createElement(SegmentedControl, {
        ariaLabel: 'Project lifecycle filter',
        size: 'sm',
        value: 'active',
        onChange: () => undefined,
        options: [
          { id: 'active', label: 'Active' },
          { id: 'archived', label: 'Archived' },
          { id: 'trashed', label: 'Trash' }
        ]
      })
    );
    expect(segmentedHtml).toContain('ant-tabs');
    expect(segmentedHtml).toContain('role="tab"');
    expect(segmentedHtml.match(/aria-selected="true"/g)).toHaveLength(1);

    // Composer placeholder validation
    const homeComposer = renderToStaticMarkup(
      React.createElement(AskSearchComposer, {
        variant: 'home',
        onSubmitQuery: () => undefined
      })
    );
    expect(homeComposer).toContain('Ask or search your workspace...');

    // ContextualState heading semantics remain opt-in so Resting Home stays heading-free
    const headingState = renderToStaticMarkup(
      React.createElement(ContextualState, {
        kind: 'unavailable',
        headingLevel: 1,
        title: 'Destination unavailable',
        message: 'No access'
      })
    );
    expect(headingState).toContain('<h1');
    expect(headingState).toContain('Destination unavailable');

    const defaultState = renderToStaticMarkup(
      React.createElement(ContextualState, {
        kind: 'empty',
        title: 'Empty panel',
        message: 'Nothing here'
      })
    );
    expect(defaultState).not.toContain('<h1');
    expect(defaultState).toContain('<strong');

    // MobileAppShell enforces role-aware GlobalHeader destinations and simultaneous Offline + Restricted states
    const mobileMember = renderToStaticMarkup(
      React.createElement(MobileAppShell, {
        initialSignedIn: true,
        orgName: 'Atelier North',
        userDisplayName: 'Studio Member',
        userEmail: 'member@atelier.test',
        userRole: 'member',
        orgLifecycle: 'active',
        isOffline: false
      })
    );
    // Mobile opens on the standalone Home: role-aware module row, no top navigation.
    expect(mobileMember).toContain('home-dest-my_work');
    expect(mobileMember).toContain('home-dest-contacts');
    expect(mobileMember).not.toContain('home-dest-org_settings');
    expect(mobileMember).not.toContain('aria-label="Primary"');

    const mobileRestrictedOfflineAdmin = renderToStaticMarkup(
      React.createElement(MobileAppShell, {
        initialSignedIn: true,
        orgName: 'Atelier North',
        userDisplayName: 'Studio Admin',
        userEmail: 'admin@atelier.test',
        userRole: 'admin',
        orgLifecycle: 'restricted',
        isOffline: true
      })
    );
    expect(mobileRestrictedOfflineAdmin).toContain('global-offline-indicator');
    expect(mobileRestrictedOfflineAdmin).toContain('restricted-home-banner');
    expect(mobileRestrictedOfflineAdmin).toContain('Review subscription');
    expect(mobileRestrictedOfflineAdmin).toContain('home-dest-org_settings');
  });
});
