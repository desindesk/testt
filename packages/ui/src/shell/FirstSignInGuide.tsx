import React, { useEffect, useRef } from 'react';
import { Alert, Button, Card, Switch } from 'antd';
import { CloseIcon } from '../components/Icons';

export type GuideDestination = 'storage' | 'projects' | 'work_space' | 'tasks' | 'people' | 'chat' | 'help';

export interface OnboardingState {
  /** "Show guide and tips" in Preferences. */
  enabled: boolean;
  guide: 'new' | 'active' | 'skipped' | 'done';
  step: number;
  tipsSeen: string[];
}

export interface GuideStep {
  destination: GuideDestination;
  title: string;
  text: string;
  /** `data-testid` of the control to outline while the step is open. */
  target?: string;
}

const WORK_SPACE_STEP: GuideStep = {
  destination: 'work_space',
  title: 'Open Work Space',
  text: 'Work Space is the first tab of every Project. It shows the Project files with their Stage and progress. If you see a list of Projects here, open one first.'
};

const MANAGER_STEPS: GuideStep[] = [
  { destination: 'projects', title: 'Create a Project', text: 'Choose New Project, type a name and choose where to save it. The desktop app makes a real folder on your computer.', target: 'new-project-button' },
  WORK_SPACE_STEP,
  { destination: 'tasks', title: 'Create a Task', text: 'Choose New Task to note what needs doing, who does it and when it is due.', target: 'new-task-btn' },
  { destination: 'people', title: 'Invite people', text: 'Choose Manage Members, then invite people by email.', target: 'manage-members-btn' },
  { destination: 'storage', title: 'Add storage if you need it', text: 'Local Disk is ready to use. A network drive or cloud folder is optional, and you can connect it here at any time.', target: 'storage-local-disk' }
];

const MEMBER_STEPS: GuideStep[] = [
  { destination: 'projects', title: 'Find your Projects', text: 'Projects lists every Project you can open. Choose one to see its files.' },
  WORK_SPACE_STEP,
  { destination: 'tasks', title: 'See your Tasks', text: 'Tasks you create and Tasks given to you appear here.' },
  { destination: 'chat', title: 'Talk in Chat', text: 'Write to one person, a group, a Project or a Team. Only the people in a conversation can read it.' },
  { destination: 'help', title: 'Find help', text: 'Search any topic in Help & Guides. You can restart this guide from the same page.' }
];

/** Owners and Admins set the studio up. Everyone else, and a read-only Organisation, gets the looking-around steps. */
export function guideStepsFor(options: { role: 'owner' | 'admin' | 'member'; readOnly: boolean }): GuideStep[] {
  return options.role !== 'member' && !options.readOnly ? MANAGER_STEPS : MEMBER_STEPS;
}

export const PAGE_TIPS: Record<string, string> = {
  my_projects: 'My Work brings together the Projects, Boards, Tasks, Schedule and Meetings you are part of.',
  projects: 'Open a Project to see its files. Right-click a Project for more actions.',
  work_space: 'Set a Stage and progress beside each file. Your files stay in your own storage.',
  library: 'Library holds files the whole studio reuses, such as standards and templates.',
  people: 'See who is in your studio and which Teams they belong to.',
  contacts: 'Keep clients, consultants and suppliers here. Contacts cannot sign in or see your Projects.',
  boards: 'Collect references and ideas on a Board. A Board is private until you share it.',
  tasks: 'Tasks from every Project you can open are listed here. Use the filters to narrow them.',
  schedule: 'Schedule shows Events, Meetings and Task dates. Reminders are private to you.',
  meetings: 'Write the agenda before a Meeting and the minutes after it, in one place.',
  chat: 'Choose New to message a person, a group, a Project or a Team.'
};

