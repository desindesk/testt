import { recs1 } from './recs1.mjs'; import { recs2 } from './recs2.mjs'; import { recs3 } from './recs3.mjs';
/** `pick` is the option that counts now: the owner's choice when there is one, otherwise the advice. */
export const recs = [...recs1, ...recs2, ...recs3].map((r) => { const chosen = /^([ABC])\. /.exec(r.owner ?? '')?.[1] ?? ''; const pick = chosen || r.rec; return { ...r, chosen, pick, effort: r[pick].effort }; });
export const top20 = ['UX-101', 'UX-103', 'UX-127', 'UX-124', 'UX-102', 'UX-112', 'UX-108', 'UX-104', 'UX-135', 'UX-119', 'UX-128', 'UX-143', 'UX-115', 'UX-110', 'UX-122', 'UX-120', 'UX-147', 'UX-129', 'UX-130', 'UX-137'];
export const easy20 = ['UX-109', 'UX-147', 'UX-122', 'UX-145', 'UX-142', 'UX-137', 'UX-136', 'UX-113', 'UX-131', 'UX-152', 'UX-146', 'UX-125', 'UX-133', 'UX-118', 'UX-132', 'UX-150', 'UX-144', 'UX-151', 'UX-119', 'UX-143'];
export const roadmap = [
['1. Trust', 'Things that are wrong or can cause a mistake with real files or times', ['UX-101', 'UX-102', 'UX-103', 'UX-127', 'UX-124', 'UX-109', 'UX-142', 'UX-139', 'UX-147']],
['2. Every day', 'Fewer steps in the work people repeat', ['UX-119', 'UX-122', 'UX-120', 'UX-104', 'UX-135', 'UX-136', 'UX-137', 'UX-108', 'UX-110', 'UX-145', 'UX-123']],
['3. One product', 'The same patterns everywhere', ['UX-115', 'UX-116', 'UX-113', 'UX-114', 'UX-128', 'UX-143', 'UX-112', 'UX-117', 'UX-105', 'UX-106', 'UX-125', 'UX-152', 'UX-146']],
['4. Depth', 'Stronger modules', ['UX-129', 'UX-130', 'UX-131', 'UX-132', 'UX-126', 'UX-134', 'UX-133', 'UX-121', 'UX-140', 'UX-141', 'UX-107', 'UX-111']],
['5. Finish', 'Polish and reach', ['UX-149', 'UX-148', 'UX-144', 'UX-150', 'UX-151', 'UX-118', 'UX-138']]
];
export const answers = [
['What is your honest professional opinion of CWOS?', 'A calm, serious product with a clear idea: the studio keeps its files, and CWOS keeps the work around them. Daily paths are short. Trust breaks in a few places that matter: two storage lists that disagree, a move dialog with a code, a meeting with two times on one page. Those are repairs, not a redesign. (UX-101, UX-103, UX-127)'],
['Does CWOS feel like one unified product?', 'Mostly in colour, words and page order. Less in behaviour: seven “New” buttons open five layouts, buttons have two sizes, and Boards works by its own rules. (UX-128, UX-143, UX-130)'],
['Which existing design decisions should remain unchanged?', 'Home without widgets. Work Space first. Real folders. Stage and Progress in the row. Chat below Meetings. The label Pin. The profile menu. Three separate verbs for Hide, Remove and Delete from Storage. No coloured edges or glow. Private by default.'],
['Which pages are unnecessarily complicated?', 'The Board editor (about 20 tools), Preferences (3,101 px), Help (98 topics), Schedule’s toolbar, Subscription & Billing. (UX-131, UX-140, UX-141, UX-125, UX-142)'],
['Which pages could become popovers?', 'None of today’s full pages. File Details and Event details are right as popovers and should stay so.'],
['Which pages could become drawers?', 'New Meeting. New Event, New Reminder and New Contact move there too, by your decision. Meeting itself stays a page, because it holds long writing. (UX-128)'],
['Which interactions should become inline?', 'Finishing a Task with a circle, and renaming a file in its row as in Explorer. (UX-119)'],
['Which tabs should be merged?', 'Members, Invitations and Former Members could be one list with a filter. Nothing in the Project row, because you want separate tabs. (UX-133)'],
['Which tabs should be repositioned?', 'Work Space, About and Notes are the default row. The rest sits under More, and each person can add or remove tabs. (UX-115)'],
['Which sections should be combined?', 'The two storage pages become one. Appearance shows twice on the Preferences page and should show once. (UX-101, UX-140)'],
['Which containers are unnecessary?', 'Cards around settings groups, the repeated table header of each folder, the frames around Overview sections. A card is for a thing that can be opened or moved. (UX-106)'],
['Which information should be progressively disclosed?', 'Rare Task fields, rare Board tools, keyboard shortcuts, help texts, calendar filters. (UX-120, UX-131, UX-140, UX-141, UX-125)'],
['Which actions should become more visible?', 'Edit Event, Undo after Hide and Delete, group actions on files, Sign out of other devices, Add to tabs. (UX-124, UX-109, UX-108, UX-139, UX-115)'],
['Which actions should move into contextual menus?', 'Duplicate and Trash on Boards, Remove from Organisation, Archive Team, Delete Reminder. (UX-130, UX-133, UX-152)'],
['Where would floating actions improve usability?', 'Only in one place: the bar that appears when several items are selected. The AI button stays floating by your decision and needs free space under lists. (UX-108, UX-137)'],
['Which icons are missing or confusing?', 'File types in Work Space and search are missing. AI has two pictures. Column arrows are hard to understand. The sidebar icon is easy to miss.'],
['Which components need standardisation?', 'Buttons, fields, page titles, side panels, View menus, date fields. The matrix has 39 components. (UX-143, UX-145, UX-105, UX-150)'],
['Which interactions behave inconsistently?', 'Escape, creating, deleting, sorting and filtering, selecting several items. (UX-145, UX-128, UX-122, UX-105, UX-121)'],
['Which navigation patterns are confusing?', 'Browser Back, the My Work sidebar inside Settings, the second storage page, and People only through Home. (UX-112, UX-114, UX-113)'],
['Which workflows have unnecessary steps?', 'First Project, several Tasks in a row, actions after a meeting, a file found by search, the Stage of many files. (UX-102, UX-120, UX-129, UX-104, UX-108)'],
['Which interactions feel unfamiliar?', 'Arrow keys do nothing in lists, Space does nothing on a file, a click in the middle of a file row opens a tag menu. (UX-110, UX-107)'],
['Which features are difficult to discover?', 'Dragging Project tabs, shortcuts, Trash under View, Show hidden items, reassignment (not connected). (UX-115, UX-122, UX-123)'],
['Which animations would improve the experience?', 'A check when a Task is done, a side panel that slides in, a soft tint on a new row. (UX-144)'],
['Which animations should be avoided?', 'Sliding tabs or weeks, bouncing, typing effects for AI, pictures that fly to the sidebar, anything longer than about 250 ms.'],
['Which confirmations are unnecessary?', 'Delete Task, because Trash keeps it for 30 days. You approved removing it. (UX-122)'],
['Which actions require stronger confirmation?', 'Remove a member should offer to hand over open Tasks. Disconnect storage should list the Projects it affects. Delete from Storage is strong enough and must stay. (Confirmation table)'],
['Which loading experiences need improvement?', 'Lists are honest already. Long file copies need a count and Cancel. Slow network folders need their own text. These two were not tested with real servers.'],
['Which empty states are unhelpful?', 'Trashed Projects, Former Members and “No attachments.” They say what is missing, not what to do. (UX-151)'],
['Which error messages need improvement?', 'The storage message in New Project, “open in the desktop app” in a browser, and the text for moves between storage places. (UX-102, UX-111, UX-147)'],
['Which competitor patterns should CWOS adopt?', 'Undo with 30-day Trash (Asana, Linear), Create more (Linear), selection bar (Asana, ClickUp), chips for filters (Google Drive), tabs with add, move and remove (Jira, Asana), grouped results (Newforma), a collapsible sidebar (Notion).'],
['Which competitor patterns should CWOS avoid?', 'Final delete without Trash (Todoist), a warning setting for each person (Microsoft To Do), 50 tabs for each project (Asana), endless toolbars (Miro), a second account home. Each of them adds choices without helping a studio.'],
['What makes CWOS feel unfinished?', 'Codes and engineering words, forms that do not save, numbered names such as “01 Current Home”, two button sizes, Boards without pictures. (UX-147, UX-142, UX-140, UX-143, UX-130)'],
['What would make CWOS feel premium and modern?', 'Consistent sizes, one rhythm of motion, pictures where work is visual, fewer solid buttons, instant Undo. Not new colours. (UX-143, UX-144, UX-130, UX-132)'],
['What would make CWOS easier for first-time users?', 'Storage inside New Project, honest search hint, help for the page you are on, a tip that shows how to add tabs. (UX-102, UX-136, UX-141, UX-115)'],
['What would make CWOS faster for experienced users?', 'Arrow keys, group actions, Create and add another, results that open the file, addresses for every page. (UX-110, UX-108, UX-120, UX-104, UX-112)'],
['What are the top 20 highest-impact UX improvements?', 'TOP20'], ['What are the top 20 easiest improvements?', 'EASY20'],
['What are the most important product-owner decisions?', 'You already decided storage, addresses, navigation, tabs, creating, Tasks, sizes and Preferences. Still open: group actions on files (UX-108), Make Task from Minutes (UX-129), pictures on Boards (UX-130), and what Billing shows until payment works (UX-142).'],
['What could be simplified without losing functionality?', 'See CWOS-SIMPLIFICATION-OPPORTUNITIES.md. Nothing in it removes a feature.'],
['How can CWOS become an exceptionally intuitive and professionally crafted creative workspace?', 'First make it trustworthy, then make daily acts one step long, then make every module behave the same. Test each step with two or three real studios. That last part matters most, because no real user took part in this review.']
];
export const simplify = [ // today, simpler, what stays, rec
['Two storage pages', 'One list, one page', 'Every connection', 'UX-101'], ['Seven New buttons with five layouts', 'One side panel', 'Every field, some behind More', 'UX-128'], ['Overview with three kinds of content', 'About, Notes, Documents', 'All content', 'UX-116'], ['Six fixed tabs and More', 'Three tabs, the rest under More', 'Every page', 'UX-115'], ['View menu with about 17 lines', 'Panel with four choices', 'Every filter', 'UX-105'], ['Five calendar filters and two New buttons', 'One Filter and one New', 'Every filter and type', 'UX-125'], ['About 20 Board tools', 'Six tools and More', 'Every tool', 'UX-131'], ['Three buttons on each Board card', 'Click the card, ⋯ for the rest', 'All actions', 'UX-130'], ['Table header for each folder', 'One header', 'All columns', 'UX-106'], ['Delete dialog and Trash for Tasks', 'Undo and Trash', '30 days', 'UX-122'], ['My Work sidebar in Settings', 'Settings menu only', 'Sidebar on work pages', 'UX-114'], ['98 open help topics', 'Categories, topics fold', 'All topics', 'UX-141'], ['One page of preferences', 'Three pages', 'All settings', 'UX-140'], ['Five billing sections', 'One until payment works', 'Plan, seats, AI use', 'UX-142'], ['Notice under each editor', 'Shown once', 'Text in Preferences', 'UX-146'], ['Second member list', 'Actions in ⋯', 'All actions', 'UX-133'], ['Eleven lengths of motion', 'Three', 'Reduced motion', 'UX-144']
];
