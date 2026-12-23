import { open } from './lib.mjs';
const s = await open({ persona: 'lead', set: 'smoke' });
await s.shot('home'); await s.nav('my_work'); await s.shot('my-work'); await s.nav('projects'); await s.shot('projects');
await s.step('proj', async () => { await s.openProject(1); await s.shot('work-space'); });
console.log(s.errors, s.bad); await s.done();
