# macOS, Windows and Linux

Vakyasmriti uses the same Linux containers on all three host platforms. Its web interface runs in your browser; an optional native desktop recording companion is also available, without a meeting attendee bot. See [Silent desktop recording](SILENT_RECORDING.md) for microphone plus system audio without a window picker. Local browser audio recording is included in Phase 1. The default deployment uses CPU inference.

| Host | Installation | Acceleration and validation |
|---|---|---|
| Apple Silicon Mac | Docker Desktop for Apple Silicon | CPU inside containers. ARM64 manifests verified for pgvector and Ollama; frontend/API/CPU ASR tested natively on this Mac, but full Docker stack not run. |
| Intel Mac | Docker Desktop for Intel | CPU inside containers. Full deployment not tested here. |
| Windows x64 | Docker Desktop, WSL 2 backend, Linux containers | CPU default; optional NVIDIA GPU override requires compatible drivers and WSL GPU support. Windows execution not tested here. |
| Windows ARM | Docker Desktop availability/support varies | Not a validated target; do not assume optional Python/diarization wheels work. |
| Linux x64/ARM64 | Docker Engine + Compose v2 | CPU default. NVIDIA override for compatible Linux x64 hardware. Full deployment not tested here. |

## Mac
1. Install the correct edition of [Docker Desktop for Mac](https://docs.docker.com/desktop/setup/install/mac-install/) and launch it. Wait until its engine is running.
2. Extract the repository and open Terminal in its `meeting-intelligence` folder.
3. Run:
   ```sh
   docker info
   docker compose up -d --build
   ```
   Alternatively: `sh scripts/start.sh`.
4. Open http://localhost:8080 in Chrome or Edge. Retrieve your first password with:
   ```sh
   docker compose exec api cat /data/secrets/bootstrap-password
   ```
5. Sign in as `admin@localhost` and change your password in Settings.

Allocate enough Docker Desktop memory/disk for the chosen local models. Start with at least 8 GB available to Docker and a small model; 16 GB or more host RAM is a practical starting point rather than a guaranteed capacity threshold. Increase resources if models are killed or builds run out of memory. Docker containers do not provide Apple Metal acceleration. Native host Ollama could be integrated separately for Metal, but that connection is not configured or verified in this release.

## Windows
1. Install/update [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/) using its **WSL 2 backend** and **Linux containers**. Enable virtualization/WSL as required by the installer and restart if requested.
2. Extract the repository. Open PowerShell or Windows Terminal in the `meeting-intelligence` folder.
3. Run the same commands:
   ```powershell
   docker info
   docker compose up -d --build
   docker compose exec api cat /data/secrets/bootstrap-password
   ```
   The PowerShell helper `scripts/start.ps1` is optional; use the direct commands if your execution policy does not permit scripts. No policy change is necessary.
4. Open http://localhost:8080 and sign in as above.

For optional NVIDIA support, follow [Docker Desktop GPU prerequisites](https://docs.docker.com/desktop/features/gpu/), then run:
```powershell
docker compose -f docker-compose.yml -f docker-compose.gpu.yml up -d --build
```
This configuration is not validated on a Windows GPU here. CPU mode is the baseline. Do not use the NVIDIA override on a Mac.

## Recording Teams / Meet on either platform
1. Join the call normally in a **Chrome or Edge browser tab**. Do not invite Vakyasmriti as an attendee.
2. Tell participants that you are recording and obtain required consent.
3. In Vakyasmriti, open **Record meeting**, name it, choose **My microphone + meeting tab / shared audio**, and check the consent box.
4. Click **Start recording**. In the browser picker, select the meeting tab and enable **Share tab audio** (wording varies). Grant microphone access. If the selected source has no audio track, Vakyasmriti rejects the setup and explains how to retry.
5. Watch both input meters while you and someone else speak. Use Pause/Resume as needed. Stopping screen/tab sharing also stops and retains the partial recording.
6. Click **Stop recording**, listen to the result, optionally **Download audio**, then **Save and transcribe**.

Browser screen-capture APIs require a screen/video selection even though Vakyasmriti saves only the mixed audio. Teams **desktop app** audio and whole-system audio depend on browser/OS support; they are not guaranteed. Use Teams/Meet in a browser tab when available. A microphone-only recording may omit remote speakers; shared-audio-only may omit your voice. Recording does not post a notice inside Teams/Meet: you must inform participants yourself.

Capture requires localhost or HTTPS. Keep Vakyasmriti open and the computer awake; chunks remain in browser memory until saved/downloaded. Crashes/reloads can lose unsaved audio. Live transcription while speaking is still Phase 2. Browser permissions and real multi-party audio capture have not been tested with the user's devices.

API references: [getDisplayMedia limitations](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia), [Chrome sharing controls](https://developer.chrome.com/docs/web-platform/screen-sharing-controls), [MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder).
