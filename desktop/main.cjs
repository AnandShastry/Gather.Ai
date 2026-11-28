'use strict';
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const {app, BrowserWindow, desktopCapturer, dialog, ipcMain, powerSaveBlocker, session} = require('electron');
const {serverURL, sameOrigin, supportedSystemAudio, trustedFrame, allowedMedia} = require('./policy.cjs');

const {createCaptureHandler} = require('./capture.cjs');

const origin = serverURL(process.env.VAKYASMRITI_SERVER_URL || process.env.GATHER_SERVER_URL);
const supportsAudio = supportedSystemAudio(process.platform, os.release());
let window, blocker;
function releasePowerBlocker() {
  if (blocker !== undefined && powerSaveBlocker.isStarted(blocker)) powerSaveBlocker.stop(blocker);
  blocker = undefined;
}
// Reuse the previous local profile when upgrading; do not discard saved sign-in state.
const legacyProfile = path.join(app.getPath('appData'), 'Gather Desktop');
const useLegacyProfile = fs.existsSync(legacyProfile);
if (useLegacyProfile) app.setPath('userData', legacyProfile);
app.setName('Vakyasmriti Desktop');
app.whenReady().then(() => {
  // Dedicated persistent cookie jar; separate from unrelated browsers/app webviews.
  const ses = session.fromPartition(useLegacyProfile ? 'persist:gather' : 'persist:vakyasmriti');
  window = new BrowserWindow({
    title: 'Vakyasmriti Desktop', width: 1280, height: 860, minWidth: 760, minHeight: 600,
    webPreferences: {
      session: ses, preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      webSecurity: true, backgroundThrottling: false,
      additionalArguments: [`--vakyasmriti-system-audio=${supportsAudio ? '1' : '0'}`],
    },
  });
  const contents = window.webContents;
  contents.setWindowOpenHandler(() => ({action:'deny'}));
  contents.on('will-navigate', (event, url) => { if (!sameOrigin(url, origin)) event.preventDefault(); });
  contents.on('will-redirect', (event, url) => { if (!sameOrigin(url, origin)) event.preventDefault(); });
  contents.on('will-attach-webview', event => event.preventDefault());
  contents.on('page-title-updated', event => event.preventDefault());
  contents.on('render-process-gone', releasePowerBlocker);
  contents.on('did-start-navigation', (_event, _url, _inPlace, isMainFrame) => { if (isMainFrame) releasePowerBlocker(); });
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    callback(webContents === contents && details.isMainFrame === true &&
      sameOrigin(details.requestingUrl, origin) && allowedMedia(permission, details));
  });
  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    return webContents === contents && details.isMainFrame === true && sameOrigin(requestingOrigin, origin) && allowedMedia(permission, details);
  });
  ses.setDisplayMediaRequestHandler(createCaptureHandler({contents, window, origin, supportsAudio, desktopCapturer, dialog}), {useSystemPicker:false});
  ipcMain.on('vakyasmriti:capture-state', (event, state) => {
    if (event.sender !== contents || !trustedFrame(event.senderFrame, contents.mainFrame, origin)) return;
    if (!['idle','acquiring','recording','paused','stopped'].includes(state)) return;
    const active = ['acquiring','recording','paused'].includes(state);
    window.setTitle(active ? `Vakyasmriti Desktop — ${state.toUpperCase()}` : 'Vakyasmriti Desktop');
    if (active && blocker === undefined) blocker = powerSaveBlocker.start('prevent-app-suspension');
    if (!active) releasePowerBlocker();
  });
  window.on('closed', () => { releasePowerBlocker(); window = null; });
  contents.on('will-prevent-unload', async event => {
    const answer = await dialog.showMessageBox(window, {
      type:'warning', message:'Discard the unsaved recording and close?', buttons:['Keep recording open','Discard and close'], defaultId:0, cancelId:0,
    });
    // Destroy only this window after explicit approval; this releases its capture streams.
    if (answer.response === 1 && window) window.destroy();
  });
  window.loadURL(origin).catch(() => dialog.showMessageBox(window, {
    type:'error', title:'Vakyasmriti server unavailable', message:`Cannot open ${origin}`,
    detail:'Start the Vakyasmriti Docker services, then relaunch Vakyasmriti Desktop. The companion does not replace the local server.',
  }));
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', releasePowerBlocker);
