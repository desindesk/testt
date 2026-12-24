import crypto from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { post, startOwner } from './adaptive-ui-helpers';

export interface ExplorerStudio { projectId: string; projects: Record<string, string>; sections: Record<string, string>; items: Record<string, string>; connectionId: string; orgId: string }

/** One Project folder on a network drive, with its real folders and files as the desktop app would register them. */
export async function addFiles(page: Page, projectId: string | null, name: string, paths: Array<{ path: string; folder?: boolean; size?: number }>) {
  const { connectionId } = await post<{ connectionId: string }>(page, '/v1/sources', { providerKind: 'local_fs', displayName: name, providerAccountRef: `local:${projectId ?? 'mine'}`, deviceId: crypto.randomUUID(), scopeOwnership: projectId ? 'organisation' : 'personal' });
  const items: Record<string, string> = {};
  const add = async ({ path, folder = false, size }: { path: string; folder?: boolean; size?: number }) => {
    const label = path.split('/').pop() || name;
    const { physicalIdentityId } = await post<{ physicalIdentityId: string }>(page, '/v1/sources/identities', { providerKind: 'local_fs', osDeviceId: 'studio-pc', osInode: crypto.randomUUID(), lastVerifiedName: label, isDirectory: folder, ...(size ? { sizeBytes: size } : {}) });
    items[path] = (await post<{ inclusionId: string }>(page, '/v1/sources/inclusions', {
      connectionId, ...(projectId ? { projectId } : {}), sectionScope: projectId ? 'work_space' : 'personal_workspace', physicalIdentityId, isFolderRoot: !path, isDirectory: folder, relativePath: path,
      parentRelativePath: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
    })).inclusionId;
  };
  await add({ path: '', folder: true });
  // Eight at a time keeps a large folder quick without flooding the test server.
  for (let i = 0; i < paths.length; i += 8) await Promise.all(paths.slice(i, i + 8).map(add));
  return { connectionId, items };
}

/** Folders and a file the person keeps outside Projects, as the desktop app would register them. */
export async function workspaceFiles(page: Page) {
  const MB = 1024 * 1024;
  const references = await addFiles(page, null, 'References', [
    ...['Materials', 'Materials/Stone', 'Details'].map((path) => ({ path, folder: true })),
    { path: 'Materials/Stone/Granite samples.pdf', size: 3 * MB }, { path: 'Materials/Lime plaster.docx', size: 88_000 }, { path: 'Details/Window sill.dwg', size: MB }, { path: 'Details/Parapet.dwg', size: MB }, { path: 'Fee calculator.xlsx', size: 40_000 }
  ]);
  const inbox = await addFiles(page, null, 'Site photos', [{ path: 'East wall.jpg', size: 5 * MB }, { path: 'Court at noon.jpg', size: 6 * MB }]);
  const res = await page.request.patch(`/v1/sources/inclusions/${references.items['Details/Window sill.dwg']}/metadata`, { data: { description: 'Good for exposed sites', stage: 'Concept', progress: 'In Progress' } });
  if (!res.ok()) throw new Error(await res.text());
  return { references: references.items, photos: inbox.items };
}

