import type { OrganisationRole } from '@cwos/domain';
import { fixedShortcuts } from '@cwos/ui';
import type { WorkspaceRoute } from '../routes';

export const HELP_CATEGORIES = ['Start here', 'Finding your way', 'Projects and files', 'Tasks, Schedule and Meetings', 'People and Contacts', 'Chat', 'Search and AI', 'Your account and settings', 'Keyboard shortcuts'] as const;
export type HelpCategory = (typeof HELP_CATEGORIES)[number];

export interface HelpTopic {
  id: string;
  category: HelpCategory;
  /** Pages whose ? button shows this topic. */
  pages?: string[];
  title: string;
  summary: string;
  roles?: OrganisationRole[];
  targetRoute?: WorkspaceRoute;
  targetLabel?: string;
}

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'create_project',
    category: 'Start here',
    title: 'Create your first Project',
    summary: 'Open Projects and choose New Project. With Project folder, type a name and choose where the new folder goes. With Use existing folder, choose the folder, and the Project takes its name. A Section is optional. In the desktop app Local Disk is ready at once, so nothing has to be connected first. A browser cannot make folders on your computer.',
    pages: ['projects'],
    targetRoute: { view: 'projects_browser' },
    targetLabel: 'Open Projects'
  },
  {
    id: 'home_navigation',
    category: 'Start here',
    title: 'Find your way around',
    summary: 'Home has AI & Search and the main areas. On every other page the sidebar takes you to Home, My Work, Library, Boards, Tasks, Schedule, Meetings and Chat, with your pins below. My Work has three views: Projects, Others for your own files outside Projects, and All for both. People and Contacts are on Home. Organisation Settings are on Home and in your account menu. The field in the header searches the open list, or everything where there is no list.',
    pages: ['home', 'projects']
  },
  {
    id: 'page_addresses',
    category: 'Finding your way',
    title: 'Send a colleague to a page',
    summary: 'Every page, Task, Meeting, Note, Board, person and Contact has its own address. Copy it from the browser, or choose Copy link in the menu of the item. It opens only for people who already have access. Back and reload keep your place.'
  },
  {
    id: 'back_and_up',
    category: 'Finding your way',
    title: 'Go back, or up to the folder above',
    summary: 'The arrows in the header go back and forward. Back returns to what you had open before, with the same folder, filters, chosen row and place in the list. Inside a folder, Up at the head of the page goes to the folder above. In Others the names of the folders stand beside it, and each opens that folder. The keys are Alt+Left, Alt+Right and Alt+Up, or Cmd+[, Cmd+] and Cmd+Up on a Mac.',
    pages: ['projects', 'work_space']
  },
  {
    id: 'details_tiles',
    category: 'Projects and files',
    title: 'List and Gallery',
    summary: 'Open View to choose List or Gallery. In My Work and in the Files of a Project one click chooses a file or folder, and a double click or Enter opens it. In List, folders unfold with the arrow beside them; choose a column name to sort, and drag the line beside it to change the width. Gallery shows one folder at a time, like Tiles in Windows. View also holds what is shown, Expand All, Collapse All and Reset View. Projects, My Work and Files each remember your view.',
    pages: ['projects', 'work_space', 'workspace']
  },
  {
    id: 'project_facts',
    category: 'Projects and files',
    title: 'The Projects page',
    summary: 'Projects stand in their Sections. Click the name or the picture of a Project to open it, and the arrow of a Section to fold it. Right-click a Project, or use its three dots, to pin, rename, change the cover, archive or move it to Trash. Each Project says when something in it last changed, such as a file, a Task or a Note. Description and Storage are off at first: turn them on under View. Renaming a Project does not rename its folder.',
    pages: ['projects']
  },
  {
    id: 'workspace_files',
    category: 'Projects and files',
    title: 'Your own files in My Work',
    summary: 'Others, in My Work, is for files and folders you use outside a Project. All shows them below your Projects. Where a folder lies on your computer stands in its Folder Details. In the desktop app choose Add, then Add Files or Add Folder. Your files stay where they are, nothing is copied, and only the folders you choose are read. Nobody else in your Organisation sees them there, not even an Owner. In a browser you see the same folders and files by name, and files open in the desktop app. Remove from My Work takes a file out of the list, and Undo brings it back. More… in the menu of a file holds what you need seldom. Stage, Progress and Restore Hidden Items are under View.',
    pages: ['workspace']
  },
  {
    id: 'add_to_projects',
    category: 'Projects and files',
    title: 'Add a file from My Work to a Project',
    summary: 'Right-click a file or folder in Others and choose Add to Projects, or choose several first. The Project then shows the same file, and the original stays where it is. People in the Project see its name, and for a folder the names of everything inside it. They open files with their own access to that storage. Your description, Stage and Progress stay private. In the desktop app you can make a real copy in a Project folder instead. Undo takes the entry away and never deletes the file. In a Project, Add from My Work does the same from the other side.',
    pages: ['workspace', 'work_space']
  },
  {
    id: 'convert_to_project',
    category: 'Projects and files',
    title: 'Convert your own files to a Project',
    summary: 'In Others, right-click a folder or file and choose Convert to Project, or choose several first. Type a name, and a Section if you like. The new Project shows the same files. Nothing is moved or copied, and they also stay in Others. From then on the people of the Project, and Admins and Owners, see their names, and for a folder everything inside it.',
    pages: ['workspace', 'projects']
  },
  {
    id: 'pin_anything',
    category: 'Finding your way',
    title: 'Pin what you use often',
    summary: 'Right-click a Project, folder or file and choose Pin, or open its three dots and choose it there. A Task, Note, Document, Board and Meeting have Pin in their menu too. It then shows under Pin in the sidebar, and stays in its own list as well. The sidebar always shows your pins, also when it is closed or you have no connection. Pins are yours only and follow your account. Drag them to change their order. A Pin disappears when you may no longer open the item. Unpin never deletes anything.',
    pages: ['projects', 'work_space', 'workspace', 'tasks']
  },
  {
    id: 'sidebar_collapse',
    category: 'Finding your way',
    title: 'Make the sidebar small, and settings menus',
    summary: 'Press Ctrl+\\ (Cmd+\\ on a Mac), or use the button at the start of the header, to show only the icons of the sidebar. Your choice is remembered. Settings, Profile and Help show their own menu. The first line of that menu takes you back to where you were.',
    pages: ['preferences']
  },
  {
    id: 'responsive_navigation',
    category: 'Finding your way',
    title: 'Use a small window, tablet or phone',
    summary: 'On a phone the button at the start of the header opens the sidebar, with every place and your account. File lists show the name and Stage, and a tap opens the details.'
  },
  {
    id: 'project_tabs',
    category: 'Projects and files',
    title: 'The tabs of a Project',
    summary: 'Every Project has the same tabs in the same order: Project Files, Overview, Project Tasks, Project Meetings, Project Library and Project Schedule. They show what belongs to this Project only. Overview holds the description, Notes, Documents and key facts. Documents are the final papers, such as contracts, permits and approvals. Working drawings belong in Project Files. More holds Team, Contacts and Export Project Data. In a narrow window the last tabs move under More. The Dashboard button beside the name shows what comes next, the Tasks, who is doing what and how far the files are.',
    pages: ['work_space', 'about', 'notes', 'documents']
  },
  {
    id: 'manage_sources',
    category: 'Projects and files',
    title: 'Disconnect, reconnect or forget a folder',
    summary: 'In Files, Documents, Library or My Work open the three dots and choose Manage Sources. Disconnect hides the files of a folder and keeps what was written about them. Reconnect brings back the same folder, and asks for it only when it is no longer there. Delete its details makes the app forget the folder for everyone, with descriptions, Stages and Progress. Your real files are never touched.',
    pages: ['work_space', 'documents', 'library']
  },
  {
    id: 'folders_in_the_list',
    category: 'Projects and files',
    title: 'Make, rename and delete folders',
    summary: 'In the desktop app right-click a folder and choose New Folder, Rename or Delete from Storage. Write the name in the list: Enter keeps it, Escape does not. The change is made in the real folder on your computer. Deleting asks first.',
    pages: ['work_space', 'workspace']
  },
  {
    id: 'keep_at_top',
    category: 'Projects and files',
    title: 'Keep the brief at the top',
    summary: 'In Notes or Documents, open the menu of an item and choose Keep at top. It heads the list for everyone in the Project and stands first on Overview. Pin is different: it puts something in your own sidebar only.',
    pages: ['about', 'notes', 'documents']
  },
  {
    id: 'select_files',
    category: 'Projects and files',
    title: 'Change many files at once',
    summary: 'Click a file, then hold Shift and click another to select everything between them. Ctrl (Cmd on a Mac) adds one file. On a phone, press and hold. A bar shows how many are selected and offers Stage, Progress, Move and Copy. Files that could not be changed are listed by name.',
    pages: ['work_space']
  },
  {
    id: 'list_keys',
    category: 'Projects and files',
    title: 'Move through a list with the keyboard',
    summary: 'A list is one stop for the Tab key. Up and Down move by row, Shift adds rows to the selection, Enter opens and Space shows the details of a file. Right unfolds a folder or moves into the controls of a file, Left goes back to the folder, and Escape comes back to the row.',
    pages: ['work_space', 'tasks', 'contacts']
  },
  {
    id: 'move_copy',
    category: 'Projects and files',
    title: 'Move or copy files and folders',
    summary: 'Right-click a file or folder and choose Move to or Copy to. Pick the folder in the tree. The button names the folder before you confirm. A folder goes with everything in it. If the place has a folder with the same name, both are kept. When the folder is on different storage, everything is copied, checked, and only then deleted from its first place.',
    pages: ['work_space']
  },
  {
    id: 'hide_or_delete',
    category: 'Projects and files',
    title: 'Hide, Remove or Delete from Storage',
    summary: 'Hide takes a file out of the list for everyone, and the file stays in your storage. Undo follows at once, and Hidden items, under More, brings it back later. Remove takes away the link only. After Move, Undo or Ctrl+Z puts the real file back where it was, as long as it stayed in the same storage. Delete from Storage removes the real file, so it needs Full Access and asks first.',
    pages: ['work_space']
  },
  {
    id: 'open_in_browser',
    category: 'Projects and files',
    title: 'Open a file when you work in a browser',
    summary: 'A browser cannot open files on your computer or network. It shows where the file is. Choose Open in the desktop app, or Copy path and paste it into Explorer or Finder.',
    pages: ['work_space']
  },
  {
    id: 'storage_libraries',
    category: 'Projects and files',
    title: 'Where your Project files are kept',
    summary: 'Local Disk is built into the desktop app. A network drive, Google Drive, OneDrive or Dropbox is optional. Use the folder that Google Drive, OneDrive or Dropbox keeps on your computer or, where it is offered, sign in and choose one folder. Files from a sign-in open on the page of that service. Owners and Admins connect them in Organisation Settings, Connections, which is the only storage page. Your files stay where they are, and Creative Work OS reads only the folders you choose. A folder on one computer is not available on another until someone chooses it there.',
    pages: ['org_settings']
  },
  {
    id: 'customise_layout',
    category: 'Projects and files',
    title: 'Arrange the Dashboard and About',
    summary: 'On the Dashboard or Overview of a Project open the three dots beside its name and choose Customise layout. Drag a panel by its handle, or focus the handle and use the arrow keys. Panels can also be resized, folded or hidden. The arrangement is yours only, and Reset brings back the first one.',
    pages: ['dashboard', 'about']
  },
  {
    id: 'view_filter',
    category: 'Projects and files',
    title: 'Search, sort and filter a list',
    summary: 'The field at the top searches the list that is open, on every page. On Schedule it finds Events, Meetings and Reminders on any day, and choosing one goes there. On Overview, Dashboard and other pages without a list it searches everything. Sort and filters are under View or Filter at the right of the page name. Each filter that is on shows as a label above the list. Choose its cross to turn that one off.',
    pages: ['work_space', 'library', 'tasks']
  },
  {
    id: 'task_done',
    category: 'Tasks, Schedule and Meetings',
    title: 'Finish, delete and restore a Task',
    summary: 'Choose the circle at the start of a row to finish a Task, and Undo to bring it back to the Status it had. Deleting asks nothing, because the message has Undo and Trash, the bin at the top right, keeps the Task for 30 days. Tasks in the sidebar shows what is for you and your Teams, by day. Show done Tasks under the list brings back the finished ones.',
    pages: ['tasks']
  },
  {
    id: 'task_quick',
    category: 'Tasks, Schedule and Meetings',
    title: 'Add several Tasks in a row',
    summary: 'Choose New Task. Title, Project, Assignee and Due come first, and More fields has the rest. Create and add another saves the Task and keeps the Project, people and Due date for the next one.',
    pages: ['tasks']
  },
  {
    id: 'task_many',
    category: 'Tasks, Schedule and Meetings',
    title: 'Change several Tasks at once',
    summary: 'Hold Shift or Ctrl (Cmd on a Mac) and click Tasks, or choose Select in the menu of a row. The bar assigns them, sets a Due date or Priority, or marks them Done. Undo puts every Task back. Each person is told once.',
    pages: ['tasks']
  },
  {
    id: 'task_reassign',
    category: 'Tasks, Schedule and Meetings',
    title: 'Ask for a Task to be reassigned',
    summary: 'If you cannot change the Assignee, open the Task and choose Ask to reassign. You can suggest someone and add a note. The Assignee stays the same until a person who can edit the Task decides.',
    pages: ['tasks']
  },
  {
    id: 'schedule_new',
    category: 'Tasks, Schedule and Meetings',
    title: 'Plan an Event, Meeting or Reminder',
    summary: 'In Schedule choose New, then Event, Meeting or Reminder, or click an hour in the week. An Event is something at a time, such as a site visit. A Meeting also has an agenda and minutes. A Reminder only tells you. The line in the week shows the time now. The form opens at the side, so you still see the calendar. When more than two things happen at once, a button such as +2 lists the others.',
    pages: ['schedule', 'meetings']
  },
  {
    id: 'minutes_task',
    category: 'Tasks, Schedule and Meetings',
    title: 'Turn a line of the Minutes into a Task',
    summary: 'In Minutes, place the cursor on a line or select part of it and choose Make Task. Check the form and choose Create. The Task is linked to the Meeting.',
    pages: ['meetings']
  },
  {
    id: 'trash',
    category: 'Tasks, Schedule and Meetings',
    title: 'Bring back something you deleted',
    summary: 'Tasks, Notes, Events, Meetings and Boards stay in Trash for 30 days. Choose the bin at the top right of the same page, then Restore. Restoring a Meeting sends nothing.',
    pages: ['tasks', 'schedule', 'meetings', 'notes', 'boards']
  },
  {
    id: 'boards_tools',
    category: 'Tasks, Schedule and Meetings',
    title: 'Work on a Board',
    summary: 'Select, Add record, Image, Note, Section and Text are always visible, and More has the others, sorted by what they are for. A new item goes to a free place. Click an item to see what you can do with it. The three dots of the Board have Find, Comments, Set aside, full screen, a copy or print, and the background. On a phone move the Board with one finger. You can drop images and files on the Board. Add record lets you tick several records and add them together. A card of a Project file shows its Progress, and a card of a Task its Status. Choose another value on the card to change the file or Task itself, if you may edit it there. A record never gives anyone access to it.',
    pages: ['boards']
  },
  {
    id: 'contacts_reach',
    category: 'People and Contacts',
    title: 'Call or write to a Contact',
    summary: 'Contacts shows the phone number and email in the list. Choose one to call or write, or the copy button beside it. Search also finds a number or a company. An open Contact has Edit, and Archive, Report duplicate and more under the three dots. Archive can be undone.',
    pages: ['contacts'],
    targetRoute: { view: 'contacts' },
    targetLabel: 'Open Contacts'
  },
  {
    id: 'invite_people',
    category: 'People and Contacts',
    title: 'Invite people and write to them',
    summary: 'Admins and Owners choose Invite Member on the People page. Put a comma between several addresses. Each person gets an email with a link and joins as a Member. The People page says how many invitations wait for an answer. See invitations shows them, and sends an email again. Where no email service is set up, the app says so: then tell the person to sign up with the address you invited. Choose a person in the list to see their phone, email and Teams, and choose Message to open a chat.',
    pages: ['people'],
    targetRoute: { view: 'people' },
    targetLabel: 'Open People'
  },
  {
    id: 'rename_studio',
    category: 'Your account and settings',
    title: 'Change the name or logo of your studio',
    summary: 'Admins and Owners open Organisation Settings, Studio details, and choose Rename or Choose Logo. Everyone in the studio sees it at once. Contact details, Stages and the download of all data are on the same page.',
    pages: ['org_settings'],
    roles: ['owner', 'admin'],
    targetRoute: { view: 'org_settings', tab: 'general' },
    targetLabel: 'Open Studio details'
  },
  {
    id: 'primary_owner_gone',
    category: 'Your account and settings',
    title: 'The Primary Owner is not there any more',
    summary: 'There is always one Primary Owner. Only they can remove other Owners, hand the place on or delete the Organisation, so nobody inside the app can take it from them, also not several Owners together. If they can still sign in, they choose Transfer in Organisation Settings, Ownership. If not, write to the service that runs Creative Work OS for you. It checks who you are and that the studio agrees, and this can take some days. Everything else in the studio goes on as usual.',
    pages: ['org_settings'],
    roles: ['owner'],
    targetRoute: { view: 'org_settings', tab: 'management' },
    targetLabel: 'Open Ownership'
  },
  {
    id: 'people_permissions',
    category: 'People and Contacts',
    title: 'Roles, and access to Projects',
    summary: 'Admins and Owners change a role in People, Manage Members, in the menu of a person, and Undo takes it back. Owners are added in Organisation Settings, Ownership. The list of People shows who is an Owner or Admin. A role decides who runs the studio. Access to a Project is set in that Project, on its Team page.',
    pages: ['people', 'team'],
    targetRoute: { view: 'people' },
    targetLabel: 'Open People'
  },
  {
    id: 'folder_access',
    category: 'Projects and files',
    title: 'Who can open a folder',
    summary: 'With Full Access in a Project, right-click a folder in Project Files, Documents or Project Library and choose Who can open this. Pick people and Teams. For everyone else in the Project the folder is not there, also not in Search. Admins, Owners and people with Full Access always open it. People with View get a copy for reading when they open a file. To limit a single file, put it in a folder of its own.',
    pages: ['work_space', 'documents', 'library'],
    targetRoute: { view: 'projects_browser' },
    targetLabel: 'Open Projects'
  },
  {
    id: 'windows_access',
    category: 'Projects and files',
    title: 'The same access in Windows Explorer',
    summary: 'First set the Windows account of each person in People, Manage Members. Then open Manage Sources in the Project, in the desktop app on Windows, and turn on Same access in Windows for the folder. Windows then lets each person do there what the app lets them do, also outside the app. Edit includes deleting, because Windows does not tell the two apart. Keep the app open on that computer, so changes arrive. Turning it off brings back the permissions from before.',
    pages: ['work_space', 'people'],
    targetRoute: { view: 'people' },
    targetLabel: 'Open People'
  },
  {
    id: 'notify_later',
    category: 'Finding your way',
    title: 'Put a notification off',
    summary: 'Open the menu of a notification and choose Remind me later. It makes a normal Reminder with a link, which you find in Schedule, Reminders.',
    pages: ['notifications']
  },
  {
    id: 'ai_window',
    category: 'Search and AI',
    title: 'The AI & Search window',
    summary: 'Over Home the window floats. On other pages choose Ask or search at the bottom right, or press Ctrl+K (Cmd+K on a Mac) while you are not typing. The window then stands at the right, and you can go on working. A new conversation offers four ways to begin that fit the page. The arrows at the top right hide the panel and keep everything, also an answer that is being written. Your next question may refer to the one before, such as “When is it due?”. Resume conversation, under the field on Home, brings it back. The plus starts a new conversation. The name at the top left opens the earlier ones, where you can rename, pin and delete them. The three dots hold Search conversations, Full screen and Dock to side.',
    pages: ['home', 'search']
  },
  {
    id: 'customize_home',
    category: 'Finding your way',
    title: 'Choose what is on your Home',
    summary: 'On Home choose the pencil at the bottom right. Tick what you want there, drag to change the order, and choose Save. Reset brings back the first six. Only your own Home changes.',
    pages: ['home']
  },
  {
    id: 'search_results',
    category: 'Search and AI',
    title: 'Read search results',
    summary: 'The best match comes first, then Projects, Files, Notes, Tasks, Meetings, People and others. Choose the name to open that item. Show in Project takes you to its folder. The desktop app also looks inside text, PDF, Word, Excel and PowerPoint files on this computer and shows the words around what it found. That text is read here and sent nowhere. In a browser, files are found by name.',
    pages: ['home', 'search']
  },
  {
    id: 'search_private',
    category: 'Search and AI',
    title: 'What search can see',
    summary: 'Search is private to you. It covers only records you may open, and never your Gmail or Outlook. If something could not be searched, it says so.'
  },
  {
    id: 'sessions',
    category: 'Your account and settings',
    title: 'Sign out a lost computer',
    summary: 'Open Settings, Account & Security. Active sessions names each device and browser. Choose Sign Out beside one, or Sign Out All Other Devices. You may have to confirm who you are first.',
    pages: ['security'],
    targetRoute: { view: 'profile', tab: 'security' },
    targetLabel: 'Open Account & Security'
  },
  {
    id: 'shortcut_customisation',
    category: 'Keyboard shortcuts',
    title: 'See, search and change shortcuts',
    summary: 'Press ? outside a text field to open Settings, Keyboard shortcuts. Search the list, choose another key, or choose Disabled. A key that is in use shows which command has it, so two never clash. Shortcuts never run while you type.',
    pages: ['shortcuts'],
    targetRoute: { view: 'profile', tab: 'shortcuts' },
    targetLabel: 'Open Keyboard shortcuts'
  },
  {
    id: 'profile_theme',
    category: 'Your account and settings',
    title: 'Use the Profile menu',
    summary: 'Click your name at the foot of the sidebar, or your picture on Home, to open Profile, Settings, Theme, Help and Log out. Admins and Owners also find Organisation Settings there. In the small sidebar only your picture shows. Use the arrow keys to move through the menu. Click elsewhere or press Escape to close it.'
  },
  {
    id: 'terms_once',
    category: 'Your account and settings',
    title: 'Accept the Terms and Conditions',
    summary: 'You are asked once, after you sign in for the first time, or in the sign up form if you use email. Your workspace opens after you accept. Decline and sign out leaves your account signed out, and you are asked again next time. You are asked again only when a new version is published.'
  },
  {
    id: 'first_guide',
    category: 'Start here',
    title: 'Use, stop or restart the guide',
    summary: 'After your first sign in, Home offers a guide of five short steps. You can keep working while it is open. Close it with the cross or Escape and continue later from Home, or choose Skip. To see it again, choose Restart the guide on this page, or Restart guide in Settings, General.'
  },
  {
    id: 'page_tips',
    category: 'Start here',
    title: 'Tips on each page',
    summary: 'Rest the pointer on the name of a page, on a tab or on an entry of the sidebar, and a card says what it is for. On a phone the line stands below the name. A short tip also appears the first time you open some pages. Close it with the cross. To stop the guide and all tips, turn off Show guide and tips in Settings, General.'
  },
  {
    id: 'theme_appearance',
    pages: ['preferences'],
    category: 'Your account and settings',
    title: 'Change Theme: Light, Dark or System',
    summary: 'Open the Profile menu and choose Light, Dark or System beside Theme. The change applies at once and the menu stays open. System follows your device. Your choice is remembered on this device for your account and does not change your other devices.'
  },
  {
    id: 'inline_studio_stages',
    pages: ['work_space'],
    category: 'Projects and files',
    title: 'Add a Stage from the Files of a Project',
    summary: 'Open the Stage control of a file and choose Add Stage. Type a name and press Enter. Press Escape or Cancel to go back without adding it. The new Stage is available across every Project in your Organisation. Names must be unique.'
  },
  {
    id: 'configure_stages',
    pages: ['work_space'],
    category: 'Projects and files',
    title: 'Rename, reorder or deactivate Stages',
    summary: 'Open the Stage control of a file and choose Configure Stages. Drag a Stage, or use its up and down arrows, to reorder. Choose the pencil to rename: files that use the Stage show the new name. Deactivate stops offering a Stage, and files that already use it keep it. Choose Save to apply reordering and deactivation.'
  },
  {
    id: 'stage_permissions',
    category: 'Projects and files',
    title: 'Who can change Stages',
    summary: 'Organisation Owners and Admins can add and configure Stages while online in an active workspace. Choosing a Stage for a file is separate and needs Edit or Full Access to the Project. If you can open the Stage list but do not see Add Stage, you can assign Stages but not configure them.'
  },
  {
    id: 'ai_use',
    pages: ['org_settings'],
    category: 'Search and AI',
    title: 'See how much AI your studio used',
    summary: 'Open Organisation Settings, Subscription & Billing. AI & Search shows how many questions AI answered this month for everyone in your Organisation. Trying the same question again counts once. Searches and failed requests are not counted.',
    roles: ['owner', 'admin']
  },
  {
    id: 'ask_search_suggestions',
    category: 'Search and AI',
    title: 'Suggestions while you type',
    summary: 'While you type, the field shows up to six things that fit your words, with what they are and their Project. Choose one to open it, with the mouse or the arrow keys and Enter. The first line asks AI, or searches where no AI service is set up. Escape closes the list. Search looks for your words in names, notes and agendas.',
    pages: ['home', 'search']
  },
  {
    id: 'search_processing',
    category: 'Search and AI',
    title: 'Stop or repeat an answer',
    summary: 'While an answer is written you see Thinking and the seconds. Choose Stop to end it. Under an answer are three buttons: Copy response, Pin chat and Retry response. When something fails, choose Try again.'
  },
  {
    id: 'loading_sync_indicators',
    category: 'Finding your way',
    title: 'Loading, offline and saving messages',
    summary: 'Grey placeholder rows mean a list is still loading, not empty. If a list cannot load you will see Try again where it is available. Offline appears at the top when there is no connection. Work marked Not sent yet or Saved on this computer is safe, and is sent after you reconnect.'
  },
  {
    id: 'dismiss_menus',
    category: 'Finding your way',
    title: 'Close menus and find right-click actions',
    summary: 'Click outside a menu or press Escape to close it. Unsaved Stage changes stay open until you choose Save or Cancel. Right-click a Task, file, folder or Project for its actions, or focus it and press Shift+F10. On touch devices use the visible actions button.'
  },
  {
    id: 'library_use',
    pages: ['library'],
    category: 'Projects and files',
    title: 'Library: files the whole studio reuses',
    summary:
      'Admins and Owners add folders with materials, details and templates. The files stay where they are. Open a folder with a double click, or a tap on a phone, and go back with Up at the top. Search looks at names, descriptions and folders. If you do not manage the Library, a file opens as a copy for reading, so nobody changes the file of the studio by accident. To use a file, choose Use in a Project in its menu, then the Project, Files or Library, and a folder. The desktop app makes a copy there, and the file in the Library stays as it is. The Library tab of a Project is only for that Project. The Gallery shows photos in the desktop app.',
    targetRoute: { view: 'library' },
    targetLabel: 'Open Library'
  },
  {
    id: 'platform_differences',
    pages: ['library'],
    category: 'Finding your way',
    title: 'Desktop app and web differences',
    summary:
      'Opening, renaming and moving files on your computer or NAS needs the Desktop app, and so does choosing Project or Library files for AI & Search. The web app shows the same Projects, Stages, Tasks, Chat and notes. Shortcuts use Alt on Windows and Option on a Mac (Ctrl or Cmd for copy, paste and search). In the Desktop app, Alt+Left and Alt+Right (Cmd+[ and Cmd+] on a Mac) go back and forward; browsers already do this. On phones and tablets, tap Menu for the workspace sidebar, press and hold a message or row for its actions, and use the move handles to rearrange panels.'
  },
  {
    id: 'return_home',
    category: 'Finding your way',
    title: 'Return to Home',
    summary:
      'Choose Home in the sidebar or your Organisation\'s name and logo at the top left, or press Alt+Shift+1 (Option+Shift+1 on a Mac) from any screen.'
  },
  {
    id: 'local_times',
    pages: ['schedule'],
    category: 'Finding your way',
    title: 'Times and dates',
    summary:
      'Schedule, Meetings, Tasks and Notifications show times in the time zone of your device. If a Reminder was set in another time zone, that zone is shown in brackets.'
  },
  {
    id: 'add_section',
    pages: ['projects'],
    category: 'Projects and files',
    title: 'Group Projects in Sections',
    summary: 'On Projects, choose Add Section beside New Project. Then drag a Project onto the Section, or right-click it and choose Move. Only people who can manage Sections see this button.',
    roles: ['owner', 'admin']
  },
  {
    id: 'archive_project',
    pages: ['projects'],
    category: 'Projects and files',
    title: 'Archive a Project and bring it back',
    summary:
      'Archive makes a Project read-only for everyone and moves it to Archived. Choose Undo in the message that follows, or open Projects, View, Archived Projects and restore it later. Files in your storage are not changed.'
  },
  {
    id: 'fixed_files_area',
    category: 'Projects and files',
    title: 'The Files area stays in place',
    summary:
      "Files is always the first tab of a Project and cannot be moved or hidden, so your files are always in the same place. You can still create, rename, move and organise files and folders in it as usual. Press Alt+Shift+W in a Project to go straight to it."
  },
  {
    id: 'chat_basics',
    pages: ['chat'],
    category: 'Chat',
    title: 'Send messages in Chat',
    summary:
      'Open Chat from the workspace sidebar, below Meetings, or press Alt+Shift+0 from any screen. All chats are in one list, the newest first. On a computer your last chat opens beside it. All, People, Groups, Projects and Teams narrow it, and a number shows where something is unread. Choose New and click a name to write to that person, or start a group, or open the chat of a Project or Team you belong to. Right-click a chat and choose Pin to the top to keep it above the others with every filter. Archived chats are under the three dots beside New, and a new message brings one back. Press Enter to send and Shift+Enter for a new line. The count beside Chat shows messages you have not read. Chat is not shown on Home.',
    targetRoute: { view: 'chat' },
    targetLabel: 'Open Chat'
  },
  {
    id: 'chat_message_actions',
    pages: ['chat'],
    category: 'Chat',
    title: 'Reply, edit, delete or link a message',
    summary:
      'Point at a message for a thumbs up, Reply and more. Right-click it, or focus it and press Shift+F10, to reply, forward, react, pin, copy a link, create a Task or delete it. You can edit your own messages for 24 hours. In an empty message box, press the Up arrow to edit your last message. A copied link opens the message only for people who can see that conversation.'
  },
  {
    id: 'chat_offline',
    category: 'Chat',
    title: 'Messages sent without a connection',
    summary:
      'A message written while you are offline shows as waiting. Waiting messages stay on this device, even after a reload, and are sent in order once you reconnect. A message shows as sent only after the server accepts it. If you lose access to the conversation first, the message is marked Not sent.'
  },
  {
    id: 'chat_privacy_sharing',
    pages: ['chat'],
    category: 'Chat',
    title: 'Who can see Chat and shared items',
    summary:
      'Only people in a conversation can read it. Project and Team conversations follow current Project access and Team membership, so someone who loses access stops seeing new messages. When you share a Project, Task or file, people without access to it see only that an item is unavailable, not its name.'
  },
  {
    id: 'chat_files',
    pages: ['chat'],
    category: 'Chat',
    title: 'Send files in Chat',
    summary:
      'Choose Add attachment, then Upload a file or File, Task or Project from here. Uploads are off until an Organisation Admin or Owner turns on Allow file uploads in Chat in Organisation Settings. Unsupported file types are listed before you send, and you can remove them.'
  },
  {
    id: 'chat_notifications',
    pages: ['notifications_settings'],
    category: 'Chat',
    title: 'Chat notifications and read receipts',
    summary:
      'In Settings, Notifications, choose whether Chat notifies you about all messages, mentions only or nothing, and whether others can see when you have read their messages. Notifications never include message text. To silence one conversation, right-click it in the list and choose Mute; you can also pin or archive it there.'
  },
  {
    id: 'chat_conversation_types',
    category: 'Chat',
    title: 'Direct, group, Project and Team conversations',
    summary:
      'Direct messages are between two people. Groups are for anyone you add, and only their members can read them. A Project conversation includes everyone with access to that Project, and a Team conversation includes the Team\'s current members. Being in a conversation never gives you access to a Project.'
  },
  {
    id: 'chat_settings_admin',
    category: 'Chat',
    title: 'Chat settings for your Organisation',
    summary:
      'In Organisation Settings, Admins and Owners choose whether Chat accepts file uploads and how long messages are kept. Other Members cannot change these settings.',
    roles: ['owner', 'admin']
  },
  {
    id: 'drag_and_drop',
    category: 'Finding your way',
    title: 'Move items by dragging',
    summary:
      'Drag Projects, Tasks, Schedule items and files onto a valid destination. Select several items first to move them together; the preview shows how many. Places that cannot accept the items are marked, and lists scroll when you drag near their edge. Press Escape to cancel a drag. To copy a file into another folder instead of moving it, hold Ctrl or Alt as you drop. Moving files to another folder asks you to confirm first.'
  },
  {
    id: 'personal_order',
    pages: ['notes', 'boards'],
    category: 'Finding your way',
    title: 'Arrange Notes and Boards in your own order',
    summary:
      'In a Project\'s Notes list, open View and choose My order, then drag a Note by its handle, or focus the handle and use the arrow keys. New Notes appear at the top until you move them. In Boards, drag your own Boards the same way. Your order is personal, follows you to other devices and does not change anyone else\'s view. Boards shared with you keep their owner\'s order.'
  },
  {
    id: 'drop_files',
    pages: ['work_space'],
    category: 'Finding your way',
    title: 'Drop files from your computer',
    summary:
      'Drop files from your computer onto an open Chat conversation or onto AI & Search. Only the files you drop are used. If they cannot be accepted, nothing is sent and a message explains why.'
  },
  {
    id: 'resize_sidebar',
    category: 'Your account and settings',
    title: 'Resize the sidebar',
    summary:
      'Drag the edge of the sidebar to make it wider or narrower, or focus the edge and use the Left and Right arrow keys.'
  },
  {
    id: 'ai_attachments',
    category: 'Search and AI',
    title: 'Attach something to a question',
    summary: 'Choose the plus beside the field. Add files and photos takes files from your computer, and you can also drop them or paste a screenshot. Attach from My Work lets you choose Projects, Tasks, Notes, Meetings, files and more. A file the app cannot read goes along by its name and details only, and says so. What you attach is sent with that one question to the AI service named under it.',
    pages: ['home', 'search']
  },
  ...fixedShortcuts.map((shortcut, index): HelpTopic => ({
    id: `fixed_shortcut_${index}`,
    category: 'Keyboard shortcuts',
    title: shortcut.label,
    summary: `Windows and Linux: ${shortcut.windows}. Mac: ${shortcut.mac}. Works in ${shortcut.scope}.`
  })),
  {
    id: 'quick_start_member',
    category: 'Start here',
    title: 'What My Work shows',
    summary:
      'My Work has three views. Projects lists every Project you can open, and Projects I work on under View shows only yours. Others holds your own files outside Projects. All shows the Projects you opened last and your own files on one page.',
    targetRoute: { view: 'workspace' },
    targetLabel: 'Open My Work'
  },
  {
    id: 'file_keyboard_actions',
    category: 'Projects and files',
    title: 'Rename a file or open its context menu',
    summary:
      'Focus the file or folder row and press F2 when Rename is available, or press Shift+F10 for contextual actions. Click elsewhere or press Escape to dismiss a menu. Use the visible Actions button on touch devices. File operations depend on your access to the storage location and on the platform.'
  },
  {
    id: 'send_invitations',
    pages: ['schedule', 'meetings'],
    category: 'Tasks, Schedule and Meetings',
    title: 'Save, then Send invitations',
    summary:
      'Saving an Event or Meeting tells nobody. Choose Send to review who gets a new invitation, an update or a cancellation, and then confirm. People outside your Organisation get an email with a calendar file and a page where they can answer without an account. If your studio receives mail for it, their answer in Gmail or Outlook shows here as well.'
  },
  {
    id: 'repeating_items',
    pages: ['schedule'],
    category: 'Tasks, Schedule and Meetings',
    title: 'Change a repeating Event or Meeting',
    summary:
      'When you change, move, cancel or delete one, choose this one, this and future ones, or the entire series. In Week, drag an item to another day or hour, or drag its lower edge to change the end. With the keyboard, focus the item and press Alt with an arrow key.'
  },
  {
    id: 'item_attachments',
    category: 'Projects and files',
    title: 'Attach a file to an Event or Meeting',
    summary:
      'Add attachment links a file that is already in a Project or the Library. It is not copied or uploaded, and the link gives nobody access to the file. People who cannot open the file see that there is one, but not its name.'
  },
  {
    id: 'brief_me',
    pages: ['home'],
    category: 'Search and AI',
    title: 'Brief Me and What Needs Attention?',
    summary:
      'Type either one in AI & Search. Brief Me lists what is due and planned today and in the next 7 days. What Needs Attention? lists overdue and upcoming Tasks, unassigned Tasks in a Project, and changes you have not sent. Both list current records by fixed rules. You can also type a reminder, for example "Remind me to call the client tomorrow at 5pm". Nothing is created until you save the form.'
  },
  {
    id: 'export_data',
    pages: ['org_settings', 'security'],
    category: 'Projects and files',
    title: 'Export your data',
    summary:
      'Export Project Data is in the Project menu for people with Full Access. Owners and Admins export the Organisation from Organisation Settings. Everyone can export their own data from My Profile, Account & Security. The ZIP contains Creative Work OS records and a list of your files. The files stay in your own storage.'
  },
  {
    id: 'offline_reading',
    pages: ['schedule', 'meetings'],
    category: 'Finding your way',
    title: 'Work without an internet connection',
    summary: 'You can read your Projects, Tasks, Schedule, Meetings, Contacts, Library and Boards without a connection. A Project, a Meeting or a Board has to be opened once on the same device first. You see what was loaded last. Tasks and Notes can be changed, and are sent when you are online again. The desktop app works like this for up to 14 days.'
  },
  {
    id: 'other_computer',
    pages: ['work_space', 'documents', 'library'],
    category: 'Projects and files',
    title: 'What On another computer means',
    summary: 'The folder of this file was added on a different computer. You see its name, but this computer does not know where it is. If you have the same folder here, for example on a network drive, open the file and choose Find it on this one.'
  },
  {
    id: 'file_previews',
    pages: ['work_space', 'documents'],
    category: 'Projects and files',
    title: 'See a file before you open it',
    summary: 'In the desktop app, File Details shows pictures, text, the first page of a PDF, and the start of Word, Excel and PowerPoint files. A DWG drawing shows the picture that was saved in it. If a file has none, Details says so. Previews are made on your computer and are sent nowhere.'
  },
  {
    id: 'note_files',
    pages: ['notes'],
    category: 'Projects and files',
    title: 'Attach a file to a Note',
    summary: 'Open the Note and choose Add Attachment. File of this Project attaches a file that is listed already. In the desktop app you can also choose any file on your computer, or save a copy of it in a Project folder first. Remove takes the file off the Note and never deletes the file.'
  },
  {
    id: 'mention_people',
    pages: ['meetings'],
    category: 'Tasks, Schedule and Meetings',
    title: 'Name someone in an Agenda or Minutes',
    summary: 'Type @ and choose a person, or use the Mention button. The person gets a notification. Only people who can open the Meeting are offered.'
  },
  {
    id: 'remind_others',
    pages: ['tasks', 'schedule', 'meetings', 'project_tasks', 'project_schedule', 'project_meetings'],
    category: 'Tasks, Schedule and Meetings',
    title: 'Remind yourself or someone else',
    summary: 'Open a Task, Event or Meeting and choose Add reminder. If you may change it, you can choose who is reminded: yourself, people who can open it, or a Team. A Team means the people in it now who can open it. They see who set the reminder. A reminder gives nobody new access.'
  },
  {
    id: 'copy_link',
    pages: ['notes'],
    category: 'Finding your way',
    title: 'Send a link to a Note, Event or Meeting',
    summary: 'Choose Copy Link in its menu and paste the link into a message. The link opens only for people who may see it already.'
  },
  {
    id: 'summarise_related',
    pages: ['notes', 'meetings'],
    category: 'Search and AI',
    title: 'Summarise with AI and Find related',
    summary: 'Both are in the menu of a Note or Meeting. Summarise with AI sends the text to the AI service after you agree, and changes nothing. Check the answer before you use it. Find related lists what is linked first, then what uses the same words. It works without AI.'
  },
  {
    id: 'subscription',
    pages: ['org_settings'],
    category: 'Your account and settings',
    title: 'Subscribe, change or cancel',
    summary: 'Open Organisation Settings, Subscription & Billing. Choose Subscribe Monthly or Subscribe Yearly. You see the price before you pay, and pay nothing before the trial ends. The price depends on how many active Members there are: more Members are billed at once for the rest of the period, fewer lower the next bill. After you cancel, everything works until the paid time ends.',
    roles: ['owner', 'admin']
  },
  {
    id: 'read_only',
    pages: ['org_settings'],
    category: 'Your account and settings',
    title: 'What read-only means',
    summary: 'When a trial or subscription ends, everyone can still look, search and export, but nothing can be changed. Subscribe to go on as before. After 90 days without a subscription the Organisation is deleted, and its Primary Owner can bring it back for 30 more days. Owners and Admins are told before. Files in your own storage are never deleted.'
  },
];
