import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

describe('Attached records, questions by word, and pinned conversations', () => {
  let app: INestApplication, db: DatabaseService, prompt = '';
  const auth = new TestHmacIdentityAdapter('ask-attachments-secret-min-32-chars!!');
  type Actor = { headers: Record<string, string>; accountId: string; membershipId: string };
  let owner: Actor, member: Actor, orgId = '';

  const call = async (actor: Actor, method: string, url: string, body?: unknown) => {
    const res = await invokeNestHttp(app, url, { method, headers: actor.headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, json: (await res.json()) as Record<string, never> & Record<string, unknown> };
  };
  const person = async (name: string, role?: 'member'): Promise<Actor> => {
    const accountId = crypto.randomUUID(), email = `${name}@attach.test`;
    await db.query('INSERT INTO accounts (id, canonical_email, email_verified_at, display_name) VALUES ($1, $2, now(), $3)', [accountId, email, name]);
    await db.query(`INSERT INTO auth_identities (account_id, issuer, provider_subject) VALUES ($1, 'auth0', $2)`, [accountId, name]);
    const membershipId = role ? (await db.query<{ id: string }>(`INSERT INTO memberships (org_id, account_id, role, state, activation_generation) VALUES ($1, $2, $3, 'active', 1) RETURNING id`, [orgId, accountId, role])).rows[0]!.id : '';
    return { accountId, membershipId, headers: { Authorization: `Bearer ${auth.signToken({ issuer: 'auth0', providerSubject: name, email, emailVerified: true })}`, 'Content-Type': 'application/json' } };
  };
  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({
      identityAdapter: auth, databaseService: db,
      openAiOptions: { apiKey: 'test-key', fetchImpl: (async (_url: unknown, init: RequestInit) => { prompt = String(init.body); return new Response(JSON.stringify({ output_text: 'Answer' }), { status: 200 }); }) as unknown as typeof fetch }
    });
    await app.init();
    owner = await person('owner');
    orgId = (await call(owner, 'POST', '/v1/orgs', { displayName: 'Attach Studio' })).json.orgId as string;
    owner.membershipId = (await db.query<{ id: string }>('SELECT id FROM memberships WHERE account_id = $1', [owner.accountId])).rows[0]!.id;
    member = await person('member', 'member');
  });
  afterAll(() => app.close());

  it('reads what is attached with the access of the person who asks, and refuses the rest', async () => {
    const projectId = (await call(owner, 'POST', '/v1/projects', { name: 'Courtyard House', idempotencyKey: crypto.randomUUID() })).json.projectId as string;
    const note = (await call(owner, 'POST', `/v1/projects/${projectId}/notes`, { title: 'Stone', content: '<p>Granite from Hampi, not marble.</p>' })).json.id as string;
    await db.query(`INSERT INTO reminders (org_id, owner_account_id, owner_membership_id, description, scheduled_at) VALUES ($1, $2, $3, 'Call the quarry', now())`, [orgId, owner.accountId, owner.membershipId]);
    const reminder = (await db.query<{ id: string }>('SELECT id FROM reminders')).rows[0]!.id;
    const attached = [{ kind: 'project_note', id: note }, { kind: 'reminder', id: reminder }, { kind: 'project', id: projectId }];

    prompt = '';
    const answer = await call(owner, 'POST', '/v1/search/ask', { query: 'What was chosen?', attached });
    expect(answer.json.answer).toBe('Answer');
    expect(prompt).toContain('Granite from Hampi, not marble.');
    expect(prompt).toContain('Call the quarry');
    expect((answer.json.evidence as Array<{ sourceRecordId: string }>).slice(0, 3).map((item) => item.sourceRecordId)).toEqual([note, reminder, projectId]);

    // Someone without access gets no answer, and nothing reaches the AI service.
    for (const one of attached) {
      prompt = '';
      const refused = await call(member, 'POST', '/v1/search/ask', { query: 'What was chosen?', attached: [one] });
      expect(refused.status).toBe(404);
      expect(JSON.stringify(refused.json)).not.toMatch(/Stone|Granite|quarry|Courtyard/);
      expect(prompt).toBe('');
    }
    const names = async (actor: Actor) => JSON.stringify((await call(actor, 'POST', '/v1/search/attachable', { query: '' })).json);
    expect(await names(owner)).toMatch(/Courtyard House.*Call the quarry|Call the quarry.*Courtyard House/s);
    expect(await names(member)).not.toMatch(/Courtyard|Stone|quarry/);

    // A question is a sentence. It still finds the records its words stand in.
    prompt = '';
    await call(owner, 'POST', '/v1/search/ask', { query: 'Where does the granite come from?' });
    expect(prompt).toContain('Stone');
  });

  it('keeps a pin with its conversation, for its owner only, and does not make an old one recent', async () => {
    const [first, second] = [crypto.randomUUID(), crypto.randomUUID()];
    const turn = (query: string) => ({ id: crypto.randomUUID(), query, evidence: [] });
    const one = { scopeKey: 'workspace', title: 'First', turns: [turn('one')] };
    await call(owner, 'PUT', `/v1/search/conversations/${first}`, one);
    await call(owner, 'PUT', `/v1/search/conversations/${second}`, { scopeKey: 'workspace', title: 'Second', turns: [turn('two')] });
    type List = Array<{ id: string; title: string; pinned: boolean; updatedAt: string }>;
    const list = async (actor: Actor) => (await call(actor, 'GET', '/v1/search/conversations')).json.conversations as unknown as List;
    const before = (await list(owner)).find((item) => item.id === first)!;
    expect(before.pinned).toBe(false);
    await call(owner, 'PUT', `/v1/search/conversations/${first}`, { ...one, title: 'Renamed', pinned: true });
    const after = await list(owner);
    expect(after[0]).toMatchObject({ id: first, title: 'Renamed', pinned: true, updatedAt: before.updatedAt });
    expect(await list(member)).toEqual([]);
    expect((await call(member, 'PUT', `/v1/search/conversations/${first}`, one)).status).toBe(404);
  });
});
