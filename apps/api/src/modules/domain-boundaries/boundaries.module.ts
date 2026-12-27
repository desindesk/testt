import { isClosedFile, openFiles } from '../../common/files/open-files';
import { Body, Controller, Delete, Get, Injectable, Module, Param, Post, Put, UseGuards } from '@nestjs/common';
import crypto from 'node:crypto';
import { z } from 'zod';
import {
  SetUserPinRequest,
  SetUserPinRequestSchema,
  UpsertBoardPlacementRequest,
  UpsertBoardPlacementRequestSchema
} from '@cwos/api-contracts';
import {
  DomainError, RecurrenceRule, canPlaceOnBoardSection, isRepeating, localDateTimeInZone, resolveZonedLocalDateTimeToUtc, toRRule
} from '@cwos/domain';
import {
  AuthContextGuard,
  AuthenticatedRequestContext,
  CurrentAuth
} from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { PolicyModule, PolicyService } from '../policy/policy.module';

const CreatePrivateBoardSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().max(2000).default('')
});

/**
 * My Work foundation boundary proving strict account-private Board ownership,
 * section placement uniqueness (T-PERS-04), and Pin/Board invalidation (T-PERS-07).
 * (Admin/Owner role privileges NEVER grant read or write access to another user's private Boards).
 */
