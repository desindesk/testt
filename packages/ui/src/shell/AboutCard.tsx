import React, { useEffect, useRef, useState } from 'react';
import { Popover } from 'antd';
import {
  Bell, BillingIcon, BulletListIcon, DashboardIcon, DestinationIcon, FileTextOutlinedIcon, FolderIcon, GroupIcon, InfoIcon, MailIcon, MeetingsIcon, OrganisationIcon, PanelIcon, ProfileIcon, ProfileSettingsIcon,
  ProjectTileIcon, ReplyIcon, ScheduleIcon, ShieldIcon, KeyboardIcon, StorageIcon, TasksIcon, TextFileIcon
} from '../components/Icons';
import { currentShortcutKey, workspaceShortcutLabel, type WorkspaceShortcut } from '../components/workspaceShortcuts';

type Icon = React.FC<{ size?: number }>;
interface About { icon: Icon; title: string; text: string; command?: WorkspaceShortcut }
const place = (kind: React.ComponentProps<typeof DestinationIcon>['kind']): Icon => ({ size }) => <DestinationIcon kind={kind} size={size} />;

/** What each page and tab is for, in one place: the card on hover, the line on a phone and the icon of a tab all come from here. */
const PAGES = {
  home: { icon: place('home'), title: 'Home', text: 'Ask or search, and your shortcuts to the main places.', command: 'goHome' },
  my_work: { icon: place('my_work'), title: 'My Work', text: 'Your Projects, and your own files and folders.', command: 'goMyWork' },
  projects: { icon: ProjectTileIcon, title: 'Projects', text: 'Your studio’s Projects, with their files, folders, and teams.', command: 'goProjects' },
  others: { icon: FolderIcon, title: 'Others', text: 'Your own files and folders, outside Projects. Only you see them here.' },
  all: { icon: BulletListIcon, title: 'All', text: 'Your Projects, and your own files and folders below them.' },
  library: { icon: place('library'), title: 'Library', text: 'Files the whole studio reuses, such as standards and templates.', command: 'goLibrary' },
  boards: { icon: place('boards'), title: 'Boards', text: 'Pictures, notes and links to your work, side by side.', command: 'goBoards' },
  tasks: { icon: place('tasks'), title: 'Tasks', text: 'Tasks for you and your Teams. The others are in their Projects.', command: 'goTasks' },
  schedule: { icon: place('schedule'), title: 'Schedule', text: 'Your Events, Meetings and Reminders.', command: 'goSchedule' },
  meetings: { icon: place('meetings'), title: 'Meetings', text: 'Your Meetings, each with its agenda and minutes.', command: 'goMeetings' },
  chat: { icon: place('chat'), title: 'Chat', text: 'Messages with a person, a group, a Project or a Team.', command: 'goChat' },
  people: { icon: place('people'), title: 'People', text: 'Everyone in your studio. Clients and consultants are in Contacts.', command: 'goPeople' },
  teams: { icon: MeetingsIcon, title: 'Teams', text: 'People who work together. A Team can be added to a Project in one step.' },
  contacts: { icon: place('contacts'), title: 'Contacts', text: 'Clients, consultants and suppliers of your studio.', command: 'goContacts' },
  org_settings: { icon: place('org_settings'), title: 'Organisation Settings', text: 'Studio details, storage and subscription.', command: 'goSettings' },
  storage: { icon: place('storage'), title: 'Storage & Connection', text: 'Where the files of the studio are.' },
  notifications: { icon: place('notifications'), title: 'Notifications', text: 'What changed for you.', command: 'openNotifications' },
  settings: { icon: place('settings'), title: 'Settings', text: 'Your own preferences.' },
  help: { icon: place('help'), title: 'Help & Guides', text: 'Short answers, by subject.' },

  project_work_space: { icon: FolderIcon, title: 'Project Files', text: 'The folders and files of this Project. They stay in your own storage.' },
  project_about: { icon: PanelIcon, title: 'Overview', text: 'What this Project is about, with its Notes, Documents and key facts.' },
  project_project_tasks: { icon: TasksIcon, title: 'Project Tasks', text: 'Everything to do in this Project, and who does it.' },
  project_project_meetings: { icon: MeetingsIcon, title: 'Project Meetings', text: 'The Meetings of this Project, with agenda and minutes.' },
  project_project_library: { icon: TextFileIcon, title: 'Project Library', text: 'References only for this Project. What the whole studio reuses is in Library, in the sidebar.' },
  project_project_schedule: { icon: ScheduleIcon, title: 'Project Schedule', text: 'The Events, Meetings and Reminders of this Project.' },
  project_team: { icon: MeetingsIcon, title: 'Team', text: 'Who works on this Project, and what they may do.' },
  project_contacts: { icon: place('contacts'), title: 'Contacts', text: 'The clients, consultants and suppliers of this Project.' },
  project_settings: { icon: ProfileSettingsIcon, title: 'Project Settings', text: 'General details, storage, team, structure, export and lifecycle for this Project.' },
  project_dashboard: { icon: DashboardIcon, title: 'Dashboard', text: 'What comes next, open Tasks and the state of the files, at a glance.' },
  notes: { icon: FileTextOutlinedIcon, title: 'Notes', text: 'Decisions, site observations and briefs. Everyone in the Project can read them.' },
  documents: { icon: TextFileIcon, title: 'Documents', text: 'Contracts, permits and letters of this Project.' },

  chat_all: { icon: BulletListIcon, title: 'All chats', text: 'Everything in one list, the newest first.' },
  chat_direct: { icon: ProfileIcon, title: 'People', text: 'Chats with one person. Only the two of you read them.' },
  chat_group: { icon: GroupIcon, title: 'Groups', text: 'Chats with several people you choose. Only they read them.' },
  chat_project: { icon: FolderIcon, title: 'Projects', text: 'One chat for each Project, for everyone who may open it.' },
  chat_team: { icon: MeetingsIcon, title: 'Teams', text: 'One chat for each Team, for its members.' },

  calendar: { icon: ScheduleIcon, title: 'Calendar', text: 'Events and Meetings by month, week or day.' },
  reminders: { icon: Bell, title: 'Reminders', text: 'What you want to be told, and when.' },
  agenda: { icon: BulletListIcon, title: 'Agenda', text: 'What the Meeting is about. Write it before the Meeting.' },
  minutes: { icon: FileTextOutlinedIcon, title: 'Minutes', text: 'What was said and decided. Write it in the Meeting or after it.' },
  related_tasks: { icon: TasksIcon, title: 'Related Tasks', text: 'What has to be done because of this Meeting.' },
  members: { icon: ProfileIcon, title: 'Members', text: 'Everyone who can sign in to your studio.' },
  invitations: { icon: MailIcon, title: 'Invitations', text: 'Who was invited and has not joined yet.' },
  former: { icon: ReplyIcon, title: 'Former Members', text: 'People who left the studio. Their work stays.' },
  contact_people: { icon: ProfileIcon, title: 'People', text: 'The people you work with outside the studio, with phone and email.' },
  companies: { icon: OrganisationIcon, title: 'Companies', text: 'The firms your Contacts work for.' },

  'settings-info': { icon: ProfileIcon, title: 'My Profile', text: 'Your name, your photo and how people reach you.' },
  'settings-security': { icon: ShieldIcon, title: 'Account & Security', text: 'Your email, your password and where you are signed in.' },
  'settings-preferences': { icon: ProfileSettingsIcon, title: 'General', text: 'How the app looks, and the guide.' },
  'settings-notifications': { icon: Bell, title: 'Notifications', text: 'What tells you something, and how.' },
  'settings-shortcuts': { icon: KeyboardIcon, title: 'Keyboard shortcuts', text: 'The key for each command. You can change them.' },
  'settings-org-general': { icon: OrganisationIcon, title: 'Studio details', text: 'The name, the logo and the Stages of your studio.' },
  'settings-org-branding': { icon: OrganisationIcon, title: 'Branding', text: 'Organisation logo, name display on Home, and live preview.' },
  'settings-org-connections': { icon: StorageIcon, title: 'Storage', text: 'Local, Network and Cloud storage connected to this studio.' },
  'settings-org-billing': { icon: BillingIcon, title: 'Subscription & Billing', text: 'Your plan, your payments and how much AI is used.' },
  'settings-org-management': { icon: MeetingsIcon, title: 'Ownership', text: 'Who owns the studio, and deleting it.' },
  'settings-help': { icon: InfoIcon, title: 'Help & Guides', text: 'Short answers, by subject.' }
} satisfies Record<string, About>;

