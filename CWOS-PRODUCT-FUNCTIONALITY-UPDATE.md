# CWOS — Master Product Functionality Update Report
Implemented navigation refinement, Home Chat shortcut, 4-category Chat, Task Reassignment Request workflow, Add Existing Tasks to Boards reference controls, and verified Conditional Pinned Sidebar on official Ant Design 6.7.2.

## Changed & Added Files
- `packages/ui/src/shell/GlobalHeader.tsx` — Main header restricted to `Home`, `My Work`, `Projects`, `Library`; `People`, `Contacts`, and (Admin/Owner) `Organisation Settings` moved to permission-aware `Organisation` menu; Chat absent from header.
- `packages/ui/src/shell/HomeHub.tsx` & `packages/ui/src/shell/AdaptiveHome.tsx` — Home shortcuts updated to `My Work`, `Projects`, `Library`, `Chat` (`MessageOutlined`) across all 3 Home layout options.
- `apps/web/src/App.tsx` — Wired Home `chat` shortcut to the authoritative `{ view: 'chat' }` workspace.
- `packages/ui/src/chat/ChatWorkspace.tsx` — Updated Chat categories to `Members`, `Teams`, `Groups`, `Projects`.
- `packages/ui/src/tasks/TaskReassignmentAndBoardControls.tsx` & `packages/ui/src/index.ts` — Added `TaskReassignmentSection` (Request reassignment modal, Pending alert/tag, Withdraw, Approve & Reassign, Decline) and `TaskBoardReferenceSection` (Add to Board & Remove from Board reference-only controls).
- `tests/unit/product-functionality-update.test.tsx` & `tests/unit/adaptive-home-option03.test.tsx` — Unit tests covering all updated workflows.
