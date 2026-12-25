import React from 'react';
import { Select } from 'antd';

/** The made-up people of a populated demo. Only that demo's own server ever sends them. */
export interface DemoPeople { password: string; people: Array<{ email: string; name: string; role: string; studio: string }> }

const ROLE: Record<string, string> = { owner: 'Owner', admin: 'Admin' };

/** One choice signs in as that person. It stands in place of the other ways, which would lead nowhere in the demo. */
export const DemoPeoplePicker: React.FC<{ demo: DemoPeople; disabled: boolean; onChoose: (email: string, password: string) => void }> = ({ demo, disabled, onChoose }) => (
  <div className="cw-auth-field">
    <div className="cw-auth-label"><label htmlFor="cw-auth-person">Who are you?</label></div>
    <Select id="cw-auth-person" aria-label="Who are you?" data-testid="demo-people" showSearch optionFilterProp="label" placeholder="Choose a person to sign in" disabled={disabled} value={null}
      options={[...new Set(demo.people.map((p) => p.studio))].map((studio) => ({
        label: studio, options: demo.people.filter((p) => p.studio === studio).map((p) => ({ value: p.email, label: ROLE[p.role] ? `${p.name} · ${ROLE[p.role]}` : p.name }))
      }))}
      onChange={(email: string | null) => { if (email) onChoose(email, demo.password); }} />
  </div>
);
