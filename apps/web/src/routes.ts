import type { MyWorkSection, ProjectDestination } from '@cwos/ui';

export type OrgSettingsTab = 'general' | 'branding' | 'connections' | 'billing' | 'management';
export type ProfileTab = 'info' | 'security' | 'preferences' | 'notifications' | 'shortcuts' | 'trash';

/**
 * Every page and open record of the workspace. `item` is the open record of
 * the page, `folder` the open folder, Section or Subsection. The address holds identifiers only, never a name, a folder or a question. Access is checked again by the
 * server whenever something is opened.
 */
export type WorkspaceRoute = (
  | { view: 'home' }
  /** My Work. All shows the Projects and the person's own files, Others the files alone. An open file or folder is always in Others. */
  | { view: 'workspace'; part?: 'others'; item?: string; folder?: string }
  | { view: 'my_work'; section: MyWorkSection; item?: string }
  | { view: 'projects_browser'; folder?: string }
  | { view: 'chat'; conversationId?: string; messageId?: string | null }
  | { view: 'project'; origin?: 'my_work' | 'projects'; projectId: string; destination: ProjectDestination; dashboardOpen: boolean; item?: string; folder?: string }
  | { view: 'library'; item?: string; folder?: string }
  | { view: 'people'; list?: 'members' | 'teams' | 'manage'; item?: string }
  | { view: 'contacts'; list?: 'people' | 'companies'; item?: string }
  | { view: 'org_settings'; tab: OrgSettingsTab }
  | { view: 'profile'; tab: ProfileTab }
  | { view: 'notifications' }
  | { view: 'help'; topic?: string }
);

const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const isId = (value: string | undefined) => (value && new RegExp(`^${ID}$`, 'i').test(value) ? value : undefined);

const PROJECT_PATHS: Record<ProjectDestination, string> = {
  work_space: 'work-space', about: 'about', notes: 'notes', documents: 'documents', project_tasks: 'tasks',
  project_schedule: 'schedule', project_meetings: 'meetings', project_library: 'library', team: 'team', contacts: 'contacts', settings: 'settings'
};
/** The longer names of older links still open the right place. About, Notes and Documents are parts of Overview. */
const OLD_PROJECT_PATHS: Record<string, ProjectDestination> = {
  overview: 'about', work_space: 'work_space', project_tasks: 'project_tasks', 'project-tasks': 'project_tasks',
  project_schedule: 'project_schedule', 'project-schedule': 'project_schedule', project_meetings: 'project_meetings',
  'project-meetings': 'project_meetings', project_library: 'project_library', 'project-library': 'project_library'
};
const SECTIONS: MyWorkSection[] = ['boards', 'tasks', 'schedule', 'meetings'];
/** The tabs of a Project whose folders have an address of their own. */
const FOLDER_TABS: ProjectDestination[] = ['work_space', 'project_library'];
const ORG_TABS: OrgSettingsTab[] = ['general', 'branding', 'connections', 'billing', 'management'];
const PROFILE_TABS: ProfileTab[] = ['info', 'security', 'preferences', 'notifications', 'shortcuts', 'trash'];

/** Others of My Work, and not All. */
export const inOthers = (route: WorkspaceRoute): boolean => route.view === 'workspace' && Boolean(route.part || route.item || route.folder);

export function pathOfRoute(route: WorkspaceRoute): string {
  const join = (...parts: Array<string | null | undefined>) => `/${parts.filter(Boolean).map((part) => encodeURIComponent(part!)).join('/')}`;
  const path = (() => {
    switch (route.view) {
      case 'home': return '/';
      case 'my_work': return join('my-work', route.section, route.item);
      case 'workspace': return join('workspace', inOthers(route) ? 'others' : null, route.item);
      case 'projects_browser': return '/projects';
      case 'project': return route.dashboardOpen ? join('projects', route.projectId, 'dashboard') : join('projects', route.projectId, PROJECT_PATHS[route.destination], route.item);
      case 'chat': return join('chat', route.conversationId, route.conversationId ? route.messageId : null);
      case 'people': return join('people', route.list === 'teams' || route.list === 'manage' ? route.list : null, route.item);
      case 'contacts': return join('contacts', route.list === 'companies' ? 'companies' : null, route.item);
      case 'org_settings': return join('org-settings', route.tab);
      case 'profile': return join('profile', route.tab);
      case 'help': return join('help', route.topic);
      case 'library': return join('library', route.item);
      default: return join(route.view);
    }
  })();
  const folder = route.view === 'projects_browser' || route.view === 'workspace' || route.view === 'library' || (route.view === 'project' && FOLDER_TABS.includes(route.destination) && !route.dashboardOpen) ? route.folder : undefined;
  return [path, [folder && `folder=${encodeURIComponent(folder)}`].filter(Boolean).join('&')].filter(Boolean).join('?');
}

