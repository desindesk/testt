# INTERACTION AND UX AUDIT

**Working in the browser fixture.** Opening a Board, individual selection, showing the contextual toolbar, Fit, placing new items without initial overlap, Set aside, restoration, opening More, Escape dismissal, mobile toolbar placement and one-finger pan. The four exercised browser scenarios also cover live record Progress/Status and offline pin visibility.

**Source-inspected commands.** Marquee and additive selection, group drag, edge resizing, keyboard nudging, zoom, snap to grid and objects, align/distribute, layer ordering, group/ungroup, clipboard operations, lock, duplicate and right-click are wired in VisualBoardStudio. Separate input-by-input usability results remain NOT VERIFIED. Copy of internal items and paste from the OS clipboard warrant distinct tests. Trackpad inertia and two-finger pinch need physical-device checks.

**Keyboard.** Ctrl/Cmd+A, C, X, D, G, Z and Y have branches. Arrow keys nudge; Shift changes the step. Delete/Backspace removes a selection. Escape and Enter have contextual meanings in find. Test text focus before claiming these commands work in every mode.

**Design system.** The selection bar puts bold, italic, duplicate and remove near a chosen note. The E2E checks that showing it preserves canvas bounds. The mobile tools leave room for the global AI pill. Shared visual language is diluted by direct icon imports, hardcoded control radii and component styling in the card renderer; distinguish stored artwork colours from interface chrome. Inspect keyboard focus, touch target sizes, screen-reader names, empty/error transitions, dark appearance and anchored popover collisions before assigning accessibility acceptance.

**Friction.** A File/Folder control that cannot retrieve the chosen original is worse than an unavailable action with a reason. A second Board-specific AI surface competes with the approved shared AI window. “Synced” invites trust in edits that the queue can drop. Address those before adding tools.

