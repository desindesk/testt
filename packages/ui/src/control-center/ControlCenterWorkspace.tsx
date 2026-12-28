import React, { useMemo, useState } from 'react';
import { Alert, Card, Col, Empty, Layout, Menu, Row, Space, Statistic, Tag, Typography } from 'antd';
import {
  AlertOutlined,
  ApiOutlined,
  AuditOutlined,
  BarChartOutlined,
  CloudServerOutlined,
  ControlOutlined,
  CreditCardOutlined,
  CustomerServiceOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  FlagOutlined,
  LaptopOutlined,
  NotificationOutlined,
  RobotOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  UserOutlined
} from '@ant-design/icons';

export type ControlCenterRole =
  | 'platform_owner'
  | 'platform_admin'
  | 'release_manager'
  | 'engineering'
  | 'infra_ops'
  | 'security_ops'
  | 'customer_support'
  | 'finance_billing'
  | 'ai_ops'
  | 'read_only_auditor';

export const CONTROL_CENTER_MODULES = [
  { key: 'overview', label: 'Overview', icon: <DashboardOutlined /> },
  { key: 'organisations', label: 'Organisations', icon: <TeamOutlined /> },
  { key: 'users', label: 'Users and Accounts', icon: <UserOutlined /> },
  { key: 'devices', label: 'Devices', icon: <LaptopOutlined /> },
  { key: 'subscriptions', label: 'Subscriptions', icon: <CreditCardOutlined /> },
  { key: 'billing', label: 'Billing and Payments', icon: <CreditCardOutlined /> },
  { key: 'ai_credits', label: 'AI Credits', icon: <ThunderboltOutlined /> },
  { key: 'ai_models', label: 'AI Models', icon: <RobotOutlined /> },
  { key: 'releases', label: 'Product Releases', icon: <RocketOutlined /> },
  { key: 'remote_config', label: 'Remote Configuration', icon: <ControlOutlined /> },
  { key: 'feature_flags', label: 'Feature Management', icon: <FlagOutlined /> },
  { key: 'analytics', label: 'Product Analytics', icon: <BarChartOutlined /> },
  { key: 'infrastructure', label: 'Infrastructure', icon: <CloudServerOutlined /> },
  { key: 'security', label: 'Security', icon: <SafetyCertificateOutlined /> },
  { key: 'support', label: 'Customer Support', icon: <CustomerServiceOutlined /> },
  { key: 'incidents', label: 'Incidents', icon: <AlertOutlined /> },
  { key: 'announcements', label: 'Announcements', icon: <NotificationOutlined /> },
  { key: 'backup_recovery', label: 'Backup and Recovery', icon: <DatabaseOutlined /> },
  { key: 'audit_logs', label: 'Audit Logs', icon: <AuditOutlined /> },
  { key: 'platform_settings', label: 'Platform Settings', icon: <SettingOutlined /> },
  { key: 'internal_staff', label: 'Internal Staff and Permissions', icon: <ApiOutlined /> }
] as const;

export type ControlCenterModuleKey = (typeof CONTROL_CENTER_MODULES)[number]['key'];

export interface FounderDashboardMetrics {
  registeredAccounts: number | null;
  activeOrganisations: number | null;
  activeSeats: number | null;
  aiCreditsConsumed: number | null;
  apiHealth: 'healthy' | 'degraded' | 'unavailable';
}

export interface ControlCenterWorkspaceProps {
  staffRole: ControlCenterRole;
  staffEmail: string;
  mfaVerified: boolean;
  metrics?: FounderDashboardMetrics;
  sections?: Partial<Record<ControlCenterModuleKey, React.ReactNode>>;
}

const RESTRICTED_MODULES_BY_ROLE: Partial<Record<ControlCenterRole, ControlCenterModuleKey[]>> = {
  read_only_auditor: ['overview', 'audit_logs', 'security', 'incidents'],
  customer_support: ['overview', 'organisations', 'users', 'devices', 'support', 'incidents', 'announcements'],
  finance_billing: ['overview', 'organisations', 'subscriptions', 'billing', 'ai_credits', 'audit_logs']
};

