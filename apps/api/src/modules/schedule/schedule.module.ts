import crypto from 'node:crypto';
import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards
} from '@nestjs/common';
import {
  CreateScheduleItemRequest,
  CreateScheduleItemRequestSchema,
  CreateScheduleReminderRequest,
  CreateScheduleReminderRequestSchema,
  ExternalScheduleRsvpRequest,
  ExternalScheduleRsvpRequestSchema,
  SendScheduleInvitationsRequest,
  SendScheduleInvitationsRequestSchema,
  UpdateScheduleItemRequest,
  UpdateScheduleItemRequestSchema,
  UpdateScheduleRsvpRequest,
  UpdateScheduleRsvpRequestSchema,
  UpdateScheduleViewPreferencesRequest,
  UpdateScheduleViewPreferencesSchema
} from '@cwos/api-contracts';
import {
  DEFAULT_SCHEDULE_VIEW_PREFERENCES,
  DomainError,
  ProjectAccessLevel,
  RecurrenceRule,
  RsvpStatus,
  ScheduleItemKind,
  ScheduleItemStatus,
  ScheduleItemSummary,
  ScheduleParticipantView,
  ScheduleViewPreferences,
  computeProjectScheduleOrientation,
  evaluateScheduleItemPermissions,
  validateScheduleWhen
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { buildIcalendarInvite } from '../domain-boundaries/boundaries.module';
import { PolicyModule, PolicyService } from '../policy/policy.module';

interface RawScheduleRow {
  id: string;
  org_id: string;
  project_id: string | null;
  project_name: string | null;
  project_lifecycle: 'active' | 'archived' | 'trashed' | null;
  title: string;
  item_kind: ScheduleItemKind;
  organizer_membership_id: string;
  organizer_display_name: string;
  organizer_email: string;
  organizer_state: string;
  starts_at: string;
  ends_at: string;
  is_all_day: boolean;
  all_day_start_date: string | null;
  all_day_end_date: string | null;
  timezone: string;
  status: ScheduleItemStatus;
  description: string;
  agenda_text: string;
  location: string;
  link_url: string;
  is_org_wide: boolean;
  recurrence_rule: RecurrenceRule | null;
  series_id: string | null;
  occurrence_date: string | null;
  ical_uid: string;
  ical_sequence: number;
  communication_revision: string;
  last_sent_revision: string;
  lifecycle: 'active' | 'archived' | 'trashed';
  row_revision: string;
}

function hashRsvpToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function computeRelativeReminderAt(startsAtIso: string, offsetMinutes: number): string {
  const ms = Date.parse(startsAtIso);
  return new Date(ms + offsetMinutes * 60_000).toISOString();
}

@Injectable()
export class ScheduleService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService
  ) {}

  private assertActiveOrgMember(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    this.policy.assertOrgAction(auth, actor.orgId, 'view_workspace');
    return {
      orgId: actor.orgId,
      membershipId: actor.membershipId,
      role: actor.role,
      orgLifecycle: auth.activeMembership!.orgLifecycle,
      activationGeneration: actor.activationGeneration,
      accountId: actor.accountId
    };
  }

  private async hydrateItems(
    executor: SqlExecutor | null,
    auth: AuthenticatedRequestContext,
    rows: readonly RawScheduleRow[]
  ): Promise<ScheduleItemSummary[]> {
    const actor = this.assertActiveOrgMember(auth);
    const q = executor ?? this.db;
    if (rows.length === 0) return [];

    const itemIds = rows.map((r) => r.id);

    const [memberPartRes, teamPartRes, extPartRes, attachRes] = await Promise.all([
      q.query<{
        id: string;
        schedule_item_id: string;
        membership_id: string;
        account_id: string;
        display_name: string;
        email: string;
        participant_role: 'organizer' | 'required' | 'optional';
        invitation_state: 'not_sent' | 'sent' | 'cancelled';
        rsvp_status: RsvpStatus;
      }>(
        `SELECT csp.id, csp.schedule_item_id, csp.membership_id, m.account_id,
                COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email) AS display_name,
                a.canonical_email AS email,
                csp.participant_role, csp.invitation_state, csp.rsvp_status
           FROM continuity_schedule_participants csp
           JOIN memberships m
             ON m.id = csp.membership_id AND m.org_id = csp.org_id
            AND m.state = 'active' AND m.activation_generation = csp.member_generation
           JOIN accounts a ON a.id = m.account_id
          WHERE csp.org_id = $1 AND csp.schedule_item_id = ANY($2::uuid[]) AND csp.is_active = true`,
        [actor.orgId, itemIds]
      ),
      q.query<{
        id: string;
        schedule_item_id: string;
        team_id: string;
        team_name: string;
        participant_role: 'required' | 'optional';
        invitation_state: 'not_sent' | 'sent' | 'cancelled';
        actor_in_team: boolean;
      }>(
        `SELECT stp.id, stp.schedule_item_id, stp.team_id, ot.name AS team_name,
                stp.participant_role, stp.invitation_state,
                EXISTS (
                  SELECT 1 FROM team_memberships tm
                   WHERE tm.org_id = stp.org_id AND tm.team_id = stp.team_id
                     AND tm.membership_id = $3 AND tm.member_generation = $4 AND tm.is_active = true
                ) AS actor_in_team
           FROM schedule_team_participants stp
           JOIN org_teams ot ON ot.id = stp.team_id AND ot.org_id = stp.org_id AND ot.archived_at IS NULL
          WHERE stp.org_id = $1 AND stp.schedule_item_id = ANY($2::uuid[]) AND stp.is_active = true`,
        [actor.orgId, itemIds, actor.membershipId, actor.activationGeneration]
      ),
      q.query<{
        id: string;
        schedule_item_id: string;
        contact_person_id: string | null;
        email: string;
        display_name: string;
        participant_role: 'required' | 'optional';
        invitation_state: 'not_sent' | 'sent' | 'cancelled';
        rsvp_status: RsvpStatus;
        delivery_status: 'pending' | 'queued' | 'sent' | 'failed';
      }>(
        `SELECT id, schedule_item_id, contact_person_id, email, display_name,
                participant_role, invitation_state, rsvp_status, delivery_status
           FROM schedule_external_participants
          WHERE org_id = $1 AND schedule_item_id = ANY($2::uuid[]) AND is_active = true`,
        [actor.orgId, itemIds]
      ),
      q.query<{ schedule_item_id: string; count: string }>(
        `SELECT schedule_item_id, count(*)::text AS count
           FROM schedule_attachments
          WHERE org_id = $1 AND schedule_item_id = ANY($2::uuid[])
          GROUP BY schedule_item_id`,
        [actor.orgId, itemIds]
      )
    ]);

    const projectAccessCache = new Map<string, ProjectAccessLevel | 'none'>();
    const uniqueProjectIds = Array.from(
      new Set(rows.map((r) => r.project_id).filter((id): id is string => Boolean(id)))
    );
    for (const pid of uniqueProjectIds) {
      try {
        const res = await this.policy.resolveEffectiveProjectAccess(executor, auth, pid);
        projectAccessCache.set(pid, res.effective.level);
      } catch {
        projectAccessCache.set(pid, 'none');
      }
    }

    const attachCountByItem = new Map<string, number>();
    for (const a of attachRes.rows) attachCountByItem.set(a.schedule_item_id, Number(a.count));

    const results: ScheduleItemSummary[] = [];
    for (const r of rows) {
      const mParts = memberPartRes.rows.filter((p) => p.schedule_item_id === r.id);
      const tParts = teamPartRes.rows.filter((p) => p.schedule_item_id === r.id);
      const eParts = extPartRes.rows.filter((p) => p.schedule_item_id === r.id);

      const myMemberPart = mParts.find((p) => p.membership_id === actor.membershipId);
      const hasSentDirect = myMemberPart?.invitation_state === 'sent';
      const hasSentViaTeam = tParts.some((t) => t.actor_in_team && t.invitation_state === 'sent');
      const hasSentInvitation = hasSentDirect || hasSentViaTeam;

      const projectAccess: ProjectAccessLevel | 'none' = r.project_id
        ? (projectAccessCache.get(r.project_id) ?? 'none')
        : 'none';

      const permissions = evaluateScheduleItemPermissions({
        orgLifecycle: actor.orgLifecycle,
        actorRole: actor.role,
        actorMembershipId: actor.membershipId,
        organizerMembershipId: r.organizer_membership_id,
        organizerIsFormer: r.organizer_state !== 'active',
        itemKind: r.item_kind,
        isOrgWide: r.is_org_wide,
        projectId: r.project_id,
        projectAccess,
        projectLifecycle: r.project_lifecycle,
        hasSentInvitation
      });

      if (!permissions.canView) continue;

      const participants: ScheduleParticipantView[] = [
        ...mParts.map((p) => ({
          id: p.id,
          kind: 'member' as const,
          membershipId: p.membership_id,
          accountId: p.account_id,
          email: p.email,
          displayName: p.display_name,
          role: p.participant_role,
          invitationState: p.invitation_state,
          rsvpStatus: p.rsvp_status
        })),
        ...tParts.map((t) => ({
          id: t.id,
          kind: 'team' as const,
          teamId: t.team_id,
          displayName: t.team_name,
          role: t.participant_role,
          invitationState: t.invitation_state,
          rsvpStatus: 'no_response' as const
        })),
        ...eParts.map((e) => ({
          id: e.id,
          kind: 'external' as const,
          contactPersonId: e.contact_person_id,
          email: e.email,
          displayName: e.display_name || e.email,
          role: e.participant_role,
          invitationState: e.invitation_state,
          rsvpStatus: e.rsvp_status,
          deliveryStatus: e.delivery_status
        }))
      ];

      const commRev = Number(r.communication_revision);
      const sentRev = Number(r.last_sent_revision);
      const hasUnsentRecipients =
        mParts.some((p) => p.membership_id !== r.organizer_membership_id && p.invitation_state === 'not_sent') ||
        tParts.some((t) => t.invitation_state === 'not_sent') ||
        eParts.some((e) => e.invitation_state === 'not_sent');
      const hasPendingSend = hasUnsentRecipients || (sentRev > 0 && commRev > sentRev);

      results.push({
        id: r.id,
        itemKind: r.item_kind,
        title: r.title,
        startsAt: r.starts_at,
        endsAt: r.ends_at,
        isAllDay: r.is_all_day,
        allDayStartDate: r.all_day_start_date,
        allDayEndDate: r.all_day_end_date,
        timezone: r.timezone,
        status: r.status,
        description: r.description,
        agendaText: r.agenda_text,
        location: r.location,
        linkUrl: r.link_url,
        // Omit inaccessible Project relationship completely (Product §17)
        projectId: permissions.canSeeProjectRelationship ? r.project_id : null,
        projectName: permissions.canSeeProjectRelationship ? r.project_name : null,
        isOrgWide: r.is_org_wide,
        organizerMembershipId: r.organizer_membership_id,
        organizerDisplayName: r.organizer_display_name,
        recurrenceRule: r.recurrence_rule,
        seriesId: r.series_id,
        occurrenceDate: r.occurrence_date,
        icalUid: r.ical_uid,
        icalSequence: r.ical_sequence,
        communicationRevision: commRev,
        lastSentRevision: sentRev,
        hasPendingSend,
        lifecycle: r.lifecycle,
        rowRevision: Number(r.row_revision),
        participants,
        attachmentCount: attachCountByItem.get(r.id) ?? 0,
        myRsvpStatus: myMemberPart?.rsvp_status ?? (hasSentViaTeam ? 'no_response' : null),
        permissions
      });
    }

    return results;
  }

  private async loadRawItem(executor: SqlExecutor | null, orgId: string, itemId: string) {
    const q = executor ?? this.db;
    const res = await q.query<RawScheduleRow>(
      `SELECT s.id, s.org_id, s.project_id, p.name AS project_name, p.lifecycle AS project_lifecycle,
              s.title, s.item_kind, s.organizer_membership_id,
              COALESCE(NULLIF(btrim(oa.display_name), ''), oa.canonical_email) AS organizer_display_name,
              oa.canonical_email AS organizer_email, om.state AS organizer_state,
              s.starts_at::text, s.ends_at::text, s.is_all_day,
              s.all_day_start_date::text, s.all_day_end_date::text, s.timezone,
              s.status, s.description, s.agenda_text, s.location, s.link_url, s.is_org_wide,
              s.recurrence_rule, s.series_id, s.occurrence_date::text,
              s.ical_uid, s.ical_sequence, s.communication_revision::text, s.last_sent_revision::text,
              s.lifecycle, s.row_revision::text
         FROM continuity_schedule_items s
         JOIN memberships om ON om.id = s.organizer_membership_id AND om.org_id = s.org_id
         JOIN accounts oa ON oa.id = om.account_id
         LEFT JOIN projects p ON p.id = s.project_id AND p.org_id = s.org_id
        WHERE s.id = $1 AND s.org_id = $2`,
      [itemId, orgId]
    );
    return res.rows[0] ?? null;
  }

  async listMyWorkSchedule(auth: AuthenticatedRequestContext, includeCancelled = false) {
    const actor = this.assertActiveOrgMember(auth);
    const statusClause = includeCancelled ? '' : "AND s.status <> 'cancelled'";

    // Personal Schedule: organiser, SENT invitations (direct or Team), or Org-wide Events.
    // General Project access alone NEVER populates My Work -> Schedule!
    const rows = await this.db.query<RawScheduleRow>(
      `SELECT s.id, s.org_id, s.project_id, p.name AS project_name, p.lifecycle AS project_lifecycle,
              s.title, s.item_kind, s.organizer_membership_id,
              COALESCE(NULLIF(btrim(oa.display_name), ''), oa.canonical_email) AS organizer_display_name,
              oa.canonical_email AS organizer_email, om.state AS organizer_state,
              s.starts_at::text, s.ends_at::text, s.is_all_day,
              s.all_day_start_date::text, s.all_day_end_date::text, s.timezone,
              s.status, s.description, s.agenda_text, s.location, s.link_url, s.is_org_wide,
              s.recurrence_rule, s.series_id, s.occurrence_date::text,
              s.ical_uid, s.ical_sequence, s.communication_revision::text, s.last_sent_revision::text,
              s.lifecycle, s.row_revision::text
         FROM continuity_schedule_items s
         JOIN memberships om ON om.id = s.organizer_membership_id AND om.org_id = s.org_id
         JOIN accounts oa ON oa.id = om.account_id
         LEFT JOIN projects p ON p.id = s.project_id AND p.org_id = s.org_id
        WHERE s.org_id = $1
          AND s.lifecycle = 'active'
          ${statusClause}
          AND (
            s.organizer_membership_id = $2
            OR s.is_org_wide = true
            OR EXISTS (
              SELECT 1 FROM continuity_schedule_participants csp
               WHERE csp.org_id = s.org_id AND csp.schedule_item_id = s.id
                 AND csp.membership_id = $2 AND csp.member_generation = $3
                 AND csp.is_active = true AND csp.invitation_state = 'sent'
            )
            OR EXISTS (
              SELECT 1 FROM schedule_team_participants stp
              JOIN org_teams ot ON ot.id = stp.team_id AND ot.org_id = stp.org_id AND ot.archived_at IS NULL
              JOIN team_memberships tm
                ON tm.team_id = ot.id AND tm.org_id = ot.org_id
               AND tm.membership_id = $2 AND tm.member_generation = $3 AND tm.is_active = true
               WHERE stp.org_id = s.org_id AND stp.schedule_item_id = s.id
                 AND stp.is_active = true AND stp.invitation_state = 'sent'
            )
          )
        ORDER BY s.starts_at ASC`,
      [actor.orgId, actor.membershipId, actor.activationGeneration]
    );

    const items = await this.hydrateItems(null, auth, rows.rows);
    return { items };
  }

  async listProjectSchedule(
    auth: AuthenticatedRequestContext,
    projectId: string,
    includeCancelled = false
  ) {
    const actor = this.assertActiveOrgMember(auth);
    await this.policy.assertProjectAction(null, auth, projectId, 'view_project');

    const statusClause = includeCancelled ? '' : "AND s.status <> 'cancelled'";
    const rows = await this.db.query<RawScheduleRow>(
      `SELECT s.id, s.org_id, s.project_id, p.name AS project_name, p.lifecycle AS project_lifecycle,
              s.title, s.item_kind, s.organizer_membership_id,
              COALESCE(NULLIF(btrim(oa.display_name), ''), oa.canonical_email) AS organizer_display_name,
              oa.canonical_email AS organizer_email, om.state AS organizer_state,
              s.starts_at::text, s.ends_at::text, s.is_all_day,
              s.all_day_start_date::text, s.all_day_end_date::text, s.timezone,
              s.status, s.description, s.agenda_text, s.location, s.link_url, s.is_org_wide,
              s.recurrence_rule, s.series_id, s.occurrence_date::text,
              s.ical_uid, s.ical_sequence, s.communication_revision::text, s.last_sent_revision::text,
              s.lifecycle, s.row_revision::text
         FROM continuity_schedule_items s
         JOIN memberships om ON om.id = s.organizer_membership_id AND om.org_id = s.org_id
         JOIN accounts oa ON oa.id = om.account_id
         JOIN projects p ON p.id = s.project_id AND p.org_id = s.org_id
        WHERE s.org_id = $1 AND s.project_id = $2 AND s.lifecycle = 'active' ${statusClause}
        ORDER BY s.starts_at ASC`,
      [actor.orgId, projectId]
    );

    const items = await this.hydrateItems(null, auth, rows.rows);
    const orientation = computeProjectScheduleOrientation(items, new Date().toISOString());
    return { items, orientation };
  }

  async getItem(auth: AuthenticatedRequestContext, itemId: string) {
    const actor = this.assertActiveOrgMember(auth);
    const raw = await this.loadRawItem(null, actor.orgId, itemId);
    if (!raw) throw new DomainError('NOT_FOUND', 'Scheduled item not found');
    const hydrated = await this.hydrateItems(null, auth, [raw]);
    const item = hydrated[0];
    if (!item) throw new DomainError('FORBIDDEN', 'You do not have access to this scheduled item');

    const reminders = await this.db.query<{
      id: string;
      reminder_kind: 'fixed' | 'relative';
      remind_at: string | null;
      relative_offset_minutes: number | null;
      status: 'active' | 'dismissed' | 'stopped';
    }>(
      `SELECT id, reminder_kind, remind_at::text, relative_offset_minutes, status
         FROM schedule_reminders
        WHERE org_id = $1 AND schedule_item_id = $2 AND owner_account_id = $3
        ORDER BY created_at ASC`,
      [actor.orgId, itemId, actor.accountId]
    );

    return {
      item,
      reminders: reminders.rows.map((r) => ({
        id: r.id,
        reminderKind: r.reminder_kind,
        remindAt: r.remind_at,
        relativeOffsetMinutes: r.relative_offset_minutes,
        status: r.status
      }))
    };
  }

  async createItem(auth: AuthenticatedRequestContext, input: CreateScheduleItemRequest) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot create scheduled items while organisation is read-only');
    }

    const whenCheck = validateScheduleWhen({
      isAllDay: input.isAllDay,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      allDayStartDate: input.allDayStartDate,
      allDayEndDate: input.allDayEndDate,
      timezone: input.timezone
    });
    if (!whenCheck.valid) {
      throw new DomainError('VALIDATION_ERROR', whenCheck.reason ?? 'Invalid date/time range');
    }

    if (input.isOrgWide) {
      if (actor.role !== 'owner' && actor.role !== 'admin') {
        throw new DomainError('FORBIDDEN', 'Only Organisation Owner or Admin may create Organisation-wide Events');
      }
      if (input.itemKind !== 'event') {
        throw new DomainError('VALIDATION_ERROR', 'Organisation-wide broadcasting is supported for Events only');
      }
    }

    return this.db.withTransaction(async (tx) => {
      const projectId = input.isOrgWide ? null : (input.projectId ?? null);
      if (projectId) {
        await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');
      }

      const itemId = crypto.randomUUID();
      const icalUid = `${itemId}@creativeworkos.local`;
      const description = input.itemKind === 'event' ? (input.description ?? '') : '';
      const agendaText = input.itemKind === 'meeting' ? '' : '';

      await tx.query(
        `INSERT INTO continuity_schedule_items (
           id, org_id, project_id, title, item_kind, organizer_membership_id,
           starts_at, ends_at, is_all_day, all_day_start_date, all_day_end_date, timezone,
           status, description, agenda_text, location, link_url, is_org_wide,
           recurrence_rule, ical_uid, ical_sequence, communication_revision, last_sent_revision,
           lifecycle, row_revision, updated_by_account_id
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7::timestamptz, $8::timestamptz, $9, $10::date, $11::date, $12,
           'scheduled', $13, $14, $15, $16, $17,
           $18::jsonb, $19, 0, 1, 0,
           'active', 1, $20
         )`,
        [
          itemId,
          actor.orgId,
          projectId,
          input.title.trim(),
          input.itemKind,
          actor.membershipId,
          input.startsAt,
          input.endsAt,
          input.isAllDay,
          input.isAllDay ? (input.allDayStartDate ?? input.startsAt.slice(0, 10)) : null,
          input.isAllDay ? (input.allDayEndDate ?? input.endsAt.slice(0, 10)) : null,
          input.timezone,
          description,
          agendaText,
          input.location.trim(),
          input.linkUrl.trim(),
          input.isOrgWide,
          input.recurrenceRule ? JSON.stringify(input.recurrenceRule) : null,
          icalUid,
          actor.accountId
        ]
      );

      // Save participants as NOT SENT (Save NEVER sends invitations!)
      await this.syncParticipants(tx, actor.orgId, itemId, actor.membershipId, input.participants);

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'schedule_item',
        targetId: itemId,
        action: 'schedule_item_created',
        metadata: { itemKind: input.itemKind, projectId, isOrgWide: input.isOrgWide }
      });

      const raw = (await this.loadRawItem(tx, actor.orgId, itemId))!;
      const hydrated = (await this.hydrateItems(tx, auth, [raw]))[0]!;
      return { item: hydrated };
    });
  }

  private async syncParticipants(
    tx: SqlExecutor,
    orgId: string,
    itemId: string,
    organizerMembershipId: string,
    participants: CreateScheduleItemRequest['participants']
  ) {
    const memberInputs = participants.filter((p) => p.kind === 'member' && p.membershipId);
    const teamInputs = participants.filter((p) => p.kind === 'team' && p.teamId);
    const extInputs = participants.filter((p) => p.kind === 'external' && p.email);

    // Members (deduplicated by membershipId; organizer excluded from attendee RSVP)
    const keepMemberIds = new Set<string>();
    for (const m of memberInputs) {
      if (!m.membershipId || m.membershipId === organizerMembershipId) continue;
      keepMemberIds.add(m.membershipId);
      const memRes = await tx.query<{ activation_generation: string }>(
        `SELECT activation_generation::text FROM memberships
          WHERE id = $1 AND org_id = $2 AND state = 'active'`,
        [m.membershipId, orgId]
      );
      if (!memRes.rows[0]) continue;
      const gen = Number(memRes.rows[0].activation_generation);
      await tx.query(
        `INSERT INTO continuity_schedule_participants (
           org_id, schedule_item_id, membership_id, member_generation, participant_role,
           invitation_state, rsvp_status, is_active
         ) VALUES ($1, $2, $3, $4, $5, 'not_sent', 'not_sent', true)
         ON CONFLICT (schedule_item_id, membership_id, member_generation)
         DO UPDATE SET participant_role = EXCLUDED.participant_role, is_active = true, removed_at = NULL`,
        [orgId, itemId, m.membershipId, gen, m.role]
      );
    }
    await tx.query(
      `UPDATE continuity_schedule_participants
          SET is_active = false, removed_at = now()
        WHERE org_id = $1 AND schedule_item_id = $2 AND is_active = true
          AND participant_role <> 'organizer'
          AND NOT (membership_id = ANY($3::uuid[]))`,
      [orgId, itemId, Array.from(keepMemberIds)]
    );

    // Teams
    const keepTeamIds = new Set<string>();
    for (const t of teamInputs) {
      if (!t.teamId) continue;
      keepTeamIds.add(t.teamId);
      await tx.query(
        `INSERT INTO schedule_team_participants (
           org_id, schedule_item_id, team_id, participant_role, invitation_state, is_active
         ) VALUES ($1, $2, $3, $4, 'not_sent', true)
         ON CONFLICT (schedule_item_id, team_id)
         DO UPDATE SET participant_role = EXCLUDED.participant_role, is_active = true, removed_at = NULL`,
        [orgId, itemId, t.teamId, t.role]
      );
    }
    await tx.query(
      `UPDATE schedule_team_participants
          SET is_active = false, removed_at = now()
        WHERE org_id = $1 AND schedule_item_id = $2 AND is_active = true
          AND NOT (team_id = ANY($3::uuid[]))`,
      [orgId, itemId, Array.from(keepTeamIds)]
    );

    // External Contacts / emails
    const keepEmails = new Set<string>();
    for (const e of extInputs) {
      if (!e.email) continue;
      const emailNorm = e.email.trim().toLowerCase();
      keepEmails.add(emailNorm);
      await tx.query(
        `INSERT INTO schedule_external_participants (
           org_id, schedule_item_id, contact_person_id, email, display_name,
           participant_role, invitation_state, rsvp_status, is_active
         ) VALUES ($1, $2, $3, $4, $5, $6, 'not_sent', 'not_sent', true)
         ON CONFLICT (schedule_item_id, email)
         DO UPDATE SET display_name = COALESCE(NULLIF(EXCLUDED.display_name, ''), schedule_external_participants.display_name),
                       participant_role = EXCLUDED.participant_role,
                       is_active = true, updated_at = now()`,
        [orgId, itemId, e.contactPersonId ?? null, emailNorm, e.displayName ?? '', e.role]
      );
    }
    await tx.query(
      `UPDATE schedule_external_participants
          SET is_active = false, updated_at = now()
        WHERE org_id = $1 AND schedule_item_id = $2 AND is_active = true
          AND NOT (email = ANY($3::text[]))`,
      [orgId, itemId, Array.from(keepEmails)]
    );
  }

  async updateItem(
    auth: AuthenticatedRequestContext,
    itemId: string,
    input: UpdateScheduleItemRequest
  ) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot edit scheduled items while organisation is read-only');
    }

    return this.db.withTransaction(async (tx) => {
      const cur = await this.loadRawItem(tx, actor.orgId, itemId);
      if (!cur) throw new DomainError('NOT_FOUND', 'Scheduled item not found');
      if (Number(cur.row_revision) !== input.expectedRevision) {
        throw new DomainError('CONFLICT', 'Scheduled item was updated concurrently; refresh and retry');
      }

      const hydratedBefore = (await this.hydrateItems(tx, auth, [cur]))[0];
      if (!hydratedBefore || !hydratedBefore.permissions.canEdit) {
        throw new DomainError('FORBIDDEN', 'You do not have permission to edit this scheduled item');
      }

      if (input.projectId !== undefined && input.projectId !== cur.project_id) {
        if (cur.project_id) {
          await this.policy.assertProjectAction(tx, auth, cur.project_id, 'edit_content');
        }
        if (input.projectId) {
          await this.policy.assertProjectAction(tx, auth, input.projectId, 'edit_content');
        }
      }

      const nextIsAllDay = input.isAllDay ?? cur.is_all_day;
      const nextStartsAt = input.startsAt ?? cur.starts_at;
      const nextEndsAt = input.endsAt ?? cur.ends_at;
      const nextTimezone = input.timezone ?? cur.timezone;
      const nextAllDayStart = input.allDayStartDate !== undefined ? input.allDayStartDate : cur.all_day_start_date;
      const nextAllDayEnd = input.allDayEndDate !== undefined ? input.allDayEndDate : cur.all_day_end_date;

      const whenCheck = validateScheduleWhen({
        isAllDay: nextIsAllDay,
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
        allDayStartDate: nextAllDayStart,
        allDayEndDate: nextAllDayEnd,
        timezone: nextTimezone
      });
      if (!whenCheck.valid) {
        throw new DomainError('VALIDATION_ERROR', whenCheck.reason ?? 'Invalid date/time range');
      }

      const nextTitle = input.title !== undefined ? input.title.trim() : cur.title;
      const nextLocation = input.location !== undefined ? input.location.trim() : cur.location;
      const nextLink = input.linkUrl !== undefined ? input.linkUrl.trim() : cur.link_url;
      const nextDescription =
        cur.item_kind === 'event' && input.description !== undefined
          ? input.description
          : cur.description;
      const nextProjectId = input.projectId !== undefined ? input.projectId : cur.project_id;
      const nextRecurrence =
        input.recurrenceRule !== undefined ? input.recurrenceRule : cur.recurrence_rule;

      // Material change check: minor Description wording alone does NOT bump communication_revision!
      const isMaterialChange =
        nextTitle !== cur.title ||
        nextStartsAt !== cur.starts_at ||
        nextEndsAt !== cur.ends_at ||
        nextIsAllDay !== cur.is_all_day ||
        nextLocation !== cur.location ||
        nextLink !== cur.link_url ||
        input.participants !== undefined ||
        input.recurrenceRule !== undefined;

      const nextCommRev = Number(cur.communication_revision) + (isMaterialChange ? 1 : 0);
      const nextRev = Number(cur.row_revision) + 1;

      await tx.query(
        `UPDATE continuity_schedule_items
            SET title = $1, starts_at = $2::timestamptz, ends_at = $3::timestamptz,
                is_all_day = $4, all_day_start_date = $5::date, all_day_end_date = $6::date,
                timezone = $7, description = $8, location = $9, link_url = $10,
                project_id = $11, recurrence_rule = $12::jsonb,
                communication_revision = $13, row_revision = $14,
                updated_by_account_id = $15, updated_at = now()
          WHERE id = $16 AND org_id = $17`,
        [
          nextTitle,
          nextStartsAt,
          nextEndsAt,
          nextIsAllDay,
          nextAllDayStart,
          nextAllDayEnd,
          nextTimezone,
          nextDescription,
          nextLocation,
          nextLink,
          nextProjectId,
          nextRecurrence ? JSON.stringify(nextRecurrence) : null,
          nextCommRev,
          nextRev,
          actor.accountId,
          itemId,
          actor.orgId
        ]
      );

      if (input.participants !== undefined) {
        await this.syncParticipants(tx, actor.orgId, itemId, cur.organizer_membership_id, input.participants);
      }

      // Recompute active relative reminders if starts_at changed
      if (nextStartsAt !== cur.starts_at) {
        const rems = await tx.query<{ id: string; relative_offset_minutes: number }>(
          `SELECT id, relative_offset_minutes FROM schedule_reminders
            WHERE org_id = $1 AND schedule_item_id = $2 AND reminder_kind = 'relative' AND status = 'active'`,
          [actor.orgId, itemId]
        );
        for (const rem of rems.rows) {
          await tx.query(
            `UPDATE schedule_reminders SET remind_at = $1::timestamptz, updated_at = now() WHERE id = $2`,
            [computeRelativeReminderAt(nextStartsAt, rem.relative_offset_minutes ?? -15), rem.id]
          );
        }
      }

      const after = (await this.loadRawItem(tx, actor.orgId, itemId))!;
      const hydratedAfter = (await this.hydrateItems(tx, auth, [after]))[0]!;
      return { item: hydratedAfter };
    });
  }

  /**
   * Explicit Send… pipeline (Product §17.4; Tech §25.3):
   * - Consolidates all material saves since last_sent_revision into ONE Send operation.
   * - Transitions not_sent -> sent (granting participant-derived access ONLY now).
   * - Enqueues standards-based RFC 5545/5546 iTIP payloads into transactional_outbox.
   * - Returns recipient-specific browser RSVP tokens for external participants (for fallback delivery).
   */
  async sendInvitations(
    auth: AuthenticatedRequestContext,
    itemId: string,
    input: SendScheduleInvitationsRequest
  ) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Sending invitations is unavailable in read-only mode');
    }

    return this.db.withTransaction(async (tx) => {
      const cur = await this.loadRawItem(tx, actor.orgId, itemId);
      if (!cur) throw new DomainError('NOT_FOUND', 'Scheduled item not found');

      const hydrated = (await this.hydrateItems(tx, auth, [cur]))[0];
      if (!hydrated || !hydrated.permissions.canSendInvitations) {
        throw new DomainError('FORBIDDEN', 'You do not have permission to send invitations for this item');
      }

      const opId = input.operationId ?? `send-${itemId}-${Date.now()}`;
      const existingOp = await tx.query<{ id: string }>(
        `SELECT id FROM schedule_send_operations WHERE operation_id = $1`,
        [opId]
      );
      if (existingOp.rows.length > 0) {
        return { operationId: opId, idempotentReplay: true, externalRsvpTokens: [] as Array<{ email: string; token: string }> };
      }

      const commRev = Number(cur.communication_revision);
      const nextSequence = cur.ical_sequence + 1;
      const isCancelled = cur.status === 'cancelled';

      // Promote internal members from not_sent -> sent
      const mRes = await tx.query<{
        id: string;
        membership_id: string;
        account_id: string;
        email: string;
        display_name: string;
        invitation_state: string;
      }>(
        `SELECT csp.id, csp.membership_id, m.account_id, a.canonical_email AS email,
                COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email) AS display_name,
                csp.invitation_state
           FROM continuity_schedule_participants csp
           JOIN memberships m ON m.id = csp.membership_id AND m.org_id = csp.org_id AND m.state = 'active'
           JOIN accounts a ON a.id = m.account_id
          WHERE csp.org_id = $1 AND csp.schedule_item_id = $2 AND csp.is_active = true`,
        [actor.orgId, itemId]
      );

      let newInvites = 0;
      let updates = 0;
      let cancellations = 0;

      for (const m of mRes.rows) {
        if (m.invitation_state === 'not_sent') newInvites += 1;
        else if (isCancelled) cancellations += 1;
        else updates += 1;

        await tx.query(
          `UPDATE continuity_schedule_participants
              SET invitation_state = $1,
                  rsvp_status = CASE WHEN rsvp_status = 'not_sent' THEN 'no_response' ELSE rsvp_status END,
                  last_sent_revision = $2
            WHERE id = $3`,
          [isCancelled ? 'cancelled' : 'sent', commRev, m.id]
        );

        if (m.account_id !== actor.accountId) {
          const cat = isCancelled
            ? 'schedule_cancellation'
            : m.invitation_state === 'not_sent'
              ? 'schedule_invitation'
              : 'schedule_update';
          await tx.query(
            `INSERT INTO in_app_notifications (
               org_id, recipient_membership_id, recipient_account_id, category, dedupe_key,
               title, body, target_kind, target_id, project_id, metadata
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'schedule_item', $8, $9, '{}'::jsonb)
             ON CONFLICT (org_id, recipient_membership_id, dedupe_key) DO NOTHING`,
            [
              actor.orgId,
              m.membership_id,
              m.account_id,
              cat,
              `sched:${itemId}:${opId}:${m.membership_id}`,
              `${isCancelled ? 'Cancelled' : m.invitation_state === 'not_sent' ? 'Invitation' : 'Updated'}: ${cur.title}`,
              cur.location ? `Location: ${cur.location}` : `Starts at ${cur.starts_at}`,
              itemId,
              cur.project_id
            ]
          );
        }
      }

      // Promote Teams from not_sent -> sent
      await tx.query(
        `UPDATE schedule_team_participants
            SET invitation_state = $1, last_sent_revision = $2
          WHERE org_id = $3 AND schedule_item_id = $4 AND is_active = true`,
        [isCancelled ? 'cancelled' : 'sent', commRev, actor.orgId, itemId]
      );

      // External participants: generate per-recipient cryptographic fallback RSVP tokens + iTIP outbox
      const extRes = await tx.query<{
        id: string;
        email: string;
        display_name: string;
        invitation_state: string;
      }>(
        `SELECT id, email, display_name, invitation_state
           FROM schedule_external_participants
          WHERE org_id = $1 AND schedule_item_id = $2 AND is_active = true`,
        [actor.orgId, itemId]
      );

      const externalRsvpTokens: Array<{ email: string; token: string }> = [];
      for (const e of extRes.rows) {
        if (e.invitation_state === 'not_sent') newInvites += 1;
        else if (isCancelled) cancellations += 1;
        else updates += 1;

        const rawToken = crypto.randomBytes(24).toString('hex');
        const tokenHash = hashRsvpToken(rawToken);
        externalRsvpTokens.push({ email: e.email, token: rawToken });

        await tx.query(
          `UPDATE schedule_external_participants
              SET invitation_state = $1,
                  rsvp_status = CASE WHEN rsvp_status = 'not_sent' THEN 'no_response' ELSE rsvp_status END,
                  rsvp_token_hash = $2,
                  last_sent_revision = $3,
                  delivery_status = 'queued',
                  updated_at = now()
            WHERE id = $4`,
          [isCancelled ? 'cancelled' : 'sent', tokenHash, commRev, e.id]
        );

        const icsPayload = buildIcalendarInvite({
          method: isCancelled ? 'CANCEL' : 'REQUEST',
          uid: cur.ical_uid,
          sequence: nextSequence,
          summary: cur.title,
          description: cur.item_kind === 'event' ? cur.description : cur.agenda_text,
          location: cur.location || undefined,
          startUtcIso: cur.starts_at,
          endUtcIso: cur.ends_at,
          organizerEmail: cur.organizer_email,
          organizerName: cur.organizer_display_name,
          attendees: [{ email: e.email, name: e.display_name || undefined, rsvp: true }]
        });

        await this.auditJobs.enqueueOutbox(tx, {
          orgId: actor.orgId,
          topic: isCancelled ? 'schedule.itip.cancel' : 'schedule.itip.request',
          idempotencyKey: `${opId}:${e.id}`,
          payload: {
            scheduleItemId: itemId,
            recipientEmail: e.email,
            icalUid: cur.ical_uid,
            sequence: nextSequence,
            ics: icsPayload
          }
        });
      }

      await tx.query(
        `UPDATE continuity_schedule_items
            SET ical_sequence = $1, last_sent_revision = $2, external_calendar_sent = true,
                row_revision = row_revision + 1, updated_at = now()
          WHERE id = $3 AND org_id = $4`,
        [nextSequence, commRev, itemId, actor.orgId]
      );

      await tx.query(
        `INSERT INTO schedule_send_operations (
           org_id, schedule_item_id, operation_id, actor_account_id, communication_revision,
           new_invites_count, updates_count, cancellations_count
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [actor.orgId, itemId, opId, actor.accountId, commRev, newInvites, updates, cancellations]
      );

      return {
        operationId: opId,
        idempotentReplay: false,
        icalSequence: nextSequence,
        newInvites,
        updates,
        cancellations,
        externalRsvpTokens
      };
    });
  }

  async updateOwnRsvp(
    auth: AuthenticatedRequestContext,
    itemId: string,
    input: UpdateScheduleRsvpRequest
  ) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot update RSVP while organisation is read-only');
    }

    return this.db.withTransaction(async (tx) => {
      const cur = await this.loadRawItem(tx, actor.orgId, itemId);
      if (!cur) throw new DomainError('NOT_FOUND', 'Scheduled item not found');
      if (cur.organizer_membership_id === actor.membershipId) {
        throw new DomainError('VALIDATION_ERROR', 'Organiser does not have a self-RSVP');
      }

      const hydrated = (await this.hydrateItems(tx, auth, [cur]))[0];
      if (!hydrated || !hydrated.permissions.canRsvp) {
        throw new DomainError('FORBIDDEN', 'Only sent participants may update their own RSVP');
      }

      await tx.query(
        `INSERT INTO continuity_schedule_participants (
           org_id, schedule_item_id, membership_id, member_generation, participant_role,
           invitation_state, rsvp_status, is_active, rsvp_updated_at
         ) VALUES ($1, $2, $3, $4, 'required', 'sent', $5, true, now())
         ON CONFLICT (schedule_item_id, membership_id, member_generation)
         DO UPDATE SET rsvp_status = $5, rsvp_updated_at = now()`,
        [actor.orgId, itemId, actor.membershipId, actor.activationGeneration, input.rsvpStatus]
      );

      return { itemId, rsvpStatus: input.rsvpStatus };
    });
  }

  /**
   * Secure no-sign-up external browser RSVP fallback (Product §17.4; CAL-RSVP-01):
   * - Requires NO Creative Work OS account.
   * - Validates cryptographic recipient-specific token hash; rejects forged/invalid/cancelled tokens.
   */
  async submitExternalRsvp(input: ExternalScheduleRsvpRequest) {
    const tokenHash = hashRsvpToken(input.token);
    const res = await this.db.query<{
      id: string;
      schedule_item_id: string;
      email: string;
      invitation_state: string;
      is_active: boolean;
    }>(
      `SELECT id, schedule_item_id, email, invitation_state, is_active
         FROM schedule_external_participants
        WHERE rsvp_token_hash = $1`,
      [tokenHash]
    );
    const row = res.rows[0];
    if (!row || !row.is_active || row.invitation_state !== 'sent') {
      throw new DomainError('FORBIDDEN', 'Invalid, expired, or forged RSVP link');
    }

    await this.db.query(
      `UPDATE schedule_external_participants
          SET rsvp_status = $1, rsvp_updated_at = now(), updated_at = now()
        WHERE id = $2`,
      [input.rsvpStatus, row.id]
    );

    return { scheduleItemId: row.schedule_item_id, email: row.email, rsvpStatus: input.rsvpStatus };
  }

  async convertEventToMeeting(auth: AuthenticatedRequestContext, itemId: string) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot convert Event in read-only mode');
    }
    return this.db.withTransaction(async (tx) => {
      const cur = await this.loadRawItem(tx, actor.orgId, itemId);
      if (!cur) throw new DomainError('NOT_FOUND', 'Scheduled item not found');
      const hydrated = (await this.hydrateItems(tx, auth, [cur]))[0];
      if (!hydrated || !hydrated.permissions.canConvertToMeeting) {
        throw new DomainError('FORBIDDEN', 'Only editable Events may be converted to Meetings');
      }
      // Preserve same scheduling identity, logistics, attachments; transfer Description -> Agenda
      await tx.query(
        `UPDATE continuity_schedule_items
            SET item_kind = 'meeting',
                agenda_text = CASE WHEN length(btrim(agenda_text)) = 0 THEN description ELSE agenda_text END,
                description = '',
                row_revision = row_revision + 1,
                updated_by_account_id = $1,
                updated_at = now()
          WHERE id = $2 AND org_id = $3`,
        [actor.accountId, itemId, actor.orgId]
      );
      const after = (await this.loadRawItem(tx, actor.orgId, itemId))!;
      return { item: (await this.hydrateItems(tx, auth, [after]))[0]! };
    });
  }

  async cancelItem(auth: AuthenticatedRequestContext, itemId: string) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot cancel in read-only mode');
    }
    return this.db.withTransaction(async (tx) => {
      const cur = await this.loadRawItem(tx, actor.orgId, itemId);
      if (!cur) throw new DomainError('NOT_FOUND', 'Scheduled item not found');
      const hydrated = (await this.hydrateItems(tx, auth, [cur]))[0];
      if (!hydrated || !hydrated.permissions.canCancel) {
        throw new DomainError('FORBIDDEN', 'You do not have permission to cancel this item');
      }
      await tx.query(
        `UPDATE continuity_schedule_items
            SET status = 'cancelled', communication_revision = communication_revision + 1,
                row_revision = row_revision + 1, updated_by_account_id = $1, updated_at = now()
          WHERE id = $2 AND org_id = $3`,
        [actor.accountId, itemId, actor.orgId]
      );
      // Stop future attached reminders (never auto-sends external cancellation!)
      await tx.query(
        `UPDATE schedule_reminders SET status = 'stopped', updated_at = now()
          WHERE org_id = $1 AND schedule_item_id = $2 AND status = 'active'`,
        [actor.orgId, itemId]
      );
      return { id: itemId, status: 'cancelled' as const };
    });
  }

  async trashItem(auth: AuthenticatedRequestContext, itemId: string) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot delete in read-only mode');
    }
    return this.db.withTransaction(async (tx) => {
      const cur = await this.loadRawItem(tx, actor.orgId, itemId);
      if (!cur) throw new DomainError('NOT_FOUND', 'Scheduled item not found');
      const hydrated = (await this.hydrateItems(tx, auth, [cur]))[0];
      if (!hydrated || !hydrated.permissions.canDelete) {
        throw new DomainError('FORBIDDEN', 'You do not have permission to delete this item');
      }
      await tx.query(
        `UPDATE continuity_schedule_items
            SET lifecycle = 'trashed', trashed_at = now(), row_revision = row_revision + 1, updated_at = now()
          WHERE id = $1 AND org_id = $2`,
        [itemId, actor.orgId]
      );
      await tx.query(
        `UPDATE schedule_reminders SET status = 'stopped', updated_at = now()
          WHERE org_id = $1 AND schedule_item_id = $2 AND status = 'active'`,
        [actor.orgId, itemId]
      );
      return { id: itemId, lifecycle: 'trashed' as const };
    });
  }

  async takeOverOrganiser(auth: AuthenticatedRequestContext, itemId: string) {
    const actor = this.assertActiveOrgMember(auth);
    return this.db.withTransaction(async (tx) => {
      const cur = await this.loadRawItem(tx, actor.orgId, itemId);
      if (!cur) throw new DomainError('NOT_FOUND', 'Scheduled item not found');
      const hydrated = (await this.hydrateItems(tx, auth, [cur]))[0];
      if (!hydrated || !hydrated.permissions.canTakeOverOrganiser) {
        throw new DomainError('FORBIDDEN', 'Organiser takeover is only available when the organiser has departed');
      }
      await tx.query(
        `UPDATE continuity_schedule_items
            SET organizer_membership_id = $1, row_revision = row_revision + 1, updated_at = now()
          WHERE id = $2 AND org_id = $3`,
        [actor.membershipId, itemId, actor.orgId]
      );
      return { id: itemId, organizerMembershipId: actor.membershipId };
    });
  }

  async addReminder(
    auth: AuthenticatedRequestContext,
    itemId: string,
    input: CreateScheduleReminderRequest
  ) {
    const actor = this.assertActiveOrgMember(auth);
    const { item } = await this.getItem(auth, itemId);
    if (item.status === 'cancelled' || item.lifecycle === 'trashed') {
      throw new DomainError('CONFLICT', 'Cannot add reminder to cancelled or trashed item');
    }
    const remindAt =
      input.reminderKind === 'fixed'
        ? input.remindAt ?? null
        : computeRelativeReminderAt(item.startsAt, input.relativeOffsetMinutes ?? -15);
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO schedule_reminders (
         id, org_id, schedule_item_id, owner_account_id, reminder_kind, remind_at, relative_offset_minutes, status
       ) VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7, 'active')`,
      [
        id,
        actor.orgId,
        itemId,
        actor.accountId,
        input.reminderKind,
        remindAt,
        input.reminderKind === 'relative' ? (input.relativeOffsetMinutes ?? -15) : null
      ]
    );
    return { id, remindAt, status: 'active' as const };
  }

  async getPreferences(
    auth: AuthenticatedRequestContext,
    scope: 'my_work' | 'project'
  ): Promise<ScheduleViewPreferences> {
    const actor = this.assertActiveOrgMember(auth);
    const key = scope === 'my_work' ? 'schedule_my_work' : 'schedule_project';
    const res = await this.db.query<{ preferences_json: Record<string, unknown> }>(
      `SELECT preferences_json FROM user_workspace_preferences WHERE org_id = $1 AND account_id = $2`,
      [actor.orgId, actor.accountId]
    );
    const saved = (res.rows[0]?.preferences_json?.[key] ?? null) as Partial<ScheduleViewPreferences> | null;
    return { ...DEFAULT_SCHEDULE_VIEW_PREFERENCES, ...(saved ?? {}) };
  }

  async updatePreferences(
    auth: AuthenticatedRequestContext,
    input: UpdateScheduleViewPreferencesRequest
  ): Promise<ScheduleViewPreferences> {
    const actor = this.assertActiveOrgMember(auth);
    const key = input.scope === 'my_work' ? 'schedule_my_work' : 'schedule_project';
    const cur = await this.getPreferences(auth, input.scope);
    const next: ScheduleViewPreferences = {
      calendarView: input.calendarView ?? cur.calendarView,
      showCancelled: input.showCancelled ?? cur.showCancelled,
      hideDeclined: input.hideDeclined ?? cur.hideDeclined
    };
    await this.db.query(
      `INSERT INTO user_workspace_preferences (org_id, account_id, preferences_json, updated_at)
       VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (org_id, account_id)
       DO UPDATE SET preferences_json = user_workspace_preferences.preferences_json || $3::jsonb, updated_at = now()`,
      [actor.orgId, actor.accountId, JSON.stringify({ [key]: next })]
    );
    return next;
  }
}

