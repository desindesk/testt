import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { OutboxWorkerProcessor, type TransactionalEmailMessage } from '@cwos/worker';
import { MaintenanceService } from '../../apps/api/src/modules/maintenance/maintenance.module';
import { RemindersService } from '../../apps/api/src/modules/reminders/reminders.module';
import { invokeNestHttp } from './http-harness';

/** A response body. Each assertion says what it expects of it. */
type Json = ReturnType<typeof JSON.parse>;

describe('Repeating items, invitations, Trash, reminders and deadlines', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const adapter = new TestHmacIdentityAdapter('series-integration-secret-min-32c!!');
  const sent: TransactionalEmailMessage[] = [];
  const worker = new OutboxWorkerProcessor({
    webOrigin: 'https://studio.test',
    emailAdapter: { providerName: 'test', send: async (m) => { sent.push(m); return { delivered: true, status: 'sent', providerMessageId: null }; } }
  });

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: adapter, databaseService: db });
    await app.init();
  });
  afterAll(() => app.close());

  type Actor = { accountId: string; membershipId: string; orgId: string; email: string; call: (method: string, path: string, body?: unknown) => Promise<{ status: number; body: Json }> };
  const seed = async (name: string, orgId?: string, role = 'member'): Promise<Actor> => {
    const accountId = crypto.randomUUID();
    const email = `${name}-${accountId.slice(0, 6)}@series.test`;
    await db.query(`INSERT INTO accounts (id, canonical_email, email_verified_at, display_name) VALUES ($1, $2, now(), $3)`, [accountId, email, name]);
    await db.query(`INSERT INTO auth_identities (account_id, issuer, provider_subject) VALUES ($1, 'auth0', $2)`, [accountId, email]);
    const headers = {
      Authorization: `Bearer ${adapter.signToken({ issuer: 'auth0', providerSubject: email, email, emailVerified: true, reauthenticatedAt: new Date().toISOString() })}`,
      'Content-Type': 'application/json'
    };
    const call: Actor['call'] = async (method, path, body) => {
      const res = await invokeNestHttp(app, path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: res.status, body: (await res.json().catch(() => null)) as never };
    };
    if (!orgId) {
      const org = (await call('POST', '/v1/orgs', { displayName: `${name} Studio` })).body as { orgId: string; membershipId: string };
      return { accountId, email, call, ...org };
    }
    const membershipId = crypto.randomUUID();
    await db.query(`INSERT INTO memberships (id, org_id, account_id, role, state, activation_generation) VALUES ($1, $2, $3, $4, 'active', 1)`, [membershipId, orgId, accountId, role]);
    return { accountId, email, call, orgId, membershipId };
  };
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const event = (over: object = {}) => ({
    itemKind: 'event', title: 'Site walk', startsAt: `${day(2)}T09:00:00.000Z`, endsAt: `${day(2)}T10:00:00.000Z`, isAllDay: false, timezone: 'UTC',
    location: '', linkUrl: '', isOrgWide: false, participants: [], ...over
  });
  const list = async (actor: Actor) => (await actor.call('GET', '/v1/schedule')).body.items as Json[];
  const notices = async (actor: Actor) => (await actor.call('GET', '/v1/notifications/center')).body.notifications as Array<{ category: string; title: string; body: string }>;

  it('shows every date of a repeating Event and keeps its hour when clocks change', async () => {
    const owner = await seed('clock');
    // London leaves summer time on 31 October 2027.
    const created = await owner.call('POST', '/v1/schedule', event({
      startsAt: '2027-10-26T09:00:00.000Z', endsAt: '2027-10-26T09:30:00.000Z', timezone: 'Europe/London', recurrenceRule: { frequency: 'weekly', interval: 1, endKind: 'count', count: 3 }
    }));
    expect(created.status).toBe(201);
    const starts = (await list(owner)).map((i) => new Date(i.startsAt).toISOString());
    expect(starts).toEqual(['2027-10-26T09:00:00.000Z', '2027-11-02T10:00:00.000Z', '2027-11-09T10:00:00.000Z']);
  });

  it('edits one date, this and later dates, or the whole series', async () => {
    const owner = await seed('scopes');
    await owner.call('POST', '/v1/schedule', event({ recurrenceRule: { frequency: 'daily', interval: 1, endKind: 'count', count: 5 } }));
    let items = await list(owner);
    const patch = (item: Json, body: object) => owner.call('PATCH', `/v1/schedule/${item.id}`, { expectedRevision: item.rowRevision, ...body });

    expect((await patch(items[1], { title: 'Only this one' })).status).toBe(200);
    expect((await list(owner)).map((i) => i.title)).toEqual(['Site walk', 'Only this one', 'Site walk', 'Site walk', 'Site walk']);

    items = await list(owner);
    const move = await patch(items[2], { startsAt: `${day(4)}T14:00:00.000Z`, endsAt: `${day(4)}T15:00:00.000Z`, recurrenceScope: 'this_and_future' });
    expect(move.status).toBe(200);
    items = await list(owner);
    expect(items.map((i) => new Date(i.startsAt).getUTCHours())).toEqual([9, 9, 14, 14, 14]);
    expect(items[0].seriesId).not.toBe(items[4].seriesId);

    expect((await patch(items[4], { location: 'Studio', recurrenceScope: 'entire_series' })).status).toBe(200);
    expect((await list(owner)).map((i) => i.location)).toEqual(['', '', 'Studio', 'Studio', 'Studio']);

    // A new pattern keeps the records it can, removes the rest to Trash, and adds what is missing.
    items = await list(owner);
    await patch(items[2], { recurrenceRule: { frequency: 'weekly', interval: 1, endKind: 'count', count: 4 } });
    items = await list(owner);
    expect(items.map((i) => i.startsAt.slice(0, 10))).toEqual([day(2), day(3), day(4), day(11), day(18), day(25)]);
    await patch(items[2], { recurrenceRule: null });
    items = await list(owner);
    expect(items).toHaveLength(3);
    expect(items[2]).toMatchObject({ seriesId: null, recurrenceRule: null });
  });

  it('sends one reviewed invitation per person, tells people who were removed, and accepts answers from the email link', async () => {
    const owner = await seed('host');
    const guest = await seed('guest', owner.orgId);
    const teamMate = await seed('mate', owner.orgId);
    const team = (await owner.call('POST', '/v1/teams', { name: 'Site' })).body as { teamId: string };
    await owner.call('POST', `/v1/teams/${team.teamId}/members`, { membershipIds: [teamMate.membershipId, guest.membershipId], membershipId: teamMate.membershipId });
    await db.query(`INSERT INTO team_memberships (org_id, team_id, membership_id, member_generation, is_active) VALUES ($1, $2, $3, 1, true) ON CONFLICT DO NOTHING`, [owner.orgId, team.teamId, guest.membershipId]);
    const people = [
      { kind: 'member', membershipId: guest.membershipId, role: 'required' }, { kind: 'team', teamId: team.teamId, role: 'optional' },
      { kind: 'external', email: 'client@outside.test', displayName: 'Asha Client', role: 'required' }
    ];
    const id = (await owner.call('POST', '/v1/schedule', event({ title: 'Design review', recurrenceRule: { frequency: 'weekly', interval: 1, endKind: 'count', count: 3 }, participants: people }))).body.item.id as string;

    // Saving tells nobody.
    expect(await list(guest)).toEqual([]);
    const preview = (await owner.call('GET', `/v1/schedule/${id}/send-preview?recurrenceScope=entire_series`)).body;
    expect(preview.occurrences).toBe(3);
    expect(preview.newInvitations.map((p: { name: string }) => p.name)).toEqual(['Asha Client (client@outside.test)', 'guest', 'Site']);

    const result = (await owner.call('POST', `/v1/schedule/${id}/send`, { recurrenceScope: 'entire_series' })).body;
    expect(result).toMatchObject({ newInvites: 3, updates: 0, cancellations: 0 });
    expect(await list(guest)).toHaveLength(3);
    expect(await notices(guest)).toHaveLength(1);
    expect((await notices(teamMate))[0]!.title).toBe('Invitation: Design review');
    expect((await list(owner))[0].hasPendingSend).toBe(false);

    await worker.processNextBatch(db, 50);
    const mail = sent.filter((m) => m.to === 'client@outside.test');
    expect(mail).toHaveLength(1);
    expect(mail[0]!.attachments![0]!.content).toContain('RRULE:FREQ=WEEKLY;COUNT=3');
    const path = new URL(/https:\S+/.exec(mail[0]!.text)![0]).pathname;
    const open = await invokeNestHttp(app, path);
    expect(open.bodyBuffer.toString()).toContain('Design review');
    // Mail scanners open links, so only a press counts.
    expect((await list(owner))[0].participants.find((p: { kind: string }) => p.kind === 'external').rsvpStatus).toBe('no_response');
    await invokeNestHttp(app, `${path}/accepted`, { method: 'POST' });
    expect((await list(owner)).map((i) => i.participants.find((p: { kind: string }) => p.kind === 'external').rsvpStatus)).toEqual(['accepted', 'accepted', 'accepted']);

    // An answer pressed in a mail program comes back as an email to an address of this guest alone.
    const answers = async () => [...new Set((await list(owner)).map((i) => i.participants.find((p: { kind: string }) => p.kind === 'external').rsvpStatus))];
    const secret = 'a-secret-that-is-long-enough-1';
    vi.stubEnv('EMAIL_REPLY_DOMAIN', 'reply.studio.test');
    vi.stubEnv('EMAIL_REPLY_SECRET', secret);
    const first = (await list(owner))[0];
    await owner.call('PATCH', `/v1/schedule/${first.id}`, { expectedRevision: first.rowRevision, location: 'Studio', recurrenceScope: 'entire_series' });
    await owner.call('POST', `/v1/schedule/${first.id}/send`, { recurrenceScope: 'entire_series' });
    await worker.processNextBatch(db, 50);
    const ics = sent.filter((m) => m.to === 'client@outside.test').at(-1)!.attachments![0]!.content.replace(/\r\n /g, '');
    const address = /ORGANIZER[^:]*:mailto:(\S+)/.exec(ics)![1]!, sequence = Number(/SEQUENCE:(\d+)/.exec(ics)![1]);
    expect(address).toMatch(/^rsvp-[0-9a-f]{32}-[0-9a-f]{24}@reply\.studio\.test$/);
    const reply = async (over: { from?: string; attendee?: string; to?: string; password?: string; answer?: string; sequence?: number; method?: string; date?: string } = {}) => {
      const file = ['BEGIN:VCALENDAR', `METHOD:${over.method ?? 'REPLY'}`, 'BEGIN:VEVENT', `SEQUENCE:${over.sequence ?? sequence}`, ...(over.date ? [`RECURRENCE-ID:${over.date}`] : []), `ATTENDEE;PARTSTAT=${over.answer ?? 'DECLINED'};CN=Asha`, ` Client:mailto:${over.attendee ?? 'client@outside.test'}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      const res = await invokeNestHttp(app, '/v1/public/email-replies', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from(`mail:${over.password ?? secret}`).toString('base64')}` },
        body: JSON.stringify({ FromFull: { Email: over.from ?? 'Client@Outside.test' }, OriginalRecipient: (over.to ?? address).toUpperCase(), Subject: 'Declined', Attachments: [{ Name: 'invite.ics', ContentType: 'text/calendar', Content: Buffer.from(file).toString('base64') }] })
      });
      return { status: res.status, body: await res.json() };
    };
    expect((await reply({ password: 'wrong' })).status).toBe(401);
    // A forwarded invitation, a changed address, an older message and an ordinary email answer nothing.
    for (const over of [{ from: 'friend@outside.test' }, { attendee: 'friend@outside.test' }, { to: address.replace(/-[0-9a-f]{24}@/, `-${'0'.repeat(24)}@`) }, { sequence: sequence - 1 }, { method: 'REQUEST' }, { answer: 'NEEDS-ACTION' }])
      expect(await reply(over)).toEqual({ status: 200, body: { answered: false } });
    expect(await answers()).toEqual(['accepted']);
    expect(await reply()).toEqual({ status: 200, body: { answered: true } });
    expect(await answers()).toEqual(['declined']);
    // One date of the series: the moment the mail program names is a day in the time zone of the item.
    await db.query(`UPDATE continuity_schedule_items SET timezone = 'Asia/Kolkata' WHERE series_id = (SELECT series_id FROM continuity_schedule_items WHERE id = $1)`, [first.id]);
    const second = (await list(owner))[1];
    const dayBefore = new Date(Date.parse(`${second.occurrenceDate ?? second.startsAt.slice(0, 10)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10).replaceAll('-', '');
    expect(await reply({ answer: 'TENTATIVE', date: `${dayBefore}T213000Z` })).toEqual({ status: 200, body: { answered: true } });
    expect((await list(owner)).map((i) => i.participants.find((p: { kind: string }) => p.kind === 'external').rsvpStatus)).toEqual(['declined', 'tentative', 'declined']);
    expect((await reply({ date: '20200101T090000Z' })).body).toEqual({ answered: false });
    vi.unstubAllEnvs();

    // A Team member's own answer does not keep them once they leave the Team.
    const mine = (await list(teamMate))[0];
    expect((await teamMate.call('PUT', `/v1/schedule/${mine.id}/rsvp`, { rsvpStatus: 'accepted' })).status).toBe(200);
    await db.query(`UPDATE team_memberships SET is_active = false WHERE membership_id = $1`, [teamMate.membershipId]);
    expect(await list(teamMate)).toEqual([]);

    // Removing someone is only told when the organiser sends again.
    const item = (await list(owner))[0];
    await owner.call('PATCH', `/v1/schedule/${item.id}`, { expectedRevision: item.rowRevision, participants: people.slice(0, 1), recurrenceScope: 'entire_series' });
    expect((await list(owner))[0].hasPendingSend).toBe(true);
    const next = (await owner.call('GET', `/v1/schedule/${item.id}/send-preview?recurrenceScope=entire_series`)).body;
    expect(next.cancellations.map((p: { name: string }) => p.name)).toEqual(['Asha Client (client@outside.test)', 'Site']);
    await owner.call('POST', `/v1/schedule/${item.id}/send`, { recurrenceScope: 'entire_series' });
    await worker.processNextBatch(db, 50);
    expect(sent.at(-1)!.subject).toBe('Cancelled: Design review');
    expect((await invokeNestHttp(app, path)).bodyBuffer.toString()).toContain('no longer available');
    expect((await list(owner))[0].hasPendingSend).toBe(false);
  });

  it('says who is busy without saying why, and undoes Convert to meeting until the Meeting has content', async () => {
    const owner = await seed('busy');
    const other = await seed('other', owner.orgId);
    await other.call('POST', '/v1/schedule', event({ title: 'Private appointment' }));
    const conflicts = await owner.call('POST', '/v1/schedule/conflicts', { membershipIds: [other.membershipId, owner.membershipId], startsAt: `${day(2)}T09:30:00.000Z`, endsAt: `${day(2)}T11:00:00.000Z` });
    expect(conflicts.body).toEqual({ busyMembershipIds: [other.membershipId] });

    const id = (await owner.call('POST', '/v1/schedule', event({ description: 'Bring drawings' }))).body.item.id as string;
    await owner.call('POST', `/v1/schedule/${id}/convert-to-meeting`, {});
    expect((await owner.call('POST', `/v1/schedule/${id}/undo-convert`, {})).body.item).toMatchObject({ itemKind: 'event', description: 'Bring drawings' });
    await owner.call('POST', `/v1/schedule/${id}/convert-to-meeting`, {});
    await owner.call('PATCH', `/v1/meetings/${id}/content`, { docKind: 'minutes', contentHtml: '<p>Agreed</p>', expectedRevision: 1 });
    expect((await owner.call('POST', `/v1/schedule/${id}/undo-convert`, {})).status).toBe(409);
  });

  it('keeps deleted items for 30 days, for people who may restore them, and restores a series together', async () => {
    const owner = await seed('trash');
    const member = await seed('viewer', owner.orgId);
    const id = (await owner.call('POST', '/v1/schedule', event({ recurrenceRule: { frequency: 'daily', interval: 1, endKind: 'count', count: 3 } }))).body.item.id as string;
    await owner.call('POST', `/v1/schedule/${id}/reminders`, { reminderKind: 'relative', relativeOffsetMinutes: -30 });
    expect((await owner.call('DELETE', `/v1/schedule/${id}?recurrenceScope=entire_series`)).status).toBe(200);
    expect(await list(owner)).toEqual([]);
    const trash = (await owner.call('GET', '/v1/schedule/trash')).body.items;
    expect(trash).toHaveLength(1);
    expect(trash[0]).toMatchObject({ title: 'Site walk', occurrenceCount: 3 });
    expect((await member.call('GET', '/v1/schedule/trash')).body.items).toEqual([]);
    expect((await member.call('POST', `/v1/schedule/${id}/restore`, {})).status).toBe(403);
    expect((await owner.call('POST', `/v1/schedule/${trash[0].id}/restore`, {})).body.restoredCount).toBe(3);
    expect(await list(owner)).toHaveLength(3);
    expect((await owner.call('GET', `/v1/schedule/${id}`)).body.reminders[0].status).toBe('active');

    await owner.call('DELETE', `/v1/schedule/${id}`);
    await db.query(`UPDATE continuity_schedule_items SET trashed_at = now() - interval '31 days' WHERE id = $1`, [id]);
    expect((await owner.call('POST', `/v1/schedule/${id}/restore`, {})).status).toBe(409);
    await app.get(MaintenanceService).runHourly();
    expect((await db.query(`SELECT 1 FROM continuity_schedule_items WHERE id = $1`, [id])).rows).toEqual([]);
  });

  it('attaches only real files, and names them only for people who can open them', async () => {
    const owner = await seed('files');
    const guest = await seed('fileguest', owner.orgId);
    const projectId = (await owner.call('POST', '/v1/projects', { name: 'Tower', idempotencyKey: crypto.randomUUID() })).body.projectId as string;
    const { connectionId } = (await owner.call('POST', '/v1/sources', { providerKind: 'local_fs', displayName: 'NAS', providerAccountRef: 'smb://nas/x', deviceId: crypto.randomUUID() })).body;
    const { physicalIdentityId } = (await owner.call('POST', '/v1/sources/identities', { providerKind: 'local_fs', osDeviceId: 'd', osInode: '1', lastVerifiedName: 'Facade.pdf', isDirectory: false })).body;
    const { inclusionId } = (await owner.call('POST', '/v1/sources/inclusions', {
      connectionId, projectId, sectionScope: 'work_space', physicalIdentityId, isFolderRoot: false, relativePath: '', parentRelativePath: '', isDirectory: false
    })).body;
    const id = (await owner.call('POST', '/v1/schedule', event({ participants: [{ kind: 'member', membershipId: guest.membershipId, role: 'required' }] }))).body.item.id as string;
    await owner.call('POST', `/v1/schedule/${id}/send`, {});
    expect((await owner.call('GET', `/v1/schedule/${id}/reference-candidates?q=faca`)).body.items).toMatchObject([{ targetId: inclusionId, label: 'Facade.pdf' }]);
    expect((await owner.call('POST', `/v1/schedule/${id}/attachments`, { inclusionId: crypto.randomUUID() })).status).toBe(404);
    expect((await guest.call('POST', `/v1/schedule/${id}/attachments`, { inclusionId })).status).toBe(403);
    expect((await owner.call('POST', `/v1/schedule/${id}/attachments`, { inclusionId })).status).toBe(201);
    expect((await owner.call('GET', `/v1/schedule/${id}/attachments`)).body.attachments[0].displayName).toBe('Facade.pdf');
    // Invited to the Event, but without the Project.
    expect((await guest.call('GET', `/v1/schedule/${id}/attachments`)).body.attachments).toMatchObject([{ displayName: null, target: null }]);
    expect(JSON.stringify((await guest.call('GET', `/v1/schedule/${id}`)).body)).not.toContain('Facade');
  });

  it('delivers reminders once, repeats them, moves them, and stops for finished work', async () => {
    const owner = await seed('remind');
    const mate = await seed('mate2', owner.orgId);
    const service = app.get(RemindersService);
    const at = (days: number, time = '08:00') => `${day(days)}T${time}:00.000Z`;
    const base = { sourceKind: 'standalone', timingKind: 'fixed', timezone: 'UTC' };
    const daily = (await owner.call('POST', '/v1/reminders', {
      ...base, description: 'Water samples', localDate: day(1), localTime: '08:00', recurrenceRule: { frequency: 'daily', interval: 1, endKind: 'never' }, recipientMembershipIds: [owner.membershipId, mate.membershipId]
    })).body;
    expect(daily.recipientCount).toBe(2);
    await service.dispatchDueReminders(at(1, '08:01'));
    await service.dispatchDueReminders(at(1, '08:02'));
    expect((await notices(owner)).filter((n) => n.title === 'Reminder: Water samples')).toHaveLength(1);
    expect((await notices(mate)).map((n) => n.title)).toEqual(['Reminder: Water samples']);
    // The service was down for days: one next date, not one for every missed day.
    await service.dispatchDueReminders(at(5, '09:00'));
    let mine = (await owner.call('GET', '/v1/reminders')).body;
    expect(mine.upcoming.at(-1).scheduledAt.slice(0, 10)).toBe(day(6));

    const edit = mine.upcoming.at(-1).edit;
    expect((await mate.call('PATCH', `/v1/reminders/${daily.reminderId}`, { expectedRevision: edit.revision, description: 'Mine' })).status).toBe(403);
    await owner.call('PATCH', `/v1/reminders/${daily.reminderId}`, { expectedRevision: edit.revision, localDate: day(9), localTime: '07:15', recurrenceRule: null });
    mine = (await owner.call('GET', '/v1/reminders')).body;
    expect([...mine.overdue, ...mine.upcoming].map((r: { scheduledAt: string }) => new Date(r.scheduledAt).toISOString())).toEqual([at(9, '07:15')]);

    // Reminders on an Event and a Task appear in the same list, and finished work stays quiet.
    const eventId = (await owner.call('POST', '/v1/schedule', event({ title: 'Crane lift' }))).body.item.id as string;
    await owner.call('POST', `/v1/schedule/${eventId}/reminders`, { reminderKind: 'relative', relativeOffsetMinutes: -60 });
    const taskId = (await owner.call('POST', '/v1/tasks', { title: 'Order glass' })).body.task.id as string;
    await owner.call('POST', `/v1/tasks/${taskId}/reminders`, { reminderKind: 'fixed', remindAt: at(3) });
    mine = (await owner.call('GET', '/v1/reminders')).body;
    expect(mine.upcoming.map((r: { description: string }) => r.description)).toEqual(expect.arrayContaining(['Crane lift', 'Order glass']));
    await db.query(`UPDATE continuity_task_records SET status = 'completed' WHERE id = $1`, [taskId]);
    await service.dispatchDueReminders(at(4));
    const titles = (await notices(owner)).map((n) => n.title);
    expect(titles).toContain('Reminder: Crane lift');
    expect(titles).not.toContain('Reminder: Order glass');
  });

  it('reminds other people who can open the record, and tells the people named in Minutes', async () => {
    const owner = await seed('host'), mira = await seed('mira', owner.orgId), dev = await seed('dev', owner.orgId);
    const service = app.get(RemindersService);
    const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
    const meetingId = (await owner.call('POST', '/v1/schedule', event({ itemKind: 'meeting', title: 'Kitchen review', participants: [{ kind: 'member', membershipId: mira.membershipId, role: 'required' }] }))).body.item.id as string;
    const remind = (who: Actor, ids: string[]) => who.call('POST', `/v1/schedule/${meetingId}/reminders`, { reminderKind: 'fixed', remindAt: at(1), forMembershipIds: ids });
    // Not invited yet, so nobody else can open it.
    expect((await owner.call('GET', `/v1/schedule/${meetingId}/people`)).body.members).toEqual([]);
    expect((await remind(owner, [mira.membershipId])).status).toBe(422);
    expect((await owner.call('POST', `/v1/schedule/${meetingId}/send`, { operationId: crypto.randomUUID() })).status).toBe(201);
    expect((await owner.call('GET', `/v1/schedule/${meetingId}/people`)).body.members).toEqual([{ membershipId: mira.membershipId, displayName: 'mira' }]);
    expect((await remind(owner, ['me', mira.membershipId])).status).toBe(201);
    expect((await remind(owner, [dev.membershipId])).status).toBe(422);
    expect((await remind(mira, [owner.membershipId])).status).toBe(403);
    const seen = async (who: Actor) => ((await who.call('GET', `/v1/schedule/${meetingId}`)).body.reminders as Json[]).map((r) => [r.forName, r.setByName]);
    expect(await seen(owner)).toEqual(expect.arrayContaining([[null, null], ['mira', null]]));
    expect(await seen(mira)).toEqual([[null, 'host']]);
    await service.dispatchDueReminders(at(2));
    expect(await notices(mira)).toEqual(expect.arrayContaining([expect.objectContaining({ title: 'Reminder: Kitchen review', body: expect.stringContaining('Set by host') })]));

    let revision = 1;
    const write = async (contentHtml: string, ids: string[]) => {
      const saved = await owner.call('PATCH', `/v1/meetings/${meetingId}/content`, { docKind: 'minutes', contentHtml, expectedRevision: revision, mentionMembershipIds: ids });
      expect(saved.status).toBe(200);
      revision = saved.body.revision;
    };
    const named = async (who: Actor) => (await notices(who)).filter((n) => n.category === 'meeting_mention');
    await write('<p>@mira checks the tiles</p>', [mira.membershipId, dev.membershipId]);
    await write('<p>@mira checks the tiles today</p>', [mira.membershipId]);
    expect(await named(mira)).toEqual([expect.objectContaining({ title: 'host mentioned you', body: 'In the Minutes of Kitchen review' })]);
    expect(await named(dev)).toEqual([]);

    const taskId = (await owner.call('POST', '/v1/tasks', { title: 'Order tiles', assigneeMembershipIds: [mira.membershipId] })).body.task.id as string;
    const taskFor = (ids: string[]) => owner.call('POST', `/v1/tasks/${taskId}/reminders`, { reminderKind: 'fixed', remindAt: at(3), forMembershipIds: ids });
    expect((await taskFor([dev.membershipId])).status).toBe(422);
    expect((await taskFor([mira.membershipId])).status).toBe(201);
    const mine = (await mira.call('GET', `/v1/tasks/${taskId}`)).body.reminders as Json[];
    expect(mine).toEqual([expect.objectContaining({ setByName: 'host', forName: null })]);
    expect((await mira.call('POST', `/v1/tasks/${taskId}/reminders/${mine[0].id}/dismiss`)).status).toBe(201);
  });

  it('warns before the trial ends, makes the Organisation read-only at the end, and finishes a deletion after 30 days', async () => {
    const owner = await seed('trial');
    const member = await seed('trialmember', owner.orgId);
    const maintenance = app.get(MaintenanceService);
    const ends = Date.now() + 30 * 86_400_000;
    await maintenance.runHourly(new Date(ends - 6.5 * 86_400_000).toISOString());
    // Both the 14 and the 7 day notice are due. Only the true one is sent.
    expect((await notices(owner)).map((n) => n.title)).toEqual(['Your Organisation becomes read-only in 7 days']);
    expect(await notices(member)).toEqual([]);
    expect((await owner.call('POST', '/v1/tasks', { title: 'Still working' })).status).toBe(201);
    await maintenance.runHourly(new Date(ends + 60_000).toISOString());
    expect((await owner.call('POST', '/v1/tasks', { title: 'Too late' })).status).toBe(403);
    expect((await notices(owner))[0]!.title).toBe('Your Organisation is now read-only');

    expect((await owner.call('POST', `/v1/orgs/${owner.orgId}/settings/delete-organisation`, { confirmOrganisationName: 'trial Studio' })).status).toBe(201);
    await maintenance.runHourly(new Date(Date.now() + 29 * 86_400_000).toISOString());
    expect((await db.query<{ lifecycle: string }>(`SELECT lifecycle FROM organisations WHERE id = $1`, [owner.orgId])).rows[0]!.lifecycle).toBe('pending_deletion');
    await maintenance.runHourly(new Date(Date.now() + 31 * 86_400_000).toISOString());
    expect((await db.query<{ lifecycle: string }>(`SELECT lifecycle FROM organisations WHERE id = $1`, [owner.orgId])).rows[0]!.lifecycle).toBe('deleted');
    // The work is gone, not only hidden. Nothing of another Organisation is touched.
    for (const table of ['continuity_task_records', 'in_app_notifications', 'org_trial_notice_schedules', 'transactional_outbox']) {
      expect((await db.query(`SELECT 1 FROM ${table} WHERE org_id = $1`, [owner.orgId])).rows, table).toEqual([]);
      expect((await db.query(`SELECT 1 FROM ${table} WHERE org_id <> $1 LIMIT 1`, [owner.orgId])).rows, table).toHaveLength(1);
    }
    expect((await member.call('POST', '/v1/orgs', { displayName: 'A new start' })).status).toBe(201);
  });

  it('keeps a read-only Organisation for 90 days with notices, and then for 30 more days in which it can come back', async () => {
    const owner = await seed('retained');
    const maintenance = app.get(MaintenanceService);
    const state = async () => (await db.query<{ lifecycle: string }>(`SELECT lifecycle FROM organisations WHERE id = $1`, [owner.orgId])).rows[0]!.lifecycle;
    const titles = async () => (await notices(owner)).map((n) => n.title).filter((t) => t.includes('delete'));
    await db.query(`UPDATE organisations SET entitlement_verified_through = now() WHERE id = $1`, [owner.orgId]);
    await maintenance.runHourly();
    expect(await state()).toBe('restricted');
    const ends = (await owner.call('GET', '/v1/billing/status')).body.retentionEndsAt as string;
    expect(Date.parse(ends)).toBeGreaterThan(Date.now() + 89 * 86_400_000);
    const before = (days: number) => maintenance.runHourly(new Date(Date.parse(ends) - days * 86_400_000).toISOString());
    await before(31);
    expect(await titles()).toEqual([]);
    for (const days of [29, 28, 13, 0.5]) await before(days);
    expect(await titles()).toHaveLength(3);
    expect(await state()).toBe('restricted');
    await before(-0.1);
    expect(await state()).toBe('pending_deletion');
    expect(await titles()).toContain('Your Organisation is being deleted');
    // Coming back does not make an ended trial paid, and the 90 days start again.
    expect((await owner.call('POST', `/v1/orgs/${owner.orgId}/settings/recover-organisation`)).body.lifecycle).toBe('restricted');
    expect(Date.parse((await owner.call('GET', '/v1/billing/status')).body.retentionEndsAt)).toBeGreaterThan(Date.now() + 89 * 86_400_000);
  });

  it('empties a Project from Trash after 30 days with everything in it, and refuses to restore it from then on', async () => {
    const owner = await seed('emptied');
    const make = async (name: string) => {
      expect((await owner.call('POST', '/v1/projects', { name, idempotencyKey: crypto.randomUUID() })).status).toBe(201);
      return (await db.query<{ id: string }>(`SELECT id FROM projects WHERE name = $1`, [name])).rows[0]!.id;
    };
    const id = await make('Old House'), kept = await make('New House');
    for (const projectId of [id, kept]) {
      await owner.call('POST', '/v1/tasks', { title: `Task ${projectId}`, projectId });
      await owner.call('POST', '/v1/schedule', event({ title: `Walk ${projectId}`, projectId }));
      expect((await owner.call('POST', `/v1/projects/${projectId}/notes`, { title: 'Secret note', content: '<p>x</p>' })).status).toBe(201);
      const conn = (await owner.call('POST', '/v1/sources', { providerKind: 'local_fs', displayName: `Folder ${projectId}`, scopeOwnership: 'organisation', providerAccountRef: 'device', deviceId: crypto.randomUUID() })).body.connectionId;
      expect((await owner.call('POST', '/v1/sources/inclusions', { connectionId: conn, projectId, sectionScope: 'work_space', localIdentityId: crypto.randomUUID(), isFolderRoot: true, isDirectory: true, relativePath: '', displayNameSnapshot: 'House' })).status).toBe(201);
    }
    expect((await owner.call('POST', `/v1/projects/${id}/trash`)).status).toBe(201);
    const maintenance = app.get(MaintenanceService);
    await maintenance.runHourly(new Date(Date.now() + 29 * 86_400_000).toISOString());
    expect((await db.query(`SELECT 1 FROM projects WHERE id = $1`, [id])).rows).toHaveLength(1);
    await db.query(`UPDATE projects SET trashed_at = now() - interval '31 days' WHERE id = $1`, [id]);
    expect((await owner.call('POST', `/v1/projects/${id}/restore`)).status).toBe(409);
    await maintenance.runHourly();
    const left = async (projectId: string) => Promise.all(['projects WHERE id', 'project_notes WHERE project_id', 'continuity_task_records WHERE project_id', 'continuity_schedule_items WHERE project_id', 'source_inclusions WHERE project_id']
      .map(async (from) => (await db.query(`SELECT 1 FROM ${from} = $1`, [projectId])).rows.length));
    expect(await left(id)).toEqual([0, 0, 0, 0, 0]);
    expect(await left(kept)).toEqual([1, 1, 1, 1, 1]);
    expect((await db.query<{ display_name: string }>(`SELECT display_name FROM storage_connections WHERE display_name LIKE 'Folder %'`)).rows.map((r) => r.display_name)).toEqual([`Folder ${kept}`]);
    expect((await db.query(`SELECT 1 FROM sync_change_log WHERE delta_payload::text LIKE '%Old House%'`)).rows).toEqual([]);
  });
});
