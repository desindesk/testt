import React, { useEffect, useRef, useState } from 'react';
import { Collapse } from 'antd';
import type { OrganisationRole } from '@cwos/domain';
import { Button, EmptyState, PageHead, currentShortcutKey, useProvideHeaderSearch, workspaceShortcutLabel, workspaceShortcuts, type WorkspaceShortcut } from '@cwos/ui';
import type { WorkspaceRoute } from '../routes';
import { HELP_CATEGORIES, HELP_TOPICS, type HelpCategory, type HelpTopic } from './helpTopics';

/** What each page is called when its ? button opens Help. */
const PAGE_NAMES: Record<string, string> = {
  home: 'Home', projects: 'Projects', work_space: 'the Files of a Project', about: 'About', notes: 'Notes', documents: 'Documents', dashboard: 'the Dashboard', team: 'Project Team',
  tasks: 'Tasks', schedule: 'Schedule', meetings: 'Meetings', boards: 'Boards', library: 'Library', people: 'People', contacts: 'Contacts', chat: 'Chat', search: 'Search',
  notifications: 'Notifications', org_settings: 'Organisation Settings', preferences: 'Settings', notifications_settings: 'Notification settings', shortcuts: 'Keyboard shortcuts', security: 'Account & Security'
};

const shortcutTopics = (): HelpTopic[] => (Object.keys(workspaceShortcuts) as WorkspaceShortcut[]).map((id) => ({
  id, category: 'Keyboard shortcuts', title: workspaceShortcuts[id].label,
  summary: currentShortcutKey(id) ? `Press ${workspaceShortcutLabel(id)} in ${workspaceShortcuts[id].scope}.` : 'This shortcut is turned off. Change it in Settings, Keyboard shortcuts.'
}));

/** Help by subject, by search, or for the page the person came from (UX-141). */
export const HelpPage: React.FC<{
  role: OrganisationRole;
  restricted: boolean;
  /** A page name from the ? button, or one topic. */
  topic?: string;
  onOpen: (topic?: string) => void;
  onGo: (route: WorkspaceRoute) => void;
  guideDisabled: boolean;
  onRestartGuide: () => void;
  /** Asks AI & Search the words that found no topic. Missing while offline. */
  onAsk?: (question: string) => void;
}> = ({ role, restricted, topic, onOpen, onGo, guideDisabled, onRestartGuide, onAsk }) => {
  const [query, setQuery] = useState('');
  useProvideHeaderSearch({ label: 'Search Help', testId: 'help-search', value: query, onChange: setQuery });
  const needle = query.trim().toLowerCase();
  const all = [...HELP_TOPICS, ...(restricted ? [] : shortcutTopics())].filter((t) => !t.roles || t.roles.includes(role));
  const page = topic && PAGE_NAMES[topic] ? topic : null;
  const single = topic && !page ? all.find((t) => t.id === topic) : undefined;
  const shown = needle ? all.filter((t) => needle.split(/\s+/).every((word) => `${t.title} ${t.summary} ${t.category}`.toLowerCase().includes(word)))
    : page ? all.filter((t) => t.pages?.includes(page)) : all;
  /** One subject at a time, so the page is a short list and not every topic there is. */
  const [category, setCategory] = useState<HelpCategory>(single?.category ?? 'Start here');
  const [open, setOpen] = useState<string[]>(single ? [single.id] : []);
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!single) return;
    setCategory(single.category);
    setOpen((prev) => (prev.includes(single.id) ? prev : [...prev, single.id]));
    const show = window.setTimeout(() => root.current?.querySelector(`[data-topic="${single.id}"]`)?.scrollIntoView({ block: 'center' }), 60);
    return () => window.clearTimeout(show);
  }, [single?.id]);

  const list = (topics: HelpTopic[]) => (
    <Collapse size="small" activeKey={open} onChange={(keys) => setOpen([keys].flat().map(String))} items={topics.map((t) => ({
      key: t.id,
      label: <span data-topic={t.id}>{t.title}</span>,
      children: (
        <>
          <p style={{ margin: 0 }}>{t.summary}</p>
          {t.targetRoute && t.targetLabel ? <Button style={{ marginTop: 8 }} onClick={() => onGo(t.targetRoute!)}>{t.targetLabel}</Button> : null}
        </>
      )
    }))} />
  );

  return (
    <section ref={root} className="cw-settings-page" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
      <PageHead title={page && !needle ? `Help for ${PAGE_NAMES[page]}` : 'Help & Guides'} note="Short answers, by subject. Search them above."
        tools={<>
          {page ? <Button onClick={() => onOpen()}>All topics</Button> : null}
          {/* Not shown while it cannot work, so nobody meets a button that is off without a reason. */}
          {guideDisabled ? null : <Button data-testid="help-restart-guide" onClick={onRestartGuide}>Restart the guide</Button>}
        </>} />
      {shown.length === 0 ? (
        <EmptyState title="No topic matches" description={onAsk ? 'Try another word, or ask AI & Search. It knows how Creative Work OS works.' : 'Try another word, or look through all topics.'} action={(
          <span style={{ display: 'inline-flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
            {onAsk && needle ? <Button variant="primary" data-testid="help-ask" onClick={() => onAsk(query.trim())}>Ask AI & Search</Button> : null}
            <Button onClick={() => { setQuery(''); onOpen(); }}>All topics</Button>
          </span>
        )} />
      ) : needle ? <><p role="status" className="cw-note">{shown.length === 1 ? '1 topic' : `${shown.length} topics`} found</p>{list(shown)}</> : page ? list(shown) : (
        <>
          <div role="group" aria-label="Subjects" className="cw-help-subjects">
            {HELP_CATEGORIES.filter((one) => all.some((t) => t.category === one)).map((one) => (
              <button key={one} type="button" aria-pressed={one === category} onClick={() => setCategory(one)}>{one}</button>
            ))}
          </div>
          <section aria-label={category}>{list(all.filter((t) => t.category === category))}</section>
        </>
      )}
    </section>
  );
};
