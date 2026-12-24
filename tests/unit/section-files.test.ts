import { describe, expect, it } from 'vitest';
import type { DesktopSourceConnectionSummary, DesktopSourceEntrySummary } from '@cwos/desktop-contracts';
import { mergeSectionFiles, type ServerFile, type ServerSection } from '../../apps/web/src/api/sectionFiles';

const conn = (id: string, more: Partial<DesktopSourceConnectionSummary> = {}): DesktopSourceConnectionSummary => ({
  connectionId: id, providerKind: 'local_fs', displayName: id, sectionScope: 'project_library', isFolderRoot: true, state: 'connected', entryCount: 1, lastCheckedAt: '2026-12-24T00:00:00.000Z', serverConnectionId: `s-${id}`, ...more
});
const here = (id: string, connectionId: string, relativePath: string, more: Partial<DesktopSourceEntrySummary> = {}): DesktopSourceEntrySummary => ({
  sourceIdentityId: `i-${id}`, primaryInclusionId: id, overlappingInclusionIds: [], connectionId, displayName: relativePath.split('/').pop()!, relativePath, isDirectory: false, isFolderRoot: true,
  availability: 'available', hiddenFromSection: false, textIndexSupported: false, unsentDetails: [], ...more
} as DesktopSourceEntrySummary);
const there = (id: string, connectionId: string, relativePath: string, more: Partial<ServerFile> = {}): ServerFile => ({
  primaryInclusionId: id, physicalIdentityId: `p-${id}`, overlappingInclusionIds: [], connectionId, connectionDisplayName: connectionId, providerKind: 'local_fs', relativePath, parentRelativePath: '', isDirectory: false,
  isFolderRoot: false, displayName: relativePath.split('/').pop()!, availability: 'available', hiddenFromSection: false, fileSizeBytes: null, lastModifiedAt: null, storageLocationLabel: null, ...more
});
const server = (entries: ServerFile[], more: Partial<ServerSection> = {}): ServerSection => ({ entries, connections: [], ...more });
const merge = (input: Partial<Parameters<typeof mergeSectionFiles>[0]>) => mergeSectionFiles({ entries: [], connections: [], server: null, includeHidden: false, pinnedIds: new Set(), ...input });
const names = (files: Array<{ relativePath: string }>) => files.map((f) => f.relativePath);

describe('one list from this computer, the server and other computers', () => {
  it('works without a connection, and puts folders at the top of their own files', () => {
    const { files } = merge({ connections: [conn('A')], entries: [here('1', 'A', 'Plans\\Ground.dwg')] });
    expect(files.map((f) => [f.relativePath, f.parentRelativePath, f.isFolderRoot])).toEqual([['', '', true], ['Plans/Ground.dwg', 'Plans', false]]);
  });

  it('takes shared details from the server, and keeps what is not sent yet', () => {
    const details = { description: 'From Dev', stage: 'Old name', progress: 'Complete', referenceNumber: null, rowRevision: 4, fieldRevisions: { description: 3 } };
    const entry = here('1', 'A', 'a.txt', { description: 'Mine', unsentDetails: ['description'], serverFieldRevisions: { description: 2 } });
    const { files, toSend } = merge({ connections: [conn('A')], entries: [entry], server: server([there('1', 's-A', 'a.txt', { contextMetadata: details })], { stageAliases: { 'Old name': 'New name' } }) });
    expect(files[1]).toMatchObject({ description: 'Mine', stage: 'New name', progress: 'Complete', rowRevision: 4 });
    expect(toSend).toEqual([expect.objectContaining({ inclusionId: '1', localId: '1', patch: { description: 'Mine' }, baseFieldRevisions: { description: 2 } })]);
  });

  it('shows files of a colleague as elsewhere, until the same folder is chosen here', () => {
    const theirs = server([there('r', 's-B', '', { isDirectory: true, isFolderRoot: true }), there('9', 's-B', 'b.txt')], { connections: [{ connectionId: 's-B', providerKind: 'local_fs', displayName: 'B', state: 'connected', entryCount: 2, isFolderRoot: true, disconnectedAt: null }] });
    const before = merge({ server: theirs });
    expect(before.files.every((f) => f.elsewhere && f.availability === 'storage_unavailable' && !f.localId)).toBe(true);
    // Chosen here: this computer has its own ids, and pins and details still use the shared ones.
    const after = merge({ server: theirs, connections: [conn('B', { serverConnectionId: 's-B' })], entries: [here('local-9', 'B', 'b.txt')] });
    expect(after.files.map((f) => [f.inclusionId, f.localId, f.elsewhere])).toEqual([['r', 'B', undefined], ['9', 'local-9', undefined]]);
  });

  it('follows what was removed, hidden or disconnected in a browser', () => {
    const connections = [conn('A'), conn('C')], entries = [here('1', 'A', 'a.txt'), here('2', 'A', 'b.txt'), here('3', 'C', 'c.txt')];
    const answer = server([there('2', 's-A', 'b.txt', { hiddenFromSection: true })], { removedIds: ['1'], connections: [{ connectionId: 's-C', providerKind: 'local_fs', displayName: 'C', state: 'disconnected', entryCount: 0, isFolderRoot: true, disconnectedAt: '2026-12-24' }] });
    expect(names(merge({ connections, entries, server: answer }).files)).toEqual(['']);
    expect(names(merge({ connections, entries, server: answer, includeHidden: true }).files)).toEqual(['', 'b.txt']);
    expect(merge({ connections, entries, server: answer }).connections.find((c) => c.connectionId === 'C')).toMatchObject({ state: 'disconnected', offOnlyOnServer: true });
    // Just connected again here, and the server has not heard of it yet.
    expect(names(merge({ connections: [conn('C', { withdrawn: true })], entries: [entries[2]!], server: answer }).files)).toEqual(['', 'c.txt']);
  });
});
