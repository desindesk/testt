import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface StudioProjectDef {
  code: string;
  name: string;
  orgKey: 'meridian' | 'form_material' | 'urban_field';
  orgFolder: string;
}

export const STUDIO_PROJECTS: StudioProjectDef[] = [
  // Organisation A — Meridian Architecture Studio (15 Projects)
  { code: 'PRJ-001', name: 'Courtyard_House', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-002', name: 'The_Brick_Residence', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-003', name: 'Lakeview_Apartments', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-004', name: 'Riverfront_Cultural_Centre', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-005', name: 'Urban_Grove_Office', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-006', name: 'Hillside_Retreat', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-007', name: 'Heritage_House_Restoration', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-008', name: 'Greenfield_School', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-009', name: 'Community_Learning_Centre', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-010', name: 'Botanical_Landscape_Park', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-011', name: 'Contemporary_Dental_Clinic', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-012', name: 'Coastal_Weekend_House', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-013', name: 'Civic_Library_Extension', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-014', name: 'Timber_Pavilion_Competition', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  { code: 'PRJ-015', name: 'Harbour_Mixed_Use_Tower', orgKey: 'meridian', orgFolder: 'Meridian_Architecture' },
  // Organisation B — Form & Material Interiors (6 Projects)
  { code: 'PRJ-016', name: 'Boutique_Hotel_Interiors', orgKey: 'form_material', orgFolder: 'Form_and_Material' },
  { code: 'PRJ-017', name: 'Material_Research_Studio', orgKey: 'form_material', orgFolder: 'Form_and_Material' },
  { code: 'PRJ-018', name: 'Artisan_Bakery_Flagship', orgKey: 'form_material', orgFolder: 'Form_and_Material' },
  { code: 'PRJ-019', name: 'Atrium_Penthouse_Fitout', orgKey: 'form_material', orgFolder: 'Form_and_Material' },
  { code: 'PRJ-020', name: 'Acoustic_Gallery_Suite', orgKey: 'form_material', orgFolder: 'Form_and_Material' },
  { code: 'PRJ-021', name: 'Monolith_Showroom', orgKey: 'form_material', orgFolder: 'Form_and_Material' },
  // Organisation C — Urban Field Design (4 Projects)
  { code: 'PRJ-022', name: 'Urban_Transit_Pavilion', orgKey: 'urban_field', orgFolder: 'Urban_Field_Design' },
  { code: 'PRJ-023', name: 'Riverwalk_Public_Plaza', orgKey: 'urban_field', orgFolder: 'Urban_Field_Design' },
  { code: 'PRJ-024', name: 'Civic_Greenway_Masterplan', orgKey: 'urban_field', orgFolder: 'Urban_Field_Design' },
  { code: 'PRJ-025', name: 'Coastal_Promenade_Study', orgKey: 'urban_field', orgFolder: 'Urban_Field_Design' }
];

const PROJECT_SUBFOLDERS = [
  '01_Brief',
  '02_Site_Survey',
  '03_Concept',
  '04_Design_Development',
  '05_Working_Drawings',
  '06_3D_Models',
  '07_Renders',
  '08_Consultants',
  '09_Site_Photographs',
  '10_Issued_Drawings',
  '11_Meeting_References',
  '12_Specifications'
];

// Minimal valid 1x1 PNG buffer
const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8cfc000000301010018dd8db00000000049454e44ae426082',
  'hex'
);

// Minimal valid 44-byte silent WAV (RIFF/WAVE PCM)
function makeValidWav(): Buffer {
  const buf = Buffer.alloc(44 + 800);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + 800, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(8000, 24);
  buf.writeUInt32LE(8000, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(800, 40);
  return buf;
}

function makeValidPdf(title: string, body: string): Buffer {
  const safeTitle = title.replace(/[()\\]/g, '');
  const safeBody = body.replace(/[()\\]/g, '');
  const content = `BT /F1 12 Tf 40 760 Td (${safeTitle}) Tj 0 -20 Td (${safeBody}) Tj ET`;
  const pdf = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    'xref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000380 00000 n ',
    'trailer << /Size 6 /Root 1 0 R >>\nstartxref\n450\n%%EOF\n'
  ].join('\n');
  return Buffer.from(pdf, 'utf8');
}

function makeValidDxf(layer: string): string {
  return [
    '0', 'SECTION', '2', 'ENTITIES',
    '0', 'LINE', '8', layer,
    '10', '0.0', '20', '0.0', '30', '0.0',
    '11', '12000.0', '21', '8500.0', '31', '0.0',
    '0', 'ENDSEC', '0', 'EOF'
  ].join('\n');
}

function makeValidObj(name: string): string {
  return `# CWOS Studio 3D Massing — ${name}\no ${name}\nv 0 0 0\nv 10 0 0\nv 10 10 0\nv 0 10 0\nf 1 2 3 4\n`;
}

