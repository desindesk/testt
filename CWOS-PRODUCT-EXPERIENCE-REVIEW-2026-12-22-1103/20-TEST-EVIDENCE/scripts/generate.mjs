// Builds every review document from data/*.mjs, the captured manifests and results.json. usage: node generate.mjs
import fs from 'node:fs'; import path from 'node:path';
import { recs } from './data/recs.mjs'; import { research, researchGaps, journeys } from './data/research.mjs'; import { pages, scores, fixes } from './data/pages.mjs';
import * as M from './data/misc.mjs'; import { controls, uses, defs } from './scan.mjs'; import { writeXlsx } from './xlsx.mjs'; import { dashboard } from './dashboard.mjs';
const R = path.resolve(import.meta.dirname, '../..'); const S = path.join(R, '19-LIVE-SCREENSHOTS'); const DATE = '22 December 2026';
const res = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'data/results.json'), 'utf8')); const owner = res.ownerAnswers ?? {};
const w = (f, s) => { fs.mkdirSync(path.dirname(path.join(R, f)), { recursive: true }); fs.writeFileSync(path.join(R, f), s.trimEnd() + '\n'); };
const cell = (v) => String(v ?? '').replaceAll('|', '\\|').replaceAll('\n', ' '); const table = (h, rows) => `| ${h.join(' | ')} |\n|${h.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.map(cell).join(' | ')} |`).join('\n')}\n`;
const csv = (h, rows) => '\ufeff' + [h, ...rows].map((r) => r.map((v) => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; }).join(',')).join('\r\n');
const has = (p) => p && fs.existsSync(path.join(S, p)); /** The same view in the corrected set. Numbers differ when a run captured more steps, so names are matched. */
const bare = (f) => f.replace(/^\d+-/, ''); const after = (p) => { if (!p) return ''; const [d, f] = p.replace(/^after-/, '').split('/'); const dir = path.join(S, 'after-' + d); const m = fs.existsSync(dir) && fs.readdirSync(dir).find((x) => x.endsWith('.png') && bare(x) === bare(f)); return m ? `after-${d}/${m}` : ''; };
const list = (a) => a.map((x) => `- ${x}`).join('\n');
const byId = Object.fromEntries(recs.map((r) => [r.id, r])); const REC = 'RECOMMENDATIONS-WITH-OPTIONS.md'; const link = (from, id) => `[${id}](${from}14-RECOMMENDATIONS/${REC}#${id.toLowerCase()})`; const links = (from, ids) => ids.length ? ids.map((i) => link(from, i)).join(', ') : 'None';
const shotLink = (from, p) => `[${p}](${from}19-LIVE-SCREENSHOTS/${p})`; const evLink = (e) => `[${e.split('/').slice(-2).join('/')}](../${e})`;
const val = (v, u = '') => v === null || v === undefined ? 'not measured' : `${v}${u}`; const decisions = recs.filter((r) => r.approval === 'Product-owner decision required');
const state = (r) => owner[r.id] ? `Owner chose: ${owner[r.id]}` : r.status === 'Decision' ? 'Waiting for the owner' : r.status;

// 00
w('00-EXECUTIVE-SUMMARY/EXECUTIVE-PRODUCT-EXPERIENCE-REVIEW.md', `# Creative Work OS: product experience review

${DATE}. Expert review of the running product with a sample studio. No customers took part, so nothing here is measured satisfaction.

## Result

Creative Work OS is clear and calm for daily work. It is not yet easy to start with, and Boards feel like a separate product. ${fixes.length} faults were corrected, including one that stopped every Project from opening its files on a new Windows device. You decided all ${decisions.length} open choices. Seven are built, one already worked, and four are approved but not built yet: ${decisions.filter((r) => /not built/.test(owner[r.id] ?? '')).map((r) => link('../', r.id)).join(', ')}.

## Fix first

${['UX-002', 'UX-003', 'UX-004', 'UX-011'].map((i) => `- **${byId[i].title}** (${link('../', i)}). ${byId[i].problem}`).join('\n')}

## What was done

- ${M.answers.length} owner questions answered below.
- ${pages.length} destinations reviewed, ${journeys.length} journeys mapped, ${recs.length} recommendations written.
- ${research.length} competitor patterns read from official pages. None were tested hands-on.
- ${controls.length} controls listed from the source code.
- Test results: [FINAL-VERIFICATION-RESULTS.md](../20-TEST-EVIDENCE/FINAL-VERIFICATION-RESULTS.md).

## What was not tested

${list(res.notTested)}

## Assessment

Ratings are expert judgement on four steps: Strong, Good, Mixed, Weak.

${table(['Area', 'Rating', 'Works', 'Holds it back', 'Evidence'], scores)}
## Your 35 questions

${M.answers.map(([q, a], i) => `${i + 1}. **${q}** ${a.replace(/UX-\d+/g, (m) => link('../', m))}`).join('\n')}
`);
w('00-EXECUTIVE-SUMMARY/PROGRESS-REGISTER.md', `# Progress register

${table(['Phase', 'State', 'Note'], res.phases)}
To continue: read this file, then [PRODUCT-DECISION-REGISTER.md](../16-OWNER-DECISIONS/PRODUCT-DECISION-REGISTER.md). To rebuild all documents, run \`node "${path.basename(R)}/20-TEST-EVIDENCE/scripts/generate.mjs"\` from the repository root.
`);
// 01, 02
w('01-PRODUCT-INTENT/PRODUCT-INTENT-AND-DESIGN-PRINCIPLES.md', `# Product intent and design principles

Sources: Product Specification Revision 5, UX Specification Revision 5, AGENTS.md and the approved amendments in CWOS-SPECIFICATION-CHANGE-REGISTER.md.

## Intent

A studio works on its own folders. Creative Work OS adds the shared picture around them: Projects, Stage, Progress, Tasks, time, people and notes. The software adapts to the creative professional, and files stay with the customer.

## Principles used in this review

${table(['Principle', 'Test applied'], [['Files belong to the customer', 'Does the text ever suggest CWOS owns or backs up a file?'], ['One record, many views', 'Is the same thing copied, or shown twice with different values?'], ['Low mental load', 'Can the page be understood without reading help?'], ['Say what happened', 'Is saved, saving, offline or failed always visible?'], ['Private until shared', 'Does the person know who can see it?'], ['Consequences before action', 'Is the effect on others explained first?'], ['One pattern per job', 'Does the same gesture do the same thing everywhere?']])}
## Kept out on purpose

Gantt charts, timesheets, ERP, CRM, email inbox, client portals, BIM, employee ranking, unrestricted whiteboards and AI that edits by itself.

## Where rules conflict

${table(['Topic', 'Conflict', 'Handling'], [['Project creation', 'UX §20B.2 and §30.2 allow a Project first. The approved amendment CHG-03 requires storage first.', `The amendment wins. The flow still needs your choice: ${link('../', 'UX-002')}.`], ['Boards', '§20A describes sections and cards. The product has a free canvas (CONF-05).', `Your choice: ${link('../', 'UX-011')}.`], ['Home', 'The approved rule lists greeting, AI & Search and modules. A floating AI button is also there.', `Your choice: ${link('../', 'UX-008')}.`], ['Chat', 'Older text excludes it. The amendment of 16 December 2026 approves it.', 'The amendment wins. No change made.'], ['Task creation', '§24 rules out a permanent quick-add row.', `Kept. A repeat button is suggested: ${link('../', 'UX-009')}.`]])}`);
const personas = [['First-time owner', 'Runs a small studio', 'Set up and start the first Project', 'J01, J04', 'Yes, with a new account'], ['Returning employee', 'Works on 2 to 5 Projects', 'See what is due and open files', 'J03, J05', 'Yes'], ['Project lead', 'Plans and coordinates', 'Assign, meet, follow up', 'J07, J08, J12', 'Yes'], ['Power user', 'In the product all day', 'Speed and shortcuts', 'J05b, J06', 'Partly'], ['Admin', 'Manages people', 'Invite, set access', 'J12, J17', 'Yes'], ['Owner', 'Pays and decides', 'Plan, storage, risk', 'J18, J20', 'Yes'], ['View-only member', 'Reads and checks', 'Find without changing', 'J05', 'Yes'], ['Edit member', 'Works on files', 'Update Stage and Progress', 'J05', 'Yes'], ['Member without Projects', 'Just joined', 'Understand why it is empty', 'J02', 'Yes'], ['Offline worker', 'On site or travelling', 'Keep working safely', 'J11', 'Yes, in the browser'], ['Phone user', 'On site', 'Check and capture', 'J16', 'Emulated at 390 px']];
w('02-USER-PERSONAS/USER-PERSONAS-AND-WORKFLOWS.md', `# Personas and workflows

These are working assumptions from the specification, not research with real people. “Tried” means the product was used with a sample account of that kind.

${table(['Persona', 'Situation', 'Needs', 'Main journeys', 'Tried'], personas)}`);
// 03, 04
const mrow = (x) => [x.id, x.title, val(x.m.clicks), val(x.m.fields), val(x.m.keys), val(x.m.dialogs), val(x.m.secs, ' s'), x.m.state];
w('03-CURRENT-USER-JOURNEYS/CURRENT-USER-JOURNEY-MAPS.md', `# Current journeys

Clicks, fields and dialogs were counted by a script using the running product. Times are script times. They show waiting in the product, not how long a person needs.

${table(['ID', 'Journey', 'Clicks', 'Fields', 'Keys', 'Dialogs', 'Script time', 'Result'], journeys.map(mrow))}
${journeys.map((x) => `## ${x.id} ${x.title}

- **Person and start:** ${x.persona}. ${x.context}.
- **Goal:** ${x.goal}.
- **Steps today:** ${x.current.join(' → ')}
- **Friction:** ${x.friction}
- **Words that may confuse:** ${x.terms}
- **Likely mistake:** ${x.mistakes}
- **Recovery:** ${x.recovery}
- **Recommendations:** ${links('../', x.recs)}
`).join('\n')}`);
w('04-PROPOSED-USER-JOURNEYS/PROPOSED-USER-JOURNEY-MAPS.md', `# Proposed journeys

Nothing here is built unless its recommendation says Implemented. Savings are estimates.

${journeys.map((x) => `## ${x.id} ${x.title}

- **Today:** ${x.current.join(' → ')}
- **Proposed:** ${x.proposed.join(' → ')}
- **Saving:** ${x.saving}
- **Trade-off:** ${x.trade}
- **Depends on:** ${links('../', x.recs)}
`).join('\n')}`);
// 05
w('05-COMPETITIVE-RESEARCH/COMPETITOR-RESEARCH-REGISTER.md', `# Competitor research

Read on ${DATE} as search excerpts of official help and product pages. **Evidence type for every row: documented, not tested by hand.** “Fits CWOS” is this review’s judgement.

${table(['ID', 'Area', 'Product', 'Documented behaviour', 'Fits CWOS', 'Trade-off', 'Verdict', 'Source'], research.map((c) => [c.id, c.area, c.product, c.pattern, c.fits, c.tradeoff, c.verdict, `[page](${c.url})`]))}
## Gaps

${researchGaps}
`);
// 06
for (const p of pages) w(`06-PAGE-BY-PAGE-REVIEW/${p.slug}.md`, `# ${p.title}

**Purpose:** ${p.purpose}
**Source:** ${p.source}

## Works well

${list(p.works)}

## Problems

${list(p.problems)}

## States and access

${p.states}

## Phone

${p.mobile}

## Keep

${p.keep}

## Recommendations

${links('../', p.recs)}

## Screenshots before the corrections

${p.shots.length ? list(p.shots.map((s) => shotLink('../', s))) : 'None. This surface was not opened.'}
${p.shots.some(after) ? `\n## Screenshots after the corrections\n\n${list(p.shots.map(after).filter(Boolean).map((s) => shotLink('../', s)))}\n` : ''}`.replaceAll('**\n**Source', '**  \n**Source'));
w('06-PAGE-BY-PAGE-REVIEW/PAGE-BY-PAGE-UX-REVIEW.md', `# Page-by-page review

${table(['Page', 'Purpose', 'Main problem', 'Keep', 'Recommendations'], pages.map((p) => [`[${p.title}](${p.slug}.md)`, p.purpose, p.problems[0], p.keep, links('../', p.recs)]))}`);
// 07 08 09
const ctl = controls.map((c, i) => [`CTL-${String(i + 1).padStart(4, '0')}`, c.module, c.type, c.label, c.aria, c.testid, c.variant, c.handlers, /^[a-z]/.test(c.type) ? 'Native' : 'Ant Design or shared', c.file, c.line]);
const ctlH = ['ID', 'Module', 'Control', 'Visible label', 'Accessible label', 'Test ID', 'Variant or type', 'Handlers', 'Kind', 'Source file', 'Line'];
w('07-INTERACTION-AUDIT/COMPLETE-INTERACTION-REGISTER.csv', csv(ctlH, ctl)); const patH = ['ID', 'Interaction', 'Where', 'Found', 'Standard', 'State', 'Recommendation'];
w('07-INTERACTION-AUDIT/INTERACTION-STANDARDS.md', `# Interaction standards

The full list of ${ctl.length} controls is in [COMPLETE-INTERACTION-REGISTER.csv](COMPLETE-INTERACTION-REGISTER.csv). It was read from the source. Labels built while the product runs appear empty there.

${table(patH, M.patterns.map((p) => [...p.slice(0, 6), p[6] ? link('../', p[6]) : '']))}`);
const short = (f) => f.split('/').pop(); const curated = new Set(M.components.flatMap((c) => c[4]));
const compRows = [...M.components.map((c) => { const u = c[4].map((n) => uses[n] ?? { count: 0, files: new Set() }); const fl = [...new Set(u.flatMap((x) => [...x.files]))]; const nat = c[0] === 'Native button rows'; return [c[0], c[1], c[2], c[3], nat ? controls.filter((x) => x.type === 'button').length : u.reduce((a, x) => a + x.count, 0), nat ? [...new Set(controls.filter((x) => x.type === 'button').map((x) => short(x.file)))].join('; ') : fl.map(short).join('; '), c[5], 'Ant Design tokens through antdTokenBridge.ts', c[6], c[7], 'Follows the adaptive layout rules', c[8], c[9], c[10]]; }),
  ...defs.filter((d) => !curated.has(d.name) && !/Icon$|Filled$|^Chevron|^(Bell|More|MoreVertical|ExternalSquare|ArrowLeft|Sparkle)$/.test(d.name)).map((d) => [d.name, 'Screen or local part', 'See source', `${d.file}:${d.line}`, uses[d.name]?.count ?? 0, uses[d.name] ? [...uses[d.name].files].map(short).join('; ') : '', '', '', '', '', '', uses[d.name] ? '' : 'Not placed on any page by name in the source', uses[d.name] ? '' : 'Check, then connect or remove (UX-033)', ''])].map((r, i) => [`CMPNT-${String(i + 1).padStart(3, '0')}`, ...r]);
const compH = ['ID', 'Component', 'Category', 'Purpose', 'Source', 'Uses', 'Used in', 'Variants', 'Tokens', 'Behaviour', 'Accessibility', 'Responsive', 'Inconsistency', 'Recommendation', 'Intended exception'];
w('08-COMPONENT-AUDIT/COMPLETE-COMPONENT-REGISTER.csv', csv(compH, compRows));
w('08-COMPONENT-AUDIT/COMPONENT-STANDARDISATION-PLAN.md', `# Component standardisation plan

Full list: [COMPLETE-COMPONENT-REGISTER.csv](COMPLETE-COMPONENT-REGISTER.csv) (${compRows.length} rows).

${table(['Component', 'Found', 'Do this', 'Exception'], M.components.map((c) => [c[0], c[8], c[9].replace(/UX-\d+/g, (m) => link('../', m)), c[10]]))}
## Order

1. Move Field into the shared components and use it in the Event and Contact forms.
2. Use ConfirmDialog and ToastUndoBanner for archive and delete.
3. Raise tab height and complete the tree roles.
4. Use one member picker and one side panel shell.
5. Merge Notice into SemanticBanner, and EmptyState into ContextualState.
6. Replace emoji in Boards. Remove unused parts after you approve ${link('../', 'UX-033')}.
`);
w('09-DESIGN-SYSTEM-AUDIT/DESIGN-SYSTEM-CONSISTENCY.md', `# Design system consistency

Ant Design 6.7.4 and the approved Color Foundation are used throughout. ${controls.filter((c) => c.type === 'Button').length} buttons use the shared Button. ${controls.filter((c) => c.type === 'button').length} are native, mostly whole-row targets.

## Measured on the before screenshots

${table(['Topic', 'Found', 'Assessment'], [['Page titles', '20 px, weight 600. People uses 700.', 'One difference'], ['Text sizes', '11, 12, 13, 13.5, 14 and 15 px', '13.5 px has no clear role'], ['Button heights', '24, 28, 32, 36 and 39 px are common', 'Use 24 (sm) and 32 (md) in new work'], ['Corner radius', '4 and 6 px for controls, 8 px for large, round for pills', 'Consistent'], ['Main action colour', 'Carbon on every page', 'Correct'], ['Coloured edges, gradients, glow', 'One in Notifications, now removed', 'Correct'], ['Dates', 'Five formats before, one shared helper now. Task comments remain.', 'Nearly done'], ['Icons', 'Ant Design icons. Emoji remain in some Board cards.', 'Nearly done']])}
## Rules broken

${table(['Rule', 'Where', 'State'], [['No fixed colours in tokens.css', 'A shadow behind one panel', 'Fixed'], ['No decorative edge lines', 'Notifications', 'Fixed'], ['WCAG 2.2 AA contrast', 'Tags, tabs, header', 'Fixed in Light'], ['WCAG 2.2 AA contrast', 'White on Violet and Red', `Decision ${link('../', 'UX-017')}`], ['Icons only from Icons.tsx', 'Some Boards', `Open ${link('../', 'UX-030')}`]])}
## Page pattern

Title at the left with one main action at the right. Tabs under the title, then search and View, then content. Details open at the right on a wide screen and full width on a phone.
`);
// 10 11 12 13
w('10-NAVIGATION-AUDIT/INFORMATION-ARCHITECTURE-REVIEW.md', `# Navigation and information architecture

## Verdict

Keep the main navigation. It matches the specification and tested well: Tasks is 2 clicks from Home and a drawing is 3.

${table(['Level', 'Contents', 'Assessment'], [['Home', 'Greeting, AI & Search, module tiles', `Good. One duplicate entrance: ${link('../', 'UX-008')}`], ['Top row', 'Home, My Work, Projects, Library', 'Good. As locked.'], ['Sidebar', 'My Projects, Boards, Tasks, Schedule, Meetings, Chat, Pin', 'Good. “Pin” label corrected.'], ['Project tabs', 'Work Space first, then Overview, Tasks, Schedule, Meetings, Library, More', `Contacts and Team are hidden: ${link('../', 'UX-012')}`], ['Account menu', 'My Profile, Settings, Theme, Help & Guide, Sign Out', `Two items, one page: ${link('../', 'UX-010')}`]])}
## Same thing, several places

${table(['Record', 'Places', 'Clear?'], [['Task', 'My Work, Project Tasks, Meeting, Board, Dashboard', 'Yes. One record.'], ['Meeting', 'Meetings, Schedule, Project Meetings', 'Yes'], ['File', 'Work Space, Documents, Library, Board, search', `Yes, except search: ${link('../', 'UX-004')}`], ['Team', 'People, Project Team', 'Yes. Different purpose, stated in the text.'], ['Contact', 'Contacts, Project Contacts', 'Yes']])}`);
const tH = ['ID', 'Preferred word', 'Meaning', 'Avoid', 'Where', 'State']; const tR = M.terms.map((t, i) => [`TERM-${String(i + 1).padStart(2, '0')}`, ...t]); w('11-TERMINOLOGY-AUDIT/PRODUCT-TERMINOLOGY-REGISTER.csv', csv(tH, tR));
const aH = ['ID', 'WCAG 2.2', 'Finding', 'Where', 'Evidence', 'State', 'Recommendation'];
w('12-ACCESSIBILITY/ACCESSIBILITY-REVIEW.md', `# Accessibility review

Target: WCAG 2.2 AA. This was a scripted probe plus source and keyboard checks. It is not a certification.

${table(aH, M.a11y.map((a) => [...a.slice(0, 6), a[6] ? link('../', a[6]) : '']))}
## Contrast probe

${res.contrast}
`);
const sev = { Critical: 4, High: 3, Medium: 2, Low: 1 }; const issues = [...recs.map((r) => [r.module, r.page, r.title, r.problem, r.severity, r.priority, r.approval, state(r), r.id, r.evidence[0]]), ...M.a11y.filter((a) => /Open|Decision/.test(a[5])).map((a) => ['Accessibility', a[3], a[2], `WCAG ${a[1]}`, 'Medium', byId[a[6]].priority, byId[a[6]].approval, a[5], a[6], '12-ACCESSIBILITY/ACCESSIBILITY-REVIEW.md']), ...M.simplify.map((x) => ['Simplification', x[1], x[1], `Suggested: ${x[2]}`, byId[x[3]].severity, byId[x[3]].priority, byId[x[3]].approval, state(byId[x[3]]), x[3], ''])].map((r, i) => [`ISS-${String(i + 1).padStart(3, '0')}`, ...r]);
const iH = ['ID', 'Module', 'Place', 'Problem', 'Effect', 'Severity', 'Priority', 'Classification', 'State', 'Recommendation', 'Evidence']; w('13-USABILITY-FINDINGS/USABILITY-PROBLEM-REGISTER.csv', csv(iH, issues));
w('13-USABILITY-FINDINGS/FEATURE-DISCOVERABILITY-REVIEW.md', `# Can people find the features?

${table(['Feature', 'How it is found today', 'Easy to find?', 'Suggestion'], [['Create anything', 'Main button on each page, shortcut list', 'Yes', ''], ['Search', 'Home, header, Ctrl+K', 'Yes', link('../', 'UX-008')], ['Stage and Progress', 'Click the label in the row', 'Yes', ''], ['Move or resize columns', 'Hover or focus a header', 'Only after trying', 'Explained in Help & Guide'], ['Project Contacts, Team', 'More', 'No', link('../', 'UX-012')], ['Trash', 'View menu or filter', 'No', `${link('../', 'UX-020')}, ${link('../', 'UX-026')}`], ['Archived Projects', 'Filter on Projects', 'Partly', link('../', 'UX-001')], ['Shortcuts', 'Help & Guide, shortcut hints in menus', 'Partly', 'Keep hints in menus'], ['Edit an Event', 'Not possible', 'No', link('../', 'UX-003')], ['Ask for a reassignment', 'Not connected', 'No', link('../', 'UX-033')], ['AI usage', 'Not shown', 'No', link('../', 'UX-024')]])}`);
w('13-USABILITY-FINDINGS/SIMPLIFICATION-OPPORTUNITIES.md', `# What can be simpler

${table(['ID', 'Today', 'Simpler', 'Recommendation'], M.simplify.map((x) => [x[0], x[1], x[2], link('../', x[3])]))}
## Do not simplify

Confirmation for Delete from Storage, access changes, member removal and Organisation deletion. These steps prevent harm.
`);
// 14 15 16
const opt = (n, o, r) => o ? `### Option ${n}${r.rec === n ? ' (recommended)' : ''}\n\n${o.what}\n\n- Benefit: ${o.benefit}\n- Trade-off: ${o.trade}\n- Effort: ${o.effort}\n- Specification: ${o.spec}\n` : '';
w(`14-RECOMMENDATIONS/${REC}`, `# Recommendations with options

${table(['ID', 'Title', 'Module', 'Priority', 'Classification', 'State'], recs.map((r) => [`[${r.id}](#${r.id.toLowerCase()})`, r.title, r.module, r.priority, r.approval, state(r)]))}
${recs.map((r) => `<a id="${r.id.toLowerCase()}"></a>

## ${r.id} ${r.title}

- **Module and page:** ${r.module}. ${r.page}
- **Severity and priority:** ${r.severity}, ${r.priority}
- **Classification:** ${r.approval}
- **State:** ${state(r)}

**Today.** ${r.current}

**Problem.** ${r.problem}

**Evidence.** ${r.evidence.map(evLink).join(', ')}. Source: ${r.source}.

**Similar products.** ${r.refs.length ? r.refs.map((k) => { const c = research.find((x) => x.id === k); return `${c.product}: ${c.pattern} ([source](${c.url}))`; }).join(' ') : 'Not needed for this fix.'}

${opt('A', r.A, r)}
${opt('B', r.B, r)}
${opt('C', r.C, r)}
**Recommended: Option ${r.rec}.** ${r.why}

**Impact.** ${Object.entries(r.impact).map(([k, v]) => `${k[0].toUpperCase() + k.slice(1)}: ${v}`).join('. ')}.

**Build.** ${r.impl}

**Accept when**

${list(r.accept)}
`).join('\n').replace(/\n{3,}/g, '\n\n')}`);
const conf = [['CONF-08', 'Desktop email sign-in uses a form in the app. The technical specification describes sign-in through the system browser.', 'Accept the form, or move to the system browser. Recommended: system browser, because the app never handles the password.'], ['CONF-10', 'It is open whether a person may export shared drafts after losing access.', 'Allow text export of own drafts, or keep only retry and discard. Recommended: keep retry and discard until you set a policy.']];
w('16-OWNER-DECISIONS/PRODUCT-DECISION-REGISTER.md', `# Product decision register

You answered these questions on 22 December 2026. To change a choice, mark it in the [review dashboard](../22-INTERACTIVE-REVIEW-DASHBOARD/index.html) and export it, or reply with the ID. The choices that change a locked rule still need an amendment in the specifications. They are listed under Amendments below.

${table(['ID', 'Question', 'Options', 'Recommended', 'Changes an approved rule?', 'Effect on current users', 'Your decision'], decisions.map((r) => [link('../', r.id), r.title, ['A', 'B', 'C'].filter((k) => r[k]).map((k) => `${k}: ${r[k].what}`).join(' '), r.rec, r[r.rec].spec, r[r.rec].trade, owner[r.id] ?? 'Open']))}
## Amendments you need to make

The locked specifications were not edited.

${table(['Where', 'What to change', 'Because of'], [
['Product §2, §3A and §4.2', 'Allow a short optional guide and page tips after the first sign in. The text now says no onboarding checklists or tours.', 'Guide, UX-007'],
['Product §3A (Sign up)', 'Add the terms step after the first Google or Microsoft sign in. The text now says no separate legal screen.', 'UX-031'],
['Home rule of 17 December 2026 (UX and AGENTS.md)', 'Allow one line under search: the guide offer, or “Create your first Project”.', 'UX-007'],
['UX, Projects page', 'Add Section is in the page menu.', 'UX-018'],
['Product §20, Billing', 'AI use per Organisation, the renewal date and, later, the allowance, its unit and the limit.', 'UX-024'],
['Product and Technical', 'A Control Center for the platform founder, outside every studio.', 'UX-033'],
['UX §20C', 'Archive asks first and offers Undo.', 'UX-001'],
['UX §20A', 'Boards keep the canvas with six main tools.', 'UX-011'],
['Color Foundation', 'Darker Violet and Red behind white text in Light.', 'UX-017']
])}
## Control Center modules

${table(['Module', 'Real data on the server', 'Plan'], [
['Overview', 'Accounts, Organisations, Members, AI questions', 'Connect'],
['Organisations', 'Name, state, size, start date', 'Connect'],
['Users and Accounts', 'Accounts and their state', 'Connect'],
['Subscriptions', 'Subscription records', 'Connect'],
['Billing and Payments', 'Payment events received from Stripe', 'Connect'],
['AI Credits', 'Recorded AI use, since this change', 'Connect, named AI use'],
['Infrastructure', 'Service health and the email queue', 'Connect'],
['Audit Logs', 'Audit events, without customer content', 'Connect'],
['Platform Settings', 'The production readiness check', 'Connect, read only'],
['Devices, AI Models, Product Releases, Remote Configuration, Feature Management, Product Analytics, Security, Customer Support, Incidents, Announcements, Backup and Recovery, Internal Staff', 'None', 'Hide']
])}
## Conflicts from earlier work that are still open

${table(['ID', 'Question', 'Options'], conf)}
## Decided earlier and kept

Pin label, Chat, storage-first Projects, live Progress on Board cards, profile menu, Home as a standalone page, Work Space first.
`);
// 17 18
w('17-IMPLEMENTED-CORRECTIONS/IMPLEMENTED-CORRECTIONS.md', `# Implemented corrections

All are small consistency corrections or fixes required by the specification. Nothing was committed.

${table(['ID', 'Where', 'Problem', 'Cause', 'Files', 'Recommendation'], fixes.map((f) => [f[0], f[1], f[2], f[3], f[4], f[5] ? link('../', f[5]) : '']))}
**Checked for every item:** the pages that use the shared part, Light and Dark, 1440, 1024, 768 and 390 px where screenshots exist, and the automated tests in [FINAL-VERIFICATION-RESULTS.md](../20-TEST-EVIDENCE/FINAL-VERIFICATION-RESULTS.md). No stored data or permission rule was changed.
`);
w('18-BEFORE-AFTER-SCREENSHOTS/BEFORE-AFTER-EVIDENCE.md', `# Before and after

${table(['ID', 'Problem', 'Before', 'After'], fixes.map((f) => [f[0], f[2], has(f[6]) ? shotLink('../', f[6]) : 'No screenshot: not visible on a page', after(f[7]) ? shotLink('../', after(f[7])) : f[7] ? 'Not captured' : 'Covered by automated tests']))}`);
// 19 manifest
const shots = []; for (const d of fs.readdirSync(S).sort()) { const dir = path.join(S, d); if (!fs.statSync(dir).isDirectory()) continue; const mf = fs.existsSync(path.join(dir, 'manifest.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).manifest : []; for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.png') && !x.startsWith('zz-'))) { const m = mf.find((x) => x.file === f) ?? {}; const p = m.probe ?? {}; shots.push([`SHOT-${String(shots.length + 1).padStart(4, '0')}`, d.startsWith('after-') ? 'After' : 'Before', d.replace(/^after-/, ''), f.replace(/^\d+-|\.png$/g, '').replaceAll('-', ' '), m.persona ?? '', m.theme ?? 'light', m.width ? `${m.width}x${m.height}` : '', p.overflowX > 0 ? 'Yes' : m.width ? 'No' : '', p.contrast?.length ?? '', `19-LIVE-SCREENSHOTS/${d}/${f}`]); } }
const shH = ['ID', 'Set', 'Area', 'State', 'Persona', 'Theme', 'Size', 'Page overflows', 'Low-contrast texts', 'File']; w('19-LIVE-SCREENSHOTS/SCREENSHOT-MANIFEST.csv', csv(shH, shots));
// 20 21
const vH = ['Check', 'Command', 'Result', 'Detail'];
w('20-TEST-EVIDENCE/FINAL-VERIFICATION-RESULTS.md', `# Final verification results

${table(vH, res.checks)}
${res.e2eNote}

## Acceptance

${table(['Criterion', 'State', 'Evidence'], res.acceptance)}
## Not tested

${list(res.notTested)}
`);
w('21-PRIORITISED-ROADMAP/UX-IMPROVEMENT-ROADMAP.md', `# Roadmap

${M.roadmap.map(([n, why, ids]) => `## ${n}: ${why}\n\n${table(['ID', 'Improvement', 'Priority', 'Effort', 'Needs you?'], ids.map((i) => { const r = byId[i]; return [link('../', i), r.title, r.priority, r[r.rec].effort, r.approval === 'Product-owner decision required' && !owner[i] ? 'Yes' : 'No']; }))}`).join('\n')}`);
// workbook
const sheets = [['Executive summary', ['Item', 'Value'], [['Date', DATE], ['Recommendations', recs.length], ['Owner decisions', decisions.length], ['Corrections made', fixes.length], ['Journeys', journeys.length], ['Destinations', pages.length], ['Competitor patterns', research.length], ['Controls listed', ctl.length], ['Screenshots', shots.length], ...scores.map((s) => [`Rating: ${s[0]}`, `${s[1]}. ${s[2]} ${s[3]}`])]],
['Page inventory', ['ID', 'Page', 'Purpose', 'Source', 'Problems', 'States seen', 'Phone', 'Recommendations'], pages.map((p, i) => [`PAGE-${String(i + 1).padStart(2, '0')}`, p.title, p.purpose, p.source, p.problems.join(' • '), p.states, p.mobile, p.recs.join(', ')])],
['Journey analysis', ['ID', 'Journey', 'Persona', 'Goal', 'Today', 'Friction', 'Likely mistake', 'Recovery', 'Proposed', 'Estimated saving', 'Trade-off', 'Recommendations'], journeys.map((x) => [x.id, x.title, x.persona, x.goal, x.current.join(' → '), x.friction, x.mistakes, x.recovery, x.proposed.join(' → '), x.saving, x.trade, x.recs.join(', ')])],
['Click and step counts', ['ID', 'Journey', 'Clicks', 'Fields', 'Keys', 'Dialogs', 'Script seconds', 'Result'], journeys.map((x) => [x.id, x.title, x.m.clicks ?? '', x.m.fields ?? '', x.m.keys ?? '', x.m.dialogs ?? '', x.m.secs ?? '', x.m.state])],
['Components', compH, compRows], ['Interactions', ctlH, ctl], ['Competitors', ['ID', 'Area', 'Product', 'Documented behaviour', 'Fits CWOS', 'Trade-off', 'Verdict', 'Source', 'Evidence type', 'Accessed'], research.map((c) => [c.id, c.area, c.product, c.pattern, c.fits, c.tradeoff, c.verdict, c.url, 'Documented', '2026-12-22'])],
['UX issues', iH, issues], ['UI inconsistencies', patH, M.patterns], ['Accessibility', aH, M.a11y], ['Simplification', ['ID', 'Today', 'Simpler', 'Recommendation'], M.simplify],
['Recommendations', ['ID', 'Module', 'Page', 'Title', 'Severity', 'Priority', 'Classification', 'State', 'Problem', 'Recommended', 'Why', 'Build'], recs.map((r) => [r.id, r.module, r.page, r.title, r.severity, r.priority, r.approval, state(r), r.problem, r.rec, r.why, r.impl])],
['Options', ['Recommendation', 'Option', 'Recommended', 'What', 'Benefit', 'Trade-off', 'Effort', 'Specification'], recs.flatMap((r) => ['A', 'B', 'C'].filter((k) => r[k]).map((k) => [r.id, k, r.rec === k ? 'Yes' : 'No', r[k].what, r[k].benefit, r[k].trade, r[k].effort, r[k].spec]))],
['Owner decisions', ['ID', 'Question', 'Severity', 'Priority', 'Recommended', 'Your decision'], decisions.map((r) => [r.id, r.title, r.severity, r.priority, r.rec, owner[r.id] ?? ''])],
['Implemented fixes', ['ID', 'Where', 'Problem', 'Cause', 'Files', 'Recommendation', 'Before', 'After'], fixes], ['Verification', vH, res.checks], ['Roadmap', ['ID', 'Phase', 'Improvement', 'Severity', 'Priority', 'Effort'], M.roadmap.flatMap(([n, , ids]) => ids.map((i) => [i, n, byId[i].title, byId[i].severity, byId[i].priority, byId[i][byId[i].rec].effort]))]];
await writeXlsx(path.join(R, 'CWOS-PRODUCT-EXPERIENCE-REVIEW.xlsx'), sheets);
fs.mkdirSync(path.join(R, '22-INTERACTIVE-REVIEW-DASHBOARD'), { recursive: true });
fs.writeFileSync(path.join(R, '22-INTERACTIVE-REVIEW-DASHBOARD/index.html'), dashboard({ date: DATE, recs: recs.map((r) => ({ ...r, state: state(r) })), research, researchGaps, journeys, pages: pages.map((p) => ({ ...p, after: Object.fromEntries(p.shots.map((s) => [s, after(s)])) })), scores, fixes: fixes.map((f) => [...f.slice(0, 6), has(f[6]) ? f[6] : '', after(f[7])]), components: M.components, patterns: M.patterns, terms: M.terms, a11y: M.a11y, roadmap: M.roadmap, shots, checks: res.checks, counts: { controls: ctl.length } }));
console.log(`recs ${recs.length} decisions ${decisions.length} fixes ${fixes.length} journeys ${journeys.length} pages ${pages.length} controls ${ctl.length} components ${compRows.length} issues ${issues.length} shots ${shots.length} sheets ${sheets.length}`);
