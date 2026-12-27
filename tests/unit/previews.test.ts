import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterAll, describe, expect, it } from 'vitest';
import { readDrawingPicture } from '../../apps/desktop/main/operations/drawing-preview';
import { officePreview, readPreview } from '../../apps/web/src/files/preview';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const pack = async (parts: Record<string, string | Buffer>) => {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(parts)) zip.file(name, content);
  return zip.generateAsync({ type: 'uint8array' });
};

describe('previews of Office files', () => {
  it('shows the stored picture, or the first text', async () => {
    expect(await officePreview(await pack({ 'docProps/thumbnail.png': PNG }), 'pptx')).toEqual({ picture: `data:image/png;base64,${PNG.toString('base64')}` });
    expect((await officePreview(await pack({ 'word/document.xml': '<w:p><w:t>Door &amp; frame</w:t></w:p><w:p/><w:p><w:t>2 &lt; 3</w:t></w:p>' }), 'docx')).text).toBe('Door & frame\n2 < 3');
    expect((await officePreview(await pack({ 'xl/sharedStrings.xml': '<si><t>Tiles</t></si><si><t>Blue</t></si>', 'xl/worksheets/sheet1.xml': '<row><c r="A1" t="s"><v>0</v></c><c r="B1"><v>12</v></c></row><row><c r="A2" t="s"><v>1</v></c></row>' }), 'xlsx')).text).toBe('Tiles   12\nBlue');
    expect((await officePreview(await pack({ 'ppt/slides/slide1.xml': '<a:p><a:t>Hello</a:t></a:p>' }), 'pptx')).text).toBe('Slide 1\nHello');
    expect((await officePreview(await pack({ 'x.txt': '' }), 'docx')).note).toContain('no text');
    await expect(officePreview(new Uint8Array([1, 2, 3]), 'docx')).rejects.toThrow('cannot be shown');
  });
  it('says so when a drawing holds no picture, and leaves pictures and text as they are', async () => {
    expect((await readPreview({ previewSource: async () => ({ name: 'A.dwg' }) }, {} as never)).note).toContain('no preview');
    const bytes = new Uint8Array([65]);
    expect(await readPreview({ previewSource: async () => ({ name: 'a.txt', bytes }) }, {} as never)).toEqual({ bytes });
  });
});

describe('the picture inside a DWG', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-dwg-'));
  afterAll(() => fs.rm(folder, { recursive: true, force: true }));
  /** The parts of a DWG that hold its preview: version, address of the preview, sentinel, list of pictures, pictures. */
  const drawing = async (name: string, pictures: Array<[number, Buffer]>, version = 'AC1032') => {
    const at = 64, list = Buffer.alloc(21 + pictures.length * 9);
    Buffer.from('1f256d07d43628289d57ca3f9d44102b', 'hex').copy(list);
    list[20] = pictures.length;
    let start = at + list.length;
    pictures.forEach(([kind, bytes], i) => { list[21 + i * 9] = kind; list.writeUInt32LE(start, 22 + i * 9); list.writeUInt32LE(bytes.length, 26 + i * 9); start += bytes.length; });
    const head = Buffer.alloc(at);
    head.write(version, 0, 'latin1');
    head.writeUInt32LE(at, 0x0d);
    const file = path.join(folder, name);
    await fs.writeFile(file, Buffer.concat([head, list, ...pictures.map(([, bytes]) => bytes), Buffer.alloc(100, 7)]));
    return file;
  };
  it('is found as PNG and as an older bitmap', async () => {
    expect(await readDrawingPicture(await drawing('new.dwg', [[1, Buffer.alloc(80)], [6, PNG]]))).toBe(`data:image/png;base64,${PNG.toString('base64')}`);
    const dib = Buffer.alloc(40 + 4);
    dib.writeUInt32LE(40, 0); dib.writeInt32LE(1, 4); dib.writeInt32LE(1, 8); dib.writeUInt16LE(1, 12); dib.writeUInt16LE(24, 14);
    const bmp = Buffer.from((await readDrawingPicture(await drawing('old.dwg', [[2, dib]], 'AC1015')))!.split(',')[1]!, 'base64');
    expect([bmp.toString('latin1', 0, 2), bmp.readUInt32LE(2), bmp.readUInt32LE(10)]).toEqual(['BM', 58, 54]);
  });
  it('is left out when there is none, or when the addresses are wrong', async () => {
    expect(await readDrawingPicture(await drawing('none.dwg', []))).toBeNull();
    expect(await readDrawingPicture(await drawing('other.dwg', [[6, PNG]], 'HELLO1'))).toBeNull();
    const broken = await drawing('broken.dwg', [[6, PNG]]);
    const bytes = await fs.readFile(broken);
    bytes.writeUInt32LE(0xfffffff0, 64 + 26);
    await fs.writeFile(broken, bytes);
    expect(await readDrawingPicture(broken)).toBeNull();
    await fs.writeFile(broken, 'AC1032');
    expect(await readDrawingPicture(broken)).toBeNull();
  });
});
