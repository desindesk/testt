"""Builds every report, the review page and the archive from register.py, the review data, the pictures and results.json.
Run from the repository root: python3 docs/ux-upgrade/2026-12-24-0441/tools/build-reports.py"""
import base64, csv, glob, html, io, json, os, re, subprocess, sys, zipfile
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parent
ROOT = OUT.parents[2]
sys.path.insert(0, str(HERE))
from register import R
DATA = json.loads((HERE / 'review-data.json').read_text())
RES = json.loads((HERE / 'results.json').read_text())
RECS = {int(r['id'][3:]): r for r in DATA['recs']}
CHOICE = {101:'B',102:'B',103:'B',104:'B',105:'B',106:'A',107:'B',108:'B',109:'A',110:'A',111:'A',112:'B',113:'B',114:'A',115:'B',116:'B',117:'A',118:'A',119:'B',120:'A',121:'A',122:'B',123:'A',124:'A',125:'A',126:'A',127:'A',128:'B',129:'B',130:'B',131:'A',132:'A',133:'A',134:'A',135:'B',136:'A',137:'A',138:'A',139:'A',140:'B',141:'B',142:'A',143:'A',144:'A',145:'A',146:'A',147:'A',148:'A',149:'A',150:'A',151:'A',152:'A'}
LEVEL = {k: v[3] for k, v in R.items()}
PASS, PART = [k for k in R if LEVEL[k] == 'PASS'], [k for k in R if LEVEL[k] == 'PARTIAL']

def pictures(folder): return sorted(p.relative_to(OUT).as_posix() for p in (OUT / 'evidence' / folder).glob('*.png'))
BEFORE, AFTER = pictures('before'), pictures('after')
def of(n, items): return [p for p in items if f'UX-{n}-' in p]
EXTRA = {103: ['evidence/desktop/05-move-to-folder.png', 'evidence/desktop/06-moved.png'], 102: ['evidence/desktop/02-new-project.png'], 101: ['evidence/desktop/09-connections.png'], 108: ['evidence/desktop/04-selection-bar.png'], 109: ['evidence/desktop/07-hidden-with-undo.png'], 152: ['evidence/desktop/08-delete-asks.png'],
         106: [], 149: ['evidence/mobile/work-space-phone.png', 'evidence/mobile/tasks-phone.png', 'evidence/mobile/settings-phone.png'], 104: ['evidence/after/UX-135-search-after.png'], 114: ['evidence/after/UX-140-general-after.png'], 122: ['evidence/after/UX-121-many-tasks-after.png'], 143: ['evidence/after/UX-119-tasks-after.png'], 150: ['evidence/after/UX-126-week-overlap-after.png'], 117: ['evidence/after/UX-112-reload-keeps-the-page-after.png'], 145: ['evidence/after/UX-107-file-details-after.png'], 148: ['evidence/after/UX-106-work-space-after.png'], 147: ['evidence/after/UX-109-hide-with-undo-after.png'], 127: ['evidence/after/UX-126-week-overlap-after.png'], 146: ['evidence/after/UX-116-notes-after.png'], 124: ['evidence/after/UX-128-new-event-after.png']}
for k in EXTRA: EXTRA[k] = [p for p in EXTRA[k] if (OUT / p).exists()]

def md(name, text): (OUT / name).write_text(re.sub(r'\n{3,}', '\n\n', text.strip()) + '\n')
def table(head, rows): return '\n'.join(['| ' + ' | '.join(head) + ' |', '|' + '---|' * len(head)] + ['| ' + ' | '.join(str(c).replace('|', '/').replace('\n', ' ') for c in r) + ' |' for r in rows])
def book(name, sheets):
    wb = Workbook(); wb.remove(wb.active)
    for title, head, rows, widths in sheets:
        ws = wb.create_sheet(title); ws.append(head)
        for r in rows: ws.append([('' if c is None else c) for c in r])
        for c in ws[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='182137')
        for i, w in enumerate(widths): ws.column_dimensions[get_column_letter(i + 1)].width = w
        for row in ws.iter_rows():
            for c in row: c.alignment = Alignment(wrap_text=True, vertical='top')
        for row in ws.iter_rows(min_row=2):
            for c in row:
                fill = {'PASS': 'E3F4EC', 'PARTIAL': 'FFF5D9', 'FAIL': 'FBE4E8', 'NOT VERIFIED': 'EEF0F3'}.get(c.value)
                if fill: c.fill = PatternFill('solid', fgColor=fill)
        ws.freeze_panes = 'B2'; ws.auto_filter.ref = ws.dimensions
    wb.save(OUT / name)
