import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // From the root, because pages have deep addresses (/projects/…/work-space). Relative files made a reload there a blank page.
  // The desktop app serves this folder from the root of its own local server.
  base: '/',
  resolve: {
    alias: {
      '@cwos/domain': path.resolve(import.meta.dirname, '../../packages/domain/src/index.ts'),
      '@cwos/api-contracts': path.resolve(import.meta.dirname, '../../packages/api-contracts/src/index.ts'),
      '@cwos/sync-contracts': path.resolve(import.meta.dirname, '../../packages/sync-contracts/src/index.ts'),
      '@cwos/desktop-contracts': path.resolve(import.meta.dirname, '../../packages/desktop-contracts/src/index.ts'),
      '@cwos/ui/tokens.css': path.resolve(import.meta.dirname, '../../packages/ui/src/tokens/tokens.css'),
      '@cwos/ui/chat': path.resolve(import.meta.dirname, '../../packages/ui/src/chat/ChatWorkspace.tsx'),
      '@cwos/ui': path.resolve(import.meta.dirname, '../../packages/ui/src/index.ts')
    }
  },
  server: {
    port: 5173,
    proxy: {
      '/v1': {
        target: process.env.VITE_API_PROXY_TARGET ?? 'http://127.0.0.1:3001',
        changeOrigin: true
      }
    }
  }
});
