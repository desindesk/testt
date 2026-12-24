import React, { useEffect, useState } from 'react';
import { Select } from 'antd';

export interface PersonChoice { membershipId: string; displayName: string }

/** Whom a reminder is for. Only people who can open the record already, because a reminder never opens it for anyone. */
export const RemindWhom: React.FC<{ load: () => Promise<PersonChoice[]>; value: string[]; onChange: (next: string[]) => void }> = ({ load, value, onChange }) => {
  const [people, setPeople] = useState<PersonChoice[]>([]);
  useEffect(() => {
    let current = true;
    load().then((found) => { if (current) setPeople(found); }, () => undefined);
    return () => { current = false; };
  }, []);
  // Nobody else can be reminded, so there is nothing to choose.
  if (!people.length) return null;
  return (
    <Select mode="multiple" aria-label="Who is reminded" value={value} optionFilterProp="label" maxTagCount="responsive" style={{ width: '100%', minWidth: 170 }}
      options={[{ value: 'me', label: 'Me' }, ...people.map((p) => ({ value: p.membershipId, label: p.displayName }))]}
      onChange={(next: string[]) => onChange(next.length ? next : ['me'])} />
  );
};

/** “For Mira” on a reminder someone set for another person, “Set by Asha” on one they got. */
export const reminderPeople = (r: { forName?: string | null; setByName?: string | null }) => (r.forName ? ` · For ${r.forName}` : r.setByName ? ` · Set by ${r.setByName}` : '');
