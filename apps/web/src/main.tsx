import React from 'react';
import ReactDOM from 'react-dom/client';
import '@cwos/ui/tokens.css';
import { AboutCards, DesignSystemProvider, applyAppearanceTheme, type AppearanceMode } from '@cwos/ui';
import { App } from './App';
import { ServerConnection } from './ServerConnection';
import type { CreativeWorkDesktopApi } from '@cwos/desktop-contracts';

// Synchronously apply persisted appearance preference before first React paint to prevent theme flash
try {
  const saved = localStorage.getItem('cwos-appearance-preference');
  if (saved === 'light' || saved === 'dark' || saved === 'system') {
    applyAppearanceTheme(saved as AppearanceMode);
  }
} catch {
  // Ignore unavailable storage
}

const desktop = (window as Window & { creativeWorkDesktop?: CreativeWorkDesktopApi }).creativeWorkDesktop;
const showConnection = desktop && new URLSearchParams(window.location.search).has('server-connection');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DesignSystemProvider>
      {showConnection ? <ServerConnection desktop={desktop} /> : <App />}
      <AboutCards />
    </DesignSystemProvider>
  </React.StrictMode>
);
