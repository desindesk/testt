# Component standardisation plan

Full list: [COMPLETE-COMPONENT-REGISTER.csv](COMPLETE-COMPONENT-REGISTER.csv) (114 rows).

| Component | Found | Do this | Exception |
|---|---|---|---|
| Button | Heights of 24 to 39 px were measured in the before set | Use sm and md only | Home tiles |
| Native button rows | 34 local uses with their own style | Give each a short name. Keep native, because an Ant button cannot hold a row layout. | Yes: rows, chips and drag handles |
| TextField | Used in sign in and settings only | Use with Field in all forms |  |
| Field | Missing in Event and Contact forms | Move to components and use everywhere ([UX-027](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-027)) |  |
| Input and TextArea | Placeholder labels | Wrap in Field | Search fields |
| RichTextEditor | Meeting minutes use plain text | Keep. Decide later about Minutes. | Meetings, by design |
| Select | None important | Keep |  |
| AssigneePicker | Meetings and Events use another picker | One member picker, collapsed ([UX-009](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-009)) |  |
| RecordPickerDialog | Boards has its own picker of twelve categories | Share the list row. Keep the Board categories. | Boards, by specification |
| DatePicker and TimePicker | Native inputs in New Meeting (fixed) | antd only |  |
| Checkbox | None important | Keep |  |
| SegmentedControl | Three direct antd uses | Use the shared one |  |
| Tabs | Schedule tabs sit differently. 22 px high. | One tab style, 24 px or more ([UX-028](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-028)) |  |
| Work Space table | A second table exists but is unused | Keep this one ([UX-033](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-033)) | Repeated headers, by specification |
| HierarchyTree | Roles incomplete | Complete the roles ([UX-028](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-028)) |  |
| PopoverMenu | View menus still use local panels with the shared hook | Use for all menus | Panels with form controls |
| ContextMenu | Labels were cut off (fixed) | Keep |  |
| Dialog | None important | Keep |  |
| ConfirmDialog | None left after Archive Project was corrected | Keep |  |
| Task side panel | Schedule and People build their own panel. Shared SidePanel is unused. | One panel shell |  |
| StatusPill and StatusTag | Text shade too light (fixed) | Keep |  |
| Count badge | White on Red is 4.2:1 in Dark | Fixed in Light ([UX-017](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-017)) |  |
| Avatar | None after the darker Violet | Keep ([UX-017](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-017)) |  |
| ToastUndoBanner | Used in only two places | Use after delete and archive ([UX-001](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-001), [UX-020](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-020)) |  |
| SemanticBanner | Notice is a second version in Tasks | Merge Notice |  |
| ListStatus | Missing in Schedule views (fixed) | Use for all lists |  |
| ContextualState | Two versions | Keep ContextualState |  |
| AskSearchComposer | None on Home now | Keep ([UX-008](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-008)) |  |
| PinToggle | None | Keep |  |
| Icons | Thirteen exported icons are unused. Some Boards still use emoji. | Remove unused after approval, replace emoji ([UX-030](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-030)) |  |

## Order

1. Move Field into the shared components and use it in the Event and Contact forms.
2. Use ConfirmDialog and ToastUndoBanner for archive and delete.
3. Raise tab height and complete the tree roles.
4. Use one member picker and one side panel shell.
5. Merge Notice into SemanticBanner, and EmptyState into ContextualState.
6. Replace emoji in Boards. Remove unused parts after you approve [UX-033](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-033).
