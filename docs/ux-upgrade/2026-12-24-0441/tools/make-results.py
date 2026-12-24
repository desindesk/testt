"""Facts for the reports that are not in register.py. Test numbers are the ones of the final run."""
import json, os, hashlib, re, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[3]
N = json.loads(sys.argv[1])  # unit, integration, security, e2e, diff
E = 'ux-upgrade.spec.ts'
C = [
 ['Type check and build', 'npm run build', 0, 'Pass', 'All packages, web, desktop, mobile'],
 ['Lint', 'npm run lint', 0, 'Pass', '2 old warnings, no error'],
 ['Unit tests', 'npm run test:unit', 0, f"{N['unit']} pass", ''],
 ['Integration tests', 'npm run test:integration', 0, f"{N['integration']} pass", 'Real server code with PGlite'],
 ['Security tests', 'npm run test:security', 0, f"{N['security']} pass", ''],
 ['Native tests', 'npm run test:native', 1, '37 pass, 2 fail, 1 skipped', 'The two failures come from this container: no system keyring, and the administrator may write to read-only folders'],
 ['Browser tests', 'npx playwright test', N['e2eExit'], N['e2e'], 'Run in three groups at once. storage-first-verification passed in a copy without its video, because the video program is not here. adaptive-ui-benchmark ran by itself'],
 ['Desktop journey', 'xvfb-run -a node docs/ux-upgrade/2026-12-24-0441/tools/desktop-journey.cjs', 0, '10 of 10 steps', 'Real Electron on Linux, real folders'],
 ['Accessibility check', 'npx playwright test -c …/tools/playwright.config.ts access.tour', 0, '26 pages, three times', 'Results in evidence/accessibility'],
 ['Windows installer, standard', 'npm run package:desktop', 0, 'Built', 'Not started on Windows'],
 ['Windows installer, Local Demo', 'npm run package:desktop -- --edition=local-demo', 0, 'Built', 'Not started on Windows'],
]
defects = [
 ['Blank page in the desktop app after a reload on a deep address', 'The app looked broken', 'The built page asked for its files next to the address, not from the root', 'Files load from the root', 'Desktop journey', 'ux-addresses-and-search.test.ts, desktop journey'],
 ['DWG and similar files could not be moved or dragged', 'Architects could not order their drawings', '"Search cannot read inside" was treated as "not available"', 'One shared test for "the file is there" in all file lists', 'Desktop journey', 'ux-shared-components.test.tsx'],
 ['No message in Notes when two people changed the same Note', 'One text could be lost without a word', 'The new Notes page did not draw the message', 'The message shows in Notes and in About', 'phase03-local-first-sync.spec.ts', 'the same test'],
 ['Choosing a filter closed the View panel and did nothing', 'Filters did not work with the mouse', 'The list of a field is drawn outside the panel and counted as a click outside', 'Lists and calendars of a field belong to their panel', E, E],
 ['A choice in the menu of a row also opened the row', 'Keep at top opened the Note', 'The click went on to the row', 'The menu of a row keeps its clicks', E, E],
 ['Details of a file did not take the focus', 'Arrow keys and Space did not work in it', 'A hidden box cannot take the focus', 'The box is transparent while it finds its place', E, E],
 ['Save stayed off after typing a time', 'A second click was needed', 'Ant Design reports a typed time only when the field is left', 'A complete time counts at once', 'phase12-tasks.spec.ts', 'the same test'],
 ['Projects changed their order after a reload', 'The list jumped', 'Device and server used different orders', 'By name everywhere', 'Pictures', 'review'],
 ['The settings menu lay over the page on phones', 'The title could not be read', 'It took the place rules of the sidebar', 'One row that scrolls sideways', 'Pictures', 'adaptive-ui-responsive.spec.ts, pictures'],
 ['More tools of a Board were cut off', 'The first tools could not be reached', 'The menu was higher than the page', 'Two columns, above the header of the Board', 'Pictures', E],
 ['Links were hard to read in the dark theme', 'Contrast 4.0 to 1', 'The normal link blue is too dark there', 'The lighter blue of the same palette', 'Accessibility check', 'accessibility check'],
 ['Small targets for fingers in the header, Help and Dashboard', 'Easy to miss', 'Sizes for a mouse', '44 px for touch', 'Accessibility check', 'accessibility check'],
 ['Two main headings in Project Documents and Library', 'Unclear for a screen reader', 'The page used the heading of the whole app', 'Second level inside a Project', 'Accessibility check', 'accessibility check'],
]
R = {
 'commands': C, 'totals': N['totals'], 'diff': N['diff'],
 'testNotes': """Tests that described the old design were changed to the approved new one, for example "New Event" became "New, Event". None was skipped, and none checks less than before. Where a control went away, the test now checks that it is not offered.

New tests: `ux-upgrade.spec.ts`, `ux-addresses-and-search.test.ts`, `ux-shared-components.test.tsx`, and new cases in `phase12-tasks-api.test.ts` and `visual-boards-api.test.ts`.""",
 'defects': [[i + 1, *d, 'Fixed'] for i, d in enumerate(defects)],
 'journeysNotRun': {'J37': 'Reconnecting needs a drive that goes away and comes back. Covered by native tests only.'},
 'pagesNotRun': {'Founder Control Center': 'Not part of the recommendations and not opened in this work.'},
 'pageChecks': {'Work Space': 'light, dark, phone and desktop pictures; browser tests', 'Move, Copy, Rename': 'desktop journey with real files', 'Sign in': 'browser tests', 'Sign up and terms': 'browser tests, desktop journey', 'Password recovery': 'browser tests', 'Storage onboarding': 'desktop journey'},
 'components': [
  ['Button', 'components/Button.tsx', '32 px, 24 px in a row, 44 px for a finger. One filled button for each page or dialog', 'Everywhere'],
  ['Side panel', 'components/SidePanel.tsx', '400 px at the right, a full page on a phone. Focus goes in and back. Asks before typed text is lost', 'Task, Event, Meeting, Reminder, Contact, person, Team'],
  ['Message with Undo', 'components/Toast.tsx', 'One at a time, ten seconds with Undo, five without', 'Everywhere'],
  ['View panel and filter labels', 'components/ViewPanel.tsx', 'Sort, Filter, Show. Each filter that is on has its own cross', 'Work Space, Documents, Library, Tasks, Schedule, Meetings'],
  ['Selection bar', 'components/SelectionBar.tsx', 'Says how many. Offers only what all of them allow', 'Work Space, Documents, Library, Tasks'],
  ['Keys of a list', 'components/useRowKeys.ts', 'One tab stop, arrow keys, Right into a row, Escape out of it', 'Files, Tasks, Contacts, Notes'],
  ['Date and time fields', 'components/DateInput.tsx', '22 Dec 2026 and 16:02', 'Every form'],
  ['File dialogs', 'projects/FileParts.tsx', 'Folder tree, rename, delete, details, sources, the same in three lists', 'Work Space, Documents, both Libraries'],
  ['Record picker', 'boards/RecordPicker.tsx', 'Tick several, one button that says how many', 'Boards'],
  ['Empty page', 'components/DesignSystemPrimitives.tsx', 'One line of purpose, one step, no picture', 'Every list'],
  ['Dialog', 'components/Overlays.tsx', '480 px for text, 720 px for choosing', 'Everywhere'],
 ],
 'interactions': [
  ['Click', 'File row', 'Chooses the file', 'Up and Down', 'Tap shows the details', E, 'PASS'], ['Double click', 'File row', 'Opens the file, or says where it is in a browser', 'Enter', 'Open File in the details', f'{E}, desktop journey', 'PASS'],
  ['Shift and Ctrl click', 'Files, Tasks', 'Chooses several and shows the bar', 'Shift with arrows, Ctrl with Space', 'Long press, then tap', E, 'PASS'], ['Right click', 'Files, Tasks, tabs, Projects', 'The menu of the row', 'Shift+F10', 'Three dots', 'phase12-tasks.spec.ts, phase07-work-space.spec.ts', 'PASS'],
  ['Space', 'File row', 'Details beside the row', 'Space or Escape closes', 'Tap', E, 'PASS'], ['Drag', 'Project tabs, panels, Boards, Notes', 'Moves', 'Arrow keys on the handle, Arrange tabs', 'Arrange tabs', 'flexible-workspace.spec.ts, personal-ordering.spec.ts', 'PASS'],
  ['Drag', 'Files onto a folder', 'Moves the real file, Ctrl copies', 'Move to…', 'Move to…', 'native tests of the rules', 'PARTIAL'], ['Drag', 'Events in the calendar', 'Changes the time, with Undo', 'Alt with an arrow key', 'Edit', 'schedule-and-account.spec.ts', 'PASS'],
  ['Escape', 'Panels, menus, dialogs, details', 'Closes the top one and gives the focus back', 'Escape', 'Cross', f'{E}, ux-shared-components.test.tsx', 'PASS'], ['Delete', 'Task', 'Moves it to Trash with Undo', 'Delete', 'Menu', 'universal-shortcuts.spec.ts', 'PASS'],
  ['F2', 'File', 'Rename, only in the desktop app', 'F2', 'Menu', 'desktop journey', 'PASS'], ['Ctrl+\\', 'Everywhere', 'Hides or shows the sidebar', 'Ctrl+\\', 'Menu button', E, 'PASS'],
  ['Back and reload', 'Everywhere', 'Same page, record, filters and place', 'Alt+Left in the desktop app', 'Back of the phone', E, 'PASS'],
 ],
 'checklist': [
  ['Installer', 'Start Creative Work OS Local Demo Setup 0.1.0.exe on Windows. Choose More info, then Run anyway.', 'The app opens. The window title says Local Demo.', 'Build'],
  ['Storage', 'Open More, Organisation Settings, Connections.', 'One list. Local Disk is there without setup.', 'UX-101'], ['Projects', 'Choose New Project, type a name, choose a folder, choose Create Project.', 'A real folder with that name in Explorer.', 'UX-102'],
  ['Work Space', 'Copy some DWG and PDF files into that folder with Explorer. Open the Project again.', 'The files show in their folders, with one heading.', 'UX-106'], ['Work Space', 'Click one file, hold Shift and click another. Choose Move, then a folder.', 'The button names the folder. The files are there in Explorer.', 'UX-103, UX-108'],
  ['Work Space', 'Move a file from Local Disk to a network drive or a OneDrive folder.', 'A line says that the file is copied, checked and then deleted. It works.', 'UX-103'], ['Work Space', 'Choose a file and press Space, then Down, then Escape.', 'Details beside the row, then the next file, then back on the row.', 'UX-107, UX-110'],
  ['Work Space', 'Hide a file, then choose Undo.', 'The message says that the file stays in your storage. It comes back.', 'UX-109'], ['Browser and app', 'While the app is open, open http://127.0.0.1:47321 in a browser and double-click a file. Choose Open in the desktop app.', 'The standard app takes such links. The Local Demo does not register them, so here Copy path is the way. Tell us if this matters to you.', 'UX-111'],
  ['Everywhere', 'Open a Task, press F5 in the browser, then Back.', 'The same Task is still open, then the page before.', 'UX-112'], ['Project', 'Open More beside the tabs and choose Add to tabs for Tasks. Drag it to another place.', 'It stays there after a restart. A colleague does not see it.', 'UX-115'],
  ['Notes', 'Open the menu of the brief and choose Keep at top.', 'It is the first Note for everyone and shows in About.', 'UX-116'], ['Tasks', 'Create three Tasks with Create and add another.', 'Project, person and date stay.', 'UX-120'], ['Tasks', 'Choose the circle of a Task, then Undo. Delete one, then Undo.', 'Both come back. Nothing asked first.', 'UX-119, UX-122'],
  ['Schedule', 'Look at a week with three Events at the same hour, then at Month.', 'Two and +1. Every day in its right place.', 'UX-125, UX-126'], ['Schedule', 'Change the time zone of Windows and start the app again.', 'All times move to the new zone, also in Next.', 'UX-127'], ['Meetings', 'Write a line in Minutes and choose Make Task.', 'The Task has that text and belongs to the Meeting.', 'UX-129'],
  ['Boards', 'Open a Board, look at More, add three records at once.', 'Six tools and More. Three links are added.', 'UX-131, UX-132'], ['Contacts', 'Choose a phone number, then the copy button.', 'The phone app of Windows, then the number on the clipboard.', 'UX-134'], ['Search', 'Search for a Project name, then for nonsense.', 'Best match and groups. Then two buttons that help.', 'UX-135, UX-136'],
  ['Every list', 'Scroll to the end of a long list.', 'The AI button covers nothing there.', 'UX-137'], ['Settings', 'Open General, Notifications, Keyboard shortcuts, Account & Security.', 'Four pages in one menu. This computer is first in the sessions.', 'UX-139, UX-140'], ['Help', 'Choose ? on three different pages.', 'Help for that page.', 'UX-141'],
  ['Phone', 'Open the web app on a real phone. Tap a file, a Task and the menu.', 'Name and Stage only, details with a tap, nothing too small.', 'UX-149'], ['Theme', 'Switch to Dark and look through the main pages.', 'Everything can be read.', 'UX-143'], ['Screen reader', 'If someone uses one: move through Work Space and Tasks.', 'Short names, and the right row.', 'UX-148'],
 ],
}
def size(p): return f'{p.stat().st_size / 1e6:.0f}'
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
demo, std = ROOT / 'apps/desktop/release-local-demo/Creative Work OS Local Demo Setup 0.1.0.exe', ROOT / 'apps/desktop/release/Creative Work OS Setup 0.1.0.exe'
t = HERE / 'text/19-WINDOWS-BUILD-AND-INSTALLATION.md'
t.write_text(t.read_text().replace('@DEMOSIZE@', size(demo)).replace('@DEMOSHA@', sha(demo)).replace('@STDSIZE@', size(std)).replace('@STDSHA@', sha(std)))
(HERE / 'results.json').write_text(json.dumps(R, indent=1, ensure_ascii=False))
