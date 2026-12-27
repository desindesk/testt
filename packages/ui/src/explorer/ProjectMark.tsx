import React, { useEffect, useState } from 'react';
import { FolderFilled } from '../components/Icons';

/** The cover of a Project, or a folder with its initials. A cover that cannot load falls back too. */
export const ProjectMark: React.FC<{ name: string; url?: string | null; large?: boolean }> = ({ name, url, large }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  const words = name.trim().split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  // One whole letter as people read it, also in scripts whose letters are several characters, such as Tamil.
  const first = (word: string) => (typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word)][0]?.segment : [...word][0]) ?? '';
  const initials = words.length > 1 ? first(words[0]!) + first(words.at(-1)!) : first(words[0] ?? '');
  return url && !failed ? <img className="cw-project-mark" data-large={large || undefined} src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
    : <span className="cw-project-mark" data-large={large || undefined} data-testid="project-neutral-thumbnail" aria-hidden="true"><FolderFilled size={large ? 34 : 26} /><span>{initials.toLocaleUpperCase()}</span></span>;
};