@Injectable()
export class MyWorkBoundaryService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService
  ) {}

  async createPrivateBoard(
    auth: AuthenticatedRequestContext,
    input: { name: string; description: string }
  ) {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership!.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'This Organisation is read-only, so Boards cannot be changed.');
    }
    const boardId = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO private_boards (id, org_id, owner_account_id, name, description, layout, row_revision)
       VALUES ($1, $2, $3, $4, $5, 'stacked', 1)`,
      [boardId, actor.orgId, actor.accountId, input.name.trim(), input.description]
    );
    return { boardId, name: input.name.trim() };
  }

  async getPrivateBoard(auth: AuthenticatedRequestContext, boardId: string) {
    const res = await this.db.query<{
      id: string;
      org_id: string;
      owner_account_id: string;
      name: string;
      description: string;
      layout: string;
      row_revision: string;
    }>('SELECT * FROM private_boards WHERE id = $1', [boardId]);

    if (res.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Board not found');
    }
    const board = res.rows[0]!;
    this.policy.assertPrivateRecordAccess(auth, board.owner_account_id, board.org_id, 'board', 'read');

    const placementsRes = await this.db.query<{
      id: string;
      section_name: string;
      target_kind: 'project' | 'project_note' | 'task' | 'source_inclusion';
      target_id: string;
      project_id: string | null;
      label_snapshot: string;
      status: 'active' | 'unavailable';
      unavailable_reason: string | null;
      row_revision: string;
      sort_order: number;
    }>(
      `SELECT id, section_name, target_kind, target_id, project_id, label_snapshot,
              status, unavailable_reason, row_revision::text, sort_order
         FROM board_placements
        WHERE board_id = $1 AND org_id = $2 AND owner_account_id = $3
        ORDER BY section_name ASC, sort_order ASC`,
      [board.id, board.org_id, auth.accountId]
    );

    return {
      id: board.id,
      name: board.name,
      description: board.description,
      layout: board.layout,
      rowRevision: Number(board.row_revision),
      placements: placementsRes.rows.map((p) => ({
        id: p.id,
        sectionName: p.section_name,
        targetKind: p.target_kind,
        targetId: p.target_id,
        projectId: p.project_id,
        labelSnapshot: p.status === 'unavailable' ? 'Unavailable item' : p.label_snapshot,
        status: p.status,
        unavailableReason: p.unavailable_reason,
        rowRevision: Number(p.row_revision),
        sortOrder: p.sort_order
      }))
    };
  }

  async addBoardPlacement(
    auth: AuthenticatedRequestContext,
    boardId: string,
    input: UpsertBoardPlacementRequest
  ) {
    const actor = this.policy.toActorContext(auth);
    const boardRes = await this.db.query<{
      id: string;
      org_id: string;
      owner_account_id: string;
    }>(`SELECT id, org_id, owner_account_id FROM private_boards WHERE id = $1`, [boardId]);
    if (boardRes.rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'Board not found');
    }
    const board = boardRes.rows[0]!;
    this.policy.assertPrivateRecordAccess(auth, board.owner_account_id, board.org_id, 'board', 'write');

    let projectId = input.projectId ?? (input.targetKind === 'project' ? input.targetId : undefined);
    let labelSnapshot: string = input.targetKind;
    if (input.targetKind === 'source_inclusion') {
      const incRes = await this.db.query<{
        project_id: string | null;
        label: string;
        disconnected_at: string | null;
        private_to: string | null;
      }>(
        `SELECT si.project_id, CASE WHEN si.section_scope = 'personal_workspace' THEN (SELECT sc.owner_account_id FROM storage_connections sc WHERE sc.id = si.connection_id) END AS private_to,
                COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS label,
                si.disconnected_at::text
           FROM ${openFiles(auth)} si
           JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
          WHERE si.id = $1 AND si.org_id = $2`,
        [input.targetId, actor.orgId]
      );
      const inc = incRes.rows[0];
      if (!inc || (inc.private_to && inc.private_to !== actor.accountId)) {
        throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');
      }
      if (inc.disconnected_at !== null) {
        throw new DomainError('PRECONDITION_FAILED', 'Cannot create Pin for disconnected source');
      }
      projectId = inc.project_id ?? projectId;
      labelSnapshot = inc.label;
      if (projectId) {
        await this.policy.assertProjectAction(null, auth, projectId, 'view_project');
      }
    } else if (projectId) {
      await this.policy.assertProjectAction(null, auth, projectId, 'view_project');
      const projRes = await this.db.query<{ name: string }>(
        `SELECT name FROM projects WHERE id = $1 AND org_id = $2`,
        [projectId, actor.orgId]
      );
      labelSnapshot = projRes.rows[0]?.name ?? input.targetKind;
    }

    return this.db.withTransaction(async (tx) => {
      const existing = await tx.query<{
        id: string;
        section_name: string;
        target_kind: 'project' | 'project_note' | 'task' | 'source_inclusion';
        target_id: string;
      }>(
        `SELECT id, section_name, target_kind, target_id
           FROM board_placements
          WHERE board_id = $1 AND owner_account_id = $2
          FOR UPDATE`,
        [boardId, actor.accountId]
      );

      const placementCheck = canPlaceOnBoardSection({
        existingPlacements: existing.rows.map((r) => ({
          id: r.id,
          sectionName: r.section_name,
          targetKind: r.target_kind,
          targetId: r.target_id
        })),
        sectionName: input.sectionName,
        targetKind: input.targetKind,
        targetId: input.targetId
      });
      if (!placementCheck.allowed) {
        throw new DomainError('CONFLICT', 'This item is on the Board already.');
      }

      const id = crypto.randomUUID();
      await tx.query(
        `INSERT INTO board_placements (
           id, org_id, board_id, owner_account_id, section_name, target_kind,
           target_id, project_id, label_snapshot, status, row_revision, sort_order
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active', 1, $10)`,
        [
          id,
          actor.orgId,
          boardId,
          actor.accountId,
          input.sectionName.trim(),
          input.targetKind,
          input.targetId,
          projectId ?? null,
          labelSnapshot,
          input.sortOrder ?? existing.rows.length
        ]
      );

      return { id, status: 'active' as const, labelSnapshot };
    });
  }

  async setPin(auth: AuthenticatedRequestContext, input: SetUserPinRequest) {
    const actor = this.policy.toActorContext(auth);
    if (auth.activeMembership!.orgLifecycle === 'restricted') {
      throw new DomainError('RESTRICTED_READ_ONLY', 'This Organisation is read-only, so nothing new can be pinned.');
    }
    let projectId = input.projectId ?? (input.targetKind === 'project' ? input.targetId : undefined);
    let labelSnapshot: string = input.targetKind;
    if (input.targetKind === 'source_inclusion') {
      const incRes = await this.db.query<{
        project_id: string | null;
        label: string;
        disconnected_at: string | null;
        private_to: string | null;
      }>(
        `SELECT si.project_id, CASE WHEN si.section_scope = 'personal_workspace' THEN (SELECT sc.owner_account_id FROM storage_connections sc WHERE sc.id = si.connection_id) END AS private_to,
                COALESCE(NULLIF(si.display_name_snapshot, ''), psi.last_verified_name) AS label,
                si.disconnected_at::text
           FROM ${openFiles(auth)} si
           JOIN physical_source_identities psi ON psi.id = si.physical_identity_id AND psi.org_id = si.org_id
          WHERE si.id = $1 AND si.org_id = $2`,
        [input.targetId, actor.orgId]
      );
      const inc = incRes.rows[0];
      if (!inc || (inc.private_to && inc.private_to !== actor.accountId)) {
        throw new DomainError('NOT_FOUND', 'This file is no longer listed here.');
      }
      if (inc.disconnected_at !== null) {
        throw new DomainError('PRECONDITION_FAILED', 'Cannot create Pin for disconnected source');
      }
      projectId = inc.project_id ?? projectId;
      labelSnapshot = inc.label;
      if (projectId) {
        await this.policy.assertProjectAction(null, auth, projectId, 'view_project');
      }
    } else if (projectId) {
      await this.policy.assertProjectAction(null, auth, projectId, 'view_project');
      const projRes = await this.db.query<{ name: string }>(
        `SELECT name FROM projects WHERE id = $1 AND org_id = $2`,
        [projectId, actor.orgId]
      );
      labelSnapshot = projRes.rows[0]?.name ?? input.targetKind;
    }

    const id = crypto.randomUUID();
    await this.db.query(
      `INSERT INTO user_pins (id, org_id, owner_account_id, target_kind, target_id, project_id, label_snapshot)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (org_id, owner_account_id, target_kind, target_id)
       DO UPDATE SET label_snapshot = EXCLUDED.label_snapshot`,
      [id, actor.orgId, actor.accountId, input.targetKind, input.targetId, projectId ?? null, labelSnapshot]
    );
    return { pinned: true as const, targetKind: input.targetKind, targetId: input.targetId };
  }

  async listPins(auth: AuthenticatedRequestContext) {
    const actor = this.policy.toActorContext(auth);
    const res = await this.db.query<{
      id: string;
      target_kind: string;
      target_id: string;
      project_id: string | null;
      label_snapshot: string;
      created_at: string;
      si_disconnected_at: string | null;
      sc_connection_state: string | null;
    }>(
      `SELECT up.id, up.target_kind, up.target_id, up.project_id, up.label_snapshot, up.created_at::text,
              si.disconnected_at::text AS si_disconnected_at, sc.connection_state AS sc_connection_state
         FROM user_pins up
         LEFT JOIN source_inclusions si
           ON up.target_kind = 'source_inclusion' AND si.id = up.target_id AND si.org_id = up.org_id
         LEFT JOIN storage_connections sc
           ON si.connection_id = sc.id AND sc.org_id = up.org_id
        WHERE up.org_id = $1 AND up.owner_account_id = $2 AND NOT ${isClosedFile(auth, 'up.target_id')}
        ORDER BY up.created_at DESC`,
      [actor.orgId, actor.accountId]
    );
    return {
      pins: res.rows.map((p) => {
        const isSourceUnavailable =
          p.target_kind === 'source_inclusion' &&
          (p.si_disconnected_at !== null ||
            (p.sc_connection_state !== null && p.sc_connection_state !== 'connected'));
        return {
          id: p.id,
          targetKind: p.target_kind,
          targetId: p.target_id,
          projectId: p.project_id,
          labelSnapshot: p.label_snapshot,
          status: (isSourceUnavailable ? 'unavailable' : 'active') as 'active' | 'unavailable',
          createdAt: p.created_at
        };
      })
    };
  }

  async removePin(auth: AuthenticatedRequestContext, targetKind: string, targetId: string) {
    const actor = this.policy.toActorContext(auth);
    await this.db.query(
      `DELETE FROM user_pins
        WHERE org_id = $1 AND owner_account_id = $2 AND target_kind = $3 AND target_id = $4`,
      [actor.orgId, actor.accountId, targetKind, targetId]
    );
    return { removed: true as const };
  }
}

