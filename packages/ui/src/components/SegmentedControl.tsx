import type { CSSProperties, ReactNode } from 'react';
import { Segmented } from 'antd';
import type { AboutId } from '../shell/AboutCard';
import { Tabs } from './StructureAndForms';

export interface SegmentedOption<T extends string = string> {
  id: T;
  label: ReactNode;
  testId?: string;
  disabled?: boolean;
  ariaLabel?: string;
  /** For a tab: its icon, and a card on hover. */
  about?: AboutId;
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
 * Switches between views (`tablist`, official Ant Design Tabs) or picks one value (`group`, official Ant Design
 * Segmented, a labelled radio group).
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
  style
}: SegmentedControlProps<T>) {
  if (mode === 'tablist') {
    return (
      <Tabs
        items={options}
        activeId={value}
        onSelect={(id) => onChange(id as T)}
        ariaLabel={ariaLabel}
        size={size === 'sm' ? 'small' : 'middle'}
        testId={testId}
        className={className}
        style={style}
      />
    );
  }
  return (
    <Segmented<T>
      aria-label={ariaLabel}
      data-testid={testId}
      className={className}
      style={style}
      size={size === 'sm' ? 'small' : 'middle'}
      value={value}
      onChange={(next) => onChange(next)}
      options={options.map((opt) => ({
        value: opt.id,
        disabled: opt.disabled,
        label:
          opt.testId || opt.ariaLabel ? (
            <span data-testid={opt.testId} aria-label={opt.ariaLabel}>
              {opt.label}
            </span>
          ) : (
            opt.label
          )
      }))}
    />
  );
}
