import React from 'react';
import dayjs from 'dayjs';
import { DatePicker, InputNumber, Select } from 'antd';
import type { RecurrenceRule } from '@cwos/domain';
import { Field } from '../tasks/TaskParts';

type Base = 'daily' | 'weekly' | 'monthly' | 'yearly';
const PATTERNS = [
  { value: 'never', label: 'Never' }, { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }, { value: 'custom', label: 'Custom' }
];
const UNITS: Array<{ value: Base; label: string }> = [
  { value: 'daily', label: 'days' }, { value: 'weekly', label: 'weeks' }, { value: 'monthly', label: 'months' }, { value: 'yearly', label: 'years' }
];
const DAYS = [['Monday', 1], ['Tuesday', 2], ['Wednesday', 3], ['Thursday', 4], ['Friday', 5], ['Saturday', 6], ['Sunday', 0]].map(([label, value]) => ({ label: label as string, value: value as number }));

/** Repeat: Never, Daily, Weekly, Monthly, Yearly or Custom, and when it ends (UX §25.4). `startDate` is the first date. */
export const RepeatFields: React.FC<{ value: RecurrenceRule | null; startDate: string; onChange: (rule: RecurrenceRule | null) => void }> = ({ value, startDate, onChange }) => {
  const rule = value && value.frequency !== 'never' ? value : null;
  const base: Base = !rule || rule.frequency === 'custom' ? 'weekly' : (rule.frequency as Base);
  const [customOpen, setCustomOpen] = React.useState(false);
  const custom = Boolean(rule && (customOpen || rule.interval > 1 || rule.byWeekday?.length || rule.frequency === 'custom'));
  const change = (patch: Partial<RecurrenceRule>) => onChange({ ...(rule ?? { frequency: base, interval: 1, endKind: 'never' }), ...patch });
  return (
    <>
      <Field label="Repeat">
        <Select aria-label="Repeat" value={!rule ? 'never' : custom ? 'custom' : base} options={PATTERNS}
          onChange={(next: string) => {
            setCustomOpen(next === 'custom');
            if (next === 'never') onChange(null);
            else if (next === 'custom') change({ frequency: base, byWeekday: base === 'weekly' ? [dayjs(startDate).day()] : undefined });
            else change({ frequency: next as Base, interval: 1, byWeekday: undefined });
          }} />
      </Field>
      {rule && custom ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'end' }}>
          <Field label="Every">
            <InputNumber aria-label="Repeat every" min={1} max={365} value={rule.interval} onChange={(next) => change({ interval: next ?? 1 })} style={{ width: '80px' }} />
          </Field>
          <Select aria-label="Repeat unit" value={base} options={UNITS} style={{ minWidth: 110 }}
            onChange={(next: Base) => change({ frequency: next, byWeekday: next === 'weekly' ? [dayjs(startDate).day()] : undefined })} />
          {base === 'weekly' ? (
            <Select mode="multiple" aria-label="Repeat on" value={rule.byWeekday ?? []} options={DAYS} style={{ flex: '1 1 180px', minWidth: 0 }}
              onChange={(next: number[]) => change({ byWeekday: next.length ? next : [dayjs(startDate).day()] })} />
          ) : null}
        </div>
      ) : null}
      {rule ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'end' }}>
          <Field label="Ends">
            <Select aria-label="Repeat ends" value={rule.endKind} style={{ minWidth: 130 }}
              options={[{ value: 'never', label: 'Never' }, { value: 'until', label: 'On a date' }, { value: 'count', label: 'After' }]}
              onChange={(next: RecurrenceRule['endKind']) => change({
                endKind: next, count: next === 'count' ? 10 : null, untilDate: next === 'until' ? dayjs(startDate).add(3, 'month').format('YYYY-MM-DD') : null
              })} />
          </Field>
          {rule.endKind === 'until' ? (
            <DatePicker aria-label="Last date" allowClear={false} format="D MMM YYYY" value={dayjs(rule.untilDate)} minDate={dayjs(startDate)}
              onChange={(next) => next && change({ untilDate: next.format('YYYY-MM-DD') })} />
          ) : rule.endKind === 'count' ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <InputNumber aria-label="Number of times" min={1} max={500} value={rule.count ?? 10} onChange={(next) => change({ count: next ?? 1 })} style={{ width: '80px' }} /> times
            </span>
          ) : null}
        </div>
      ) : null}
    </>
  );
};
