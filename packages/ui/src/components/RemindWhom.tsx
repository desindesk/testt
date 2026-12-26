import React, { useEffect, useState } from 'react';
import { Select } from 'antd';

export interface PersonChoice { membershipId: string; displayName: string }
/** A person, or a Team that stands for the people in it now who can open the record. */
export type WhomChoice = PersonChoice & { stands?: string[] };

/** The person who asks is “me”. A Team is offered when somebody else is in it. */
export function whomChoices(members: PersonChoice[], teams: Array<{ teamId: string; name: string; membershipIds?: string[] }>): WhomChoice[] {
  const others = new Set(members.map((m) => m.membershipId));
  return [...members, ...teams.flatMap(({ teamId, name, membershipIds = [] }) => (membershipIds.some((id) => others.has(id))
    ? [{ membershipId: `team:${teamId}`, displayName: `${name} (Team)`, stands: membershipIds.map((id) => (others.has(id) ? id : 'me')) }] : []))];
}

/** Whom a reminder is for. Only people who can open the record already, because a reminder never opens it for anyone. */
export const RemindWhom: React.FC<{ load: () => Promise<WhomChoice[]>; value: string[]; onChange: (next: string[]) => void }> = ({ load, value, onChange }) => {
  const [people, setPeople] = useState<WhomChoice[]>([]);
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
      onChange={(next: string[]) => onChange(next.length ? [...new Set(next.flatMap((id) => people.find((p) => p.membershipId === id)?.stands ?? [id]))] : ['me'])} />
  );
};

/** “For Mira” on a reminder someone set for another person, “Set by Asha” on one they got. */
export const reminderPeople = (r: { forName?: string | null; setByName?: string | null }) => (r.forName ? ` · For ${r.forName}` : r.setByName ? ` · Set by ${r.setByName}` : '');
