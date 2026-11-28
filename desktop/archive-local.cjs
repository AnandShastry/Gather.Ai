'use strict';
const {execFileSync} = require('node:child_process');
const path = require('node:path');
const {version} = require('./package.json');
if (process.platform !== 'darwin') throw new Error('Build Mac packages on macOS');
const app = path.resolve('dist', process.arch === 'arm64' ? 'mac-arm64' : 'mac', 'Vakyasmriti Desktop.app');
const archive = path.resolve('dist', `Vakyasmriti-Desktop-${version}-${process.arch}-mac.zip`);
execFileSync('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', app, archive], {stdio:'inherit'});
console.log(archive);
