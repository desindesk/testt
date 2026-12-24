import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  AskSearchComposer,
  ContextualState,
  GlobalHeader,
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
  it('renders Organisation identity without placeholders, respects user name -> provider identity -> email fallback, hides role beside name, and places capped unread badge before user', () => {
    const htmlWithProviderFallback = renderToStaticMarkup(
      React.createElement(GlobalHeader, {
        orgName: 'Atelier North',
        orgLogoUrl: null,
        showPersistentTopNav: false,
        isOffline: false,
        unreadNotificationsCount: 105,
        onOpenNotifications: () => undefined,
        userDisplayName: '',
        userProviderIdentity: 'Google (aisha@atelier.test)',
        userEmail: 'aisha@atelier.test',
        userRole: 'owner',
        orgLifecycle: 'active',
        onOpenProfile: () => undefined,
        onOpenHelp: () => undefined,
        onSignOut: () => undefined
      })
    );

    // The header shows the Organisation name; with no logo set, no image is shown.
    expect(htmlWithProviderFallback).toContain('data-testid="global-org-name"');
    expect(htmlWithProviderFallback).toContain('Atelier North');
    expect(htmlWithProviderFallback).not.toContain('data-testid="global-org-logo"');
    expect(htmlWithProviderFallback).not.toContain('Add logo');
    expect(htmlWithProviderFallback).not.toContain('<img');
    expect(htmlWithProviderFallback).toContain('Google (aisha@atelier.test)');
    expect(htmlWithProviderFallback).toContain('99+');
    expect(htmlWithProviderFallback).not.toContain('Primary Owner');
    expect(htmlWithProviderFallback).not.toContain('Role:');
    expect(htmlWithProviderFallback).not.toContain('global-offline-indicator');
    expect(htmlWithProviderFallback).not.toContain('aria-label="Primary"');
    expect(htmlWithProviderFallback).toContain('aria-haspopup="dialog"');
    expect(htmlWithProviderFallback).toContain('aria-expanded="false"');
    expect(htmlWithProviderFallback).toContain('>AI<');
    expect(htmlWithProviderFallback).not.toContain('>G(<');

    // Notifications bell sits strictly BEFORE user account menu button in the header
    const bellIdx = htmlWithProviderFallback.indexOf('data-testid="global-notifications-button"');
    const accountIdx = htmlWithProviderFallback.indexOf('aria-label="Account menu');
    expect(bellIdx).toBeGreaterThan(-1);
    expect(accountIdx).toBeGreaterThan(bellIdx);

    // Email fallback when both usable display name and provider identity are absent
    const htmlWithEmailFallback = renderToStaticMarkup(
      React.createElement(GlobalHeader, {
        orgName: 'Atelier North',
        orgLogoUrl: 'data:image/png;base64,iVBORw0KGgo=',
        showPersistentTopNav: true,
        activeTopNav: 'home',
        isOffline: true,
        unreadNotificationsCount: 4,
        onOpenNotifications: () => undefined,
        userDisplayName: ' ',
        userProviderIdentity: null,
        userEmail: 'member@atelier.test',
        userRole: 'member',
        orgLifecycle: 'active',
        onOpenProfile: () => undefined,
        onOpenHelp: () => undefined,
        onSignOut: () => undefined
      })
    );

    // With a logo set, it sits before the Organisation name.
    expect(htmlWithEmailFallback).toContain('data-testid="global-org-logo"');
    expect(htmlWithEmailFallback).toContain('Atelier North');
    expect(htmlWithEmailFallback.indexOf('global-org-logo')).toBeLessThan(htmlWithEmailFallback.indexOf('global-org-name'));
    expect(htmlWithEmailFallback).toContain('member@atelier.test');
    expect(htmlWithEmailFallback).toContain('data-testid="global-offline-indicator"');
    expect(htmlWithEmailFallback).toContain('>4<');
    expect(htmlWithEmailFallback).not.toContain('Organisation Settings');
  });

  it('renders the standalone Home: greeting, composer and authorised module row only (no widgets or Customise Home)', () => {
    const fixedDate = new Date(2026, 11, 15, 14, 30);
    const activeHome = renderToStaticMarkup(
      React.createElement(HomeHub, {
        role: 'owner',
        orgName: 'Atelier North',
        orgLogoUrl: 'data:image/png;base64,iVBORw0KGgo=',
        orgLifecycle: 'active',
        userDisplayName: 'Google E2E User',
        now: fixedDate,
        onNavigate: () => undefined,
        onSubmitAskSearch: () => undefined
      })
    );

    // Organisation identity lives in the header; Home itself shows no logo or date line.
    expect(activeHome).not.toContain('data-testid="home-org-logo"');
    expect(activeHome).not.toContain('data-testid="home-date"');
    expect(activeHome).toContain('data-testid="home-greeting"');
    expect(activeHome).toContain('Good afternoon, Google E2E User.');
    expect(activeHome).toContain('data-testid="ask-search-composer-home"');
    // Greeting, then composer, then the module row.
    expect(activeHome.indexOf('home-greeting')).toBeLessThan(activeHome.indexOf('ask-search-composer-home'));
    expect(activeHome.indexOf('ask-search-composer-home')).toBeLessThan(activeHome.indexOf('home-dest-my_work'));
    const order = [...activeHome.matchAll(/data-testid="home-dest-([a-z_]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(['my_work', 'projects', 'library', 'people', 'contacts', 'org_settings']);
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
        onSubmitAskSearch: () => undefined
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
        onSubmitAskSearch: () => undefined
      })
    );
    expect(restrictedOwner).toContain('This organisation is read-only. You can still view and search existing work.');
    expect(restrictedOwner).toContain('Review subscription');
  });

  it('enforces role-aware header nav off Home, ordered My Work sidebar with conditional Pin, and Home/Project composer rules', () => {
    const adminHeader = renderToStaticMarkup(
      React.createElement(GlobalHeader, {
        orgName: 'Atelier North',
        showPersistentTopNav: true,
        activeTopNav: 'home',
        onNavigateTopNav: () => undefined,
        isOffline: false,
        unreadNotificationsCount: 0,
        onOpenNotifications: () => undefined,
        userDisplayName: 'Nadia Patel',
        userEmail: 'nadia@atelier.test',
        userRole: 'admin',
        orgLifecycle: 'active',
        onOpenProfile: () => undefined,
        onOpenHelp: () => undefined,
        onSignOut: () => undefined
      })
    );
    const navMatch = adminHeader.match(/<nav aria-label="Primary".*?<\/nav>/);
    expect(navMatch).toBeTruthy();
    const headerLabels = [...navMatch![0].matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ''));
    expect(headerLabels).toEqual([
      'Home',
      'My Work',
      'Projects',
      'Library',
      'More '
    ]);

    const memberHeader = renderToStaticMarkup(
      React.createElement(GlobalHeader, {
        orgName: 'Atelier North',
        showPersistentTopNav: true,
        activeTopNav: 'projects',
        onNavigateTopNav: () => undefined,
        isOffline: false,
        unreadNotificationsCount: 0,
        onOpenNotifications: () => undefined,
        userDisplayName: 'Member User',
        userEmail: 'member@atelier.test',
        userRole: 'member',
        orgLifecycle: 'active',
        onOpenProfile: () => undefined,
        onOpenHelp: () => undefined,
        onSignOut: () => undefined
      })
    );
    const memberNavMatch = memberHeader.match(/<nav aria-label="Primary".*?<\/nav>/);
    const memberLabels = [...memberNavMatch![0].matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ''));
    expect(memberLabels).toEqual(['Home', 'My Work', 'Projects', 'Library', 'More ']);

    // Bottom composer appears normally in NonHomeShell, hidden on Home or when Dashboard overrides it
    const nonHomeNormal = renderToStaticMarkup(
      React.createElement(
        NonHomeShell,
        {
          sidebarOpen: true,
          onToggleSidebar: () => undefined,
          activeSidebarSection: 'my_projects',
          onSelectSidebarSection: () => undefined,
          myProjectsHierarchy: [],
          onSelectProject: () => undefined,
          orgLifecycle: 'active',
          role: 'member',
          onOpenChat: () => undefined,
          chatUnread: 3,
          onSubmitAskSearch: () => undefined
        },
        React.createElement('div', null, 'Workspace body')
      )
    );
    const sidebarLabels = [
      ...nonHomeNormal.matchAll(
        /<button[^>]*data-testid="sidebar-(?:my_projects|boards|tasks|schedule|meetings|chat)"[^>]*>[\s\S]*?<span>([^<]+)<\/span>/g
      )
    ].map((m) => m[1]);
    // Chat sits below Meetings in the workspace sidebar, with a compact unread count.
    expect(sidebarLabels).toEqual(['My Projects', 'Boards', 'Tasks', 'Schedule', 'Meetings', 'Chat']);
    expect(nonHomeNormal).toMatch(/data-testid="sidebar-chat"[^>]*aria-label="Chat, 3 unread"/);
    expect(nonHomeNormal).toContain('data-testid="chat-unread-badge"');
    expect(nonHomeNormal).toContain('cw-sidebar-heading">My Work<');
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
        onSubmitAskSearch: () => undefined
      })
    );
    expect(standaloneHome).not.toContain('cw-sidebar');
    expect(standaloneHome).not.toContain('aria-label="Primary"');
    expect(standaloneHome).not.toContain('cw-bottom-composer-bar');
    expect(standaloneHome).not.toContain('home-dest-org_settings');
    expect([...standaloneHome.matchAll(/data-testid="home-dest-([a-z_]+)"/g)].map((m) => m[1]))
      .toEqual(['my_work', 'projects', 'library', 'people', 'contacts']);

    // With >= 1 pin, exact "Pin" heading appears immediately below Meetings with filled unpin control
    const nonHomeWithPin = renderToStaticMarkup(
      React.createElement(
        NonHomeShell,
        {
          sidebarOpen: true,
          onToggleSidebar: () => undefined,
          activeSidebarSection: 'my_projects',
          onSelectSidebarSection: () => undefined,
          myProjectsHierarchy: [],
          quickAccessPins: [
            { id: 'p1', targetKind: 'project', targetId: 'proj-1', projectId: 'proj-1', label: 'Harbor Pavilion' }
          ],
          onSelectProject: () => undefined,
          orgLifecycle: 'active',
          role: 'member',
          onOpenChat: () => undefined,
          onSubmitAskSearch: () => undefined
        },
        React.createElement('div', null, 'Workspace body')
      )
    );
    expect(nonHomeWithPin).toContain('data-testid="sidebar-pin-section"');
    expect(nonHomeWithPin.indexOf('data-testid="sidebar-meetings"')).toBeLessThan(nonHomeWithPin.indexOf('data-testid="sidebar-chat"'));
    expect(nonHomeWithPin.indexOf('data-testid="sidebar-chat"')).toBeLessThan(nonHomeWithPin.indexOf('data-testid="sidebar-pin-section"'));
    expect(nonHomeWithPin).toContain('<span>Pin</span>');
    expect(nonHomeWithPin).toContain('quick-access-unpin-btn-proj-1');
    expect(nonHomeWithPin).toContain('anticon-pushpin');
    expect(nonHomeWithPin).toContain('Harbor Pavilion');

    const nonHomeDashboardMode = renderToStaticMarkup(
      React.createElement(
        NonHomeShell,
        {
          sidebarOpen: true,
          onToggleSidebar: () => undefined,
          activeSidebarSection: null,
          onSelectSidebarSection: () => undefined,
          myProjectsHierarchy: [],
          onSelectProject: () => undefined,
          orgLifecycle: 'active',
          role: 'member',
          hideBottomAskSearch: true,
          onSubmitAskSearch: () => undefined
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
    expect(nonHomeDashboardMode).toContain('Responsibility');
    expect(nonHomeDashboardMode).not.toContain('cw-dash-section--');
    // The tabs stay beside the Dashboard, and its button shows that it is open (UX-118).
    expect(nonHomeDashboardMode).toContain('aria-label="Project destinations"');
    expect(nonHomeDashboardMode).toMatch(/data-testid="project-dashboard-button"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-testid="project-dashboard-button"/);

    // Nested project selection in My Work sidebar highlights only the child row, not parent My Projects
    const sidebarNestedSelected = renderToStaticMarkup(
      React.createElement(
        NonHomeShell,
        {
          sidebarOpen: true,
          onToggleSidebar: () => undefined,
          activeSidebarSection: 'my_projects',
          onSelectSidebarSection: () => undefined,
          myProjectsHierarchy: [{ id: 'proj-1', label: 'Civic Pavilion' }],
          selectedProjectId: 'proj-1',
          onSelectProject: () => undefined,
          orgLifecycle: 'active',
          role: 'member',
          onSubmitAskSearch: () => undefined
        },
        React.createElement('div', null, 'Project Overview')
      )
    );
    const parentBtnMatch = sidebarNestedSelected.match(/<button[^>]*data-testid="sidebar-my_projects"[^>]*>/);
    expect(parentBtnMatch).toBeTruthy();
    expect(parentBtnMatch![0]).not.toContain('aria-current="page"');
    const childBtnMatch = sidebarNestedSelected.match(/<[a-z]+[^>]*role="treeitem"[^>]*>/);
    expect(childBtnMatch).toBeTruthy();
    expect(childBtnMatch![0]).toContain('aria-current="page"');

    // Active Pin selection marks only the Pin item with shared aria-current / data-active without double highlight
    const sidebarPinSelected = renderToStaticMarkup(
      React.createElement(
        NonHomeShell,
        {
          sidebarOpen: true,
          onToggleSidebar: () => undefined,
          activeSidebarSection: null,
          onSelectSidebarSection: () => undefined,
          myProjectsHierarchy: [{ id: 'proj-1', label: 'Harbor Pavilion' }],
          selectedProjectId: null,
          onSelectProject: () => undefined,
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
    expect(homeComposer).toContain('Search Projects, files, notes and people');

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
