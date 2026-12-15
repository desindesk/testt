# Design system compliance

Compared with `equilibrium-enhanced-design-system.zip` and the latest approved amendments.

| Rule | Status | Detail |
|---|---|---|
| Ant Design components and icons only | PASS | No new dependencies. Two icons added to the shared registry |
| No coloured accent edges | PASS | Removed from AI answers, alerts and Schedule items |
| No gradients or glow | PASS | Old gradient tokens remain defined but no product control uses them. The Boards grid background is functional |
| No sidebar active line | PASS |  |
| Single theme provider | PASS | Existing DesignSystemProvider |
| Dark mode | PASS | Existing design-system spec, plus the Profile menu. Not repeated at all widths |
| Native select boxes | NOT APPLICABLE | Some filters still use browser select boxes. This predates the task and was not restyled |

The design-system document required a 3px alert edge and a sidebar line. Those lines now match your amendments.
