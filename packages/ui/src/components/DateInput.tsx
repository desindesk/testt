import React from 'react';
import dayjs from 'dayjs';
import { DatePicker, TimePicker, type DatePickerProps } from 'antd';

type Shared = { value: string | null; disabled?: boolean; required?: boolean; id?: string; 'aria-label'?: string; style?: React.CSSProperties };

/** A day, kept as `YYYY-MM-DD` and shown as `22 Dec 2026` (UX-150). It never passes through UTC, so the day cannot shift. */
export const DateInput: React.FC<Shared & { onChange: (next: string | null) => void } & Pick<DatePickerProps, 'allowClear' | 'size' | 'placeholder'>> = ({ value, onChange, required, style, ...rest }) => (
  <DatePicker {...rest} format={['D MMM YYYY', 'YYYY-MM-DD', 'D/M/YYYY']} allowClear={rest.allowClear ?? !required} placeholder={rest.placeholder ?? 'Select date'}
    value={value ? dayjs(value) : null} onChange={(next) => onChange(next ? next.format('YYYY-MM-DD') : null)} style={{ width: '100%', ...style }} />
);

/** A time on the clock, `HH:mm`. */
export const TimeInput: React.FC<Shared & { onChange: (next: string) => void }> = ({ value, onChange, required, style, ...rest }) => (
  // A complete time counts as soon as it is typed. Ant Design waits until the field is left, so Save beside it stayed off.
  <span style={{ display: 'contents' }} onInput={(event) => { const typed = (event.target as HTMLInputElement).value; if (/^([01]\d|2[0-3]):[0-5]\d$/.test(typed)) onChange(typed); }}>
    <TimePicker {...rest} format="HH:mm" minuteStep={5} needConfirm={false} allowClear={!required} placeholder="Select time"
      value={value ? dayjs(`2000-01-01T${value}`) : null} onChange={(next) => onChange(next ? next.format('HH:mm') : '')} style={{ width: '100%', ...style }} />
  </span>
);