export type AboutId = keyof typeof PAGES;
export const ABOUT: Record<AboutId, About> = PAGES;
/** For lists whose ids are only known while running. */
export const aboutOf = (id: string): AboutId | undefined => (Object.hasOwn(PAGES, id) ? id as AboutId : undefined);

/** The icon and the name of a tab. The card with its description opens on hover. */
export const AboutLabel: React.FC<{ id: AboutId; children: React.ReactNode }> = ({ id, children }) => {
  const Icon = ABOUT[id].icon;
  return <span className="cw-about-label" data-about={id}><Icon size={14} />{children}</span>;
};

const OPENS_AFTER_MS = 400;
const CLOSES_AFTER_MS = 120;
/** A tab or a menu entry is larger than the words in it. */
const WHOLE = '.ant-tabs-tab, .ant-segmented-item, [data-about]';

/**
 * One card for the whole app: an icon, the name and what the place is for. It opens beside anything with `data-about`
 * under the mouse or reached with the keyboard, never by touch. A click closes it until the pointer has been elsewhere.
 */
export const AboutCards: React.FC = () => {
  const [at, setAt] = useState<{ id: AboutId; box: DOMRect; side: boolean } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer = 0;
    let current: Element | null = null;
    let clicked: Element | null = null;
    const find = (target: EventTarget | null) => {
      const whole = target instanceof Element ? target.closest(WHOLE) : null;
      const named = whole?.matches('[data-about]') ? whole : whole?.querySelector('[data-about]');
      const id = named ? aboutOf(named.getAttribute('data-about')!) : undefined;
      return whole && id ? { whole, id } : null;
    };
    const close = () => { window.clearTimeout(timer); current = null; setAt(null); };
    const openLater = (whole: Element, id: AboutId) => {
      window.clearTimeout(timer);
      current = whole;
      timer = window.setTimeout(() => { if (whole.isConnected) setAt({ id, box: whole.getBoundingClientRect(), side: Boolean(whole.closest('.cw-sidebar')) }); }, OPENS_AFTER_MS);
    };
    const onOver = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      if (event.target instanceof Node && card.current?.closest('.ant-popover')?.contains(event.target)) { window.clearTimeout(timer); return; }
      const found = find(event.target);
      if (found?.whole !== clicked) clicked = null;
      if (!found || clicked) {
        if (current) { window.clearTimeout(timer); timer = window.setTimeout(close, CLOSES_AFTER_MS); }
        return;
      }
      if (found.whole !== current) { setAt(null); openLater(found.whole, found.id); } else if (event.buttons === 0) openLater(found.whole, found.id);
    };
    const onDown = (event: PointerEvent) => { clicked = find(event.target)?.whole ?? null; close(); };
    const onFocus = (event: FocusEvent) => {
      const found = event.target instanceof Element && event.target.matches(':focus-visible') ? find(event.target) : null;
      if (found) openLater(found.whole, found.id); else close();
    };
    const onKey = () => close();
    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('blur', close);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('blur', close);
    };
  }, []);
  if (!at) return null;
  const { icon: Icon, title, text, command } = ABOUT[at.id];
  return (
    <Popover open arrow={false} placement={at.side ? 'rightTop' : 'bottomLeft'} content={(
      <div ref={card} className="cw-about-card" data-testid="about-card">
        <span className="cw-about-icon"><Icon size={18} /></span>
        <span>
          <strong>{title}{command && currentShortcutKey(command) ? <kbd>{workspaceShortcutLabel(command)}</kbd> : null}</strong>
          <span>{text}</span>
        </span>
      </div>
    )}>
      <span aria-hidden="true" style={{ position: 'fixed', left: at.box.left, top: at.box.top, width: at.box.width, height: at.box.height, pointerEvents: 'none' }} />
    </Popover>
  );
};
