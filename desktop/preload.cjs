'use strict';
const {contextBridge, ipcRenderer} = require('electron');
// No general-purpose IPC, file access, credentials, or shell APIs exposed to the page.
const supported = process.argv.includes('--gather-system-audio=1');
contextBridge.exposeInMainWorld('gatherDesktop', Object.freeze({
  systemAudio: supported,
  platform: process.platform,
  captureState: state => {
    if (['idle','acquiring','recording','paused','stopped'].includes(state)) ipcRenderer.send('gather:capture-state', state);
  },
}));