@Controller('v1/my-work')
@UseGuards(AuthContextGuard)
export class MyWorkBoundaryController {
  constructor(private readonly service: MyWorkBoundaryService) {}

  @Post('boards')
  create(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(CreatePrivateBoardSchema)) body: { name: string; description: string }
  ) {
    return this.service.createPrivateBoard(auth, body);
  }

  @Get('boards/:boardId')
  getOne(@CurrentAuth() auth: AuthenticatedRequestContext, @Param('boardId') boardId: string) {
    return this.service.getPrivateBoard(auth, boardId);
  }

  @Post('boards/:boardId/placements')
  addPlacement(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('boardId') boardId: string,
    @Body(new ZodValidationPipe(UpsertBoardPlacementRequestSchema)) body: UpsertBoardPlacementRequest
  ) {
    return this.service.addBoardPlacement(auth, boardId, body);
  }

  @Get('pins')
  listPins(@CurrentAuth() auth: AuthenticatedRequestContext) {
    return this.service.listPins(auth);
  }

  @Put('pins')
  setPin(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Body(new ZodValidationPipe(SetUserPinRequestSchema)) body: SetUserPinRequest
  ) {
    return this.service.setPin(auth, body);
  }

  @Delete('pins/:targetKind/:targetId')
  removePin(
    @CurrentAuth() auth: AuthenticatedRequestContext,
    @Param('targetKind') targetKind: string,
    @Param('targetId') targetId: string
  ) {
    return this.service.removePin(auth, targetKind, targetId);
  }
}

