import React, { useEffect, useState } from 'react';
import { Alert, Button, Descriptions, Form, Input, Space, Table } from 'antd';
import { ControlCenterWorkspace, Dialog } from '@cwos/ui';
import { apiFetch } from '../api/client';

interface Status {
  environment: string;
  webOrigin: string | null;
  apiUrl: string | null;
  lan: boolean;
  database: string;
  workerLastSeenAt: string | null;
  authentication: {
    domain: string | null;
    clientId: string | null;
    audience: string | null;
    issuer: string | null;
    allowedOrigins: string[];
    webCallback: string | null;
    desktopCallback: string;
    mobileCallback: string;
    databaseConnection: string;
    managementConfigured: boolean;
  };
  email: {
    provider: string;
    sender: string | null;
    replyTo: string | null;
    webhookConfigured: boolean;
    keyConfigured: boolean;
    canReplace: boolean;
    testReady: boolean;
    revision: number;
    lastReplacementAt: string | null;
  };
  deliveries: Array<{ template: string; provider: string | null; status: string; createdAt: string }>;
  audit: Array<{ action: string; accountId: string; createdAt: string }>;
}

const time = (value: string) => new Date(value).toLocaleString();
const configured = (value: boolean) => value ? 'Configured' : 'Not configured';
const deliveryLabel: Record<string, string> = {
  sent: 'Accepted by provider', delivered: 'Delivered to receiving mail server', deferred: 'Deferred',
  bounced: 'Bounced', complained: 'Spam complaint', failed: 'Failed', rejected: 'Rejected',
  recorded_boundary: 'Recorded locally'
};
const auditLabel: Record<string, string> = {
  resend_credential_replaced: 'Resend credential replaced', email_test_accepted: 'Test accepted by provider',
  email_test_failed: 'Test email failed'
};

function describe(fields: Array<[string, React.ReactNode]>) {
  return <Descriptions column={1} size="small" items={fields.map(([label, children]) => ({
    key: label, label, children: children ?? 'Not configured'
  }))} />;
}

