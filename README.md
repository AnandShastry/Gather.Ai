# Vakyasmriti — self-hosted meeting intelligence

A Phase 1 implementation with local browser recording, uploads, asynchronous transcription, optional speaker diarization, evidence-linked meeting notes, editable transcripts, action tracking, search and exports. React/TypeScript/Tailwind + FastAPI + Celery/Redis + PostgreSQL/pgvector + faster-whisper + Ollama.

**Verification status:** Source and component tests are available; this is not a production-certified release. The full Docker/model pipeline has not been run in this environment. Read [validation and limitations](docs/VALIDATION.md) before deployment.

## Start
Install and start Docker Engine (Linux) or Docker Desktop (Mac/Windows, Linux containers), then run in this directory:
```sh
docker compose up -d --build
```
Open **http://localhost:8080**. Default email: `admin@localhost`. Retrieve the generated first password:
```sh
docker compose exec api cat /data/secrets/bootstrap-password
```
Change the password in Settings. Model initialization downloads local model weights; workers wait for Ollama model pulls to complete. All inference is intended to run on your own infrastructure, without mandatory paid API keys. Automatic diarization requires separately accepted model terms and the optional worker image; manual speaker labels are the default.

## Record Teams / Google Meet — no attendee bot
Join the meeting in a Chrome or Edge tab, inform participants and obtain consent, then open **Record meeting** in Vakyasmriti. Choose microphone + shared audio, start, and select the meeting tab with its audio enabled. Pause/resume/stop are available. Preview or download the result, then choose **Save and transcribe**. Missing shared audio causes an explicit setup error.

This records audio during the call and transcribes **after** recording stops. It does not join the call, add an attendee, or transcribe in real time. Desktop-app/system-audio capture varies by browser/OS; browser-tab audio is the intended path. Keep the recording tab open; unsaved audio is held in browser memory.

## Guides
- [Mac, Windows, Linux and recording instructions](docs/PLATFORMS.md)
- [Installation, CPU/GPU, offline mode, TLS and backups](docs/INSTALLATION.md)
- [Architecture, feasibility, dependencies and milestone plan](docs/ARCHITECTURE.md)
- [User guide](docs/USER_GUIDE.md)
- [API reference](docs/API.md) and [OpenAPI schema](docs/openapi.json)
- [Database SQL](docs/schema.sql) — generated from Alembic migrations
- [Validation results and remaining checks](docs/VALIDATION.md)
- [Scope and roadmap](docs/ROADMAP.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)

## Repository
```text
backend/
  app/
    main.py                  REST API, SSE, access checks
    models.py                Relational models
    security.py              Password/session authentication
    worker.py                Jobs, recovery and retention
    services/                Media, ASR, diarization, LLM, analytics, exports
  migrations/versions/       Versioned Alembic migrations
  tests/                     API, worker, evidence, media and adapter tests
  Dockerfile                 API / CPU worker / optional diarization targets
  Dockerfile.gpu             NVIDIA transcription worker
frontend/
  src/
    App.tsx                  Workspace and navigation
    components/              Recording, meetings, transcript, actions, settings
    recorder.ts              Local capture/mixing and resource lifecycle
    recorder.test.ts         Recorder lifecycle tests with browser API doubles
  Dockerfile                 Vite build + Nginx
  nginx.conf                 Same-origin API proxy and security headers
fixtures/                    Invented transcript, silence, attributed speech sample
scripts/                     Startup, PostgreSQL integration, deployed smoke check
docs/                        Architecture, installation, usage and verification
.github/workflows/ci.yml      Proposed Linux build/integration pipeline
docker-compose.yml           Default CPU stack
docker-compose.gpu.yml       Optional NVIDIA override
docker-compose.offline.yml   Cached-model offline override
.env.example                 Deployment configuration
```

The application uses local Docker volumes for database, media, models and bootstrap secrets. No external meeting-content provider is enabled. Remote access requires TLS configuration; application deletion does not erase backups or exported files.

## Optional silent desktop recorder

[Vakyasmriti Desktop setup](docs/SILENT_RECORDING.md) adds microphone + system-audio recording on macOS 14.2+ and Windows, using native loopback with playback suppression and no meeting-window picker. Existing browser recording stays available. Muted-output behavior needs device acceptance testing; it is not yet hardware-verified. Save and transcribe uses the existing processing pipeline.

## Interface screenshots

These screenshots use fictional demo data. The recorder image shows the desktop interface with a simulated capability flag; it is not evidence of successful hardware capture.

### Dashboard
![Vakyasmriti dashboard with demo meeting](docs/screenshots/dashboard.png)

### Silent recorder
![Microphone and system-audio recorder setup](docs/screenshots/recorder.png)

### Meeting summary
![Demo meeting summary and action items](docs/screenshots/meeting-summary.png)

### Transcript
![Timestamped demo transcript](docs/screenshots/transcript.png)
