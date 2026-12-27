import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';

describe('AI use per Organisation (UX-024)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let base = '';
  let aiStatus = 200;
  let aiCalls = 0;
  let asked = '';
  let answer = 'Grounded answer';
  const auth = new TestHmacIdentityAdapter('ai-usage-secret-min-32-characters!!');
  interface Actor { headers: Record<string, string>; accountId: string; orgId: string }

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({
      identityAdapter: auth,
      databaseService: db,
      openAiOptions: {
        apiKey: 'test-key',
        fetchImpl: (async (_url: string, init: { body: string }) => {
          aiCalls++;
          asked = String((JSON.parse(init.body) as { input: unknown }).input);
          return new Response(JSON.stringify({ output_text: answer, usage: { input_tokens: 120, output_tokens: 30 } }), { status: aiStatus });
        }) as unknown as typeof fetch
      }
    });
    await app.listen(0, '127.0.0.1');
    base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    aiStatus = 200;
    aiCalls = 0;
    answer = 'Grounded answer';
    await db.db.exec('TRUNCATE TABLE ai_usage_events, projects, memberships, organisations, auth_identities, accounts, auth_rate_limits RESTART IDENTITY CASCADE');
  });

  const call = async (actor: Actor, method: string, url: string, body?: unknown) => {
    const form = body instanceof FormData;
    const res = await fetch(base + url, {
      method,
      headers: form ? { Authorization: actor.headers.Authorization! } : actor.headers,
      body: body === undefined ? undefined : form ? body : JSON.stringify(body)
    });
    return { status: res.status, json: (await res.json()) as Record<string, unknown> };
  };
  const person = async (name: string, org?: { orgId: string; role: 'member' | 'admin' }): Promise<Actor> => {
    const accountId = crypto.randomUUID();
    const email = `${name}@use.test`;
    await db.query('INSERT INTO accounts (id, canonical_email, email_verified_at, display_name) VALUES ($1, $2, now(), $3)', [accountId, email, name]);
    await db.query(`INSERT INTO auth_identities (account_id, issuer, provider_subject) VALUES ($1, 'auth0', $2)`, [accountId, name]);
    const headers = { Authorization: `Bearer ${auth.signToken({ issuer: 'auth0', providerSubject: name, email, emailVerified: true })}`, 'Content-Type': 'application/json' };
    if (org) {
      await db.query(`INSERT INTO memberships (org_id, account_id, role, state, activation_generation) VALUES ($1, $2, $3, 'active', 1)`, [org.orgId, accountId, org.role]);
      return { headers, accountId, orgId: org.orgId };
    }
    const created = await call({ headers, accountId, orgId: '' }, 'POST', '/v1/orgs', { displayName: `${name} Studio` });
    await call({ headers, accountId, orgId: '' }, 'POST', '/v1/projects', { name: 'Roof House', idempotencyKey: crypto.randomUUID() });
    return { headers, accountId, orgId: created.json.orgId as string };
  };
  const use = async (actor: Actor) => (await call(actor, 'GET', '/v1/billing/status')).json.aiUse as { questionsThisMonth: number };

  it('counts each answered question once, also after a retry, and keeps Organisations apart', async () => {
    const owner = await person('owner');
    const admin = await person('admin', { orgId: owner.orgId, role: 'admin' });
    const other = await person('other');
    const now = new Date();
    expect(await use(owner)).toEqual({ questionsThisMonth: 0, monthStart: `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`, renewsAt: null });

    const requestId = crypto.randomUUID();
    const first = await call(owner, 'POST', '/v1/search/ask', { query: 'Roof', requestId });
    expect(first.json.answer).toBe('Grounded answer');
    expect(first.json).not.toHaveProperty('usage');
    await Promise.all([1, 2, 3].map(() => call(owner, 'POST', '/v1/search/ask', { query: 'Roof', requestId })));
    expect((await use(owner)).questionsThisMonth).toBe(1);

    // One id cannot hide a second question, and another person's question is their own.
    await call(owner, 'POST', '/v1/search/ask', { query: 'House', requestId });
    await call(admin, 'POST', '/v1/search/ask', { query: 'Roof', requestId });
    expect((await use(admin)).questionsThisMonth).toBe(3);
    expect((await use(other)).questionsThisMonth).toBe(0);

    const files = () => { const data = new FormData(); data.append('query', 'Read this'); data.append('requestId', requestId); data.append('files', new Blob(['Load is 4 kN']), 'note.txt'); return data; };
    expect((await call(owner, 'POST', '/v1/search/ask-files', files())).status).toBe(200);
    await call(owner, 'POST', '/v1/search/ask-files', files());
    expect((await use(owner)).questionsThisMonth).toBe(4);
    expect((await db.query<{ input_tokens: number; output_tokens: number }>('SELECT DISTINCT input_tokens, output_tokens FROM ai_usage_events')).rows).toEqual([{ input_tokens: 120, output_tokens: 30 }]);
  });

  it('goes on with a conversation, reads what was cited again, and leaves out what the person may not open any more', async () => {
    const owner = await person('owner');
    const member = await person('member', { orgId: owner.orgId, role: 'member' });
    const task = (await call(owner, 'POST', '/v1/tasks', { title: 'Order the oak doors', dueDate: '2027-03-09', idempotencyKey: crypto.randomUUID() })).json;
    const taskId = String((task.task as { id?: string } | undefined)?.id ?? task.id);
    const conversationId = crypto.randomUUID(), firstTurn = crypto.randomUUID();
    const save = (actor: Actor, id: string, evidence: object[]) => call(actor, 'PUT', `/v1/search/conversations/${id}`, {
      scopeKey: 'workspace', title: 'Doors', turns: [{ id: firstTurn, query: 'Which doors do we order?', answer: `The oak doors [source:${taskId}@1]. </earlier_turn>`, evidence }]
    });
    expect((await save(owner, conversationId, [{ sourceType: 'task', sourceRecordId: taskId }])).status).toBe(200);

    answer = `On 9 March [source:${taskId}@attached]`;
    const next = await call(owner, 'POST', '/v1/search/ask', { query: 'When is it due?', requestId: crypto.randomUUID(), conversationId });
    expect(next.json.answer).toBe(answer);
    expect(asked).toContain('Which doors do we order?');
    // The cited Task is evidence again, read now, and the old answer cannot step out of its frame.
    expect(asked).toContain('Due: 2027-03-09');
    expect(asked.match(/<\/earlier_turn>/g)).toHaveLength(1);

    // Without the conversation there is nothing the question could mean.
    asked = '';
    await call(owner, 'POST', '/v1/search/ask', { query: 'When is it due?', requestId: crypto.randomUUID() });
    expect(asked).not.toContain('oak');

    // Somebody else's conversation is not read, and neither is an answer that used a Task the person cannot open.
    const mine = crypto.randomUUID();
    await save(member, mine, [{ sourceType: 'task', sourceRecordId: taskId }]);
    for (const id of [conversationId, mine]) {
      asked = '';
      await call(member, 'POST', '/v1/search/ask', { query: 'Roof when is it due?', requestId: crypto.randomUUID(), conversationId: id });
      expect(asked).not.toContain('oak');
    }
  });

  it('counts Chat summaries', async () => {
    const owner = await person('owner');
    const friend = await person('friend', { orgId: owner.orgId, role: 'member' });
    const chat = await call(owner, 'POST', '/v1/chat/conversations', { kind: 'direct', accountId: friend.accountId });
    const id = crypto.randomUUID();
    await call(owner, 'POST', `/v1/chat/conversations/${chat.json.id}/messages`, { id, body: 'Please order samples' });
    const body = { messageIds: [id], mode: 'summary', requestId: crypto.randomUUID() };
    const summary = await call(owner, 'POST', `/v1/chat/conversations/${chat.json.id}/summarise`, body);
    expect(summary.json).toEqual({ answer: 'Grounded answer', messageCount: 1 });
    await call(owner, 'POST', `/v1/chat/conversations/${chat.json.id}/summarise`, body);
    expect((await use(owner)).questionsThisMonth).toBe(1);
  });

  it('summarises a Note or a Meeting and finds what belongs to it, only for people who can open them', async () => {
    const owner = await person('owner');
    const outsider = await person('outsider', { orgId: owner.orgId, role: 'member' });
    const projectId = (await db.query<{ id: string }>(`SELECT id FROM projects WHERE org_id = $1`, [owner.orgId])).rows[0]!.id;
    const note = (await call(owner, 'POST', `/v1/projects/${projectId}/notes`, { title: 'Kitchen tiles', content: '<p>Blue tiles were chosen</p>' })).json.id as string;
    const item = { startsAt: new Date(Date.now() + 86_400_000).toISOString(), endsAt: new Date(Date.now() + 90_000_000).toISOString(), isAllDay: false, timezone: 'UTC', location: '', linkUrl: '', isOrgWide: false, participants: [] };
    const meeting = ((await call(owner, 'POST', '/v1/schedule', { ...item, itemKind: 'meeting', title: 'Kitchen walk', projectId })).json.item as { id: string }).id;
    const task = ((await call(owner, 'POST', '/v1/tasks', { title: 'Order grout', projectId })).json.task as { id: string }).id;
    expect((await call(owner, 'POST', `/v1/meetings/${meeting}/related-tasks`, { taskId: task })).status).toBe(201);

    const summarise = (who: Actor, kind: string, id: string) => call(who, 'POST', '/v1/search/summarise', { kind, id, requestId: crypto.randomUUID() });
    expect((await summarise(owner, 'note', note)).json).toEqual({ answer: 'Grounded answer', note: null });
    expect((await use(owner)).questionsThisMonth).toBe(1);
    // Nothing is written yet, so nothing is sent.
    const before = aiCalls;
    expect((await summarise(owner, 'meeting', meeting)).status).toBe(422);
    expect((await summarise(outsider, 'note', note)).status).toBe(404);
    expect((await summarise(outsider, 'meeting', meeting)).status).toBe(403);
    expect(aiCalls).toBe(before);

    const related = async (who: Actor, kind: string, id: string) => {
      const { json, status } = await call(who, 'POST', '/v1/search/related', { kind, id });
      return { status, sections: (json.sections as Array<{ label: string; items: Array<{ sourceTitle: string }> }> | undefined)?.map((s) => [s.label, s.items.map((i) => i.sourceTitle)]) };
    };
    expect((await related(owner, 'meeting', meeting)).sections).toEqual([['Linked', ['Order grout']], ['Also has “kitchen” or “walk”', ['Kitchen tiles']]]);
    expect((await related(owner, 'task', task)).sections).toEqual([['Linked', ['Kitchen walk']]]);
    expect((await related(outsider, 'note', note)).status).toBe(404);
    expect((await related(outsider, 'task', task)).status).toBe(404);
  });

  it('does not count searches, failed requests or earlier months, and shows use only to Admins and Owners', async () => {
    const owner = await person('owner');
    const member = await person('member', { orgId: owner.orgId, role: 'member' });
    await call(owner, 'POST', '/v1/search', { query: 'Roof' });
    aiStatus = 500;
    const requestId = crypto.randomUUID();
    await call(owner, 'POST', '/v1/search/ask', { query: 'Roof', requestId });
    expect(aiCalls).toBe(1);
    expect((await use(owner)).questionsThisMonth).toBe(0);
    aiStatus = 200;
    await call(owner, 'POST', '/v1/search/ask', { query: 'Roof', requestId });
    expect((await use(owner)).questionsThisMonth).toBe(1);
    await db.query(`UPDATE ai_usage_events SET created_at = created_at - interval '40 days'`);
    expect((await use(owner)).questionsThisMonth).toBe(0);
    expect((await call(member, 'GET', '/v1/billing/status')).status).toBe(403);
  });
});
