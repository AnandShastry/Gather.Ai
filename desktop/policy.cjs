'use strict';

function serverURL(value = 'http://localhost:8080') {
  const url = new URL(value);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' && loopback))) {
    throw new Error('VAKYASMRITI_SERVER_URL must be a localhost HTTP origin or an HTTPS origin, without credentials, path or query.');
  }
  return url.origin;
}
function sameOrigin(value, origin) {
  try { return new URL(value).origin === origin; } catch { return false; }
}
function supportedSystemAudio(platform, release) {
  if (platform === 'win32') return true;
  if (platform !== 'darwin') return false;
  const [major, minor] = release.split('.').map(Number);
  // Darwin 23.2 corresponds to macOS 14.2: CoreAudio Tap API minimum.
  return major > 23 || (major === 23 && minor >= 2);
}
function trustedFrame(frame, mainFrame, origin) {
  return !!frame && frame === mainFrame && sameOrigin(frame.url, origin);
}
function allowedCapture(request, mainFrame, origin) {
  return trustedFrame(request.frame, mainFrame, origin) &&
    sameOrigin(request.securityOrigin, origin) && request.userGesture === true &&
    request.audioRequested === true;
}
function allowedMedia(permission, details = {}) {
  if (permission === 'display-capture') return true; // Source/gesture/consent validated by the display handler.
  if (permission !== 'media') return false;
  // Microphone only. Camera, notifications, geolocation, USB, etc. are never granted here.
  if (details.mediaTypes) return details.mediaTypes.length > 0 && details.mediaTypes.every(t => t === 'audio');
  return details.mediaType === 'audio';
}
module.exports = {serverURL, sameOrigin, supportedSystemAudio, trustedFrame, allowedCapture, allowedMedia};
