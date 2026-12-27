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
  ScheduleConflictsRequest,
  ScheduleConflictsRequestSchema,
  ScheduleScopeRequest,
  ScheduleScopeRequestSchema,
  UpdateScheduleRsvpRequestSchema,
  UpdateScheduleViewPreferencesRequest,
  UpdateScheduleViewPreferencesSchema
} from '@cwos/api-contracts';
import {
  DEFAULT_SCHEDULE_VIEW_PREFERENCES,
  DomainError,
  ProjectAccessLevel,
  RecurrenceRule,
  RecurrenceScope,
  RsvpStatus,
  ScheduleItemKind,
  ScheduleItemStatus,
  ScheduleItemSummary,
  ScheduleParticipantView,
  ScheduleViewPreferences,
  SERIES_HORIZON_DAYS,
  computeProjectScheduleOrientation,
  computeScheduledRemovalIso,
  evaluateScheduleItemPermissions,
  isRepeating,
  localDateTimeInZone,
  recurrenceDates,
  resolveZonedLocalDateTimeToUtc,
  validateScheduleWhen
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService, SqlExecutor } from '../../common/database/database.service';
import { groupBy } from '../../common/group-by';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { AuditJobsModule, AuditJobsService } from '../audit-jobs/audit-jobs.module';
import { buildIcalendarInvite } from '../domain-boundaries/boundaries.module';
import { NotifyService, NotifyModule } from '../notifications/notify.module';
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
  needs_review: boolean;
  starts_at: string;
  ends_at: string;
  is_all_day: boolean;
  all_day_start_date: string | null;
  all_day_end_date: string | null;
  timezone: string;
  status: ScheduleItemStatus;
  description: string;
  agenda_text: string;
  has_minutes: boolean;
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

import { replyAddressFor } from './email-replies';
const toIso = (value: string) => new Date(value).toISOString();
const horizonDate = () => new Date(Date.now() + SERIES_HORIZON_DAYS * 86_400_000).toISOString().slice(0, 10);
const shiftDate = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
const normaliseRule = (rule: RecurrenceRule | null) => rule && rule.frequency !== 'never'
  ? [rule.frequency, rule.interval, [...(rule.byWeekday ?? [])].sort(), rule.endKind, rule.endKind === 'until' ? rule.untilDate : null, rule.endKind === 'count' ? rule.count : null] : null;

/** An editor leaves empty paragraphs behind, and those are not Minutes. */
const HAS_MINUTES = `regexp_replace(s.minutes_text, '<[^>]*>|&nbsp;|[[:space:]]', '', 'g') <> '' AS has_minutes`;

interface ItemWhen { startsAt: string; endsAt: string; isAllDay: boolean; allDayStartDate: string | null; allDayEndDate: string | null }

/** The same wall-clock time and length on another date, so a series keeps its hour when clocks change. */
function moveToDate(when: ItemWhen, timezone: string, date: string): ItemWhen {
  if (when.isAllDay) {
    const days = Math.round((Date.parse(when.allDayEndDate ?? when.allDayStartDate!) - Date.parse(when.allDayStartDate!)) / 86_400_000);
    const last = shiftDate(date, days);
    return { isAllDay: true, allDayStartDate: date, allDayEndDate: last, startsAt: `${date}T00:00:00.000Z`, endsAt: `${last}T23:59:00.000Z` };
  }
  const { time } = localDateTimeInZone(when.startsAt, timezone);
  const startsAt = resolveZonedLocalDateTimeToUtc(date, time, timezone).utcIso;
  return { isAllDay: false, allDayStartDate: null, allDayEndDate: null, startsAt, endsAt: new Date(Date.parse(startsAt) + Date.parse(when.endsAt) - Date.parse(when.startsAt)).toISOString() };
}

/** Calendars recognise a series by one UID. Single dates then refer to it by their original date. */
const seriesUid = (row: RawScheduleRow) => (row.series_id ? `${row.series_id}@creativeworkos.local` : row.ical_uid);
const icsFields = (row: RawScheduleRow) => ({
  summary: row.title, description: row.item_kind === 'event' ? row.description : '', location: row.location || undefined, url: row.link_url || undefined,
  startUtcIso: row.starts_at, endUtcIso: row.ends_at, timezone: row.timezone, allDay: row.is_all_day ? { start: row.all_day_start_date!, end: row.all_day_end_date! } : undefined
});

/** For messages: the time in the item's own time zone, with the zone named. */
function formatWhen(row: RawScheduleRow): string {
  if (row.is_all_day) return row.all_day_start_date === row.all_day_end_date ? `${row.all_day_start_date}, all day` : `${row.all_day_start_date} to ${row.all_day_end_date}`;
  const start = localDateTimeInZone(row.starts_at, row.timezone);
  return `${start.date} ${start.time}–${localDateTimeInZone(row.ends_at, row.timezone).time} (${row.timezone})`;
}

