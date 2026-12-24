"""Checklist, traceability, manifest, test results and the picture page. Run from the repository root."""
import csv, json, re, sys
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from PIL import Image
HERE = Path(__file__).resolve().parent; OUT = HERE.parent
sys.path.insert(0, str(HERE))
from register import ROWS
RES = json.loads((HERE / 'results.json').read_text())
HEAD = ['Requirement ID', 'Original UX ID', 'Module', 'Page', 'Section', 'Component', 'Action', 'Expected behaviour', 'Actual behaviour', 'Implementation file', 'Test method', 'Platform', 'Result', 'Screenshot link', 'Defect', 'Fix applied', 'Retest result', 'Remaining issue']
CODE = {'Names': 'NAM', 'Shell': 'SHL', 'Pin': 'PIN', 'Back': 'NAV', 'Projects': 'PRO', 'Workspace': 'WSP', 'Add to Projects': 'ADD', 'Project': 'TAB', 'Tools': 'TLB', 'List': 'LST', 'Gallery': 'GAL', 'Interactions': 'INT', 'Storage': 'STO', 'Offline': 'OFF', 'Security': 'SEC', 'Quality': 'QUA', 'Reference': 'REF'}
count, rows = {}, []
for area, ux, page, section, part, action, expected, actual, files, test, platform, result, picture, defect, fix, retest, left in ROWS:
    c = CODE[area]; count[c] = count.get(c, 0) + 1
    if picture: assert (OUT / picture).exists(), picture
    rows.append([f'{c}-{count[c]:02d}', ux, area, page, section, part, action, expected, actual, files, test, platform, result, picture, defect, fix, retest, left])
wb = Workbook(); ws = wb.active; ws.title = 'Checklist'; ws.append(HEAD)
fills = {'PASS': 'E3F4EC', 'PARTIAL': 'FFF5D9', 'FAIL': 'FBE4E8', 'BLOCKED': 'FBE4E8', 'NOT VERIFIED': 'EEF0F3', 'NOT APPLICABLE': 'EEF0F3'}
for r in rows: ws.append(r)
for i, w in enumerate([14, 11, 14, 20, 18, 18, 26, 32, 46, 40, 34, 18, 15, 38, 34, 34, 11, 32]): ws.column_dimensions[get_column_letter(i + 1)].width = w
for row in ws.iter_rows():
    for c in row:
        c.alignment = Alignment(wrap_text=True, vertical='top')
        if c.row == 1: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='182137')
        elif c.column == 13: c.fill = PatternFill('solid', fgColor=fills[c.value])
        elif c.column == 14 and c.value: c.hyperlink = c.value; c.font = Font(color='1F56A8', underline='single')
ws.freeze_panes = 'B2'; ws.auto_filter.ref = ws.dimensions
total = {s: sum(r[12] == s for r in rows) for s in fills}
s2 = wb.create_sheet('Summary')
for line_ in [['Result', 'Requirements'], *total.items(), ['All', len(rows)]]: s2.append(list(line_))
s2.column_dimensions['A'].width = 20
wb.save(OUT / '03-FINAL-ACCEPTANCE-CHECKLIST.xlsx')

line = lambda cells: '| ' + ' | '.join(str(c).replace('|', '/') for c in cells) + ' |'
def table(head, body): return '\n'.join([line(head), '|' + '---|' * len(head), *map(line, body)])
UX = {'UX-101': 'Kept. Choosing a folder in connected storage is new', 'UX-102': 'Kept, checked again on the desktop', 'UX-103': 'Kept, with the path of the chosen folder', 'UX-105': 'Changed: everything about the view is in one View menu', 'UX-106': 'Kept, with four fields', 'UX-107': 'Kept, with preview, reference number and Add to Projects', 'UX-108': 'Kept, with Add to Projects and Pin', 'UX-109': 'Kept, with Restore Hidden Items', 'UX-110': 'Kept, with Ctrl+Shift+N and Ctrl+F', 'UX-111': 'Kept', 'UX-112': 'Kept, Workspace has an address too', 'UX-113': 'Changed: Home, Workspace, Projects, Library, More', 'UX-114': 'Kept, the heading leads to Workspace', 'UX-115': 'Replaced by the fixed tabs', 'UX-116': 'Replaced by one Overview', 'UX-117': 'Kept', 'UX-118': 'Kept', 'UX-137': 'Not changed', 'UX-143': 'Kept: one Explorer for all three pages', 'UX-144': 'Kept', 'UX-145': 'Kept', 'UX-147': 'Changed to the new names', 'UX-148': 'Kept', 'UX-149': 'Kept', 'UX-150': 'Kept', 'UX-151': 'Kept', 'UX-152': 'Kept'}
(OUT / '02-REQUIREMENT-TRACEABILITY.md').write_text('# Requirements, files and tests\n\n' + table(['ID', 'UX', 'Page', 'Action', 'Files', 'Checked with', 'Result'], [[r[0], r[1], r[3], f'{r[5]}: {r[6]}', r[9] or 'None', r[10], r[12]] for r in rows]) + '\n\n## Earlier recommendations\n\n' + table(['ID', 'What this work did'], UX.items()) + '\n')
(OUT / '06-TEST-RESULTS.md').write_text('# Test results\n\n' + table(['Check', 'Command', 'Exit', 'Result'], RES['tests']) + '\n\n' + RES['notes'] + '\n')
(OUT / '09-PERFORMANCE-RESULTS.md').write_text(RES['speed'])
(OUT / '20-TEST-RESULTS').mkdir(exist_ok=True)
(OUT / '20-TEST-RESULTS/results.json').write_text(json.dumps(RES['tests'], indent=1))
fixed = [r for r in rows if r[14]]
(OUT / '07-FIXED-DEFECTS.md').write_text('# Fixed defects\n\n' + table(['ID', 'Defect', 'Fix', 'Checked again'], [[r[0], r[14], r[15], r[16]] for r in fixed] + RES['more_fixed']) + '\n')
(OUT / '08-REMAINING-ISSUES.md').write_text('# What is left\n\n' + table(['ID', 'Page', 'Result', 'What is left'], [[r[0], r[3] or 'All', r[12], r[17]] for r in rows if r[17]]) + '\n\n' + RES['limits'] + '\n')

