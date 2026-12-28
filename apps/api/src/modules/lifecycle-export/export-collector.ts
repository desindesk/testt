import {
  CWOS_PACKAGE_CURRENT_VERSION,
  CWOS_PACKAGE_FORMAT_ID,
  stripRichTextToPlainText,
  type CwosExportedBoard,
  type CwosExportedContact,
  type CwosExportedFileRef,
  type CwosExportedNote,
  type CwosExportedProject,
  type CwosExportedScheduleItem,
  type CwosExportedTask,
  type CwosPackagePayload
} from '@cwos/domain';
import { AuthenticatedRequestContext } from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { PolicyService } from '../policy/policy.module';
import { AskConversationsService } from '../search-ai/ask-conversations.module';

type Row = Record<string, unknown>;

export interface SourceReference {
  inclusion_id: string;
  section_scope: string;
  display_name: string;
  availability: string;
}

export interface CollectedExport {
  /** Path inside the ZIP, and its text. */
  files: Array<{ path: string; text: string }>;
  counts: Record<string, number>;
  sources: SourceReference[];
  /** Names are left out here, because the exporter could not verify access to them. */
  unavailable: string[];
  redactions: number;
}

const safeName = (name: string, id: string) =>
  `${name.normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'untitled'}-${id.slice(0, 8)}`;