export const ControlCenterWorkspace: React.FC<ControlCenterWorkspaceProps> = ({
  staffRole,
  staffEmail,
  mfaVerified,
  metrics,
  sections
}) => {
  const [activeModule, setActiveModule] = useState<ControlCenterModuleKey>(() =>
    CONTROL_CENTER_MODULES.find((module) => sections?.[module.key])?.key ?? 'overview'
  );

  const allowedSet = useMemo(() => {
    const restricted = RESTRICTED_MODULES_BY_ROLE[staffRole];
    return restricted ? new Set<ControlCenterModuleKey>(restricted) : null;
  }, [staffRole]);

  const isModuleAllowed = (key: ControlCenterModuleKey) => !allowedSet || allowedSet.has(key);

  if (!mfaVerified) {
    return (
      <div style={{ padding: 24 }} data-testid="control-center-mfa-required">
        <Alert
          type="error"
          showIcon
          title="Administrator MFA Required"
          description="CWOS Control Center requires verified multi-factor authentication before accessing internal platform operations."
        />
      </div>
    );
  }

  const activeMeta = CONTROL_CENTER_MODULES.find((m) => m.key === activeModule) ?? CONTROL_CENTER_MODULES[0];

  return (
    <Layout style={{ minHeight: '100vh' }} data-testid="cwos-control-center">
      <Layout.Sider width={250} theme="light" style={{ borderRight: '1px solid var(--cw-border-subtle)' }}>
        <div style={{ padding: '16px 16px 12px' }}>
          <Typography.Title level={5} style={{ margin: 0 }}>
            CWOS Control Center
          </Typography.Title>
          <Space size={6} style={{ marginTop: 6 }}>
            <Tag color="blue">{staffRole}</Tag>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {staffEmail}
            </Typography.Text>
          </Space>
        </div>
        <Menu
          mode="inline"
          selectedKeys={[activeModule]}
          onClick={({ key }) => setActiveModule(key as ControlCenterModuleKey)}
          items={CONTROL_CENTER_MODULES.filter((module) => !sections || Boolean(sections[module.key])).map((m) => ({
            key: m.key,
            icon: m.icon,
            label: m.label,
            disabled: !isModuleAllowed(m.key)
          }))}
        />
      </Layout.Sider>
      <Layout.Content style={{ padding: 24 }}>
        <Space orientation="vertical" size="large" style={{ width: '100%' }}>
          <Alert
            type="info"
            showIcon
            title="Customer Privacy Boundary Active"
            description="Control Center exposes operational telemetry only. Customer files, Notes, Minutes, Private Boards, and Chat contents are never accessible here."
          />
          <Typography.Title level={3} style={{ margin: 0 }}>
            {activeMeta.label}
          </Typography.Title>
          {sections ? sections[activeModule] : activeModule === 'overview' && metrics ? (
            <Row gutter={[16, 16]}>
              <Col xs={24} sm={12} md={6}>
                <Card>
                  <Statistic
                    title="Registered Accounts"
                    value={metrics.registeredAccounts ?? 'Unavailable'}
                  />
                </Card>
              </Col>
              <Col xs={24} sm={12} md={6}>
                <Card>
                  <Statistic
                    title="Active Organisations"
                    value={metrics.activeOrganisations ?? 'Unavailable'}
                  />
                </Card>
              </Col>
              <Col xs={24} sm={12} md={6}>
                <Card>
                  <Statistic title="Active Seats" value={metrics.activeSeats ?? 'Unavailable'} />
                </Card>
              </Col>
              <Col xs={24} sm={12} md={6}>
                <Card>
                  <Statistic
                    title="AI Credits Consumed"
                    value={metrics.aiCreditsConsumed ?? 'Unavailable'}
                  />
                </Card>
              </Col>
            </Row>
          ) : (
            <Card>
              <Empty description={`No live operational records loaded for ${activeMeta.label} yet.`} />
            </Card>
          )}
        </Space>
      </Layout.Content>
    </Layout>
  );
};
