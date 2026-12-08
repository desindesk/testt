import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DomainError } from '@cwos/domain';
import { DesktopSourceStatus } from '@cwos/desktop-contracts';
import { ObservedFileEntry } from '../../utility/file-identity/file-identity';
import { scanDirectoryBounded } from '../../utility/scanning/scanner';

export interface BoundSelectionTicket {
  selectionToken: string;
  contextId: string;
  resolvedPath: string;
  providerKind: 'local_fs' | 'nas_smb';
  expiresAtMs: number;
  consumed: boolean;
}

export interface BoundConnectionRecord {
  connectionId: string;
  contextId: string;
  rootPath: string;
  providerKind: 'local_fs' | 'nas_smb';
  sectionScope: 'work_space' | 'project_documents' | 'organisation_library' | 'project_library';
  entriesByIdentityId: Map<string, { fullPath: string; entry: ObservedFileEntry }>;
  lastCheckedAt: string;
  state: DesktopSourceStatus['state'];
}

export function isNetworkUncOrSmbPath(targetPath: string): boolean {
  const t = targetPath.trim();
  return t.startsWith('\\\\') || t.startsWith('//') || t.startsWith('smb://');
}

/**
 * Capability registry owned exclusively by Electron main process (Tech Spec §40.3):
 * Renderer receives opaque UUID capability tokens (`selectionToken`, `connectionId`, `sourceIdentityId`),
 * NEVER arbitrary raw OS filesystem paths!
 */
export class SourceCapabilityRegistry {
  private readonly selectionTickets = new Map<string, BoundSelectionTicket>();
  private readonly connections = new Map<string, BoundConnectionRecord>();
  private readonly identityToConnection = new Map<string, string>();

  issueSelectionTicket(contextId: string, selectedPath: string): BoundSelectionTicket {
    const normalized = path.resolve(selectedPath);
    const ticket: BoundSelectionTicket = {
      selectionToken: crypto.randomUUID(),
      contextId,
      resolvedPath: normalized,
      providerKind: isNetworkUncOrSmbPath(selectedPath) ? 'nas_smb' : 'local_fs',
      expiresAtMs: Date.now() + 5 * 60 * 1000,
      consumed: false
    };
    this.selectionTickets.set(ticket.selectionToken, ticket);
    return ticket;
  }

  async connectFromSelectionToken(params: {
    selectionToken: string;
    contextId: string;
    sectionScope: BoundConnectionRecord['sectionScope'];
  }): Promise<BoundConnectionRecord> {
    const ticket = this.selectionTickets.get(params.selectionToken);
    if (!ticket || ticket.consumed || ticket.contextId !== params.contextId) {
      throw new DomainError('FORBIDDEN', 'Invalid or consumed source selection capability token');
    }
    if (Date.now() > ticket.expiresAtMs) {
      throw new DomainError('PRECONDITION_FAILED', 'Source selection ticket expired');
    }

    ticket.consumed = true;
    const connectionId = crypto.randomUUID();
    const record: BoundConnectionRecord = {
      connectionId,
      contextId: params.contextId,
      rootPath: ticket.resolvedPath,
      providerKind: ticket.providerKind,
      sectionScope: params.sectionScope,
      entriesByIdentityId: new Map(),
      lastCheckedAt: new Date().toISOString(),
      state: 'connected'
    };

    this.connections.set(connectionId, record);
    await this.observeConnection(connectionId);
    return record;
  }

  getConnection(connectionId: string): BoundConnectionRecord {
    const conn = this.connections.get(connectionId);
    if (!conn) {
      throw new DomainError('NOT_FOUND', 'Unknown source connection');
    }
    return conn;
  }

  resolveVerifiedSourcePath(sourceIdentityId: string): {
    connection: BoundConnectionRecord;
    fullPath: string;
    entry: ObservedFileEntry;
  } {
    const connectionId = this.identityToConnection.get(sourceIdentityId);
    if (!connectionId) {
      throw new DomainError('FORBIDDEN', 'Unbound or unverified source identity');
    }
    const connection = this.getConnection(connectionId);
    const match = connection.entriesByIdentityId.get(sourceIdentityId);
    if (!match) {
      throw new DomainError('NOT_FOUND', 'Source identity no longer present in connection');
    }
    return { connection, fullPath: match.fullPath, entry: match.entry };
  }

  async observeConnection(connectionId: string): Promise<{ entryCount: number; state: DesktopSourceStatus['state'] }> {
    const conn = this.getConnection(connectionId);
    const scan = await scanDirectoryBounded({
      rootPath: conn.rootPath,
      providerKind: conn.providerKind
    });

    conn.lastCheckedAt = new Date().toISOString();
    if (scan.unavailableReason) {
      conn.state = 'temporarily_unavailable';
      return { entryCount: 0, state: conn.state };
    }

    conn.state = 'connected';
    conn.entriesByIdentityId.clear();

    for (const entry of scan.entries) {
      const fullPath = path.join(conn.rootPath, entry.relativePath);
      const id = crypto
        .createHash('sha256')
        .update(`${connectionId}:${entry.evidence.osDeviceId ?? ''}:${entry.evidence.osInode ?? entry.relativePath}`)
        .digest('hex');
      const formattedUuid = `${id.slice(0, 8)}-${id.slice(8, 12)}-4${id.slice(13, 16)}-8${id.slice(17, 20)}-${id.slice(20, 32)}`;
      conn.entriesByIdentityId.set(formattedUuid, { fullPath, entry });
      this.identityToConnection.set(formattedUuid, connectionId);
    }

    return { entryCount: conn.entriesByIdentityId.size, state: conn.state };
  }

  async verifyReadableForOpen(sourceIdentityId: string, expectedContextId: string): Promise<string> {
    const resolved = this.resolveVerifiedSourcePath(sourceIdentityId);
    if (resolved.connection.contextId !== expectedContextId) {
      throw new DomainError('FORBIDDEN', 'Source does not belong to requested Project context');
    }
    await fs.access(resolved.fullPath);
    return resolved.fullPath;
  }
}
