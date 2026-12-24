// Contact sheet: node sheet.mjs out.png cols width img...
import path from 'node:path'; import fs from 'node:fs'; import { chromium } from 'playwright';
const [out, cols, w, ...imgs] = process.argv.slice(2); const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: cols * w, height: 400 } });
const src = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
await p.setContent(`<body style="margin:0;background:#000;display:grid;gap:4px;grid-template-columns:repeat(${cols},1fr)">${imgs.map((f) => `<div style="background:#fff"><div style="font:12px sans-serif;color:red">${path.basename(path.dirname(f))}/${path.basename(f)}</div><img style="width:100%;display:block" src="${src(f)}"></div>`).join('')}</body>`);
await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.screenshot({ path: out, fullPage: true }); await b.close();
