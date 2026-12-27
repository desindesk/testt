import { openFiles } from '../../common/files/open-files';
import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AddMeetingRelatedItemRequest } from '@cwos/api-contracts';
import { DomainError } from '@cwos/domain';
import { AuthenticatedRequestContext } from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { PolicyService } from '../policy/policy.module';
import { ScheduleService } from './schedule.module';

export type RelatedKind = AddMeetingRelatedItemRequest['targetKind'];
const SECTION_KIND = {
  work_space: 'work_space_file', project_documents: 'project_document', project_library: 'project_library_item', organisation_library: 'organisation_library_item'
} as const satisfies Record<string, RelatedKind>;
type Section = keyof typeof SECTION_KIND;

export interface ReferenceView { targetKind: RelatedKind; targetId: string; label: string; detail: string; projectId: string | null }
interface FileRow { id: string; identity_id: string; project_id: string | null; project_name: string | null; section_scope: Section; name: string; relative_path: string }

const filesFor = (auth: AuthenticatedRequestContext) => `SELECT si.id, si.physical_identity_id AS identity_id, si.project_id, p.name AS project_name, si.section_scope,
         COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS name, si.relative_path
    FROM ${openFiles(auth)} si
    JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
    JOIN storage_connections sc ON sc.id = si.connection_id AND sc.org_id = si.org_id AND sc.disconnected_at IS NULL
    LEFT JOIN projects p ON p.id = si.project_id
   WHERE si.org_id = $1 AND si.disconnected_at IS NULL AND NOT si.hidden_from_section AND NOT si.is_folder_root AND NOT si.is_directory
     AND si.section_scope IN ('work_space', 'project_documents', 'project_library', 'organisation_library')`;

/**
 * Files and records linked to an Event or Meeting. A link is a reference to a real registered file, never a copy and never
 * a grant: each reader sees a name only for what they can open themselves (UX §26.5).
 */
