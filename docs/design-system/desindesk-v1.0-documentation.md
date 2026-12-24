# desindesk Design System v1.0

**Status:** Owner-approved visual direction; native implementation package supplied for integration and runtime acceptance.  
**Design language:** Light Spectrum — Equilibrium Enhanced. **Visual treatment:** Formal Luminous.  
**Official identity:** desindesk Design System v1.0.  
**Reference:** `02-implementation/reference/desindesk-v1.0-review-studio-no-footer.html` (approved offline Review Studio; immutable). SHA-256: `8d3e31dd5065195c697dbf276a1ae5d7ad88a9348e94fd9c3a1bfd84527b7c20`.


> **Consolidated release:** This single document contains the governing design standards, exact final machine-readable tokens and validation status. The separate implementation prompt is `desindesk-v1.0-implementation.md`; all executable source, installable library, original swatches and frozen interactive website are inside `desindesk-v1.0-source-code.zip`. Extract the archive beside these two Markdown files. Paths beginning `02-implementation/` refer to that extracted code folder. No separate token JSON download is required. The JSON appendix is a reference snapshot; the runtime source remains the package's centralized token modules.

## 1. Scope and governing decisions

A reusable, professional, white-first SaaS design system. Native technical foundation: Ant Design 6.7.2 and official `@ant-design/icons` 6.3.1, on compatible React. This is the underlying implementation dependency, not the public identity. Combine native component structure, layouts, grid, typography, sizing, spacing, icons, responsive conventions and behaviour with the approved Equilibrium Enhanced colour layer and the specifically approved Formal Luminous home shortcuts, VIBGYOR highlights and Spectral Edge AI search. No extra design language, arbitrary geometry or substitute component library. Remove the developer credit from the bottom of every screen; no “Powered by desindesk” or “A product by desindesk”, and no residual underline or reserved footer height. Retain product-specific logos, names, navigation, content and business functionality.

**Authority:** (1) these explicit final owner decisions, (2) locked colour JSON and approved reference HTML, (3) native versioned component behaviour, (4) approved host-specific requirements. The approved offline reference is preserved exactly, including its historical review labels and mock data. It uses native HTML stand-ins, not actual Ant Design controls; its typography/geometry specimens were previously described as proposed. They are not new global geometry requirements. Where a stand-in conflicts with native component behaviour or dimensions, use the official native control and retain the approved colour treatment; report the difference during visual acceptance rather than silently recreating the control. The six home module tints from the final approval supersede the older optional module mapping in the original archived JSON. The older JSON remains unchanged as historical colour provenance, not an instruction to reapply its optional mapping.

## 2. Design principles

- Native-first, recognizable, predictable interactions. Prioritize efficiency, accessibility and professional clarity over decoration.
- VIBGYOR is the identity, white is the canvas, context determines colour. Seven spectral families have equal conceptual importance; Carbon is the everyday action colour. No spectral hue is the universal brand accent.
- 78% white/neutrals, 8% Carbon, 14% contextual spectrum is an illustrative visual balance, never a pixel quota. Do not add arbitrary colours to reach it.
- Formal Luminous uses restrained contextual tints, darker readable foregrounds, and thin meaningful highlights. No literal sunshine, ornamental glow, excessive shadows or animated gradients for decoration.
- Same meaning and component treatment everywhere; data, module identity, and semantic states are separate. Provide labels/icons and accessible names; never rely only on hue.

## 3. Colour foundation — locked values

| Family | Tint | Light | Soft | Expressive | Functional | Deep |
|---|---|---|---|---|---|---|
| Violet | #F3EDFF | #E7D5FF | #C8A9F4 | #A184E3 | #7650A8 | #4D307D |
| Indigo | #F3F2FC | #DCD8FF | #ABA5F5 | #7971E4 | #5046C8 | #302A80 |
| Blue | #EDF5FF | #CCE4FF | #8ABEFF | #4385DE | #2458AE | #193B75 |
| Green | #EDF8F2 | #BCEBD5 | #76D5AC | #39A982 | #226C53 | #164D3D |
| Yellow | #FFF5D9 | #FFF0B5 | #FFE48A | #FFD66E | #795300 | #543900 |
| Orange | #FFF1E7 | #FFDEC0 | #FFB477 | #EF965A | #9B4C19 | #713216 |
| Red | #FDECF0 | #FFC9D0 | #F77B89 | #D95567 | #A92E43 | #651D30 |

