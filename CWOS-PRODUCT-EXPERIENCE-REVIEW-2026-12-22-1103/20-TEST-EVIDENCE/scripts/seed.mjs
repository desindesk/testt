// Adds realistic studio data (via the app's own API) to Meridian Architecture Studio in the local "populate" QA server.
// Test identities and password come from apps/desktop/demo-server/studio-populate-seed.ts.
import fs from 'node:fs';
import crypto from 'node:crypto';
const BASE = process.env.CWOS_BASE ?? 'http://127.0.0.1:47321';
const seedSrc = fs.readFileSync('apps/desktop/demo-server/studio-populate-seed.ts', 'utf8');
const PASSWORD = /DEFAULT_PASSWORD = '([^']+)'/.exec(seedSrc)[1];
const id = (p, n) => `${p}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const project = (n) => id('d0000001', n), member = (n) => id('c0000001', n), account = (n) => id('b0000001', n);
const jars = new Map(); let failures = 0;
async function login(email) {
  const r = await fetch(`${BASE}/v1/auth/login/email`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) });
  if (!r.ok) throw new Error(`login ${email} ${r.status} ${await r.text()}`);
  jars.set(email, r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '));
}
const as = (email) => async (method, url, body) => {
  const r = await fetch(`${BASE}${url}`, { method, headers: { 'content-type': 'application/json', cookie: jars.get(email) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) { failures++; console.log('FAIL', method, url, r.status, text.slice(0, 220)); return null; }
  return text ? JSON.parse(text) : {};
};
const OWNER = 'owner@meridian-arch.test', LEAD = 'architect1@meridian-arch.test', EDIT = 'architect2@meridian-arch.test';
for (const e of [OWNER, LEAD, EDIT]) await login(e);
const o = as(OWNER), l = as(LEAD), e2 = as(EDIT);
const day = 86400000, now = new Date();
const at = (d, h, m = 0) => { const x = new Date(now.getTime() + d * day); x.setHours(h, m, 0, 0); return x.toISOString(); };
const date = (d) => new Date(now.getTime() + d * day).toISOString().slice(0, 10);
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const out = {};

// Hierarchy
const live = await o('POST', '/v1/projects/hierarchy/sections', { name: 'Residential' });
const cul = await o('POST', '/v1/projects/hierarchy/sections', { name: 'Cultural & Civic' });
const com = await o('POST', '/v1/projects/hierarchy/sections', { name: 'Commercial' });
const sid = (s) => s?.sectionId ?? s?.id ?? s?.section?.id;
const sub = live && await o('POST', '/v1/projects/hierarchy/subsections', { sectionId: sid(live), name: 'Private Houses' });
const subId = sub?.subsectionId ?? sub?.id ?? sub?.subsection?.id ?? null;
for (const [n, s, ss] of [[1, live, subId], [2, live, subId], [6, live, subId], [12, live, subId], [3, live, null], [4, cul, null], [8, cul, null], [9, cul, null], [13, cul, null], [5, com, null], [11, com, null]])
  if (s) await o('POST', `/v1/projects/${project(n)}/hierarchy/move`, { sectionId: sid(s), subsectionId: ss });

// Teams
const teamIds = {};
for (const [name, ms] of [['Architecture', [5, 6, 7]], ['Interiors', [8, 9, 10]], ['BIM & Documentation', [11, 12]]]) {
  const t = await o('POST', '/v1/teams', { name }); const tid = t?.teamId ?? t?.id ?? t?.team?.id; teamIds[name] = tid;
  if (tid) await o('POST', `/v1/teams/${tid}/members`, { membershipIds: ms.map(member) });
}
if (teamIds.Interiors) await o('PUT', `/v1/projects/${project(1)}/linked-teams/${teamIds.Interiors}`, { level: 'edit' });
await o('POST', `/v1/projects/${project(1)}/team/members`, { membershipIds: [5, 6, 13].map(member), level: 'edit', preserveExistingDirectGrants: true });
const orgId = id('a0000001', 1);
await o('POST', `/v1/orgs/${orgId}/invite`, { email: 'new.graduate@meridian-arch.test', role: 'member' });

// Stages
await o('POST', '/v1/sources/orgs/stages', { stages: ['Concept', 'Schematic Design', 'Design Development', 'Tender', 'Construction'].map((label, i) => ({ label, sortOrder: i, isActive: true })) });

// About
const p1 = await o('GET', `/v1/projects/${project(1)}`); 
const about = await o('GET', `/v1/projects/${project(1)}/overview`).catch(() => null);
await o('PUT', `/v1/projects/${project(1)}/about`, { content: '<h2>Courtyard House</h2><p>A single-storey family house arranged around a planted courtyard. 1,450 sqm site, 320 sqm built area.</p><ul><li>Client: the Menon family</li><li>Honed Kota stone, oak louvres, lime plaster</li><li>Completion target: October 2027</li></ul>', expectedAboutRevision: about?.about?.revision ?? about?.aboutRevision ?? 1 });

// Work Space, Library
const conn = async (name) => (await o('POST', '/v1/sources', { providerKind: 'local_fs', displayName: name, providerAccountRef: 'D:/Studio', deviceId: crypto.randomUUID() }))?.connectionId;
let ino = 1000;
async function include(connectionId, scope, projectId, rel, isDirectory, meta) {
  const name = rel.split('/').pop(), parent = rel.split('/').slice(0, -1).join('/');
  const ident = await o('POST', '/v1/sources/identities', { providerKind: 'local_fs', osDeviceId: 'qa-1', osInode: String(ino++), lastVerifiedName: name, isDirectory });
  const inc = ident && await o('POST', '/v1/sources/inclusions', { connectionId, ...(projectId ? { projectId } : {}), sectionScope: scope, physicalIdentityId: ident.physicalIdentityId, isFolderRoot: true, relativePath: rel, parentRelativePath: parent, isDirectory, displayNameSnapshot: name, modifiedAtSource: at(-Math.floor(ino % 20), 15) });
  if (inc && meta) await o('PATCH', `/v1/sources/inclusions/${inc.inclusionId}/metadata`, meta);
  return inc?.inclusionId;
}
const ws = await conn('Courtyard House');
for (const f of ['01 Brief', '03 Concept', '04 Design Development', '05 Working Drawings', '05 Working Drawings/Details', '07 Renders']) await include(ws, 'work_space', project(1), f, true);
const files = [
  ['01 Brief/Client brief.pdf', 'Signed brief and accommodation schedule', 'Concept', 'Complete', 'CH-001', 'Acrobat'],
  ['01 Brief/Site survey 2026.dwg', 'Topographic survey', 'Concept', 'Complete', 'CH-002', 'AutoCAD'],
  ['03 Concept/Massing studies.skp', '', 'Concept', 'Complete', 'CH-010', 'SketchUp'],
  ['04 Design Development/Courtyard model.rvt', 'Central model', 'Design Development', 'In Progress', 'CH-100', 'Revit'],
  ['04 Design Development/Material board.psd', '', 'Design Development', 'In Progress', '', 'Photoshop'],
  ['05 Working Drawings/A-101 Ground floor plan.dwg', 'Ground floor general arrangement', 'Tender', 'In Progress', 'A-101', 'AutoCAD'],
  ['05 Working Drawings/A-102 Roof plan.dwg', '', 'Tender', 'Not Started', 'A-102', 'AutoCAD'],
  ['05 Working Drawings/A-201 Elevations.dwg', 'North and courtyard elevations', 'Tender', 'Nearly Complete', 'A-201', 'AutoCAD'],
  ['05 Working Drawings/A-301 Sections.dwg', '', null, null, 'A-301', 'AutoCAD'],
  ['05 Working Drawings/Details/D-01 Louvre fixing.dwg', 'Oak louvre head and sill', 'Tender', 'In Progress', 'D-01', 'AutoCAD'],
  ['05 Working Drawings/Details/D-02 Pool edge.dwg', '', null, null, '', 'AutoCAD'],
  ['07 Renders/Courtyard dusk.png', 'Client presentation image', 'Design Development', 'Complete', '', 'Photos'],
  ['07 Renders/Living room.png', '', null, null, '', 'Photos']
];
const incl = [];
for (const [rel, description, stage, progress, referenceNumber, detectedApplication] of files) incl.push(await include(ws, 'work_space', project(1), rel, false, { description: description || null, stage, progress, referenceNumber: referenceNumber || null, detectedApplication }));
const docs = await conn('Courtyard House documents');
await include(docs, 'project_documents', project(1), 'Contracts', true);
for (const f of ['Contracts/Appointment letter.pdf', 'Planning permission.pdf', 'Fee proposal.docx']) await include(docs, 'project_documents', project(1), f, false);
const plib = await conn('Courtyard references');
for (const [f, d] of [['Precedents', true], ['Precedents/Bawa courtyard.jpg', false], ['Precedents/Kota stone paving.jpg', false], ['Louvre supplier data.pdf', false]]) await include(plib, 'project_library', project(1), f, d);
const lib = await conn('Studio Library');
for (const [f, d] of [['Standard Details', true], ['Standard Details/Door types.dwg', false], ['Standard Details/Window types.dwg', false], ['Templates', true], ['Templates/Meeting minutes.docx', false], ['Material Specs', true], ['Material Specs/Lime plaster.pdf', false], ['Office manual.pdf', false]]) await include(lib, 'organisation_library', null, f, d);

// Tasks
const task = async (by, b) => { const r = await by('POST', '/v1/tasks', b); return r?.taskId ?? r?.id ?? r?.task?.id; };
const A = (...n) => n.map((x) => ({ kind: 'member', membershipId: member(x) }));
globalThis.taskShape = null;
const tasks = [
  ['Issue A-101 for tender review', 1, 'in_progress', 'high', -3, [5]], ['Confirm louvre fixing with fabricator', 1, 'open', 'medium', 0, [5]],
  ['Update roof plan drainage falls', 1, 'open', 'high', 2, [6]], ['Prepare client material board', 1, 'in_progress', 'none', 4, [5, 6]],
  ['Coordinate structural openings', 4, 'open', 'high', 1, [5]], ['Review acoustic consultant report', 4, 'in_progress', 'medium', 6, [5]],
  ['Photograph site progress', 2, 'open', 'low', null, [5]], ['Check planning conditions', 1, 'open', 'none', null, []],
  ['Order stone samples', 1, 'completed', 'medium', -5, [5]], ['Book site visit with engineer', 3, 'open', 'medium', 9, [5]]];
out.tasks = [];
for (const [title, p, status, priority, due, who] of tasks) out.tasks.push(await task(l, { title, projectId: project(p), status, priority, dueDate: due === null ? null : date(due), description: `For ${title.toLowerCase()}. See the current drawing set.`, assigneeMembershipIds: who.map(member) }));
await task(l, { title: 'Renew professional indemnity cover', status: 'open', priority: 'medium', dueDate: date(12), assigneeMembershipIds: [] });
if (out.tasks[0]) { await e2('POST', `/v1/tasks/${out.tasks[0]}/comments`, { body: 'Grid lines updated. Please check the north wall setting-out.' }); await l('POST', `/v1/tasks/${out.tasks[0]}/comments`, { body: 'Thanks, checking this afternoon.' }); }

// Schedule and Meetings
const item = async (b) => { const r = await l('POST', '/v1/schedule', { timezone: tz, ...b }); return r?.itemId ?? r?.id ?? r?.item?.id; };
out.meetings = [];
for (const [title, p, d, h, len] of [['Design review: courtyard elevations', 1, 0, 16, 1], ['Client meeting: material selection', 1, 1, 11, 1.5], ['Structural coordination', 4, 1, 11, 1], ['Weekly studio crit', null, 3, 10, 1], ['Consultant kick-off', 1, -4, 14, 1], ['Planning pre-application', 4, -9, 10, 2]])
  out.meetings.push(await item({ itemKind: 'meeting', title, projectId: p ? project(p) : null, startsAt: at(d, h), endsAt: at(d, h + Math.floor(len), (len % 1) * 60), location: d === 1 ? 'Studio, Meeting room 1' : '', participants: [{ kind: 'member', membershipId: member(6) }, { kind: 'member', membershipId: member(8) }, { kind: 'external', email: 'client@studio-partner.test', displayName: 'Asha Menon' }] }));
for (const [title, d, h] of [['Site visit: Courtyard House', 0, 9], ['Tender issue deadline', 2, 17], ['Material library visit', 4, 15]]) await item({ itemKind: 'event', title, projectId: project(1), startsAt: at(d, h), endsAt: at(d, h + 1, 30) });
await item({ itemKind: 'event', title: 'Studio closed: year end', startsAt: at(9, 0), endsAt: at(10, 0), isAllDay: true, allDayStartDate: date(9), allDayEndDate: date(10) });
if (out.meetings[0]) { const w = await l('GET', `/v1/meetings/${out.meetings[0]}`); const rev = w?.agenda?.revision ?? w?.agendaRevision ?? 1;
  await l('PATCH', `/v1/meetings/${out.meetings[0]}/content`, { docKind: 'agenda', contentHtml: '<ol><li>North elevation proportions</li><li>Louvre module and fixing</li><li>Stone coursing</li></ol>', expectedRevision: rev });
  if (out.tasks[1]) await l('POST', `/v1/meetings/${out.meetings[0]}/related-tasks`, { taskId: out.tasks[1] }); }
for (const [description, d, t] of [['Call the stone supplier', 0, '17:00'], ['Send tender list to QS', 1, '09:00'], ['Check insurance certificate', -2, '10:00']]) await l('POST', '/v1/reminders', { description, localDate: date(d), localTime: t, timezone: tz });

// Contacts
const co = await o('POST', '/v1/contacts/companies', { name: 'Apex Structural Engineers', generalEmail: 'hello@apex.example', phone: '+91 98000 11111', website: 'https://apex.example', addToProject: { projectId: project(1), projectRole: 'Structural engineer' } });
const coId = co?.companyId ?? co?.id ?? co?.company?.id;
for (const [name, designation, role, c] of [['Ravi Shankar', 'Senior Engineer', 'Structural engineer', coId], ['Asha Menon', '', 'Client', null]]) await o('POST', '/v1/contacts/people', { name, designation, companyId: c ?? null, emails: [`${name.split(' ')[0].toLowerCase()}@studio-partner.test`], phones: ['+91 98000 22222'], addToProject: { projectId: project(1), projectRole: role } });

// Notes
await l('POST', `/v1/projects/${project(1)}/note-categories`, { name: 'Site' });
await l('POST', `/v1/projects/${project(1)}/notes`, { title: 'Site visit observations', content: '<p>Existing neem tree to be retained. Neighbour wall 2.4 m high on the north side.</p>' });

// Chat
const chat = async (by, b, msgs) => { const c = await by('POST', '/v1/chat/conversations', b); const cid = c?.id ?? c?.conversation?.id ?? c?.conversationId; if (cid) for (const [who, text] of msgs) await who('POST', `/v1/chat/conversations/${cid}/messages`, { id: crypto.randomUUID(), body: text }); return cid; };
await chat(l, { kind: 'direct', accountId: account(6) }, [[e2, 'Can you check the roof plan before tomorrow?'], [l, 'Yes, I will look at it after lunch.'], [e2, 'Thank you. The drainage falls changed on grid C.']]);
await chat(l, { kind: 'project', projectId: project(1) }, [[l, 'Tender set goes out on Thursday.'], [e2, 'Elevations are nearly complete.']]);
await chat(l, { kind: 'group', title: 'Louvre detail', accountIds: [account(6), account(8)] }, [[e2, 'Fabricator sent a revised fixing.']]);
console.log(JSON.stringify({ failures, teamIds, ...out }, null, 1));