@Injectable()
export class ItemReferencesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly schedule: ScheduleService
  ) {}

  /** Remembers each Project's answer, because many files share one Project. */
  private projectReader(auth: AuthenticatedRequestContext) {
    const known = new Map<string, Promise<boolean>>();
    return (projectId: string) => {
      let answer = known.get(projectId);
      if (!answer) {
        answer = this.policy.resolveEffectiveProjectAccess(null, auth, projectId).then(
          ({ effective, projectLifecycle }) => effective.level !== 'none' && projectLifecycle !== 'trashed', () => false);
        known.set(projectId, answer);
      }
      return answer;
    };
  }

  private async requireEditable(auth: AuthenticatedRequestContext, itemId: string) {
    const { item } = await this.schedule.getItem(auth, itemId);
    if (!item.permissions.canEdit) throw new DomainError('FORBIDDEN', 'You do not have permission to change this item');
    return { item, actor: this.policy.toActorContext(auth) };
  }

  private toView = (file: FileRow): ReferenceView => ({
    targetKind: SECTION_KIND[file.section_scope], targetId: file.id, label: file.name, projectId: file.project_id,
    detail: [file.project_name ?? 'Organisation Library', file.relative_path].filter(Boolean).join(' · ')
  });

  async candidates(auth: AuthenticatedRequestContext, itemId: string, query: string, withEvents: boolean): Promise<{ items: ReferenceView[] }> {
    const { actor } = await this.requireEditable(auth, itemId);
    const mayRead = this.projectReader(auth);
    const like = `%${query.trim().toLowerCase().replace(/[\\%_]/g, '\\$&')}%`;
    const files = await this.db.query<FileRow>(
      `${filesFor(auth)} AND lower(COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) || ' ' || si.relative_path) LIKE $2
        ORDER BY lower(psi.last_verified_name), si.id LIMIT 400`, [actor.orgId, like]);
    const items: ReferenceView[] = [];
    for (const file of files.rows) {
      if (items.length >= 40) break;
      if (!file.project_id || (await mayRead(file.project_id))) items.push(this.toView(file));
    }
    if (withEvents) {
      const wanted = query.trim().toLowerCase();
      const events = (await this.schedule.listMyWorkSchedule(auth, false)).items
        .filter((e) => e.itemKind === 'event' && e.id !== itemId && e.title.toLowerCase().includes(wanted)).slice(0, 20);
      items.push(...events.map((e) => ({ targetKind: 'schedule_event' as const, targetId: e.id, label: e.title, detail: 'Event', projectId: null })));
    }
    return { items };
  }

  async addAttachment(auth: AuthenticatedRequestContext, itemId: string, inclusionId: string) {
    const { actor } = await this.requireEditable(auth, itemId);
    const file = (await this.db.query<FileRow>(`${filesFor(auth)} AND si.id = $2`, [actor.orgId, inclusionId])).rows[0];
    if (!file || (file.project_id && !(await this.projectReader(auth)(file.project_id)))) throw new DomainError('NOT_FOUND', 'This file is not available to you');
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO schedule_attachments (id, org_id, schedule_item_id, source_identity_id, display_name_snapshot, created_by_account_id)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (schedule_item_id, source_identity_id) DO NOTHING`,
      [id, actor.orgId, itemId, file.identity_id, file.name, actor.accountId]);
    return { id };
  }

  async removeAttachment(auth: AuthenticatedRequestContext, itemId: string, attachmentId: string) {
    const { actor } = await this.requireEditable(auth, itemId);
    // Only the link goes. The file stays where it is.
    await this.db.query(`DELETE FROM schedule_attachments WHERE id = $1 AND schedule_item_id = $2 AND org_id = $3`, [attachmentId, itemId, actor.orgId]);
    return { removedAttachmentId: attachmentId, physicalFilePreserved: true };
  }

  /** The caller has already shown that this person can open the item. */
  async attachments(auth: AuthenticatedRequestContext, itemId: string) {
    const { orgId } = this.policy.toActorContext(auth);
    const [links, files] = await Promise.all([
      this.db.query<{ id: string; source_identity_id: string; created_at: string }>(
        `SELECT id, source_identity_id, created_at::text FROM schedule_attachments WHERE org_id = $1 AND schedule_item_id = $2 ORDER BY created_at`, [orgId, itemId]),
      this.db.query<FileRow>(`${filesFor(auth)} AND si.physical_identity_id IN (SELECT source_identity_id FROM schedule_attachments WHERE schedule_item_id = $2) ORDER BY si.created_at`, [orgId, itemId])
    ]);
    const mayRead = this.projectReader(auth);
    return Promise.all(links.rows.map(async (link) => {
      let file: FileRow | undefined;
      for (const row of files.rows) {
        if (row.identity_id === link.source_identity_id && (!row.project_id || (await mayRead(row.project_id)))) { file = row; break; }
      }
      return { id: link.id, createdAt: link.created_at, displayName: file?.name ?? null, target: file ? this.toView(file) : null };
    }));
  }

  private async read(auth: AuthenticatedRequestContext, kind: string, id: string, mayRead: (projectId: string) => Promise<boolean>): Promise<ReferenceView | null> {
    if (kind === 'schedule_event') {
      const found = await this.schedule.getItem(auth, id).catch(() => null);
      return found && found.item.lifecycle === 'active' ? { targetKind: 'schedule_event', targetId: id, label: found.item.title, detail: 'Event', projectId: null } : null;
    }
    const file = (await this.db.query<FileRow>(`${filesFor(auth)} AND si.id = $2`, [this.policy.toActorContext(auth).orgId, id])).rows[0];
    return file && SECTION_KIND[file.section_scope] === kind && (!file.project_id || (await mayRead(file.project_id))) ? this.toView(file) : null;
  }

  async addRelated(auth: AuthenticatedRequestContext, itemId: string, input: AddMeetingRelatedItemRequest) {
    const { actor } = await this.requireEditable(auth, itemId);
    const target = await this.read(auth, input.targetKind, input.targetId, this.projectReader(auth));
    if (!target) throw new DomainError('NOT_FOUND', 'This item is not available to you');
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO meeting_related_items (id, org_id, meeting_id, target_kind, target_id, display_label_snapshot, created_by_account_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (meeting_id, target_kind, target_id) DO NOTHING`,
      [id, actor.orgId, itemId, input.targetKind, input.targetId, target.label, actor.accountId]);
    return { id, targetKind: input.targetKind, targetId: input.targetId };
  }

  /** Related records this person can open. The others are left out, because naming them would reveal them. */
  async related(auth: AuthenticatedRequestContext, itemId: string) {
    const links = await this.db.query<{ id: string; target_kind: string; target_id: string; created_at: string }>(
      `SELECT id, target_kind, target_id, created_at::text FROM meeting_related_items WHERE org_id = $1 AND meeting_id = $2 ORDER BY created_at`,
      [this.policy.toActorContext(auth).orgId, itemId]);
    const mayRead = this.projectReader(auth);
    const views = await Promise.all(links.rows.map(async (link) => {
      const target = await this.read(auth, link.target_kind, link.target_id, mayRead);
      return target ? { id: link.id, targetKind: target.targetKind, targetId: target.targetId, displayLabel: target.label, detail: target.detail, projectId: target.projectId, createdAt: link.created_at } : null;
    }));
    return views.filter((view) => view !== null);
  }
}
