import { describe, expect, it } from 'vitest';
import { readDirectRequest } from '@cwos/domain';

const read = (query: string) => readDirectRequest(query, '2026-12-24'); // a Thursday

describe('Requests handled without a search', () => {
  it('reads a clear reminder and leaves what is unclear for the person', () => {
    expect(read('Remind me to call the client tomorrow at 5pm')).toEqual({ kind: 'reminder', description: 'call the client', localDate: '2026-12-25', localTime: '17:00' });
    expect(read('remind me about the pour on Thursday at 09:15.')).toEqual({ kind: 'reminder', description: 'the pour', localDate: '2026-12-31', localTime: '09:15' });
    expect(read('Remind me to renew insurance on 3 January at 12am')).toEqual({ kind: 'reminder', description: 'renew insurance', localDate: '2027-01-03', localTime: '00:00' });
    // 5 in the morning or in the evening is not known, and 31 February does not exist.
    expect(read('Remind me to order glass today at 5')).toMatchObject({ localDate: '2026-12-24', localTime: null });
    expect(read('Remind me to check on 31 February')).toMatchObject({ localDate: null, description: 'check on 31 February' });
  });
  it('knows the overviews and a named Project, and treats everything else as a search', () => {
    expect(read('Brief Me')).toEqual({ kind: 'overview', overview: 'brief' });
    expect(read('What needs attention?')).toEqual({ kind: 'overview', overview: 'attention' });
    expect(read('Create a project called "Harbour Tower"')).toEqual({ kind: 'new_project', name: 'Harbour Tower' });
    for (const query of ['Harbour Tower', 'project notes', 'remind me', 'brief']) expect(read(query)).toBeNull();
  });
});
