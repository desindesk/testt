const PROJECT_NAMES = [
  'Riverside Pavilion',
  'Northlight Tower',
  'Harbor Loft',
  'Solstice Gallery',
  'Cedar Courtyard',
  'Atrium Studio',
  'Glasshouse Annex',
  'Masonry Workshop',
  'Botanical Conservatory',
  'Timber Bridge'
];

const TEAM_NAMES = [
  'Architecture',
  'Interiors',
  'Landscape',
  'Structural',
  'Lighting Design',
  'BIM & CAD',
  'Client Delivery',
  'Sustainability',
  'Visualisation',
  'Site Supervision'
];

const INVITE_EMAILS = [
  'ava.lindqvist@studio.example',
  'marcus.chen@studio.example',
  'priya.nair@studio.example',
  'lucas.meyer@studio.example',
  'sofia.rossi@studio.example',
  'daniel.okafor@studio.example',
  'hana.sato@studio.example',
  'mateo.silva@studio.example',
  'claire.dubois@studio.example',
  'noah.patel@studio.example'
];

const TASK_TITLES = [
  'Finalize Level 1 floorplan CAD',
  'Review facade glazing specifications',
  'Coordinate structural beam loads',
  'Prepare client material sample board',
  'Update lighting fixture schedule',
  'Submit municipal permit package',
  'Audit fire egress compliance',
  'Refine courtyard landscape grading',
  'Deliver 3D exterior daylight renders',
  'Sign off acoustic ceiling details'
];

const MEETING_TITLES = [
  'Weekly Design Crit',
  'Client Schematic Review',
  'Structural Coordination Sync',
  'Material Palette Sign-off',
  'Permit Submission Walkthrough',
  'Lighting Consultant Workshop',
  'Site Walk & Measurements',
  'Budget & Scope Alignment',
  'Sustainability & LEED Review',
  'Construction Handover Prep'
];

const COMPANY_NAMES = [
  'Nordic Timber Supply',
  'Apex Structural Engineers',
  'Lumina Architectural Lighting',
  'Helios Glass & Facades',
  'Terra Landscape Collective',
  'Vanguard Acoustics',
  'Solstice Stone & Masonry',
  'Meridian MEP Consultants',
  'Craftline Custom Millwork',
  'Horizon General Contractors'
];

const BOARD_NAMES = [
  'Facade Material Moodboard',
  'Interior Lighting Concepts',
  'Courtyard Planting Palette',
  'Lobby Stone & Timber Finishes',
  'Roofline Massing Studies',
  'Acoustic Panel References',
  'Furniture & Fixtures Schedule',
  'Wayfinding & Signage System',
  'Exterior Daylight Perspectives',
  'Site Context & Urban Fabric'
];

async function safePost(url: string, body: unknown): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export interface DemoSeedSummary {
  projects: number;
  teams: number;
  invites: number;
  tasks: number;
  meetings: number;
  events: number;
  reminders: number;
  notes: number;
  companies: number;
  boards: number;
  storageConnections: number;
}