function makeValidSvg(label: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="#F8FAFC" stroke="#182137"/><text x="16" y="96" font-family="sans-serif" font-size="14" fill="#182137">${label}</text></svg>\n`;
}

export function resolveQaStorageRoot(): string {
  if (process.platform === 'win32' && fs.existsSync('D:\\')) {
    try {
      const candidate = 'D:\\CWOS-Studio-QA';
      fs.mkdirSync(candidate, { recursive: true });
      return candidate;
    } catch {
      // fall through to workspace storage folder
    }
  }
  const fallback = path.resolve(process.cwd(), 'demo-studio-storage', 'CWOS-Studio-QA');
  fs.mkdirSync(fallback, { recursive: true });
  return fallback;
}

export function generateStudioFiles() {
  const root = resolveQaStorageRoot();
  const manifestRows: string[] = ['relative_path,file_type,size_bytes,sha256,project_code,validation_status'];
  let folderCount = 0;
  let fileCount = 0;
  const wavBytes = makeValidWav();

  const writeTracked = (absPath: string, data: Buffer | string, projectCode: string) => {
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    const buf = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
    fs.writeFileSync(absPath, buf);
    const rel = path.relative(root, absPath).replace(/\\/g, '/');
    const ext = path.extname(absPath).slice(1).toLowerCase() || 'bin';
    const hash = crypto.createHash('sha256').update(buf).digest('hex');
    manifestRows.push(`"${rel}",${ext},${buf.length},${hash},${projectCode},valid`);
    fileCount++;
  };

  for (const proj of STUDIO_PROJECTS) {
    const projRoot = path.join(root, proj.orgFolder, `${proj.code}_${proj.name}`);
    fs.mkdirSync(projRoot, { recursive: true });
    folderCount++;

    for (const sub of PROJECT_SUBFOLDERS) {
      const subDir = path.join(projRoot, sub);
      fs.mkdirSync(subDir, { recursive: true });
      folderCount++;

      // 8+ valid files per subfolder -> 25 * 12 * 8 = 2,400+ files + library files = 2,600+ files
      writeTracked(
        path.join(subDir, `${proj.code}_${sub}_Sheet_R01.pdf`),
        makeValidPdf(`${proj.code} ${proj.name} — ${sub}`, `Site Area: 1,450 sqm | Approved Material: Terracotta & Oak | Rev 01`),
        proj.code
      );
      writeTracked(
        path.join(subDir, `${proj.code}_${sub}_Notes.md`),
        `# ${proj.name.replace(/_/g, ' ')} — ${sub}\n\n- Project Code: ${proj.code}\n- Floor Finish: Honed Kota Stone\n- Client Requirement: Natural cross-ventilation courtyard.\n`,
        proj.code
      );
      writeTracked(
        path.join(subDir, `${proj.code}_${sub}_Schedule.csv`),
        `Code,Item,Area_Sqm,Stage,Progress\n${proj.code}-01,Main Volume,420,Design Development,In Progress\n${proj.code}-02,Courtyard,185,Concept,Complete\n`,
        proj.code
      );
      writeTracked(
        path.join(subDir, `${proj.code}_${sub}_Metadata.json`),
        JSON.stringify({ projectCode: proj.code, folder: sub, revision: 'R01', verified: true }, null, 2),
        proj.code
      );
      writeTracked(
        path.join(subDir, `${proj.code}_${sub}_Diagram.svg`),
        makeValidSvg(`${proj.code} ${sub}`),
        proj.code
      );
      writeTracked(
        path.join(subDir, `${proj.code}_${sub}_Preview.png`),
        VALID_PNG,
        proj.code
      );
      writeTracked(
        path.join(subDir, `${proj.code}_${sub}_Plan.dxf`),
        makeValidDxf(`A-${sub}`),
        proj.code
      );
      writeTracked(
        path.join(subDir, `${proj.code}_${sub}_Log.txt`),
        `Studio observation log for ${proj.code} / ${sub}. Inspected and verified.\n`,
        proj.code
      );
    }

    // Extra 3D model + audio meeting recording per project
    writeTracked(path.join(projRoot, '06_3D_Models', `${proj.code}_Massing.obj`), makeValidObj(proj.code), proj.code);
    writeTracked(path.join(projRoot, '11_Meeting_References', `${proj.code}_Kickoff_Audio.wav`), wavBytes, proj.code);
  }

  // Organisation Library & QA Fixtures (adds 300+ library files + controlled fixtures)
  const libDir = path.join(root, 'Meridian_Architecture', 'Organisation_Library');
  fs.mkdirSync(libDir, { recursive: true });
  folderCount++;
  for (let i = 1; i <= 150; i++) {
    const idx = String(i).padStart(3, '0');
    writeTracked(
      path.join(libDir, `MAT-${idx}_Material_Spec.md`),
      `# Material Spec MAT-${idx}\nDensity: ${1800 + i} kg/m3\nApplication: Exterior Facade\n`,
      'ORG-LIB'
    );
    writeTracked(path.join(libDir, `DET-${idx}_Standard_Detail.svg`), makeValidSvg(`Standard Detail DET-${idx}`), 'ORG-LIB');
  }

  // Controlled invalid fixture folder clearly separated
  const fixtureDir = path.join(root, 'QA_Fixtures_Invalid');
  fs.mkdirSync(fixtureDir, { recursive: true });
  folderCount++;
  fs.writeFileSync(path.join(fixtureDir, 'intentionally-corrupt-fixture.bin'), Buffer.from([0x00, 0xff, 0xfe, 0x00]));

  const outDir = path.resolve(process.cwd(), 'audit-output', 'studio-simulation');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, '06-physical-file-manifest.csv'), manifestRows.join('\n'), 'utf8');

  console.info(JSON.stringify({ root, folderCount, fileCount, manifestPath: path.join(outDir, '06-physical-file-manifest.csv') }));
}

if (require.main === module) {
  generateStudioFiles();
}