Tint = surface; light = subtle border/highlight; soft = supporting graphic; expressive = accent; functional = readable foreground/solid contextual action; deep = pressed or strong emphasis. For text over colour use verified functional foreground or white on functional solid, not white on a pale expressive colour.

### Semantic roles

| Purpose | Family | Foreground | Accent | Background |
|---|---|---|---|---|
| Innovation | Violet | #7650A8 | #A184E3 | #F3EDFF |
| Selection | Indigo | #5046C8 | #7971E4 | #F3F2FC |
| Information | Blue | #2458AE | #4385DE | #EDF5FF |
| Success | Green | #226C53 | #39A982 | #EDF8F2 |
| Advisory | Yellow | #795300 | #FFD66E | #FFF5D9 |
| Warning | Orange | #9B4C19 | #EF965A | #FFF1E7 |
| Error | Red | #A92E43 | #D95567 | #FDECF0 |

Violet: AI/automation; Indigo: selection/focus; Blue: information, links and active work; Green: success/completion; Yellow: advisory/awaiting approval; Orange: warnings and review; Red: errors, blocked or destructive. Carbon: ordinary action. Do not use the semantic role of a module as its status. Standard project categories remain neutral.

### Neutral foundation

| Token | HEX |
|---|---|
| White | `#FFFFFF` |
| Daylight | `#FAFAFC` |
| Section / hover | `#F7F8FA` |
| Disabled fill | `#F0F1F4` |
| Divider | `#E5E7EC` |
| Separation | `#D5D8DF` |
| Disabled text | `#A2A9B8` |
| Control border | `#858D9B` |
| Secondary text | `#646B78` |
| Strong secondary | `#424956` |
| Carbon | `#182137` |

### Interaction colours

| Token | HEX |
|---|---|
| Primary action | `#182137` |
| Action hover | `#424956` |
| Action pressed | `#101827` |
| Action tint | `#F0F1F4` |
| Selection | `#5046C8` |
| Selected fill | `#F3F2FC` |
| Selection hover | `#ECEAFB` |
| Focus ring | `#5046C8` |

## 4. Native typography, spatial and responsive system

Do not override native global fontFamily, fontSize, lineHeight, controlHeight, radius, padding, spacing or grid defaults with the previous proposed non-colour token file. Use native Typography (Title, Text, Paragraph), Space/Flex, Layout, Row/Col and responsive breakpoint API. Use native size variants small/middle/large as appropriate; choose one density consistently for equivalent tasks. Retain existing approved host geometry during migration; a new product starts from the native defaults. Extract actual native computed token values (`theme.useToken()` or `theme.getDesignToken`) in the installed product and document them with the version rather than inventing values. Use headings in logical order; use readable body/label styles and native font stack. Use standard outlines, visible focus, native overlay placement and scroll containment. No global CSS reset changes unless explicitly approved; no forced dark mode, global custom shadows or arbitrary fonts. Respect system reduced motion. Preserve native hover, disabled, keyboard, validation and loading behaviour. Existing custom composition dimensions in the approved Home and reference layouts are local exceptions, not generic component sizing rules.

## 5. Component standards

Use official native components directly for Button, Typography, Layout, Grid, Flex, Space, Menu, Breadcrumb, Tabs, Segmented, Form, Input/InputNumber, Select, AutoComplete, Checkbox, Radio, Switch, Slider, DatePicker, Calendar, Upload, Tree, Table, Pagination, List, Card, Statistic, Progress, Badge, Tag, Alert, Empty, Spin, Skeleton, Modal, Drawer, Dropdown, Tooltip, Popover, message and notification. Use the central provider; use native component props, not reimplemented HTML lookalikes. Shared package wrappers extend native controls only where approved.

