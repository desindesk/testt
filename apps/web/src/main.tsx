import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/inter';
import '@cwos/ui/tokens.css';
import { DesignSystemProvider, applyAppearanceTheme, type AppearanceMode } from '@cwos/ui';
import { App } from './App';

// Synchronously apply persisted appearance preference before first React paint to prevent theme flash
try {
  const saved = localStorage.getItem('cwos-appearance-preference');
  if (saved === 'light' || saved === 'dark' || saved === 'system') {
    applyAppearanceTheme(saved as AppearanceMode);
  }
} catch {
  // Ignore unavailable storage
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DesignSystemProvider allowDevOverrides={false}>
      <App />
    </DesignSystemProvider>
  </React.StrictMode>
);
