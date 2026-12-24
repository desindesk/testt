import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';

export const workspaceShortcuts = {
  createTask: { label: 'Create Task', scope: 'any screen', key: 'T' },
  createMeeting: { label: 'Create Meeting', scope: 'any screen', key: 'M' },
  createEvent: { label: 'Create Schedule Event', scope: 'any screen', key: 'E' },
  createReminder: { label: 'Create Reminder', scope: 'any screen', key: 'R' },
  createNote: { label: 'Create Note', scope: 'a Project (Notes belong to a Project)', key: 'N' },
  createProject: { label: 'Create Project', scope: 'any screen', key: 'P' },
  createBoard: { label: 'Create Board', scope: 'any screen', key: 'B' },
  goHome: { label: 'Go to Home', scope: 'any screen', key: '1' },
  goMyWork: { label: 'Go to Workspace', scope: 'any screen', key: '2' },
  goTasks: { label: 'Go to Tasks', scope: 'any screen', key: '3' },
  goBoards: { label: 'Go to Boards', scope: 'any screen', key: '4' },
  goSchedule: { label: 'Go to Schedule', scope: 'any screen', key: '5' },
  goMeetings: { label: 'Go to Meetings', scope: 'any screen', key: '6' },
  goLibrary: { label: 'Go to Library', scope: 'any screen', key: '7' },
  goHelp: { label: 'Go to Help & Guides', scope: 'any screen', key: '8' },
  focusSearch: { label: 'Focus AI & Search', scope: 'any screen with a search bar', key: '9' },
  goChat: { label: 'Go to Chat', scope: 'any screen', key: '0' },
  goProjects: { label: 'Go to Projects', scope: 'any screen', key: 'K' },
  goPeople: { label: 'Go to People', scope: 'any screen', key: 'H' },
  goContacts: { label: 'Go to Contacts', scope: 'any screen', key: 'C' },
  goSettings: { label: 'Go to Settings', scope: 'any screen', key: 'S' },
  newConversation: { label: 'Start a conversation', scope: 'Chat', key: 'J' },
  searchChat: { label: 'Search conversations', scope: 'Chat', key: 'Q' },
  attachFile: { label: 'Attach a file', scope: 'Chat or AI & Search', key: 'U' },
  toggleSidebar: { label: 'Show or hide the sidebar', scope: 'any screen', key: 'Y' },
  customiseLayout: { label: 'Customise layout', scope: 'a Project Dashboard, About or a Project', key: 'L' },
  goFiles: { label: 'Go to Files (Project Work Space)', scope: 'a Project', key: 'W' },
  openNotifications: { label: 'Open Notifications', scope: 'any screen', key: 'O' },
  openProfile: { label: 'Open My Profile', scope: 'any screen', key: 'V' },
  openShortcuts: { label: 'Open the keyboard shortcuts list', scope: 'any screen', key: 'G' },
  togglePin: { label: 'Pin or unpin the focused item', scope: 'a focused file, folder or Project row', key: 'D' },
  togglePanel: { label: 'Expand or collapse the focused panel', scope: 'a Project Dashboard or About', key: 'Z' }
} as const;

