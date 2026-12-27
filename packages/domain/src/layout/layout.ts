export interface PanelLayout {
  order: string[];
  hidden: string[];
  collapsed: string[];
  /** Panels shown at half width when there is room. Older layouts use only this; `spans` wins when both are set. */
  half: string[];
  /** Width on a 12-column grid, snapped to a third, half, two thirds or full. Wide screens only. */
  spans?: Record<string, PanelSpan>;
  /** Fixed content height in pixels, snapped to 20. Absent means the panel fits its content. Wide screens only. */
  heights?: Record<string, number>;
}

export const PANEL_SPANS = [4, 6, 8, 12] as const;
export type PanelSpan = (typeof PANEL_SPANS)[number];
export const PANEL_MIN_HEIGHT = 120;
export const PANEL_MAX_HEIGHT = 1600;
export const PANEL_HEIGHT_STEP = 20;

/** The nearest allowed width for a number of grid columns. */
export function snapPanelSpan(columns: number): PanelSpan {
  return PANEL_SPANS.reduce((best, span) => (Math.abs(span - columns) < Math.abs(best - columns) ? span : best), 12 as PanelSpan);
}

/** A height on the 20px grid, inside the allowed range. */
export function snapPanelHeight(pixels: number): number {
  const stepped = Math.round(pixels / PANEL_HEIGHT_STEP) * PANEL_HEIGHT_STEP;
  return Math.max(PANEL_MIN_HEIGHT, Math.min(PANEL_MAX_HEIGHT, stepped));
}

/** The width a panel uses: its own size, else half or full width from the older setting. */
export function panelSpan(layout: PanelLayout, id: string): PanelSpan {
  return layout.spans?.[id] ?? (layout.half.includes(id) ? 6 : 12);
}

export interface PanelDefinition {
  id: string;
  label: string;
  /** Required panels can move and collapse but not be hidden. */
  required?: boolean;
  defaultHalf?: boolean;
  /** Starts out of view until the person adds it. */
  defaultHidden?: boolean;
}

export const defaultPanelLayout = (panels: PanelDefinition[]): PanelLayout => ({
  order: panels.map((p) => p.id),
  hidden: panels.filter((p) => p.defaultHidden).map((p) => p.id),
  collapsed: [],
  half: panels.filter((p) => p.defaultHalf).map((p) => p.id)
});

/** Applies a saved layout to today's panels: unknown ones are dropped and new ones keep their default place. */
export function resolvePanelLayout(panels: PanelDefinition[], saved: PanelLayout | null | undefined): PanelLayout {
  const fallback = defaultPanelLayout(panels);
  if (!saved) return fallback;
  const known = new Set(fallback.order);
  const order = [...new Set(saved.order)].filter((id) => known.has(id));
  fallback.order.forEach((id, index) => {
    if (!order.includes(id)) order.splice(Math.min(index, order.length), 0, id);
  });
  const required = new Set(panels.filter((p) => p.required).map((p) => p.id));
  const isNew = (id: string) => !saved.order.includes(id);
  return {
    order,
    hidden: [...saved.hidden.filter((id) => known.has(id) && !required.has(id)), ...fallback.hidden.filter(isNew)],
    collapsed: saved.collapsed.filter((id) => known.has(id)),
    half: [...saved.half.filter((id) => known.has(id)), ...fallback.half.filter(isNew)],
    ...(saved.spans ? { spans: Object.fromEntries(Object.entries(saved.spans).filter(([id, span]) => known.has(id) && (PANEL_SPANS as readonly number[]).includes(span))) } : {}),
    ...(saved.heights ? { heights: Object.fromEntries(Object.entries(saved.heights).filter(([id, h]) => known.has(id) && Number.isFinite(h)).map(([id, h]) => [id, snapPanelHeight(h)])) } : {})
  };
}

export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}
