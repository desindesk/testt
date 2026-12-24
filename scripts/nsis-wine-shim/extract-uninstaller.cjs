// Packaging the NSIS installer off Windows: electron-builder first compiles an installer stub whose only job is to
// write the uninstaller, then runs that stub under Wine to collect it. Where Wine cannot run (containers, CI), this
// stand-in collects the uninstaller with electron-builder's own UninstallerReader instead, the same code it uses on
// macOS, which reads the uninstaller out of the stub without running anything.
// It accepts exactly that one call and fails for anything else, so it can never pretend another Windows program ran.
'use strict';
const path = require('node:path');
const fs = require('node:fs');

const [target, ...rest] = process.argv.slice(2);
if (!target || rest.length > 0 || !/\.exe$/i.test(target) || !fs.existsSync(target)) {
  console.error(`nsis-wine-shim: only "wine <installer-stub.exe>" is supported, got: ${process.argv.slice(2).join(' ')}`);
  process.exit(2);
}
// Must match NsisTarget: path.join(outDir, `${path.basename(installerPath, "exe")}__uninstaller.exe`).
const uninstallerPath = path.join(path.dirname(target), `${path.basename(target, 'exe')}__uninstaller.exe`);
const root = path.resolve(__dirname, '../..');
const { UninstallerReader } = require(require.resolve('app-builder-lib/out/targets/nsis/nsisUtil', { paths: [root] }));
UninstallerReader.exec(target, uninstallerPath).then(
  () => {
    if (!fs.existsSync(uninstallerPath) || fs.statSync(uninstallerPath).size === 0) {
      console.error(`nsis-wine-shim: no uninstaller was written to ${uninstallerPath}`);
      process.exit(1);
    }
    console.log(`nsis-wine-shim: uninstaller extracted to ${uninstallerPath} (${fs.statSync(uninstallerPath).size} bytes)`);
  },
  (error) => {
    console.error(`nsis-wine-shim: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
);
