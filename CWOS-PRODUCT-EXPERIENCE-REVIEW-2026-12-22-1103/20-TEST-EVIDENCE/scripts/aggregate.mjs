// Aggregates the page probes stored in every manifest. usage: node aggregate.mjs [before|after]
import fs from 'node:fs'; import path from 'node:path';
const S = path.resolve(import.meta.dirname, '../../19-LIVE-SCREENSHOTS'); const which = process.argv[2] ?? 'before';
const tally = {}; const add = (k, v) => { tally[k] ??= {}; tally[k][v] = (tally[k][v] ?? 0) + 1; }; let shots = 0;
for (const d of fs.readdirSync(S)) { if (d.startsWith('after-') !== (which === 'after') || !fs.existsSync(path.join(S, d, 'manifest.json'))) continue;
  for (const m of JSON.parse(fs.readFileSync(path.join(S, d, 'manifest.json'))).manifest) { shots++; const p = m.probe; if (!p || p.error) continue; if (p.overflowX) add('overflowX', `${m.set}/${m.name}`);
    for (const k of ['unnamed', 'native', 'small', 'contrast', 'h', 'btnH', 'radii', 'fonts', 'primary']) { const v = p[k]; if (Array.isArray(v)) v.forEach((x) => add(k, typeof x === 'string' ? x : JSON.stringify(x))); else if (v && typeof v === 'object') Object.entries(v).forEach(([a, n]) => { tally[k] ??= {}; tally[k][a] = (tally[k][a] ?? 0) + Number(n || 1); }); } } }
console.log(which, 'shots', shots); for (const [k, v] of Object.entries(tally)) console.log(k, Object.keys(v).length, Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([a, n]) => `${a} x${n}`).join(' | '));
