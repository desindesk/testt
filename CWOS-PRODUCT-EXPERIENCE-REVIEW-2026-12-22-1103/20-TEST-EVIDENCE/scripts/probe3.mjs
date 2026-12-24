import { open } from './lib.mjs';
const s = await open({ persona: 'lead', set: 'probe-3' }); await s.home(); await s.sidebar('tasks');
console.log(await s.page.evaluate(() => document.querySelector('.cw-org-identity').outerHTML));
await s.done();