def sheet_csv(name, head, rows):
    with open(OUT / name, 'w', newline='') as f: w = csv.writer(f); w.writerow(head); w.writerows(rows)

REG_HEAD = ['ID', 'Recommendation', 'Area', 'Priority', 'Option', 'Implementation', 'Verification', 'What changed', 'Files', 'How it was checked', 'Note', 'Specification']
REG = [[f'UX-{n}', RECS[n]['title'], RECS[n]['m'], RECS[n]['pri'], CHOICE[n], 'IMPLEMENTED', LEVEL[n], *R[n][:3], R[n][4], RECS[n]['spec']] for n in sorted(R)]
sheet_csv('IMPLEMENTATION-REGISTER.csv', REG_HEAD, REG)
book('01-MASTER-IMPLEMENTATION-REGISTER.xlsx', [('Recommendations', REG_HEAD, REG, [9, 36, 14, 10, 8, 16, 14, 60, 44, 40, 40, 34])])
TEST_HEAD = ['Check', 'Command', 'Exit', 'Result', 'Note']
TESTS = RES['commands']
sheet_csv('TEST-REGISTER.csv', TEST_HEAD, TESTS)

md('00-EXECUTIVE-SUMMARY.md', f"""
# Creative Work OS: UX upgrade, 24 December 2026

All 52 recommendations (UX-101 to UX-152) are in the real application, on the local branch `suggestions`. Nothing was pushed, published or released.

- **{len(PASS)} are checked and pass.** {len(PART)} are built and only partly checked, because they need something this computer does not have: {', '.join(f'UX-{n}' for n in PART)}.
- **{RES['totals']}**
- **Two Windows installers were built.** They were not started on Windows. The same desktop files ran here in the real Electron on Linux, with real folders, and all ten steps passed.
- Compared with the version before, there are {RES['diff']}.

## Problems that testing found and that are fixed

{chr(10).join(f'{i + 1}. {d[1]}' for i, d in enumerate(RES['defects'][:6]))}

The full list is in `13-DEFECTS-AND-FIXES.xlsx`.

## What the owner should do next

1. Install the Local Demo on Windows and go through `21-OWNER-MANUAL-RETEST-CHECKLIST.xlsx`.
2. Decide whether the branch may be pushed for review.
3. Read the open points in `20-REMAINING-ISSUES.md`.
""")

md('02-UX101-TO-UX152-IMPLEMENTATION.md', '# What was done for each recommendation\n\n' + '\n\n'.join(
    f"## UX-{n}: {RECS[n]['title']}\n\nOption {CHOICE[n]}. **IMPLEMENTED, {LEVEL[n]}**\n\n{R[n][0]}\n\n- Files: {R[n][1]}\n- Checked with: {R[n][2]}" + (f"\n- Note: {R[n][4]}" if R[n][4] else '') +
    (f"\n- Before: {', '.join(of(n, BEFORE))}" if of(n, BEFORE) else '') + (f"\n- After: {', '.join(of(n, AFTER) + EXTRA.get(n, []))}" if of(n, AFTER) + EXTRA.get(n, []) else '') for n in sorted(R)))

book('03-SPECIFICATION-TRACEABILITY.xlsx', [('By recommendation', ['ID', 'Specification sections', 'Requirement met by', 'Checked with', 'Verification', 'Specification text needs a dated amendment'],
    [[f'UX-{n}', RECS[n]['spec'], R[n][0], R[n][2], LEVEL[n], {115: 'Yes. Product §8.4 and UX §21 list all destinations as tabs.', 116: 'Yes. Product §8.1 and UX §21.3 describe one Overview page.', 113: 'Yes. The 17 December text reaches People and Contacts from Home only.', 122: 'Yes. UX §24 asks before a Task is deleted.', 107: 'No'}.get(n, 'No')] for n in sorted(R)], [9, 40, 60, 44, 14, 50])])

