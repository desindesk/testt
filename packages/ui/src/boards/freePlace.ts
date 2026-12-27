export interface Box { x: number; y: number; width: number; height: number }
const GAP = 16;
const STEP = 24;

/** The first place in the part of the Board on screen where nothing lies yet, row by row. When it is full, below everything. */
export function freePlace(taken: Box[], size: { width: number; height: number }, seen: Box): { x: number; y: number } {
  const free = (x: number, y: number) => taken.every((box) =>
    x >= box.x + box.width + GAP || x + size.width + GAP <= box.x || y >= box.y + box.height + GAP || y + size.height + GAP <= box.y);
  for (let y = seen.y + STEP; y + size.height <= seen.y + seen.height; y += STEP)
    for (let x = seen.x + STEP; x + size.width <= seen.x + seen.width; x += STEP) if (free(x, y)) return { x: Math.round(x), y: Math.round(y) };
  if (!taken.length) return { x: Math.round(seen.x + STEP), y: Math.round(seen.y + STEP) };
  return { x: Math.round(Math.min(...taken.map((box) => box.x))), y: Math.round(Math.max(...taken.map((box) => box.y + box.height)) + STEP) };
}
