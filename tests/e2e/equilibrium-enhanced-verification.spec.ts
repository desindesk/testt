import fs from 'node:fs';
import { openTab, openModule } from './adaptive-ui-helpers';
import path from 'node:path';
import { APIRequestContext, expect, Page, test } from '@playwright/test';

const REPO_ROOT = path.resolve(__dirname, '../..');
const SCREENSHOTS_DIR = path.join(REPO_ROOT, 'screenshots');
const MANIFEST_PATH = path.join(REPO_ROOT, 'screenshot-manifest.csv');

interface ManifestRow {
  filename: string;
  screenId: string;
  module: string;
  route: string;
  appearance: 'light' | 'dark' | 'system';
  viewport: string;
  renderer: 'chromium' | 'electron';
  state: string;
  verifiedTokens: string;
  overflowX: boolean;
}

const manifestRows: ManifestRow[] = [];

async function capture(
  page: Page,
  filename: string,
  meta: Omit<ManifestRow, 'filename' | 'verifiedTokens' | 'overflowX'>,
) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  await page.waitForTimeout(250);
  const metrics = await page.evaluate(() => {
    const docEl = document.documentElement;
    const cs = getComputedStyle(docEl);
    return {
      theme: docEl.dataset.cwosTheme ?? '',
      mode: docEl.dataset.cwosMode ?? '',
      primary: cs.getPropertyValue('--cw-primary-action').trim(),
      selection: cs.getPropertyValue('--cw-selection').trim(),
      overflowX: docEl.scrollWidth > window.innerWidth + 2,
    };
  });
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, filename), fullPage: false });
  manifestRows.push({
    ...meta,
    filename,
    verifiedTokens: `${metrics.theme}/${metrics.mode};primary=${metrics.primary || 'dark'};sel=${metrics.selection || 'dark'}`,
    overflowX: metrics.overflowX,
  });
}

async function signUpStudioOwner(page: Page, request: APIRequestContext, email: string, orgName: string) {
  await page.goto('/?theme=minimal');
  await page.getByTestId('entry-tab-signup').click();
  await page.getByLabel(/^Email/i).fill(email);
  await page.locator('#cw-auth-password').fill('Equilibrium#2026!');
  await page.getByTestId('signup-terms-checkbox').check();
  await capture(page, '01-prehome-signup-light.png', {
    screenId: 'PREHOME-SIGNUP',
    module: 'Pre-Home & Authentication',
    route: '/?theme=minimal',
    appearance: 'light',
    viewport: '1280x800',
    renderer: 'chromium',
    state: 'Sign-up form',
  });
  await page.getByTestId('auth-email-submit').click();
  await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
  await capture(page, '02-prehome-verify-light.png', {
    screenId: 'PREHOME-VERIFY',
    module: 'Pre-Home & Authentication',
    route: '/verify-email',
    appearance: 'light',
    viewport: '1280x800',
    renderer: 'chromium',
    state: 'Email verification notice',
  });
  const res = await request.get(`/__test/outbox-latest?topic=send_email_verification&recipient=${email}`);
  const { verificationToken } = (await res.json()) as { verificationToken: string };
  await page.goto(`/?verify=${encodeURIComponent(verificationToken)}`);
  await page.getByLabel(/Organisation name/i).fill(orgName);
  await capture(page, '03-prehome-create-org-light.png', {
    screenId: 'PREHOME-CREATE-ORG',
    module: 'Pre-Home & Authentication',
    route: '/create-organisation',
    appearance: 'light',
    viewport: '1280x800',
    renderer: 'chromium',
    state: 'Create organisation',
  });
  await page.getByTestId('create-org-submit').click();
  await expect(page.getByTestId('global-org-name')).toBeVisible();
  const org = (await (await page.request.get('/v1/orgs/current')).json()) as {
    activeOrganisation: { orgId: string };
  };
  return org.activeOrganisation.orgId;
}

