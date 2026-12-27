import crypto from 'node:crypto';
import { FEES, SAMPLE_STAGES, sampleId, studioFolders, type SampleFolder } from '../main/populate/sample-files';
import { STUDIO_ORGS, STUDIO_PROJECT_NAMES, projectStudio, uuid } from '../main/populate/studio-list';
import { buildPopulatedAccounts } from './studio-populate-seed';

export interface LinkedSample { orgId: string; contextId: string; section: SampleFolder['section']; connectionId: string; studio: string; place: string }
type Json = ReturnType<typeof JSON.parse>;

const account = (n: number) => uuid('b0000001', n), member = (n: number) => uuid('c0000001', n), project = (i: number) => uuid('d0000001', i + 1);

const DESIGNATIONS = ['Principal Architect', 'Partner', 'Studio Manager', 'Project Director', 'Senior Architect', 'Architect', 'Architect', 'Interior Designer', 'Interior Designer', 'Junior Designer', 'BIM Coordinator', 'Site Architect', 'Accounts',
  'Project Coordinator', 'Researcher', 'Intern', 'Front Desk', 'Structural Consultant', 'Founder', 'Studio Manager', 'Senior Interior Designer', 'Interior Designer', 'Material Specialist', 'Accounts', 'Founder', 'Studio Manager', 'Urban Planner', 'Landscape Architect', 'GIS Specialist', 'Researcher'];

const TASKS: Array<[title: string, days: number, status: 'open' | 'in_progress' | 'completed', priority: 'none' | 'low' | 'medium' | 'high', description: string]> = [
  ['Send the ground floor plan to the client', 2, 'in_progress', 'high', 'PDF, scale 1:100. Ask for an answer by Friday.'],
  ['Choose the stone for the court', 5, 'open', 'medium', 'Compare Kota stone and granite. Samples are in the Library.'],
  ['Check the door schedule', -1, 'open', 'high', 'Widths of D1 to D3 against the plan.'],
  ['Order the window samples', 9, 'open', 'none', ''],
  ['Call the structural engineer about the beam', 0, 'in_progress', 'medium', 'Span of 6 metres over the living room.'],
  ['Survey of the site', -8, 'completed', 'none', 'Levels and trees are in the plan now.'],
  ['Write the site visit report', 1, 'open', 'low', 'Use the template in the Library.']
];
/** What a computer would tell about a folder: everything in it, sorted by its id. */
function contentsOf(folder: SampleFolder, modifiedAt: string) {
  const key = `${folder.studio}/${folder.place}`;
  const dirs = [...new Set(folder.files.flatMap(({ path }) => path.split('/').slice(0, -1).map((_, k, parts) => parts.slice(0, k + 1).join('/'))))];
  return [...dirs.map((path) => ({ path, size: undefined as number | undefined })), ...folder.files.map((f) => ({ path: f.path, size: f.bytes().length }))]
    .map(({ path, size }) => ({ id: sampleId(`${key}/${path}`), identityId: sampleId(`${key}/${path}#`), relativePath: path, isDirectory: size === undefined, ...(size === undefined ? {} : { sizeBytes: size }), modifiedAt })).sort((x, y) => (x.id < y.id ? -1 : 1));
}

/**
 * The folder with the fees, open to Ananya only beside the people with Full Access. A studio that was made by an earlier version gets
 * it when it opens the next time. It is done once, so somebody who changes who may open it keeps what they chose.
 */
