import type { OrganisationRole } from '@cwos/domain';
import { HELP_TOPICS, type HelpTopic } from './helpTopics';

const HOW = /^(?:how (?:do|can|to|should)\b|where (?:do|can) (?:i|we)\b|can (?:i|we)\b|what happens (?:if|when)\b|why can(?:'|’)?t (?:i|we)\b)/i;
const COMMON = new Set('how do can to should where what happens if when why cant i we a an the my our in on of for it is are be with and or from this that me us you your use using make get add'.split(' '));
const words = (text: string) => text.toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{N}]+/u).map((word) => word.replace(/(?:ing|ies|es|s|e)$/, '')).filter((word) => word.length > 2 && !COMMON.has(word));

/**
 * Help that answers a question about using the app, or null. Only questions that start like one count, so a question about
 * the work itself still searches the work. The answer is the text of Help and is never made up.
 */
export function findHelp(query: string, role: OrganisationRole): HelpTopic | null {
  if (!HOW.test(query.trim())) return null;
  const asked = [...new Set(words(query))];
  if (!asked.length) return null;
  const best = HELP_TOPICS.filter((topic) => !topic.roles || topic.roles.includes(role)).map((topic) => {
    const title = new Set(words(topic.title)), text = new Set(words(topic.summary));
    return { topic, score: asked.reduce((sum, word) => sum + (title.has(word) ? 3 : text.has(word) ? 1 : 0), 0), known: asked.filter((word) => title.has(word) || text.has(word)).length };
  }).sort((a, b) => b.score - a.score)[0]!;
  // Most of what was asked must be in the topic. A guess would send people the wrong way.
  return best.score >= 3 && best.known >= Math.ceil(asked.length * 0.6) ? best.topic : null;
}
