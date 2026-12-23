// Starts (or restarts) the isolated QA server. usage: node serve.mjs <scratch dir>. Stops only the PID it recorded itself.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const sp = process.argv[2], pidFile = path.join(sp, 'server.pid'), log = path.join(sp, 'server.log');
if (fs.existsSync(pidFile)) { try { process.kill(Number(fs.readFileSync(pidFile, 'utf8'))); } catch { /* already stopped */ } await new Promise((r) => setTimeout(r, 2500)); }
const out = fs.openSync(log, 'w');
const child = spawn(process.execPath, ['index.js', path.join(sp, 'qa-data'), path.resolve('apps/web/dist'), '--populate'], { cwd: path.resolve('apps/desktop/.package/app/dist/demo-server'), detached: true, stdio: ['ignore', out, out], windowsHide: true });
fs.writeFileSync(pidFile, String(child.pid)); child.unref();
for (let i = 0; i < 120; i++) { const t = fs.readFileSync(log, 'utf8'); if (/READY|failed to start/.test(t)) { console.log(t.trim().split('\n').slice(-1)[0], 'pid', child.pid); break; } await new Promise((r) => setTimeout(r, 500)); }