export async function populateDevDemoData(orgId: string | null): Promise<DemoSeedSummary> {
  const summary: DemoSeedSummary = {
    projects: 0,
    teams: 0,
    invites: 0,
    tasks: 0,
    meetings: 0,
    events: 0,
    reminders: 0,
    notes: 0,
    companies: 0,
    boards: 0,
    storageConnections: 3
  };

  // 1. Projects (10)
  const projectIds: string[] = [];
  for (const name of PROJECT_NAMES) {
    const created = await safePost('/v1/projects', { idempotencyKey: crypto.randomUUID(), name });
    const id = (created as { id?: string; projectId?: string; project?: { id?: string } } | null)?.projectId
      ?? (created as { id?: string } | null)?.id
      ?? (created as { project?: { id?: string } } | null)?.project?.id;
    if (id) {
      projectIds.push(id);
      summary.projects += 1;
    }
  }

  // Fallback to existing projects if needed
  if (projectIds.length === 0) {
    try {
      const res = await fetch('/v1/projects', { credentials: 'include' });
      if (res.ok) {
        const list = (await res.json()) as { projects?: Array<{ id: string }> };
        for (const p of list.projects ?? []) projectIds.push(p.id);
      }
    } catch {
      // ignore
    }
  }

  // 2. Teams (10)
  for (const name of TEAM_NAMES) {
    const res = await safePost('/v1/teams', { name });
    if (res) summary.teams += 1;
  }

  // 3. People Invitations (10)
  if (orgId) {
    for (const email of INVITE_EMAILS) {
      const res = await safePost(`/v1/orgs/${encodeURIComponent(orgId)}/invite`, { email, role: 'member' });
      if (res) summary.invites += 1;
    }
  }

  const now = Date.now();
  const dayMs = 86_400_000;

  // 4. Tasks (10)
  const statuses = ['not_started', 'in_progress', 'completed'] as const;
  const priorities = ['low', 'medium', 'high', 'urgent'] as const;
  for (let i = 0; i < TASK_TITLES.length; i += 1) {
    const projectId = projectIds[i % Math.max(1, projectIds.length)] ?? null;
    const dueDate = new Date(now + (i + 1) * dayMs).toISOString().slice(0, 10);
    const res = await safePost('/v1/tasks', {
      title: TASK_TITLES[i],
      description: `Detailed studio deliverable for ${PROJECT_NAMES[i % PROJECT_NAMES.length]}.`,
      projectId,
      status: statuses[i % statuses.length],
      priority: priorities[i % priorities.length],
      dueDate
    });
    if (res) summary.tasks += 1;
  }

  // 5. Meetings (10)
  for (let i = 0; i < MEETING_TITLES.length; i += 1) {
    const projectId = projectIds[i % Math.max(1, projectIds.length)] ?? null;
    const startsAt = new Date(now + (i + 1) * dayMs + 3_600_000).toISOString();
    const endsAt = new Date(now + (i + 1) * dayMs + 7_200_000).toISOString();
    const res = await safePost('/v1/meetings', {
      title: MEETING_TITLES[i],
      projectId,
      startsAt,
      endsAt,
      agenda: `Review progress, drawings, and next milestones for ${PROJECT_NAMES[i % PROJECT_NAMES.length]}.`
    });
    if (res) summary.meetings += 1;
  }

  // 6. Schedule Events (10) & Reminders (10)
  for (let i = 0; i < 10; i += 1) {
    const projectId = projectIds[i % Math.max(1, projectIds.length)] ?? null;
    const startsAt = new Date(now + i * dayMs + 3_600_000).toISOString();
    const endsAt = new Date(now + i * dayMs + 5_400_000).toISOString();
    const ev = await safePost('/v1/schedule/events', {
      title: `${PROJECT_NAMES[i]} — Milestone Check`,
      projectId,
      startsAt,
      endsAt,
      isAllDay: false
    });
    if (ev) summary.events += 1;

    const rem = await safePost('/v1/reminders', {
      description: `Follow up on ${TASK_TITLES[i]}`,
      remindAt: startsAt,
      timezone: 'UTC'
    });
    if (rem) summary.reminders += 1;
  }

  // 7. Project Notes (10)
  for (let i = 0; i < 10; i += 1) {
    const projectId = projectIds[i % Math.max(1, projectIds.length)];
    if (!projectId) continue;
    const res = await safePost(`/v1/projects/${encodeURIComponent(projectId)}/notes`, {
      title: `Design Note ${i + 1} — ${PROJECT_NAMES[i]}`,
      content: `Key architectural observations, client preferences, and material notes for ${PROJECT_NAMES[i]}.`
    });
    if (res) summary.notes += 1;
  }

  // 8. Contacts — Companies (10)
  for (let i = 0; i < COMPANY_NAMES.length; i += 1) {
    const res = await safePost('/v1/contacts/companies', {
      name: COMPANY_NAMES[i],
      category: 'Consultant',
      email: `hello@${COMPANY_NAMES[i]!.toLowerCase().replace(/[^a-z0-9]+/g, '')}.example`,
      phone: `+1 555-01${String(i + 10).padStart(2, '0')}`
    });
    if (res) summary.companies += 1;
  }

  // 9. Visual Boards (10)
  for (let i = 0; i < BOARD_NAMES.length; i += 1) {
    const projectId = projectIds[i % Math.max(1, projectIds.length)] ?? null;
    const res = await safePost('/v1/visual-boards', {
      title: BOARD_NAMES[i],
      projectId
    });
    if (res) summary.boards += 1;
  }

  // 10. Storage Connections (3)
  try {
    localStorage.setItem(
      'cwos-storage-connections',
      JSON.stringify([
        { id: 'conn-local-1', name: 'Studio Projects Drive (Local Real Storage)', kind: 'local', location: 'C:\\Users\\ADMIN\\Desktop\\final test\\New folder\\demo-studio-storage', status: 'connected', writable: true },
        { id: 'conn-nas-1', name: 'Studio NAS Share', kind: 'nas', location: '\\\\STUDIO-NAS\\Projects', status: 'connected', writable: true },
        { id: 'conn-cloud-1', name: 'Studio Google Drive', kind: 'cloud', location: 'C:\\Users\\Studio\\Google Drive\\Projects', status: 'connected', writable: true, providerLabel: 'Google Drive' }
      ])
    );
  } catch {
    // ignore
  }

  return summary;
}
