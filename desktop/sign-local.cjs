'use strict';
// Development signing only: no Developer ID notarization.
// Ad-hoc signatures have no Team ID, so hardened runtime library validation cannot be used.
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {signAsync} = require('@electron/osx-sign');
if (process.platform !== 'darwin') throw new Error('Local signing requires macOS');
signAsync({
  app: path.resolve('dist', process.arch === 'arm64' ? 'mac-arm64' : 'mac', 'Vakyasmriti Desktop.app'),
  identity: '-', identityValidation: false, platform: 'darwin',
  preAutoEntitlements: false, preEmbedProvisioningProfile: false,
  optionsForFile: () => ({entitlements: path.resolve('entitlements.mac.plist'), hardenedRuntime: false}),
}).then(() => {
  const app = path.resolve('dist', process.arch === 'arm64' ? 'mac-arm64' : 'mac', 'Vakyasmriti Desktop.app');
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], {stdio: 'inherit'});
  execFileSync(path.join(app, 'Contents/MacOS/Vakyasmriti Desktop'), ['-e', 'console.log("Electron runtime loaded:", process.versions.electron)'], {env: {...process.env, ELECTRON_RUN_AS_NODE: '1'}, stdio: 'inherit', timeout: 30000});
}).catch(error => { console.error(error); process.exitCode = 1; });
