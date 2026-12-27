import React from 'react';
import { Button as AntButton, Tooltip } from 'antd';
import { DeleteIcon } from './Icons';

/**
 * The one head of every page: its name and a line about it at the left, its tools at the right, its parts below.
 * The tools stand in one order everywhere: the main button, other buttons, View or Filter, and Trash or ⋯ at the end.
 */
export const PageHead: React.FC<{
  title: React.ReactNode;
  /** 2 inside a Project, where the name of the Project is the first heading. */
  level?: 1 | 2;
  note?: React.ReactNode;
  noteTestId?: string;
  tools?: React.ReactNode;
  toolsLabel?: string;
  toolsTestId?: string;
  /** Tabs and switches between the parts of the page. */
  children?: React.ReactNode;
}> = ({ title, level = 1, note, noteTestId, tools, toolsLabel, toolsTestId, children }) => {
  const Title = level === 1 ? 'h1' : 'h2';
  return (
    <div className="cw-page-head">
      <div className="cw-page-name">
        <Title className="cw-page-title">{title}</Title>
        {note ? <p data-testid={noteTestId}>{note}</p> : null}
      </div>
      {tools ? <div className="cw-page-tools" role={toolsLabel ? 'toolbar' : undefined} aria-label={toolsLabel} data-testid={toolsTestId}>{tools}</div> : null}
      {children ? <div className="cw-page-parts">{children}</div> : null}
    </div>
  );
};

/** The way to what was deleted: the same icon at the end of the tools on every page that has a Trash. */
export const TrashButton: React.FC<{ onClick: () => void; disabled?: boolean; testId?: string }> = ({ onClick, disabled, testId }) => (
  <Tooltip title="Trash"><AntButton type="text" aria-label="Trash" data-testid={testId} disabled={disabled} icon={<DeleteIcon size={16} />} onClick={onClick} /></Tooltip>
);
