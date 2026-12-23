# Small screens and access

22 December 2026. Advice only. Nothing in the application was changed.

| Topic | Evidence | Finding | Standard | Do this | Suggestion |
|---|---|---|---|---|---|
| Names above fields | Observed | Event and Contact forms use placeholders as names | WCAG 3.3.2 | Labels above fields | [UX-134](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-134) |
| Escape and focus | Observed | New Event and File Details leave focus outside, three layers ignore Escape | WAI-ARIA dialog pattern | One rule | [UX-145](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-145) |
| Keyboard in lists | Observed | No arrow keys, about 150 stops | WAI-ARIA grid pattern | One stop for each list | [UX-110](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-110) |
| Moving an Event | Observed | Only by dragging | WCAG 2.5.7 | Edit form | [UX-124](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-124) |
| Tree and rows | Observed | Tree without items, long row names | WCAG 1.3.1 | Real items | [UX-148](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-148) |
| Target size | Observed | Tabs 22 px, buttons 24 px | WCAG 2.5.8: at least 24 px | 32 px and 44 px | [UX-143](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-143) |
| Covered controls | Observed | AI button covers row actions | WCAG 2.4.11 for focused controls | Free space, keep clear of the ⋯ column | [UX-137](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-137) |
| Reduced motion | Observed | Respected | WCAG 2.3.3 | Keep | — |
| Contrast | Observed earlier | Tags and tabs corrected. In Dark, white on red is 4.2:1 and the main button 3.5:1 | WCAG 1.4.3 | Darker shades of the same colours | — |
| Page titles | Observed | Library has no first-level heading | WCAG 1.3.1 | One for each page | [UX-143](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-143) |
| 1024, 768, 390 px | Observed | No sideways page scrolling. Work Space cuts columns on phones | WCAG 1.4.10 | Fewer columns | [UX-149](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-149) |
| 320 px, 200% and 400% zoom | To test | Not captured in this review | WCAG 1.4.10 | Test after the phone layout | — |
| Screen readers | To test | Not used in this review | All | NVDA and VoiceOver with a real person | [UX-148](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-148) |
| Touch and phone keyboard | To test | Only emulated | WCAG 2.5 | Real phones | [UX-149](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-149) |
| Long names, large lists | Partly observed | Long names are cut with …. 90 contacts make one long page |  | Tooltip with the full name, letters to jump to | [UX-134](../21-RECOMMENDATIONS-WITH-OPTIONS/CWOS-COMPLETE-SUGGESTIONS-WITH-REFERENCES.md#ux-134) |

“Observed” was seen or measured in the running product. “To test” is a possible problem that nobody has checked.

## Widths

| Width | Navigation | Tables | Layers |
|---|---|---|---|
| 1440 and more | Sidebar open | All columns | Side panel 400 px |
| 1024 to 1439 | Sidebar can collapse | Name, Stage, Progress first | Side panel 400 px |
| 768 to 1023 | Sidebar closed | Name, Stage, Progress | Panel covers the list |
| Below 768 | Menu icon, one tab row | Name and Stage, details on tap | Full page or sheet |

Pictures: [1024 px](../18-CURRENT-SCREENSHOTS/responsive-1024), [768 px](../18-CURRENT-SCREENSHOTS/responsive-768), [390 px](../18-CURRENT-SCREENSHOTS/responsive-390).

<a id="ux-148"></a>
## UX-148 Trees, rows and tabs need clearer structure

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Accessibility | Sidebar, lists, tabs | Structure | Use with a screen reader or keyboard | UX §44; WCAG 2.2 AA | Medium | Inconsistency |

**Decision:** Awaiting owner review. Continues UX-028 of the earlier review

**Today:** The sidebar says it is a tree but has no tree items. Rows are read out as one long text. Some tabs are 22 px high. Screen readers themselves were not tested.

![Existing application](../18-CURRENT-SCREENSHOTS/project/01-work-space.png)

**Problem:** Moving by level or by row is not possible. Affects: People using assistive tools. How often: Always. Principle: Accessibility.

**References**

1. [W3C: Authoring Practices 1.2](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/). Describes keys and focus for dialogs, menus, trees and grids. Good: One shared behaviour. Less good: Long document. For CWOS: Tree: arrows open, close and move by level.
2. [W3C: Target size (2.5.8)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Targets are at least 24 by 24 CSS pixels, or have enough space around them. Good: Fewer wrong clicks. Less good: A minimum, not a comfortable size. For CWOS: At least 24 by 24 px.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Real tree items, short row names and 32 px tabs. | Arrow keys move by level | Meets the locked rule. | None found. | Small to medium | None. Fits the current specification. |

No mockup. The change is described in words.

**Advice: option A.** The rule is already approved.

- **Expected gain:** Usable by more people.
- **Access:** This is the point.
- **Risk:** Needs a real screen reader test.

<a id="ux-149"></a>
## UX-149 On phones, pages are small desktops

| Module | Page | Component | Workflow | Specification | Priority | Type |
|---|---|---|---|---|---|---|
| Mobile | Phone width | Tables, menu, toolbars | Check a drawing on site | Product §25; UX §43 | Medium | Usability issue |

**Decision:** Awaiting owner review. Continues UX-022 of the earlier review

**Today:** Work Space cuts the Stage column. The menu button is the word “Menu”. Schedule needs five rows of controls before the first item, and the Add button of the last weekday cannot be reached.

![Existing application](../18-CURRENT-SCREENSHOTS/responsive-390/03-work-space.png)

More: [responsive-390/06-schedule.png](../18-CURRENT-SCREENSHOTS/responsive-390/06-schedule.png)

**Problem:** On site, people need three things fast: the drawing, the Task and the phone number. Affects: People on site. How often: Weekly. Principle: Design for context.

**References**

1. [Apple HIG: Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers). Use for a small amount of content, one at a time, and a sheet on small screens. Good: Clear limit. Less good: Apple platforms first. For CWOS: On small screens a popover becomes a sheet.
2. [OneDrive: Files On-Demand](https://support.microsoft.com/en-us/office/save-disk-space-with-onedrive-files-on-demand-for-windows-0e6860d3-d9f3-4971-b321-7092438fb38e). Icons show if a file is online only or on this device. Good: Answers “can I open this on site?”. Less good: Needs a reliable state from the provider. For CWOS: Show what can be opened here and now.
3. [Baymard Institute: Field label position](https://baymard.com/blog/mobile-form-usability-label-position). Labels work best above the field, most of all on phones. Good: Tested on real forms. Less good: Shop forms, not work tools. For CWOS: Labels above fields matter most on phones.

**Options**

| Option | What happens | Path | Good | Less good | Effort | Specification |
|---|---|---|---|---|---|---|
| A (advice) | Name and Stage only, details on tap. Toolbars fold into New, Filter and ⋯. A menu icon. | Project → drawing → details | Readable at arm’s length. | Other columns take a tap. | Medium | None. Fits the current specification. |
| B | As A, with a bottom bar: Tasks, Projects, New, Chat, Search. | Thumb → anything | One hand is enough. | A second navigation to maintain. | Large | New mobile navigation. |

Proposed design: [mobile.png](../19-PROPOSED-MOCKUPS/mobile.png)

**Advice: option A.** It fixes today’s layout. B should wait for real phone apps.

- **Expected gain:** The first item appears without scrolling.
- **Access:** 44 px targets.
- **Risk:** None found.
