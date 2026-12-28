import { Alert, Button, Card, Form, Input, Space, Typography } from 'antd';
import { useEffect, useState } from 'react';
import type { CreativeWorkDesktopApi } from '@cwos/desktop-contracts';

export function ServerConnection({ desktop }: { desktop: CreativeWorkDesktopApi }) {
  const [saved, setSaved] = useState<string | null>(null);
  const [address, setAddress] = useState('');
  const [tested, setTested] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void desktop.officeConnection({ action: 'get' }).then(({ address }) => {
      setSaved(address);
      setAddress(address ?? '');
    }, (cause: Error) => setError(cause.message));
  }, [desktop]);

  const connect = async (action: 'test' | 'save' | 'local') => {
    setBusy(true);
    setError('');
    setTested('');
    try {
      const result = await desktop.officeConnection(action === 'local' ? { action } : { action, address });
      setTested(result.address ?? '');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to connect. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main style={{ maxWidth: 560, margin: '6vh auto', padding: 'var(--cw-space-4)' }}>
      <Card title="Server Connection">
        <Space orientation="vertical" style={{ width: '100%' }}>
          <Typography.Paragraph>{saved ? 'Current server: ' + saved : 'Current workspace: Local Demo on this computer'}</Typography.Paragraph>
          <Form layout="vertical" onFinish={() => void connect('save')}>
            <Form.Item label="Server address" htmlFor="office-server-address">
              <Input id="office-server-address" value={address} placeholder="https://cwos.office.example" autoComplete="off"
                onChange={(event) => { setAddress(event.target.value); setTested(''); setError(''); }} />
            </Form.Item>
            <Space wrap>
              <Button disabled={busy || !address.trim()} onClick={() => void connect('test')}>{error ? 'Retry Connection' : 'Test Connection'}</Button>
              <Button type="primary" htmlType="submit" loading={busy} disabled={!address.trim()}>Save Connection</Button>
            </Space>
          </Form>
          {tested ? <Alert type="success" showIcon title="Connected" description={tested} /> : null}
          {error ? <Alert type="error" showIcon title={error} /> : null}
          <Space wrap>
            <Button disabled={busy} onClick={() => window.location.assign('/')}>Back to Workspace</Button>
            {saved ? <Button disabled={busy} onClick={() => void connect('local')}>Use Local Demo</Button> : null}
          </Space>
        </Space>
      </Card>
    </main>
  );
}
