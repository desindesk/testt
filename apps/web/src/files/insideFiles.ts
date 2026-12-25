import type { CreativeWorkDesktopApi, DesktopSourceEntrySummary } from '@cwos/desktop-contracts';
import { listAllSourceEntries } from '../api/sourceEntries';
import { officeText } from './preview';

type Scope = Parameters<CreativeWorkDesktopApi['listSourceEntries']>[0]['sectionScope'];
/** One list of files of this computer: a section of a Project, the studio's Library or a person's own Workspace. */
export interface FilesHere { contextId: string; scope: Scope; projectId?: string }
export interface FoundInside { entry: DesktopSourceEntrySummary; place: FilesHere; snippet: string }
export interface InsideResult { found: FoundInside[]; read: number; unread: number }

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_CHARS = 300_000;
/** All texts kept at once. The oldest go first. */
const MAX_KEPT = 20_000_000;
const MAX_MS = 20_000;
const MAX_FOUND = 20;

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

async function pdfText(bytes: Uint8Array): Promise<string> {
  const [pdf, { default: PdfWorker }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?worker')]);
  pdf.GlobalWorkerOptions.workerPort ??= new PdfWorker();
  const task = pdf.getDocument({ data: new Uint8Array(bytes), disableAutoFetch: true });
  try {
    const file = await task.promise;
    let text = '';
    for (let page = 1; page <= file.numPages && text.length < MAX_CHARS; page += 1) {
      const { items } = await (await file.getPage(page)).getTextContent();
      text += ` ${items.map((item) => ('str' in item ? item.str + (item.hasEOL ? ' ' : '') : '')).join('')}`;
    }
    return text;
  } finally {
    void task.destroy();
  }
}

/** What is written in a file, or null for a type whose text cannot be read. */
export async function textOf(name: string, bytes: Uint8Array): Promise<string | null> {
  const type = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  if (type === 'pdf') return pdfText(bytes);
  if (type === 'docx' || type === 'xlsx' || type === 'pptx') return officeText(bytes, type, MAX_CHARS);
  if (type === 'txt' || type === 'md' || type === 'csv') return new TextDecoder().decode(bytes.subarray(0, MAX_CHARS * 4));
  return null;
}

/** The words around the first hit, when the text has every word that was typed. */
export function hitIn(text: string, query: string): string | null {
  const small = text.toLowerCase();
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length || !words.every((word) => small.includes(word))) return null;
  const phrase = small.indexOf(words.join(' '));
  const at = phrase < 0 ? small.indexOf(words[0]!) : phrase;
  const from = Math.max(0, at - 60), to = Math.min(text.length, at + 120);
  return `${from ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`;
}

/**
 * Finds words that stand inside files of this computer. Everything is read and kept in the memory of this window only:
 * nothing is stored, and nothing is sent to the server. The desktop app checks the right to each file before it reads it.
 * Network and cloud storage are left out (AI-DATA-01). Make a new one for each account.
 */
export function createInsideReader(bridge: Pick<CreativeWorkDesktopApi, 'listSourceEntries' | 'previewSource'>) {
  const kept = new Map<string, string | null>();
  let size = 0;
  const keep = (key: string, text: string | null) => {
    kept.set(key, text);
    size += text?.length ?? 0;
    for (const [oldest, old] of kept) {
      if (size <= MAX_KEPT) break;
      kept.delete(oldest);
      size -= old?.length ?? 0;
    }
  };

  return async (query: string, places: FilesHere[], signal: AbortSignal): Promise<InsideResult> => {
    const until = Date.now() + MAX_MS;
    const files = new Map<string, { entry: DesktopSourceEntrySummary; place: FilesHere }>();
    for (const place of places) {
      if (signal.aborted) break;
      // A place this account may not open gives nothing.
      const { entries } = await listAllSourceEntries(bridge, { contextId: place.contextId, sectionScope: place.scope, includeHidden: false }).catch(() => ({ entries: [] }));
      for (const entry of entries) if (!entry.isDirectory && entry.textIndexSupported && entry.availability === 'available' && !files.has(entry.sourceIdentityId)) files.set(entry.sourceIdentityId, { entry, place });
    }
    const waiting = [...files.values()].sort((a, b) => (b.entry.lastModifiedAt ?? '').localeCompare(a.entry.lastModifiedAt ?? ''));
    const result: InsideResult = { found: [], read: 0, unread: 0 };
    const next = async (): Promise<void> => {
      for (let file = waiting.shift(); file; file = waiting.shift()) {
        if (signal.aborted) return;
        const { entry, place } = file;
        const key = `${entry.sourceIdentityId}:${entry.lastModifiedAt ?? ''}:${entry.sizeBytes ?? ''}`;
        if (!kept.has(key)) {
          if (Date.now() > until || (entry.sizeBytes ?? 0) > MAX_BYTES) { result.unread += 1; continue; }
          const text = await bridge.previewSource({ sourceIdentityId: entry.sourceIdentityId, contextId: place.contextId })
            .then(({ name, bytes }) => (bytes ? textOf(name, bytes) : null)).then((all) => (all === null ? null : oneLine(all).slice(0, MAX_CHARS)), () => null);
          keep(key, text);
        }
        const text = kept.get(key);
        if (text === null || text === undefined) { result.unread += 1; continue; }
        result.read += 1;
        const snippet = hitIn(text, query);
        if (snippet && result.found.length < MAX_FOUND) result.found.push({ entry, place, snippet });
      }
    };
    await Promise.all([next(), next(), next()]);
    signal.throwIfAborted();
    return result;
  };
}
