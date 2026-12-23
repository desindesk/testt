// The API for `npm run dev:web` with built-in local sign-in, so no Auth0 keys are needed. Data stays in tmp-data/dev-api.
import path from 'node:path';
import { startLocalDemoServer } from '../apps/desktop/demo-server/index';

startLocalDemoServer(path.resolve('tmp-data/dev-api'), { port: 3001 }).then(
  () => console.info('[dev-api] ready on http://127.0.0.1:3001'),
  (cause) => {
    console.error('[dev-api] failed to start:', cause);
    process.exit(1);
  }
);
