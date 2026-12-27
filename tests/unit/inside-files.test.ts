import { describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import type { DesktopSourceEntrySummary } from '@cwos/desktop-contracts';
import { createInsideReader, hitIn, textOf } from '../../apps/web/src/files/insideFiles';

const bytes = (text: string) => new TextEncoder().encode(text);
const file = (id: string, more: Partial<DesktopSourceEntrySummary> = {}) => ({ sourceIdentityId: id, primaryInclusionId: `in-${id}`, displayName: `${id}.txt`, relativePath: `${id}.txt`, isDirectory: false, availability: 'available', textIndexSupported: true, sizeBytes: 10, lastModifiedAt: '2026-12-25T08:00:00Z', ...more } as DesktopSourceEntrySummary);
const place = { contextId: 'villa', scope: 'work_space' as const, projectId: 'villa' };

describe('Words inside files', () => {
  it('needs every word and shows the text around the first hit', () => {
    const text = `${'a '.repeat(80)}The client approves dark granite for the stairs${' b'.repeat(80)}`;
    expect(hitIn(text, 'Granite STAIRS')).toMatch(/^….*dark granite for the stairs.*…$/);
    expect(hitIn(text, 'granite marble')).toBeNull();
    expect(hitIn(text, '  ')).toBeNull();
  });

  it('reads text, Word, Excel and PowerPoint, and no drawing', async () => {
    const zip = async (parts: Record<string, string>) => { const z = new JSZip(); for (const [name, xml] of Object.entries(parts)) z.file(name, xml); return z.generateAsync({ type: 'uint8array' }); };
    expect(await textOf('a.md', bytes('Lime plaster'))).toBe('Lime plaster');
    expect(await textOf('a.docx', await zip({ 'word/document.xml': '<w:p><w:t>Lime &amp; sand</w:t></w:p>' }))).toBe('Lime & sand');
    expect(await textOf('a.xlsx', await zip({ 'xl/sharedStrings.xml': '<si><t>Oak</t></si><si><t>Teak</t></si>' }))).toContain('Teak');
    expect(await textOf('a.pptx', await zip({ 'ppt/slides/slide1.xml': '<a:p><a:t>Roof</a:t></a:p>' }))).toContain('Roof');
    expect(await textOf('a.dwg', bytes('x'))).toBeNull();
  });

  it('reads each file once until it changes, leaves out what it may not read, and says so', async () => {
    let entries = [file('one'), file('two', { textIndexSupported: false }), file('three', { availability: 'storage_unavailable' }), file('large', { sizeBytes: 50_000_000 }), file('locked')];
    const previewSource = vi.fn(async ({ sourceIdentityId }: { sourceIdentityId: string }) => { if (sourceIdentityId === 'locked') throw new Error('no'); return { name: `${sourceIdentityId}.txt`, bytes: bytes('lime plaster on brick') }; });
    const listSourceEntries = vi.fn(async ({ contextId }: { contextId: string }) => { if (contextId === 'closed') throw new Error('FORBIDDEN'); return { entries, totalCount: entries.length, nextOffset: null }; });
    const look = createInsideReader({ previewSource, listSourceEntries } as never);
    const signal = new AbortController().signal;
    const first = await look('brick lime', [{ ...place, contextId: 'closed' }, place], signal);
    expect(first.found.map((hit) => hit.entry.sourceIdentityId)).toEqual(['one']);
    expect([first.read, first.unread]).toEqual([1, 2]);
    await look('plaster', [place], signal);
    expect(previewSource.mock.calls.filter(([input]) => input.sourceIdentityId === 'one')).toHaveLength(1);
    entries = [file('one', { lastModifiedAt: '2026-12-25T09:00:00Z' })];
    await look('plaster', [place], signal);
    expect(previewSource.mock.calls.filter(([input]) => input.sourceIdentityId === 'one')).toHaveLength(2);
    const stopped = new AbortController(); stopped.abort();
    await expect(look('plaster', [place], stopped.signal)).rejects.toThrow();
  });
});
