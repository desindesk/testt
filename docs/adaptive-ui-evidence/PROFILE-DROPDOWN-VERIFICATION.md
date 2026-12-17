# Profile dropdown verification

Measured on computed styles in `tests/e2e/adaptive-ui-verification.spec.ts`, against the running app. Windows EXE: hover colours, Dark and Escape checked separately, PASS.

| # | Check | Status | Detail |
|---|---|---|---|
| 1 | Normal trigger has no visible outline | PASS | border transparent |
| 2 | Hover anywhere shows the full black pill | PASS | avatar, name and arrow each tested, `rgb(24, 33, 55)` |
| 3 | Lavender fill | PASS | `rgb(242, 240, 249)` |
| 4 | Name stays black in Light mode | PASS | computed colour |
| 5 | Hover does not open the menu | PASS | menu absent after 600 ms |
| 6 | Click opens the menu | PASS |  |
| 7 | Highlight stays while open | PASS |  |
| 8 | Moving into the menu keeps the highlight | PASS |  |
| 9 | Outside click closes | PASS |  |
| 10 | Escape closes and returns focus | PASS |  |
| 11 | No shift or resize | PASS | trigger and bell positions identical |
| 12 | Keyboard focus visible, arrow keys work | PASS |  |
| 13 | All icons are Ant Design | PASS | 7 icons in the menu |
| 14 | Real name and email shown | PASS | identity from the signed-in account |
| 15 | Long names truncate, with the full name in the tooltip and menu | PASS | 61-character name |
| 16 | Light, Dark and System apply at once | PASS | System follows the device setting |
| 17 | Choosing a Theme keeps the menu open | PASS |  |
| 18 | Theme persists after reload | PASS | per device and account, as before |

Dark mode outline is `rgb(244, 246, 251)`: PASS. Menu width is 272px: PASS. On touch, menu rows and Theme buttons are at least 44px (browser emulation): PASS.

Recording: `recordings/profile-hover-dropdown-theme.webm`. Screenshots: `screenshots/after/profile-*.png`.