/** One slot under the Home search: the offer, a way back into the guide, or the first Project line. Never two at once. */
export const HomeGuideSlot: React.FC<{
  onboarding: OnboardingState | null;
  guideOpen: boolean;
  stepCount: number;
  canCreateFirstProject: boolean;
  onStart: () => void;
  onContinue: () => void;
  onSkip: () => void;
  onCreateFirstProject: () => void;
}> = ({ onboarding, guideOpen, stepCount, canCreateFirstProject, onStart, onContinue, onSkip, onCreateFirstProject }) => {
  if (!onboarding || guideOpen) return null;
  const { enabled, guide, step } = onboarding;
  if (enabled && (guide === 'new' || guide === 'active')) {
    const isNew = guide === 'new';
    return (
      <section className="cw-home-guide" aria-label="Guide" data-testid="home-guide-offer">
        <span>{isNew ? 'New here? See the main parts in five short steps.' : `You stopped the guide at step ${Math.min(step, stepCount - 1) + 1} of ${stepCount}.`}</span>
        <span className="cw-home-guide-actions">
          <Button type="primary" size="small" data-testid="guide-start-btn" onClick={isNew ? onStart : onContinue}>
            {isNew ? 'Start the guide' : 'Continue the guide'}
          </Button>
          <Button type="text" size="small" data-testid="guide-skip-btn" onClick={onSkip}>Skip for now</Button>
        </span>
      </section>
    );
  }
  return canCreateFirstProject ? (
    <Button type="link" data-testid="home-first-project" onClick={onCreateFirstProject}>Create your first Project</Button>
  ) : null;
};

/** The open guide. It sits beside the page and never covers it with a mask, so work can go on underneath. */
export const GuideCard: React.FC<{
  steps: GuideStep[];
  step: number;
  onStep: (next: number) => void;
  onFinish: () => void;
  onClose: () => void;
  onSkip: () => void;
}> = ({ steps, step, onStep, onFinish, onClose, onSkip }) => {
  const heading = useRef<HTMLHeadingElement>(null);
  const index = Math.min(step, steps.length - 1);
  const current = steps[index]!;
  const last = index === steps.length - 1;

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [index]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // Dialogs, menus and fields handle Escape themselves.
      if (event.target instanceof Element && event.target.closest('[aria-modal="true"], [role="alertdialog"], [role="menu"], input, textarea, [contenteditable="true"]')) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <Card size="small" className="cw-guide-card" role="region" aria-label="Guide" data-testid="guide-card">
      {current.target ? <style>{`[data-testid="${current.target}"] { outline: 2px solid var(--cw-selection); outline-offset: 3px; }`}</style> : null}
      <div className="cw-guide-head">
        <span className="cw-guide-count" data-testid="guide-step-count">Step {index + 1} of {steps.length}</span>
        <Button type="text" size="small" aria-label="Close guide" title="Close. You can continue from Home." icon={<CloseIcon size={14} />} onClick={onClose} />
      </div>
      <h2 ref={heading} tabIndex={-1} className="cw-guide-title">{current.title}</h2>
      <p className="cw-guide-text">{current.text}</p>
      <div className="cw-guide-actions">
        {last ? null : <Button type="text" size="small" data-testid="guide-card-skip" onClick={onSkip}>Skip guide</Button>}
        <span style={{ flex: 1 }} />
        {index > 0 ? <Button size="small" onClick={() => onStep(index - 1)}>Back</Button> : null}
        <Button type="primary" size="small" data-testid="guide-next-btn" onClick={() => (last ? onFinish() : onStep(index + 1))}>
          {last ? 'Finish' : 'Next'}
        </Button>
      </div>
    </Card>
  );
};

export const PageTip: React.FC<{ text: string; onClose: () => void }> = ({ text, onClose }) => (
  <Alert type="info" showIcon className="cw-page-tip" data-testid="page-tip" title={text} closable={{ closeIcon: <CloseIcon size={14} />, 'aria-label': 'Close tip', onClose }} />
);

export const GuidePreferencesPanel: React.FC<{
  onboarding: OnboardingState | null;
  isOffline?: boolean;
  error?: boolean;
  onToggle: (enabled: boolean) => void;
  onRestart: () => void;
}> = ({ onboarding, isOffline, error, onToggle, onRestart }) => (
  <section className="cw-guide-preferences" data-testid="guide-preferences" aria-labelledby="cw-guide-preferences-title">
    <h2 id="cw-guide-preferences-title" style={{ margin: 0, fontSize: '15px' }}>Guide and tips</h2>
    <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
      A short guide on first sign in, and one tip the first time you open each main page. Your progress follows your account.
    </p>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-3)' }}>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
        <Switch data-testid="guide-toggle" checked={Boolean(onboarding?.enabled)} disabled={!onboarding || isOffline} onChange={onToggle} />
        Show guide and tips
      </label>
      <Button data-testid="guide-restart-btn" disabled={!onboarding || isOffline} onClick={onRestart}>Restart guide</Button>
    </div>
    {isOffline ? <span role="status" style={{ fontSize: '12px' }}>Connect to change this.</span> : null}
    {error ? <span role="alert" style={{ fontSize: '12px', color: 'var(--cw-status-danger-text)' }}>This could not be saved. Try again.</span> : null}
  </section>
);