| Component / pattern | Required treatment |
|---|---|
| Primary button | Carbon, white readable label; hover/pressed per locked interaction tokens. |
| Secondary/default/text buttons | Native variants, neutral fill/border; focus Indigo. |
| Contextual action | Native Button with role-specific foreground/tint, or functional solid and white label. Destructive Red with explicit confirmation when warranted. |
| Alert/banner | Native Alert, role tint, functional icon and heading, expressive 3px inline-start edge. Body readable Carbon. Yellow advisory distinguished from Orange warning. |
| Tag/status | Native Tag with role tint and functional text, optional approved 7px Micro Dot, explicit readable label. |
| Metric | Native Card + Statistic, role tint and 2px bottom accent where meaningful; neutral numeric text. |
| Card | White surface with neutral divider; contextual tint only for meaningful role. |
| Input/Form | Native control shape, labels and errors, neutral border, Indigo focus and Red error. |
| Menu/Tabs/Segmented | Native interaction, Indigo selected label and tint, neutral hover. Maintain clear focus and selected distinction. |
| Table/List | Native Table/List, neutral header/row separators, Indigo selected fill, role labels for status/priority; horizontal overflow inside region. |
| Dialog/Drawer/Dropdown | Native focus management and keyboard dismissal. Use context-based feedback and overlays. |
| Calendar/Progress | Native components; selection Indigo, positive progress Green, events coloured by meaning. |
| Loading/empty/restricted/error | Native Spin/Skeleton/Empty/Alert with clear labels, retry/action as appropriate. Do not imply missing data means success. |

Default preset colours on native Tags and third-party widgets are not automatically synonymous with our semantic roles. Map the intent using `StatusTag` or native `Tag` with approved role tokens; no blanket CSS recolouring of arbitrary user-supplied colours. Retain original images and data visualization meaning. For charts use the native ecosystem or host charting library with categorical hues distinguished by label/pattern and semantic roles kept consistent. Dedicated chart library is not included in this release.

## 6. Approved special treatments

### 6.1 Formal Luminous homepage icons (retained)

Use official outlined icon components inside subtly tinted tiles. The six approved module identities are:

| Module | Icon | Foreground | Tint |
|---|---|---|---|
| My Work | HomeOutlined | #5046C8 | #F3F2FC |
| Projects | FolderOutlined | #2458AE | #F2F6FC |
| Library | FileTextOutlined | #226C53 | #F2F8F5 |
| People | TeamOutlined | #9B4C19 | #FCF7F2 |
| Contacts | ContactsOutlined | #A92E43 | #FCF3F5 |
| Organisation Settings | SettingOutlined | #646B78 | #F7F8FA |

Keep module colours separate from status semantics. The reusable tile composition uses 56px tile, 12px tile radius and 24px native icon; these are local parameters based on the last native preview, not global native size changes. Host-approved tile geometry is retained if already present. The offline sample has four generic shortcuts, not a requirement that every product use Northlight's six modules. Use the product's real destinations, labelled controls and accessible navigation. No personalized greeting required; existing brand-focused heading may be retained. Preserve search prominence and white breathing room. No developer credit at the bottom.

### 6.2 Spectral Edge AI search (retained)

`linear-gradient(90deg, #D95567, #EF965A, #FFD66E, #39A982, #4385DE, #7971E4, #A184E3)`. Static 1.5px bottom edge in the idle state. Focus uses full gradient perimeter and a visible Indigo focus indicator; no layout shift. Violet icon and search action. White interior. Use native Input and Button with custom composite wrapper only. Show loading via native Button loading or existing approved processing indicator; do not animate the gradient continuously. Honour reduced-motion preference. Support keyboard submit, accessible name, empty-query disabled and host-provided search callback. Preserve existing search backend and routing; do not fabricate AI responses. The approved offline reference is the visual reference for the default composer; host may retain existing icon-only action when that is the approved product design.

## 7. UX interaction patterns

