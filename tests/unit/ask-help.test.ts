import { describe, expect, it } from 'vitest';
import { tellingWords } from '@cwos/domain';
import { findHelp } from '../../apps/web/src/help/askHelp';
import { HELP_TOPICS } from '../../apps/web/src/help/helpTopics';

describe('Help inside Ask', () => {
  it('answers questions about using the app with the text of Help', () => {
    for (const [question, id] of [['How do I create a Project?', 'create_project'], ['how can i send a colleague a link to a page', 'page_addresses']] as const) expect(findHelp(question, 'member')?.id, question).toBe(id);
  });
  it('leaves questions about the work, and what Help does not cover, to search', () => {
    for (const question of ['Where is the facade detail?', 'What is the status of Kitchen review', 'create project', 'How do I bake a cake?', 'Ravi Mason', 'How?']) expect(findHelp(question, 'owner'), question).toBeNull();
  });
  it('shows a topic only to the roles it is for', () => {
    for (const topic of HELP_TOPICS.filter((t) => t.roles && !t.roles.includes('member'))) expect(findHelp(`How do I ${topic.title}?`, 'member')?.id).not.toBe(topic.id);
  });
});

it('takes the words that say what a title is about', () => {
  expect(tellingWords('Kitchen review final 2026.pdf')).toEqual(['kitchen']);
  expect(tellingWords('Door and window schedule, ground floor')).toEqual(['schedule', 'window', 'ground', 'floor']);
  expect(tellingWords('New plan 12')).toEqual([]);
});
