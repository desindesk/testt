import React from 'react';
import { Button as AntButton, Tooltip } from 'antd';
import { ABOUT, type AboutId } from '../shell/AboutCard';
import { DeleteIcon, InfoIcon } from './Icons';

/**
 * The one head of every page: its name at the left, its tools at the right, its parts below.
 * The tools stand in one order everywhere: the main button, other buttons, View or Filter, and Trash or ⋯ at the end.
 */
export const PageHead: React.FC<{
  title: React.ReactNode;
  /** 2 inside a Project, where the name of the Project is the first heading. */
  level?: 1 | 2;
  /** What the page is for. It opens on hover over the name and the small i, and stands below the name where there is no mouse. */
  about?: AboutId;
  /** What is worth knowing right now, such as a count. It is always there. */
  note?: React.ReactNode;
  noteTestId?: string;
  tools?: React.ReactNode;
  toolsLabel?: string;
  toolsTestId?: string;
  /** Tabs and switches between the parts of the page. */
  children?: React.ReactNode;
}> = ({ title, level = 1, about, note, noteTestId, tools, toolsLabel, toolsTestId, children }) => {
  const Title = level === 1 ? 'h1' : 'h2';
  return (
    <div className="cw-page-head">
      <div className="cw-page-name">
        {about ? (
          <span className="cw-page-title-line" data-about={about}>
            <Title className="cw-page-title">{title}</Title>
            <button type="button" className="cw-page-info" data-testid="page-info" aria-label="About this page" aria-description={ABOUT[about].text}><InfoIcon size={14} /></button>
          </span>
        ) : <Title className="cw-page-title">{title}</Title>}
        {about ? <p className="cw-page-about">{ABOUT[about].text}</p> : null}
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