@Module({
  imports: [PolicyModule],
  controllers: [MyWorkBoundaryController],
  providers: [MyWorkBoundaryService],
  exports: [MyWorkBoundaryService]
})
export class MyWorkModule {}

export interface CalendarAttendeeSpec {
  email: string;
  name?: string;
  rsvp?: boolean;
}

export interface CalendarInviteInput {
  uid: string;
  method: 'REQUEST' | 'CANCEL';
  sequence: number;
  summary: string;
  description?: string;
  location?: string;
  url?: string;
  /** The item's own time zone. A series needs it so its hour survives a clock change. */
  timezone?: string;
  /** First and last calendar date, both included. */
  allDay?: { start: string; end: string };
  recurrenceRule?: RecurrenceRule | null;
  /** Set for one changed date of a series: its original calendar date. */
  recurrenceDate?: string | null;
  startUtcIso: string;
  endUtcIso: string;
  organizerEmail: string;
  organizerName?: string;
  attendees: CalendarAttendeeSpec[];
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatIcsUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    throw new DomainError('VALIDATION_ERROR', `Invalid ISO timestamp for calendar event: ${iso}`);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

function foldIcsLine(line: string): string {
  if (Buffer.byteLength(line, 'utf8') <= 75) {
    return line;
  }
  const chunks: string[] = [];
  let current = '';
  for (const ch of line) {
    const candidate = current + ch;
    const limit = chunks.length === 0 ? 75 : 74; // account for leading space on folded continuation
    if (Buffer.byteLength(candidate, 'utf8') > limit) {
      chunks.push(chunks.length === 0 ? current : ` ${current}`);
      current = ch;
    } else {
      current = candidate;
    }
  }
  if (current) {
    chunks.push(chunks.length === 0 ? current : ` ${current}`);
  }
  return chunks.join('\r\n');
}

const icsDate = (date: string) => date.replace(/-/g, '');
const icsLocal = (iso: string, timezone: string) => {
  const { date, time } = localDateTimeInZone(iso, timezone);
  return `${icsDate(date)}T${time.replace(':', '')}00`;
};

function whenLines(input: CalendarInviteInput): string[] {
  const series = input.recurrenceRule && isRepeating(input.recurrenceRule) ? input.recurrenceRule : null;
  if (input.allDay) {
    // DTEND is the first day after the event.
    const after = new Date(Date.parse(input.allDay.end) + 86_400_000).toISOString().slice(0, 10);
    return [
      `DTSTART;VALUE=DATE:${icsDate(input.allDay.start)}`, `DTEND;VALUE=DATE:${icsDate(after)}`,
      ...(series ? [`RRULE:${toRRule(series)}${series.endKind === 'until' && series.untilDate ? `;UNTIL=${icsDate(series.untilDate)}` : ''}`] : []),
      ...(input.recurrenceDate ? [`RECURRENCE-ID;VALUE=DATE:${icsDate(input.recurrenceDate)}`] : [])
    ];
  }
  const timezone = input.timezone;
  const originalStart = input.recurrenceDate && timezone
    ? resolveZonedLocalDateTimeToUtc(input.recurrenceDate, localDateTimeInZone(input.startUtcIso, timezone).time, timezone).utcIso : null;
  if (series && timezone) {
    const until = series.untilDate ? resolveZonedLocalDateTimeToUtc(series.untilDate, '23:59', timezone).utcIso : undefined;
    return [`DTSTART;TZID=${timezone}:${icsLocal(input.startUtcIso, timezone)}`, `DTEND;TZID=${timezone}:${icsLocal(input.endUtcIso, timezone)}`, `RRULE:${toRRule(series, until)}`];
  }
  return [
    `DTSTART:${formatIcsUtc(input.startUtcIso)}`, `DTEND:${formatIcsUtc(input.endUtcIso)}`,
    ...(originalStart ? [`RECURRENCE-ID:${formatIcsUtc(originalStart)}`] : [])
  ];
}

/** Clock changes for the zone over the next years. Calendars that do not know the zone name use these. */
function timeZoneLines(timezone: string, fromIso: string): string[] {
  const offsetAt = (ms: number) => {
    const { date, time } = localDateTimeInZone(new Date(ms).toISOString(), timezone);
    return Math.round((Date.parse(`${date}T${time}:00Z`) - Math.floor(ms / 60_000) * 60_000) / 60_000);
  };
  const format = (minutes: number) => `${minutes < 0 ? '-' : '+'}${String(Math.floor(Math.abs(minutes) / 60)).padStart(2, '0')}${String(Math.abs(minutes) % 60).padStart(2, '0')}`;
  const HOUR = 3_600_000;
  const start = Date.parse(fromIso) - 24 * HOUR;
  const usual = Math.min(offsetAt(start), offsetAt(start + 182 * 24 * HOUR));
  const block = (localStart: string, from: number, to: number) => {
    const kind = to > usual ? 'DAYLIGHT' : 'STANDARD';
    return [`BEGIN:${kind}`, `DTSTART:${localStart}`, `TZOFFSETFROM:${format(from)}`, `TZOFFSETTO:${format(to)}`, `END:${kind}`];
  };
  const lines = ['BEGIN:VTIMEZONE', `TZID:${timezone}`, ...block('19700101T000000', offsetAt(start), offsetAt(start))];
  for (let day = start, offset = offsetAt(start); day < start + 5 * 366 * 24 * HOUR; day += 24 * HOUR) {
    if (offsetAt(day + 24 * HOUR) === offset) continue;
    let change = day;
    while (offsetAt(change + HOUR) === offset) change += HOUR;
    change = Math.floor((change + HOUR) / HOUR) * HOUR;
    const next = offsetAt(change);
    // The change is written in the wall-clock time that was valid just before it.
    lines.push(...block(new Date(change + offset * 60_000).toISOString().replace(/[-:]|\.\d{3}Z/g, ''), offset, next));
    offset = next;
  }
  return [...lines, 'END:VTIMEZONE'];
}

/**
 * Standards-based RFC 5545 / RFC 5546 iCalendar & iTIP generator (CAL-RSVP-01).
 * Invoked ONLY on explicit Save & Send / Update / Cancel action — saving an internal
 * Meeting Record NEVER transmits external email invitations silently.
 */
export function buildIcalendarInvite(input: CalendarInviteInput): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Creative Work OS//Phase 00//EN',
    'CALSCALE:GREGORIAN',
    `METHOD:${input.method}`,
    ...(input.recurrenceRule && input.timezone && !input.allDay ? timeZoneLines(input.timezone, input.startUtcIso) : []),
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(input.uid)}`,
    `DTSTAMP:${formatIcsUtc(new Date().toISOString())}`,
    ...whenLines(input),
    `SEQUENCE:${input.sequence}`,
    `STATUS:${input.method === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'}`,
    `SUMMARY:${escapeIcsText(input.summary)}`
  ];

  if (input.description) {
    lines.push(`DESCRIPTION:${escapeIcsText(input.description)}`);
  }
  if (input.location) {
    lines.push(`LOCATION:${escapeIcsText(input.location)}`);
  }

  if (input.url) {
    lines.push(`URL:${input.url.replace(/[\r\n]/g, '')}`);
  }

  const orgCn = input.organizerName ? `;CN=${escapeIcsText(input.organizerName)}` : '';
  lines.push(`ORGANIZER${orgCn}:mailto:${input.organizerEmail.trim()}`);

  for (const attendee of input.attendees) {
    const cn = attendee.name ? `;CN=${escapeIcsText(attendee.name)}` : '';
    const rsvp = attendee.rsvp === false ? 'FALSE' : 'TRUE';
    lines.push(
      `ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=${rsvp}${cn}:mailto:${attendee.email.trim()}`
    );
  }

  lines.push('END:VEVENT', 'END:VCALENDAR', '');
  return lines.map((line) => foldIcsLine(line)).join('\r\n');
}

/**
 * Remaining Phase 00 modular monolith module boundaries (Tasks, Schedule & Meetings,
 * Reminders & Notifications, Contacts). Full feature implementations belong to subsequent phases.
 */
@Module({})
export class ScheduleMeetingsModule {}

@Module({})
export class RemindersNotificationsModule {}

@Module({})
export class ContactsModule {}
