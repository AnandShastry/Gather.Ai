'use strict';
const {allowedCapture, trustedFrame} = require('./policy.cjs');
function createCaptureHandler({contents, window, origin, supportsAudio, desktopCapturer, dialog}) {
  let capturePending = false;
  return async (request, callback) => {
    if (!allowedCapture(request, contents.mainFrame, origin) || capturePending) { callback(null); return; }
    capturePending = true;
    try {
      const silent = request.preferredDisplaySurface === 'monitor';
      if (silent && !supportsAudio) { callback(null); return; }
      if (silent) {
        const consent = await dialog.showMessageBox(window, {
          type:'question', title:'Start silent recording?',
          message:'Record your microphone and system audio?',
          detail:'Meeting voices are captured directly, not through your speakers. The system mix may include other apps and notifications. Only audio is saved. Confirm that participants have consented. OS microphone/system-audio permissions still apply.',
          buttons:['Cancel','Start recording'], defaultId:0, cancelId:0, noLink:true,
        });
        if (consent.response !== 1 || !trustedFrame(request.frame, contents.mainFrame, origin)) { callback(null); return; }
      }
      const sources = await desktopCapturer.getSources({types: silent ? ['screen'] : ['screen','window'], thumbnailSize:{width:0,height:0}, fetchWindowIcons:false});
      if (!sources.length || !trustedFrame(request.frame, contents.mainFrame, origin)) { callback(null); return; }
      let source = sources[0];
      if (!silent) {
        // Existing browser modes still have explicit source selection inside the companion.
        // External browser tabs remain selectable through the original browser application.
        const choices = sources.slice(0, 12);
        const selection = await dialog.showMessageBox(window, {
          type:'question', title:'Choose a capture source',
          message:'Select a screen or window. System audio may include other applications.',
          buttons:['Cancel', ...choices.map(s => s.name)], defaultId:0, cancelId:0, noLink:true,
        });
        if (!selection.response || !trustedFrame(request.frame, contents.mainFrame, origin)) { callback(null); return; }
        source = choices[selection.response - 1];
      }
      // Chromium's loopback-with-mute captures the mix while suppressing local playback.
      // A low-rate screen track is required by getDisplayMedia; renderer records audio only.
      callback({video:source, audio:silent ? 'loopbackWithMute' : 'loopback'});
    } catch {
      callback(null);
    } finally {
      capturePending = false;
    }
  };
}
module.exports = {createCaptureHandler};