/** Built into each screen and not customisable, because they follow the operating system. */
export const fixedShortcuts: Array<{ label: string; windows: string; mac: string; scope: string }> = [
  { label: 'Rename', windows: 'F2', mac: 'F2', scope: 'a file or folder' },
  { label: 'Copy, cut or paste a file', windows: 'Ctrl+C, Ctrl+X, Ctrl+V', mac: 'Cmd+C, Cmd+X, Cmd+V', scope: 'a file or folder in the Desktop app' },
  { label: 'Select all, or clear the selection', windows: 'Ctrl+A, Escape', mac: 'Cmd+A, Escape', scope: 'a file list' },
  { label: 'Open the context menu', windows: 'Shift+F10', mac: 'Shift+F10', scope: 'a focused row, message or file' },
  { label: 'Open the focused item', windows: 'Enter', mac: 'Enter', scope: 'a list' },
  { label: 'Undo or redo', windows: 'Ctrl+Z, Ctrl+Y', mac: 'Cmd+Z, Shift+Cmd+Z', scope: 'a text field or an open Board. Undo also takes back what the last message offers' },
  { label: 'Send a message, or add a line', windows: 'Enter, Shift+Enter', mac: 'Enter, Shift+Enter', scope: 'Chat' },
  { label: 'Edit your last message', windows: 'Up arrow', mac: 'Up arrow', scope: 'an empty message box in Chat' },
  { label: 'Close a menu, dialog or reply', windows: 'Escape', mac: 'Escape', scope: 'anywhere' },
  { label: 'Search with AI & Search', windows: 'Ctrl+K', mac: 'Cmd+K', scope: 'any screen with a search bar (in a Project, it searches that Project)' },
  { label: 'Show the keyboard shortcuts list', windows: '?', mac: '?', scope: 'anywhere outside a text field' },
  { label: 'Remove the focused item', windows: 'Delete', mac: 'Delete', scope: 'a focused file (removes it from Workspace or the Project; the file stays in storage), Task or Project; asks first where required' },
  { label: 'Reply to, or edit, the focused message', windows: 'R, E', mac: 'R, E', scope: 'a focused message in Chat' },
  { label: 'Next or previous Project section', windows: 'Alt+Page Down, Alt+Page Up', mac: 'Option+Page Down, Option+Page Up', scope: 'a Project' },
  { label: 'Back or forward', windows: 'Alt+Left, Alt+Right', mac: 'Cmd+[, Cmd+]', scope: 'anywhere (the browser provides this on the web)' },
  { label: 'Up to the folder above', windows: 'Alt+Up', mac: 'Cmd+Up', scope: 'a folder in Workspace, Project Work Space or Projects' },
  { label: 'Fold or unfold a folder', windows: 'Left, Right', mac: 'Left, Right', scope: 'a folder in a list' },
  { label: 'Move a panel, tab or Stage', windows: 'Arrow keys on its handle; Ctrl+Shift+Left or Right on a Project tab', mac: 'Arrow keys on its handle; Ctrl+Shift+Left or Right on a Project tab', scope: 'Customise layout, Configure Stages or Project tabs' },
  { label: 'Resize a panel', windows: 'Arrow keys on its resize handle; Home fits the content', mac: 'Arrow keys on its resize handle; Home fits the content', scope: 'Customise layout' }
];

export type WorkspaceShortcut = keyof typeof workspaceShortcuts;

export const workspaceShortcutKeys = ['B', 'E', 'J', 'M', 'N', 'P', 'Q', 'R', 'T', 'U', 'Y', 'C', 'D', 'G', 'H', 'K', 'L', 'O', 'S', 'V', 'W', 'X', 'Z', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
type ShortcutKey = typeof workspaceShortcutKeys[number];
type ShortcutOverrides = Partial<Record<WorkspaceShortcut, ShortcutKey | null>>;
const commands = Object.keys(workspaceShortcuts) as WorkspaceShortcut[];
const subscribers = new Set<() => void>();
let overrides: ShortcutOverrides = {};

export function currentShortcutKey(command: WorkspaceShortcut) {
  return overrides[command] === undefined ? workspaceShortcuts[command].key : overrides[command];
}

function publishOverrides(next: ShortcutOverrides) {
  overrides = next;
  for (const subscriber of subscribers) subscriber();
}

function subscribe(subscriber: () => void) {
  subscribers.add(subscriber);
  return () => { subscribers.delete(subscriber); };
}

const readOverrides = () => overrides;

function shortcutOverridesValid(candidate: ShortcutOverrides): boolean {
  const keys = commands.map((command) => candidate[command] === undefined
    ? workspaceShortcuts[command].key : candidate[command]).filter((key) => key !== null);
  return keys.every((key) => workspaceShortcutKeys.some((allowed) => allowed === key)) && new Set(keys).size === keys.length;
}

/** A command added later must not take a key this person already chose, so it starts disabled instead. */
function reconcileOverrides(saved: ShortcutOverrides): ShortcutOverrides {
  const chosen = new Set(Object.values(saved).filter(Boolean));
  const next = { ...saved };
  for (const command of commands) {
    if (next[command] === undefined && chosen.has(workspaceShortcuts[command].key)) next[command] = null;
  }
  return next;
}

export function useAccountWorkspaceShortcuts(accountId: string | null, desktop: boolean) {
  const platform = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform) ? 'mac' : 'alt';
  const storageKey = accountId ? `cwos-shortcuts:${accountId}:${desktop ? 'desktop' : 'web'}:${platform}` : null;
  useSyncExternalStore(subscribe, readOverrides, readOverrides);
  useLayoutEffect(() => {
    try {
      const saved: unknown = storageKey ? JSON.parse(localStorage.getItem(storageKey) ?? '{}') : {};
      const candidate = saved && typeof saved === 'object' && !Array.isArray(saved) ? reconcileOverrides(saved as ShortcutOverrides) : null;
      if (candidate && shortcutOverridesValid(candidate)) {
        publishOverrides(candidate);
      } else {
        publishOverrides({});
      }
    } catch {
      publishOverrides({});
    }
    return () => publishOverrides({});
  }, [storageKey]);

  const save = (next: ShortcutOverrides) => {
    if (!storageKey || !shortcutOverridesValid(next)) return false;
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      publishOverrides(next);
      return true;
    } catch {
      return false;
    }
  };
  return {
    assign: (command: WorkspaceShortcut, key: ShortcutKey | null) => save({ ...overrides, [command]: key }),
    reset: () => save({})
  };
}