NOT_BUILT = {'Storage onboarding', 'Verification, account linking, invitation', 'Ownership, account and Organisation deletion', 'Founder Control Center', 'Export, updates, restricted mode'}
jrows = []
for j in DATA['journeys']:
    ids = [int(x[3:]) for x in j['recs']]
    state = 'NOT VERIFIED' if j['id'] in RES['journeysNotRun'] else ('PARTIAL' if any(LEVEL[i] == 'PARTIAL' for i in ids) else 'PASS')
    jrows.append([j['id'], j['title'], j['persona'], ' > '.join(j['prop']), ', '.join(j['recs']), '; '.join(dict.fromkeys(R[i][2] for i in ids)) or RES['journeysNotRun'].get(j['id'], ''), state, RES['journeysNotRun'].get(j['id'], '')])
book('04-USER-JOURNEY-VERIFICATION.xlsx', [('Journeys', ['ID', 'Journey', 'Person', 'Steps now', 'Recommendations', 'Checked with', 'Verification', 'Note'], jrows, [7, 34, 20, 70, 22, 50, 14, 50])])

prow = []
for p in DATA['pages']:
    ids = [int(x[3:]) for x in p['recs']]
    prow.append([p['modName'], p['page'], ', '.join(p['recs']) or 'None', 'Changed' if ids else 'Only the shared sizes, dates and words', RES['pageChecks'].get(p['page'], 'light, dark and phone pictures; browser tests'), 'NOT VERIFIED' if p['page'] in RES['pagesNotRun'] else ('PARTIAL' if any(LEVEL[i] == 'PARTIAL' for i in ids) else 'PASS'), RES['pagesNotRun'].get(p['page'], '')])
book('05-PAGE-COVERAGE.xlsx', [('Pages', ['Module', 'Page', 'Recommendations', 'Change', 'Seen in', 'Verification', 'Note'], prow, [24, 40, 28, 34, 44, 14, 50])])

book('06-COMPONENT-CONSISTENCY.xlsx', [('Shared parts', ['Part', 'File', 'Rule', 'Used in'], RES['components'], [26, 46, 60, 60]),
    ('Review of 22 December', ['Part', 'Purpose', 'Where', 'Found then', 'Picture then', 'File', 'Problem then', 'Proposed', 'Reference', 'Rule', 'Exceptions', 'Priority', 'Recommendation'], DATA['matrix'], [20, 26, 22, 34, 30, 30, 34, 34, 10, 34, 30, 10, 14])])
book('07-INTERACTION-COVERAGE.xlsx', [('Interactions', ['Input', 'Where', 'What it does now', 'Keyboard', 'Touch', 'Checked with', 'Verification'], RES['interactions'], [22, 34, 50, 34, 34, 44, 14])])
DEF_HEAD = ['No.', 'Problem', 'Effect', 'Cause', 'Fix', 'Found by', 'Guarded by', 'State']
book('13-DEFECTS-AND-FIXES.xlsx', [('Defects', DEF_HEAD, RES['defects'], [6, 50, 44, 50, 50, 26, 40, 10])])
book('21-OWNER-MANUAL-RETEST-CHECKLIST.xlsx', [('Checklist', ['No.', 'Where', 'Do this', 'You should see', 'Recommendation', 'Your result', 'Your note'], [[i + 1, *c, '', ''] for i, c in enumerate(RES['checklist'])], [6, 22, 60, 60, 16, 14, 40])])

for name in ['08-DESIGN-SYSTEM-COMPLIANCE', '09-STORAGE-ARCHITECTURE-AND-MIGRATION', '12-LIVE-TEST-RESULTS', '14-PERMISSION-AND-SECURITY-REGRESSION', '15-RESPONSIVE-AND-ACCESSIBILITY', '16-PERFORMANCE-RESULTS', '18-PLATFORM-COVERAGE', '19-WINDOWS-BUILD-AND-INSTALLATION', '20-REMAINING-ISSUES', '22-RELEASE-READINESS', 'MASTER-PLAN', 'PROGRESS', 'DECISIONS', 'REMAINING-WORK']:
    md(f'{name}.md', (HERE / 'text' / f'{name}.md').read_text())
diff = subprocess.run(['git', 'diff', '--stat=200', 'fac2d0d', '--', '.', ':!docs'], cwd=ROOT, capture_output=True, text=True).stdout
md('10-CHANGED-FILES.md', f"# Changed files\n\nCompared with `fac2d0d`, without the documents and pictures.\n\n```\n{diff.strip()}\n```")
md('11-AUTOMATED-TEST-RESULTS.md', '# Automated test results\n\n' + table(TEST_HEAD, TESTS) + '\n\n' + RES['testNotes'])

