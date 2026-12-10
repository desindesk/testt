import React, { useState } from 'react';
import { Button } from '../components/Button';
import { SearchIcon } from '../components/Icons';

export interface AskSearchComposerProps {
  variant: 'home' | 'bottom' | 'dashboard';
  placeholder?: string;
  recentThreadTitle?: string | null;
  onResumeRecent?: () => void;
  onSubmitQuery: (query: string) => void;
}

export const AskSearchComposer: React.FC<AskSearchComposerProps> = ({
  variant,
  placeholder,
  recentThreadTitle,
  onResumeRecent,
  onSubmitQuery
}) => {
  const [value, setValue] = useState('');
  const [engaged, setEngaged] = useState(false);
  const resolvedPlaceholder =
    placeholder ??
    (variant === 'dashboard'
      ? 'Ask or search this Project…'
      : 'Ask anything or search your workspace...');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    onSubmitQuery(trimmed);
    setValue('');
    setEngaged(false);
  };

  if (variant === 'home') {
    return (
      <div
        style={{ width: '100%', maxWidth: '680px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '8px' }}
        onFocus={() => setEngaged(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setEngaged(false);
          }
        }}
      >
        <form
          onSubmit={handleSubmit}
          role="search"
          aria-label="Ask or search workspace"
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '10px 14px',
            background: 'var(--cw-bg-surface)',
            border: '1px solid var(--cw-border-strong)',
            borderRadius: 'var(--cw-radius-lg)',
            boxShadow: 'var(--cw-shadow-md)'
          }}
        >
          <SearchIcon size={18} />
          <input
            type="search"
            maxLength={400}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={resolvedPlaceholder}
            aria-label={resolvedPlaceholder}
            style={{
              flex: 1,
              border: 'none',
              background: 'transparent',
              color: 'var(--cw-text-primary)',
              font: 'inherit',
              fontSize: '15px',
              outline: 'none'
            }}
          />
          <Button type="submit" variant="primary" size="sm">
            Ask / Search
          </Button>
        </form>
        {engaged && recentThreadTitle && onResumeRecent ? (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <Button
              variant="ghost"
              size="sm"
              data-testid="home-resume-conversation-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setEngaged(false);
                onResumeRecent();
              }}
            >
              Resume conversation: {recentThreadTitle}
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  if (variant === 'dashboard') {
    return (
      <form
        onSubmit={handleSubmit}
        role="search"
        aria-label="Ask or search this Project"
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '10px 14px',
          background: 'var(--cw-bg-surface)',
          border: '1px solid var(--cw-border-strong)',
          borderRadius: 'var(--cw-radius-lg)',
          boxShadow: 'var(--cw-shadow-sm)'
        }}
      >
        <SearchIcon size={18} />
        <input
          type="search"
          maxLength={400}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={resolvedPlaceholder}
          aria-label={resolvedPlaceholder}
          style={{
            flex: 1,
            border: 'none',
            background: 'transparent',
            color: 'var(--cw-text-primary)',
            font: 'inherit',
            fontSize: '15px',
            outline: 'none'
          }}
        />
        <Button type="submit" variant="primary" size="sm">
          Ask / Search
        </Button>
      </form>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      role="search"
      aria-label="Ask or search workspace"
      className="cw-bottom-composer-bar"
      style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
    >
      <SearchIcon size={16} />
      <input
        type="search"
          maxLength={400}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={resolvedPlaceholder}
        aria-label={resolvedPlaceholder}
        style={{
          flex: 1,
          border: 'none',
          background: 'transparent',
          color: 'var(--cw-text-primary)',
          font: 'inherit',
          outline: 'none'
        }}
      />
      <Button type="submit" variant="secondary" size="sm">
        Ask / Search
      </Button>
    </form>
  );
};
