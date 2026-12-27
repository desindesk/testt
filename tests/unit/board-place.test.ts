import { describe, expect, it } from 'vitest';
import { freePlace, type Box } from '../../packages/ui/src/boards/freePlace';

const seen: Box = { x: 0, y: 0, width: 900, height: 500 };
const over = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('Where a new item goes on a Board', () => {
  it('never on another one, however many are added', () => {
    const taken: Box[] = [{ x: 40, y: 60, width: 260, height: 110 }, { x: 340, y: 60, width: 260, height: 110 }];
    for (let i = 0; i < 25; i += 1) {
      const size = { width: 260, height: 120 + (i % 3) * 40 };
      const next = { ...freePlace(taken, size, seen), ...size };
      expect(taken.some((box) => over(box, next)), `item ${i}`).toBe(false);
      taken.push(next);
    }
  });
  it('starts in view, also when the Board is moved or empty', () => {
    expect(freePlace([], { width: 260, height: 120 }, { ...seen, x: 5000, y: -300 })).toEqual({ x: 5024, y: -276 });
    // Too small a screen for it: still a place, and no endless search.
    expect(freePlace([], { width: 440, height: 200 }, { x: 0, y: 0, width: 200, height: 100 })).toEqual({ x: 24, y: 24 });
  });
});
