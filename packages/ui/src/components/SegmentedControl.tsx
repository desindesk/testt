import type { CSSProperties, ReactNode } from 'react';

export interface SegmentedOption<T extends string = string> {
  id: T;
  label: ReactNode;
  testId?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export interface SegmentedControlProps<T extends string = string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  mode?: 'tablist' | 'group';
  size?: 'sm' | 'md';
  testId?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * Shared segmented control built on Equilibrium Enhanced Indigo selection tokens.
 */
export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  mode = 'tablist',
  size = 'md',
  testId,
  className,
  style,
}: SegmentedControlProps<T>) {
  const isTablist = mode === 'tablist';
  const btnClass = size === 'sm' ? 'cw-segmented-btn cw-segmented-btn--sm' : 'cw-segmented-btn';

  return (
    <div
      role={isTablist ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      data-testid={testId}
      className={className ? `cw-segmented ${className}` : 'cw-segmented'}
      style={style}
    >
      {options.map((opt) => {
        const selected = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role={isTablist ? 'tab' : undefined}
            aria-selected={isTablist ? selected : undefined}
            aria-pressed={!isTablist ? selected : undefined}
            aria-label={opt.ariaLabel}
            data-testid={opt.testId}
            disabled={opt.disabled}
            className={btnClass}
            onClick={() => onChange(opt.id)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