@Controller('v1/schedule')
@UseGuards(AuthContextGuard)
export class ScheduleController {
  constructor(private readonly scheduleService: ScheduleService) {}

  @Get()
  listMyWork(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Query('includeCancelled') includeCancelled?: string
  ) {
    return this.scheduleService.listMyWorkSchedule(auth, includeCancelled === 'true');
  }

  @Get('preferences/:scope')
  getPrefs(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('scope') scope: string) {
    return this.scheduleService.getPreferences(auth, scope === 'project' ? 'project' : 'my_work');
  }

  @Patch('preferences')
  updatePrefs(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(UpdateScheduleViewPreferencesSchema))
    body: UpdateScheduleViewPreferencesRequest
  ) {
    return this.scheduleService.updatePreferences(auth, body);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreateScheduleItemRequestSchema)) body: CreateScheduleItemRequest
  ) {
    return this.scheduleService.createItem(auth, body);
  }

  @Get(':itemId')
  getItem(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string) {
    return this.scheduleService.getItem(auth, itemId);
  }

  @Patch(':itemId')
  update(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(UpdateScheduleItemRequestSchema)) body: UpdateScheduleItemRequest
  ) {
    return this.scheduleService.updateItem(auth, itemId, body);
  }

  @Post(':itemId/send')
  send(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(SendScheduleInvitationsRequestSchema))
    body: SendScheduleInvitationsRequest
  ) {
    return this.scheduleService.sendInvitations(auth, itemId, body);
  }

  @Put(':itemId/rsvp')
  rsvp(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(UpdateScheduleRsvpRequestSchema)) body: UpdateScheduleRsvpRequest
  ) {
    return this.scheduleService.updateOwnRsvp(auth, itemId, body);
  }

  @Post(':itemId/convert-to-meeting')
  convert(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string) {
    return this.scheduleService.convertEventToMeeting(auth, itemId);
  }

  @Post(':itemId/cancel')
  cancel(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string) {
    return this.scheduleService.cancelItem(auth, itemId);
  }

  @Delete(':itemId')
  trash(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string) {
    return this.scheduleService.trashItem(auth, itemId);
  }

  @Post(':itemId/take-over-organiser')
  takeOver(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string) {
    return this.scheduleService.takeOverOrganiser(auth, itemId);
  }

  @Post(':itemId/reminders')
  addReminder(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(CreateScheduleReminderRequestSchema))
    body: CreateScheduleReminderRequest
  ) {
    return this.scheduleService.addReminder(auth, itemId, body);
  }
}

@Controller('v1/projects/:projectId/schedule')
@UseGuards(AuthContextGuard)
export class ProjectScheduleController {
  constructor(private readonly scheduleService: ScheduleService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('projectId') projectId: string,
    @Query('includeCancelled') includeCancelled?: string
  ) {
    return this.scheduleService.listProjectSchedule(auth, projectId, includeCancelled === 'true');
  }
}

@Controller('v1/public/schedule-rsvp')
export class ExternalScheduleRsvpController {
  constructor(private readonly scheduleService: ScheduleService) {}

  @Post()
  submit(
    @Body(new ZodValidationPipe(ExternalScheduleRsvpRequestSchema))
    body: ExternalScheduleRsvpRequest
  ) {
    return this.scheduleService.submitExternalRsvp(body);
  }
}

@Module({
  imports: [PolicyModule, AuditJobsModule],
  controllers: [ScheduleController, ProjectScheduleController, ExternalScheduleRsvpController],
  providers: [ScheduleService],
  exports: [ScheduleService]
})
export class ScheduleMeetingsModule {}
