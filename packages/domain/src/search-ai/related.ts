const COMMON = new Set('about after again also before between could does done each every file files final first from have here into last list long make meeting more most need next note notes only other over plan project review same second shall should some such task than that their them then there these they this those time update using version very what when where which while will with work your'.split(' '));

/** The words of a title that say what it is about: at most four, the longest first. Names of file types and common words are left out. */
export function tellingWords(title: string): string[] {
  const words = title.replace(/\.[a-z0-9]{1,5}$/i, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 4 && !COMMON.has(word) && !/^\d+$/.test(word));
  return [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, 4);
}
