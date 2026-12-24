import React, { useState } from 'react';
import { Alert, Button, Descriptions, Input, Modal, Select, Space, Tag, Typography, message } from 'antd';

export type TaskReassignmentStatus = 'pending' | 'approved' | 'declined' | 'withdrawn' | 'superseded';

export interface TaskReassignmentRequest {
  id: string;
  taskId: string;
  requesterId: string;
  requesterName: string;
  currentAssigneeId: string;
  currentAssigneeName: string;
  reason: string;
  suggestedAssigneeId?: string | null;
  suggestedAssigneeName?: string | null;
  status: TaskReassignmentStatus;
  createdAt: string;
  reviewerName?: string | null;
  decisionNote?: string | null;
  decidedAt?: string | null;
}

export interface EligibleMemberOption {
  id: string;
  name: string;
}

export interface TaskReassignmentSectionProps {
  taskId: string;
  taskTitle: string;
  projectName?: string | null;
  currentAssigneeId?: string | null;
  currentAssigneeName?: string | null;
  dueDate?: string | null;
  currentUserId: string;
  canRequestReassignment: boolean;
  canReviewReassignment: boolean;
  eligibleMembers: EligibleMemberOption[];
  requests: TaskReassignmentRequest[];
  onSubmitRequest: (input: { reason: string; suggestedAssigneeId?: string | null }) => void | Promise<void>;
  onApproveRequest: (requestId: string, newAssigneeId: string, decisionNote?: string) => void | Promise<void>;
  onDeclineRequest: (requestId: string, decisionNote?: string) => void | Promise<void>;
  onWithdrawRequest: (requestId: string) => void | Promise<void>;
}

const STATUS_COLOR: Record<TaskReassignmentStatus, string> = {
  pending: 'gold',
  approved: 'green',
  declined: 'red',
  withdrawn: 'default',
  superseded: 'default'
};

