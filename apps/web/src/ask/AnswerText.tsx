import React from 'react';

/** Where an answer names the record it took something from: [source:<id>@<version>]. */
const CITATION = /\s*\[source:([^\]@]+)(?:@[^\]]*)?\]/g;
export const citedIds = (answer: string) => [...new Set([...answer.matchAll(CITATION)].map((match) => match[1]!.trim()))];
export const withoutCitations = (answer: string) => answer.replace(CITATION, '');

type Block = { kind: 'text'; lines: string[] } | { kind: 'heading'; text: string } | { kind: 'list'; ordered: boolean; items: string[] } | { kind: 'table'; head: string[]; rows: string[][] };
const BULLET = /^\s*[-*•]\s+/, NUMBER = /^\s*\d+[.)]\s+/;
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());

/** Reads paragraphs, headings, lists and tables out of an answer. Everything else in it stays plain text. */
export function answerBlocks(answer: string): Block[] {
  const blocks: Block[] = [];
  const lines = answer.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!, last = blocks.at(-1);
    if (!line.trim()) { blocks.push({ kind: 'text', lines: [] }); continue; }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) blocks.push({ kind: 'heading', text: heading[1]! });
    else if (line.includes('|') && /^[\s|:-]*-[\s|:-]*$/.test(lines[i + 1] ?? '') && lines[i + 1]!.includes('|')) {
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i]!.includes('|'); i += 1) rows.push(cells(lines[i]!));
      i -= 1;
      blocks.push({ kind: 'table', head: cells(line), rows });
    } else if (BULLET.test(line) || NUMBER.test(line)) {
      const ordered = NUMBER.test(line), item = line.replace(ordered ? NUMBER : BULLET, '');
      if (last?.kind === 'list' && last.ordered === ordered) last.items.push(item);
      else blocks.push({ kind: 'list', ordered, items: [item] });
    } else if (last?.kind === 'text' && last.lines.length) last.lines.push(line);
    else blocks.push({ kind: 'text', lines: [line] });
  }
  return blocks.filter((block) => block.kind !== 'text' || block.lines.length);
}

/** An answer as readable text. It is never put on the page as HTML, because it can repeat what stands in a document. */
export const AnswerText: React.FC<{ answer: string; sourceName: (id: string) => string | undefined; onOpenSource: (id: string) => void }> = ({ answer, sourceName, onOpenSource }) => {
  const numbers = citedIds(answer).filter((id) => sourceName(id));
  const inline = (text: string): React.ReactNode[] => text.split(/(\*\*[^*]+\*\*|`[^`]+`|\s*\[source:[^\]]+\])/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={index}>{part.slice(1, -1)}</code>;
    if (!part.trimStart().startsWith('[source:')) return part;
    const id = citedIds(part)[0] ?? '', at = numbers.indexOf(id);
    // A source that is not in the list was made up, so it is left out.
    return at < 0 ? null : <button key={index} type="button" className="cw-cite" title={sourceName(id)} aria-label={`Source ${at + 1}: ${sourceName(id)}`} onClick={() => onOpenSource(id)}>{at + 1}</button>;
  });
  return (
    <div className="cw-answer-text">
      {answerBlocks(answer).map((block, index) => {
        if (block.kind === 'heading') return <h4 key={index}>{inline(block.text)}</h4>;
        if (block.kind === 'list') {
          const List = block.ordered ? 'ol' : 'ul';
          return <List key={index}>{block.items.map((item, at) => <li key={at}>{inline(item)}</li>)}</List>;
        }
        if (block.kind === 'table') return (
          <div key={index} className="cw-answer-table"><table><thead><tr>{block.head.map((cell, at) => <th key={at}>{inline(cell)}</th>)}</tr></thead>
            <tbody>{block.rows.map((row, at) => <tr key={at}>{row.map((cell, cellAt) => <td key={cellAt}>{inline(cell)}</td>)}</tr>)}</tbody></table></div>
        );
        return <p key={index}>{block.lines.flatMap((line, at) => [...(at ? [<br key={`b${at}`} />] : []), <React.Fragment key={at}>{inline(line)}</React.Fragment>])}</p>;
      })}
    </div>
  );
};