export const PlatformAdministration: React.FC<{ email: string; offline: boolean }> = ({ email, offline }) => {
  const [access, setAccess] = useState<{ isAdministrator: boolean; mfaVerified: boolean } | null>(null);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [message, setMessage] = useState<{ failed: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [form] = Form.useForm<{ recipient: string; apiKey?: string }>();

  useEffect(() => {
    if (offline) return;
    const controller = new AbortController();
    setAccess(null);
    void apiFetch<{ isAdministrator: boolean; mfaVerified: boolean }>('/v1/platform/access', {
      signal: controller.signal, cache: 'no-store'
    }).then(setAccess, () => undefined);
    return () => controller.abort();
  }, [email, offline]);

  const refresh = async () => {
    const data = await apiFetch<Status>('/v1/platform/status', { cache: 'no-store' });
    setStatus(data);
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (error) {
      setMessage({ failed: true, text: error instanceof Error ? error.message : 'The operation could not be completed.' });
    } finally {
      setBusy(false);
      form.resetFields(['apiKey']);
    }
  };

  if (!access?.isAdministrator || offline) return null;

  return <>
    <Button onClick={() => {
      setOpen(true);
      if (access.mfaVerified) void run(refresh);
    }}>Platform Administration</Button>
    <Dialog open={open} title="Platform Administration" onClose={() => {
      setOpen(false);
      setStatus(null);
      setMessage(null);
      setReplacing(false);
      form.resetFields();
    }} width={720}>
      <Space orientation="vertical" style={{ width: '100%' }}>
        {message && <Alert type={message.failed ? 'error' : 'success'} title={message.text} showIcon />}
        {!access.mfaVerified && <Alert type="warning" title="Recent Auth0 MFA required"
          description="Sign out and sign in via Auth0 with multifactor authentication, then reopen Platform Administration." />}
        {status && <ControlCenterWorkspace staffRole="platform_admin" staffEmail={email} mfaVerified={access.mfaVerified} sections={{
          infrastructure: <Space orientation="vertical">
            {describe([
              ['Environment', status.environment], ['Browser address', status.webOrigin], ['API address', status.apiUrl],
              ['Office LAN', status.lan ? 'Enabled' : 'Disabled'], ['Database', 'Connected'],
              ['Email worker', status.workerLastSeenAt ? 'Last reported ' + time(status.workerLastSeenAt) : 'No heartbeat received']
            ])}
            <Button loading={busy} onClick={() => void run(refresh)}>Refresh status</Button>
          </Space>,
          security: <Space orientation="vertical">
            {describe([
              ['Auth0 domain', status.authentication.domain], ['Client ID', status.authentication.clientId],
              ['API audience', status.authentication.audience], ['Issuer', status.authentication.issuer],
              ['Web callback', status.authentication.webCallback], ['Desktop callback', status.authentication.desktopCallback],
              ['Mobile callback', status.authentication.mobileCallback], ['Allowed origins', status.authentication.allowedOrigins.join(', ') || null],
              ['Password connection', status.authentication.databaseConnection],
              ['Management API credentials', configured(status.authentication.managementConfigured)],
              ['Google and Microsoft', 'Review enabled connections in the Auth0 dashboard']
            ])}
            <Button loading={busy} onClick={() => void run(async () => {
              await apiFetch('/v1/platform/auth0/test', { method: 'POST' });
              setMessage({ failed: false, text: 'Auth0 discovery responded with the configured issuer.' });
            })}>Test Auth0 connection</Button>
          </Space>,
          platform_settings: <Space orientation="vertical" style={{ width: '100%' }}>
            {describe([
              ['Email provider', status.email.provider], ['Sender', status.email.sender], ['Reply-To', status.email.replyTo],
              ['Resend API key', status.email.keyConfigured ? 'Configured ••••••••' : 'Not configured'],
              ['Resend delivery webhook', configured(status.email.webhookConfigured)],
              ['Last credential validation', status.email.lastReplacementAt ? time(status.email.lastReplacementAt) : 'No replacement recorded']
            ])}
            {status.email.testReady && <Form form={form} layout="vertical" onFinish={(values) => void run(async () => {
              const path = replacing ? 'replace' : 'test';
              const body = replacing
                ? { ...values, revision: status.email.revision }
                : { recipient: values.recipient };
              await apiFetch('/v1/platform/email/' + path, { method: 'POST', body: JSON.stringify(body) });
              setReplacing(false);
              await refresh();
              setMessage({ failed: false, text: 'Resend accepted the test email. Check the recipient inbox separately.' });
            })}>
              <Form.Item name="recipient" label="Authorised test email recipient" rules={[{ required: true, type: 'email' }]}>
                <Input type="email" autoComplete="off" />
              </Form.Item>
              {replacing && <Form.Item name="apiKey" label="Replacement Resend API key" preserve={false} rules={[{ required: true }]}>
                <Input.Password autoComplete="new-password" />
              </Form.Item>}
              <Space wrap>
                <Button type="primary" htmlType="submit" loading={busy}>{replacing ? 'Send test and activate key' : 'Send Test Email'}</Button>
                {status.email.canReplace && <Button disabled={busy} onClick={() => setReplacing(!replacing)}>
                  {replacing ? 'Cancel replacement' : 'Replace Credential'}
                </Button>}
              </Space>
            </Form>}
          </Space>,
          audit_logs: <Space orientation="vertical" style={{ width: '100%' }}>
            <Table size="small" pagination={false} scroll={{ x: true }} aria-label="Email Delivery Logs"
              rowKey={(row) => row.template + row.createdAt} dataSource={status.deliveries}
              columns={[
                { title: 'Email', dataIndex: 'template' },
                { title: 'Provider', dataIndex: 'provider' },
                { title: 'Delivery', dataIndex: 'status', render: (value: string) => deliveryLabel[value] ?? value },
                { title: 'Date', dataIndex: 'createdAt', render: time }
              ]} />
            <Table size="small" pagination={false} scroll={{ x: true }} aria-label="Security Logs"
              rowKey={(row) => row.action + row.accountId + row.createdAt} dataSource={status.audit}
              columns={[
                { title: 'Security event', dataIndex: 'action', render: (value: string) => auditLabel[value] ?? value },
                { title: 'Acting account', dataIndex: 'accountId' },
                { title: 'Date', dataIndex: 'createdAt', render: time }
              ]} />
          </Space>
        }} />}
      </Space>
    </Dialog>
  </>;
};
