/**
 * Client-side non-destructive colour palette extraction from authorised image data URLs or CORS-enabled URLs.
 * Zero external dependencies; quantises sampled pixels into up to `count` distinct HEX swatches.
 */
export interface ExtractedSwatch {
  hex: string;
  rgb: string;
}

function toHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
  return `#${h(r)}${h(g)}${h(b)}`;
}

export async function extractPaletteFromImage(src: string, count = 5): Promise<ExtractedSwatch[]> {
  if (!src || typeof document === 'undefined') return [];
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (!src.startsWith('data:')) el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = src;
    });

    const size = 48;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    const buckets = new Map<string, { r: number; g: number; b: number; n: number }>();
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3]!;
      if (a < 128) continue;
      const r = data[i]!;
      const g = data[i + 1]!;
      const b = data[i + 2]!;
      // Quantise to 24-step buckets so visually similar pixels merge cleanly
      const key = `${Math.round(r / 24)}:${Math.round(g / 24)}:${Math.round(b / 24)}`;
      const cur = buckets.get(key);
      if (cur) {
        cur.r += r;
        cur.g += g;
        cur.b += b;
        cur.n += 1;
      } else {
        buckets.set(key, { r, g, b, n: 1 });
      }
    }

    const sorted = [...buckets.values()].sort((a, b) => b.n - a.n);
    const chosen: Array<{ r: number; g: number; b: number }> = [];
    for (const b of sorted) {
      const r = Math.round(b.r / b.n);
      const g = Math.round(b.g / b.n);
      const bl = Math.round(b.b / b.n);
      const tooClose = chosen.some(
        (c) => Math.hypot(c.r - r, c.g - g, c.b - bl) < 38
      );
      if (!tooClose) {
        chosen.push({ r, g, b: bl });
        if (chosen.length >= count) break;
      }
    }

    return chosen.map(({ r, g, b }) => ({
      hex: toHex(r, g, b),
      rgb: `rgb(${r}, ${g}, ${b})`
    }));
  } catch {
    return [];
  }
}
