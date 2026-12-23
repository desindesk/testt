# Design system consistency

Ant Design 6.7.4 and the approved Color Foundation are used throughout. 637 buttons use the shared Button. 43 are native, mostly whole-row targets.

## Measured on the before screenshots

| Topic | Found | Assessment |
|---|---|---|
| Page titles | 20 px, weight 600. People uses 700. | One difference |
| Text sizes | 11, 12, 13, 13.5, 14 and 15 px | 13.5 px has no clear role |
| Button heights | 24, 28, 32, 36 and 39 px are common | Use 24 (sm) and 32 (md) in new work |
| Corner radius | 4 and 6 px for controls, 8 px for large, round for pills | Consistent |
| Main action colour | Carbon on every page | Correct |
| Coloured edges, gradients, glow | One in Notifications, now removed | Correct |
| Dates | Five formats before, one shared helper now. Task comments remain. | Nearly done |
| Icons | Ant Design icons. Emoji remain in some Board cards. | Nearly done |

## Rules broken

| Rule | Where | State |
|---|---|---|
| No fixed colours in tokens.css | A shadow behind one panel | Fixed |
| No decorative edge lines | Notifications | Fixed |
| WCAG 2.2 AA contrast | Tags, tabs, header | Fixed in Light |
| WCAG 2.2 AA contrast | White on Violet and Red | Decision [UX-017](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-017) |
| Icons only from Icons.tsx | Some Boards | Open [UX-030](../14-RECOMMENDATIONS/RECOMMENDATIONS-WITH-OPTIONS.md#ux-030) |

## Page pattern

Title at the left with one main action at the right. Tabs under the title, then search and View, then content. Details open at the right on a wide screen and full width on a phone.