shots = []
for folder in sorted(p.name for p in (OUT / 'evidence').iterdir() if p.is_dir()):
    for p in pictures(folder):
        w, h = Image.open(OUT / p).size
        m = re.search(r'UX-(\d+)', p)
        shots.append([p, folder, f'UX-{m[1]}' if m else '', f'{w}x{h}', {'before': 'fac2d0d'}.get(folder, 'suggestions'), {'desktop': 'Electron on Linux', 'mobile': 'Browser as a phone'}.get(folder, 'Chromium'), 'dark' if folder == 'dark' else 'light'])
sheet_csv('17-SCREENSHOT-MANIFEST.csv', ['File', 'Folder', 'Recommendation', 'Size', 'Version', 'Taken in', 'Theme'], shots)

# The review page. Pictures are inside it, so it opens anywhere by itself.
def data_uri(path):
    im = Image.open(OUT / path).convert('RGB'); im.thumbnail((1280, 1280)); b = io.BytesIO(); im.save(b, 'JPEG', quality=72, optimize=True)
    return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()
used, items = {}, []
def use(p):
    if p not in used: used[p] = data_uri(p)
    return p
for n in sorted(R):
    a = list(dict.fromkeys(of(n, AFTER) + EXTRA.get(n, [])))
    items.append({'id': f'UX-{n}', 'title': RECS[n]['title'], 'area': RECS[n]['m'], 'pri': RECS[n]['pri'], 'opt': CHOICE[n], 'ver': LEVEL[n], 'was': RECS[n]['cur'], 'now': R[n][0], 'files': R[n][1], 'how': R[n][2], 'note': R[n][4], 'spec': RECS[n]['spec'], 'before': [use(p) for p in of(n, BEFORE)], 'after': [use(p) for p in a]})
gallery = {f: [use(p) for p in pictures(f)] for f in ('dark', 'mobile', 'desktop')}
docs = sorted(p.name for p in OUT.iterdir() if p.is_file() and p.suffix in ('.md', '.xlsx', '.csv'))
page = (HERE / 'review.template.html').read_text()
page = page.replace('__ITEMS__', json.dumps(items).replace('</', '<\\/')).replace('__PICS__', json.dumps(used)).replace('__GALLERY__', json.dumps(gallery)).replace('__DOCS__', json.dumps(docs)).replace('__TESTS__', json.dumps(TESTS).replace('</', '<\\/')).replace('__TOTALS__', html.escape(RES['totals'])).replace('__PASS__', str(len(PASS))).replace('__PARTIAL__', str(len(PART)))
(OUT / 'CWOS-COMPLETE-UX-UPGRADE-REVIEW.html').write_text(page)

zip_path = OUT / 'CWOS-COMPLETE-UX-UPGRADE-EVIDENCE.zip'
secret = re.compile(rb'(sk_live_[A-Za-z0-9]|sk-[A-Za-z0-9]{20}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE' rb' KEY|ghp_[A-Za-z0-9]{20})')
# Invented people use .test addresses. Any other address would belong to someone.
person = re.compile(rb'[A-Za-z0-9._-]+@(?![A-Za-z0-9.-]*\.test\b)[A-Za-z0-9-]+\.(?:com|org|net|in|io)\b')
with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as z:
    for p in sorted(OUT.rglob('*')):
        if not p.is_file() or p == zip_path or '__pycache__' in p.parts: continue
        blob = p.read_bytes()
        if p.suffix not in ('.png', '.xlsx'):
            assert not secret.search(blob), f'secret in {p}'
            assert not person.search(blob), f'address of a person in {p}: {person.search(blob)[0]}'
        z.write(p, f'cwos-ux-upgrade/{p.relative_to(OUT).as_posix()}')
missing = [d for d in docs if not (OUT / d).exists()]
print(len(items), 'items', len(used), 'pictures in the page', len(shots), 'pictures', len(docs), 'documents', f'{zip_path.stat().st_size / 1e6:.1f} MB zip', f"{(OUT / 'CWOS-COMPLETE-UX-UPGRADE-REVIEW.html').stat().st_size / 1e6:.1f} MB page", 'missing', missing)