/** Quotes for CSV and neutralises cells that a spreadsheet would run as a formula. */
function csv(rows: Row[], columns: string[]): string {
  const cell = (value: unknown) => {
    const raw = value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
    const text = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [columns.join(','), ...rows.map((row) => columns.map((column) => cell(row[column])).join(','))].join('\r\n') + '\r\n';
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

/** Reads every native record a person may export (Product §25.2). It never reads file binaries, tokens or payment data. */
export class ExportCollector {
  private readonly out: CollectedExport = { files: [], counts: {}, sources: [], unavailable: [], redactions: 0 };

  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly conversations: AskConversationsService,
    private readonly auth: AuthenticatedRequestContext,
    private readonly orgId: string
  ) {}

  private async rows(sql: string, params: unknown[] = []): Promise<Row[]> {
    return (await this.db.query<Row>(sql, [this.orgId, ...params])).rows;
  }

  private count(kind: string, amount: number) {
    this.out.counts[kind] = (this.out.counts[kind] ?? 0) + amount;
  }

  private add(path: string, text: string) {
    this.out.files.push({ path, text });
  }

  /** Real files stay where they are. Only a reference goes out, and only for a source that can still be verified. */
  private async sourceManifest(base: string, where: string, params: unknown[]) {
    const rows = await this.rows(
      `SELECT si.id, si.section_scope, si.is_directory, si.relative_path, si.hidden_from_section,
              COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS name,
              sc.provider_kind, CASE WHEN si.disconnected_at IS NOT NULL THEN 'disconnected' ELSE sc.connection_state END AS availability,
              fc.description, fc.stage, fc.progress, fc.reference_number, fc.detected_application
         FROM source_inclusions si
         JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id
         JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
         LEFT JOIN section_file_contexts fc ON fc.inclusion_id = si.id AND fc.org_id = si.org_id
        WHERE si.org_id = $1 AND ${where}
        ORDER BY si.section_scope, si.relative_path, si.id`,
      params
    );
    const known = rows.map((row) => {
      const verified = row.availability === 'connected';
      if (!verified) this.out.unavailable.push(String(row.id));
      this.out.sources.push({
        inclusion_id: String(row.id), section_scope: String(row.section_scope),
        display_name: verified ? String(row.name) : '(source unavailable)', availability: String(row.availability)
      });
      return verified ? row : { id: row.id, section_scope: row.section_scope, availability: row.availability };
    });
    this.count('source_references', known.length);
    this.add(`${base}files.json`, json(known));
    this.add(`${base}files.csv`, csv(known, ['id', 'section_scope', 'name', 'relative_path', 'provider_kind', 'availability', 'description', 'stage', 'progress', 'reference_number']));
  }

  async project(projectId: string, base = ''): Promise<void> {
    const p = [projectId];
    const [project] = await this.rows(
      `SELECT p.id, p.name, p.lifecycle, p.about_content AS about, p.about_revision, p.created_at, p.updated_at,
              s.name AS section, ss.name AS subsection
         FROM projects p
         LEFT JOIN project_sections s ON s.id = p.section_id
         LEFT JOIN project_subsections ss ON ss.id = p.subsection_id
        WHERE p.org_id = $1 AND p.id = $2`, p);
    if (!project) return;
    this.count('projects', 1);
    this.add(`${base}project.json`, json(project));
    this.add(`${base}about.md`, `# ${project.name}\n\n${stripRichTextToPlainText(String(project.about ?? ''))}\n`);

    const categories = await this.rows(`SELECT id, name FROM project_note_categories WHERE org_id = $1 AND project_id = $2 ORDER BY name`, p);
    const notes = await this.rows(
      `SELECT n.id, n.title, n.content, n.category_id, c.name AS category, n.row_revision, n.updated_at,
              COALESCE((SELECT jsonb_agg(jsonb_build_object('source_inclusion_id', a.source_inclusion_id, 'mode', a.attachment_mode))
                          FROM project_note_attachments a WHERE a.note_id = n.id), '[]'::jsonb) AS attachments
         FROM project_notes n LEFT JOIN project_note_categories c ON c.id = n.category_id
        WHERE n.org_id = $1 AND n.project_id = $2 AND n.lifecycle = 'active' ORDER BY n.title`, p);
    this.count('note_categories', categories.length);
    this.count('project_notes', notes.length);
    this.add(`${base}notes.json`, json({ categories, notes }));
    for (const note of notes) {
      this.add(`${base}notes/${safeName(String(note.title), String(note.id))}.md`,
        `# ${note.title}\n\n${note.category ? `Category: ${note.category}\n\n` : ''}${stripRichTextToPlainText(String(note.content))}\n`);
    }

    const tasks = await this.rows(
      `SELECT t.id, t.title, t.status, t.priority, t.start_date, t.due_date, t.description, t.created_at, t.updated_at, t.meeting_id,
              COALESCE((SELECT jsonb_agg(COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text))
                          FROM continuity_task_assignees ta JOIN memberships m ON m.id = ta.membership_id JOIN accounts a ON a.id = m.account_id
                         WHERE ta.task_id = t.id AND ta.is_active), '[]'::jsonb) AS assignees,
              COALESCE((SELECT jsonb_agg(ot.name) FROM continuity_task_team_assignees tt JOIN org_teams ot ON ot.id = tt.team_id
                         WHERE tt.task_id = t.id AND tt.is_active), '[]'::jsonb) AS teams,
              COALESCE((SELECT jsonb_agg(jsonb_build_object('id', tc.id, 'parent_comment_id', tc.parent_comment_id, 'body', tc.body, 'created_at', tc.created_at,
                                 'author', COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text)) ORDER BY tc.created_at)
                          FROM task_comments tc JOIN accounts a ON a.id = tc.author_account_id
                         WHERE tc.task_id = t.id AND tc.deleted_at IS NULL), '[]'::jsonb) AS comments
         FROM continuity_task_records t
        WHERE t.org_id = $1 AND t.project_id = $2 AND t.lifecycle = 'active' ORDER BY t.created_at`, p);
    this.count('tasks', tasks.length);
    this.count('task_comments', tasks.reduce((sum, t) => sum + (t.comments as unknown[]).length, 0));
    this.add(`${base}tasks.json`, json(tasks));
    this.add(`${base}tasks.csv`, csv(tasks, ['id', 'title', 'status', 'priority', 'assignees', 'teams', 'start_date', 'due_date', 'description']));

    const schedule = await this.rows(
      `SELECT s.id, s.item_kind, s.title, s.status, s.starts_at, s.ends_at, s.is_all_day, s.all_day_start_date, s.all_day_end_date, s.timezone,
              s.recurrence_rule, s.location, s.link_url, s.description, s.agenda_text AS agenda, s.minutes_text AS minutes,
              COALESCE((SELECT jsonb_agg(jsonb_build_object('name', COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text), 'role', sp.participant_role, 'rsvp', sp.rsvp_status))
                          FROM continuity_schedule_participants sp JOIN memberships m ON m.id = sp.membership_id JOIN accounts a ON a.id = m.account_id
                         WHERE sp.schedule_item_id = s.id AND sp.is_active), '[]'::jsonb) AS members,
              COALESCE((SELECT jsonb_agg(ot.name) FROM schedule_team_participants st JOIN org_teams ot ON ot.id = st.team_id
                         WHERE st.schedule_item_id = s.id AND st.is_active), '[]'::jsonb) AS teams,
              COALESCE((SELECT jsonb_agg(jsonb_build_object('name', e.display_name, 'email', e.email, 'role', e.participant_role, 'rsvp', e.rsvp_status))
                          FROM schedule_external_participants e WHERE e.schedule_item_id = s.id AND e.is_active), '[]'::jsonb) AS external_participants,
              COALESCE((SELECT jsonb_agg(rt.task_id) FROM meeting_related_tasks rt WHERE rt.meeting_id = s.id), '[]'::jsonb) AS related_task_ids
         FROM continuity_schedule_items s
        WHERE s.org_id = $1 AND s.project_id = $2 AND s.lifecycle = 'active' ORDER BY s.starts_at`, p);
    const meetings = schedule.filter((s) => s.item_kind === 'meeting');
    this.count('events', schedule.length - meetings.length);
    this.count('meetings', meetings.length);
    this.add(`${base}schedule.json`, json(schedule));
    this.add(`${base}schedule.csv`, csv(schedule, ['id', 'item_kind', 'title', 'status', 'starts_at', 'ends_at', 'timezone', 'location', 'link_url']));
    for (const m of meetings) {
      this.add(`${base}meetings/${safeName(String(m.title), String(m.id))}.md`,
        `# ${m.title}\n\n## Agenda\n\n${stripRichTextToPlainText(String(m.agenda ?? ''))}\n\n## Minutes\n\n${stripRichTextToPlainText(String(m.minutes ?? ''))}\n`);
    }

    const contacts = await this.rows(
      `SELECT pc.id, pc.contact_kind, pc.project_role, COALESCE(pe.name, co.name) AS name, pe.designation, emp.name AS company,
              pe.emails, pe.phones, co.general_email, co.phone, COALESCE(pe.lifecycle, co.lifecycle) AS lifecycle
         FROM project_contacts pc
         LEFT JOIN person_contacts pe ON pe.id = pc.person_contact_id
         LEFT JOIN company_contacts emp ON emp.id = pe.company_id
         LEFT JOIN company_contacts co ON co.id = pc.company_contact_id
        WHERE pc.org_id = $1 AND pc.project_id = $2 ORDER BY pc.contact_kind DESC, name`, p);
    this.count('project_contacts', contacts.length);
    this.add(`${base}contacts.json`, json(contacts));
    this.add(`${base}contacts.csv`, csv(contacts, ['id', 'contact_kind', 'name', 'project_role', 'designation', 'company', 'emails', 'phones', 'general_email', 'phone']));

    const person = `COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text)`;
    this.add(`${base}team.json`, json({
      members: await this.rows(`SELECT m.id AS membership_id, ${person} AS name FROM project_team_members t JOIN memberships m ON m.id = t.membership_id AND m.state = 'active' JOIN accounts a ON a.id = m.account_id WHERE t.org_id = $1 AND t.project_id = $2 AND t.is_active`, p),
      access: await this.rows(`SELECT m.id AS membership_id, ${person} AS name, g.level FROM project_direct_grants g JOIN memberships m ON m.id = g.membership_id AND m.state = 'active' JOIN accounts a ON a.id = m.account_id WHERE g.org_id = $1 AND g.project_id = $2 AND g.is_active`, p),
      linked_teams: await this.rows(`SELECT ot.id, ot.name, l.level FROM project_linked_teams l JOIN org_teams ot ON ot.id = l.team_id AND ot.archived_at IS NULL WHERE l.org_id = $1 AND l.project_id = $2 AND l.is_active`, p),
      groups: await this.rows(`SELECT g.id, g.name, COALESCE((SELECT jsonb_agg(gm.membership_id) FROM project_group_members gm WHERE gm.group_id = g.id), '[]'::jsonb) AS membership_ids FROM project_groups g WHERE g.org_id = $1 AND g.project_id = $2`, p)
    }));
    await this.sourceManifest(base, 'si.project_id = $2', p);
  }

  async organisation(): Promise<void> {
    const [organisation] = await this.rows(
      `SELECT id, display_name AS name, lifecycle, website, contact_email, phone_number, address, billing_name, billing_address, billing_tax_id, billing_invoice_email, created_at
         FROM organisations WHERE id = $1`);
    this.count('organisations', 1);
    this.add('organisation.json', json({
      ...organisation,
      stages: await this.rows(`SELECT id, label, sort_order, is_active FROM org_work_space_stages WHERE org_id = $1 ORDER BY sort_order`)
    }));
    const members = await this.rows(
      `SELECT m.id, COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text) AS name, a.canonical_email::text AS email, m.role, m.state,
              a.designation, a.phone, m.extension, m.employee_id, m.joined_at, m.ended_at
         FROM memberships m JOIN accounts a ON a.id = m.account_id WHERE m.org_id = $1 ORDER BY name`);
    const teams = await this.rows(
      `SELECT t.id, t.name, t.archived_at, COALESCE((SELECT jsonb_agg(tm.membership_id) FROM team_memberships tm WHERE tm.team_id = t.id AND tm.is_active), '[]'::jsonb) AS membership_ids
         FROM org_teams t WHERE t.org_id = $1 ORDER BY t.name`);
    const people = await this.rows(
      `SELECT p.id, p.name, p.designation, p.company_id, c.name AS company, p.emails, p.phones, p.lifecycle
         FROM person_contacts p LEFT JOIN company_contacts c ON c.id = p.company_id WHERE p.org_id = $1 ORDER BY p.name`);
    const companies = await this.rows(`SELECT id, name, description, website, general_email, phone, address, lifecycle FROM company_contacts WHERE org_id = $1 ORDER BY name`);
    this.count('members', members.length);
    this.count('teams', teams.length);
    this.count('person_contacts', people.length);
    this.count('company_contacts', companies.length);
    this.add('people.json', json({ members, teams }));
    this.add('members.csv', csv(members, ['id', 'name', 'email', 'role', 'state', 'designation', 'phone', 'extension', 'employee_id']));
    this.add('contacts.json', json({ people, companies }));
    this.add('contacts-people.csv', csv(people, ['id', 'name', 'designation', 'company', 'emails', 'phones', 'lifecycle']));
    this.add('contacts-companies.csv', csv(companies, ['id', 'name', 'description', 'website', 'general_email', 'phone', 'address', 'lifecycle']));
    await this.sourceManifest('library/', "si.section_scope = 'organisation_library'", []);

    const orgWide = await this.rows(
      `SELECT id, title, status, starts_at, ends_at, is_all_day, timezone, location, link_url, description FROM continuity_schedule_items
        WHERE org_id = $1 AND is_org_wide AND lifecycle = 'active' ORDER BY starts_at`);
    this.count('organisation_events', orgWide.length);
    this.add('organisation-events.json', json(orgWide));

    for (const row of await this.rows(`SELECT id, name FROM projects WHERE org_id = $1 AND lifecycle <> 'trashed' ORDER BY name`)) {
      await this.project(String(row.id), `projects/${safeName(String(row.name), String(row.id))}/`);
    }
  }

  async personal(): Promise<void> {
    const accountId = this.auth.accountId;
    const projectAccess = new Map<string, boolean>();
    const mayOpen = async (projectId: unknown): Promise<boolean> => {
      if (!projectId) return true;
      const id = String(projectId);
      if (!projectAccess.has(id)) {
        const access = await this.policy.resolveEffectiveProjectAccess(null, this.auth, id).catch(() => null);
        projectAccess.set(id, Boolean(access && access.effective.level !== 'none' && access.projectLifecycle !== 'trashed'));
      }
      return projectAccess.get(id)!;
    };
    /** A Board or Pin keeps only a label. It must not reveal the name of something the person can no longer open. */
    const checked = async (rows: Row[]) => {
      const result: Row[] = [];
      for (const row of rows) {
        const available = (row.status === undefined || row.status === 'active') && (await mayOpen(row.project_id));
        if (!available) this.out.redactions += 1;
        result.push(available ? row : { ...row, label: '(unavailable)', payload: undefined, redacted: true });
      }
      return result;
    };

    const profile = (await this.db.query<Row>(
      `SELECT id, canonical_email::text AS email, display_name AS name, designation, phone, primary_auth_method, marketing_opt_in, created_at FROM accounts WHERE id = $1`, [accountId])).rows[0];
    const preferences = (await this.db.query<Row>(
      `SELECT appearance_mode, notification_in_app, notification_email, onboarding FROM account_preferences WHERE account_id = $1`, [accountId])).rows[0] ?? {};
    const workspace = await this.rows(`SELECT preferences_json FROM user_workspace_preferences WHERE org_id = $1 AND account_id = $2`, [accountId]);
    const layouts = await this.rows(`SELECT layout_key, layout FROM user_layout_preferences WHERE org_id = $1 AND account_id = $2`, [accountId]);
    this.count('profile', 1);
    this.add('profile.json', json({ profile, preferences, workspace: workspace[0]?.preferences_json ?? {}, layouts }));

    const pins = await checked(await this.rows(
      `SELECT id, target_kind, target_id, project_id, label_snapshot AS label, sort_order FROM user_pins WHERE org_id = $1 AND owner_account_id = $2 ORDER BY sort_order`, [accountId]));
    this.count('pins', pins.length);
    this.add('pins.json', json(pins));

    const boards = await this.rows(
      `SELECT id, name, description, layout, parent_board_id, sort_order, updated_at FROM private_boards
        WHERE org_id = $1 AND owner_account_id = $2 AND lifecycle = 'active' ORDER BY sort_order, name`, [accountId]);
    for (const board of boards) {
      board.sections = await this.rows(`SELECT id, name, sort_order FROM board_sections WHERE org_id = $1 AND board_id = $2 ORDER BY sort_order`, [board.id]);
      board.references = await checked(await this.rows(
        `SELECT id, section_id, target_kind, target_id, project_id, label_snapshot AS label, status, sort_order FROM board_placements
          WHERE org_id = $1 AND board_id = $2 ORDER BY sort_order`, [board.id]));
      board.canvas = await checked(await this.rows(
        `SELECT id, kind, x, y, width, height, source_target_kind AS target_kind, source_target_id AS target_id, source_project_id AS project_id, payload
           FROM board_canvas_items WHERE org_id = $1 AND board_id = $2 ORDER BY z_index`, [board.id]));
    }
    this.count('private_boards', boards.length);
    this.add('boards.json', json(boards));

    const reminders = await this.rows(
      `SELECT id, source_kind, project_id, description AS label, scheduled_at, timezone, recurrence_rule FROM reminders
        WHERE org_id = $1 AND owner_account_id = $2 AND lifecycle = 'active' ORDER BY scheduled_at`, [accountId]);
    this.count('reminders', reminders.length);
    this.add('reminders.json', json(await checked(reminders)));

    const { conversations, redactedTurns } = await this.conversations.list(this.auth);
    this.out.redactions += redactedTurns;
    this.count('ai_conversations', conversations.length);
    this.add('ai-conversations.json', json(conversations));
  }

  result(): CollectedExport {
    return this.out;
  }

  /**
   * Collects structured authorised Project records for native `.cwos` export packages (§14.2 & §15).
   * Preserves stable IDs and relationships; never includes credentials, tokens, keys, or unauthorised personal data.
   */
  async cwosProjects(projectIds: readonly string[]): Promise<{ payload: CwosPackagePayload; counts: Record<string, number>; sources: SourceReference[]; unavailable: string[] }> {
    const uniqueIds = [...new Set(projectIds)];
    const [orgRow] = await this.rows(`SELECT display_name FROM organisations WHERE id = $1`);
    const accountRow = (await this.db.query<Row>(
      `SELECT COALESCE(NULLIF(btrim(display_name), ''), canonical_email::text) AS name FROM accounts WHERE id = $1`,
      [this.auth.accountId]
    )).rows[0];
    const sectionsRows = await this.rows(
      `SELECT id, name, sort_order FROM project_sections WHERE org_id = $1 AND deleted_at IS NULL ORDER BY sort_order ASC, name ASC`
    );
    const subsectionsRows = await this.rows(
      `SELECT id, section_id, parent_subsection_id, name, sort_order FROM project_subsections WHERE org_id = $1 AND deleted_at IS NULL ORDER BY sort_order ASC, name ASC`
    );

    const exportedProjects: CwosExportedProject[] = [];
    const person = `COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text)`;

    for (const projectId of uniqueIds) {
      const p = [projectId];
      const [proj] = await this.rows(
        `SELECT p.id, p.name, p.lifecycle, p.about_content AS about, p.thumbnail_url, p.section_id, p.subsection_id,
                p.created_at, p.updated_at, s.name AS section_name, ss.name AS subsection_name
           FROM projects p
           LEFT JOIN project_sections s ON s.id = p.section_id
           LEFT JOIN project_subsections ss ON ss.id = p.subsection_id
          WHERE p.org_id = $1 AND p.id = $2`,
        p
      );
      if (!proj) continue;
      this.count('projects', 1);

      const categories = await this.rows(
        `SELECT id, name FROM project_note_categories WHERE org_id = $1 AND project_id = $2 ORDER BY name`,
        p
      );
      const notesRows = await this.rows(
        `SELECT n.id, n.title, n.content, n.category_id, c.name AS category_name, n.updated_at,
                COALESCE((SELECT jsonb_agg(jsonb_build_object('sourceInclusionId', a.source_inclusion_id, 'mode', a.attachment_mode))
                            FROM project_note_attachments a WHERE a.note_id = n.id), '[]'::jsonb) AS attachments
           FROM project_notes n LEFT JOIN project_note_categories c ON c.id = n.category_id
          WHERE n.org_id = $1 AND n.project_id = $2 AND n.lifecycle = 'active' ORDER BY n.title`,
        p
      );
      this.count('note_categories', categories.length);
      this.count('project_notes', notesRows.length);

      const tasksRows = await this.rows(
        `SELECT t.id, t.title, t.status, t.priority, t.start_date, t.due_date, t.description, t.created_at, t.updated_at,
                COALESCE((SELECT jsonb_agg(COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text))
                            FROM continuity_task_assignees ta JOIN memberships m ON m.id = ta.membership_id JOIN accounts a ON a.id = m.account_id
                           WHERE ta.task_id = t.id AND ta.is_active), '[]'::jsonb) AS assignees,
                COALESCE((SELECT jsonb_agg(ot.name) FROM continuity_task_team_assignees tt JOIN org_teams ot ON ot.id = tt.team_id
                           WHERE tt.task_id = t.id AND tt.is_active), '[]'::jsonb) AS teams,
                COALESCE((SELECT jsonb_agg(jsonb_build_object('id', tc.id, 'parentCommentId', tc.parent_comment_id, 'body', tc.body, 'createdAt', tc.created_at,
                                   'author', COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text)) ORDER BY tc.created_at)
                            FROM task_comments tc JOIN accounts a ON a.id = tc.author_account_id
                           WHERE tc.task_id = t.id AND tc.deleted_at IS NULL), '[]'::jsonb) AS comments
           FROM continuity_task_records t
          WHERE t.org_id = $1 AND t.project_id = $2 AND t.lifecycle = 'active' ORDER BY t.created_at`,
        p
      );
      this.count('tasks', tasksRows.length);
      this.count('task_comments', tasksRows.reduce((sum, t) => sum + ((t.comments as unknown[])?.length ?? 0), 0));

      const scheduleRows = await this.rows(
        `SELECT s.id, s.item_kind, s.title, s.status, s.starts_at, s.ends_at, s.is_all_day, s.timezone,
                s.location, s.link_url, s.description, s.agenda_text AS agenda, s.minutes_text AS minutes,
                COALESCE((SELECT jsonb_agg(jsonb_build_object('name', COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text), 'role', sp.participant_role, 'rsvp', sp.rsvp_status))
                            FROM continuity_schedule_participants sp JOIN memberships m ON m.id = sp.membership_id JOIN accounts a ON a.id = m.account_id
                           WHERE sp.schedule_item_id = s.id AND sp.is_active), '[]'::jsonb) AS members,
                COALESCE((SELECT jsonb_agg(ot.name) FROM schedule_team_participants st JOIN org_teams ot ON ot.id = st.team_id
                           WHERE st.schedule_item_id = s.id AND st.is_active), '[]'::jsonb) AS teams,
                COALESCE((SELECT jsonb_agg(jsonb_build_object('name', e.display_name, 'email', e.email, 'role', e.participant_role, 'rsvp', e.rsvp_status))
                            FROM schedule_external_participants e WHERE e.schedule_item_id = s.id AND e.is_active), '[]'::jsonb) AS external_participants,
                COALESCE((SELECT jsonb_agg(rt.task_id) FROM meeting_related_tasks rt WHERE rt.meeting_id = s.id), '[]'::jsonb) AS related_task_ids
           FROM continuity_schedule_items s
          WHERE s.org_id = $1 AND s.project_id = $2 AND s.lifecycle = 'active' ORDER BY s.starts_at`,
        p
      );
      const scheduleMapped: CwosExportedScheduleItem[] = scheduleRows.map((s) => ({
        id: String(s.id),
        itemKind: String(s.item_kind),
        title: String(s.title),
        status: String(s.status),
        startsAt: s.starts_at ? String(s.starts_at) : null,
        endsAt: s.ends_at ? String(s.ends_at) : null,
        isAllDay: Boolean(s.is_all_day),
        timezone: s.timezone ? String(s.timezone) : null,
        location: s.location ? String(s.location) : null,
        linkUrl: s.link_url ? String(s.link_url) : null,
        description: s.description ? String(s.description) : null,
        agenda: s.agenda ? stripRichTextToPlainText(String(s.agenda)) : null,
        minutes: s.minutes ? stripRichTextToPlainText(String(s.minutes)) : null,
        members: (s.members as CwosExportedScheduleItem['members']) ?? [],
        teams: (s.teams as string[]) ?? [],
        externalParticipants: (s.external_participants as CwosExportedScheduleItem['externalParticipants']) ?? [],
        relatedTaskIds: (s.related_task_ids as string[]) ?? []
      }));
      const meetings = scheduleMapped.filter((s) => s.itemKind === 'meeting');
      const scheduleEvents = scheduleMapped.filter((s) => s.itemKind !== 'meeting');
      this.count('meetings', meetings.length);
      this.count('events', scheduleEvents.length);

      const contactsRows = await this.rows(
        `SELECT pc.id, pc.contact_kind, pc.project_role, COALESCE(pe.name, co.name) AS name, pe.designation, emp.name AS company
           FROM project_contacts pc
           LEFT JOIN person_contacts pe ON pe.id = pc.person_contact_id
           LEFT JOIN company_contacts emp ON emp.id = pe.company_id
           LEFT JOIN company_contacts co ON co.id = pc.company_contact_id
          WHERE pc.org_id = $1 AND pc.project_id = $2 ORDER BY pc.contact_kind DESC, name`,
        p
      );
      this.count('project_contacts', contactsRows.length);

      // Only export Boards owned by the requester or shared with them that reference this Project (never other people's private Boards)
      const boardRows = await this.rows(
        `SELECT DISTINCT b.id, b.name, b.description
           FROM private_boards b
           LEFT JOIN board_placements bp ON bp.board_id = b.id AND bp.org_id = b.org_id
           LEFT JOIN board_canvas_items bci ON bci.board_id = b.id AND bci.org_id = b.org_id
           LEFT JOIN board_shares bs ON bs.board_id = b.id AND bs.org_id = b.org_id AND bs.shared_with_account_id = $3
          WHERE b.org_id = $1 AND b.lifecycle = 'active'
            AND (b.owner_account_id = $3 OR bs.shared_with_account_id IS NOT NULL)
            AND (bp.project_id = $2 OR bci.source_project_id = $2)
          ORDER BY b.name`,
        [projectId, this.auth.accountId]
      );
      const boards: CwosExportedBoard[] = [];
      for (const b of boardRows) {
        const refs = await this.rows(
          `SELECT target_kind, target_id, label_snapshot AS label FROM board_placements WHERE org_id = $1 AND board_id = $2 AND project_id = $3 ORDER BY sort_order`,
          [b.id, projectId]
        );
        boards.push({
          id: String(b.id),
          name: String(b.name),
          description: b.description ? String(b.description) : null,
          itemCount: refs.length,
          references: refs.map((r) => ({ targetKind: String(r.target_kind), targetId: String(r.target_id), label: String(r.label ?? '') }))
        });
      }
      this.count('boards', boards.length);

      const fileRows = await this.rows(
        `SELECT si.id, si.section_scope, si.is_directory, si.relative_path,
                COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS name,
                sc.provider_kind, CASE WHEN si.disconnected_at IS NOT NULL THEN 'disconnected' ELSE sc.connection_state END AS availability,
                fc.description, fc.stage, fc.progress, fc.reference_number, fc.detected_application
           FROM source_inclusions si
           JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id
           JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
           LEFT JOIN section_file_contexts fc ON fc.inclusion_id = si.id AND fc.org_id = si.org_id
          WHERE si.org_id = $1 AND si.project_id = $2
          ORDER BY si.section_scope, si.relative_path, si.id`,
        p
      );
      const mappedFiles: CwosExportedFileRef[] = fileRows.map((row) => {
        const verified = row.availability === 'connected';
        if (!verified) this.out.unavailable.push(String(row.id));
        this.out.sources.push({
          inclusion_id: String(row.id),
          section_scope: String(row.section_scope),
          display_name: verified ? String(row.name) : '(source unavailable)',
          availability: String(row.availability)
        });
        return {
          id: String(row.id),
          sectionScope: String(row.section_scope),
          isDirectory: Boolean(row.is_directory),
          name: verified ? String(row.name) : '(source unavailable)',
          relativePath: verified ? String(row.relative_path ?? '') : '',
          providerKind: String(row.provider_kind),
          availability: String(row.availability),
          description: verified && row.description ? String(row.description) : null,
          stage: verified && row.stage ? String(row.stage) : null,
          progress: verified && row.progress ? String(row.progress) : null,
          referenceNumber: verified && row.reference_number ? String(row.reference_number) : null,
          detectedApplication: verified && row.detected_application ? String(row.detected_application) : null,
          isExternalReference: true
        };
      });
      this.count('source_references', mappedFiles.length);

      const teamMembers = await this.rows(
        `SELECT m.id AS membership_id, ${person} AS name FROM project_team_members t JOIN memberships m ON m.id = t.membership_id AND m.state = 'active' JOIN accounts a ON a.id = m.account_id WHERE t.org_id = $1 AND t.project_id = $2 AND t.is_active`,
        p
      );
      const teamAccess = await this.rows(
        `SELECT m.id AS membership_id, ${person} AS name, g.level FROM project_direct_grants g JOIN memberships m ON m.id = g.membership_id AND m.state = 'active' JOIN accounts a ON a.id = m.account_id WHERE g.org_id = $1 AND g.project_id = $2 AND g.is_active`,
        p
      );
      const linkedTeams = await this.rows(
        `SELECT ot.id, ot.name, l.level FROM project_linked_teams l JOIN org_teams ot ON ot.id = l.team_id AND ot.archived_at IS NULL WHERE l.org_id = $1 AND l.project_id = $2 AND l.is_active`,
        p
      );
      const teamGroups = await this.rows(
        `SELECT g.id, g.name, COALESCE((SELECT jsonb_agg(gm.membership_id) FROM project_group_members gm WHERE gm.group_id = g.id), '[]'::jsonb) AS membership_ids FROM project_groups g WHERE g.org_id = $1 AND g.project_id = $2`,
        p
      );

      const aboutHtml = String(proj.about ?? '');
      exportedProjects.push({
        id: String(proj.id),
        name: String(proj.name),
        lifecycle: String(proj.lifecycle),
        description: stripRichTextToPlainText(aboutHtml),
        aboutHtml,
        coverUrl: proj.thumbnail_url ? String(proj.thumbnail_url) : null,
        sectionId: proj.section_id ? String(proj.section_id) : null,
        sectionName: proj.section_name ? String(proj.section_name) : null,
        subsectionId: proj.subsection_id ? String(proj.subsection_id) : null,
        subsectionName: proj.subsection_name ? String(proj.subsection_name) : null,
        createdAt: proj.created_at ? new Date(String(proj.created_at)).toISOString() : null,
        updatedAt: proj.updated_at ? new Date(String(proj.updated_at)).toISOString() : null,
        files: mappedFiles.filter((f) => f.sectionScope === 'work_space'),
        documents: mappedFiles.filter((f) => f.sectionScope === 'project_documents'),
        libraryReferences: mappedFiles.filter((f) => f.sectionScope === 'project_library'),
        noteCategories: categories.map((c) => ({ id: String(c.id), name: String(c.name) })),
        notes: notesRows.map((n): CwosExportedNote => ({
          id: String(n.id),
          title: String(n.title),
          contentHtml: String(n.content ?? ''),
          contentText: stripRichTextToPlainText(String(n.content ?? '')),
          categoryId: n.category_id ? String(n.category_id) : null,
          categoryName: n.category_name ? String(n.category_name) : null,
          updatedAt: n.updated_at ? new Date(String(n.updated_at)).toISOString() : null,
          attachments: (n.attachments as CwosExportedNote['attachments']) ?? []
        })),
        tasks: tasksRows.map((t): CwosExportedTask => ({
          id: String(t.id),
          title: String(t.title),
          status: String(t.status),
          priority: t.priority ? String(t.priority) : null,
          startDate: t.start_date ? String(t.start_date) : null,
          dueDate: t.due_date ? String(t.due_date) : null,
          description: t.description ? String(t.description) : null,
          assignees: (t.assignees as string[]) ?? [],
          teams: (t.teams as string[]) ?? [],
          comments: (t.comments as CwosExportedTask['comments']) ?? [],
          createdAt: t.created_at ? new Date(String(t.created_at)).toISOString() : null,
          updatedAt: t.updated_at ? new Date(String(t.updated_at)).toISOString() : null
        })),
        meetings,
        scheduleEvents,
        contacts: contactsRows.map((c): CwosExportedContact => ({
          id: String(c.id),
          contactKind: String(c.contact_kind),
          name: String(c.name ?? ''),
          projectRole: c.project_role ? String(c.project_role) : null,
          designation: c.designation ? String(c.designation) : null,
          company: c.company ? String(c.company) : null
        })),
        boards,
        team: {
          members: teamMembers.map((m) => ({ membershipId: String(m.membership_id), name: String(m.name) })),
          access: teamAccess.map((m) => ({ membershipId: String(m.membership_id), name: String(m.name), level: String(m.level) })),
          linkedTeams: linkedTeams.map((t) => ({ id: String(t.id), name: String(t.name), level: String(t.level) })),
          groups: teamGroups.map((g) => ({ id: String(g.id), name: String(g.name), membershipIds: (g.membership_ids as string[]) ?? [] }))
        }
      });
    }

    const payload: CwosPackagePayload = {
      format: CWOS_PACKAGE_FORMAT_ID,
      formatVersion: CWOS_PACKAGE_CURRENT_VERSION,
      exportedAt: new Date().toISOString(),
      orgId: this.orgId,
      orgName: String(orgRow?.display_name ?? 'Creative Work OS'),
      exportedBy: {
        accountId: this.auth.accountId,
        displayName: String(accountRow?.name ?? 'User')
      },
      sections: sectionsRows.map((s) => ({ id: String(s.id), name: String(s.name), sortOrder: Number(s.sort_order) })),
      subsections: subsectionsRows.map((s) => ({ id: String(s.id), sectionId: String(s.section_id), parentSubsectionId: s.parent_subsection_id ? String(s.parent_subsection_id) : null, name: String(s.name), sortOrder: Number(s.sort_order) })),
      projects: exportedProjects,
      excludedSensitiveCategories: [
        'passwords',
        'authentication_tokens',
        'session_credentials',
        'smtp_credentials',
        'database_credentials',
        'private_encryption_keys',
        'unauthorised_personal_records',
        'other_organisations_data',
        'private_workspace_files'
      ],
      excludedPhysicalBinaries: true,
      sourceUnavailableIds: [...this.out.unavailable]
    };

    return { payload, counts: { ...this.out.counts }, sources: [...this.out.sources], unavailable: [...this.out.unavailable] };
  }
}
