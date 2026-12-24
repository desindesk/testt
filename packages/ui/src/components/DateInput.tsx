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
  <TimePicker {...rest} format="HH:mm" minuteStep={5} needConfirm={false} allowClear={!required} placeholder="Select time"
    value={value ? dayjs(`2000-01-01T${value}`) : null} onChange={(next) => onChange(next ? next.format('HH:mm') : '')} style={{ width: '100%', ...style }} />
);