/** The same for a guest, who reads it in an email or on the answer page and not in the app: `Thu 31 Dec 2026, 08:30–10:00 (Asia/Kolkata)`. */
const guestWhen = (row: RawScheduleRow): string => formatWhen(row).replace(/(\d{4}-\d{2}-\d{2})( (?=\d))?/g, (_, day: string, time?: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(',', '') + (time ? ', ' : ''));

function computeRelativeReminderAt(startsAtIso: string, offsetMinutes: number): string {
  const ms = Date.parse(startsAtIso);
  return new Date(ms + offsetMinutes * 60_000).toISOString();
}

@Injectable()
export class ScheduleService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly auditJobs: AuditJobsService,
    private readonly notify: NotifyService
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
        via_team: boolean;
      }>(
        `SELECT csp.id, csp.schedule_item_id, csp.membership_id, m.account_id,
                COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email) AS display_name,
                a.canonical_email AS email,
                csp.participant_role, csp.invitation_state, csp.rsvp_status, csp.via_team
           FROM continuity_schedule_participants csp
           JOIN memberships m
             ON m.id = csp.membership_id AND m.org_id = csp.org_id
            AND m.state = 'active' AND m.activation_generation = csp.member_generation
           JOIN accounts a ON a.id = m.account_id
          WHERE csp.org_id = $1 AND csp.schedule_item_id = ANY($2::uuid[]) AND csp.is_active = true
            -- A Team member's answer counts only while a Team that is still invited still has them.
            AND (NOT csp.via_team OR EXISTS (
              SELECT 1 FROM schedule_team_participants stp
                JOIN org_teams ot ON ot.id = stp.team_id AND ot.archived_at IS NULL
                JOIN team_memberships tm ON tm.team_id = stp.team_id AND tm.membership_id = csp.membership_id
                 AND tm.member_generation = csp.member_generation AND tm.is_active
               WHERE stp.schedule_item_id = csp.schedule_item_id AND stp.is_active AND stp.invitation_state = 'sent'))`,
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

    const removedRes = await q.query<{ schedule_item_id: string }>(
      `SELECT schedule_item_id FROM continuity_schedule_participants WHERE org_id = $1 AND schedule_item_id = ANY($2::uuid[]) AND NOT is_active AND invitation_state = 'sent' AND NOT via_team
       UNION SELECT schedule_item_id FROM schedule_team_participants WHERE org_id = $1 AND schedule_item_id = ANY($2::uuid[]) AND NOT is_active AND invitation_state = 'sent'
       UNION SELECT schedule_item_id FROM schedule_external_participants WHERE org_id = $1 AND schedule_item_id = ANY($2::uuid[]) AND NOT is_active AND invitation_state = 'sent'`,
      [actor.orgId, itemIds]
    );
    const owedRemoval = new Set(removedRes.rows.map((row) => row.schedule_item_id));

    const attachCountByItem = new Map<string, number>();
    for (const a of attachRes.rows) attachCountByItem.set(a.schedule_item_id, Number(a.count));

    const results: ScheduleItemSummary[] = [];
    for (const r of rows) {
      const mParts = memberPartRes.rows.filter((p) => p.schedule_item_id === r.id);
      const tParts = teamPartRes.rows.filter((p) => p.schedule_item_id === r.id);
      const eParts = extPartRes.rows.filter((p) => p.schedule_item_id === r.id);

      const myMemberPart = mParts.find((p) => p.membership_id === actor.membershipId);
      const hasSentDirect = myMemberPart?.invitation_state === 'sent' && !myMemberPart.via_team;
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
          rsvpStatus: p.rsvp_status,
          ...(p.via_team ? { viaTeam: true } : {})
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
      const hasSentRecipients = mParts.some((p) => p.participant_role !== 'organizer' && p.invitation_state === 'sent') ||
        tParts.some((t) => t.invitation_state === 'sent') || eParts.some((e) => e.invitation_state === 'sent');
      const hasPendingSend = hasUnsentRecipients || owedRemoval.has(r.id) || (hasSentRecipients && commRev > sentRev);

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
        hasMinutes: r.has_minutes,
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
        ...(r.needs_review && r.status !== 'cancelled' && Date.parse(r.ends_at) > Date.now() && (permissions.canEdit || permissions.canTakeOverOrganiser)
          ? { review: r.organizer_state === 'active' ? 'people_left' as const : 'organiser_left' as const } : {}),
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
              oa.canonical_email AS organizer_email, om.state AS organizer_state, s.needs_review,
              s.starts_at::text, s.ends_at::text, s.is_all_day,
              s.all_day_start_date::text, s.all_day_end_date::text, s.timezone,
              s.status, s.description, s.agenda_text, ${HAS_MINUTES}, s.location, s.link_url, s.is_org_wide,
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
              oa.canonical_email AS organizer_email, om.state AS organizer_state, s.needs_review,
              s.starts_at::text, s.ends_at::text, s.is_all_day,
              s.all_day_start_date::text, s.all_day_end_date::text, s.timezone,
              s.status, s.description, s.agenda_text, ${HAS_MINUTES}, s.location, s.link_url, s.is_org_wide,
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
                 AND csp.is_active = true AND csp.invitation_state = 'sent' AND NOT csp.via_team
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
              oa.canonical_email AS organizer_email, om.state AS organizer_state, s.needs_review,
              s.starts_at::text, s.ends_at::text, s.is_all_day,
              s.all_day_start_date::text, s.all_day_end_date::text, s.timezone,
              s.status, s.description, s.agenda_text, ${HAS_MINUTES}, s.location, s.link_url, s.is_org_wide,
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

  /** Members who can open an item now, by membership. Naming or reminding someone never opens it for them. */
  async whoCanOpen(tx: SqlExecutor, orgId: string, itemId: string): Promise<Map<string, { accountId: string; name: string }>> {
    const members = await tx.query<{ id: string; account_id: string; name: string; project_id: string | null; inside: boolean }>(
      `SELECT m.id, m.account_id, COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email) AS name, s.project_id,
              s.is_org_wide OR s.organizer_membership_id = m.id
                OR EXISTS (SELECT 1 FROM continuity_schedule_participants p WHERE p.schedule_item_id = s.id AND p.membership_id = m.id AND p.is_active AND p.invitation_state = 'sent')
                OR EXISTS (SELECT 1 FROM schedule_team_participants p JOIN team_memberships tm ON tm.team_id = p.team_id AND tm.is_active AND tm.member_generation = m.activation_generation
                            WHERE p.schedule_item_id = s.id AND tm.membership_id = m.id AND p.is_active AND p.invitation_state = 'sent') AS inside
         FROM continuity_schedule_items s JOIN memberships m ON m.org_id = s.org_id AND m.state = 'active' JOIN accounts a ON a.id = m.account_id
        WHERE s.id = $1 AND s.org_id = $2 ORDER BY name`, [itemId, orgId]);
    const open = new Map<string, { accountId: string; name: string }>();
    for (const m of members.rows) {
      if (m.inside || (m.project_id && (await this.policy.evaluateMembershipProjectAccess(tx, orgId, m.id, m.project_id)) !== 'none')) open.set(m.id, { accountId: m.account_id, name: m.name });
    }
    return open;
  }

  async listPeople(auth: AuthenticatedRequestContext, itemId: string) {
    const { item } = await this.getItem(auth, itemId);
    const actor = this.assertActiveOrgMember(auth);
    if (!item.permissions.canEdit) return { members: [], teams: [] };
    const open = await this.whoCanOpen(this.db.db, actor.orgId, itemId);
    // A Team stands for the people in it now who can open this.
    const teams = await this.db.query<{ teamId: string; name: string; membershipIds: string[] }>(
      `SELECT t.id AS "teamId", t.name, array_agg(m.id::text) AS "membershipIds" FROM org_teams t
         JOIN team_memberships tm ON tm.team_id = t.id AND tm.is_active JOIN memberships m ON m.id = tm.membership_id AND m.activation_generation = tm.member_generation
        WHERE t.org_id = $1 AND t.archived_at IS NULL AND m.id = ANY($2::uuid[]) GROUP BY t.id, t.name ORDER BY t.name`, [actor.orgId, [...open.keys()]]);
    return { members: Array.from(open, ([membershipId, m]) => ({ membershipId, displayName: m.name })).filter((m) => m.membershipId !== actor.membershipId), teams: teams.rows };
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
      for_name: string | null;
      set_by_name: string | null;
    }>(
      `SELECT r.id, reminder_kind, remind_at::text, relative_offset_minutes, status,
              CASE WHEN r.owner_account_id <> $3 THEN COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email) END AS for_name,
              CASE WHEN r.owner_account_id = $3 AND r.created_by_account_id <> $3 THEN COALESCE(NULLIF(btrim(c.display_name), ''), c.canonical_email) END AS set_by_name
         FROM schedule_reminders r JOIN accounts a ON a.id = r.owner_account_id LEFT JOIN accounts c ON c.id = r.created_by_account_id
        WHERE r.org_id = $1 AND r.schedule_item_id = $2 AND (r.owner_account_id = $3 OR r.created_by_account_id = $3)
        ORDER BY r.created_at ASC`,
      [actor.orgId, itemId, actor.accountId]
    );

    return {
      item,
      reminders: reminders.rows.map((r) => ({
        id: r.id,
        reminderKind: r.reminder_kind,
        remindAt: r.remind_at,
        relativeOffsetMinutes: r.relative_offset_minutes,
        status: r.status,
        forName: r.for_name,
        setByName: r.set_by_name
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
        throw new DomainError('FORBIDDEN', 'Only an Admin or Owner can make an Event for everyone.');
      }
      if (input.itemKind !== 'event') {
        throw new DomainError('VALIDATION_ERROR', 'Only an Event can be for everyone.');
      }
    }

    return this.db.withTransaction(async (tx) => {
      const projectId = input.isOrgWide ? null : (input.projectId ?? null);
      if (projectId) {
        await this.policy.assertProjectAction(tx, auth, projectId, 'edit_content');
      }

      const description = input.itemKind === 'event' ? (input.description ?? '') : '';
      const agendaText = '';
      const rule = isRepeating(input.recurrenceRule) ? input.recurrenceRule : null;
      const firstDate = input.isAllDay ? (input.allDayStartDate ?? input.startsAt.slice(0, 10)) : localDateTimeInZone(input.startsAt, input.timezone).date;
      const dates = rule ? recurrenceDates(rule, firstDate, horizonDate()) : [firstDate];
      if (dates.length === 0) throw new DomainError('VALIDATION_ERROR', 'This repeat pattern has no dates. Check when it ends.');
      const seriesId = rule ? crypto.randomUUID() : null;
      let firstItemId = '';
      for (const date of dates) {
      const itemId = crypto.randomUUID();
      firstItemId ||= itemId;
      const icalUid = `${itemId}@creativeworkos.local`;
      const when = rule ? moveToDate({ startsAt: input.startsAt, endsAt: input.endsAt, isAllDay: input.isAllDay, allDayStartDate: input.allDayStartDate ?? null, allDayEndDate: input.allDayEndDate ?? null }, input.timezone, date)
        : { startsAt: input.startsAt, endsAt: input.endsAt, allDayStartDate: input.isAllDay ? firstDate : null, allDayEndDate: input.isAllDay ? (input.allDayEndDate ?? input.endsAt.slice(0, 10)) : null };

      await tx.query(
        `INSERT INTO continuity_schedule_items (
           id, org_id, project_id, title, item_kind, organizer_membership_id,
           starts_at, ends_at, is_all_day, all_day_start_date, all_day_end_date, timezone,
           status, description, agenda_text, location, link_url, is_org_wide,
           recurrence_rule, ical_uid, ical_sequence, communication_revision, last_sent_revision,
           lifecycle, row_revision, updated_by_account_id, series_id, occurrence_date, series_extended_through
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7::timestamptz, $8::timestamptz, $9, $10::date, $11::date, $12,
           'scheduled', $13, $14, $15, $16, $17,
           $18::jsonb, $19, 0, 1, 0,
           'active', 1, $20, $21, $22::date, $23::date
         )`,
        [
          itemId,
          actor.orgId,
          projectId,
          input.title.trim(),
          input.itemKind,
          actor.membershipId,
          when.startsAt,
          when.endsAt,
          input.isAllDay,
          when.allDayStartDate,
          when.allDayEndDate,
          input.timezone,
          description,
          agendaText,
          input.location.trim(),
          input.linkUrl.trim(),
          input.isOrgWide,
          rule ? JSON.stringify(rule) : null,
          icalUid,
          actor.accountId,
          seriesId,
          rule ? date : null,
          rule && rule.endKind === 'never' ? horizonDate() : null
        ]
      );

      // Save participants as NOT SENT (Save NEVER sends invitations!)
      await this.syncParticipants(tx, actor.orgId, itemId, actor.membershipId, input.participants);
      }
      const itemId = firstItemId;

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId,
        actorAccountId: actor.accountId,
        targetKind: 'schedule_item',
        targetId: itemId,
        action: 'schedule_item_created',
        metadata: { itemKind: input.itemKind, projectId, isOrgWide: input.isOrgWide, occurrences: dates.length }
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
         DO UPDATE SET participant_role = EXCLUDED.participant_role, is_active = true, removed_at = NULL, via_team = false,
           invitation_state = CASE WHEN continuity_schedule_participants.is_active AND NOT continuity_schedule_participants.via_team
             THEN continuity_schedule_participants.invitation_state ELSE 'not_sent' END`,
        [orgId, itemId, m.membershipId, gen, m.role]
      );
    }
    await tx.query(
      `UPDATE continuity_schedule_participants
          SET is_active = false, removed_at = now()
        WHERE org_id = $1 AND schedule_item_id = $2 AND is_active = true
          AND participant_role <> 'organizer' AND NOT via_team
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
         DO UPDATE SET participant_role = EXCLUDED.participant_role, is_active = true, removed_at = NULL,
           invitation_state = CASE WHEN schedule_team_participants.is_active THEN schedule_team_participants.invitation_state ELSE 'not_sent' END`,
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
                       invitation_state = CASE WHEN schedule_external_participants.is_active THEN schedule_external_participants.invitation_state ELSE 'not_sent' END,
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

  /** The rows an action covers: one occurrence, it and the later ones, or the whole series. */
  private async scopeRows(tx: SqlExecutor, cur: RawScheduleRow, scope: RecurrenceScope | undefined): Promise<RawScheduleRow[]> {
    if (!cur.series_id || !scope || scope === 'this') return [cur];
    const res = await tx.query<{ id: string }>(
      `SELECT id FROM continuity_schedule_items
        WHERE org_id = $1 AND series_id = $2 AND lifecycle = 'active' AND ($3::date IS NULL OR occurrence_date >= $3::date)
        ORDER BY occurrence_date FOR UPDATE`,
      [cur.org_id, cur.series_id, scope === 'this_and_future' ? cur.occurrence_date : null]
    );
    const rows: RawScheduleRow[] = [];
    for (const { id } of res.rows) rows.push((await this.loadRawItem(tx, cur.org_id, id))!);
    return rows;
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
      const before = (await this.hydrateItems(tx, auth, [cur]))[0];
      if (!before || !before.permissions.canEdit) {
        throw new DomainError('FORBIDDEN', 'You do not have permission to edit this scheduled item');
      }
      if (input.projectId !== undefined && input.projectId !== cur.project_id) {
        if (cur.is_org_wide && input.projectId) throw new DomainError('VALIDATION_ERROR', 'An Event for everyone does not belong to a Project.');
        if (cur.project_id) await this.policy.assertProjectAction(tx, auth, cur.project_id, 'edit_content');
        if (input.projectId) await this.policy.assertProjectAction(tx, auth, input.projectId, 'edit_content');
      }

      const isAllDay = input.isAllDay ?? cur.is_all_day;
      const timezone = input.timezone ?? cur.timezone;
      const target = {
        startsAt: input.startsAt ?? toIso(cur.starts_at), endsAt: input.endsAt ?? toIso(cur.ends_at), isAllDay,
        allDayStartDate: isAllDay ? (input.allDayStartDate ?? cur.all_day_start_date ?? (input.startsAt ?? toIso(cur.starts_at)).slice(0, 10)) : null,
        allDayEndDate: isAllDay ? (input.allDayEndDate ?? cur.all_day_end_date ?? (input.endsAt ?? toIso(cur.ends_at)).slice(0, 10)) : null
      };
      const whenCheck = validateScheduleWhen({ ...target, timezone });
      if (!whenCheck.valid) throw new DomainError('VALIDATION_ERROR', whenCheck.reason ?? 'Invalid date/time range');
      const whenChanged = target.startsAt !== toIso(cur.starts_at) || target.endsAt !== toIso(cur.ends_at) || isAllDay !== cur.is_all_day ||
        target.allDayStartDate !== cur.all_day_start_date || target.allDayEndDate !== cur.all_day_end_date || timezone !== cur.timezone;

      const nextRule = input.recurrenceRule === undefined ? cur.recurrence_rule : isRepeating(input.recurrenceRule) ? input.recurrenceRule : null;
      const ruleChanged = input.recurrenceRule !== undefined && JSON.stringify(normaliseRule(nextRule)) !== JSON.stringify(normaliseRule(cur.recurrence_rule));
      // A new pattern always starts here. Earlier occurrences are history and keep theirs.
      const scope: RecurrenceScope = cur.series_id ? (ruleChanged ? 'this_and_future' : input.recurrenceScope) : 'this';
      const rows = await this.scopeRows(tx, cur, scope);

      const curDate = cur.occurrence_date ?? localDateTimeInZone(cur.starts_at, cur.timezone).date;
      const targetDate = isAllDay ? target.allDayStartDate! : localDateTimeInZone(target.startsAt, timezone).date;
      const originalDate = cur.is_all_day ? cur.all_day_start_date! : localDateTimeInZone(cur.starts_at, cur.timezone).date;
      const dayShift = Math.round((Date.parse(targetDate) - Date.parse(originalDate)) / 86_400_000);

      const plan = new Map<string, string>();
      let extraDates: string[] = [];
      const surplus = new Set<string>();
      if (ruleChanged && nextRule) {
        const dates = recurrenceDates(nextRule, targetDate, horizonDate());
        if (dates.length === 0) throw new DomainError('VALIDATION_ERROR', 'This repeat pattern has no dates. Check when it ends.');
        rows.forEach((row, index) => { if (dates[index]) plan.set(row.id, dates[index]!); else surplus.add(row.id); });
        extraDates = dates.slice(rows.length);
      } else if (ruleChanged) {
        plan.set(cur.id, targetDate);
        rows.forEach((row) => { if (row.id !== cur.id) surplus.add(row.id); });
      } else {
        for (const row of rows) {
          const own = row.is_all_day ? row.all_day_start_date! : localDateTimeInZone(row.starts_at, row.timezone).date;
          plan.set(row.id, row.id === cur.id ? targetDate : shiftDate(own, dayShift));
        }
      }
      // Changing only later occurrences makes them their own series, so a later "entire series" change leaves the past alone.
      const splits = Boolean(cur.series_id) && scope === 'this_and_future' && rows.some(() => true) &&
        (await tx.query(`SELECT 1 FROM continuity_schedule_items WHERE org_id = $1 AND series_id = $2 AND occurrence_date < $3::date LIMIT 1`, [actor.orgId, cur.series_id, curDate])).rows.length > 0;
      const seriesId = ruleChanged && !nextRule ? null : splits || (!cur.series_id && nextRule) ? crypto.randomUUID() : cur.series_id;
      const horizon = nextRule?.endKind === 'never' ? horizonDate() : null;

      for (const row of rows) {
        if (surplus.has(row.id)) {
          await this.trashRow(tx, row);
          continue;
        }
        const date = plan.get(row.id)!;
        const when = whenChanged || ruleChanged ? (row.id === cur.id ? target : moveToDate(target, timezone, date)) : null;
        const next = {
          title: input.title?.trim() ?? row.title,
          location: input.location?.trim() ?? row.location,
          link: input.linkUrl?.trim() ?? row.link_url,
          description: row.item_kind === 'event' && input.description !== undefined ? input.description : row.description,
          projectId: input.projectId !== undefined ? input.projectId : row.project_id
        };
        const participantsChanged = input.participants !== undefined && (await this.participantsDiffer(tx, row, input.participants));
        // Minor Description wording alone never asks for a new message to participants.
        const material = Boolean(when) || next.title !== row.title || next.location !== row.location || next.link !== row.link_url || participantsChanged;
        await tx.query(
          `UPDATE continuity_schedule_items
              SET title = $1, starts_at = $2::timestamptz, ends_at = $3::timestamptz, is_all_day = $4, all_day_start_date = $5::date, all_day_end_date = $6::date,
                  timezone = $7, description = $8, location = $9, link_url = $10, project_id = $11, recurrence_rule = $12::jsonb,
                  series_id = $13, occurrence_date = $14::date, series_extended_through = $15::date,
                  communication_revision = communication_revision + $16, row_revision = row_revision + 1, updated_by_account_id = $17, updated_at = now()
            WHERE id = $18 AND org_id = $19`,
          [
            next.title, when?.startsAt ?? row.starts_at, when?.endsAt ?? row.ends_at, when ? isAllDay : row.is_all_day,
            when ? when.allDayStartDate : row.all_day_start_date, when ? when.allDayEndDate : row.all_day_end_date, when ? timezone : row.timezone,
            next.description, next.location, next.link, next.projectId, seriesId && nextRule ? JSON.stringify(nextRule) : null,
            seriesId, seriesId ? (scope === 'this' && cur.series_id ? row.occurrence_date : date) : null, horizon,
            material ? 1 : 0, actor.accountId, row.id, actor.orgId
          ]
        );
        if (participantsChanged) await this.syncParticipants(tx, actor.orgId, row.id, row.organizer_membership_id, input.participants!);
        if (when) await this.moveRelativeReminders(tx, actor.orgId, row.id, when.startsAt);
      }
      for (const date of extraDates) await this.copyOccurrence(tx, actor.orgId, cur.id, date);

      await this.auditJobs.appendAudit(tx, {
        orgId: actor.orgId, actorAccountId: actor.accountId, targetKind: 'schedule_item', targetId: itemId, action: 'schedule_item_updated',
        metadata: { scope, items: rows.length - surplus.size, added: extraDates.length, removed: surplus.size }
      });
      const after = (await this.loadRawItem(tx, actor.orgId, itemId))!;
      return { item: (await this.hydrateItems(tx, auth, [after]))[0]! };
    });
  }

  private async participantsDiffer(tx: SqlExecutor, row: RawScheduleRow, wanted: CreateScheduleItemRequest['participants']): Promise<boolean> {
    const res = await tx.query<{ key: string }>(
      `SELECT 'm:' || membership_id || ':' || participant_role AS key FROM continuity_schedule_participants
        WHERE schedule_item_id = $1 AND is_active AND participant_role <> 'organizer' AND NOT via_team
       UNION SELECT 't:' || team_id || ':' || participant_role FROM schedule_team_participants WHERE schedule_item_id = $1 AND is_active
       UNION SELECT 'e:' || lower(email) || ':' || participant_role FROM schedule_external_participants WHERE schedule_item_id = $1 AND is_active`,
      [row.id]
    );
    const next = new Set(wanted.filter((p) => p.membershipId !== row.organizer_membership_id || p.kind !== 'member').map((p) =>
      p.kind === 'member' ? `m:${p.membershipId}:${p.role}` : p.kind === 'team' ? `t:${p.teamId}:${p.role}` : `e:${p.email?.trim().toLowerCase()}:${p.role}`));
    return next.size !== res.rows.length || res.rows.some((r) => !next.has(r.key));
  }

  private async moveRelativeReminders(tx: SqlExecutor, orgId: string, itemId: string, startsAt: string) {
    await tx.query(
      `UPDATE schedule_reminders SET remind_at = $1::timestamptz + make_interval(mins => COALESCE(relative_offset_minutes, -15)),
              -- A reminder that already fired fires again only when its new time is still ahead.
              delivered_at = CASE WHEN $1::timestamptz + make_interval(mins => COALESCE(relative_offset_minutes, -15)) > now() THEN NULL ELSE delivered_at END,
              updated_at = now()
        WHERE org_id = $2 AND schedule_item_id = $3 AND reminder_kind = 'relative' AND status = 'active'`,
      [startsAt, orgId, itemId]
    );
  }

  /** Adds one more occurrence like `fromId`, with its participants. New occurrences are never sent on their own. */
  private async copyOccurrence(tx: SqlExecutor, orgId: string, fromId: string, date: string) {
    const from = (await this.loadRawItem(tx, orgId, fromId))!;
    const when = moveToDate({
      startsAt: toIso(from.starts_at), endsAt: toIso(from.ends_at), isAllDay: from.is_all_day, allDayStartDate: from.all_day_start_date, allDayEndDate: from.all_day_end_date
    }, from.timezone, date);
    const id = crypto.randomUUID();
    await tx.query(
      `INSERT INTO continuity_schedule_items (
         id, org_id, project_id, title, item_kind, organizer_membership_id, starts_at, ends_at, is_all_day, all_day_start_date, all_day_end_date, timezone,
         status, description, location, link_url, is_org_wide, recurrence_rule, series_id, occurrence_date, series_extended_through, ical_uid, updated_by_account_id,
         communication_revision, last_sent_revision)
       SELECT $1, org_id, project_id, title, item_kind, organizer_membership_id, $2::timestamptz, $3::timestamptz, is_all_day, $4::date, $5::date, timezone,
              'scheduled', description, location, link_url, is_org_wide, recurrence_rule, series_id, $6::date, series_extended_through, $7, updated_by_account_id, 1, 0
         FROM continuity_schedule_items WHERE id = $8 AND org_id = $9`,
      [id, when.startsAt, when.endsAt, when.allDayStartDate, when.allDayEndDate, date, `${id}@creativeworkos.local`, fromId, orgId]
    );
    // An invitation to the whole series covers the occurrences added later. Everything else waits for Send.
    await tx.query(
      `INSERT INTO continuity_schedule_participants (org_id, schedule_item_id, membership_id, member_generation, participant_role, invitation_state, rsvp_status, is_active)
       SELECT csp.org_id, $1, csp.membership_id, csp.member_generation, csp.participant_role, csp.invitation_state,
              CASE WHEN csp.invitation_state = 'sent' THEN 'no_response' ELSE 'not_sent' END, true
         FROM continuity_schedule_participants csp JOIN memberships m ON m.id = csp.membership_id AND m.state = 'active' AND m.activation_generation = csp.member_generation
        WHERE csp.schedule_item_id = $2 AND csp.is_active AND NOT csp.via_team AND csp.invitation_state <> 'cancelled'`, [id, fromId]);
    await tx.query(
      `INSERT INTO schedule_team_participants (org_id, schedule_item_id, team_id, participant_role, invitation_state, is_active)
       SELECT org_id, $1, team_id, participant_role, invitation_state, true FROM schedule_team_participants
        WHERE schedule_item_id = $2 AND is_active AND invitation_state <> 'cancelled'`, [id, fromId]);
    await tx.query(
      `INSERT INTO schedule_external_participants (org_id, schedule_item_id, contact_person_id, email, display_name, participant_role, invitation_state, rsvp_status, rsvp_token_hash, is_active)
       SELECT org_id, $1, contact_person_id, email, display_name, participant_role, invitation_state, CASE WHEN invitation_state = 'sent' THEN 'no_response' ELSE 'not_sent' END, rsvp_token_hash, true
         FROM schedule_external_participants WHERE schedule_item_id = $2 AND is_active AND invitation_state <> 'cancelled'`, [id, fromId]);
    await tx.query(`UPDATE continuity_schedule_items SET last_sent_revision = 1 WHERE id = $1 AND EXISTS (
        SELECT 1 FROM continuity_schedule_items f WHERE f.id = $2 AND f.last_sent_revision > 0)`, [id, fromId]);
    return id;
  }

  /** Run by the scheduler. Keeps a year of occurrences ahead for every series without an end. */
  async extendSeries(limit = 20): Promise<number> {
    const target = horizonDate();
    const due = await this.db.query<{ org_id: string; series_id: string }>(
      `SELECT org_id, series_id FROM continuity_schedule_items
        WHERE series_id IS NOT NULL AND lifecycle = 'active' AND recurrence_rule->>'endKind' = 'never'
        GROUP BY org_id, series_id
       HAVING COALESCE(max(series_extended_through), 'epoch'::date) < $1::date - 30
        LIMIT $2`, [target, limit]);
    // A series that has an end but holds only its first record comes from before occurrences existed.
    const old = await this.db.query<{ org_id: string; series_id: string }>(
      `SELECT org_id, series_id FROM continuity_schedule_items
        WHERE series_id = id AND lifecycle = 'active' AND recurrence_rule IS NOT NULL AND recurrence_rule->>'endKind' <> 'never' AND series_extended_through IS NULL LIMIT $1`, [limit]);
    let added = 0;
    for (const { org_id: orgId, series_id: seriesId } of [...due.rows, ...old.rows]) {
      added += await this.db.withTransaction(async (tx) => {
        const rows = await tx.query<{ id: string; occurrence_date: string; recurrence_rule: RecurrenceRule; status: string; lifecycle: string }>(
          `SELECT id, occurrence_date::text, recurrence_rule, status, lifecycle FROM continuity_schedule_items WHERE org_id = $1 AND series_id = $2 ORDER BY occurrence_date FOR UPDATE`, [orgId, seriesId]);
        const last = rows.rows.filter((r) => r.lifecycle === 'active' && r.status !== 'cancelled').at(-1);
        await tx.query(`UPDATE continuity_schedule_items SET series_extended_through = $1::date WHERE org_id = $2 AND series_id = $3`, [target, orgId, seriesId]);
        // The last one was cancelled or deleted with "this and future", so the series has ended.
        if (!last || last.occurrence_date !== rows.rows.at(-1)!.occurrence_date) return 0;
        const known = new Set(rows.rows.map((r) => r.occurrence_date));
        const missing = recurrenceDates(last.recurrence_rule, rows.rows[0]!.occurrence_date, target).filter((date) => date > last.occurrence_date && !known.has(date));
        for (const date of missing) await this.copyOccurrence(tx, orgId, last.id, date);
        return missing.length;
      });
    }
    return added;
  }

  /** What Send would do now, so the organiser reviews it first (UX §25.6). Nothing is changed. */
  async previewSend(auth: AuthenticatedRequestContext, itemId: string, scope?: RecurrenceScope) {
    const actor = this.assertActiveOrgMember(auth);
    const cur = await this.loadRawItem(null, actor.orgId, itemId);
    if (!cur) throw new DomainError('NOT_FOUND', 'Scheduled item not found');
    const item = (await this.hydrateItems(null, auth, [cur]))[0];
    if (!item?.permissions.canSendInvitations) throw new DomainError('FORBIDDEN', 'You do not have permission to send invitations for this item');
    const rows = await this.db.withTransaction((tx) => this.scopeRows(tx, cur, scope));
    const res = await this.db.query<{ name: string; kind: 'member' | 'team' | 'external'; active: boolean; state: string; behind: boolean }>(
      `SELECT DISTINCT lower(name), name, kind, active, state, behind FROM (
         SELECT COALESCE(NULLIF(btrim(a.display_name), ''), a.canonical_email::text) AS name, 'member' AS kind, p.is_active AS active, p.invitation_state AS state,
                s.communication_revision > s.last_sent_revision OR p.last_sent_revision < s.communication_revision AS behind
           FROM continuity_schedule_participants p JOIN continuity_schedule_items s ON s.id = p.schedule_item_id JOIN memberships m ON m.id = p.membership_id AND m.state = 'active' JOIN accounts a ON a.id = m.account_id
          WHERE p.schedule_item_id = ANY($1::uuid[]) AND p.participant_role <> 'organizer' AND NOT p.via_team
         UNION ALL SELECT ot.name, 'team', p.is_active, p.invitation_state, p.last_sent_revision < s.communication_revision
           FROM schedule_team_participants p JOIN continuity_schedule_items s ON s.id = p.schedule_item_id JOIN org_teams ot ON ot.id = p.team_id WHERE p.schedule_item_id = ANY($1::uuid[])
         UNION ALL SELECT COALESCE(NULLIF(p.display_name, '') || ' (' || p.email || ')', p.email), 'external', p.is_active, p.invitation_state, p.last_sent_revision < s.communication_revision
           FROM schedule_external_participants p JOIN continuity_schedule_items s ON s.id = p.schedule_item_id WHERE p.schedule_item_id = ANY($1::uuid[])
       ) r ORDER BY lower(name)`,
      [rows.map((r) => r.id)]
    );
    const cancelled = cur.status === 'cancelled';
    const pick = (test: (r: (typeof res.rows)[number]) => boolean) => [...new Map(res.rows.filter(test).map((r) => [`${r.kind}:${r.name}`, { name: r.name, kind: r.kind }])).values()];
    return {
      occurrences: rows.length,
      newInvitations: cancelled ? [] : pick((r) => r.active && r.state !== 'sent'),
      updates: cancelled ? [] : pick((r) => r.active && r.state === 'sent' && r.behind),
      cancellations: pick((r) => r.state === 'sent' && (cancelled || !r.active))
    };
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
      const existingOp = await tx.query<{ id: string }>(`SELECT id FROM schedule_send_operations WHERE operation_id = $1`, [opId]);
      const externalRsvpTokens: Array<{ email: string; token: string }> = [];
      if (existingOp.rows.length > 0) return { operationId: opId, idempotentReplay: true, externalRsvpTokens };

      const rows = await this.scopeRows(tx, cur, input.recurrenceScope);
      const wholeSeries = rows.length > 1;
      const ids = rows.map((r) => r.id);
      const isCancelled = cur.status === 'cancelled';
      const when = `${formatWhen(cur)}${cur.location ? ` · ${cur.location}` : ''}`;
      const counts = { new: new Set<string>(), update: new Set<string>(), cancel: new Set<string>() };

      // One message per person, however many occurrences or Teams lead to them.
      const people = await tx.query<{ membership_id: string; account_id: string; direct: boolean; was_sent: boolean; active: boolean }>(
        `SELECT membership_id, account_id, bool_or(direct) AS direct, bool_or(was_sent) AS was_sent, bool_or(active) AS active FROM (
           SELECT p.membership_id, m.account_id, true AS direct, p.invitation_state = 'sent' AS was_sent, p.is_active AS active
             FROM continuity_schedule_participants p JOIN memberships m ON m.id = p.membership_id AND m.state = 'active'
            WHERE p.schedule_item_id = ANY($1::uuid[]) AND NOT p.via_team AND p.participant_role <> 'organizer' AND (p.is_active OR p.invitation_state = 'sent')
           UNION ALL SELECT tm.membership_id, m.account_id, false, p.invitation_state = 'sent', p.is_active
             FROM schedule_team_participants p JOIN team_memberships tm ON tm.team_id = p.team_id AND tm.is_active
             JOIN memberships m ON m.id = tm.membership_id AND m.state = 'active' AND m.activation_generation = tm.member_generation
            WHERE p.schedule_item_id = ANY($1::uuid[]) AND (p.is_active OR p.invitation_state = 'sent')
         ) r GROUP BY membership_id, account_id`,
        [ids]
      );
      for (const person of people.rows) {
        const kind = isCancelled || !person.active ? 'cancel' : person.was_sent ? 'update' : 'new';
        if (kind === 'cancel' && !person.was_sent) continue;
        counts[kind].add(person.account_id);
        if (person.account_id === actor.accountId) continue;
        const what = cur.item_kind === 'meeting' ? 'Meeting' : 'Event';
        await this.notify.send(tx, {
          orgId: actor.orgId, membershipId: person.membership_id, accountId: person.account_id,
          category: kind === 'cancel' ? 'schedule_cancellation' : kind === 'new' ? 'schedule_invitation' : 'schedule_update',
          dedupeKey: `sched:${opId}:${person.membership_id}`,
          title: `${kind === 'cancel' ? (isCancelled ? `${what} cancelled` : 'Invitation withdrawn') : kind === 'new' ? 'Invitation' : `${what} updated`}: ${cur.title}`,
          body: wholeSeries ? `${rows.length} dates, first ${when}` : when,
          // Someone removed from the item can no longer open it.
          targetKind: kind === 'cancel' && !isCancelled ? null : 'schedule_item', targetId: kind === 'cancel' && !isCancelled ? null : itemId, projectId: null
        });
      }

      const externals = await tx.query<{ id: string; schedule_item_id: string; email: string; display_name: string; invitation_state: string; is_active: boolean }>(
        `SELECT id, schedule_item_id, email, display_name, invitation_state, is_active FROM schedule_external_participants
          WHERE org_id = $1 AND schedule_item_id = ANY($2::uuid[]) AND (is_active OR invitation_state = 'sent') ORDER BY email`,
        [actor.orgId, ids]
      );
      const nextSequence = Math.max(...rows.map((r) => r.ical_sequence)) + 1;
      const byEmail = groupBy(externals.rows, (row) => row.email.toLowerCase());
      for (const [email, mine] of byEmail) {
        const active = mine.some((row) => row.is_active);
        const wasSent = mine.some((row) => row.invitation_state === 'sent');
        const kind = isCancelled || !active ? 'cancel' : wasSent ? 'update' : 'new';
        if (kind === 'cancel' && !wasSent) continue;
        counts[kind].add(email);
        const token = crypto.randomBytes(24).toString('hex');
        if (kind !== 'cancel') externalRsvpTokens.push({ email, token });
        await tx.query(
          `UPDATE schedule_external_participants SET rsvp_token_hash = $1, delivery_status = 'queued', updated_at = now() WHERE id = ANY($2::uuid[])`,
          [hashRsvpToken(token), mine.map((row) => row.id)]
        );
        const covered = rows.filter((row) => mine.some((m) => m.schedule_item_id === row.id));
        const first = covered[0]!;
        const sendsSeries = wholeSeries && covered.length === rows.length;
        const base = {
          method: kind === 'cancel' ? 'CANCEL' as const : 'REQUEST' as const,
          sequence: nextSequence, organizerEmail: replyAddressFor(mine[0]!.id) ?? cur.organizer_email, organizerName: cur.organizer_display_name,
          attendees: [{ email, name: mine[0]!.display_name || undefined, rsvp: true }]
        };
        const ics = buildIcalendarInvite({ ...base, ...icsFields(first), uid: seriesUid(first),
          ...(first.series_id ? sendsSeries ? { recurrenceRule: first.recurrence_rule } : { recurrenceDate: first.occurrence_date } : {}) });
        await this.auditJobs.enqueueOutbox(tx, {
          orgId: actor.orgId,
          topic: kind === 'cancel' ? 'schedule.itip.cancel' : 'schedule.itip.request',
          idempotencyKey: `${opId}:${email}`,
          payload: {
            scheduleItemId: itemId, participantIds: mine.map((row) => row.id), recipientEmail: email, title: cur.title, when: `${guestWhen(cur)}${cur.location ? ` · ${cur.location}` : ''}`, seriesText: wholeSeries ? `${rows.length} dates` : null,
            organiser: cur.organizer_display_name, organiserEmail: cur.organizer_email, isUpdate: kind === 'update', rsvpToken: kind === 'cancel' ? null : token,
            icalUid: seriesUid(first), sequence: nextSequence, ics
          }
        });
      }

      for (const table of ['continuity_schedule_participants', 'schedule_team_participants', 'schedule_external_participants'] as const) {
        const answers = table === 'schedule_team_participants' ? '' : `, rsvp_status = CASE WHEN rsvp_status = 'not_sent' THEN 'no_response' ELSE rsvp_status END`;
        await tx.query(
          `UPDATE ${table} p SET invitation_state = CASE WHEN $2 OR NOT p.is_active THEN 'cancelled' ELSE 'sent' END, last_sent_revision = s.communication_revision${answers}
             FROM continuity_schedule_items s
            WHERE s.id = p.schedule_item_id AND p.schedule_item_id = ANY($1::uuid[]) AND (p.is_active OR p.invitation_state = 'sent')`,
          [ids, isCancelled]
        );
      }
      await tx.query(
        `UPDATE continuity_schedule_items
            SET ical_sequence = $1, last_sent_revision = communication_revision, external_calendar_sent = external_calendar_sent OR $3, row_revision = row_revision + 1, updated_at = now()
          WHERE id = ANY($2::uuid[])`,
        [nextSequence, ids, byEmail.size > 0]
      );
      await tx.query(
        `INSERT INTO schedule_send_operations (org_id, schedule_item_id, operation_id, actor_account_id, communication_revision, new_invites_count, updates_count, cancellations_count)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [actor.orgId, itemId, opId, actor.accountId, Number(cur.communication_revision), counts.new.size, counts.update.size, counts.cancel.size]
      );
      return {
        operationId: opId, idempotentReplay: false, icalSequence: nextSequence,
        newInvites: counts.new.size, updates: counts.update.size, cancellations: counts.cancel.size, externalRsvpTokens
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

      for (const row of await this.scopeRows(tx, cur, input.recurrenceScope)) {
        const mine = (await this.hydrateItems(tx, auth, [row]))[0];
        if (!mine?.permissions.canRsvp) continue;
        // Invited only through a Team: the answer is kept, but it is not an invitation of its own.
        await tx.query(
          `INSERT INTO continuity_schedule_participants (
             org_id, schedule_item_id, membership_id, member_generation, participant_role,
             invitation_state, rsvp_status, is_active, rsvp_updated_at, via_team
           ) VALUES ($1, $2, $3, $4, 'required', 'sent', $5, true, now(), true)
           ON CONFLICT (schedule_item_id, membership_id, member_generation)
           DO UPDATE SET rsvp_status = $5, rsvp_updated_at = now(), is_active = true,
             via_team = continuity_schedule_participants.via_team OR NOT continuity_schedule_participants.is_active`,
          [actor.orgId, row.id, actor.membershipId, actor.activationGeneration, input.rsvpStatus]
        );
      }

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
      throw new DomainError('FORBIDDEN', 'This invitation link does not work any more. Ask for a new one.');
    }

    await this.db.query(
      `UPDATE schedule_external_participants
          SET rsvp_status = $1, rsvp_updated_at = now(), updated_at = now()
        WHERE rsvp_token_hash = $2 AND is_active AND invitation_state = 'sent'`,
      [input.rsvpStatus, tokenHash]
    );

    return { scheduleItemId: row.schedule_item_id, email: row.email, rsvpStatus: input.rsvpStatus };
  }

  /** Exactly what the invitation email already told this person, and nothing else about the item. */
  async getExternalInvitation(token: string) {
    const row = (await this.db.query<{ org_id: string; schedule_item_id: string; rsvp_status: RsvpStatus; dates: string }>(
      `SELECT p.org_id, p.schedule_item_id, p.rsvp_status, (count(*) OVER ())::text AS dates
         FROM schedule_external_participants p JOIN continuity_schedule_items s ON s.id = p.schedule_item_id
        WHERE p.rsvp_token_hash = $1 AND p.is_active AND p.invitation_state = 'sent' AND s.lifecycle = 'active' AND s.status = 'scheduled'
        ORDER BY s.starts_at LIMIT 1`, [hashRsvpToken(token)])).rows[0];
    const item = row && (await this.loadRawItem(null, row.org_id, row.schedule_item_id));
    if (!row || !item) return null;
    const answer = row.rsvp_status === 'accepted' || row.rsvp_status === 'tentative' || row.rsvp_status === 'declined' ? row.rsvp_status : null;
    return {
      title: item.title, location: item.location, organiser: item.organizer_display_name, answer,
      when: Number(row.dates) > 1 ? `${row.dates} dates, first ${guestWhen(item)}` : guestWhen(item)
    };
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

  /** Undo for Convert to meeting. Only while the Meeting holds nothing that an Event could not keep (UX §25.11). */
  async undoConvertToMeeting(auth: AuthenticatedRequestContext, itemId: string) {
    const actor = this.assertActiveOrgMember(auth);
    return this.db.withTransaction(async (tx) => {
      const cur = await this.loadRawItem(tx, actor.orgId, itemId);
      const item = cur && (await this.hydrateItems(tx, auth, [cur]))[0];
      if (!cur || !item) throw new DomainError('NOT_FOUND', 'Scheduled item not found');
      if (!item.permissions.canEdit || actor.orgLifecycle === 'restricted') throw new DomainError('FORBIDDEN', 'You do not have permission to edit this item');
      const undone = await tx.query(
        `UPDATE continuity_schedule_items s SET item_kind = 'event', description = agenda_text, agenda_text = '', row_revision = row_revision + 1, updated_at = now()
          WHERE id = $1 AND org_id = $2 AND item_kind = 'meeting' AND length(btrim(minutes_text)) = 0 AND agenda_revision = 1 AND updated_at > now() - interval '10 minutes'
            AND NOT EXISTS (SELECT 1 FROM meeting_related_tasks r WHERE r.meeting_id = s.id) AND NOT EXISTS (SELECT 1 FROM meeting_related_items r WHERE r.meeting_id = s.id)
          RETURNING id`, [itemId, actor.orgId]);
      if (undone.rows.length === 0) throw new DomainError('CONFLICT', 'This Meeting already has its own content, so it stays a Meeting.');
      return { item: (await this.hydrateItems(tx, auth, [(await this.loadRawItem(tx, actor.orgId, itemId))!]))[0]! };
    });
  }

  async cancelItem(auth: AuthenticatedRequestContext, itemId: string, scope?: RecurrenceScope) {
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
      const ids = (await this.scopeRows(tx, cur, scope)).filter((row) => row.id === itemId || Date.parse(row.ends_at) > Date.now()).map((row) => row.id);
      await tx.query(
        `UPDATE continuity_schedule_items
            SET status = 'cancelled', communication_revision = communication_revision + 1,
                row_revision = row_revision + 1, updated_by_account_id = $1, updated_at = now()
          WHERE id = ANY($2::uuid[]) AND org_id = $3 AND status <> 'cancelled'`,
        [actor.accountId, ids, actor.orgId]
      );
      // Stop future attached reminders (never auto-sends external cancellation!)
      await tx.query(
        `UPDATE schedule_reminders SET status = 'stopped', updated_at = now()
          WHERE org_id = $1 AND schedule_item_id = ANY($2::uuid[]) AND status = 'active'`,
        [actor.orgId, ids]
      );
      return { id: itemId, status: 'cancelled' as const, affected: ids.length };
    });
  }

  private async trashRow(tx: SqlExecutor, row: RawScheduleRow) {
    await tx.query(
      `UPDATE continuity_schedule_items SET lifecycle = 'trashed', trashed_at = now(), row_revision = row_revision + 1, updated_at = now() WHERE id = $1 AND org_id = $2`,
      [row.id, row.org_id]);
    await tx.query(
      `UPDATE schedule_reminders SET status = 'stopped', updated_at = now() WHERE org_id = $1 AND schedule_item_id = $2 AND status = 'active'`,
      [row.org_id, row.id]);
  }

  async trashItem(auth: AuthenticatedRequestContext, itemId: string, scope?: RecurrenceScope) {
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
      const rows = await this.scopeRows(tx, cur, scope);
      for (const row of rows) await this.trashRow(tx, row);
      return { id: itemId, lifecycle: 'trashed' as const, trashedIds: rows.map((row) => row.id) };
    });
  }

  /** Recently deleted Events or Meetings the person may bring back (UX §20C). Occurrences of one series are listed once. */
  async listTrash(auth: AuthenticatedRequestContext, params: { projectId?: string; itemKind?: ScheduleItemKind }) {
    const actor = this.assertActiveOrgMember(auth);
    if (params.projectId) await this.policy.assertProjectAction(null, auth, params.projectId, 'view_project');
    const res = await this.db.query<{ id: string; trashed_at: string; group_ids: string[] }>(
      `SELECT DISTINCT ON (grp) id, trashed_at, group_ids FROM (
         SELECT s.id, s.trashed_at::text AS trashed_at, COALESCE(s.series_id::text || s.trashed_at::text, s.id::text) AS grp, s.starts_at,
                array_agg(s.id) OVER (PARTITION BY COALESCE(s.series_id::text || s.trashed_at::text, s.id::text)) AS group_ids
           FROM continuity_schedule_items s
          WHERE s.org_id = $1 AND s.lifecycle = 'trashed' AND s.trashed_at > now() - interval '30 days'
            AND ($2::uuid IS NULL OR s.project_id = $2) AND ($3::text IS NULL OR s.item_kind = $3)
            AND ($2::uuid IS NOT NULL OR s.organizer_membership_id = $4)
       ) t ORDER BY grp, starts_at LIMIT 200`,
      [actor.orgId, params.projectId ?? null, params.itemKind ?? null, actor.membershipId]
    );
    const items = [];
    for (const row of res.rows) {
      const raw = (await this.loadRawItem(null, actor.orgId, row.id))!;
      // A deleted Project is restored first, together with what was in it.
      if (raw.project_lifecycle === 'trashed') continue;
      const item = (await this.hydrateItems(null, auth, [raw]))[0];
      if (!item?.permissions.canDelete) continue;
      items.push({
        id: item.id, itemKind: item.itemKind, title: item.title, startsAt: toIso(item.startsAt), isAllDay: item.isAllDay, allDayStartDate: item.allDayStartDate,
        projectName: item.projectName, occurrenceCount: row.group_ids.length, trashedAt: toIso(row.trashed_at), removesAt: computeScheduledRemovalIso(toIso(row.trashed_at), 'native_trash')
      });
    }
    return { items: items.sort((a, b) => b.trashedAt.localeCompare(a.trashedAt)) };
  }

  /** Brings back the same records. Nothing is sent, and reminders that passed meanwhile stay silent. */
  async restoreItem(auth: AuthenticatedRequestContext, itemId: string) {
    const actor = this.assertActiveOrgMember(auth);
    if (actor.orgLifecycle === 'restricted') throw new DomainError('RESTRICTED_READ_ONLY', 'Cannot restore in read-only mode');
    return this.db.withTransaction(async (tx) => {
      const cur = await this.loadRawItem(tx, actor.orgId, itemId);
      if (!cur || cur.lifecycle !== 'trashed') throw new DomainError('NOT_FOUND', 'This item is not in Recently deleted');
      if (cur.project_lifecycle === 'trashed') throw new DomainError('CONFLICT', 'Restore its Project first');
      const item = (await this.hydrateItems(tx, auth, [cur]))[0];
      if (!item?.permissions.canDelete) throw new DomainError('FORBIDDEN', 'You do not have permission to restore this item');
      const restored = await tx.query<{ id: string }>(
        `UPDATE continuity_schedule_items s SET lifecycle = 'active', trashed_at = NULL, row_revision = s.row_revision + 1, updated_at = now()
           FROM continuity_schedule_items t
          WHERE t.id = $1 AND s.org_id = $2 AND s.lifecycle = 'trashed' AND t.trashed_at > now() - interval '30 days'
            AND (s.id = t.id OR (s.series_id = t.series_id AND s.trashed_at = t.trashed_at)) RETURNING s.id`, [itemId, actor.orgId]);
      if (restored.rows.length === 0) throw new DomainError('CONFLICT', 'This item was deleted more than 30 days ago and cannot be restored');
      await tx.query(
        `UPDATE schedule_reminders SET status = 'active', updated_at = now()
          WHERE schedule_item_id = ANY($1::uuid[]) AND status = 'stopped' AND delivered_at IS NULL AND remind_at > now()
            AND EXISTS (SELECT 1 FROM continuity_schedule_items s WHERE s.id = schedule_item_id AND s.status <> 'cancelled')`, [restored.rows.map((r) => r.id)]);
      return { id: itemId, restoredCount: restored.rows.length };
    });
  }

  /** Which chosen people are busy then. It says only that, never with what. */
  async findConflicts(auth: AuthenticatedRequestContext, input: ScheduleConflictsRequest) {
    const actor = this.assertActiveOrgMember(auth);
    const res = await this.db.query<{ membership_id: string }>(
      `SELECT DISTINCT m.id AS membership_id FROM memberships m
         JOIN continuity_schedule_items s ON s.org_id = m.org_id AND s.lifecycle = 'active' AND s.status = 'scheduled' AND NOT s.is_all_day
          AND s.starts_at < $4::timestamptz AND s.ends_at > $3::timestamptz AND s.id <> COALESCE($5::uuid, gen_random_uuid())
        WHERE m.org_id = $1 AND m.id = ANY($2::uuid[]) AND m.state = 'active'
          AND NOT EXISTS (SELECT 1 FROM continuity_schedule_participants d WHERE d.schedule_item_id = s.id AND d.membership_id = m.id AND d.is_active AND d.rsvp_status = 'declined')
          AND (s.organizer_membership_id = m.id
            OR EXISTS (SELECT 1 FROM continuity_schedule_participants p WHERE p.schedule_item_id = s.id AND p.membership_id = m.id AND p.is_active AND p.invitation_state = 'sent')
            OR EXISTS (SELECT 1 FROM schedule_team_participants p JOIN team_memberships tm ON tm.team_id = p.team_id AND tm.is_active
                        WHERE p.schedule_item_id = s.id AND p.is_active AND p.invitation_state = 'sent' AND tm.membership_id = m.id))`,
      [actor.orgId, input.membershipIds, input.startsAt, input.endsAt, input.excludeItemId ?? null]
    );
    return { busyMembershipIds: res.rows.map((r) => r.membership_id) };
  }

  /** Someone who may edit it has looked: nobody else is needed after a person left. */
  async markReviewed(auth: AuthenticatedRequestContext, itemId: string) {
    const actor = this.assertActiveOrgMember(auth);
    const { item } = await this.getItem(auth, itemId);
    if (!item.permissions.canEdit) throw new DomainError('FORBIDDEN', 'You need the right to edit this.');
    if (item.review === 'organiser_left') throw new DomainError('CONFLICT', 'It needs a new organiser first.');
    await this.db.query(`UPDATE continuity_schedule_items SET needs_review = false, review_reason = NULL, row_revision = row_revision + 1, updated_at = now() WHERE id = $1 AND org_id = $2 AND needs_review`, [itemId, actor.orgId]);
    return { id: itemId };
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
            SET organizer_membership_id = $1, needs_review = false, review_reason = NULL, row_revision = row_revision + 1, updated_at = now()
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
    if (actor.orgLifecycle === 'restricted') throw new DomainError('RESTRICTED_READ_ONLY', 'This Organisation is read-only, so no reminder can be added.');
    const { item } = await this.getItem(auth, itemId);
    if (item.status === 'cancelled' || item.lifecycle === 'trashed') {
      throw new DomainError('CONFLICT', 'This was cancelled or deleted, so it can have no reminder.');
    }
    const remindAt =
      input.reminderKind === 'fixed'
        ? input.remindAt ?? null
        : computeRelativeReminderAt(item.startsAt, input.relativeOffsetMinutes ?? -15);
    let accounts: string[] = [actor.accountId];
    if (input.forMembershipIds) {
      const wanted = new Set(input.forMembershipIds.map((one) => (one === 'me' ? actor.membershipId : one)));
      if (!item.permissions.canEdit && [...wanted].some((one) => one !== actor.membershipId)) throw new DomainError('FORBIDDEN', 'You can only remind yourself of this');
      const open = await this.whoCanOpen(this.db.db, actor.orgId, itemId);
      accounts = Array.from(wanted, (one) => open.get(one)?.accountId ?? '');
      if (accounts.includes('')) throw new DomainError('VALIDATION_ERROR', 'You can only remind people who can open this. Send them the invitation first.');
    }
    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO schedule_reminders (
         id, org_id, schedule_item_id, owner_account_id, reminder_kind, remind_at, relative_offset_minutes, status, created_by_account_id
       ) SELECT CASE WHEN who.n = 1 THEN $1::uuid ELSE gen_random_uuid() END, $2, $3, who.account_id, $5, $6::timestamptz, $7, 'active', $8 FROM unnest($4::uuid[]) WITH ORDINALITY AS who(account_id, n)`,
      [
        id,
        actor.orgId,
        itemId,
        accounts,
        input.reminderKind,
        remindAt,
        input.reminderKind === 'relative' ? (input.relativeOffsetMinutes ?? -15) : null,
        actor.accountId
      ]
    );
    return { id, remindAt, status: 'active' as const };
  }

  async removeReminder(auth: AuthenticatedRequestContext, itemId: string, reminderId: string) {
    const actor = this.assertActiveOrgMember(auth);
    const res = await this.db.query(
      `DELETE FROM schedule_reminders WHERE id = $1 AND schedule_item_id = $2 AND org_id = $3 AND (owner_account_id = $4 OR created_by_account_id = $4) RETURNING id`,
      [reminderId, itemId, actor.orgId, actor.accountId]);
    if (res.rows.length === 0) throw new DomainError('NOT_FOUND', 'Reminder not found');
    return { id: reminderId, removed: true };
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

  @Get(':itemId/people')
  people(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string) {
    return this.scheduleService.listPeople(auth, itemId);
  }

  @Get('trash')
  trash(@CurrentAuth() auth: AuthenticatedRequestContext, @Query('projectId') projectId?: string, @Query('itemKind') itemKind?: string) {
    return this.scheduleService.listTrash(auth, { projectId, itemKind: itemKind === 'event' || itemKind === 'meeting' ? itemKind : undefined });
  }

  @Post('conflicts')
  conflicts(@CurrentAuth() auth: AuthenticatedRequestContext, @Body(new ZodValidationPipe(ScheduleConflictsRequestSchema)) body: ScheduleConflictsRequest) {
    return this.scheduleService.findConflicts(auth, body);
  }

  @Post(':itemId/restore')
  restore(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string) {
    return this.scheduleService.restoreItem(auth, itemId);
  }

  @Get(':itemId/send-preview')
  sendPreview(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string, @Query(new ZodValidationPipe(ScheduleScopeRequestSchema)) query: ScheduleScopeRequest) {
    return this.scheduleService.previewSend(auth, itemId, query.recurrenceScope);
  }

  @Post(':itemId/undo-convert')
  undoConvert(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string) {
    return this.scheduleService.undoConvertToMeeting(auth, itemId);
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
  cancel(
    @CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(ScheduleScopeRequestSchema)) body: ScheduleScopeRequest
  ) {
    return this.scheduleService.cancelItem(auth, itemId, body.recurrenceScope);
  }

  @Delete(':itemId')
  remove(
    @CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string,
    @Query(new ZodValidationPipe(ScheduleScopeRequestSchema)) query: ScheduleScopeRequest
  ) {
    return this.scheduleService.trashItem(auth, itemId, query.recurrenceScope);
  }

  @Post(':itemId/reviewed')
  reviewed(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string) {
    return this.scheduleService.markReviewed(auth, itemId);
  }

  @Post(':itemId/take-over-organiser')
  takeOver(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string) {
    return this.scheduleService.takeOverOrganiser(auth, itemId);
  }

  @Delete(':itemId/reminders/:reminderId')
  removeReminder(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('itemId') itemId: string, @Param('reminderId') reminderId: string) {
    return this.scheduleService.removeReminder(auth, itemId, reminderId);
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
  imports: [PolicyModule, AuditJobsModule, NotifyModule],
  controllers: [ScheduleController, ProjectScheduleController, ExternalScheduleRsvpController],
  providers: [ScheduleService],
  exports: [ScheduleService]
})
export class ScheduleMeetingsModule {}