**Navigation:** preserve product information architecture. Native Menu/Tabs/Breadcrumb; clear current route, accessible names, focus return, responsive navigation. **Create/edit:** native Form, explicit labels, validation before submit, avoid duplicate submission, save/cancel, success feedback; preserve unsaved data on failure. **Delete:** danger styling, target name, meaningful confirmation for destructive actions, cancellation without mutation. **Search/filter:** visible criteria, clear/reset, loading/empty/error, preserve keyboard focus, no misleading results. **Table selection:** show selected count and actions; use native rowSelection and semantic state. **Upload:** progress, allowed formats and actionable errors; host governs file access. **Permission:** explain unavailable actions and enforce authorization in the host; hiding a button is not authorization. **AI:** clear distinction between user query, AI answer and sources, no fabricated results; Violet framing, Blue source info, Red errors. **Feedback:** contextual notification and inline messages; no color-only communication. **Responsive:** native breakpoints, avoid page horizontal overflow; preserve keyboard and touch access; test populated and empty views.

## 8. Page templates

The supplied templates are optional native Layout/Flex/Grid compositions, not a forced replacement for existing pages. Home: centered brand/search/shortcuts. Dashboard: title/action, responsive native grid of metrics, advisories, recent records. List: title/action, filter, native Table, selection/pagination and state handling. Detail: title and action, neutral or contextual cards, product tabs if needed. Settings: labelled native form, save/cancel and permission/error feedback. AI: readable answer/source panels and Spectral Search. AppShell and Page provide layout primitives. Calendar, tasks, meetings, file management, directory, profile/security and permissions use their host's native layouts and components; no complete domain-specific backend or dedicated specialized template is shipped. Do not add invented pages to a real product just to demonstrate the library.

## 9. Implementation and governance

Source of truth: `02-implementation/src/tokens.js`, `home-tokens.js`, generated `tokens.css`, `theme.js` and scoped `styles.css`; preserve the original colour reference JSON/PNG. Foundation → semantic → native adapter/composite tokens. Install `@desindesk/ui` from the local tarball, use a single theme provider, import scoped CSS once. Do not re-create the theme independently in each app. Do not auto-adopt the historical geometry object as global tokens. Apply module mapping and spectral search only where appropriate. Use official icons rather than glyphs or a parallel icon library. Pin and verify compatible versions in each host lockfile; no unapproved upgrade. Scope legacy style fixes to relevant component states; avoid indiscriminate replacing of colours in charts, brand assets or user content. The offline preview stays frozen as regression reference; no footer in reusable implementation.

Use a clean branch, inventory existing UI and route states, reconcile and apply in stages, verify, obtain approval, then release. Maintain this document and token files in the shared design-system repository; record changes and version new approved releases. Consumers must pin versions and test before updating. Reference this document from AGENTS.md or applicable workspace rules. Future design changes require owner approval.

## 10. Acceptance and validation

- Verify immutable HTML SHA-256, locked 42 spectral values, semantic aliases, neutrals, six home tints, colour token CSS and absent developer footer.
- Validate installed version, peer dependency tree and native component/token APIs; no new global geometry overrides. Compare native button/input/menu geometry to same-version default at the same density. Document any existing host override, avoid duplicating providers.
- Render real product pages with representative populated data, empty/loading/error/restricted states; compare screenshots of home, dashboard, list, detail, settings, AI and product-specific pages against approved reference intent. Test at 1440, 768 and 390px, zoom/reflow and keyboard. Inspect actual computed styles on native controls, tags, alerts, menus and portal overlays. Check text contrast ≥4.5:1 normal text / ≥3:1 large text and relevant non-text boundaries, visible focus, semantic labels, keyboard and reduced motion. Contrast tests do not certify WCAG 2.2 AA across an app.
- Run package token tests, syntax checks, host typecheck/lint/unit tests/production build and Playwright. Inspect screenshots manually; commit approved native baselines only after visual acceptance. Do not substitute screenshots of the HTML stand-ins for installed app evidence or auto-update baselines to hide differences.
- Acceptance is per product. No guarantee of pixel-identical pages across differing content, viewport, browser, fonts or frameworks. Preserve consistent theme and component treatments. A compatible host can adopt the package directly; other stacks need adapters. Dependency runtime/build and browser-native verification must be completed in the target workspace; this package is not a claim of completed production integration.

## 11. Official technical references