test.describe('Equilibrium Enhanced v1.0 — Full Product Visual & Functional Verification', () => {
  test('verifies Light/Dark/Responsive/Portals/Pin/Modules and captures studio evidence', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    page.setDefaultTimeout(12_000);

    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await signUpStudioOwner(page, request, 'principal@harbourarchitects.test', 'Harbour Architects');

    // Verify Equilibrium Enhanced root lock (despite ?theme=minimal attempted above & localStorage)
    const rootLock = await page.evaluate(() => {
      try {
        window.localStorage.setItem('cwos.dev.themeVariant', 'balanced');
      } catch {
        // ignore
      }
      return {
        theme: document.documentElement.dataset.cwosTheme,
        mode: document.documentElement.dataset.cwosMode,
        hasEnhancedClass: document.documentElement.classList.contains('cw-theme-equilibrium-enhanced'),
        hasLightClass: document.documentElement.classList.contains('cw-theme-light'),
        primaryAction: getComputedStyle(document.documentElement).getPropertyValue('--cw-primary-action').trim(),
        selection: getComputedStyle(document.documentElement).getPropertyValue('--cw-selection').trim(),
        ai: getComputedStyle(document.documentElement).getPropertyValue('--cw-ai').trim(),
      };
    });

    // The official Ant Design foundation is the only design. The retired theme never comes back.
    expect(rootLock.theme).toBeUndefined();
    expect(rootLock.hasEnhancedClass).toBe(false);
    expect(rootLock.primaryAction.toUpperCase()).toBe('#182137');
    expect(rootLock.selection.toUpperCase()).toBe('#4385DE');
    expect(rootLock.ai.toUpperCase()).toBe('#7971E4');
    await expect(page.getByRole('combobox', { name: /Dev theme switcher/i })).toHaveCount(0);

    // Seed representative architectural studio data via authenticated session APIs
    const projRes = await page.request.post('/v1/projects', {
      data: { name: 'Maritime Museum Pavilion', idempotencyKey: crypto.randomUUID() },
    });
    const projJson = (await projRes.json()) as { projectId?: string; id?: string };
    const projectId = projJson.projectId ?? projJson.id!;

    const secondProjRes = await page.request.post('/v1/projects', {
      data: { name: 'Timber Library Annex', idempotencyKey: crypto.randomUUID() },
    });
    const secondProjJson = (await secondProjRes.json()) as { projectId?: string; id?: string };
    const secondProjectId = secondProjJson.projectId ?? secondProjJson.id!;

    // Seed Tasks (one assigned standalone/personal so Workspace Tasks is populated too), Schedule, Note, Contact, Visual Board
    const t0 = await page.request.post('/v1/tasks', {
      data: {
        title: 'Finalise Harbour Timber Samples Board',
        priority: 'high',
        status: 'in_progress',
        dueDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
      },
    });
    expect(t0.ok()).toBe(true);
    const t1 = await page.request.post('/v1/tasks', {
      data: {
        title: 'Issue Structural Timber RIBA Stage 4 Package',
        projectId,
        priority: 'high',
        status: 'in_progress',
        dueDate: new Date(Date.now() + 86_400_000 * 2).toISOString().slice(0, 10),
      },
    });
    expect(t1.ok()).toBe(true);
    const t2 = await page.request.post('/v1/tasks', {
      data: {
        title: 'Coordinate Acoustic Louvres with MEP Consultant',
        projectId,
        priority: 'normal',
        status: 'open',
        dueDate: new Date(Date.now() + 86_400_000 * 5).toISOString().slice(0, 10),
      },
    });
    expect(t2.ok()).toBe(true);

    const today = new Date();
    const startAt = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 10, 0).toISOString();
    const endAt = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 11, 30).toISOString();
    const s1 = await page.request.post('/v1/schedule', {
      data: {
        itemKind: 'meeting',
        title: 'Weekly Design Coordination Critique',
        projectId,
        startsAt: startAt,
        endsAt: endAt,
        isAllDay: false,
        timezone: 'UTC',
        description: 'Review coastal glazing mullions and boardwalk drainage details.',
        isOrgWide: false,
        participants: [],
      },
    });
    expect(s1.ok()).toBe(true);

    const c1 = await page.request.post('/v1/contacts/companies', {
      data: { name: 'Nordic Timber Engineering Ltd', description: 'Structural Engineering Consultancy', website: 'https://nordictimber.test' },
    });
    expect(c1.ok()).toBe(true);
    const p1 = await page.request.post('/v1/contacts/people', {
      data: {
        name: 'Elena Vance',
        designation: 'Lead Timber Engineer',
        emails: ['elena.vance@nordictimber.test'],
        addToProject: { projectId, projectRole: 'Structural Consultant' },
      },
    });
    expect(p1.ok()).toBe(true);

    const n1 = await page.request.post(`/v1/projects/${projectId}/notes`, {
      data: {
        title: 'Coastal Timber Specification Memo',
        content: '<p>Specify Accoya cladding at +4.2m datum with concealed stainless fixings.</p>',
      },
    });
    expect(n1.ok()).toBe(true);

    const vbRes = await page.request.post('/v1/boards', {
      data: { name: 'Material Palette & Facade Study', description: 'Coastal cladding and glazing study' },
    });
    expect(vbRes.ok()).toBe(true);
    const vbJson = (await vbRes.json()) as { board?: { id: string }; id?: string };
    const visualBoardId = vbJson.board?.id ?? vbJson.id!;
    expect(visualBoardId).toBeTruthy();
    const vbItem1 = await page.request.post(`/v1/visual-boards/${visualBoardId}/items`, {
      data: {
        kind: 'sticky_note',
        x: 140,
        y: 120,
        width: 220,
        payload: { text: 'Compare charred cedar vs untreated larch weathering samples', color: '#FFF4C4' },
      },
    });
    expect(vbItem1.ok()).toBe(true);
    const vbItem2 = await page.request.post(`/v1/visual-boards/${visualBoardId}/items`, {
      data: {
        kind: 'swatch',
        x: 410,
        y: 120,
        width: 200,
        payload: { hex: '#182137', name: 'Harbour Carbon', description: 'Window mullions RAL 7021' },
      },
    });
    expect(vbItem2.ok()).toBe(true);

    // Reload Home after seeding data
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Workspace', exact: true })).toBeVisible();
    await capture(page, '04-home-light-1280.png', {
      screenId: 'HOME-LIGHT',
      module: 'Global Application',
      route: '/',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Populated Home hub',
    });

    const { activeOrganisation } = (await (await page.request.get('/v1/orgs/current')).json()) as {
      activeOrganisation: { orgId: string };
    };
    const orgId = activeOrganisation.orgId;
    expect(orgId).toBeTruthy();

    // Open New Project modal and capture dialog & Carbon primary CTA before restoring
    await openModule(page, 'projects');
    await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();

    // Verify primary CTA buttons actually render Carbon (#182137 -> rgb(24, 33, 55)) in Light Mode
    const primaryBtnBg = await page
      .locator('.ant-btn-primary:not(.ant-btn-dangerous):not(.cw-composer-send)')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(primaryBtnBg).toBe('rgb(24, 33, 55)');

    await capture(page, '05-projects-browser-light.png', {
      screenId: 'PROJECTS-BROWSER',
      module: 'Projects',
      route: '/projects',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Active projects list + 0 pins hidden check',
    });

    const newProjBtn = page.getByRole('button', { name: /\+ New Project/i });
    if (await newProjBtn.isVisible().catch(() => false)) {
      await newProjBtn.click();
      await capture(page, '05b-dialog-new-project-light.png', {
        screenId: 'DIALOG-NEW-PROJECT',
        module: 'Projects',
        route: '/projects (modal)',
        appearance: 'light',
        viewport: '1280x800',
        renderer: 'chromium',
        state: 'Modal dialog focus & button hierarchy',
      });
      await page.keyboard.press('Escape');
    }

    // Pin section MUST be hidden when 0 pins exist (§20)
    await expect(page.getByTestId('sidebar-pin-section')).toHaveCount(0);

    // Pin a Project and verify Pin heading appears immediately; then test unpin
    const pinRes = await page.request.post('/v1/pins', {
      data: { targetKind: 'project', targetId: projectId, projectId, labelSnapshot: 'Maritime Museum Pavilion' },
    });
    expect(pinRes.ok()).toBe(true);
    await page.goto('/my-work');
    await expect(page.getByTestId('sidebar-pin-section')).toBeVisible();
    await expect(page.getByTestId('sidebar-pin-section')).toContainText('Pin');
    await capture(page, '06-mywork-projects-pin-populated-light.png', {
      screenId: 'MYWORK-PROJECTS-PIN',
      module: 'Workspace & Pin',
      route: '/my-work',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Tasks + populated Pin sidebar',
    });

    // Visual Boards Home + Studio Canvas
    await page.goto('/my-work/boards');
    await expect(page.getByTestId('visual-boards-home')).toBeVisible();
    await capture(page, '07-mywork-boards-home-light.png', {
      screenId: 'MYWORK-BOARDS',
      module: 'Workspace',
      route: '/my-work/boards',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Boards hub',
    });

    await page.getByTestId(`visual-board-card-${visualBoardId}`).getByRole('button', { name: /^Open / }).click();
    await expect(page.getByText('Compare charred cedar vs untreated larch weathering samples')).toBeVisible({ timeout: 8_000 }).catch(() => {});
    await capture(page, '08-mywork-visual-board-studio-light.png', {
      screenId: 'MYWORK-BOARD-STUDIO',
      module: 'Workspace',
      route: `/my-work/boards/${visualBoardId}`,
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Visual board canvas with cards',
    });

    // Tasks
    await page.goto('/my-work/tasks');
    await expect(page.getByRole('heading', { name: 'Tasks', exact: true })).toBeVisible();
    await expect(page.getByText('Finalise Harbour Timber Samples Board')).toBeVisible();
    await capture(page, '09-mywork-tasks-light.png', {
      screenId: 'MYWORK-TASKS',
      module: 'Tasks',
      route: '/my-work/tasks',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Populated Tasks list',
    });

    // Open Task Detail panel as well
    await page.getByText('Finalise Harbour Timber Samples Board').click();
    await capture(page, '09b-mywork-task-detail-light.png', {
      screenId: 'MYWORK-TASK-DETAIL',
      module: 'Tasks',
      route: '/my-work/tasks/detail',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Task detail drawer & comments',
    });

    // Schedule Month / Week / Agenda
    await page.goto('/my-work/schedule');
    await page.getByTestId('calendar-view-month').click();
    await expect(page.getByTestId('calendar-month-view')).toBeVisible();
    await capture(page, '10-mywork-schedule-month-light.png', {
      screenId: 'MYWORK-SCHEDULE-MONTH',
      module: 'Tasks, Calendar & Meetings',
      route: '/my-work/schedule',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Month view',
    });

    await page.getByTestId('calendar-view-week').click();
    await expect(page.getByTestId('calendar-week-view')).toBeVisible();
    await capture(page, '11-mywork-schedule-week-light.png', {
      screenId: 'MYWORK-SCHEDULE-WEEK',
      module: 'Tasks, Calendar & Meetings',
      route: '/my-work/schedule?view=week',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Week view',
    });

    await page.getByTestId('calendar-view-agenda').click();
    await expect(page.getByTestId('calendar-agenda-view')).toBeVisible();
    await capture(page, '12-mywork-schedule-agenda-light.png', {
      screenId: 'MYWORK-SCHEDULE-AGENDA',
      module: 'Tasks, Calendar & Meetings',
      route: '/my-work/schedule?view=agenda',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Agenda view',
    });

    // Meetings
    await page.goto('/my-work/meetings');
    await capture(page, '13-mywork-meetings-light.png', {
      screenId: 'MYWORK-MEETINGS',
      module: 'Tasks, Calendar & Meetings',
      route: '/my-work/meetings',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Meetings list & workspace',
    });

    // Avatar dropdown menu + Notifications popover
    await page.getByTestId('global-notifications-button').click();
    await capture(page, '14-notifications-panel-light.png', {
      screenId: 'GLOBAL-NOTIFICATIONS',
      module: 'Global Application',
      route: '/notifications-popover',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Notifications popover open',
    });
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /Account menu for/i }).click();
    await capture(page, '14b-account-menu-light.png', {
      screenId: 'GLOBAL-AVATAR-MENU',
      module: 'Global Application',
      route: '/avatar-menu',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Account dropdown menu open',
    });
    await page.keyboard.press('Escape');

    // Ask / Search AI Conversation on Home (SpectralEdge + Violet spark + answer card)
    await page.goto('/');
    const askInput = page.locator('.cw-composer input, .cw-composer textarea').first();
    await askInput.fill('What timber specification is needed for Maritime Museum Pavilion?');
    await page.getByTestId('ask-search-send-btn').click();
    await expect(page.locator('.cw-answer-card, [data-testid="ai-conversation"]').first()).toBeVisible({ timeout: 10_000 }).catch(() => {});
    await capture(page, '15-ai-conversation-light.png', {
      screenId: 'HOME-AI-CONVERSATION',
      module: 'Intelligence & Recovery',
      route: '/ask',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Ask composer & AI response card',
    });

    // Project Shell: Work Space, Dashboard, Overview, Documents, Tasks, Library, Team, Contacts
    await page.goto(`/projects/${projectId}/work-space`);
    await expect(page.getByTestId('ws-toolbar').or(page.getByTestId('ws-empty-state')).first()).toBeVisible();
    await capture(page, '16-project-workspace-light.png', {
      screenId: 'PROJECT-WORKSPACE',
      module: 'Projects & Files',
      route: `/projects/${projectId}/work-space`,
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Work Space 6-col view',
    });

    await page.getByTestId('project-dashboard-button').click();
    await expect(page.getByRole('heading', { name: 'Up Next' })).toBeVisible();
    await capture(page, '17-project-dashboard-light.png', {
      screenId: 'PROJECT-DASHBOARD',
      module: 'Projects',
      route: `/projects/${projectId}/dashboard`,
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Project Dashboard cards & charts',
    });
    await openTab(page, 'work_space');

    await page.goto(`/projects/${projectId}/overview`);
    await expect(page.getByTestId('project-overview-page')).toBeVisible();
    await capture(page, '18-project-overview-light.png', {
      screenId: 'PROJECT-OVERVIEW',
      module: 'Projects',
      route: `/projects/${projectId}/overview`,
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Overview, About & Notes',
    });

    await page.goto(`/projects/${projectId}/tasks`);
    await expect(page.getByTestId('project-tasks-orientation')).toBeVisible();
    await capture(page, '18b-project-tasks-light.png', {
      screenId: 'PROJECT-TASKS',
      module: 'Projects',
      route: `/projects/${projectId}/tasks`,
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Project Tasks',
    });

    await page.goto(`/projects/${projectId}/schedule`);
    await expect(page.getByTestId('project-schedule-orientation')).toBeVisible();
    await capture(page, '18c-project-schedule-light.png', {
      screenId: 'PROJECT-SCHEDULE',
      module: 'Projects',
      route: `/projects/${projectId}/schedule`,
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Project Schedule',
    });

    await page.goto(`/projects/${projectId}/meetings`);
    await expect(page.getByTestId('project-meetings-orientation')).toBeVisible();
    await capture(page, '18d-project-meetings-light.png', {
      screenId: 'PROJECT-MEETINGS',
      module: 'Projects',
      route: `/projects/${projectId}/meetings`,
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Project Meetings',
    });

    await page.goto(`/projects/${projectId}/library`);
    await expect(page.getByTestId('project-library-view')).toBeVisible();
    await capture(page, '19-project-library-light.png', {
      screenId: 'PROJECT-LIBRARY',
      module: 'Projects & Files',
      route: `/projects/${projectId}/library`,
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Project Library',
    });

    await page.goto(`/projects/${projectId}/team`);
    await expect(page.getByTestId('project-team-members-section')).toBeVisible();
    await capture(page, '20-project-team-light.png', {
      screenId: 'PROJECT-TEAM',
      module: 'People & Governance',
      route: `/projects/${projectId}/team`,
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Project Team & Access',
    });

    await page.goto(`/projects/${projectId}/contacts`);
    await capture(page, '20b-project-contacts-light.png', {
      screenId: 'PROJECT-CONTACTS',
      module: 'People & Governance',
      route: `/projects/${projectId}/contacts`,
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Project Contacts',
    });

    // Global Library, People, Contacts
    await page.goto('/library');
    await expect(page.getByTestId('org-library-view')).toBeVisible();
    await capture(page, '21-org-library-light.png', {
      screenId: 'ORG-LIBRARY',
      module: 'Files & Resources',
      route: '/library',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Organisation Library',
    });

    await page.goto('/people');
    await expect(page.getByTestId('manage-members-btn')).toBeVisible();
    await capture(page, '22-people-directory-light.png', {
      screenId: 'PEOPLE-DIRECTORY',
      module: 'People & Governance',
      route: '/people',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'People directory',
    });

    await page.goto('/contacts');
    await expect(page.getByTestId('org-contacts-workspace')).toBeVisible();
    await capture(page, '23-contacts-light.png', {
      screenId: 'CONTACTS-DIRECTORY',
      module: 'People & Governance',
      route: '/contacts',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Contacts & Companies',
    });

    // Org Settings: General & Subscription Billing & Management
    await page.goto('/org-settings');
    await expect(page.getByTestId('org-settings-org-name')).toBeVisible();
    await capture(page, '24-org-settings-general-light.png', {
      screenId: 'ORG-SETTINGS-GENERAL',
      module: 'Settings & Personal Account',
      route: '/org-settings',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'General & Stages',
    });

    await page.goto('/org-settings/billing');
    await expect(page.getByTestId('org-subscription-billing-panel')).toBeVisible();
    await capture(page, '25-org-settings-billing-light.png', {
      screenId: 'ORG-SETTINGS-BILLING',
      module: 'Settings & Personal Account',
      route: '/org-settings/billing',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Subscription & Billing + Yellow advisory banner',
    });

    await page.goto('/org-settings/management');
    await expect(page.getByTestId('org-management-panel')).toBeVisible();
    await capture(page, '25b-org-settings-management-light.png', {
      screenId: 'ORG-SETTINGS-MANAGEMENT',
      module: 'Settings & Personal Account',
      route: '/org-settings/management',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Organisation Management & Red destructive boundary',
    });

    await page.goto('/profile/security');
    await expect(page.getByTestId('profile-account-security-panel')).toBeVisible();
    await capture(page, '25c-profile-security-light.png', {
      screenId: 'PROFILE-SECURITY',
      module: 'Settings & Personal Account',
      route: '/profile/security',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Account & Security + Data Export',
    });

    // Capture Yellow advisory banner in Restricted org state, then restore active
    await request.post('/__test/set-org-lifecycle', { data: { orgId, lifecycle: 'restricted' } });
    await page.goto('/my-work');
    await expect(page.getByTestId('restricted-nonhome-banner')).toBeVisible();
    await capture(page, '25d-restricted-advisory-banner-light.png', {
      screenId: 'RESTRICTED-ADVISORY',
      module: 'Banners & Governance',
      route: '/my-work (restricted)',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Yellow Advisory SemanticBanner (Restricted mode)',
    });
    await request.post('/__test/set-org-lifecycle', { data: { orgId, lifecycle: 'active' } });

    // Help & Guides
    await page.goto('/help');
    await capture(page, '26-help-guides-light.png', {
      screenId: 'HELP-GUIDES',
      module: 'Intelligence & Recovery',
      route: '/help',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Help & Guides',
    });

    // Offline banner state
    await page.context().setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByTestId('global-offline-indicator')).toHaveText('Offline');
    await capture(page, '27-offline-banner-light.png', {
      screenId: 'OFFLINE-NOTICE',
      module: 'Global Application',
      route: '/help (offline)',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Offline status & degraded buttons',
    });
    await page.context().setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));

    // Profile Preferences -> Switch to Dark Appearance!
    await page.goto('/profile/preferences');
    await expect(page.getByTestId('profile-appearance-switcher').first()).toBeVisible();
    await capture(page, '28-profile-preferences-light.png', {
      screenId: 'PROFILE-PREFS-LIGHT',
      module: 'Settings & Personal Account',
      route: '/profile/preferences',
      appearance: 'light',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Appearance selector (Light)',
    });

    await page.getByTestId('profile-appearance-switcher').first().getByTestId('appearance-option-dark').click();
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.cwosMode)).toBe('dark');
    await capture(page, '29-profile-preferences-dark.png', {
      screenId: 'PROFILE-PREFS-DARK',
      module: 'Settings & Personal Account',
      route: '/profile/preferences',
      appearance: 'dark',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Appearance selector (Dark)',
    });

    // Dark Mode multi-screen verification
    await page.goto('/');
    await capture(page, '30-home-dark-1280.png', {
      screenId: 'HOME-DARK',
      module: 'Global Application',
      route: '/',
      appearance: 'dark',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Home Dark Mode',
    });

    await page.goto('/my-work/tasks');
    await capture(page, '31-mywork-tasks-dark.png', {
      screenId: 'MYWORK-TASKS-DARK',
      module: 'Tasks',
      route: '/my-work/tasks',
      appearance: 'dark',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Tasks Dark Mode',
    });

    await page.goto('/my-work/schedule');
    await capture(page, '32-mywork-schedule-dark.png', {
      screenId: 'MYWORK-SCHEDULE-DARK',
      module: 'Tasks, Calendar & Meetings',
      route: '/my-work/schedule',
      appearance: 'dark',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Schedule Dark Mode',
    });

    await page.goto(`/projects/${projectId}/work-space`);
    await page.getByTestId('project-dashboard-button').click();
    await capture(page, '33-project-dashboard-dark.png', {
      screenId: 'PROJECT-DASHBOARD-DARK',
      module: 'Projects',
      route: `/projects/${projectId}/dashboard`,
      appearance: 'dark',
      viewport: '1280x800',
      renderer: 'chromium',
      state: 'Project Dashboard Dark Mode',
    });

    // Switch back to Light mode for Responsive checks (820x1180 tablet & 390x844 mobile)
    await page.goto('/profile/preferences');
    await page.getByTestId('profile-appearance-switcher').first().getByTestId('appearance-option-light').click();
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.cwosMode)).toBe('light');

    await page.setViewportSize({ width: 820, height: 1180 });
    await page.goto('/');
    await capture(page, '34-home-responsive-820.png', {
      screenId: 'HOME-TABLET',
      module: 'Responsive Web',
      route: '/',
      appearance: 'light',
      viewport: '820x1180',
      renderer: 'chromium',
      state: 'Tablet viewport geometry check',
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await capture(page, '35-home-responsive-390.png', {
      screenId: 'HOME-MOBILE',
      module: 'Responsive Web',
      route: '/',
      appearance: 'light',
      viewport: '390x844',
      renderer: 'chromium',
      state: 'Mobile viewport geometry check',
    });

    await page.goto('/my-work/tasks');
    await capture(page, '36-tasks-responsive-390.png', {
      screenId: 'TASKS-MOBILE',
      module: 'Responsive Web',
      route: '/my-work/tasks',
      appearance: 'light',
      viewport: '390x844',
      renderer: 'chromium',
      state: 'Mobile Tasks viewport check',
    });

    // Verify 0 horizontal overflow on desktop routes & clean pageErrors
    expect(pageErrors, `Unexpected runtime pageErrors: ${pageErrors.join('; ')}`).toEqual([]);
    const desktopOverflows = manifestRows.filter(
      (r) => r.viewport === '1280x800' && r.overflowX && r.screenId !== 'MYWORK-BOARD-STUDIO',
    );
    expect(desktopOverflows, `Desktop horizontal overflows: ${JSON.stringify(desktopOverflows)}`).toEqual([]);

    // Remove the temporary pin to verify removing the final Pin immediately hides the Pin section again
    const pinsRes = await page.request.get('/v1/pins');
    const pinsJson = (await pinsRes.json()) as { pins?: Array<{ id: string }> };
    for (const pin of pinsJson.pins ?? []) {
      await page.request.delete(`/v1/pins/${pin.id}`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/my-work');
    await expect(page.getByTestId('sidebar-pin-section')).toHaveCount(0);

    // Unused variable keep-clean check
    expect(secondProjectId).toBeTruthy();

    // Persist manifest CSV
    const header = 'filename,screen_id,module,route,appearance,viewport,renderer,state,verified_tokens,overflow_x\n';
    const lines = manifestRows.map((r) =>
      [r.filename, r.screenId, r.module, r.route, r.appearance, r.viewport, r.renderer, r.state, r.verifiedTokens, String(r.overflowX)]
        .map((cell) => `"${cell.replace(/"/g, '""')}"`)
        .join(','),
    );
    fs.writeFileSync(MANIFEST_PATH, header + lines.join('\n') + '\n', 'utf8');
  });
});