export function workspaceShortcutLabel(command: WorkspaceShortcut): string {
  const modifier = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform) ? 'Option' : 'Alt';
  const key = currentShortcutKey(command);
  return key ? `${modifier}+Shift+${key}` : 'Disabled';
}

const registrations = new Set<{ command: WorkspaceShortcut; run: () => void; fallback: boolean }>();

/** The screen in front handles a command first. App-wide handlers are the fallback. */
const preferred = (handlers: Array<{ command: WorkspaceShortcut; run: () => void; fallback: boolean }>) => {
  const local = handlers.filter((handler) => !handler.fallback);
  return local.length ? local : handlers;
};

export function invokeWorkspaceShortcut(command: WorkspaceShortcut): boolean {
  const handlers = preferred(Array.from(registrations).filter((registration) => registration.command === command));
  if (handlers.length !== 1) return false;
  handlers[0]?.run();
  return true;
}

function dispatchShortcut(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.repeat) return;
  if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || event.getModifierState('AltGraph')) return;
  if (event.composedPath().some((target) =>
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input, textarea, select, [role="textbox"], [role="combobox"]'))
  )) return;
  // An Ant Design overlay that is playing its closing motion (a "-leave" motion class) no longer blocks shortcuts.
  if (Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"], dialog[open]'))
    .some((element) => element.getClientRects().length > 0 && !element.closest('[class*="-leave"]'))) return;

  const isMac = /Mac/.test(navigator.platform);
  const matching = preferred(Array.from(registrations).filter(({ command }) => {
    const key = currentShortcutKey(command);
    if (!key) return false;
    // Option produces symbols on macOS. Accept the corresponding physical key there.
    if (/^[0-9]$/.test(key)) return event.code === `Digit${key}`;
    return isMac ? event.code === `Key${key}` : event.key.toUpperCase() === key;
  }));
  if (matching.length !== 1) return;
  event.preventDefault();
  matching[0]?.run();
}

export function useWorkspaceShortcut(command: WorkspaceShortcut, enabled: boolean, run: () => void, fallback = false) {
  useSyncExternalStore(subscribe, readOverrides, readOverrides);
  const current = useRef(run);
  useLayoutEffect(() => { current.current = run; }, [run]);
  useLayoutEffect(() => {
    if (!enabled) return;
    const registration = { command, run: () => current.current(), fallback };
    if (registrations.size === 0) window.addEventListener('keydown', dispatchShortcut);
    registrations.add(registration);
    return () => {
      registrations.delete(registration);
      if (registrations.size === 0) window.removeEventListener('keydown', dispatchShortcut);
    };
  }, [command, enabled, fallback]);
}

/** "Label (Alt+Shift+X)" for tooltips, or just the label when the shortcut is turned off. */
export function withShortcutHint(label: string, command: WorkspaceShortcut): string {
  return currentShortcutKey(command) ? `${label} (${workspaceShortcutLabel(command)})` : label;
}

/** Re-renders when a person changes their shortcuts, so hints stay current. */
export function useShortcutHints() {
  useSyncExternalStore(subscribe, readOverrides, readOverrides);
}
