# Creative Work OS — Locked UX & Component Invariants (2026-12-29)

These rules are permanently locked by the product owner. Do not revert, bypass, or regress any of them in future changes.

## 1. Universal Two-Row Header & Toolbar
- Every applicable page uses the shared two-row `PageHead` layout (`packages/ui/src/components/PageHead.tsx`):
  - Row 1: Page title + info icon (left), Primary creation action (right).
  - Row 2: Page tabs / segmented switcher (left; on Projects: `Projects | Others | All | Archive icon`), Secondary actions + View + Settings/More (right).
- **Global Header (`GlobalHeader.tsx`):** Always includes Back, Forward, **Refresh** (between Forward and Search), Search, Offline status, Help, and **Notification bell** (with unread badge) — including on desktop Chat. Never put Refresh back inside `⋯` menus.
- **No Breadcrumbs & No Standalone Up Button:** Never render visible breadcrumb navigation bars or storage path bars (`PageNav` returns `null`), and never render standalone `↑ Up` buttons. Retain Back navigation and `Show Source Location`.

## 2. Universal Single-Action & Overflow Menu Rule
- Enforced at the shared component level in `PopoverMenu` (`Overlays.tsx`) and `OverflowMenu` (`OverflowMenu.tsx`) with `inferActionIcon` (`actionIcon.tsx`):
  - **0 actions:** Render `null` (no empty `⋯`, no reserved space).
  - **1 action:** Automatically render a direct Ant Design icon button with a descriptive Ant Design `Tooltip` (hover + focus), red `danger` styling when destructive, and confirmation dialogs preserved.
  - **2+ actions:** Retain the standard `⋯` overflow menu.
- Never show a `⋯` menu that only contains 1 action (e.g. Library `Manage Sources`, Documents `Manage Sources`, Chat `Archived chats`, Boards `Manage Sections`, Storage `Disconnect`).

## 3. Universal Manage Sections Rule & Section Visuals
- Wherever `+ Add Section` or `Add Subsection` is available (Projects, Others / Workspace, Boards), **Manage Sections** MUST also be available in the page-level Settings or `⋯` menu, using the single shared `ManageSectionsDialog` (`packages/ui/src/components/ManageSectionsDialog.tsx`).
- **Others `⋯` menu:** Includes `Add files in the desktop app…` (when applicable), `Manage Sections`, and `Manage Sources`.
- **Projects Settings menu:** `Trash`, `Export Project Data`, `Manage Sections`, `Manage Storage`. Never reintroduce `Project Display Settings`, `Section Management`, or `Storage Connections` labels.
- **No Decorative Section / Subsection Icons:** Section and subsection headers show only expand/collapse chevron, name, item count, and contextual menu — never folder or decorative section icons.
- **Hierarchy & Safe Removal:** Unlimited main sections; max 3 levels where nested subsections are supported; new subsections appear after direct items; removing a section always requires a red `Confirm` dialog and safely moves contents to the parent without deleting Projects, files, folders, or Board items.

## 4. Home Page Organisation Branding & Organisation Settings → Branding
- **Home Layout (centered vertical stack):**
  1. Organisation Logo: **80 × 80 px**, `object-fit: contain`, centered, preserving aspect ratio and transparency, with no borders, shadows, cropping, or background container.
  2. Organisation Name: Centered directly below the logo (medium weight `500`), **hidden by default** (`showOrgNameOnHome = false`). When OFF, omit the name and its reserved spacing completely.
  3. Greeting: `Good morning/afternoon/evening, [User Name].`
  4. AI Search / Ask composer with `<ArrowUpOutlined />` Send button and `Resume conversation` button with icon (`RestoreRecordIcon`).
- **Home Top-Right:** Notification bell (with unread badge) beside the Profile avatar. Never show unread notification badges on Home dock shortcut tiles (`My Work`, etc.).
- **Organisation Settings → Branding (`/org-settings/branding`):** Owned by Organisation Owners/Admins only, persisted organisation-wide in `organisations.show_org_name_on_home` (migration `0038_org_home_branding.sql`), synced via session/bootstrap and offline hint, with Upload/Change/Remove Logo, registered Organisation Name, `Show Organisation Name on Home` toggle (default OFF), and live preview.

## 5. AI & Search Window (Native Windows-Style Controls)
- Header height matches `GlobalHeader` (`64px`) when docked/maximized; docked panel left edge is drag-resizable (`280px–640px`).
- Header controls on the right: `+` New chat, `🔍` Search conversations, vertical divider, then native Windows window controls: **`─` Minimize**, **`□` Maximize / `❐` Restore down**, **`×` Close**. No duplicate `Full screen` inside a `⋯` options menu.
- Clicking anywhere on the page outside the open AI & Search panel automatically dismisses it (while ignoring clicks inside the panel, modals, popovers, dropdowns, or while resizing).

## 6. Chat Page
- Shows `GlobalHeader` (including the Notification bell) on desktop and mobile; no duplicate Back arrow inside the conversation list header when not in Archived view.
- Direct **Archived chats** icon button (`ArchiveIcon`) beside `+ New` (no 1-item `⋯` menu).
- Clear, structured **Studio Chat** welcome card when empty (never a blank void), with direct actions (`Message a person`, `New group`, `Project chat`) and real studio quick-start buttons when teammates/projects exist.

## 7. Universal Delete Confirmation & Context Menus
- Every destructive removal requires `ConfirmDialog` with a red **`Confirm`** primary button and neutral `Cancel`.
- Context menus place **`Find related`** immediately below **`Open`**, use **`Show Source Location`** universally, and omit `Preview`, `Select`, `Copy Path`, and `Set Progress`.
- Project Files columns stay in exact order: `Name`, `Description`, `Stage`, `Progress`, `Application` (logo + text), `Reference No.`, Actions.
