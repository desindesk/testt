import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService, JsonWebKeyWithKid, createConfiguredNestApp } from '@cwos/api';
import { invokeNestHttp } from './http-harness';

/** A response body. Each assertion says what it expects of it. */
type Json = ReturnType<typeof JSON.parse>;

const kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk: JsonWebKeyWithKid = { ...(kp.publicKey.export({ format: 'jwk' }) as crypto.JsonWebKey), kid: 'acct-1', alg: 'RS256', use: 'sig', kty: 'RSA' };

describe('Account security, saved conversations and data export', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const users = new Map<string, { sub: string; password: string }>();
  const codes = new Map<string, { sub: string; email: string; authTime?: number }>();

  const token = (sub: string, email: string, authTime = Math.floor(Date.now() / 1000)) => {
    const now = Math.floor(Date.now() / 1000);
    const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const body = `${part({ alg: 'RS256', kid: 'acct-1', typ: 'JWT' })}.${part({
      iss: 'https://acct.test/', aud: 'aud', sub, email, email_verified: true, iat: now, exp: now + 900, auth_time: authTime })}`;
    return `${body}.${crypto.sign('RSA-SHA256', Buffer.from(body), kp.privateKey).toString('base64url')}`;
  };

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({
      databaseService: db,
      auth0Options: {
        domain: 'acct.test', clientId: 'c', audience: 'aud', jwksFetcher: async () => ({ keys: [jwk] }),
        fetchImpl: async (url, init) => {
          const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, string>;
          const reply = (status: number, value: unknown) => new Response(JSON.stringify(value), { status });
          if (String(url).endsWith('/dbconnections/signup')) {
            if (users.has(body.email!)) return reply(400, {});
            const sub = `auth0|${crypto.randomUUID()}`;
            users.set(body.email!, { sub, password: body.password! });
            return reply(200, { _id: sub, email: body.email });
          }
          if (body.grant_type === 'authorization_code') {
            const grant = codes.get(body.code!);
            codes.delete(body.code!);
            if (!grant) return reply(400, {});
            const jwt = token(grant.sub, grant.email, grant.authTime);
            return reply(200, { access_token: jwt, id_token: jwt });
          }
          const user = users.get(body.username!);
          if (!user || user.password !== body.password) return reply(403, {});
          const jwt = token(user.sub, body.username!);
          return reply(200, { access_token: jwt, id_token: jwt });
        }
      }
    });
    await app.init();
  });
  afterAll(() => app.close());

  type Person = { session: string; accountId: string; email: string };
  const call = async (person: Person | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await invokeNestHttp(app, path, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers, ...(person ? { Authorization: `Bearer ${person.session}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    return { status: res.status, body: res.bodyBuffer.subarray(0, 2).toString() === 'PK' ? res.bodyBuffer : ((await res.json().catch(() => null)) as never) } as {
      status: number; body: Json;
    };
  };
  const signUp = async (email: string): Promise<Person> => {
    const res = await call(null, 'POST', '/v1/auth/signup/email',
      { email, password: 'right-password-1', termsAccepted: true, privacyAcknowledged: true },
      { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/140 Safari/537' });
    expect(res.status).toBe(201);
    const accountId = res.body.bootstrap.account.accountId as string;
    await db.query(`UPDATE accounts SET email_verified_at = now() WHERE id = $1`, [accountId]);
    return { session: res.body.sessionToken, accountId, email };
  };
  const stale = (person: Person) => db.query(`UPDATE auth_sessions SET reauthenticated_at = now() - interval '1 hour' WHERE account_id = $1`, [person.accountId]);
  const org = async (person: Person, name: string) => (await call(person, 'POST', '/v1/orgs', { displayName: name })).body as { orgId: string; membershipId: string };
  const join = async (person: Person, orgId: string, role = 'member') => {
    const id = crypto.randomUUID();
    await db.query(`INSERT INTO memberships (id, org_id, account_id, role, state, activation_generation) VALUES ($1, $2, $3, $4, 'active', 1)`, [id, orgId, person.accountId, role]);
    return id;
  };
  const project = async (person: Person, name: string) =>
    ((await call(person, 'POST', '/v1/projects', { name, idempotencyKey: crypto.randomUUID() })).body as { projectId?: string; id?: string });

  it('confirms the person with a password or their own provider, and never with someone else’s', async () => {
    const owner = await signUp('reauth-owner@t.test');
    const { orgId } = await org(owner, 'Reauth Studio');
    await stale(owner);
    expect((await call(owner, 'POST', `/v1/orgs/${orgId}/settings/cancel-subscription`, {})).body.code).toBe('REAUTH_REQUIRED');

    const wrong = await call(owner, 'POST', '/v1/auth/reauthenticate', { password: 'wrong' });
    expect(wrong.status).toBe(403);
    expect((await call(owner, 'POST', `/v1/orgs/${orgId}/settings/cancel-subscription`, {})).body.code).toBe('REAUTH_REQUIRED');

    // Same email at another provider is still another identity.
    codes.set('foreign', { sub: 'google-oauth2|foreign', email: owner.email });
    const proof = (code: string) => ({ code, codeVerifier: 'v'.repeat(43), redirectUri: 'http://localhost:5173/auth/callback' });
    expect((await call(owner, 'POST', '/v1/auth/reauthenticate', proof('foreign'))).status).toBe(403);
    expect((await call(owner, 'POST', `/v1/orgs/${orgId}/settings/cancel-subscription`, {})).body.code).toBe('REAUTH_REQUIRED');

    expect((await call(owner, 'POST', '/v1/auth/reauthenticate', { password: 'right-password-1' })).status).toBe(200);
    expect((await call(owner, 'POST', `/v1/orgs/${orgId}/settings/cancel-subscription`, {})).status).toBe(201);

    // A linked provider can confirm too, but not with an old provider sign-in.
    codes.set('link', { sub: 'google-oauth2|owner', email: owner.email });
    const linked = await call(owner, 'POST', '/v1/auth/link-method', { newProviderCode: proof('link'), providerKind: 'google', reauthAssertion: 'session', explicitUserConfirmation: true });
    expect(linked.status).toBe(201);
    await stale(owner);
    codes.set('old', { sub: 'google-oauth2|owner', email: owner.email, authTime: Math.floor(Date.now() / 1000) - 7200 });
    expect((await call(owner, 'POST', '/v1/auth/reauthenticate', proof('old'))).status).toBe(401);
    codes.set('fresh', { sub: 'google-oauth2|owner', email: owner.email });
    expect((await call(owner, 'POST', '/v1/auth/reauthenticate', proof('fresh'))).status).toBe(200);
  });

  it('signs in with the new Email after a change, and no longer with the old one', async () => {
    const person = await signUp('old@t.test');
    expect((await call(person, 'POST', '/v1/auth/change-email', { newEmail: 'new@t.test', reauthAssertion: 'session' })).status).toBe(200);
    const mail = await db.query<{ payload: { verificationToken: string } }>(
      `SELECT payload FROM transactional_outbox WHERE topic = 'send_email_change_verification' AND payload->>'recipientEmail' = 'new@t.test'`);
    expect((await call(person, 'POST', '/v1/auth/change-email/confirm', { token: mail.rows[0]!.payload.verificationToken })).status).toBe(200);
    const signIn = (email: string) => call(null, 'POST', '/v1/auth/login/email', { email, password: 'right-password-1' });
    const again = await signIn('new@t.test');
    expect(again.status).toBe(200);
    expect(again.body.bootstrap.account.accountId).toBe(person.accountId);
    expect((await signIn('old@t.test')).status).toBe(401);
    // Confirming a sensitive step still works after the change.
    expect((await call(person, 'POST', '/v1/auth/reauthenticate', { password: 'right-password-1' })).status).toBe(200);
  });

  it('never claims a password change that did not happen', async () => {
    const person = await signUp('nopass@t.test');
    // This server has no provider credentials, so the provider emails its own link.
    expect((await call(person, 'POST', '/v1/auth/change-password', { newPassword: 'another-password-2' })).body).toEqual({ changed: false, emailed: true });
    expect((await db.query(`SELECT 1 FROM transactional_outbox WHERE topic = 'send_password_recovery'`)).rows).toHaveLength(0);
    expect((await call(null, 'POST', '/v1/auth/login/email', { email: person.email, password: 'right-password-1' })).status).toBe(200);
  });

  it('names sessions so people recognise them, and signs one out', async () => {
    const person = await signUp('sessions@t.test');
    const other = (await call(null, 'POST', '/v1/auth/login/email', { email: person.email, password: 'right-password-1' }, { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Firefox/140' })).body.sessionToken as string;
    const list = (await call(person, 'GET', '/v1/profile/sessions')).body.sessions as Array<{ sessionId: string; isCurrent: boolean; clientLabel: string }>;
    expect(list.map((s) => s.clientLabel).sort()).toEqual(['Chrome on Windows', 'Firefox on Mac']);
    const target = list.find((s) => !s.isCurrent)!;
    expect((await call(person, 'POST', '/v1/auth/revoke-session', { sessionId: target.sessionId })).body.revokedCount).toBe(1);
    expect((await call({ ...person, session: other }, 'GET', '/v1/profile/sessions')).status).toBe(401);
    expect((await call(person, 'GET', '/v1/profile/sessions')).status).toBe(200);
  });

  it('exports the real Project and Organisation records, and says when a source could not be verified', async () => {
    const owner = await signUp('export-owner@t.test');
    const member = await signUp('export-member@t.test');
    const { orgId, membershipId } = await org(owner, 'Export Studio');
    await join(member, orgId);
    const created = await project(owner, 'Courtyard House');
    const projectId = (created.projectId ?? created.id)!;
    expect(projectId).toBeTruthy();
    expect((await call(owner, 'PUT', `/v1/projects/${projectId}/about`, { content: '<p>Two storeys</p>', baseRevision: 1 })).status).toBeLessThan(500);
    await call(owner, 'POST', `/v1/projects/${projectId}/notes`, { noteId: crypto.randomUUID(), title: 'Site visit', content: '<p>Wet slab</p>' });
    const task = await call(owner, 'POST', `/v1/projects/${projectId}/tasks`, { title: '=cmd|calc', assigneeMembershipIds: [membershipId] });
    expect(task.status).toBe(201);
    await call(owner, 'POST', '/v1/schedule', {
      itemKind: 'meeting', title: 'Client review', startsAt: '2027-01-05T10:00:00.000Z', endsAt: '2027-01-05T11:00:00.000Z', isAllDay: false,
      timezone: 'UTC', location: 'Studio', linkUrl: '', isOrgWide: false, projectId, participants: []
    });
    const conn = crypto.randomUUID(), ident = crypto.randomUUID();
    await db.query(`INSERT INTO storage_connections (id, org_id, owner_account_id, provider_kind, display_name, provider_account_ref, connection_state) VALUES ($1, $2, $3, 'local_fs', 'Disk', 'ref', 'permission_revoked')`, [conn, orgId, owner.accountId]);
    await db.query(`INSERT INTO physical_source_identities (id, org_id, provider_kind, provider_object_id, last_verified_name) VALUES ($1, $2, 'local_fs', $3, 'SECRET-PLAN.dwg')`, [ident, orgId, crypto.randomUUID()]);
    await db.query(`INSERT INTO source_inclusions (org_id, connection_id, project_id, section_scope, physical_identity_id, is_folder_root) VALUES ($1, $2, $3, 'work_space', $4, false)`, [orgId, conn, projectId, ident]);

    expect((await call(member, 'POST', '/v1/exports', { scope: 'project', projectId })).status).toBe(403);
    expect((await call(member, 'POST', '/v1/exports', { scope: 'organisation' })).status).toBe(403);

    const prepared = await call(owner, 'POST', '/v1/exports', { scope: 'project', projectId });
    expect(prepared.status).toBe(201);
    expect(prepared.body.manifest).toMatchObject({ partial_or_complete_status: 'partial', counts: { projects: 1, project_notes: 1, tasks: 1, meetings: 1, source_references: 1 } });
    const zip = await JSZip.loadAsync((await call(owner, 'GET', `/v1/exports/${prepared.body.exportJobId}/download`)).body);
    const all = (await Promise.all(Object.values(zip.files).filter((f) => !f.dir).map((f) => f.async('string')))).join('\n');
    expect(all).toContain('Wet slab');
    expect(all).toContain('Client review');
    expect(all).not.toContain('SECRET-PLAN');
    expect(await zip.file('tasks.csv')!.async('string')).toContain("'=cmd|calc");

    const whole = await call(owner, 'POST', '/v1/exports', { scope: 'organisation' });
    expect(whole.body.manifest.counts).toMatchObject({ members: 2, projects: 1, tasks: 1 });
    // Someone else in the Organisation cannot download it, even as an Admin.
    await db.query(`UPDATE memberships SET role = 'admin' WHERE account_id = $1`, [member.accountId]);
    expect((await call(member, 'GET', `/v1/exports/${whole.body.exportJobId}/download`)).status).toBe(404);
  });

  it('keeps conversations private, and removes an answer when access to its source ends', async () => {
    const owner = await signUp('talk-owner@t.test');
    const member = await signUp('talk-member@t.test');
    const { orgId } = await org(owner, 'Talk Studio');
    const memberId = await join(member, orgId);
    const created = await project(owner, 'Secret Tower');
    const projectId = (created.projectId ?? created.id)!;
    expect((await call(owner, 'PUT', `/v1/projects/${projectId}/direct-grants/${memberId}`, { level: 'view' })).status).toBeLessThan(300);

    const id = crypto.randomUUID();
    const saved = await call(member, 'PUT', `/v1/search/conversations/${id}`, {
      scopeKey: 'home', title: 'Tower', turns: [{ id: crypto.randomUUID(), query: 'tower?', answer: 'Secret Tower is on hold', evidence: [{ sourceType: 'project', sourceRecordId: projectId, projectId, sourceTitle: 'Secret Tower' }] }]
    });
    expect(saved.status).toBe(200);
    expect((await call(member, 'GET', '/v1/search/conversations')).body.conversations[0].turns[0].answer).toContain('Secret Tower');
    expect((await call(owner, 'GET', '/v1/search/conversations')).body.conversations).toEqual([]);
    expect((await call(owner, 'PUT', `/v1/search/conversations/${id}`, { scopeKey: 'home', title: 'Mine now', turns: [] })).status).toBe(404);

    await call(owner, 'DELETE', `/v1/projects/${projectId}/direct-grants/${memberId}`);
    const after = JSON.stringify((await call(member, 'GET', '/v1/search/conversations')).body);
    expect(after).not.toContain('Secret Tower');
    const mine = await call(member, 'POST', '/v1/exports', { scope: 'personal' });
    expect(mine.body.manifest).toMatchObject({ partial_or_complete_status: 'partial', counts: { ai_conversations: 1 } });
    const zip = await JSZip.loadAsync((await call(member, 'GET', `/v1/exports/${mine.body.exportJobId}/download`)).body);
    expect(await zip.file('ai-conversations.json')!.async('string')).not.toContain('Secret Tower');
  });

  it('deleting an account ends the membership and personal data, and keeps shared work', async () => {
    const owner = await signUp('stay@t.test');
    const leaver = await signUp('leaver@t.test');
    const { orgId } = await org(owner, 'Stay Studio');
    await join(leaver, orgId);
    const created = await project(leaver, 'Shared Project');
    const projectId = (created.projectId ?? created.id)!;
    expect((await call(owner, 'POST', '/v1/profile/delete-account', { confirmDelete: true })).status).toBe(409);
    await stale(leaver);
    expect((await call(leaver, 'POST', '/v1/profile/delete-account', { confirmDelete: true })).body.code).toBe('REAUTH_REQUIRED');
    await call(leaver, 'POST', '/v1/auth/reauthenticate', { password: 'right-password-1' });
    expect((await call(leaver, 'POST', '/v1/profile/delete-account', { confirmDelete: true })).status).toBe(201);
    expect((await call(leaver, 'GET', '/v1/auth/bootstrap')).status).toBe(401);
    const members = (await call(owner, 'GET', '/v1/people/members')).body as { members: Array<{ email: string }> };
    expect(JSON.stringify(members)).not.toContain('leaver@t.test');
    expect((await call(owner, 'GET', `/v1/projects/${projectId}`)).status).toBe(200);
  });
});