/** The studio of the redesign brief: Projects in Sections, and one Project with nested folders. */
export async function explorerStudio(page: Page, request: APIRequestContext, email = 'mira.rao@explorer.test'): Promise<ExplorerStudio> {
  await startOwner(page, request, email, 'Mira Rao', 'Explorer Studio');
  const sections: Record<string, string> = {};
  const projects: Record<string, string> = {};
  for (const [section, places] of Object.entries({
    Architecture: { Residential: ['Hill View Villa', 'Riverside House'], Commercial: ['Market Hall', 'Studio North'] },
    Interiors: { Residential: ['Apartment 14B'], Hospitality: ['Beach House'] },
    Competitions: { '': ['City Pavilion', 'West Park'] }
  } as Record<string, Record<string, string[]>>)) {
    const { id: sectionId } = await post<{ id: string }>(page, '/v1/projects/hierarchy/sections', { name: section });
    sections[section] = sectionId;
    for (const [sub, names] of Object.entries(places)) {
      const subsectionId = sub ? (await post<{ id: string }>(page, '/v1/projects/hierarchy/subsections', { sectionId, name: sub })).id : undefined;
      if (subsectionId) sections[`${section}/${sub}`] = subsectionId;
      for (const name of names) projects[name] = (await post<{ projectId: string }>(page, '/v1/projects', { name, sectionId, ...(subsectionId ? { subsectionId } : {}), idempotencyKey: crypto.randomUUID() })).projectId;
    }
  }
  await post(page, '/v1/sources/orgs/stages', { stages: ['Concept', 'Design Development', 'Tender', 'Construction'].map((label, sortOrder) => ({ label, sortOrder, isActive: true })) });
  const projectId = projects['Hill View Villa']!;
  const MB = 1024 * 1024;
  const { connectionId, items } = await addFiles(page, projectId, 'Hill View Villa', [
    ...['01 Drawings', '01 Drawings/Floor Plans', '01 Drawings/Elevations', '02 Documents', '03 Visualisations', '04 Site records', '05 Archive'].map((path) => ({ path, folder: true })),
    { path: '01 Drawings/Floor Plans/Ground floor.dwg', size: Math.round(4.2 * MB) }, { path: '01 Drawings/Floor Plans/First floor.dwg', size: Math.round(3.9 * MB) }, { path: '01 Drawings/Floor Plans/Roof plan.pdf', size: Math.round(1.1 * MB) },
    { path: '01 Drawings/Elevations/South elevation.pdf', size: Math.round(2.3 * MB) }, { path: '02 Documents/Material schedule.xlsx', size: 48_000 }, { path: '02 Documents/Design brief.pdf', size: 310_000 },
    { path: '03 Visualisations/Courtyard.jpg', size: Math.round(7.4 * MB) }, { path: '04 Site records/Site visit.pdf', size: 640_000 }, { path: '04 Site records/முதல் தளம் – ground floor survey with a very long name that does not fit.pdf', size: 90_000 }
  ]);
  const set = async (path: string, patch: Record<string, string>) => {
    const res = await page.request.patch(`/v1/sources/inclusions/${items[path]}/metadata`, { data: patch });
    if (!res.ok()) throw new Error(`metadata ${path}: ${res.status()} ${await res.text()}`);
  };
  await set('01 Drawings/Floor Plans/Ground floor.dwg', { description: 'Living, kitchen and court at level 0', stage: 'Design Development', progress: 'In Progress', referenceNumber: 'A-101' });
  await set('01 Drawings/Floor Plans/First floor.dwg', { description: 'Bedrooms and terrace', stage: 'Design Development', progress: 'Not Started', referenceNumber: 'A-102' });
  await set('01 Drawings/Floor Plans/Roof plan.pdf', { description: 'Issued for tender', stage: 'Tender', progress: 'Complete', referenceNumber: 'A-103' });
  await set('01 Drawings/Elevations/South elevation.pdf', { stage: 'Design Development', progress: 'Nearly Complete' });
  await set('02 Documents/Design brief.pdf', { description: 'Agreed with the client in October', stage: 'Concept', progress: 'Complete' });
  const about = await page.request.put(`/v1/projects/${projectId}/about`, { data: { content: '<p>A family house on a slope, around a shaded court.</p><p>Local stone and lime plaster.</p>', expectedAboutRevision: 1 } });
  if (!about.ok()) throw new Error(`about: ${await about.text()}`);
  const { activeMembership } = (await (await page.request.get('/v1/auth/bootstrap')).json()) as { activeMembership: { orgId: string } };
  return { projectId, projects, sections, items, connectionId, orgId: activeMembership.orgId };
}