export async function addFeesFolder(api: string, tokenFor: (email: string, name: string) => string, linked: readonly LinkedSample[]): Promise<void> {
  const people = buildPopulatedAccounts(), owner = people[0]!;
  const folder = studioFolders(people.map(({ index, displayName, orgIndex }) => ({ index, name: displayName, studio: orgIndex })))[0]!;
  const connectionId = linked.find((one) => one.studio === folder.studio && one.place === folder.place)?.connectionId;
  if (!connectionId) return;
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(api + path, { method, headers: { Authorization: `Bearer ${tokenFor(owner.email, owner.displayName)}`, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: (await res.json().catch(() => null)) as Json };
  };
  const place = `/v1/sources/inclusions/${sampleId(`${folder.studio}/${folder.place}/${FEES}`)}/access`;
  if ((await call('GET', place)).status === 404) await call('POST', `/v1/sources/connections/${connectionId}/contents`, { items: contentsOf(folder, new Date().toISOString()), after: null, upTo: null });
  await call('PUT', place, { everyone: false, membershipIds: [member(6)], teamIds: [] });
}

/**
 * Fills the studios the way people do: through the API, as the person who would have done it. So every rule of the app holds,
 * colleagues get their notifications, and other computers hear of it.
 */
export async function fillPopulatedStudios(api: string, tokenFor: (email: string, name: string) => string, say: (text: string) => void): Promise<LinkedSample[]> {
  const people = buildPopulatedAccounts();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const call = async (person: number, method: string, path: string, body?: unknown): Promise<Json> => {
    const { email, displayName } = people[person - 1]!;
    const res = await fetch(api + path, { method, headers: { Authorization: `Bearer ${tokenFor(email, displayName)}`, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : null;
  };
  /** Several at a time, in the order of the list. */
  const each = async <T>(list: readonly T[], run: (item: T, index: number) => Promise<unknown>, atOnce = 6) => { for (let i = 0; i < list.length; i += atOnce) await Promise.all(list.slice(i, i + atOnce).map((item, k) => run(item, i + k))); };
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString('en-CA', { timeZone: zone });
  const at = (offset: number, hour: number, minutes = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); d.setHours(hour, minutes, 0, 0); return d.toISOString(); };
  /** The next working day, so nobody has a site visit on a Sunday. */
  const working = (offset: number) => { const d = new Date(Date.now() + offset * 86_400_000).getDay(); return offset + (d === 0 ? 1 : d === 6 ? 2 : 0); };

  say('Setting up the people...');
  const { terms } = await call(1, 'GET', '/v1/auth/entry-config');
  await each(people, async ({ index }) => {
    await call(index, 'POST', '/v1/auth/accept-terms', { termsVersion: terms.version });
    await call(index, 'PATCH', '/v1/profile/preferences', { onboarding: { guide: 'done' } });
    await call(index, 'PATCH', '/v1/profile/me', { designation: DESIGNATIONS[index - 1], phone: `+91 98400 ${String(20100 + index * 37)}` });
  });

  say('Setting up the studios...');
  const owners = [1, 19, 25];
  const crews = [[3, 4, 5, 6, 7, 8, 9, 10, 11, 12], [20, 21, 22, 23], [26, 27, 28, 29]];
  const teamPlan: Array<Array<[string, number[]]>> = [[['Design', [5, 6, 7, 8, 9, 10]], ['Site', [3, 12, 7]], ['Drawings', [11, 6, 10]]], [['Interiors', [21, 22, 23]]], [['Landscape', [27, 28, 29]]]];
  const teams: string[][] = [[], [], []];
  for (const [s, owner] of owners.entries()) {
    await call(owner, 'POST', '/v1/sources/orgs/stages', { stages: SAMPLE_STAGES.map((label, sortOrder) => ({ label, sortOrder, isActive: true })) });
    for (const [name, inTeam] of teamPlan[s]!) {
      const { teamId } = await call(owner, 'POST', '/v1/teams', { name });
      await call(owner, 'POST', `/v1/teams/${teamId}/members`, { membershipIds: inTeam.map(member) });
      teams[s]!.push(teamId);
    }
    const mine = STUDIO_PROJECT_NAMES.map((name, i) => ({ name, i })).filter(({ i }) => projectStudio(i) === s);
    const groups: Array<[string, (i: number) => boolean]> = s === 0 ? [['Homes', (i) => [0, 1, 2, 5, 11].includes(i)], ['Public buildings', (i) => [3, 7, 8, 12, 13].includes(i)], ['Work and care', () => true]] : [[s === 1 ? 'Interiors' : 'Landscape and city', () => true]];
    const placed = new Set<number>();
    for (const [name, belongs] of groups) {
      const { id: sectionId } = await call(owner, 'POST', '/v1/projects/hierarchy/sections', { name });
      for (const { i } of mine.filter(({ i: n }) => !placed.has(n) && belongs(n))) { placed.add(i); if (i !== 14) await call(owner, 'POST', `/v1/projects/${project(i)}/hierarchy/move`, { sectionId, subsectionId: null }); }
    }
  }

  const live = STUDIO_PROJECT_NAMES.map((name, i) => ({ name, i, s: projectStudio(i) })).filter(({ i }) => i !== 14);
  const crewOf = (i: number, s: number, k: number) => crews[s]![(i + k * 3) % crews[s]!.length]!;
  const taskIds = new Map<number, string[]>();
  say('Writing Tasks and Notes...');
  await each(live, async ({ name, i, s }) => {
    const owner = owners[s]!;
    await call(owner, 'PUT', `/v1/projects/${project(i)}/about`, { content: `<p>${name} is built around light, shade and local material.</p><p>The client wants to move in within eighteen months.</p>`, expectedAboutRevision: 1 });
    await call(owner, 'PUT', `/v1/projects/${project(i)}/linked-teams/${teams[s]![i % teams[s]!.length]}`, { level: 'edit' });
    await call(owner, 'POST', `/v1/projects/${project(i)}/team/members`, { membershipIds: [crewOf(i, s, 0), crewOf(i, s, 1)].map(member), level: 'edit' });
    // The people of the studio's own Contacts: the first ninety belong to the first studio, then thirty to each other.
    const guests = [0, 90, 120][s]! + 1 + (i % 9) * 3, firms = s * 6 + 1;
    for (const [k, role] of ['Client', 'Structural engineer', 'Site manager'].entries()) await call(owner, 'POST', `/v1/projects/${project(i)}/contacts`, { contactKind: 'person', contactId: uuid('c1000001', guests + k), projectRole: role });
    await call(owner, 'POST', `/v1/projects/${project(i)}/contacts`, { contactKind: 'company', contactId: uuid('c2000001', firms + (i % 6)), projectRole: 'Builder' });
    const made: string[] = [];
    for (const [k, [title, days, status, priority, description]] of TASKS.entries()) {
      if (k >= 5 && i % 2) continue;
      const { task } = await call(k % 2 ? crewOf(i, s, 0) : owner, 'POST', '/v1/tasks', { idempotencyKey: `fill-${i}-${k}`, title, status, priority, description, projectId: project(i), dueDate: day(days + (i % 4)), ...(days > 1 ? { startDate: day(days - 1) } : {}),
        assigneeMembershipIds: [...new Set([crewOf(i, s, k), ...(k === i % 5 ? [owner] : [])])].map(member) });
      made.push(task.id);
    }
    taskIds.set(i, made);
    await call(crewOf(i, s, 1), 'POST', `/v1/tasks/${made[0]}/comments`, { body: 'The plan is ready. I send it after lunch.', idempotencyKey: crypto.randomUUID() });
    await call(owner, 'POST', `/v1/tasks/${made[0]}/comments`, { body: 'Please add the north arrow first.', idempotencyKey: crypto.randomUUID() });
  });

  say('Planning Meetings...');
  const schedule = async (person: number, item: Record<string, unknown>) => {
    const made = (await call(person, 'POST', '/v1/schedule', { isAllDay: false, timezone: zone, description: '', location: '', linkUrl: '', isOrgWide: false, participants: [], ...item })).item as { id: string };
    if ((item.participants as unknown[] | undefined)?.length) await call(person, 'POST', `/v1/schedule/${made.id}/send`, { operationId: crypto.randomUUID(), ...(item.recurrenceRule ? { recurrenceScope: 'entire_series' } : {}) });
    return made.id;
  };
  const guests = (list: number[]) => [...new Set(list)].map((n) => ({ kind: 'member', membershipId: member(n), role: 'required' }));
  for (const [s, owner] of owners.entries()) {
    const everyone = people.filter((p) => p.orgIndex === s && p.index !== owner).map((p) => p.index);
    await schedule(owner, { itemKind: 'meeting', title: 'Studio round', startsAt: at(working(1), 9), endsAt: at(working(1), 9, 30), location: 'Big table', participants: guests(everyone), recurrenceRule: { frequency: 'weekly', interval: 1, endKind: 'count', count: 8 } });
    await schedule(owner, { itemKind: 'event', title: 'Studio lunch', startsAt: at(working(4), 13), endsAt: at(working(4), 14), location: 'Roof terrace', isOrgWide: true });
  }
  await each(live, async ({ name, i, s }) => {
    const lead = crewOf(i, s, 0), with_ = [owners[s]!, crewOf(i, s, 1), crewOf(i, s, 2)].filter((n) => n !== lead);
    const soon = await schedule(lead, { itemKind: 'meeting', title: `${name}: design review`, startsAt: at(working(i % 6), 10 + (i % 6)), endsAt: at(working(i % 6), 11 + (i % 6)), location: 'Room 2', projectId: project(i), participants: guests(with_) });
    await call(lead, 'PATCH', `/v1/meetings/${soon}/content`, { docKind: 'agenda', contentHtml: '<ul><li>Ground floor plan</li><li>Stone for the court</li><li>What the engineer needs</li></ul>', expectedRevision: 1 });
    if (i % 3 === 0) {
      const past = await schedule(lead, { itemKind: 'meeting', title: `${name}: client meeting`, startsAt: at(-3 - (i % 5), 15), endsAt: at(-3 - (i % 5), 16), location: 'At the client', projectId: project(i), participants: guests(with_) });
      await call(lead, 'PATCH', `/v1/meetings/${past}/content`, { docKind: 'minutes', contentHtml: '<p>The client agrees with the plan.</p><ul><li>The court stays open to the sky</li><li>Send samples of the stone</li></ul>', expectedRevision: 1 });
    }
    if (i % 2 === 0) await schedule(lead, { itemKind: 'event', title: `Site visit ${name}`, startsAt: at(working(2 + (i % 5)), 8, 30), endsAt: at(working(2 + (i % 5)), 10), location: 'On site', projectId: project(i), participants: guests(with_.slice(0, 1)) });
  }, 4);

  say('Starting the Chats...');
  const talk = async (starter: number, room: Record<string, unknown>, lines: Array<[person: number, text: string, references?: Array<{ kind: string; id: string }>]>) => {
    const { id: conversationId } = await call(starter, 'POST', '/v1/chat/conversations', room);
    for (const [person, body, references = []] of lines) await call(person, 'POST', `/v1/chat/conversations/${conversationId}/messages`, { id: crypto.randomUUID(), body, references });
  };
  for (const { name, i, s } of live.filter(({ i: n }) => [0, 1, 2, 3, 15, 16, 21, 22].includes(n))) {
    const [a, b, c] = [crewOf(i, s, 0), crewOf(i, s, 1), crewOf(i, s, 2)], owner = owners[s]!;
    await talk(a, { kind: 'project', projectId: project(i) }, [[a, `The first floor of ${name} is in the folder now.`], [owner, 'Thank you. The stair looks better this way.'], [b, 'I check the door widths today.', [{ kind: 'task', id: taskIds.get(i)![2]! }]], [c, 'The client asked for one more sample of the stone.'], [owner, 'Then we show both on Thursday.']]);
  }
  await talk(5, { kind: 'team', teamId: teams[0]![0]! }, [[5, 'Good morning. Who can join the site visit tomorrow?'], [6, 'I can.'], [8, 'Me too, from ten o’clock.']]);
  await talk(1, { kind: 'group', title: 'Office trip', accountIds: [2, 3, 5, 8, 12].map(account) }, [[2, 'Chettinad or Auroville?'], [5, 'Auroville. The new hall is finished.'], [8, 'Auroville!'], [1, 'Then it is Auroville. I ask for a bus.']]);
  for (const [a, b, lines] of [[1, 2, ['Did the bank answer?', 'Yes, all fine. I signed it.']], [1, 5, ['Can you look at the beam before four?', 'Yes, I call the engineer now.', 'He says 450 mm is enough.']], [2, 4, ['Two people are on leave next week.', 'I move the drawings to Friday.']], [5, 6, ['Is the section ready?', 'Almost. Ten minutes.']], [3, 12, ['How is the site?', 'The slab is dry. Photos come tonight.']], [19, 20, ['The fabric samples are here.', 'I collect them at noon.']], [25, 26, ['The city wants the plan by Monday.', 'It is on your table.']]] as Array<[number, number, string[]]>)
    await talk(a, { kind: 'direct', accountId: account(b) }, lines.map((text, k): [number, string] => [k % 2 ? b : a, text]));

  say('Putting the files in place...');
  const linked: LinkedSample[] = [];
  const folders = studioFolders(people.map(({ index, displayName, orgIndex }) => ({ index, name: displayName, studio: orgIndex })));
  await each(folders, async (folder) => {
    const s = STUDIO_ORGS.findIndex((org) => org.name === folder.studio), owner = folder.person ?? owners[s]!;
    const key = `${folder.studio}/${folder.place}`, contextId = folder.person ? account(folder.person) : folder.projectIndex === undefined ? STUDIO_ORGS[s]!.id : project(folder.projectIndex);
    const { connectionId } = await call(owner, 'POST', '/v1/sources', { providerKind: 'local_fs', displayName: folder.name, providerAccountRef: 'project-folder', deviceId: sampleId('sample-computer'), scopeOwnership: folder.person ? 'personal' : 'organisation' });
    await call(owner, 'POST', '/v1/sources/inclusions', { connectionId, ...(folder.projectIndex === undefined ? {} : { projectId: contextId }), sectionScope: folder.section, id: sampleId(key), localIdentityId: sampleId(`${key}#`), isFolderRoot: true, isDirectory: true, displayNameSnapshot: folder.name });
    const items = contentsOf(folder, at(-2, 12));
    await call(owner, 'POST', `/v1/sources/connections/${connectionId}/contents`, { items, after: null, upTo: null });
    for (const file of folder.files) {
      const details = folder.section === 'work_space' ? { description: file.description, stage: file.stage, progress: file.progress, referenceNumber: file.number } : { description: file.description };
      if (Object.values(details).some(Boolean)) await call(owner, 'PATCH', `/v1/sources/inclusions/${sampleId(`${key}/${file.path}`)}/metadata`, details);
    }
    linked.push({ orgId: STUDIO_ORGS[s]!.id, contextId, section: folder.section, connectionId, studio: folder.studio, place: folder.place });
  });

  say('Making Boards...');
  const boards: Array<[number, number[], string, number]> = [[1, [2, 5, 8], 'Courtyard ideas', 0], [5, [6, 8], 'Brick and light', 1], [8, [1, 9], 'Colours and fabric', 2], [19, [21, 22], 'Hotel lobby mood', 15], [25, [27, 28], 'Riverwalk ideas', 22],
    ...people.map(({ index, orgIndex }): [number, number[], string, number] => [index, [], ['My ideas', 'Details I like', 'For the next review'][index % 3]!, orgIndex === 0 ? index % 14 : orgIndex === 1 ? 15 + (index % 6) : 21 + (index % 4)])];
  await each(boards, async ([person, with_, name, i]) => {
    const board = await call(person, 'POST', '/v1/boards', { name });
    const boardId = (board.board?.id ?? board.id) as string;
    const put = (item: Record<string, unknown>) => call(person, 'POST', `/v1/visual-boards/${boardId}/items`, item);
    await put({ kind: 'note', x: 60, y: 60, width: 300, payload: { title: 'The idea', content: 'A quiet room in the middle, with one tree and water.' } });
    await put({ kind: 'sticky_note', x: 400, y: 60, width: 200, payload: { text: 'Ask for the tree survey', color: '#FFF4C4' } });
    await put({ kind: 'sticky_note', x: 640, y: 60, width: 200, payload: { text: 'Stone: honed, not polished', color: '#FFF4C4' } });
    if (people[person - 1]!.projectGrant !== 'none') await put({ kind: 'cwos_record', x: 60, y: 260, width: 260, sourceTargetKind: 'project', sourceTargetId: project(i), sourceProjectId: project(i), payload: { label: STUDIO_PROJECT_NAMES[i] } });
    if (with_.length) await put({ kind: 'cwos_record', x: 360, y: 260, width: 260, sourceTargetKind: 'task', sourceTargetId: taskIds.get(i)![1], sourceProjectId: project(i), payload: { label: 'Choose the stone for the court' } });
    for (const other of with_) await call(person, 'POST', `/v1/visual-boards/${boardId}/shares`, { accountId: account(other), accessLevel: 'edit' });
  });
  for (const person of [1, 2, 3, 5, 8, 19, 25]) await call(person, 'POST', '/v1/reminders', { description: 'Send the hours of this week', localDate: day(working(3)), localTime: '16:00', timezone: zone });
  return linked;
}
