import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Dropdown, Empty, Input, Modal, Space, Tag, Tooltip, Typography } from 'antd';
import {
  CheckOutlined,
  CloseOutlined,
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  FileSearchOutlined,
  FolderOpenOutlined,
  FullscreenExitOutlined,
  FullscreenOutlined,
  HistoryOutlined,
  HomeOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MinusOutlined,
  MoreOutlined,
  PaperClipOutlined,
  PlusOutlined,
  PushpinFilled,
  PushpinOutlined,
  ReloadOutlined,
  RobotOutlined,
  SearchOutlined,
  SendOutlined,
  StopOutlined,
  UnorderedListOutlined
} from '@ant-design/icons';

export type AiWindowState = 'closed' | 'floating' | 'docked' | 'minimized' | 'maximized';
export type AiSidebarPanel = 'none' | 'history' | 'search' | 'pin';

export interface AiChatAttachment {
  id: string;
  name: string;
  sizeBytes?: number;
  source: 'local' | 'workspace';
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  durationSeconds?: number;
  stopped?: boolean;
  error?: boolean;
  attachments?: AiChatAttachment[];
}

export interface AiConversationRecord {
  id: string;
  title: string;
  messages: AiChatMessage[];
  createdAt: string;
  updatedAt: string;
  pinned: boolean;
}

export interface AiSearchWindowProps {
  windowState: AiWindowState;
  onWindowStateChange: (next: AiWindowState) => void;
  scopeKey: string;
  isOffline?: boolean;
  aiAvailable?: boolean;
  isGenerating?: boolean;
  initialDraft?: string;
  onNavigateHome: () => void;
  onNavigateMyWork: () => void;
  onSendQuery: (
    query: string,
    attachments: AiChatAttachment[],
    signal: AbortSignal
  ) => Promise<string>;
  onPickWorkspaceFile?: () => Promise<AiChatAttachment | null>;
}

const STORAGE_PREFIX = 'cwos-ai-conversations-v2:';

function loadConversations(scopeKey: string): AiConversationRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + scopeKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AiConversationRecord[]) : [];
  } catch {
    return [];
  }
}

