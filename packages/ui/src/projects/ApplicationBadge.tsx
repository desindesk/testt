import React from 'react';
import { Tooltip } from 'antd';
import { FileTextOutlinedIcon } from '../components/Icons';

interface AppMeta {
  label: string;
  monogram: string;
  tone: 'cad' | 'bim' | '3d' | 'adobe' | 'pdf' | 'office-word' | 'office-excel' | 'office-ppt' | 'image' | 'neutral';
}

const APP_CATALOG: Array<{ match: RegExp; meta: AppMeta }> = [
  { match: /autocad|cad exchange/i, meta: { label: 'AutoCAD', monogram: 'A', tone: 'cad' } },
  { match: /revit/i, meta: { label: 'Revit', monogram: 'R', tone: 'bim' } },
  { match: /sketchup/i, meta: { label: 'SketchUp', monogram: 'S', tone: 'cad' } },
  { match: /rhino/i, meta: { label: 'Rhino', monogram: 'Rh', tone: '3d' } },
  { match: /blender/i, meta: { label: 'Blender', monogram: 'Bl', tone: '3d' } },
  { match: /photoshop/i, meta: { label: 'Photoshop', monogram: 'Ps', tone: 'adobe' } },
  { match: /illustrator/i, meta: { label: 'Illustrator', monogram: 'Ai', tone: 'adobe' } },
  { match: /indesign/i, meta: { label: 'InDesign', monogram: 'Id', tone: 'adobe' } },
  { match: /acrobat|pdf/i, meta: { label: 'Adobe Acrobat', monogram: 'Pdf', tone: 'pdf' } },
  { match: /excel|spreadsheet/i, meta: { label: 'Excel', monogram: 'X', tone: 'office-excel' } },
  { match: /word/i, meta: { label: 'Word', monogram: 'W', tone: 'office-word' } },
  { match: /powerpoint/i, meta: { label: 'PowerPoint', monogram: 'P', tone: 'office-ppt' } },
  { match: /bim ifc/i, meta: { label: 'BIM IFC', monogram: 'IFC', tone: 'bim' } },
  { match: /gis/i, meta: { label: 'GIS', monogram: 'GIS', tone: 'office-excel' } },
  { match: /render|image/i, meta: { label: 'Image', monogram: 'Img', tone: 'image' } },
  { match: /markdown/i, meta: { label: 'Markdown', monogram: 'MD', tone: 'neutral' } },
  { match: /plain text/i, meta: { label: 'Text', monogram: 'Txt', tone: 'neutral' } }
];

export function resolveApplicationMeta(raw?: string | null): AppMeta | null {
  const cleaned = raw?.trim();
  if (!cleaned || /^other file$/i.test(cleaned) || /^unknown$/i.test(cleaned)) return null;
  for (const entry of APP_CATALOG) {
    if (entry.match.test(cleaned)) return entry.meta;
  }
  return { label: cleaned, monogram: cleaned.slice(0, 2).toUpperCase(), tone: 'neutral' };
}

/**
 * Displays the associated Application logo (18px) immediately before the application name (§14).
 * Shows an honest empty state when no application is assigned or recognised.
 */
export const ApplicationBadge: React.FC<{ application?: string | null; testId?: string }> = ({ application, testId }) => {
  const meta = resolveApplicationMeta(application);
  if (!meta) {
    return (
      <span className="cw-app-cell cw-app-empty" data-testid={testId} aria-label="No application assigned">
        <span className="cw-app-fallback-icon" aria-hidden="true">
          <FileTextOutlinedIcon size={14} />
        </span>
        <span>—</span>
      </span>
    );
  }
  return (
    <Tooltip title={meta.label}>
      <span className="cw-app-cell" data-testid={testId} data-app-tone={meta.tone}>
        <span className={`cw-app-logo cw-app-logo--${meta.tone}`} aria-hidden="true">
          {meta.monogram}
        </span>
        <span className="cw-app-name">{meta.label}</span>
      </span>
    </Tooltip>
  );
};
