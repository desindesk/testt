// Cuts one picture out of a contact sheet. usage: node crop.mjs in.png out.png x y width height
import fs from 'node:fs'; import { chromium } from 'playwright'; const [i, o, x, y, width, height] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 2000, height: 1600 } });
await p.setContent(`<body style="margin:0"><img src="data:image/png;base64,${fs.readFileSync(i).toString('base64')}">`); await p.waitForTimeout(300);
await p.screenshot({ path: o, clip: { x: +x, y: +y, width: +width, height: +height } }); await b.close();
