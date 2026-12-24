import fs from 'node:fs/promises';

const START = Buffer.from('1f256d07d43628289d57ca3f9d44102b', 'hex');
const MOST = 4 * 1024 * 1024;

/**
 * The small picture that AutoCAD and most other CAD programs store in a DWG when it is saved. Only that part of the file is
 * read, whatever the size of the drawing. Null when the drawing holds none.
 */
export async function readDrawingPicture(file: string): Promise<string | null> {
  const handle = await fs.open(file, 'r');
  try {
    const { size } = await handle.stat();
    const read = async (position: number, length: number) => {
      const buffer = Buffer.alloc(Math.max(0, Math.min(length, size - position)));
      return buffer.length ? buffer.subarray(0, (await handle.read(buffer, 0, buffer.length, position)).bytesRead) : buffer;
    };
    const header = await read(0, 32);
    if (header.length < 32 || !/^AC10\d\d$/.test(header.toString('latin1', 0, 6))) return null;
    const at = header.readUInt32LE(0x0d);
    if (!at || at >= size) return null;
    const block = await read(at, 256);
    if (block.length < 21 || !block.subarray(0, 16).equals(START)) return null;
    const pictures: Array<{ kind: number; start: number; length: number }> = [];
    for (let index = 0; index < Math.min(block[20]!, 8) && 21 + index * 9 + 9 <= block.length; index++) {
      const entry = 21 + index * 9;
      pictures.push({ kind: block[entry]!, start: block.readUInt32LE(entry + 1), length: block.readUInt32LE(entry + 5) });
    }
    for (const { kind, start, length } of pictures.sort((a, b) => b.kind - a.kind)) {
      if (length < 40 || length > MOST || start + length > size) continue;
      const bytes = await read(start, length);
      if (kind === 6 && bytes.toString('latin1', 1, 4) === 'PNG') return `data:image/png;base64,${bytes.toString('base64')}`;
      if (kind !== 2 || bytes.readUInt32LE(0) !== 40) continue;
      // A picture of Windows without the header a file has. The header says where the colours of the points start.
      const bits = bytes.readUInt16LE(14), colours = bits <= 8 ? bytes.readUInt32LE(32) || 2 ** bits : 0;
      const head = Buffer.alloc(14);
      head.write('BM', 0, 'latin1');
      head.writeUInt32LE(14 + bytes.length, 2);
      head.writeUInt32LE(14 + 40 + colours * 4, 10);
      return `data:image/bmp;base64,${Buffer.concat([head, bytes]).toString('base64')}`;
    }
    return null;
  } finally {
    await handle.close();
  }
}
