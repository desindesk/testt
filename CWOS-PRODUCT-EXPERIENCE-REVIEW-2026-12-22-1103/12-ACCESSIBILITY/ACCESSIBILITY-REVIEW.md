# Accessibility review

Target: WCAG 2.2 AA. This was a scripted probe plus source and keyboard checks. It is not a certification.

| ID | WCAG 2.2 | Finding | Where | Evidence | State | Recommendation |
|---|---|---|---|---|---|---|
| A11Y-01 | 1.4.3 | Tags, tabs and current page text at 2.7 to 3.4:1 | Shared parts | Probe on 165 before screenshots | Fixed in Light and Dark | [UX-016](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-016) |
| A11Y-02 | 1.4.3 | White initials on Violet 3.0:1, white counts and labels on Red 3.9:1 | Avatar, Badge, danger Button | Same probe | Fixed in Light. In Dark counts are 4.2:1 and the main button 3.5:1. | [UX-017](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-017) |
| A11Y-03 | 2.5.8 | Text tabs are 22 px high | People, Contacts, Settings, Schedule | Same probe | Open | [UX-028](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-028) |
| A11Y-04 | 1.3.1, 4.1.2 | Tree role without tree items | Sidebar | Source and accessibility tree | Open | [UX-028](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-028) |
| A11Y-05 | 3.3.2 | Placeholder used as the only label | Event and Contact forms | Screenshots | Open. Fixed in New Meeting. | [UX-027](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-027) |
| A11Y-06 | 2.1.1, 2.5.7 | An Event can be moved only by dragging | Schedule | Source | Open | [UX-003](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-003) |
| A11Y-07 | 1.4.10 | No page scrolls sideways at 1024, 768 or 390 px | All pages | Probe | Pass |  |
| A11Y-08 | 2.4.11 | AI button covered focused actions | Tasks, Chat | Screenshots | Fixed | [UX-014](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-014) |
| A11Y-09 | 1.4.13 | Tooltip stayed over the notification panel | Header | Screenshots | Fixed | [UX-015](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-015) |
| A11Y-10 | 4.1.2 | Two select fields and some Board text buttons had no name in the probe | Boards, People | Probe | Open | [UX-028](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-028) |
| A11Y-11 | All | No screen reader was used and no person with a disability took part | All | None | Not tested |  |

## Contrast probe

Before, status tags, selected tabs and the current page name measured 2.7 to 3.4:1 in Light and 2.5 to 4.1:1 in Dark. All now measure at least 4.5:1 in both. After your approval, white initials and white counts in Light use the darker Violet and Red, and both now pass. Still below 4.5:1: white counts in Dark (4.2) and white on the blue main button in Dark (3.5), where Ant Design sets the colour; today’s number in Schedule (3.7); “Needs Attention” in orange (2.3); red due dates on dark cards (3.9 to 4.4); and secondary grey text in Dark (4.4), which is the official Ant Design value. Unavailable controls and days outside the month are exempt.
