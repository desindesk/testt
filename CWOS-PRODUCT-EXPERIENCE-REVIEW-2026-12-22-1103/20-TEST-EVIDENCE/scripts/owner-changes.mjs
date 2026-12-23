// Tries the owner's later changes on the sample server: terms, guide, page menu, AI use. usage: node owner-changes.mjs [dark]
import { open } from './lib.mjs';
const dark = process.argv[2] === 'dark'; process.env.KEEP_TERMS = '1';
const s = await open({ persona: dark ? 'admin' : 'edit', set: 'after-owner-changes' + (dark ? '-dark' : ''), dark });
await s.t('terms-acceptance-view').waitFor(); await s.shot('terms');
console.log('blocked before accepting', (await s.ctx.request.get('/v1/projects')).status());
await s.t('terms-acceptance-checkbox').check(); await s.t('terms-accept-btn').click();
await s.t('home-guide-offer').waitFor(); await s.shot('home-guide-offer');
await s.t('guide-start-btn').click(); await s.t('guide-card').waitFor(); await s.shot('guide-step-1');
await s.t('guide-next-btn').click(); await s.settle(1200); await s.shot('guide-step-2'); await s.t('guide-card-skip').click();
await s.nav('library'); await s.t('page-tip').waitFor(); await s.shot('page-tip');
await s.page.getByRole('button', { name: /Account menu/ }).click(); await s.page.getByRole('menuitem', { name: 'Settings' }).click(); await s.t('guide-preferences').scrollIntoViewIfNeeded(); await s.shot('preferences-guide');
await s.nav('projects'); await s.settle(800);
console.log('section controls on page', await s.t('open-add-section-btn').count(), 'menu', await s.page.getByRole('button', { name: 'Projects page actions' }).count());
if (dark) { await s.page.getByRole('button', { name: 'Projects page actions' }).click(); await s.shot('projects-page-menu'); await s.page.getByRole('menuitem', { name: 'Add Section' }).click(); await s.shot('add-section'); await s.page.keyboard.press('Escape'); }
else await s.shot('projects-member');
if (dark) { await s.page.goto('/org-settings/billing'); await s.t('billing-ai-use').waitFor(); await s.settle(800); console.log(await s.t('billing-ai-use').innerText()); await s.t('billing-ai-use').scrollIntoViewIfNeeded(); await s.shot('billing-ai-use'); }
await s.sidebar('chat'); await s.shot('chat-with-tip');
await s.done();