- https://github.com/ant-design/ant-design/releases/tag/6.7.2 — pinned native baseline.
- https://ant.design/docs/react/customize-theme/ — theme tokens and component overrides.
- https://ant.design/components/config-provider/ — provider integration.
- https://ant.design/components/overview/ — native library.
- https://ant.design/components/icon/ — official icons.
- https://www.w3.org/TR/WCAG22/ — accessibility target.

**desindesk Design System v1.0 — Native foundation. Equilibrium Enhanced identity. Approved special treatments. One shared implementation.**


## Appendix A — Complete final design token snapshot (JSON)

```json
{
  "name": "desindesk Design System v1.0",
  "version": "1.0.0",
  "spectrum": {
    "violet": {
      "tint": "#F3EDFF",
      "light": "#E7D5FF",
      "soft": "#C8A9F4",
      "expressive": "#A184E3",
      "functional": "#7650A8",
      "deep": "#4D307D"
    },
    "indigo": {
      "tint": "#F3F2FC",
      "light": "#DCD8FF",
      "soft": "#ABA5F5",
      "expressive": "#7971E4",
      "functional": "#5046C8",
      "deep": "#302A80"
    },
    "blue": {
      "tint": "#EDF5FF",
      "light": "#CCE4FF",
      "soft": "#8ABEFF",
      "expressive": "#4385DE",
      "functional": "#2458AE",
      "deep": "#193B75"
    },
    "green": {
      "tint": "#EDF8F2",
      "light": "#BCEBD5",
      "soft": "#76D5AC",
      "expressive": "#39A982",
      "functional": "#226C53",
      "deep": "#164D3D"
    },
    "yellow": {
      "tint": "#FFF5D9",
      "light": "#FFF0B5",
      "soft": "#FFE48A",
      "expressive": "#FFD66E",
      "functional": "#795300",
      "deep": "#543900"
    },
    "orange": {
      "tint": "#FFF1E7",
      "light": "#FFDEC0",
      "soft": "#FFB477",
      "expressive": "#EF965A",
      "functional": "#9B4C19",
      "deep": "#713216"
    },
    "red": {
      "tint": "#FDECF0",
      "light": "#FFC9D0",
      "soft": "#F77B89",
      "expressive": "#D95567",
      "functional": "#A92E43",
      "deep": "#651D30"
    }
  },
  "neutral": {
    "white": "#FFFFFF",
    "daylight": "#FAFAFC",
    "section": "#F7F8FA",
    "disabledFill": "#F0F1F4",
    "divider": "#E5E7EC",
    "separation": "#D5D8DF",
    "disabledText": "#A2A9B8",
    "controlBorder": "#858D9B",
    "secondaryText": "#646B78",
    "strongSecondary": "#424956",
    "carbon": "#182137"
  },
  "interaction": {
    "primary": "#182137",
    "hover": "#424956",
    "pressed": "#101827",
    "fill": "#F0F1F4",
    "selection": "#5046C8",
    "selectedFill": "#F3F2FC",
    "selectedHover": "#ECEAFB",
    "focus": "#5046C8"
  },
  "semantic": {
    "innovation": {
      "family": "violet",
      "foreground": "#7650A8",
      "accent": "#A184E3",
      "background": "#F3EDFF",
      "border": "#E7D5FF",
      "pressed": "#4D307D"
    },
    "selection": {
      "family": "indigo",
      "foreground": "#5046C8",
      "accent": "#7971E4",
      "background": "#F3F2FC",
      "border": "#DCD8FF",
      "pressed": "#302A80"
    },
    "information": {
      "family": "blue",
      "foreground": "#2458AE",
      "accent": "#4385DE",
      "background": "#EDF5FF",
      "border": "#CCE4FF",
      "pressed": "#193B75"
    },
    "success": {
      "family": "green",
      "foreground": "#226C53",
      "accent": "#39A982",
      "background": "#EDF8F2",
      "border": "#BCEBD5",
      "pressed": "#164D3D"
    },
    "advisory": {
      "family": "yellow",
      "foreground": "#795300",
      "accent": "#FFD66E",
      "background": "#FFF5D9",
      "border": "#FFF0B5",
      "pressed": "#543900"
    },
    "warning": {
      "family": "orange",
      "foreground": "#9B4C19",
      "accent": "#EF965A",
      "background": "#FFF1E7",
      "border": "#FFDEC0",
      "pressed": "#713216"
    },
    "error": {
      "family": "red",
      "foreground": "#A92E43",
      "accent": "#D95567",
      "background": "#FDECF0",
      "border": "#FFC9D0",
      "pressed": "#651D30"
    }
  },
  "spectralEdge": {
    "gradient": "linear-gradient(90deg, #D95567, #EF965A, #FFD66E, #39A982, #4385DE, #7971E4, #A184E3)",
    "width": 1.5
  },
  "homeShortcuts": {
    "myWork": {
      "label": "My Work",
      "foreground": "#5046C8",
      "background": "#F3F2FC"
    },
    "projects": {
      "label": "Projects",
      "foreground": "#2458AE",
      "background": "#F2F6FC"
    },
    "library": {
      "label": "Library",
      "foreground": "#226C53",
      "background": "#F2F8F5"
    },
    "people": {
      "label": "People",
      "foreground": "#9B4C19",
      "background": "#FCF7F2"
    },
    "contacts": {
      "label": "Contacts",
      "foreground": "#A92E43",
      "background": "#FCF3F5"
    },
    "settings": {
      "label": "Organisation Settings",
      "foreground": "#646B78",
      "background": "#F7F8FA"
    }
  },
  "homeGeometry": {
    "iconSize": 56,
    "iconRadius": 12,
    "iconFontSize": 24,
    "searchMaxWidth": 840,
    "searchRadius": 12
  }
}
```

