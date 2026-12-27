import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { STUDIO_ORGS, STUDIO_PROJECT_NAMES, projectStudio } from './studio-list';

/** The files of the populated studio. Every computer writes the same ones, so everybody can open what the lists show. */
/** The bytes are made only when somebody needs them. */
export interface SampleFile { path: string; bytes: () => Buffer; description?: string; stage?: string; progress?: 'Not Started' | 'In Progress' | 'Nearly Complete' | 'Complete'; number?: string }
export interface SampleFolder { studio: string; place: string; section: 'work_space' | 'project_documents' | 'project_library' | 'organisation_library' | 'personal_workspace'; projectIndex?: number; /** The one person it belongs to. */ person?: number; name: string; files: SampleFile[] }

/** The same words always give the same id. */
export const sampleId = (text: string) => crypto.createHash('sha256').update(text).digest('hex').replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-4$3-8$4-$5');

function pdf(title: string, lines: string[], drawing = false): Buffer {
  const text = (value: string) => value.replace(/[^\x20-\x7e]/g, '-').replace(/[\\()]/g, '\\$&');
  const plan = ['2 w 70 180 455 300 re S', '1.2 w', '70 330 m 300 330 l S', '300 180 m 300 480 l S', '300 380 m 525 380 l S', '410 180 m 410 330 l S', '0.5 w [4 3] 0 d 50 330 m 545 330 l S 300 160 m 300 500 l S [] 0 d',
    ...[['Living', 160, 410], ['Kitchen', 160, 250], ['Court', 390, 430], ['Bedroom', 335, 280], ['Bath', 445, 250]].map(([name, x, y]) => `BT /F1 11 Tf ${x} ${y} Td (${name}) Tj ET`)];
  const page = [`BT /F1 20 Tf 60 780 Td (${text(title)}) Tj ET`, ...lines.map((line, i) => `BT /F1 11 Tf 60 ${750 - i * 18} Td (${text(line)}) Tj ET`), ...(drawing ? plan : [])].join('\n');
  const parts = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${page.length} >>\nstream\n${page}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n';
  const at = parts.map((part, i) => { const start = out.length; out += `${i + 1} 0 obj\n${part}\nendobj\n`; return start; });
  const table = out.length;
  return Buffer.from(`${out}xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`, 'latin1');
}

