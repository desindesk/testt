import React from 'react';
import { ConfigProvider, theme } from 'antd';
import { buildAntdCssVariables } from '../../design-system/antdTokenBridge.js';
import { AUTH_BLUE, AUTH_THEME } from '../../design-system/colorFoundation.js';
import { StatusPill } from '../../components/InputsAndPills';

// Nothing of the workspace's own theme comes in, or its dark text would stand on this dark card.
const config = { ...AUTH_THEME, algorithm: theme.darkAlgorithm, inherit: false };
const variables = { ...buildAntdCssVariables(theme.getDesignToken(config), true), '--cw-auth-blue': AUTH_BLUE } as React.CSSProperties;

/**
 * The one card of everything before the workspace: signing in and up, a code, a new password, the studio's name.
 * It is dark whatever appearance the person chose for the workspace (owner, 2026-12-25), and shows nothing of any Organisation.
 */
export const AuthCard: React.FC<{ isOffline?: boolean; children: React.ReactNode }> = ({ isOffline, children }) => (
  <ConfigProvider theme={config}>
    <div className="cw-auth" style={variables}>
      <main aria-label="Creative Work OS Entry" className="cw-auth-card">
        <div className="cw-auth-brand">
          <span>Creative Work OS</span>
          {isOffline ? <StatusPill tone="warning"><span data-testid="prehome-offline-badge">Offline</span></StatusPill> : null}
        </div>
        {children}
      </main>
    </div>
  </ConfigProvider>
);
