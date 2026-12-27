import { describe, expect, it } from 'vitest';
import {
  SearchEvidenceRecord,
  evaluateAiSourceEligibility,
  evaluateIndexFreshness,
  evaluateSearchCoverageLimitations,
  isSupportedContentExtractionExtension,
  rankSearchEvidence
} from '@cwos/domain';

describe('Phase 22 — Unified Search, Retrieval & Indexing domain rules', () => {
  it('ranks exact Reference Number matches above prefix, substring, and excerpt matches', () => {
    const now = '2026-11-18T10:00:00.000Z';
    const records: SearchEvidenceRecord[] = [
      {
        sourceType: 'project_note',
        sourceRecordId: 'note-1',
        sourceTitle: 'Site visit summary',
        sourceVersion: 'rev:1',
        indexedAt: '2026-11-18T09:59:00.000Z',
        coverageStatus: 'complete',
        authorizationCheckedAt: now,
        citableExcerptOrField: 'Discussed A-101 structural grid alignment',
        untrustedData: true
      },
      {
        sourceType: 'file_metadata',
        sourceRecordId: 'ws-1',
        sourceTitle: 'Ground Floor Plan.dwg',
        referenceNumber: 'A-101',
        sourceVersion: 'work_space:v1',
        indexedAt: '2026-11-17T09:00:00.000Z',
        coverageStatus: 'unsupported',
        authorizationCheckedAt: now,
        citableExcerptOrField: 'Work Space file: Ground Floor Plan.dwg [Ref: A-101]',
        untrustedData: true
      },
      {
        sourceType: 'file_metadata',
        sourceRecordId: 'ws-2',
        sourceTitle: 'A-101-REV2-Draft.pdf',
        referenceNumber: 'A-101-R2',
        sourceVersion: 'work_space:v1',
        indexedAt: '2026-11-18T09:58:00.000Z',
        coverageStatus: 'partial',
        authorizationCheckedAt: now,
        citableExcerptOrField: 'Work Space file: A-101-REV2-Draft.pdf',
        untrustedData: true
      }
    ];

    const ranked = rankSearchEvidence('A-101', records);
    expect(ranked[0]?.sourceRecordId).toBe('ws-1');
    expect(ranked[1]?.sourceRecordId).toBe('ws-2');
    expect(ranked[2]?.sourceRecordId).toBe('note-1');
  });

  it('never claims CAD/BIM binary formats are content-extracted while supporting text/doc formats', () => {
    expect(isSupportedContentExtractionExtension('Tower_Level1.dwg')).toBe(false);
    expect(isSupportedContentExtractionExtension('Model_Main.rvt')).toBe(false);
    expect(isSupportedContentExtractionExtension('Coordination.ifc')).toBe(false);
    expect(isSupportedContentExtractionExtension('Massing.skp')).toBe(false);
    expect(isSupportedContentExtractionExtension('NoExtension')).toBe(false);

    expect(isSupportedContentExtractionExtension('Contract_Signed.pdf')).toBe(true);
    expect(isSupportedContentExtractionExtension('Design_Brief.docx')).toBe(true);
    expect(isSupportedContentExtractionExtension('Spec_Notes.md')).toBe(true);
  });

  it('detects stale derived index entries when source version or update time advances', () => {
    const fresh = evaluateIndexFreshness({
      indexedSourceVersion: 'rev:4',
      currentSourceVersion: 'rev:4',
      indexedAt: '2026-11-18T10:00:00.000Z',
      sourceUpdatedAt: '2026-11-18T09:30:00.000Z'
    });
    expect(fresh.isStale).toBe(false);

    const versionChanged = evaluateIndexFreshness({
      indexedSourceVersion: 'rev:4',
      currentSourceVersion: 'rev:5',
      indexedAt: '2026-11-18T10:00:00.000Z'
    });
    expect(versionChanged.isStale).toBe(true);

    const modifiedAfterIndex = evaluateIndexFreshness({
      indexedSourceVersion: 'rev:4',
      currentSourceVersion: 'rev:4',
      indexedAt: '2026-11-18T10:00:00.000Z',
      sourceUpdatedAt: '2026-11-18T10:05:00.000Z'
    });
    expect(modifiedAfterIndex.isStale).toBe(true);
  });

  it('enforces AI-DATA-01 NAS metadata-only default and Restricted mode search-only boundary', () => {
    const nasDefault = evaluateAiSourceEligibility({
      orgLifecycle: 'active',
      projectAccess: 'full',
      providerKind: 'nas_smb',
      providerReadable: true,
      aiConsentMode: 'metadata_only',
      supportedContentFormat: true
    });
    expect(nasDefault.metadataAllowed).toBe(true);
    expect(nasDefault.cloudContentExtractionAllowed).toBe(false);
    expect(nasDefault.coverageStatus).toBe('partial');

    const restricted = evaluateAiSourceEligibility({
      orgLifecycle: 'restricted',
      projectAccess: 'edit',
      providerKind: 'google_drive',
      providerReadable: true,
      aiConsentMode: 'cloud_content_authorised',
      supportedContentFormat: true
    });
    expect(restricted.metadataAllowed).toBe(true);
    expect(restricted.llmGenerationAllowed).toBe(false);
    expect(restricted.cloudContentExtractionAllowed).toBe(false);
  });

  it('discloses offline, restricted, unsupported, and stale coverage limitations explicitly', () => {
    const limitations = evaluateSearchCoverageLimitations({
      offline: true,
      orgLifecycle: 'restricted',
      unavailableProviderCount: 1,
      records: [
        {
          sourceType: 'file_metadata',
          sourceRecordId: 'f-1',
          sourceTitle: 'Plan.dwg',
          sourceVersion: 'v1',
          indexedAt: '2026-11-18T08:00:00.000Z',
          coverageStatus: 'unsupported',
          authorizationCheckedAt: '2026-11-18T10:00:00.000Z',
          citableExcerptOrField: 'Plan.dwg',
          isStale: true,
          untrustedData: true
        }
      ]
    });

    expect(limitations.some((l) => l.includes('You are offline'))).toBe(true);
    expect(limitations.some((l) => l.includes('is read-only'))).toBe(true);
    expect(limitations.some((l) => l.includes('One storage place'))).toBe(true);
    expect(limitations.some((l) => l.includes('inside them was not read'))).toBe(true);
    expect(limitations.some((l) => l.includes('may have changed'))).toBe(true);
  });
});