ids = {}
for r in rows:
    if r[13]: ids.setdefault(r[13], []).append(r)
NAMES = {'01': 'Before', '02': 'Shell', '03': 'Projects', '04': 'Workspace', '05': 'Add to Projects', '06': 'Project', '07': 'Project Work Space', '08': 'List', '09': 'Gallery', '10': 'Menus', '11': 'File Details', '12': 'Pin', '13': 'Back and paths', '14': 'Storage', '15': 'Permissions', '16': 'Offline', '17': 'Sizes', '18': 'Dark', '19': 'Desktop app'}
shots, seen = [], set()
for p in sorted(OUT.glob('[0-9][0-9]-*/*.png')):
    rel = p.relative_to(OUT).as_posix(); w, h = Image.open(p).size
    linked = ids.get(rel, []); before = rel.startswith('01-')
    num = re.match(r'(\d+)-', p.name)
    if num and not rel.startswith('19-') and not (before and num[1] != '01'): seen.add(int(num[1]))
    shots.append({'file': rel, 'page': NAMES[rel[:2]], 'view': 'Gallery' if re.search('gallery|tiles', rel, re.I) else 'List', 'theme': 'Dark' if rel.startswith('18-') else 'Light', 'platform': 'Electron on Linux' if rel.startswith('19-') else 'Chromium', 'size': f'{w}x{h}', 'version': 'before' if before else 'after',
      'status': 'NOT APPLICABLE' if before else linked[0][12] if linked else 'PASS', 'ids': [r[0] for r in linked], 'left': '; '.join(r[17] for r in linked if r[17])})
DESKTOP = {27: '19-ELECTRON/23-files-added.png', 28: '19-ELECTRON/22-folder-connected.png', 56: '19-ELECTRON/25-new-folder.png', 71: '19-ELECTRON/27-preview.png', 72: '19-ELECTRON/05-move-to-folder.png', 73: '19-ELECTRON/05b-copy-to-folder.png', 82: '19-ELECTRON/12-connections.png', 83: '19-ELECTRON/12-connections.png', 84: '19-ELECTRON/12-connections.png', 85: '19-ELECTRON/11-storage-away.png', 95: '19-ELECTRON/35-projects.png', 92: '17-RESPONSIVE/project-work-space-list-1366x768.png', 93: '17-RESPONSIVE/project-work-space-list-1024x768.png', 94: '17-RESPONSIVE/project-work-space-list-390x844.png'}
for n, f in DESKTOP.items(): assert (OUT / f).exists(), f; seen.add(n)
missing = [n for n in range(1, 97) if n not in seen]
cover = f'{96 - len(missing)} of the 96 states in the request have a picture. Missing: ' + (', '.join(map(str, missing)) or 'none') + f'. {len(shots)} pictures, {len(rows)} requirements: ' + ', '.join(f'{v} {k}' for k, v in total.items() if v) + '.'
with open(OUT / 'SCREENSHOT-MANIFEST.csv', 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['File', 'Page', 'View', 'Theme', 'Platform', 'Size', 'Version', 'Test status', 'Requirements', 'Remaining'])
    for s in shots: w.writerow([s['file'], s['page'], s['view'], s['theme'], s['platform'], s['size'], s['version'], s['status'], ' '.join(s['ids']), s['left']])
pairs = [('Projects', '01-BEFORE/01-projects-list.png', '03-PROJECTS/08-list.png'), ('Projects, tiles', '01-BEFORE/01-projects-tiles.png', '09-GALLERY/09-projects-gallery.png'), ('Files of a Project', '01-BEFORE/01-project-files-list.png', '08-LIST/60-list.png'), ('Files of a Project, tiles', '01-BEFORE/01-project-files-tiles.png', '09-GALLERY/61-gallery.png'), ('Phone', '01-BEFORE/01-project-files-phone.png', '17-RESPONSIVE/project-work-space-list-390x844.png')]
modes = [('Projects', '03-PROJECTS/08-list.png', '09-GALLERY/09-projects-gallery.png'), ('Workspace', '08-LIST/30-workspace-list.png', '09-GALLERY/31-workspace-gallery.png'), ('Project Work Space', '08-LIST/60-list.png', '09-GALLERY/61-gallery.png')]
for _, a, b in pairs + modes: assert (OUT / a).exists() and (OUT / b).exists(), (a, b)
page = (HERE / 'index.template.html').read_text()
for key, value in {'__SHOTS__': shots, '__PAIRS__': pairs, '__MODES__': modes, '__LEFT__': [f'{r[0]} ({r[12]}): {r[17]}' for r in rows if r[17]], '__COVER__': cover}.items(): page = page.replace(key, json.dumps(value))
(OUT / 'screenshot-index.html').write_text(page)
(OUT / 'tools/coverage.txt').write_text(cover + '\n')
print(cover)
