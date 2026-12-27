import type { DesktopSourceEntrySummary, CreativeWorkDesktopApi } from '@cwos/desktop-contracts';

/** Every file of a Project or Library. The desktop app answers in parts of at most 500, so this asks until there are no more. */
export async function listAllSourceEntries(bridge: Pick<CreativeWorkDesktopApi, 'listSourceEntries'>, input: Omit<Parameters<CreativeWorkDesktopApi['listSourceEntries']>[0], 'offset' | 'limit'>) {
  // By identifier, because a file that appears while this runs moves the others along.
  const entries = new Map<string, DesktopSourceEntrySummary>();
  for (let offset: number | null = 0; offset !== null;) {
    const part = await bridge.listSourceEntries({ ...input, offset, limit: 500 });
    for (const entry of part.entries) entries.set(entry.primaryInclusionId, entry);
    offset = part.nextOffset;
  }
  return { entries: [...entries.values()] };
}
