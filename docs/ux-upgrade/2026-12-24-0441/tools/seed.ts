import crypto from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { acceptTerms, persona, post, startOwner } from '../../../../tests/e2e/adaptive-ui-helpers';

export const at = (dayOffset: number, hour: number, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};
const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** A small architecture studio with invented people and files. */
export async function seedStudio(page: Page, request: APIRequestContext) {
  await startOwner(page, request, 'asha.rao@meridian.test', 'Asha Rao', 'Studio Meridian');
  const project = async (name: string) => (await post<{ projectId: string }>(page, '/v1/projects', { name, idempotencyKey: crypto.randomUUID() })).projectId;
  const projectId = await project('Courtyard House');
  const others = [await project('Harbour Pavilion'), await project('Civic Library')];
  await post(page, '/v1/sources/orgs/stages', { stages: ['Concept', 'Design Development', 'Tender', 'Construction'].map((label, sortOrder) => ({ label, sortOrder, isActive: true })) });
  const { connectionId } = await post<{ connectionId: string }>(page, '/v1/sources', { providerKind: 'local_fs', displayName: 'Courtyard House', providerAccountRef: 'local:courtyard', deviceId: crypto.randomUUID() });
  const files: Record<string, string> = {};
  let n = 0;
  const add = async (path: string, isDirectory = false) => {
    n += 1;
    const name = path.split('/').pop()!;
    const { physicalIdentityId } = await post<{ physicalIdentityId: string }>(page, '/v1/sources/identities', { providerKind: 'local_fs', osDeviceId: 'studio-pc', osInode: String(n), lastVerifiedName: name, isDirectory });
    files[name] = (await post<{ inclusionId: string }>(page, '/v1/sources/inclusions', {
      connectionId, projectId, sectionScope: 'work_space', physicalIdentityId, isFolderRoot: false, isDirectory,
      relativePath: path, parentRelativePath: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
    })).inclusionId;
  };
  for (const folder of ['01 Brief', '03 Concept', '04 Design Development', '05 Working Drawings']) await add(folder, true);
  for (const file of ['01 Brief/Client brief.pdf', '01 Brief/Site survey.dwg', '03 Concept/Massing studies.skp', '03 Concept/Courtyard section.pdf', '04 Design Development/A-101 Ground floor.dwg', '04 Design Development/A-102 First floor.dwg', '04 Design Development/A-201 Sections.dwg', '05 Working Drawings/Door schedule.xlsx', '05 Working Drawings/Window details.dwg', 'Material board.psd']) await add(file);
  const { activeMembership } = (await (await page.request.get('/v1/auth/bootstrap')).json()) as { activeMembership: { orgId: string; membershipId: string } };
  const assigneeMembershipIds = [activeMembership.membershipId];
  for (const [title, due, priority] of [['Issue tender drawings', 1, 'high'], ['Check stair headroom', 0, 'medium'], ['Call the structural engineer', -2, 'high'], ['Update door schedule', 4, 'low'], ['Print site boards', 9, 'none']] as const) {
    await post(page, '/v1/tasks', { title, projectId, dueDate: day(due), priority, assigneeMembershipIds });
  }
  const event = (title: string, startsAt: string, endsAt: string, itemKind: 'event' | 'meeting' = 'event') => post(page, '/v1/schedule', { itemKind, title, startsAt, endsAt, projectId });
  await event('Client meeting', at(0, 11), at(0, 12, 30), 'meeting');
  await event('Structural review', at(0, 11), at(0, 12));
  await event('Facade call', at(0, 11, 30), at(0, 12));
  await event('Site visit', at(1, 9), at(1, 11));
  await event('Design review', at(3, 15), at(3, 16), 'meeting');
  for (const [title, content] of [['Project brief', '<p>A house around a courtyard for a family of five.</p>'], ['Client meeting notes', '<p>Prefers local stone.</p>'], ['Material ideas', '<p>Lime plaster, teak, terrazzo.</p>']]) {
    await post(page, `/v1/projects/${projectId}/notes`, { title, content });
  }
  for (const name of ['Courtyard references', 'Material palette', 'Competition boards']) await post(page, '/v1/boards', { name });
  const { companyId } = await post<{ companyId: string }>(page, '/v1/contacts/companies', { name: 'Nair Structures', emails: ['office@nair.test'], phones: ['+91 80 5550 1200'] }).catch(() => ({ companyId: null as unknown as string }));
  for (const [i, name] of ['Anita Desai', 'Bharat Shah', 'Chitra Menon', 'Dev Patel', 'Farah Khan', 'Gopal Iyer', 'Meera Nair', 'Ravi Kumar', 'Sara Thomas'].entries()) {
    await post(page, '/v1/contacts/people', { name, designation: ['Structural engineer', 'Contractor', 'Lighting designer'][i % 3], companyId: i % 3 === 0 ? companyId ?? null : null, emails: [`${name.split(' ')[0]!.toLowerCase()}@partner.test`], phones: [`+91 98450 0${1000 + i}`] });
  }
  return { projectId, others, files, orgId: activeMembership.orgId };
}

export { acceptTerms, persona, post };
