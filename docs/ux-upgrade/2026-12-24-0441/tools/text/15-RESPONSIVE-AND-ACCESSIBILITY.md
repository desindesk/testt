# Phones and accessibility

## What was checked

`tools/access.tour.ts` opens 26 pages three times: light, dark, and as a phone with touch. It looks for controls without a name, identifiers used twice, the number of main headings, text contrast below 4.5 to 1, and targets smaller than 44 px. The raw results are in `evidence/accessibility/`.

- **Light and dark:** no control without a name, no identifier used twice. The dark links were too dark and are fixed. Three hints in empty table cells ("Add description", "Not set") are hidden on purpose until the row is pointed at or has the focus, and the tool lists them.
- **Chat** shows its main heading only after it has loaded, so the tool lists it as missing.
- **Phone:** small targets were found and fixed in the header, the lists, tabs, Help and the Dashboard. Left smaller on purpose: Calendar items, whose height is their length in time (Agenda has full rows), and switches, whose touch area is larger than their picture.
- **Width:** no page scrolls sideways on a phone. `adaptive-ui-responsive.spec.ts` checks this on several widths.
- **Keyboard:** lists, panels, menus, Details and dialogs are covered by `ux-shared-components.test.tsx` and `ux-upgrade.spec.ts`.
- **Less motion:** follows the setting of the device.

## Not checked

- A real phone or tablet.
- A real screen reader (NVDA, Narrator, VoiceOver).
- 200 % text size in Windows.
