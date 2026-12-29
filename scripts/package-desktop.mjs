// Packages the Electron desktop app (T-DESK-01 / Technical §40.6) from the outputs of `npm run build`.
// Bundles main/preload/utility so npm-workspace symlinks never reach the package, then runs electron-builder.
// Usage: npm run build && npm run package:desktop -- [--dir] [--edition=local-demo]
//   Off Windows: CWOS_ELECTRON_DIST=<unpacked electron-vX-win32-x64>; no Wine needed (scripts/nsis-wine-shim)
//   --dir                 unpacked app only, no installer
//   --edition=local-demo  Local Demo Edition: embeds the API, a saved local database and built-in local sign-in
//                         (single computer, not for production). Separate name, app id, data folder and output folder.
//   --edition=populate    Populate CWOS: the Local Demo filled with three studios, for several computers of one network.
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const desktop = path.join(root, 'apps/desktop');
const stage = path.join(desktop, '.package/app');
const webDist = path.join(root, 'apps/web/dist/index.html');

const cliArgs = process.argv.slice(2);
const editionArg = cliArgs.find((a) => a.startsWith('--edition='));
const edition = editionArg ? editionArg.slice('--edition='.length) : 'standard';
if (!['standard', 'local-demo', 'populate'].includes(edition)) throw new Error(`Unknown edition: ${edition}`);
const isDemo = edition === 'local-demo' || edition === 'populate';
const isPopulate = edition === 'populate';
const passthrough = cliArgs.filter((a) => a !== editionArg);

if (!fs.existsSync(webDist)) throw new Error('apps/web/dist is missing: run `npm run build` first.');
if (isDemo && !fs.existsSync(path.join(root, 'apps/api/dist/index.js'))) {
  throw new Error('apps/api/dist is missing: run `npm run build` first.');
}
fs.rmSync(path.join(desktop, '.package'), { recursive: true, force: true });

const common = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], sourcemap: false, logLevel: 'warning' };
// The edition is a build-time constant, so a standard build can never switch on the demo's built-in sign-in.
await build({
  ...common,
  entryPoints: [path.join(desktop, 'main/index.ts')],
  outfile: path.join(stage, 'dist/main/index.js'),
  define: {
    __CWOS_EDITION__: JSON.stringify(edition),
    ...Object.fromEntries([
      'CWOS_GOOGLE_DRIVE_CLIENT_ID', 'CWOS_GOOGLE_DRIVE_CLIENT_SECRET',
      'CWOS_ONEDRIVE_CLIENT_ID', 'CWOS_DROPBOX_CLIENT_ID'
    ].map((key) => [`process.env.${key}`, JSON.stringify(process.env[key]?.trim() ?? '')]))
  }
});
await build({ ...common, entryPoints: [path.join(desktop, 'preload/index.ts')], outfile: path.join(stage, 'dist/preload/index.js') });
await build({ ...common, entryPoints: [path.join(desktop, 'utility/worker-entry.ts')], outfile: path.join(stage, 'dist/utility/worker-entry.js') });

if (isDemo) {
  const serverDir = path.join(stage, 'dist/demo-server');
  // @cwos/api resolves to its tsc output (dist), which keeps the decorator metadata NestJS dependency injection needs.
  await build({
    ...common,
    entryPoints: [path.join(desktop, 'demo-server/index.ts')],
    outfile: path.join(serverDir, 'index.js'),
    // PGlite loads its WebAssembly and extension files from its own folder, so it ships beside the bundle.
    // The rest are optional NestJS integrations that are never installed or used.
    external: [
      'electron',
      '@electric-sql/pglite',
      '@electric-sql/pglite/*',
      '@nestjs/microservices',
      '@nestjs/microservices/*',
      '@nestjs/websockets',
      '@nestjs/websockets/*',
      'class-validator',
      'class-transformer',
      'class-transformer/*'
    ]
  });
  fs.cpSync(path.join(root, 'database/migrations'), path.join(serverDir, 'migrations'), { recursive: true });
  fs.cpSync(
    path.join(root, 'node_modules/@electric-sql/pglite'),
    path.join(serverDir, 'node_modules/@electric-sql/pglite'),
    { recursive: true, filter: (src) => !src.endsWith('.map') && !src.endsWith('.d.ts') && !src.endsWith('.d.cts') }
  );
}

// The installer must carry the Windows Electron. node_modules/electron holds the build for this machine, so on any other
// platform pass the unpacked Windows Electron folder (electron-vX-win32-x64.zip) in CWOS_ELECTRON_DIST.
const electronDist = process.env.CWOS_ELECTRON_DIST ? path.resolve(process.env.CWOS_ELECTRON_DIST) : path.join(root, 'node_modules/electron/dist');
if (!fs.existsSync(path.join(electronDist, 'electron.exe'))) {
  throw new Error(`${electronDist} has no electron.exe. Off Windows, set CWOS_ELECTRON_DIST to the unpacked Windows Electron for this version.`);
}

// Off Windows the installer's uninstaller is collected without Wine (see scripts/nsis-wine-shim), unless a real Wine
// toolset is given in ELECTRON_BUILDER_WINE_TOOLSET_DIR.
const builderEnv = { ...process.env };
if (process.platform !== 'win32' && !builderEnv.ELECTRON_BUILDER_WINE_TOOLSET_DIR) {
  builderEnv.ELECTRON_BUILDER_WINE_TOOLSET_DIR = path.join(root, 'scripts/nsis-wine-shim');
}

const rootPkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const electronVersion = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/electron/package.json'), 'utf8')).version;
const productName = isPopulate
  ? 'Populate CWOS'
  : isDemo
    ? 'Creative Work OS Local Demo'
    : 'Creative Work OS';
fs.writeFileSync(
  path.join(stage, 'package.json'),
  JSON.stringify(
    {
      name: isPopulate ? 'populate-cwos' : isDemo ? 'creative-work-os-local-demo' : 'creative-work-os',
      productName,
      version: rootPkg.version,
      description: isPopulate
        ? 'Populate CWOS: three studios with made-up people and work, for several computers of one network'
        : isDemo
          ? 'Creative Work OS Local Demo (single computer, not for production)'
          : 'Creative Work OS desktop',
      author: 'Creative Work OS',
      main: 'dist/main/index.js'
    },
    null,
    2
  )
);

const args = [
  path.join(root, 'node_modules/electron-builder/cli.js'),
  '--win',
  '--x64',
  '--projectDir', desktop,
  '--config', path.join(
    desktop,
    isPopulate
      ? 'packaging/electron-builder.populate.yml'
      : isDemo
        ? 'packaging/electron-builder.local-demo.yml'
        : 'packaging/electron-builder.yml'
  ),
  `-c.electronVersion=${electronVersion}`,
  `-c.electronDist=${electronDist}`,
  '--publish', 'never',
  ...passthrough
];
const res = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env: builderEnv });
process.exit(res.status ?? 1);
