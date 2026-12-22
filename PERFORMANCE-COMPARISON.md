# Performance Comparison (Ant Design 6.7.2 → 6.7.4)
- Production Web Build (`npm.cmd run build --workspace=apps/web`, Vite 8.4.1):
  - `antd@6.7.2` baseline: `dist/assets/index-*.js` 1,852.50 kB (gzip 517.39 kB), CSS 46.88 kB (gzip 8.53 kB)
  - `antd@6.7.4` with Adaptive Home, Persistent Companion, Connections & Storage, Flexible Workspace Table & Floating AI: `dist/assets/index-*.js` 1,910.48 kB (gzip 534.98 kB), CSS 50.21 kB (gzip 8.97 kB), built in 2.76s
- Live runtime FPS / memory profiling: **NOT RUN**.
