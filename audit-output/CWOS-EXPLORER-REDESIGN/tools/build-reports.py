"""Checklist, traceability, manifest, test results and the picture page. Run from the repository root."""
import csv, html, json, re, sys
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from PIL import Image
HERE = Path(__file__).resolve().parent; OUT = HERE.parent
sys.path.insert(0, str(HERE))
from register import ROWS
RES = json.loads((HERE / 'results.json').read_text())
HEAD = ['Requirement ID', 'Module', 'Page', 'Component', 'Function', 'Expected behaviour', 'Actual behaviour', 'Implementation files', 'Test method', 'Result', 'Screenshot path', 'Remaining issue', 'Recommended action']
count = {}
rows = []
for row in ROWS:
    code = {'Navigation': 'NAV', 'Projects': 'PRO', 'Work Space': 'WS', 'Interactions': 'INT', 'Security': 'SEC', 'Quality': 'QUA', 'Platform': 'PLA', 'Reference': 'REF'}[row[0]]
    count[code] = count.get(code, 0) + 1
    if row[9]: assert (OUT / row[9]).exists(), row[9]
    rows.append([f'{code}-{count[code]:02d}', *row])
wb = Workbook(); ws = wb.active; ws.title = 'Checklist'; ws.append(HEAD)
for r in rows: ws.append(r)
for i, w in enumerate([14, 13, 18, 18, 24, 34, 48, 46, 36, 15, 40, 34, 34]): ws.column_dimensions[get_column_letter(i + 1)].width = w
fills = {'PASS': 'E3F4EC', 'PARTIAL': 'FFF5D9', 'FAIL': 'FBE4E8', 'BLOCKED': 'FBE4E8', 'NOT VERIFIED': 'EEF0F3', 'NOT APPLICABLE': 'EEF0F3'}
for row in ws.iter_rows():
    for c in row:
        c.alignment = Alignment(wrap_text=True, vertical='top')
        if c.row == 1: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='182137')
        elif c.value in fills: c.fill = PatternFill('solid', fgColor=fills[c.value])
ws.freeze_panes = 'B2'; ws.auto_filter.ref = ws.dimensions
wb.save(OUT / 'PROJECTS-AND-WORKSPACE-CHECKLIST.xlsx')
UX = {'UX-101': 'Not changed, checked again in the desktop journey', 'UX-102': 'Not changed, checked again', 'UX-103': 'Not changed, checked again', 'UX-105': 'Replaced: Search, Sort, Filter, the view and More stand above the list', 'UX-106': 'Kept, columns can now sort and resize', 'UX-107': 'Kept, with type, size, storage and access', 'UX-108': 'Kept, also in Tiles and with folders', 'UX-109': 'Kept', 'UX-110': 'Kept, with folders and tiles', 'UX-111': 'Kept', 'UX-112': 'Kept, the open folder is part of the address', 'UX-114': 'Changed: closed, the sidebar is a row of icons', 'UX-115': 'Not changed', 'UX-116': 'Not changed', 'UX-117': 'Kept, also choice, search and place inside a list', 'UX-118': 'Not changed', 'UX-137': 'Not changed (A)', 'UX-143': 'Kept', 'UX-144': 'Kept', 'UX-145': 'Kept, and Back asks before typed text is lost', 'UX-147': 'Kept', 'UX-148': 'Kept: rows, levels and counts', 'UX-149': 'Kept, both views on a phone', 'UX-150': 'Kept', 'UX-151': 'Kept: empty folder, nothing found, offline, storage away', 'UX-152': 'Kept'}
line = lambda cells: '| ' + ' | '.join(str(c).replace('|', '/') for c in cells) + ' |'
def table(head, body): return '\n'.join([line(head), '|' + '---|' * len(head), *map(line, body)])
(OUT / 'REQUIREMENT-TRACEABILITY.md').write_text('# Requirements and files\n\n' + table(['ID', 'Page', 'Function', 'Files', 'Checked with', 'Result'], [[r[0], r[2], r[4], r[7] or 'None', r[8], r[9]] for r in rows]) + '\n\n## Earlier recommendations\n\n' + table(['ID', 'What this work did'], UX.items()) + '\n')
(OUT / 'TEST-RESULTS.md').write_text('# Test results\n\n' + table(['Check', 'Command', 'Exit', 'Result'], RES['tests']) + '\n\n' + RES['notes'] + '\n')
(OUT / 'PERFORMANCE-RESULTS.md').write_text(RES['speed'])
(OUT / '14-TEST-RESULTS/results.json').write_text(json.dumps(RES['tests'], indent=1))

ids = {}
for r in rows:
    if r[10]: ids.setdefault(r[10], []).append(r)
shots = []
for p in sorted(OUT.glob('[0-9][0-9]-*/*.png')):
    rel = p.relative_to(OUT).as_posix(); w, h = Image.open(p).size
    linked = ids.get(rel, [])
    dark = rel.startswith('12-'); desk = rel.startswith('13-'); tiles = 'tiles' in rel
    page = 'Projects' if 'PROJECTS/' in rel or 'projects' in rel or 'section' in rel else 'Desktop app' if desk else 'Work Space'
    state = 'NOT APPLICABLE' if rel.startswith('01-') else (linked[0][9] if linked else 'PASS')
    shots.append({'file': rel, 'page': page, 'view': 'Tiles' if tiles else 'Details', 'theme': 'Dark' if dark else 'Light', 'platform': 'Electron on Linux' if desk else 'Chromium', 'size': f'{w}x{h}', 'version': 'before' if rel.startswith('01-') else 'after', 'status': state, 'ids': [r[0] for r in linked], 'left': '; '.join(r[11] for r in linked if r[11])})
with open(OUT / 'SCREENSHOT-MANIFEST.csv', 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['File', 'Page', 'View', 'Theme', 'Platform', 'Viewport', 'Version', 'Test status', 'Requirements', 'Remaining'])
    for s in shots: w.writerow([s['file'], s['page'], s['view'], s['theme'], s['platform'], s['size'], s['version'], s['status'], ' '.join(s['ids']), s['left']])
pairs = [('Projects', '01-BEFORE/01-projects.png', '02-PROJECTS/03-details.png'), ('Work Space', '01-BEFORE/02-work-space.png', '03-WORKSPACE-DETAILS/09-details.png'), ('Choosing the view', '01-BEFORE/view-panel.png', '03-WORKSPACE-DETAILS/columns-and-more.png'), ('Phone', '01-BEFORE/work-space-phone.png', '11-RESPONSIVE/work-space-details-390x844.png')]
for _, a, b in pairs: assert (OUT / a).exists() and (OUT / b).exists(), (a, b)
(OUT / 'screenshot-index.html').write_text((HERE / 'index.template.html').read_text().replace('__SHOTS__', json.dumps(shots)).replace('__PAIRS__', json.dumps(pairs)))
print(len(rows), 'requirements', {s: sum(r[9] == s for r in rows) for s in fills}, len(shots), 'pictures')