function saveConversations(scopeKey: string, list: AiConversationRecord[]) {
  try {
    localStorage.setItem(STORAGE_PREFIX + scopeKey, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

function deriveConversationTitle(query: string): string {
  const clean = query.trim().replace(/\s+/g, ' ');
  return clean.length > 44 ? `${clean.slice(0, 44)}…` : clean || 'New Chat';
}

export const AiSearchWindow: React.FC<AiSearchWindowProps> = ({
  windowState,
  onWindowStateChange,
  scopeKey,
  isOffline = false,
  aiAvailable = true,
  isGenerating: externalGenerating = false,
  initialDraft = '',
  onNavigateHome,
  onNavigateMyWork,
  onSendQuery,
  onPickWorkspaceFile
}) => {
  const [conversations, setConversations] = useState<AiConversationRecord[]>(() => loadConversations(scopeKey));
  const [activeId, setActiveId] = useState<string | null>(() => loadConversations(scopeKey)[0]?.id ?? null);
  const [sidebarPanel, setSidebarPanel] = useState<AiSidebarPanel>('none');
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState(initialDraft);
  const [attachments, setAttachments] = useState<AiChatAttachment[]>([]);
  const [internalGenerating, setInternalGenerating] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const startTimeRef = useRef<number>(0);

  const generating = internalGenerating || externalGenerating;

  // Reload conversations if account/org scope changes (account isolation)
  useEffect(() => {
    const loaded = loadConversations(scopeKey);
    setConversations(loaded);
    setActiveId(loaded[0]?.id ?? null);
  }, [scopeKey]);

  useEffect(() => {
    saveConversations(scopeKey, conversations);
  }, [scopeKey, conversations]);

  useEffect(() => {
    if (initialDraft) {
      setDraft(initialDraft);
    }
  }, [initialDraft]);

  // Auto-focus composer when window opens
  useEffect(() => {
    if (windowState === 'floating' || windowState === 'docked' || windowState === 'maximized') {
      window.setTimeout(() => composerRef.current?.focus(), 40);
    }
  }, [windowState, activeId]);

  // Real elapsed Thinking timer (100ms precision, never fabricated)
  useEffect(() => {
    if (!generating) {
      setElapsedSec(0);
      return;
    }
    startTimeRef.current = performance.now();
    const timer = window.setInterval(() => {
      setElapsedSec((performance.now() - startTimeRef.current) / 1000);
    }, 100);
    return () => window.clearInterval(timer);
  }, [generating]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  );

  const sortedHistory = useMemo(
    () => [...conversations].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
    [conversations]
  );

  const pinnedConversations = useMemo(
    () => sortedHistory.filter((c) => c.pinned),
    [sortedHistory]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedHistory;
    return sortedHistory.filter((conv) => {
      if (conv.title.toLowerCase().includes(q)) return true;
      return conv.messages.some(
        (m) =>
          m.content.toLowerCase().includes(q) ||
          (m.attachments ?? []).some((a) => a.name.toLowerCase().includes(q))
      );
    });
  }, [sortedHistory, searchQuery]);

  const toggleSidebarPanel = (panel: AiSidebarPanel) => {
    setSidebarPanel((cur) => (cur === panel ? 'none' : panel));
  };

  const handleNewChat = () => {
    setActiveId(null);
    setDraft('');
    setAttachments([]);
    composerRef.current?.focus();
  };

  const handleTogglePinConversation = (conversationId: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === conversationId ? { ...c, pinned: !c.pinned } : c))
    );
  };

  const handleDeleteConversation = (conv: AiConversationRecord) => {
    Modal.confirm({
      title: 'Delete conversation?',
      content: `"${conv.title}" will be permanently removed from your conversation history.`,
      okText: 'Delete',
      okButtonProps: { danger: true },
      onOk: () => {
        setConversations((prev) => prev.filter((c) => c.id !== conv.id));
        if (activeId === conv.id) setActiveId(null);
      }
    });
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setInternalGenerating(false);
  };

  const runGeneration = async (
    targetConvId: string,
    promptText: string,
    promptAttachments: AiChatAttachment[],
    replaceAssistantId?: string
  ) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setInternalGenerating(true);
    const started = performance.now();

    try {
      const reply = await onSendQuery(promptText, promptAttachments, controller.signal);
      if (controller.signal.aborted) return;
      const durationSeconds = Number(((performance.now() - started) / 1000).toFixed(1));
      const nowIso = new Date().toISOString();

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== targetConvId) return c;
          const nextMsg: AiChatMessage = {
            id: replaceAssistantId ?? crypto.randomUUID(),
            role: 'assistant',
            content: reply,
            createdAt: nowIso,
            durationSeconds
          };
          const messages = replaceAssistantId
            ? c.messages.map((m) => (m.id === replaceAssistantId ? nextMsg : m))
            : [...c.messages, nextMsg];
          return { ...c, messages, updatedAt: nowIso };
        })
      );
    } catch (err) {
      const durationSeconds = Number(((performance.now() - started) / 1000).toFixed(1));
      const isAbort = controller.signal.aborted;
      const nowIso = new Date().toISOString();
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== targetConvId) return c;
          const nextMsg: AiChatMessage = {
            id: replaceAssistantId ?? crypto.randomUUID(),
            role: 'assistant',
            content: isAbort
              ? 'Generation stopped.'
              : err instanceof Error
                ? err.message
                : 'Unable to complete AI & Search request.',
            createdAt: nowIso,
            durationSeconds,
            stopped: isAbort,
            error: !isAbort
          };
          const messages = replaceAssistantId
            ? c.messages.map((m) => (m.id === replaceAssistantId ? nextMsg : m))
            : [...c.messages, nextMsg];
          return { ...c, messages, updatedAt: nowIso };
        })
      );
    } finally {
      abortRef.current = null;
      setInternalGenerating(false);
    }
  };

  const handleSubmit = async () => {
    const trimmed = draft.trim();
    if ((!trimmed && attachments.length === 0) || generating) return;
    if (isOffline || !aiAvailable) return;

    const nowIso = new Date().toISOString();
    const userMsg: AiChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: trimmed,
      createdAt: nowIso,
      attachments: attachments.length > 0 ? [...attachments] : undefined
    };

    let targetId = activeId;
    if (!targetId) {
      targetId = crypto.randomUUID();
      const newConv: AiConversationRecord = {
        id: targetId,
        title: deriveConversationTitle(trimmed || attachments[0]?.name || 'New Chat'),
        messages: [userMsg],
        createdAt: nowIso,
        updatedAt: nowIso,
        pinned: false
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveId(targetId);
    } else {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId ? { ...c, messages: [...c.messages, userMsg], updatedAt: nowIso } : c
        )
      );
    }

    const usedAttachments = [...attachments];
    setDraft('');
    setAttachments([]);
    await runGeneration(targetId, trimmed, usedAttachments);
  };

  const handleRetryResponse = async (conv: AiConversationRecord, assistantMsgIndex: number) => {
    if (generating) return;
    const assistantMsg = conv.messages[assistantMsgIndex];
    if (!assistantMsg || assistantMsg.role !== 'assistant') return;
    // Find preceding user message without duplicating it
    let promptText = '';
    let promptAttachments: AiChatAttachment[] = [];
    for (let i = assistantMsgIndex - 1; i >= 0; i--) {
      if (conv.messages[i]?.role === 'user') {
        promptText = conv.messages[i]!.content;
        promptAttachments = conv.messages[i]!.attachments ?? [];
        break;
      }
    }
    if (!promptText) return;
    await runGeneration(conv.id, promptText, promptAttachments, assistantMsg.id);
  };

  const handleCopyMessage = async (msg: AiChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === msg.id ? null : cur)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  if (windowState === 'closed') return null;

  if (windowState === 'minimized') {
    return (
      <div
        data-testid="ai-window-minimized"
        style={{
          position: 'fixed',
          right: 24,
          bottom: 24,
          zIndex: 90
        }}
      >
        <Button
          type="primary"
          shape="round"
          icon={<RobotOutlined />}
          onClick={() => onWindowStateChange('floating')}
        >
          AI &amp; Search {generating ? `· Thinking ${elapsedSec.toFixed(1)}s` : ''}
        </Button>
      </div>
    );
  }

  const containerStyle: React.CSSProperties =
    windowState === 'maximized'
      ? {
          position: 'fixed',
          inset: 16,
          zIndex: 90
        }
      : windowState === 'docked'
        ? {
            position: 'fixed',
            top: 56,
            right: 0,
            bottom: 0,
            width: 'min(480px, 42vw)',
            zIndex: 85
          }
        : {
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 'min(900px, 84vw)',
            height: 'min(760px, 86dvh)',
            zIndex: 90
          };

  const renderConversationRow = (conv: AiConversationRecord) => (
    <div
      key={conv.id}
      data-testid={`ai-conv-row-${conv.id}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
        padding: '6px 8px',
        borderRadius: 8,
        background: conv.id === activeId ? 'var(--cw-bg-subtle)' : 'transparent',
        cursor: 'pointer'
      }}
      onClick={() => setActiveId(conv.id)}
    >
      {renamingId === conv.id ? (
        <Input
          size="small"
          value={renameText}
          autoFocus
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setRenameText(e.target.value)}
          onPressEnter={() => {
            if (renameText.trim()) {
              setConversations((prev) =>
                prev.map((c) => (c.id === conv.id ? { ...c, title: renameText.trim() } : c))
              );
            }
            setRenamingId(null);
          }}
          onBlur={() => setRenamingId(null)}
        />
      ) : (
        <Typography.Text ellipsis style={{ flex: 1, fontSize: 13 }}>
          {conv.pinned ? <PushpinFilled style={{ marginRight: 6, fontSize: 11, color: '#4385DE' }} /> : null}
          {conv.title}
        </Typography.Text>
      )}
      <Dropdown
        trigger={['click']}
        menu={{
          items: [
            {
              key: 'pin',
              icon: conv.pinned ? <PushpinFilled /> : <PushpinOutlined />,
              label: conv.pinned ? 'Unpin' : 'Pin',
              onClick: ({ domEvent }) => {
                domEvent.stopPropagation();
                handleTogglePinConversation(conv.id);
              }
            },
            {
              key: 'rename',
              icon: <EditOutlined />,
              label: 'Rename',
              onClick: ({ domEvent }) => {
                domEvent.stopPropagation();
                setRenamingId(conv.id);
                setRenameText(conv.title);
              }
            },
            {
              key: 'delete',
              icon: <DeleteOutlined />,
              label: 'Delete',
              danger: true,
              onClick: ({ domEvent }) => {
                domEvent.stopPropagation();
                handleDeleteConversation(conv);
              }
            }
          ]
        }}
      >
        <Button
          type="text"
          size="small"
          aria-label={`Actions for ${conv.title}`}
          icon={<MoreOutlined />}
          onClick={(e) => e.stopPropagation()}
        />
      </Dropdown>
    </div>
  );

  return (
    <section
      role="dialog"
      aria-label="AI and Search"
      data-testid="ai-search-window"
      data-window-state={windowState}
      style={{
        ...containerStyle,
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--cw-bg-surface)',
        border: '1px solid var(--cw-border-subtle)',
        borderRadius: windowState === 'docked' ? 0 : 14,
        boxShadow: 'var(--cw-shadow-md)',
        overflow: 'hidden'
      }}
    >
      {/* Minimal Header: Left (sidebar toggle + title), Centre (Home, Workspace), Right (Min, Max/Restore, Close) */}
      <header
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          padding: '8px 12px',
          borderBottom: '1px solid var(--cw-border-subtle)',
          flexShrink: 0
        }}
      >
        <Space size={8}>
          <Tooltip title={sidebarPanel === 'none' ? 'Expand sidebar panel' : 'Collapse sidebar panel'}>
            <Button
              type="text"
              size="small"
              aria-label="Toggle sidebar"
              icon={sidebarPanel === 'none' ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => toggleSidebarPanel('history')}
            />
          </Tooltip>
          <Typography.Text strong style={{ fontSize: 14 }}>
            AI &amp; Search
          </Typography.Text>
        </Space>

        <Space size={4} data-testid="ai-header-nav">
          <Button
            type="text"
            size="small"
            icon={<HomeOutlined />}
            data-testid="ai-header-home"
            onClick={onNavigateHome}
          >
            Home
          </Button>
          <Button
            type="text"
            size="small"
            icon={<UnorderedListOutlined />}
            data-testid="ai-header-my-work"
            onClick={() => {
              onNavigateMyWork();
              onWindowStateChange('docked');
            }}
          >
            Workspace
          </Button>
        </Space>

        <Space size={4} style={{ justifySelf: 'end' }}>
          <Tooltip title="Minimize">
            <Button
              type="text"
              size="small"
              aria-label="Minimize AI window"
              data-testid="ai-window-minimize"
              icon={<MinusOutlined />}
              onClick={() => onWindowStateChange('minimized')}
            />
          </Tooltip>
          <Tooltip title={windowState === 'maximized' ? 'Restore' : 'Maximize'}>
            <Button
              type="text"
              size="small"
              aria-label={windowState === 'maximized' ? 'Restore AI window' : 'Maximize AI window'}
              data-testid="ai-window-maximize"
              icon={windowState === 'maximized' ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
              onClick={() => onWindowStateChange(windowState === 'maximized' ? 'floating' : 'maximized')}
            />
          </Tooltip>
          <Tooltip title="Close">
            <Button
              type="text"
              size="small"
              aria-label="Close AI window"
              data-testid="ai-window-close"
              icon={<CloseOutlined />}
              onClick={() => onWindowStateChange('closed')}
            />
          </Tooltip>
        </Space>
      </header>

      {/* Body: 64px Compact Sidebar + Optional Panel + ChatGPT-style Conversation Area */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <aside
          aria-label="AI sidebar"
          data-testid="ai-compact-sidebar"
          style={{
            width: 64,
            flexShrink: 0,
            background: 'var(--cw-bg-subtle)',
            borderRight: '1px solid var(--cw-border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            paddingTop: 12,
            gap: 8
          }}
        >
          <Tooltip title="CWOS AI" placement="right">
            <Button type="text" shape="circle" aria-label="CWOS AI" icon={<RobotOutlined style={{ fontSize: 18 }} />} />
          </Tooltip>
          <Tooltip title="New Chat" placement="right">
            <Button
              type="text"
              shape="circle"
              aria-label="New Chat"
              data-testid="ai-sidebar-new-chat"
              icon={<PlusOutlined style={{ fontSize: 17 }} />}
              onClick={handleNewChat}
            />
          </Tooltip>
          <Tooltip title="Conversation History" placement="right">
            <Button
              type={sidebarPanel === 'history' ? 'primary' : 'text'}
              shape="circle"
              aria-label="Conversation History"
              data-testid="ai-sidebar-history"
              icon={<HistoryOutlined style={{ fontSize: 17 }} />}
              onClick={() => toggleSidebarPanel('history')}
            />
          </Tooltip>
          <Tooltip title="Search Chats" placement="right">
            <Button
              type={sidebarPanel === 'search' ? 'primary' : 'text'}
              shape="circle"
              aria-label="Search Chats"
              data-testid="ai-sidebar-search"
              icon={<SearchOutlined style={{ fontSize: 17 }} />}
              onClick={() => toggleSidebarPanel('search')}
            />
          </Tooltip>
          <Tooltip title="Pin" placement="right">
            <Button
              type={sidebarPanel === 'pin' ? 'primary' : 'text'}
              shape="circle"
              aria-label="Pin"
              data-testid="ai-sidebar-pin"
              icon={<PushpinOutlined style={{ fontSize: 17 }} />}
              onClick={() => toggleSidebarPanel('pin')}
            />
          </Tooltip>
        </aside>

        {sidebarPanel !== 'none' ? (
          <aside
            data-testid={`ai-panel-${sidebarPanel}`}
            style={{
              width: 240,
              flexShrink: 0,
              borderRight: '1px solid var(--cw-border-subtle)',
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              overflowY: 'auto'
            }}
          >
            <Typography.Text strong style={{ fontSize: 13 }}>
              {sidebarPanel === 'history'
                ? 'Conversation History'
                : sidebarPanel === 'search'
                  ? 'Search Chats'
                  : 'Pinned chats'}
            </Typography.Text>
            {sidebarPanel === 'search' ? (
              <Input
                size="small"
                allowClear
                placeholder="Search titles & messages..."
                data-testid="ai-search-chats-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            ) : null}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {(sidebarPanel === 'pin'
                ? pinnedConversations
                : sidebarPanel === 'search'
                  ? searchResults
                  : sortedHistory
              ).length === 0 ? (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={
                    sidebarPanel === 'pin'
                      ? 'No pinned chats yet.'
                      : sidebarPanel === 'search'
                        ? 'No matching conversations.'
                        : 'No conversations yet.'
                  }
                />
              ) : (
                (sidebarPanel === 'pin'
                  ? pinnedConversations
                  : sidebarPanel === 'search'
                    ? searchResults
                    : sortedHistory
                ).map(renderConversationRow)
              )}
            </div>
          </aside>
        ) : null}

        {/* Main ChatGPT-Style Conversation Column */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <div
            ref={scrollRef}
            data-testid="ai-conversation-messages"
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '20px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 18,
              maxWidth: 780,
              width: '100%',
              margin: '0 auto'
            }}
          >
            {!activeConversation || activeConversation.messages.length === 0 ? (
              <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--cw-text-secondary)' }}>
                <Typography.Title level={4} style={{ marginBottom: 6 }}>
                  How can I help with your studio work?
                </Typography.Title>
                <Typography.Text type="secondary">
                  Ask anything or search your authorised Projects, Tasks, Notes, and files.
                </Typography.Text>
              </div>
            ) : (
              activeConversation.messages.map((msg, idx) =>
                msg.role === 'user' ? (
                  <div key={msg.id} style={{ alignSelf: 'flex-end', maxWidth: '78%' }}>
                    <div
                      style={{
                        background: 'var(--cw-bg-subtle)',
                        borderRadius: 18,
                        padding: '10px 14px',
                        whiteSpace: 'pre-wrap',
                        fontSize: 14
                      }}
                    >
                      {msg.content}
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} style={{ alignSelf: 'flex-start', width: '100%' }}>
                    {typeof msg.durationSeconds === 'number' ? (
                      <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                        {msg.stopped ? `Stopped after ${msg.durationSeconds.toFixed(1)}s` : `Responded in ${msg.durationSeconds.toFixed(1)}s`}
                      </Typography.Text>
                    ) : null}
                    <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.6 }}>{msg.content}</div>
                    <Space size={4} style={{ marginTop: 6 }} data-testid={`ai-response-actions-${msg.id}`}>
                      <Tooltip title={copiedId === msg.id ? 'Copied' : 'Copy'}>
                        <Button
                          type="text"
                          size="small"
                          aria-label="Copy response"
                          icon={copiedId === msg.id ? <CheckOutlined /> : <CopyOutlined />}
                          onClick={() => void handleCopyMessage(msg)}
                        />
                      </Tooltip>
                      <Tooltip title={activeConversation.pinned ? 'Unpin conversation' : 'Pin conversation'}>
                        <Button
                          type="text"
                          size="small"
                          aria-label={activeConversation.pinned ? 'Unpin conversation' : 'Pin conversation'}
                          data-testid={`ai-response-pin-${msg.id}`}
                          icon={
                            activeConversation.pinned ? (
                              <PushpinFilled style={{ color: '#4385DE' }} />
                            ) : (
                              <PushpinOutlined />
                            )
                          }
                          onClick={() => handleTogglePinConversation(activeConversation.id)}
                        />
                      </Tooltip>
                      <Tooltip title="Retry">
                        <Button
                          type="text"
                          size="small"
                          aria-label="Retry response"
                          data-testid={`ai-response-retry-${msg.id}`}
                          disabled={generating}
                          icon={<ReloadOutlined />}
                          onClick={() => void handleRetryResponse(activeConversation, idx)}
                        />
                      </Tooltip>
                    </Space>
                  </div>
                )
              )
            )}

            {generating ? (
              <div data-testid="ai-thinking-indicator" style={{ fontSize: 13, color: 'var(--cw-text-secondary)' }}>
                Thinking · {elapsedSec.toFixed(1)}s
              </div>
            ) : null}
          </div>

          {/* ChatGPT-Style Unified Rounded Composer */}
          <div style={{ padding: '12px 24px 18px', maxWidth: 780, width: '100%', margin: '0 auto' }}>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []).map((f) => ({
                  id: crypto.randomUUID(),
                  name: f.name,
                  sizeBytes: f.size,
                  source: 'local' as const
                }));
                if (picked.length > 0) setAttachments((prev) => [...prev, ...picked]);
                e.target.value = '';
              }}
            />
            <div
              data-testid="ai-unified-composer"
              style={{
                border: '1px solid var(--cw-border-subtle)',
                borderRadius: 24,
                padding: '10px 12px 8px',
                background: 'var(--cw-bg-surface)',
                boxShadow: 'var(--cw-shadow-sm)'
              }}
            >
              {attachments.length > 0 ? (
                <Space wrap size={6} style={{ marginBottom: 8 }}>
                  {attachments.map((att) => (
                    <Tag
                      key={att.id}
                      closable
                      onClose={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                    >
                      {att.name}
                    </Tag>
                  ))}
                </Space>
              ) : null}
              <textarea
                ref={composerRef}
                rows={1}
                placeholder="Ask anything"
                aria-label="Ask anything"
                data-testid="ai-composer-textarea"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                style={{
                  width: '100%',
                  border: 'none',
                  outline: 'none',
                  resize: 'none',
                  background: 'transparent',
                  color: 'inherit',
                  fontSize: 14,
                  lineHeight: 1.5,
                  maxHeight: 160,
                  overflowY: 'auto'
                }}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                <Dropdown
                  trigger={['click']}
                  menu={{
                    items: [
                      {
                        key: 'files',
                        icon: <PaperClipOutlined />,
                        label: 'Add photos & files',
                        onClick: () => fileInputRef.current?.click()
                      },
                      {
                        key: 'workspace',
                        icon: <FolderOpenOutlined />,
                        label: 'Add from workspace',
                        disabled: !onPickWorkspaceFile,
                        onClick: () => {
                          if (!onPickWorkspaceFile) return;
                          void onPickWorkspaceFile().then((item) => {
                            if (item) setAttachments((prev) => [...prev, item]);
                          });
                        }
                      },
                      {
                        key: 'search',
                        icon: <FileSearchOutlined />,
                        label: 'Search workspace',
                        onClick: () => composerRef.current?.focus()
                      }
                    ]
                  }}
                >
                  <Tooltip title="Add attachments">
                    <Button
                      type="text"
                      shape="circle"
                      size="small"
                      aria-label="Add attachments"
                      data-testid="ai-composer-plus"
                      icon={<PlusOutlined />}
                    />
                  </Tooltip>
                </Dropdown>

                {generating ? (
                  <Tooltip title="Stop generation">
                    <Button
                      type="primary"
                      danger
                      shape="circle"
                      size="small"
                      aria-label="Stop generation"
                      data-testid="ai-composer-stop"
                      icon={<StopOutlined />}
                      onClick={handleStop}
                    />
                  </Tooltip>
                ) : (
                  <Tooltip title="Send">
                    <Button
                      type="primary"
                      shape="circle"
                      size="small"
                      aria-label="Send message"
                      data-testid="ai-composer-send"
                      disabled={(!draft.trim() && attachments.length === 0) || isOffline || !aiAvailable}
                      icon={<SendOutlined />}
                      onClick={() => void handleSubmit()}
                    />
                  </Tooltip>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
