import React from 'react';
import { Button as AntButton, Tooltip } from 'antd';
import { ABOUT, type AboutId } from '../shell/AboutCard';
import { DeleteIcon, InfoIcon } from './Icons';

/**
 * Shared two-row page header and toolbar across Creative Work OS:
 * - Row 1: Page title + info icon (left), primary creation action (right).
 * - Row 2: Page tabs/filters + optional Archive control immediately beside them (left),
 *   secondary creation/View/Settings controls (right).
 * Unused rows and regions are omitted with zero empty space.
 */
export const PageHead: React.FC<{
  title: React.ReactNode;
  /** 2 inside a Project, where the name of the Project is the first heading. */
  level?: 1 | 2;
  /** What the page is for. It opens on hover over the name and the small i, and stands below the name where there is no mouse. */
  about?: AboutId;
  /** Subtle secondary information beneath the title (e.g. Section · 4 Projects). */
  note?: React.ReactNode;
  noteTestId?: string;
  /** Primary creation button in Row 1 (top-right). */
  primaryAction?: React.ReactNode;
  /** Additional Row 1 right controls (or legacy single-row tools). */
  tools?: React.ReactNode;
  toolsLabel?: string;
  toolsTestId?: string;
  /** Archive icon button positioned immediately after tabs/filters in Row 2 left. */
  archiveControl?: React.ReactNode;
  /** Secondary toolbar actions in Row 2 right (+ Add Section, View, Settings, Trash, etc.). */
  secondaryTools?: React.ReactNode;
  secondaryToolsLabel?: string;
  secondaryToolsTestId?: string;
  /** Tabs, filters, or segmented controls in Row 2 left. */
  children?: React.ReactNode;
}> = ({
  title,
  level = 1,
  about,
  note,
  noteTestId,
  primaryAction,
  tools,
  toolsLabel,
  toolsTestId,
  archiveControl,
  secondaryTools,
  secondaryToolsLabel,
  secondaryToolsTestId,
  children
}) => {
  const Title = level === 1 ? 'h1' : 'h2';
  const hasRow1Right = Boolean(primaryAction || tools);
  const hasRow2Left = Boolean(children || archiveControl);
  const hasRow2Right = Boolean(secondaryTools);
  const hasRow2 = hasRow2Left || hasRow2Right;

  return (
    <div className="cw-page-head">
      <div className="cw-page-name">
        {about ? (
          <span className="cw-page-title-line" data-about={about}>
            <Title className="cw-page-title">{title}</Title>
            <button
              type="button"
              className="cw-page-info"
              data-testid="page-info"
              aria-label="About this page"
              aria-description={ABOUT[about].text}
            >
              <InfoIcon size={14} />
            </button>
          </span>
        ) : (
          <Title className="cw-page-title">{title}</Title>
        )}
        {about ? <p className="cw-page-about">{ABOUT[about].text}</p> : null}
        {note ? <p data-testid={noteTestId}>{note}</p> : null}
      </div>
      {hasRow1Right ? (
        <div
          className="cw-page-tools"
          role={toolsLabel ? 'toolbar' : undefined}
          aria-label={toolsLabel}
          data-testid={toolsTestId}
        >
          {primaryAction}
          {tools}
        </div>
      ) : null}
      {hasRow2 ? (
        <div className="cw-page-parts">
          {hasRow2Left ? (
            <div className="cw-page-parts-left">
              {children}
              {archiveControl}
            </div>
          ) : null}
          {hasRow2Right ? (
            <div
              className="cw-page-secondary-tools"
              role={secondaryToolsLabel ? 'toolbar' : undefined}
              aria-label={secondaryToolsLabel}
              data-testid={secondaryToolsTestId}
            >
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
  <Tooltip title="Trash">
    <AntButton
      type="text"
      aria-label="Trash"
      data-testid={testId}
      disabled={disabled}
      icon={<DeleteIcon size={16} />}
      onClick={onClick}
    />
  </Tooltip>
);
