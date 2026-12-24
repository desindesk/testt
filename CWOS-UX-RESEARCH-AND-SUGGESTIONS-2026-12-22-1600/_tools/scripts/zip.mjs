// Packs the review folder and proves the archive matches it. usage: node zip.mjs
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import JSZip from 'jszip';
const R = path.resolve(import.meta.dirname, '../..'); const out = path.resolve(R, '..', 'CWOS-COMPLETE-UX-RESEARCH-AND-SUGGESTIONS.zip'); const top = path.basename(R); const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); const files = walk(R); const z = new JSZip();
for (const f of files) z.file(`${top}/${path.relative(R, f).replace(/\\/g, '/')}`, fs.readFileSync(f));
fs.writeFileSync(out, await z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
const back = await JSZip.loadAsync(fs.readFileSync(out)); const names = Object.values(back.files).filter((x) => !x.dir); let wrong = names.length === files.length ? 0 : 1;
for (const f of files) { const e = back.file(`${top}/${path.relative(R, f).replace(/\\/g, '/')}`); if (!e || sha(await e.async('nodebuffer')) !== sha(fs.readFileSync(f))) { wrong++; console.log('MISMATCH', f); } }
console.log({ files: files.length, inZip: names.length, wrong, mb: +(fs.statSync(out).size / 1e6).toFixed(1) });
