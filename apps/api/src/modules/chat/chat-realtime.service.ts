import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Response } from 'express';
import { ChatRealtimeEvent, DomainError } from '@cwos/domain';
import { AuthContextGuard, AuthenticatedRequestContext, RequestWithAuth } from '../../common/auth/auth-context.guard';
import { DatabaseService } from '../../common/database/database.service';
import { CHAT_CHANNEL, ChatService } from './chat.service';

interface Connection {
  auth: AuthenticatedRequestContext;
  req: RequestWithAuth;
  res: Response;
  /** Recent access decisions. Content is authorised again on every read, so this only limits who gets a nudge. */
  access: Map<string, { allowed: boolean; until: number }>;
  behind: boolean;
  timer: NodeJS.Timeout;
}

const HEARTBEAT_MS = 25_000;
const ACCESS_TTL_MS = 30_000;
const MAX_CONNECTIONS_PER_ACCOUNT = 10;
const CLEAN_UP_MS = 60 * 60 * 1000;

/**
 * One-way event stream. Events say which conversation changed and carry no names or text, so a late or misdirected
 * event discloses nothing. Every API instance hears every change through PostgreSQL NOTIFY.
 */
@Injectable()
export class ChatRealtimeService implements OnModuleInit, OnModuleDestroy {
  private readonly byOrg = new Map<string, Set<Connection>>();
  private stopListening: (() => Promise<void>) | null = null;
  private cleanUpTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly db: DatabaseService,
    private readonly chat: ChatService,
    private readonly guard: AuthContextGuard
  ) {}

  async onModuleInit() {
    if (!this.hasDatabase()) await this.db.init();
    this.stopListening = await this.db.db.listen(CHAT_CHANNEL, (payload) => void this.dispatch(payload).catch(() => undefined));
    this.cleanUpTimer = setInterval(() => void this.chat.cleanUp().catch(() => undefined), CLEAN_UP_MS);
    this.cleanUpTimer.unref();
  }

  private hasDatabase() {
    try { return Boolean(this.db.db); } catch { return false; }
  }

  async onModuleDestroy() {
    if (this.cleanUpTimer) clearInterval(this.cleanUpTimer);
    for (const connections of this.byOrg.values()) for (const connection of [...connections]) this.close(connection);
    await this.stopListening?.().catch(() => undefined);
  }

  open(req: RequestWithAuth, res: Response) {
    const auth = req.authContext!;
    const orgId = auth.activeMembership?.orgId;
    if (!orgId) throw new DomainError('FORBIDDEN', 'Active Organisation membership required');
    const connections = this.byOrg.get(orgId) ?? new Set<Connection>();
    this.byOrg.set(orgId, connections);
    const mine = [...connections].filter((c) => c.auth.accountId === auth.accountId);
    if (mine.length >= MAX_CONNECTIONS_PER_ACCOUNT) this.close(mine[0]!);

    res.status(200).set({
      'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no', Connection: 'keep-alive'
    });
    res.flushHeaders();
    const connection: Connection = { auth, req, res, access: new Map(), behind: false, timer: setInterval(() => void this.heartbeat(connection), HEARTBEAT_MS) };
    connections.add(connection);
    res.on('drain', () => {
      if (!connection.behind) return;
      connection.behind = false;
      // Events were skipped while the client was slow. "ready" tells it to catch up from its cursor.
      this.write(connection, { type: 'ready' });
    });
    req.on('close', () => this.close(connection));
    this.write(connection, { type: 'ready' });
  }

  private write(connection: Connection, event: ChatRealtimeEvent) {
    if (connection.behind) return;
    if (!connection.res.write(`data: ${JSON.stringify(event)}\n\n`)) connection.behind = true;
  }

  private close(connection: Connection) {
    clearInterval(connection.timer);
    const orgId = connection.auth.activeMembership!.orgId;
    const connections = this.byOrg.get(orgId);
    connections?.delete(connection);
    if (connections?.size === 0) this.byOrg.delete(orgId);
    if (!connection.res.writableEnded) connection.res.end();
  }

  /** Ends the stream as soon as the session, account or membership stops being valid. */
  private async heartbeat(connection: Connection) {
    try {
      const auth = await this.guard.authenticate(connection.req);
      const was = connection.auth.activeMembership!;
      const now = auth.activeMembership;
      if (!now || now.orgId !== was.orgId || now.activationGeneration !== was.activationGeneration) throw new Error('membership changed');
      connection.auth = auth;
      connection.access.clear();
      if (!connection.behind) connection.res.write(': keep-alive\n\n');
    } catch {
      this.close(connection);
    }
  }

  private async dispatch(payload: string) {
    const event = JSON.parse(payload) as {
      orgId: string; type: 'changed' | 'receipt' | 'typing'; conversationId: string; accountId?: string; access?: boolean; only?: string;
    };
    const connections = this.byOrg.get(event.orgId);
    if (!connections) return;
    for (const connection of [...connections]) {
      if (event.only && event.only !== connection.auth.accountId) continue;
      if (event.type === 'typing' && event.accountId === connection.auth.accountId) continue;
      const before = connection.access.get(event.conversationId);
      if (event.access) connection.access.delete(event.conversationId);
      const allowed = await this.allowed(connection, event.conversationId);
      // Someone just removed is told once, so their list drops the conversation.
      if (!allowed && !(event.access && before?.allowed)) continue;
      this.write(connection, event.type === 'typing'
        ? { type: 'typing', conversationId: event.conversationId, accountId: event.accountId! }
        : { type: event.type, conversationId: event.conversationId });
    }
  }

  private async allowed(connection: Connection, conversationId: string) {
    const cached = connection.access.get(conversationId);
    if (cached && cached.until > Date.now()) return cached.allowed;
    const allowed = await this.chat.access(connection.auth, conversationId).then(() => true, () => false);
    if (connection.access.size > 500) connection.access.clear();
    connection.access.set(conversationId, { allowed, until: Date.now() + ACCESS_TTL_MS });
    return allowed;
  }
}