## Appendix B — Release validation record

### Previous release validation — recorded results

## Verified in the delivery environment

- The approved `desindesk-v1.0-review-studio-no-footer.html` is byte-for-byte identical to the selected input. SHA-256: `8d3e31dd5065195c697dbf276a1ae5d7ad88a9348e94fd9c3a1bfd84527b7c20`.
- `npm test`: 18/18 passed. Includes original 42 spectrum values, neutral/interaction equality, semantic mapping, seven foreground contrast checks, control border contrast, native theme geometry safeguards, six module tints, generated tokens, preview checksum and absence of developer footer in production components.
- `npm run check`: JavaScript syntax and package export paths passed. This is not a JSX compilation, TypeScript check or native runtime test.
- Chromium rendered the unchanged offline HTML source using Playwright `set_content` (direct file navigation is restricted in this environment). Verified all six template pages without footer, sample creation, selection, empty state, search, 61 swatches, review-note export, 390px page overflow, and no page script errors. The two `approved-*.png` images in `reference/` are actual captures of that offline reference, not native React runtime screenshots.
- Local `npm pack` succeeded; the package contains native adapter source, CSS, TypeScript declarations, generated JSON and the frozen reference. Dependencies are peer dependencies, not vendored.

## Pending in the actual product workspace

Registry lookup of `antd@6.7.2` failed with `EAI_AGAIN registry.npmjs.org`. Therefore dependency installation, native runtime rendering, JSX/TypeScript/build, native Playwright suite, portal and accessibility checks, and visual parity on the host were not executed here. The target product repository was not available. Official release and customization documentation was consulted; installed API compatibility is still an acceptance requirement.

Do not advertise full WCAG compliance, universal compatibility or pixel-identical native output. The user approved an offline HTML reference with stand-in controls; preserving it does not prove native runtime parity. The native implementation uses native components and retains the locked colour identity and approved special treatments, with host-specific layout/content and native component dimensions. Compare and approve the actual product before release.

## Reproduce checks

From `02-implementation`: `npm run generate`, `npm test`, `npm run check`. Follow `README.md` to install the example dependencies and execute native typecheck, build and Playwright capture tests. Run the host checks and acceptance criteria from `DESIGN-SYSTEM.md`. Preserve the frozen HTML and old colour reference unchanged. See `02-implementation/reference/TEST-RESULTS.txt` for local command output.

Local tarball SHA-256: `b2c0f5c8cc9350f6660dfc58ba28c0004499dee3e6a36f69ab633308f5f29286`. All declared export files verified inside tarball.

