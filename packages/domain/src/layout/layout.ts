export interface PanelLayout {
  order: string[];
  hidden: string[];
  collapsed: string[];
  /** Panels shown at half width when there is room. */
  half: string[];
}

export interface PanelDefinition {
  id: string;
  label: string;
  /** Required panels can move and collapse but not be hidden. */
  required?: boolean;
  defaultHalf?: boolean;
}

export const defaultPanelLayout = (panels: PanelDefinition[]): PanelLayout => ({
  order: panels.map((p) => p.id),
  hidden: [],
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
    hidden: saved.hidden.filter((id) => known.has(id) && !required.has(id)),
    collapsed: saved.collapsed.filter((id) => known.has(id)),
    half: [...saved.half.filter((id) => known.has(id)), ...fallback.half.filter(isNew)]
  };
}

export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}
