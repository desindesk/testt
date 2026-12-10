import path from 'node:path';
import {
  EvidenceCoverageStatus,
  PhysicalIdentityEvidence,
  SourceAvailabilityState,
  StorageProviderKind
} from '@cwos/domain';

export interface LocalFileMetadataSummary {
  fileName: string;
  extension: string;
  detectedApplication: string;
  textExtractionSupported: boolean;
  /** AI-DATA-01: NAS sources are metadata-only by default */
  metadataOnlyDefault: true;
  availability: SourceAvailabilityState;
  evidenceCoverage: EvidenceCoverageStatus;
  freshnessToken: string;
  contentExtractionBlockedReason?: string;
}

const APPLICATION_BY_EXT: Record<string, { app: string; textSupported: boolean }> = {
  '.dwg': { app: 'AutoCAD', textSupported: false },
  '.dxf': { app: 'CAD Exchange', textSupported: false },
  '.rvt': { app: 'Autodesk Revit', textSupported: false },
  '.rfa': { app: 'Autodesk Revit Family', textSupported: false },
  '.skp': { app: 'SketchUp', textSupported: false },
  '.3dm': { app: 'Rhino 3D', textSupported: false },
  '.ifc': { app: 'BIM IFC', textSupported: false },
  '.psd': { app: 'Adobe Photoshop', textSupported: false },
  '.ai': { app: 'Adobe Illustrator', textSupported: false },
  '.indd': { app: 'Adobe InDesign', textSupported: false },
  '.pdf': { app: 'PDF Document', textSupported: true },
  '.docx': { app: 'Word Document', textSupported: true },
  '.xlsx': { app: 'Excel Spreadsheet', textSupported: true },
  '.txt': { app: 'Plain Text', textSupported: true },
  '.md': { app: 'Markdown', textSupported: true }
};

export function inspectMetadataOnly(
  filePath: string,
  options?: {
    providerKind?: StorageProviderKind;
    cloudContentAuthorised?: boolean;
    evidence?: PhysicalIdentityEvidence;
  }
): LocalFileMetadataSummary {
  const fileName = path.basename(filePath);
  const ext = path.extname(fileName).toLowerCase();
  const mapped = APPLICATION_BY_EXT[ext];
  const providerKind = options?.providerKind ?? 'local_fs';
  const isUnsupportedBinary = mapped ? !mapped.textSupported : false;
  const textSupported = Boolean(mapped?.textSupported);
  const isCloudOrNasBlocked =
    providerKind === 'nas_smb' ||
    ((providerKind === 'google_drive' || providerKind === 'onedrive' || providerKind === 'dropbox') &&
      !options?.cloudContentAuthorised);

  const freshnessToken = options?.evidence
    ? `${options.evidence.osInode ?? ''}:${options.evidence.sizeBytes ?? 0}:${options.evidence.headerSha256 ?? ''}`
    : `${fileName}:${ext}`;

  return {
    fileName,
    extension: ext,
    detectedApplication: mapped?.app ?? 'Other File',
    textExtractionSupported: textSupported && !isCloudOrNasBlocked,
    metadataOnlyDefault: true,
    availability: isUnsupportedBinary ? 'unindexed_unsupported' : 'available',
    evidenceCoverage: !textSupported
      ? 'unsupported'
      : isCloudOrNasBlocked
        ? 'partial'
        : 'unindexed',
    freshnessToken,
    contentExtractionBlockedReason: !textSupported
      ? 'CAD/BIM and binary format content is unsupported and never claimed as understood'
      : isCloudOrNasBlocked
        ? providerKind === 'nas_smb'
          ? 'NAS/SMB content extraction is disabled by AI-DATA-01 (metadata-only default)'
          : 'Cloud content indexing requires explicit organisation authorisation'
        : undefined
  };
}
