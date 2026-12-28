import React, { useState } from 'react';
import { Alert, Tabs } from 'antd';
import type { CwosExportedProject, CwosInspectResponse } from '@cwos/domain';
import {
  BoardsIcon,
  Button,
  Dialog,
  FileTextOutlinedIcon,
  FolderIcon,
  MeetingsIcon,
  ScheduleIcon,
  SemanticBanner,
  StatusPill,
  StorageProviderBadge,
  TasksIcon,
  formatDate,
  formatDateTime
} from '@cwos/ui';

/**
 * Dedicated Read-Only CWOS Export Viewer (§14.5).
 * Displays verified, authorised `.cwos` project snapshots without ever modifying live records.
 */
export const CwosExportViewer: React.FC<{
  open: boolean;
  snapshot: CwosInspectResponse | null;
  fileName?: string | null;
  loading?: boolean;
  error?: string | null;
  onSelectFile?: (file: File) => void;
  onClose: () => void;
}> = ({ open, snapshot, fileName, loading = false, error, onSelectFile, onClose }) => {
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const projects = snapshot?.payload.projects ?? [];
  const activeProject: CwosExportedProject | undefined =
    projects.find((p) => p.id === activeProjectId) ?? projects[0];

  return (
    <Dialog
      open={open}
      width={720}
      title={fileName ? `CWOS Export Viewer — ${fileName}` : 'CWOS Export Viewer'}
      onClose={onClose}
    >
      <div data-testid="cwos-export-viewer" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', fontSize: 13 }}>
        {!snapshot && !loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ margin: 0, color: 'var(--cw-text-secondary)' }}>
              Open an encrypted Creative Work OS (<code>.cwos</code>) export package to browse authorised Project records in read-only mode.
            </p>
            {onSelectFile ? (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="file"
                  accept=".cwos"
                  data-testid="cwos-viewer-file-input"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onSelectFile(file);
                    e.target.value = '';
                  }}
                />
              </label>
            ) : null}
          </div>
        ) : null}

        {loading ? (
          <div role="status" style={{ padding: '16px 0', color: 'var(--cw-text-secondary)' }}>
            Verifying package integrity and permissions…
          </div>
        ) : null}

        {error ? <SemanticBanner tone="error" announce title={error} /> : null}

        {snapshot ? (
          <>
            <Alert
              type="info"
              showIcon
              data-testid="cwos-viewer-readonly-banner"
              title={`Read-only exported snapshot · ${snapshot.payload.orgName}`}
              description={`Exported on ${formatDateTime(snapshot.header.exportedAt)} by ${snapshot.payload.exportedBy.displayName}. Contains ${projects.length} authorised ${projects.length === 1 ? 'Project' : 'Projects'}. Viewing this snapshot never modifies live Project records.`}
            />

            {snapshot.omittedUnauthorizedProjectCount > 0 ? (
              <Alert
                type="warning"
                showIcon
                title={`${snapshot.omittedUnauthorizedProjectCount} ${snapshot.omittedUnauthorizedProjectCount === 1 ? 'Project was' : 'Projects were'} omitted because your account does not currently have access.`}
              />
            ) : null}

            {projects.length > 1 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="tablist" aria-label="Exported Projects">
                {projects.map((p) => (
                  <Button
                    key={p.id}
                    variant={activeProject?.id === p.id ? 'primary' : 'secondary'}
                    size="row"
                    data-testid={`cwos-viewer-project-${p.id}`}
                    onClick={() => setActiveProjectId(p.id)}
                  >
                    {p.name}
                  </Button>
                ))}
              </div>
            ) : null}

            {activeProject ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong style={{ fontSize: 16 }} data-testid="cwos-viewer-project-name">{activeProject.name}</strong>
                    {activeProject.sectionName ? (
                      <div style={{ fontSize: 12, color: 'var(--cw-text-secondary)' }}>
                        Section: {activeProject.sectionName}{activeProject.subsectionName ? ` / ${activeProject.subsectionName}` : ''}
                      </div>
                    ) : null}
                  </div>
                  <StatusPill tone="neutral">Read-Only Snapshot</StatusPill>
                </div>

                {activeProject.description ? (
                  <p style={{ margin: 0, color: 'var(--cw-text-secondary)' }}>{activeProject.description}</p>
                ) : null}

                <Tabs
                  size="small"
                  items={[
                    {
                      key: 'files',
                      label: <span><FolderIcon size={13} /> Files ({activeProject.files.length})</span>,
                      children: activeProject.files.length === 0 ? (
                        <p className="cw-note">No file references included.</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
                          {activeProject.files.map((f) => (
                            <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6, border: '1px solid var(--cw-border-subtle)' }}>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 500 }}>{f.name}</div>
                                <div style={{ fontSize: 11.5, color: 'var(--cw-text-secondary)' }}>
                                  {f.relativePath || 'Root'}{f.stage ? ` · ${f.stage}` : ''}{f.progress ? ` · ${f.progress}` : ''} · External reference
                                </div>
                              </div>
                              <StorageProviderBadge kind={f.providerKind} size={13} ready={f.availability === 'connected'} />
                            </div>
                          ))}
                        </div>
                      )
                    },
                    {
                      key: 'tasks',
                      label: <span><TasksIcon size={13} /> Tasks ({activeProject.tasks.length})</span>,
                      children: activeProject.tasks.length === 0 ? (
                        <p className="cw-note">No Tasks included.</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
                          {activeProject.tasks.map((t) => (
                            <div key={t.id} style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid var(--cw-border-subtle)' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                <strong>{t.title}</strong>
                                <StatusPill tone="neutral">{t.status}</StatusPill>
                              </div>
                              <div style={{ fontSize: 11.5, color: 'var(--cw-text-secondary)' }}>
                                {t.dueDate ? `Due ${formatDate(t.dueDate)}` : 'No due date'}
                                {t.assignees.length ? ` · ${t.assignees.join(', ')}` : ''}
                                {t.comments.length ? ` · ${t.comments.length} ${t.comments.length === 1 ? 'comment' : 'comments'}` : ''}
                              </div>
                            </div>
                          ))}
                        </div>
                      )
                    },
                    {
                      key: 'notes',
                      label: <span><FileTextOutlinedIcon size={13} /> Notes ({activeProject.notes.length})</span>,
                      children: activeProject.notes.length === 0 ? (
                        <p className="cw-note">No Notes included.</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
                          {activeProject.notes.map((n) => (
                            <div key={n.id} style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--cw-border-subtle)' }}>
                              <strong>{n.title}</strong>
                              {n.categoryName ? <span style={{ marginLeft: 8, fontSize: 11.5, color: 'var(--cw-text-secondary)' }}>({n.categoryName})</span> : null}
                              {n.contentText ? <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--cw-text-secondary)', whiteSpace: 'pre-wrap' }}>{n.contentText.slice(0, 400)}</p> : null}
                            </div>
                          ))}
                        </div>
                      )
                    },
                    {
                      key: 'meetings',
                      label: <span><MeetingsIcon size={13} /> Meetings ({activeProject.meetings.length})</span>,
                      children: activeProject.meetings.length === 0 ? (
                        <p className="cw-note">No Meetings included.</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
                          {activeProject.meetings.map((m) => (
                            <div key={m.id} style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid var(--cw-border-subtle)' }}>
                              <strong>{m.title}</strong>
                              {m.startsAt ? <div style={{ fontSize: 11.5, color: 'var(--cw-text-secondary)' }}>{formatDateTime(m.startsAt)}</div> : null}
                              {m.agenda ? <div style={{ marginTop: 4, fontSize: 12 }}><strong>Agenda:</strong> {m.agenda}</div> : null}
                              {m.minutes ? <div style={{ marginTop: 4, fontSize: 12 }}><strong>Minutes:</strong> {m.minutes}</div> : null}
                            </div>
                          ))}
                        </div>
                      )
                    },
                    {
                      key: 'schedule',
                      label: <span><ScheduleIcon size={13} /> Schedule ({activeProject.scheduleEvents.length})</span>,
                      children: activeProject.scheduleEvents.length === 0 ? (
                        <p className="cw-note">No Schedule Events included.</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
                          {activeProject.scheduleEvents.map((e) => (
                            <div key={e.id} style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid var(--cw-border-subtle)' }}>
                              <strong>{e.title}</strong>
                              {e.startsAt ? <div style={{ fontSize: 11.5, color: 'var(--cw-text-secondary)' }}>{formatDateTime(e.startsAt)}</div> : null}
                            </div>
                          ))}
                        </div>
                      )
                    },
                    {
                      key: 'boards',
                      label: <span><BoardsIcon size={13} /> Boards ({activeProject.boards.length})</span>,
                      children: activeProject.boards.length === 0 ? (
                        <p className="cw-note">No Boards included.</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
                          {activeProject.boards.map((b) => (
                            <div key={b.id} style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid var(--cw-border-subtle)' }}>
                              <strong>{b.name}</strong>
                              <div style={{ fontSize: 11.5, color: 'var(--cw-text-secondary)' }}>{b.itemCount} linked {b.itemCount === 1 ? 'record' : 'records'}</div>
                            </div>
                          ))}
                        </div>
                      )
                    },
                    {
                      key: 'docs',
                      label: `Docs & Library (${activeProject.documents.length + activeProject.libraryReferences.length})`,
                      children: activeProject.documents.length + activeProject.libraryReferences.length === 0 ? (
                        <p className="cw-note">No Document or Library references included.</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
                          {[...activeProject.documents, ...activeProject.libraryReferences].map((d) => (
                            <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--cw-border-subtle)' }}>
                              <span>{d.name} <span style={{ fontSize: 11, color: 'var(--cw-text-secondary)' }}>({d.sectionScope.replace('_', ' ')})</span></span>
                              <StorageProviderBadge kind={d.providerKind} size={13} />
                            </div>
                          ))}
                        </div>
                      )
                    }
                  ]}
                />
              </div>
            ) : null}
          </>
        ) : null}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          {snapshot && onSelectFile ? (
            <label style={{ marginRight: 'auto', fontSize: 12.5, color: 'var(--cw-text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Open another .cwos file:
              <input
                type="file"
                accept=".cwos"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onSelectFile(file);
                  e.target.value = '';
                }}
              />
            </label>
          ) : null}
          <Button variant="primary" onClick={onClose}>Close</Button>
        </div>
      </div>
    </Dialog>
  );
};
