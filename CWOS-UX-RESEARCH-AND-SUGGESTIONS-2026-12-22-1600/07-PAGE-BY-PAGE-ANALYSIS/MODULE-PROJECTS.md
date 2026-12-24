# Projects

22 December 2026. Advice only. Nothing in the application was changed.

## Projects

![Existing application: Projects](../18-CURRENT-SCREENSHOTS/projects/01-projects-active.png)

- **For:** Find or create a Project
- **From top to bottom:** Title, tabs, sections with rows. 61 controls.
- **Right form?** Full page is right.
- **Keep:** Real sections. Undo after Archive.
- **Change:** AI button must not cover row actions.
- **Recommendations:** [UX-137](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-137), [UX-106](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-106)

## New Project

![Existing application: New Project](../18-CURRENT-SCREENSHOTS/probe-overlays/01-new-project.png)

- **For:** Create a Project
- **From top to bottom:** Dialog 480 px: name, section, storage.
- **Right form?** Dialog is right.
- **Keep:** Short.
- **Change:** Choose the location inside it.
- **Recommendations:** [UX-102](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-102)

## Project Dashboard

![Existing application: Project Dashboard](../18-CURRENT-SCREENSHOTS/project/07-project-dashboard.png)

- **For:** See the state of a Project
- **From top to bottom:** Cards that can be arranged. Tabs disappear.
- **Right form?** Page is right. Keep the tabs visible.
- **Keep:** Separate control, as specified. Personal layout.
- **Change:** Do not hide the tabs.
- **Recommendations:** [UX-118](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-118)

## Project header and tabs

![Existing application: Project header and tabs](../18-CURRENT-SCREENSHOTS/extra/01-project-more-menu.png)

- **For:** Move inside a Project
- **From top to bottom:** Name, Dashboard button, six tabs, More.
- **Right form?** Tabs are right. Fewer by default, personal order.
- **Keep:** Work Space first and fixed.
- **Change:** Three default tabs, the rest under More, Add to tabs.
- **Recommendations:** [UX-115](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-115)

## Overview

![Existing application: Overview](../18-CURRENT-SCREENSHOTS/project/08-project-overview.png)

- **For:** Brief, Notes and Documents
- **From top to bottom:** About, Notes and Documents as sections, each with View all.
- **Right form?** Split into About, Notes and Documents tabs. This is your decision.
- **Keep:** The idea that the brief lives with its papers.
- **Change:** Keep at top for brief and tender papers. Links in About.
- **Recommendations:** [UX-116](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-116)

## Project Team

![Existing application: Project Team](../18-CURRENT-SCREENSHOTS/extra/03-project-team.png)

- **For:** Who may see and edit
- **From top to bottom:** Linked Teams and people with access.
- **Right form?** Tab under More is right.
- **Keep:** Says that Teams never give Full Access.
- **Change:** Nothing beyond the tab change.
- **Recommendations:** [UX-115](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-115)

## Project Contacts

![Existing application: Project Contacts](../18-CURRENT-SCREENSHOTS/extra/02-project-contacts.png)

- **For:** Consultants of this Project
- **From top to bottom:** A list of linked contacts.
- **Right form?** Tab under More is right.
- **Keep:** Same records as Contacts.
- **Change:** Show phone and email.
- **Recommendations:** [UX-134](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-134)

## Project lifecycle

![Existing application: Project lifecycle](../18-CURRENT-SCREENSHOTS/projects/06-projects-trashed.png)

- **For:** Archive, Trash, restore
- **From top to bottom:** Filters beside Active.
- **Right form?** Filters are right. No extra page needed.
- **Keep:** Dialogs name the effect.
- **Change:** Empty states with an action.
- **Recommendations:** [UX-151](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-151)

## Suggestions for this module