/** Null when the address names nothing in the app. */
export function routeOfPath(raw: string): WorkspaceRoute | null {
  const url = new URL(raw, 'https://cwos.invalid');
  const [area = '', a, b, c] = url.pathname.split('/').filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch { return ''; }
  });
  const folder = isId(url.searchParams.get('folder') ?? undefined);
  switch (area.toLowerCase()) {
    case '': case 'home': return { view: 'home' };
    // Older links have the file right after /workspace.
    case 'workspace': { const item = isId(a === 'others' ? b : a); return { view: 'workspace', ...(a === 'others' || item || folder ? { part: 'others' as const } : {}), item, ...(folder ? { folder } : {}) }; }
    case 'pinned': return { view: 'projects_browser' };
    case 'my-work': {
      // My Projects was a second list of the same Projects. Its links open Projects.
      if (a?.toLowerCase() === 'my_projects') return { view: 'projects_browser' };
      const section = SECTIONS.find((id) => id === a?.toLowerCase()) ?? 'tasks';
      return { view: 'my_work', section, item: isId(b) };
    }
    case 'projects': {
      const projectId = isId(a);
      if (!projectId) return { view: 'projects_browser', ...(folder ? { folder } : {}) };
      const place = b?.toLowerCase() ?? '';
      const destination = (Object.keys(PROJECT_PATHS) as ProjectDestination[]).find((id) => PROJECT_PATHS[id] === place) ?? OLD_PROJECT_PATHS[place] ?? 'work_space';
      return { view: 'project', origin: 'projects', projectId, destination, dashboardOpen: place === 'dashboard', item: isId(c), ...(folder && FOLDER_TABS.includes(destination) && place !== 'dashboard' ? { folder } : {}) };
    }
    case 'chat': return { view: 'chat', conversationId: isId(a), messageId: isId(b) ?? null };
    case 'library': return { view: 'library', item: isId(a), ...(folder ? { folder } : {}) };
    case 'people': return a === 'manage' ? { view: 'people', list: 'manage' } : { view: 'people', list: a === 'teams' ? 'teams' : 'members', item: isId(a === 'teams' ? b : a) };
    case 'contacts': return { view: 'contacts', list: a === 'companies' ? 'companies' : 'people', item: isId(a === 'companies' || a === 'people' ? b : a) };
    case 'org-settings': return { view: 'org_settings', tab: a === 'subscription-and-billing' ? 'billing' : ORG_TABS.find((id) => id === a) ?? 'general' };
    case 'profile': return { view: 'profile', tab: PROFILE_TABS.find((id) => id === a) ?? 'info' };
    case 'notifications': return { view: 'notifications' };
    case 'help': return { view: 'help', topic: a && /^[a-z0-9_-]{1,60}$/i.test(a) ? a : undefined };
    default: return null;
  }
}

/** The page without its open record or conversation. Two places of one page share scroll and filters. */
export const pageOfRoute = (route: WorkspaceRoute): string =>
  route.view === 'project' ? `${route.projectId}/${route.dashboardOpen ? 'dashboard' : route.destination}`
    : route.view === 'my_work' ? `my_work/${route.section}` : route.view;

/** The page is about settings, so it shows its own menu instead of the places of the app. */
export const isSettingsRoute = (route: WorkspaceRoute): boolean => ['profile', 'org_settings', 'help'].includes(route.view);

/** The page name the ? button gives to Help. */
export function helpPageOf(route: WorkspaceRoute): string {
  if (route.view === 'my_work') return route.section;
  if (route.view === 'project') return route.dashboardOpen ? 'dashboard' : route.destination.replace('project_', '');
  if (route.view === 'profile') return { info: 'security', security: 'security', preferences: 'preferences', notifications: 'notifications_settings', shortcuts: 'shortcuts', trash: 'preferences' }[route.tab];
  return route.view === 'projects_browser' ? 'projects' : route.view;
}