/** A simple picture: sky, ground and a house, in colours that follow the seed. */
function png(seed: string): Buffer {
  const [a, b, c, d] = crypto.createHash('sha256').update(seed).digest() as unknown as [number, number, number, number];
  const W = 640, H = 420, ground = 280 + (a % 40), left = 120 + (b % 160), wide = 220 + (c % 140), top = 130 + (d % 60);
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const house = x > left && x < left + wide && y > top && y < ground, roof = y > top - 14 && y <= top && x > left - 18 && x < left + wide + 18;
    const window = house && (x - left) % 60 > 18 && (x - left) % 60 < 46 && (y - top) % 62 > 20 && (y - top) % 62 < 52;
    const colour = window ? [96, 122, 140] : roof ? [92, 74, 66] : house ? [214, 198 - (a % 20), 174 - (b % 24)] : y < ground ? [150 + y / 5, 184 + y / 8, 214 + y / 12] : [122 + (c % 30), 138, 98 - (y - ground) / 6];
    const at = y * (W * 3 + 1) + 1 + x * 3;
    for (let i = 0; i < 3; i++) raw[at + i] = Math.max(0, Math.min(255, Math.round(colour[i]!)));
  }
  const chunk = (kind: string, body: Buffer) => { const head = Buffer.concat([Buffer.from(kind, 'latin1'), body]), size = Buffer.alloc(4), sum = Buffer.alloc(4); size.writeUInt32BE(body.length); sum.writeUInt32BE(zlib.crc32(head)); return Buffer.concat([size, head, sum]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Word and Excel files are ZIP files. Theirs need no compression here. */
function zip(entries: Array<[string, string]>): Buffer {
  const body: Buffer[] = [], list: Buffer[] = [];
  let at = 0;
  for (const [name, text] of entries) {
    const data = Buffer.from(text, 'utf8'), label = Buffer.from(name, 'utf8'), head = Buffer.alloc(30), row = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x5a21, 12); head.writeUInt32LE(zlib.crc32(data), 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(label.length, 26);
    row.writeUInt32LE(0x02014b50, 0); row.writeUInt16LE(20, 4); head.copy(row, 6, 4, 30); row.writeUInt32LE(at, 42);
    body.push(head, label, data); list.push(row, label);
    at += 30 + label.length + data.length;
  }
  const table = Buffer.concat(list), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(table.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...body, table, end]);
}
const xml = (text: string) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const office = (main: string, type: string, parts: Array<[string, string]>, more = '') => zip([
  ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/${main}" ContentType="application/vnd.openxmlformats-officedocument.${type}.main+xml"/>${more}</Types>`],
  ['_rels/.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${main}"/></Relationships>`], ...parts]);
const docx = (title: string, lines: string[]) => office('word/document.xml', 'wordprocessingml.document', [['word/document.xml',
  `${HEAD}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:rPr><w:b/><w:sz w:val="36"/></w:rPr><w:t>${xml(title)}</w:t></w:r></w:p>${lines.map((line) => `<w:p><w:r><w:t>${xml(line)}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`]]);
const xlsx = (sheet: string, rows: string[][]) => office('xl/workbook.xml', 'spreadsheetml.sheet', [
  ['xl/workbook.xml', `${HEAD}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xml(sheet)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
  ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`],
  ['xl/worksheets/sheet1.xml', `${HEAD}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((row, r) => `<row r="${r + 1}">${row.map((cell, c) => `<c r="${String.fromCharCode(65 + c)}${r + 1}" t="inlineStr"><is><t>${xml(cell)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`]
], '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
const dxf = () => { const box: Array<[number, number]> = [[0, 0], [12000, 0], [12000, 8000], [0, 8000], [0, 0]]; return Buffer.from(`0\nSECTION\n2\nENTITIES\n${box.slice(1).map(([x, y], i) => `0\nLINE\n8\nWalls\n10\n${box[i]![0]}\n20\n${box[i]![1]}\n11\n${x}\n21\n${y}\n`).join('')}0\nLINE\n8\nWalls\n10\n6000\n20\n0\n11\n6000\n21\n8000\n0\nENDSEC\n0\nEOF\n`); };

/** Only chosen people open this folder: the example for access to a single folder. It is in the first Project. */
export const FEES = '05 Fees';
const feeFiles = (name: string): SampleFile[] => [
  { path: `${FEES}/Fee agreement.pdf`, bytes: () => pdf(`Fee agreement - ${name}`, ['Concept 15 %, design 25 %, tender 20 %, construction 40 %.']), description: 'Signed' },
  { path: `${FEES}/Invoices.xlsx`, bytes: () => xlsx('Invoices', [['No.', 'Part', 'Paid'], ['1', 'Concept', 'Yes'], ['2', 'Design', 'No']]) }
];

export const SAMPLE_STAGES = ['Concept', 'Design Development', 'Tender', 'Construction'];

function projectFiles(name: string, n: number): SampleFile[] {
  const stage = SAMPLE_STAGES[n % SAMPLE_STAGES.length]!;
  return [
    { path: '01 Drawings/Floor plans/Ground floor.pdf', bytes: () => pdf(`${name} - Ground floor`, ['Scale 1:100', `Drawing A-1${n}1`], true), description: 'Living, kitchen and court at level 0', stage, progress: 'In Progress', number: `A-1${n}1` },
    { path: '01 Drawings/Floor plans/First floor.pdf', bytes: () => pdf(`${name} - First floor`, ['Scale 1:100', `Drawing A-1${n}2`], true), description: 'Bedrooms and terrace', stage, progress: 'Not Started', number: `A-1${n}2` },
    { path: '01 Drawings/Floor plans/Ground floor.dxf', bytes: () => dxf(), description: 'For the engineers', stage, progress: 'In Progress' },
    { path: '01 Drawings/Sections/Section A-A.pdf', bytes: () => pdf(`${name} - Section A-A`, ['Scale 1:50', 'Ceiling height 3.0 m, parapet 0.9 m'], true), stage, progress: 'Nearly Complete', number: `A-3${n}1` },
    { path: '02 Visualisations/Street view.png', bytes: () => png(`${name} street`), description: 'Sent to the client', stage: 'Concept', progress: 'Complete' },
    { path: '02 Visualisations/Court at noon.png', bytes: () => png(`${name} court`), stage: 'Concept', progress: 'Complete' },
    { path: '03 Schedules/Door schedule.xlsx', bytes: () => xlsx('Doors', [['No.', 'Room', 'Width', 'Material'], ['D1', 'Entrance', '1200', 'Teak'], ['D2', 'Kitchen', '900', 'Oak'], ['D3', 'Bath', '800', 'Laminate']]), description: 'Doors D1 to D3', stage: 'Tender', progress: 'In Progress' },
    { path: '03 Schedules/Material schedule.xlsx', bytes: () => xlsx('Materials', [['Place', 'Material', 'Finish'], ['Court', 'Kota stone', 'Honed'], ['Living', 'Oak', 'Oiled'], ['Walls', 'Lime plaster', 'Smooth']]), stage: 'Tender', progress: 'Not Started' },
    { path: '04 Site photos/Site from the road.png', bytes: () => png(`${name} site`) },
    { path: 'Design brief.docx', bytes: () => docx(`Design brief - ${name}`, ['The client asks for daylight in every room and a shaded court.', 'Local stone and lime plaster. The budget is agreed.', 'Handover in eighteen months.']), description: 'Agreed with the client', stage: 'Concept', progress: 'Complete' }
  ];
}

/** Every folder of the studios. The archived Project keeps none. */
export function studioFolders(people: ReadonlyArray<{ index: number; name: string; studio: 0 | 1 | 2 }>): SampleFolder[] {
  return [
    ...STUDIO_PROJECT_NAMES.flatMap((name, i): SampleFolder[] => (i === 14 ? [] : [
      { studio: STUDIO_ORGS[projectStudio(i)].name, place: `Projects/${name}`, section: 'work_space', projectIndex: i, name, files: [...projectFiles(name, i % 10), ...(i === 0 ? feeFiles(name) : [])] },
      ...(i % 2 ? [] : [{ studio: STUDIO_ORGS[projectStudio(i)].name, place: `Documents/${name}/Contracts and permits`, section: 'project_documents' as const, projectIndex: i, name: 'Contracts and permits', files: [
        { path: 'Agreement.pdf', bytes: () => pdf(`Agreement - ${name}`, ['Between the client and the studio.', 'The fee is paid in five parts.']) },
        { path: 'Planning permit.pdf', bytes: () => pdf(`Planning permit - ${name}`, ['Wall height up to three metres.', 'Valid for three years.']) },
        { path: 'Fee proposal.docx', bytes: () => docx(`Fee proposal - ${name}`, ['Concept 15 %, design 25 %, tender 20 %, construction 40 %.']) }
      ] }]),
      { studio: STUDIO_ORGS[projectStudio(i)].name, place: `Project libraries/${name}/References`, section: 'project_library', projectIndex: i, name: 'References', files: [
        { path: 'Stone for the court.png', bytes: () => png(`${name} stone`), description: 'What the client liked' },
        { path: 'Window details.pdf', bytes: () => pdf(`Window details - ${name}`, ['Scale 1:5', 'Oak frame, stone sill'], true), description: 'From the Library of the studio' }
      ] }
    ])),
    // Everybody has a folder of their own outside Projects. Only they see it.
    ...people.map(({ index, name, studio }): SampleFolder => ({ studio: STUDIO_ORGS[studio].name, place: `Own files/${name}/My references`, section: 'personal_workspace', person: index, name: 'My references', files: [
      { path: 'Ideas/Quiet rooms.docx', bytes: () => docx('Quiet rooms', ['Low light, one window, nothing on the walls.']), description: 'For the next competition' },
      { path: 'Ideas/Roof garden.png', bytes: () => png(`${name} roof`) },
      { path: 'Hours of this month.xlsx', bytes: () => xlsx('Hours', [['Day', 'Project', 'Hours'], ['1', 'Courtyard House', '6'], ['2', 'Lakeview Apartments', '7']]) }
    ] })),
    ...STUDIO_ORGS.map(({ name }): SampleFolder => ({ studio: name, place: 'Studio library', section: 'organisation_library', name: 'Studio library', files: [
      { path: 'Details/Window sill.pdf', bytes: () => pdf('Window sill', ['Scale 1:5', 'Stone sill with a 10 mm drip'], true), description: 'For exposed sites' },
      { path: 'Details/Parapet.pdf', bytes: () => pdf('Parapet', ['Scale 1:5', 'Metal cap, 2 % fall'], true), description: 'Flat roof edge' },
      { path: 'Materials/Kota stone.png', bytes: () => png('kota'), description: 'Honed, for courts and paths' },
      { path: 'Materials/Oak samples.png', bytes: () => png('oak'), description: 'Oiled and untreated' },
      { path: 'Templates/Site visit report.docx', bytes: () => docx('Site visit report', ['Project:', 'Date:', 'Present:', 'Seen:', 'To do:']), description: 'One for every visit' },
      { path: 'Templates/Fee calculator.xlsx', bytes: () => xlsx('Fee', [['Stage', 'Part of the fee'], ['Concept', '15 %'], ['Design', '25 %'], ['Tender', '20 %'], ['Construction', '40 %']]) }
    ] }))
  ];
}

/** Writes what is missing and never touches a file that is there. */
export async function writeSampleFiles(root: string, folders: SampleFolder[]): Promise<void> {
  for (const folder of folders) for (const file of folder.files) {
    const target = path.join(root, folder.studio, folder.place, file.path);
    if (await fs.access(target).then(() => true, () => false)) continue;
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, file.bytes(), { flag: 'wx' }).catch((cause: NodeJS.ErrnoException) => { if (cause.code !== 'EEXIST') throw cause; });
  }
}
