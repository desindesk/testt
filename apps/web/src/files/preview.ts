import type { CreativeWorkDesktopApi } from '@cwos/desktop-contracts';

export interface PreviewAnswer { bytes?: Uint8Array; picture?: string; text?: string; note?: string }
const TEXT_MOST = 4000;

/** What someone can see of a file without opening it. It is read and drawn on this device only. */
export async function readPreview(bridge: Pick<CreativeWorkDesktopApi, 'previewSource'>, input: { sourceIdentityId: string; contextId: string }): Promise<PreviewAnswer> {
  const { name, bytes, picture } = await bridge.previewSource(input);
  if (picture) return { picture };
  if (!bytes) return { text: '', note: 'This drawing holds no preview. Open the file to see it.' };
  const type = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  if (type === 'pdf') return firstPage(bytes);
  if (type === 'docx' || type === 'xlsx' || type === 'pptx') return officePreview(bytes, type);
  return { bytes };
}

async function firstPage(bytes: Uint8Array): Promise<PreviewAnswer> {
  const [pdf, { default: PdfWorker }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?worker')]);
  pdf.GlobalWorkerOptions.workerPort ??= new PdfWorker();
  const task = pdf.getDocument({ data: new Uint8Array(bytes), disableAutoFetch: true });
  try {
    const file = await task.promise.catch((cause: { name?: string }) => {
      throw new Error(cause?.name === 'PasswordException' ? 'This PDF needs a password. Open the file to see it.' : 'This PDF cannot be shown here. Open the file to see it.');
    });
    const page = await file.getPage(1);
    const viewport = page.getViewport({ scale: Math.min(2, 900 / page.getViewport({ scale: 1 }).width) });
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [Math.ceil(viewport.width), Math.ceil(viewport.height)];
    await page.render({ canvas, viewport }).promise;
    return { picture: canvas.toDataURL('image/png'), note: file.numPages > 1 ? `Page 1 of ${file.numPages}` : undefined };
  } finally {
    void task.destroy();
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const xmlText = (xml: string) => xml.replace(/<[^>]*>/g, '').replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (_all, hex?: string, decimal?: string, named?: string) => {
  if (named) return ENTITIES[named.toLowerCase()]!;
  const code = parseInt(hex ?? decimal!, hex ? 16 : 10);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
});

/** The picture that Office stored in the file, or its first text. */
export async function officePreview(bytes: Uint8Array, type: 'docx' | 'xlsx' | 'pptx'): Promise<PreviewAnswer> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(bytes).catch(() => { throw new Error('This file cannot be shown here. Open it to see it.'); });
  const stored = zip.file(/^docProps\/thumbnail\.(jpe?g|png)$/i)[0];
  if (stored) return { picture: `data:image/${/png$/i.test(stored.name) ? 'png' : 'jpeg'};base64,${await stored.async('base64')}` };
  const text = await officeText(bytes, type, TEXT_MOST, 60);
  return text.trim() ? { text: text.slice(0, TEXT_MOST), note: 'Only the first text. Open the file to see how it looks.' } : { text: '', note: 'There is no text to show. Open the file to see it.' };
}

/** What is written in an Office file. With `rows` a sheet gives its first rows as they stand, otherwise every word of all sheets. */
export async function officeText(bytes: Uint8Array, type: 'docx' | 'xlsx' | 'pptx', most: number, rows?: number): Promise<string> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(bytes);
  // shortcut: a part that unpacks to more than 20 MB is not read, raise it if real files need more.
  const read = async (name: string) => {
    const part = zip.file(name) as { async(kind: 'string'): Promise<string>; _data?: { uncompressedSize?: number } } | null;
    return part && (part._data?.uncompressedSize ?? 0) < 20_000_000 ? part.async('string') : '';
  };
  const lines = (xml: string, end: string) => xml.split(end).map(xmlText).filter((line) => line.trim()).join('\n');
  let text = '';
  if (type === 'docx') text = lines(await read('word/document.xml'), '</w:p>');
  for (let slide = 1; type === 'pptx' && text.length < most && zip.file(`ppt/slides/slide${slide}.xml`); slide++) {
    text += `${slide > 1 ? '\n\n' : ''}Slide ${slide}\n${lines(await read(`ppt/slides/slide${slide}.xml`), '</a:p>')}`;
  }
  if (type === 'xlsx') {
    const shared = (await read('xl/sharedStrings.xml')).split('</si>').map(xmlText);
    if (!rows) return shared.join(' ');
    text = (await read('xl/worksheets/sheet1.xml')).split('</row>').slice(0, rows).map((row) => [...row.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(([, about, inner = '']) => {
      const value = /<v>([^<]*)<\/v>/.exec(inner)?.[1];
      return /t="s"/.test(about!) ? shared[Number(value)] ?? '' : xmlText(value ?? inner);
    }).join('   ')).filter((row) => row.trim()).join('\n');
  }
  return text;
}