| ID | Suggestion | Priority | Option | Effort | Decision | References |
|---|---|---|---|---|---|---|
| [UX-137](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-137) | The floating AI button covers row actions | High | A: Keep it and add space at the end of each page. | Small | Owner chose option A. Keep floating, add space (22 December 2026) | [W3C: Focus not obscured (2.4.11)](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html), [macOS Spotlight: Keyboard shortcuts](https://support.apple.com/guide/mac-help/spotlight-keyboard-shortcuts-mh26783/mac), [Raycast: Action panel](https://manual.raycast.com/action-panel) |
| [UX-106](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-106) | The column header repeats for every folder and group | Medium | A: One header that stays at the top while scrolling. Folders become light section rows. | Medium | Awaiting owner review | [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows), [Things 3: Selecting and moving items](https://culturedcode.com/things/support/articles/9651894/) |
| [UX-102](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-102) | New Project sends people away to connect storage | Critical | B: Three rows in one dialog: name, location, section. Location lists connected folders and has Choose folder… | Medium | Owner chose option B. Connect inside dialog (approved earlier, not built) | [Nielsen Norman Group: Modal and nonmodal dialogs](https://www.nngroup.com/articles/modal-nonmodal-dialog/), [Autodesk Docs: Folders and permissions](https://www.autodesk.com/learn/ondemand/module/set-folder-structures-and-permissions-in-autodesk-docs), [Windows File Explorer: Details pane](https://support.microsoft.com/en-us/windows/experience/fileexplorer/file-explorer-in-windows) |
| [UX-118](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-118) | The Dashboard hides the Project tabs | Low | A: Keep the separate control as specified. Leave the tabs visible. | Small | Awaiting owner review | [Monograph: Project management](https://monograph.com/features/project-management), [Microsoft 365: Admin center overview](https://learn.microsoft.com/en-us/microsoft-365/admin/admin-overview/admin-center-overview?view=o365-worldwide) |
| [UX-115](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-115) | Project tabs should be few, short and personal | High | B: Three tabs at first: Work Space, About and Notes. More ▾ lists Documents, Tasks, Schedule, Meetings, Library, Team and Contacts. Each has Add to tabs. Each tab except Work Space has Move left, Move right and Move to More, and can be dragged. Work Space is always first. | Medium | Owner chose option B. Work Space, About and Notes by default; everything else under More; each person can change the row; Work Space fixed (22 December 2026) | [Jira: Space navigation](https://support.atlassian.com/jira-software-cloud/docs/manage-and-customize-the-project-navigation/), [Asana: Project tabs](https://help.asana.com/s/article/project-customization-and-views?language=en_US), [Notion: Customize your sidebar](https://www.notion.com/en-gb/help/customize-your-sidebar) |
| [UX-116](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-116) | Overview becomes three tabs: About, Notes and Documents | High | B: Three tabs replace Overview. About holds the description and key facts. Notes and Documents are full pages. Keep at top holds the brief, requirements and tender papers at the head of each list. | Medium | Owner chose option B. Overview is replaced by About, Notes and Documents (22 December 2026) | [Apple Notes: Pin, folders, Recently Deleted](https://support.apple.com/en-ge/118442), [OneNote: Quick Notes](https://support.microsoft.com/en-au/office/create-quick-notes-0f126c7d-1e62-483a-b027-9c31c78dad99), [Asana: Project tabs](https://help.asana.com/s/article/project-customization-and-views?language=en_US) |
| [UX-134](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-134) | Contacts is a long list without phone numbers | Medium | A: Table with Name, Company, Role, Phone and Email. Click to call or copy. Labels above the form fields. | Small to medium | Awaiting owner review | [Nielsen Norman Group: Placeholders in forms](https://www.nngroup.com/articles/form-design-placeholders/), [Baymard Institute: Field label position](https://baymard.com/blog/mobile-form-usability-label-position), [Apple Contacts: Merge cards](https://support.apple.com/guide/contacts/merge-contact-cards-adrbk1456/mac) |
| [UX-151](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-151) | Empty pages say what is missing, not what to do | Low | A: One line of purpose, one button, and no picture for small lists. | Small | Awaiting owner review | [Nielsen Norman Group: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/), [Notion: Gallery view](https://www.notion.com/help/galleries) |

## Journeys that pass through

[J01 First-time studio owner onboarding](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j01), [J04 Connecting real storage](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j04), [J05 Creating a Project](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j05), [J13 Capturing a Note](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j13), [J24 Pinning frequently used resources](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j24), [J26 Asking AI a Project-related question](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j26), [J32 Updating Project access](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j32), [J40 Using the supported mobile application](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j40), [J43 Making the Project row your own](../03-CURRENT-USER-JOURNEYS/CWOS-COMPLETE-USER-JOURNEYS.md#j43)
