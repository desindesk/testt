import React, { Suspense, lazy, useEffect, useState } from 'react';
import { LoadingRows, type TaskProjectOption } from '@cwos/ui';
import type { ChatAttachment, OrganisationLifecycle } from '@cwos/domain';
import { webApiClient } from '../api/client';
import { parseChatLink, type ChatClient } from './chatClient';

// Loaded on first use, so Chat adds nothing to startup.
const ChatWorkspace = lazy(() => import('@cwos/ui/chat').then((m) => ({ default: m.ChatWorkspace })));

export type ChatSelection = { conversationId: string; messageId: string | null } | null;

export function ChatDestination({
  client, accountId, narrow, isOffline, orgLifecycle, desktop, projects, selected, onSelect, onOpenRecord, onOpenProject, onBack, onOpenUploadSettings
}: {
  client: ChatClient;
  accountId: string;
  narrow: boolean;
  isOffline: boolean;
  orgLifecycle: OrganisationLifecycle;
  desktop: boolean;
  projects: TaskProjectOption[];
  selected: ChatSelection;
  onSelect: (next: ChatSelection, how?: 'push' | 'replace') => void;
  onOpenRecord: (attachment: ChatAttachment) => void;
  onOpenProject: (projectId: string) => void;
  onBack: () => void;
  onOpenUploadSettings: () => void;
}) {
  const [members, setMembers] = useState<Awaited<ReturnType<typeof webApiClient.listActiveMembers>>['members']>([]);
  const [peopleState, setPeopleState] = useState<'loading' | 'ready' | 'error'>('loading');
  const loadPeople = () => {
    setPeopleState('loading');
    void webApiClient.listActiveMembers().then((r) => { setMembers(r.members); setPeopleState('ready'); }, () => setPeopleState('error'));
  };
  const [teams, setTeams] = useState<Array<{ teamId: string; name: string }>>([]);
  useEffect(() => {
    if (isOffline) return;
    loadPeople();
    void webApiClient.listTeams({}).then((r) => setTeams(r.teams), () => undefined);
  }, [isOffline]);

  return (
    <Suspense fallback={<LoadingRows label="Loading Chat" rowHeight={56} />}>
      <ChatWorkspace
        api={client.api}
        currentAccountId={accountId}
        narrow={narrow}
        isOffline={isOffline}
        readOnly={orgLifecycle !== 'active'}
        externalLinks={!desktop}
        selected={selected}
        onSelect={onSelect}
        onBack={onBack}
        onOpenUploadSettings={onOpenUploadSettings}
        peopleState={peopleState}
        onRetryPeople={loadPeople}
        people={members.map((m) => ({ accountId: m.accountId, displayName: m.displayName || m.canonicalEmail, detail: m.designation ?? undefined }))}
        projects={projects.map((p) => ({ id: p.projectId, name: p.name }))}
        teams={teams.map((t) => ({ id: t.teamId, name: t.name }))}
        task={{
          members: members.map((m) => ({ membershipId: m.membershipId, displayName: m.displayName || m.canonicalEmail })),
          teams,
          projects,
          create: async (input) => { await webApiClient.createTask({ ...input }); }
        }}
        onOpenRecord={onOpenRecord}
        onOpenProject={onOpenProject}
        onOpenLink={(url) => {
          const target = parseChatLink(url);
          if (target) onSelect(target);
          return Boolean(target);
        }}
      />
    </Suspense>
  );
}
