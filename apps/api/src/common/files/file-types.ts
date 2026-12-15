import JSZip from 'jszip';
import { DomainError } from '@cwos/domain';

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const TEXT_EXTENSIONS: Record<string, string> = {
  txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', log: 'text/plain'
};

export interface InspectedFile {
  name: string;
  mediaType: string;
  bytes: Buffer;
}

/** Strips paths and control characters. The result is only ever shown or sent as a label. */
export function safeFileName(raw: string): string {
  // eslint-disable-next-line no-control-regex
  const cleaned = raw.split(/[\\/]/).pop()!.replace(/[\u0000-\u001f\u007f<>:"|?*‪-‮⁦-⁩]/g, '').trim();
  return cleaned.slice(0, 180) || 'file';
}

const startsWith = (bytes: Buffer, ...signature: number[]) => signature.every((b, i) => bytes[i] === b);

/** Decides the type from the content, never from the name or the type the browser claims. */
export async function inspectFile(rawName: string, bytes: Buffer): Promise<InspectedFile> {
  const name = safeFileName(rawName);
  const extension = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  const found = (mediaType: string): InspectedFile => ({ name, mediaType, bytes });
  if (bytes.length === 0) throw new DomainError('VALIDATION_ERROR', `${name} is empty.`);
  if (startsWith(bytes, 0x89, 0x50, 0x4e, 0x47)) return found('image/png');
  if (startsWith(bytes, 0xff, 0xd8, 0xff)) return found('image/jpeg');
  if (bytes.subarray(0, 4).toString('latin1') === 'GIF8') return found('image/gif');
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return found('image/webp');
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') return found('application/pdf');
  if (startsWith(bytes, 0x50, 0x4b, 0x03, 0x04)) {
    const zip = await JSZip.loadAsync(bytes).catch(() => null);
    if (zip?.file('word/document.xml')) return found(DOCX);
    if (zip?.file('xl/workbook.xml')) return found(XLSX);
    if (zip?.file('ppt/presentation.xml')) return found(PPTX);
  } else if (TEXT_EXTENSIONS[extension] && !bytes.includes(0)) {
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return found(TEXT_EXTENSIONS[extension]);
    } catch {
      // Not readable text; rejected below.
    }
  }
  throw new DomainError('VALIDATION_ERROR', `${name} is not a supported file type.`);
}

const MAX_XML_BYTES = 30 * 1024 * 1024;

/** Reads one archive entry with a hard limit, so a small file cannot expand without bound. */
function readEntry(zip: JSZip, path: string, limit = MAX_XML_BYTES): Promise<string> {
  const entry = zip.file(path);
  if (!entry) return Promise.resolve('');
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const stream = entry.nodeStream() as NodeJS.ReadableStream & { destroy?: () => void };
    stream.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        stream.destroy?.();
        reject(new DomainError('VALIDATION_ERROR', 'A document is too large to read once unpacked.'));
      } else chunks.push(chunk);
    });
    stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    stream.on('error', reject);
  });
}

const decodeXml = (text: string) => text
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Math.min(Number(code), 0x10ffff)))
  .replace(/&amp;/g, '&');
const runs = (xml: string, tag: string) =>
  [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>`, 'g'))].map((m) => decodeXml(m[1]!)).join('');

/** Plain text of a Word, Excel, PowerPoint or text file. Null when the format has no text path (images, PDF). */
export async function extractText(file: InspectedFile, maxChars: number): Promise<{ text: string; truncated: boolean } | null> {
  let text: string;
  if (file.mediaType.startsWith('text/') || file.mediaType === 'application/json') {
    text = file.bytes.toString('utf8');
  } else if (file.mediaType === DOCX) {
    const xml = await readEntry(await JSZip.loadAsync(file.bytes), 'word/document.xml');
    text = xml.split('</w:p>').map((p) => runs(p.replace(/<w:tab\/>/g, '<w:t>\t</w:t>'), 'w:t')).join('\n');
  } else if (file.mediaType === PPTX) {
    const zip = await JSZip.loadAsync(file.bytes);
    const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
      .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
    const parts: string[] = [];
    for (const [i, slide] of slides.entries()) {
      const xml = await readEntry(zip, slide);
      parts.push(`Slide ${i + 1}\n${xml.split('</a:p>').map((p) => runs(p, 'a:t')).filter(Boolean).join('\n')}`);
      if (parts.join('').length > maxChars) break;
    }
    text = parts.join('\n\n');
  } else if (file.mediaType === XLSX) {
    const zip = await JSZip.loadAsync(file.bytes);
    const shared = (await readEntry(zip, 'xl/sharedStrings.xml')).split('</si>').map((si) => runs(si, 't'));
    const names = [...(await readEntry(zip, 'xl/workbook.xml')).matchAll(/<sheet\s[^>]*name="([^"]*)"/g)].map((m) => decodeXml(m[1]!));
    const sheets = Object.keys(zip.files).filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f))
      .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
    const parts: string[] = [];
    for (const [i, sheet] of sheets.entries()) {
      const xml = await readEntry(zip, sheet);
      const rows = xml.split('</row>').map((row) => [...row.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((cell) => {
        const inner = cell[2] ?? '';
        const value = /<v>([^<]*)<\/v>/.exec(inner)?.[1];
        if (/t="s"/.test(cell[1]!)) return shared[Number(value)] ?? '';
        return value !== undefined ? decodeXml(value) : runs(inner, 't');
      }).join('\t')).filter((row) => row.trim());
      parts.push(`Sheet: ${names[i] ?? i + 1}\n${rows.join('\n')}`);
      if (parts.join('').length > maxChars) break;
    }
    text = parts.join('\n\n');
  } else {
    return null;
  }
  return { text: text.slice(0, maxChars), truncated: text.length > maxChars };
}
