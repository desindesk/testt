import path from 'node:path';

export interface LocalFileMetadataSummary {
  fileName: string;
  extension: string;
  detectedApplication: string;
  textExtractionSupported: boolean;
  /** AI-DATA-01: NAS sources are metadata-only by default */
  metadataOnlyDefault: true;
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

export function inspectMetadataOnly(filePath: string): LocalFileMetadataSummary {
  const fileName = path.basename(filePath);
  const ext = path.extname(fileName).toLowerCase();
  const mapped = APPLICATION_BY_EXT[ext];
  return {
    fileName,
    extension: ext,
    detectedApplication: mapped?.app ?? 'Other File',
    textExtractionSupported: mapped?.textSupported ?? false,
    metadataOnlyDefault: true
  };
}