export const TaskReassignmentSection: React.FC<TaskReassignmentSectionProps> = ({
  taskTitle,
  projectName,
  currentAssigneeId,
  currentAssigneeName,
  dueDate,
  currentUserId,
  canRequestReassignment,
  canReviewReassignment,
  eligibleMembers,
  requests,
  onSubmitRequest,
  onApproveRequest,
  onDeclineRequest,
  onWithdrawRequest
}) => {
  const [requestOpen, setRequestOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [suggestedId, setSuggestedId] = useState<string | undefined>(undefined);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [approvedAssigneeId, setApprovedAssigneeId] = useState<string | undefined>(undefined);
  const [decisionNote, setDecisionNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const pendingRequest = requests.find((r) => r.status === 'pending') ?? null;
  const isRequester = pendingRequest?.requesterId === currentUserId;

  const handleSendRequest = async () => {
    const trimmed = reason.trim();
    if (!trimmed) {
      message.warning('Please provide a reason for requesting reassignment.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitRequest({ reason: trimmed, suggestedAssigneeId: suggestedId ?? null });
      setReason('');
      setSuggestedId(undefined);
      setRequestOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async () => {
    if (!pendingRequest) return;
    const targetId = approvedAssigneeId ?? pendingRequest.suggestedAssigneeId ?? undefined;
    if (!targetId) {
      message.warning('Select an eligible new assignee before approving.');
      return;
    }
    setSubmitting(true);
    try {
      await onApproveRequest(pendingRequest.id, targetId, decisionNote.trim() || undefined);
      setDecisionNote('');
      setApprovedAssigneeId(undefined);
      setReviewOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecline = async () => {
    if (!pendingRequest) return;
    setSubmitting(true);
    try {
      await onDeclineRequest(pendingRequest.id, decisionNote.trim() || undefined);
      setDecisionNote('');
      setReviewOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const memberOptions = eligibleMembers
    .filter((m) => m.id !== currentAssigneeId)
    .map((m) => ({ value: m.id, label: m.name }));

  return (
    <section aria-label="Task reassignment" data-testid="task-reassignment-section">
      <Space direction="vertical" size="small" style={{ width: '100%' }}>
        {pendingRequest ? (
          <Alert
            type="warning"
            showIcon
            message={
              <Space>
                <span>Reassignment requested</span>
                <Tag color={STATUS_COLOR[pendingRequest.status]}>{pendingRequest.status}</Tag>
              </Space>
            }
            description={
              <Space direction="vertical" size={4} style={{ width: '100%' }}>
                <Typography.Text>{pendingRequest.reason}</Typography.Text>
                {pendingRequest.suggestedAssigneeName ? (
                  <Typography.Text type="secondary">
                    Suggested replacement: {pendingRequest.suggestedAssigneeName}
                  </Typography.Text>
                ) : null}
                <Space wrap>
                  {canReviewReassignment ? (
                    <Button
                      size="small"
                      type="primary"
                      data-testid="review-reassignment-btn"
                      onClick={() => {
                        setApprovedAssigneeId(pendingRequest.suggestedAssigneeId ?? undefined);
                        setReviewOpen(true);
                      }}
                    >
                      Review request
                    </Button>
                  ) : null}
                  {isRequester ? (
                    <Button
                      size="small"
                      data-testid="withdraw-reassignment-btn"
                      onClick={() => void onWithdrawRequest(pendingRequest.id)}
                    >
                      Withdraw request
                    </Button>
                  ) : null}
                </Space>
              </Space>
            }
          />
        ) : canRequestReassignment ? (
          <Button
            size="small"
            data-testid="request-reassignment-btn"
            onClick={() => setRequestOpen(true)}
          >
            Request reassignment
          </Button>
        ) : null}
      </Space>

      <Modal
        open={requestOpen}
        title="Request reassignment"
        okText="Send request"
        cancelText="Cancel"
        confirmLoading={submitting}
        onCancel={() => setRequestOpen(false)}
        onOk={() => void handleSendRequest()}
      >
        <Descriptions size="small" column={1} style={{ marginBottom: 12 }}>
          <Descriptions.Item label="Task">{taskTitle}</Descriptions.Item>
          {projectName ? <Descriptions.Item label="Project">{projectName}</Descriptions.Item> : null}
          {currentAssigneeName ? <Descriptions.Item label="Current assignee">{currentAssigneeName}</Descriptions.Item> : null}
          {dueDate ? <Descriptions.Item label="Due date">{dueDate}</Descriptions.Item> : null}
        </Descriptions>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div>
            <Typography.Text strong>Reason (required)</Typography.Text>
            <Input.TextArea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this task needs reassignment..."
              aria-label="Reason for requesting reassignment"
            />
          </div>
          <div>
            <Typography.Text strong>Suggested replacement (optional)</Typography.Text>
            <Select
              allowClear
              showSearch
              style={{ width: '100%', marginTop: 4 }}
              placeholder="Select an eligible member"
              options={memberOptions}
              value={suggestedId}
              onChange={(v) => setSuggestedId(v)}
            />
          </div>
        </Space>
      </Modal>

      <Modal
        open={reviewOpen}
        title="Review reassignment request"
        onCancel={() => setReviewOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setReviewOpen(false)}>Cancel</Button>,
          <Button key="decline" danger loading={submitting} data-testid="decline-reassignment-btn" onClick={() => void handleDecline()}>
            Decline request
          </Button>,
          <Button key="approve" type="primary" loading={submitting} data-testid="approve-reassignment-btn" onClick={() => void handleApprove()}>
            Approve and reassign
          </Button>
        ]}
      >
        {pendingRequest ? (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Descriptions size="small" column={1}>
              <Descriptions.Item label="Task">{taskTitle}</Descriptions.Item>
              <Descriptions.Item label="Current assignee">{pendingRequest.currentAssigneeName}</Descriptions.Item>
              <Descriptions.Item label="Reason">{pendingRequest.reason}</Descriptions.Item>
            </Descriptions>
            <div>
              <Typography.Text strong>New assignee (required to approve)</Typography.Text>
              <Select
                showSearch
                style={{ width: '100%', marginTop: 4 }}
                placeholder="Select an eligible member"
                options={memberOptions}
                value={approvedAssigneeId}
                onChange={(v) => setApprovedAssigneeId(v)}
              />
            </div>
            <div>
              <Typography.Text strong>Decision note (optional)</Typography.Text>
              <Input.TextArea
                rows={2}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Optional note for the requester..."
              />
            </div>
          </Space>
        ) : null}
      </Modal>
    </section>
  );
};

export interface BoardReferenceOption {
  id: string;
  name: string;
}

export interface TaskBoardReferenceSectionProps {
  linkedBoards: BoardReferenceOption[];
  availableBoards: BoardReferenceOption[];
  canModifyBoards: boolean;
  onAddToBoard: (boardId: string) => void | Promise<void>;
  onRemoveFromBoard: (boardId: string) => void | Promise<void>;
}

export const TaskBoardReferenceSection: React.FC<TaskBoardReferenceSectionProps> = ({
  linkedBoards,
  availableBoards,
  canModifyBoards,
  onAddToBoard,
  onRemoveFromBoard
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedBoardId, setSelectedBoardId] = useState<string | undefined>(undefined);

  const linkedIds = new Set(linkedBoards.map((b) => b.id));
  const eligibleBoards = availableBoards
    .filter((b) => !linkedIds.has(b.id))
    .map((b) => ({ value: b.id, label: b.name }));

  const handleAdd = async () => {
    if (!selectedBoardId) return;
    await onAddToBoard(selectedBoardId);
    setSelectedBoardId(undefined);
    setModalOpen(false);
  };

  return (
    <section aria-label="Board references" data-testid="task-board-references">
      <Space wrap size="small">
        {linkedBoards.map((board) => (
          <Tag
            key={board.id}
            closable={canModifyBoards}
            onClose={(e) => {
              e.preventDefault();
              void onRemoveFromBoard(board.id);
            }}
          >
            {board.name}
          </Tag>
        ))}
        {canModifyBoards ? (
          <Button
            size="small"
            data-testid="add-task-to-board-btn"
            disabled={eligibleBoards.length === 0}
            onClick={() => setModalOpen(true)}
          >
            Add to Board
          </Button>
        ) : null}
      </Space>

      <Modal
        open={modalOpen}
        title="Add to Board"
        okText="Add to Board"
        cancelText="Cancel"
        okButtonProps={{ disabled: !selectedBoardId }}
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleAdd()}
      >
        <Select
          showSearch
          style={{ width: '100%' }}
          placeholder="Select an authorised Board"
          options={eligibleBoards}
          value={selectedBoardId}
          onChange={(v) => setSelectedBoardId(v)}
        />
      </Modal>
    </section>
  );
};
