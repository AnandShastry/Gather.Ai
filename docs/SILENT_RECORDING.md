# Silent desktop recording

The optional Vakyasmriti Desktop companion adds **Silent recording — microphone + system audio**. Existing browser recording and file upload remain available. It captures the system audio mix directly together with your microphone; it does not rely on meeting voices coming out of your speakers. No attendee bot or meeting-window selection is required. Recording starts explicitly, with participant consent and OS permissions, and has a visible status.

## Run

Start/update the Vakyasmriti server from the repository root:

```sh
docker compose up -d --build
```

With Node.js 22 installed, on macOS 14.2+ or Windows:

```sh
cd desktop
npm ci
npm start
```

The companion opens http://localhost:8080. Sign in with your existing Vakyasmriti account. For a different server, set `VAKYASMRITI_SERVER_URL` to its HTTPS origin before starting (PowerShell: `$env:VAKYASMRITI_SERVER_URL = 'https://vakyasmriti.example.com'`; shell: `export VAKYASMRITI_SERVER_URL=https://vakyasmriti.example.com`). Paths, credentials and insecure remote HTTP are rejected.

1. Join Teams or Meet normally. Keep meeting/tab audio enabled and the recording microphone available. Laptop speaker volume can remain muted; muting the meeting application itself removes the audio to be captured.
2. In Vakyasmriti Desktop choose Record meeting → Silent recording — microphone + system audio, acknowledge participant consent and Start recording. Confirm the native recording prompt and grant requested OS microphone/audio/screen permissions. No meeting-window picker is shown.
3. Speak and have another participant speak. Check both input meters. A warning appears after 15 seconds without detected system-audio signal; signal detection is not proof of intelligible speech.
4. Stop, listen to both voices, then Save and transcribe. The existing background transcription pipeline processes the saved recording; live transcription is not included.

The companion requests Electron's `loopbackWithMute` capture. Hardware/driver and OS behavior must be verified with the acceptance check below; muted-output capture has not been tested on real Mac/Windows devices in this implementation session. Safari cannot provide this native companion feature.

Only audio is persisted. The capture API also requires a low-rate screen track, which is not included in the recording. System audio includes other applications and notifications, not just the meeting. Pause stops adding recorded audio but retains capture streams, so playback suppression may remain until Stop. The app does not change your stored speaker-volume setting. Keep it open until the recording is saved; unsaved chunks are held in memory.

## Build installers

On a Mac: `npm run dist:mac`. On Windows: `npm run dist:win`. Artifacts go to `desktop/dist`. Configure signing/notarization credentials for distribution. Mac packages use an ad-hoc development signature and are not notarized; Windows packages are unsigned. Both platform packages are built in hosted CI. Downloaded Mac apps may still be blocked by Gatekeeper. Linux silent capture is disabled.

## Required device acceptance

On each target OS/output device, run a consented call with headphones disconnected and laptop speakers muted. Record your voice and a remote participant separately, pause/resume, stop, and listen to the saved recording. Confirm both voices and transcription. Repeat with headphones and after an output-device change. Test denied permissions, a stopped meeting source and closing during an unsaved recording. Do not count a microphone-only recording as success. If the system meter remains silent, stop and inspect OS capture permissions and meeting audio; the app rejects missing/ended system-audio tracks instead of silently falling back to microphone only.

References: [Electron capture support](https://www.electronjs.org/docs/latest/api/desktop-capturer), [Electron session capture handler](https://www.electronjs.org/docs/latest/api/session#sessetdisplaymediarequesthandlerhandler-opts).

## Local macOS development signature

If the unsigned release download is rejected by macOS, build from the local checkout using `npm run pack:local:mac` in `desktop`. This signs the local app ad hoc, verifies its nested code signatures, and checks that the Electron runtime loads. This development build omits hardened runtime because ad-hoc signatures have no Developer Team ID; production builds retain hardened runtime and require Developer ID signing. It does not provide Apple Developer ID signing or notarization and does not bypass Gatekeeper on downloaded apps. The app is in `desktop/dist/mac-arm64/Vakyasmriti Desktop.app` on Apple Silicon.

## Upgrading to Vakyasmriti

The Compose project storage namespace remains `gather` to reuse existing databases, models, recordings and credentials. Do not delete or rename volumes. The desktop companion reuses an existing Gather Desktop profile when present; `GATHER_SERVER_URL` remains an upgrade alias for `VAKYASMRITI_SERVER_URL`. The visible product and new installers are named Vakyasmriti.
