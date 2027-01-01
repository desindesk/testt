import React from 'react';
import { Button as AntButton, Tooltip } from 'antd';
import { ABOUT, type AboutId } from '../shell/AboutCard';
import { DeleteIcon, InfoIcon } from './Icons';

/**
 * Universal two-row Page Header locked across Creative Work OS:
 * - Row 1: Page title + info icon (left) | Primary action (right).
 * - Row 2: Navigation tabs / segmented controls (left) | Secondary actions, View/Filter, and contextual management controls (right).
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
  /** Row 1 right: Primary action button(s). */
  tools?: React.ReactNode;
  toolsLabel?: string;
  toolsTestId?: string;
  /** Row 2 right: Secondary actions, View/Filter dropdowns, and contextual management controls. */
  secondaryTools?: React.ReactNode;
  secondaryToolsLabel?: string;
  secondaryToolsTestId?: string;
  /** Row 2 left: Navigation tabs, segmented controls, or inline switcher accessories. */
  children?: React.ReactNode;
}> = ({
  title,
  level = 1,
  about,
  note,
  noteTestId,
  tools,
  toolsLabel,
  toolsTestId,
  secondaryTools,
  secondaryToolsLabel,
  secondaryToolsTestId,
  children
}) => {
  const Title = level === 1 ? 'h1' : 'h2';
  const hasRowTwo = Boolean(children);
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
      {!hasRowTwo && (tools || secondaryTools) ? (
        <div className="cw-page-tools" role="toolbar" aria-label={toolsLabel ?? secondaryToolsLabel ?? 'Page tools'} data-testid={toolsTestId ?? secondaryToolsTestId}>
          {tools}
          {secondaryTools}
        </div>
      ) : null}
      {hasRowTwo ? (
        <div className="cw-page-parts">
          <div className="cw-page-parts-left">{children}</div>
          {tools || secondaryTools ? (
            <div
              className="cw-page-secondary-tools cw-page-tools"
              role="toolbar"
              aria-label={secondaryToolsLabel ?? toolsLabel ?? 'Page tools'}
              data-testid={secondaryToolsTestId ?? toolsTestId}
            >
              {tools}
              {secondaryTools}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

/** The way to what was deleted: the same icon at the end of the tools on every page that has a Trash. */
export const TrashButton: React.FC<{ onClick: () => void; disabled?: boolean; testId?: string }> = ({ onClick, disabled, testId }) => (
  <Tooltip title="Trash"><AntButton type="text" aria-label="Trash" data-testid={testId} disabled={disabled} icon={<DeleteIcon size={16} />} onClick={onClick} /></Tooltip>
);
