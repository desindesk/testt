import React from 'react';
import type { VisualBoardMeta } from '@cwos/domain';
import { BoardsIcon } from '../components/Icons';

/** A small picture of how a Board is laid out (UX-130). It shows shapes and colours only, never a name or a text. */
export const BoardPicture: React.FC<{ preview: VisualBoardMeta['preview'] }> = ({ preview }) => {
  if (!preview?.length) return <div className="cw-board-picture" aria-hidden="true"><BoardsIcon size={28} /></div>;
  const left = Math.min(...preview.map((p) => p.x)) - 40;
  const top = Math.min(...preview.map((p) => p.y)) - 40;
  const width = Math.max(...preview.map((p) => p.x + p.width)) + 40 - left;
  const height = Math.max(...preview.map((p) => p.y + p.height)) + 40 - top;
  return (
    <div className="cw-board-picture" aria-hidden="true">
      <svg viewBox={`${left} ${top} ${width} ${height}`} preserveAspectRatio="xMidYMid meet">
        {preview.map((p, i) => <rect key={i} x={p.x} y={p.y} width={p.width} height={p.height} rx={10} data-kind={p.kind} style={p.color ? { fill: p.color } : undefined} vectorEffect="non-scaling-stroke" />)}
      </svg>
    </div>
  );
};
