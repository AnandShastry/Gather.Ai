# Validation report — 27 November 2026

## Passed in this session

| Check | Result and scope |
|---|---|
| Backend automated suite | **25 passed**. FastAPI TestClient + SQLite and controlled Redis/model doubles. Three tests execute real FFmpeg/FFprobe against the included speech fixture. |
| Recorder automated suite | **11 passed**. Vitest with browser API doubles: audio-only mixing output, pause accounting, missing shared audio, denied microphone, source termination, pending-permission cleanup and disposal. These are not hardware recording tests. |
| Frontend typecheck/build | TypeScript and Vite production build passed after recording integration and component separation. |
| Compose validation | Default CPU, NVIDIA override and offline override all passed `docker compose ... config -q`. This validates configuration, not image builds or execution. |
| Database migration SQL | Alembic offline PostgreSQL SQL generation passed through revisions 001 and 002. Live PostgreSQL migration not run. |
| OpenAPI | Generated successfully from the FastAPI application; committed in docs/openapi.json. |
| Real local ASR | faster-whisper 1.2.1, CPU int8, tiny multilingual model on the included 11-second JFK fixture: detected English, produced a timestamped segment with the expected “ask not” sentence. No model doubles in this smoke check. |
| Real audio preprocessing | FFmpeg normalized the WAV fixture to mono 16 kHz; excessive duration rejected; a playlist disguised as WAV rejected. Local FFprobe build supported WAV only; production image uses distribution FFmpeg for the full supported format set. |
| Live API + Redis | Local API health and browser sign-in exercised using a real locally compiled Redis server and disposable SQLite data. |
| Browser UI | Sign-in, dashboard, transcript filtering/editing, stale-note notice, action completion and light/dark appearance inspected. Recording setup screen and disabled start button before consent inspected. No microphone/screen permissions granted and no real user meeting recorded. |
| Multi-architecture images | Docker registry manifests for pgvector/pgvector:pg16 and ollama/ollama:0.11.10 include Linux AMD64 and ARM64. This does not verify all optional Python wheels or Docker Desktop execution. |

The backend suite emits one upstream Starlette/AnyIO deprecation warning; it does not fail tests. Frontend tests use API doubles and do not prove that an OS/browser exposes meeting audio.

## Not verified / blocked

- **Full Docker deployment:** Docker CLI is present, but its daemon is unavailable. `docker compose up -d --build` was attempted and failed with “Cannot connect to the Docker daemon.” Docker Desktop could not be launched from the installed path. No container build or healthy live Compose deployment is claimed.
- **Actual LLM summarization:** The Ollama protocol adapter, evidence validator and batching are tested. A native Ollama 0.11.10 launch crashed during macOS GPU discovery, so no real LLM extraction pass is claimed.
- **Automatic diarization:** Optional pyannote image/adapter not built or run. The community model requires accepted access conditions and a token/cached local weights.
- **PostgreSQL/pgvector execution:** Offline schema generated; live migrations, vector distance, transactional row locks and cascades need the supplied PostgreSQL check.
- **End-to-end recording/transcription:** Real Teams/Meet capture, simultaneous local/remote voice, browser prompts and screen-audio capabilities need testing on each target Mac/Windows browser. No system-audio capability is assumed.
- **Windows/NVIDIA/offline deployment:** Configured/documented, not run on those systems.
- **Accuracy/performance:** Hindi/Indian English, overlapping speech, long recordings, concurrent users and memory/disk throughput are not benchmarked. Generated evidence linkage does not prove semantic accuracy; human review is required.
- **Document rendering:** Export endpoints and file bytes tested; full visual QA and Hindi font shaping for PDF not completed.
- **CI:** Workflow supplied but not executed on a hosted runner.

## Reproduce automated checks
```sh
python3.11 -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements-test.txt
# Install FFmpeg/FFprobe for your platform; the three media tests skip without them.
(cd backend && pytest -q)
(cd frontend && npm ci && npm test && npm run build)
docker compose config -q
docker compose -f docker-compose.yml -f docker-compose.gpu.yml config -q
docker compose -f docker-compose.yml -f docker-compose.offline.yml config -q
```
On Windows, activate `.venv\Scripts\Activate.ps1` or invoke `.venv\Scripts\python.exe` directly. The core application does not require a host Python/Node installation when using Docker.

## PostgreSQL integration
Against an **empty, disposable** PostgreSQL database with pgvector available:
```sh
export DATABASE_URL='postgresql+psycopg://meeting:password@localhost:5432/meeting'
cd backend
alembic upgrade head
PYTHONPATH=. python ../scripts/postgres_check.py
```
The script checks extension/schema availability, cosine distance, a row-lock query and cascading deletion, and rolls back its test rows. It is supplied, not reported as passed here. The CI workflow wires this check to a PostgreSQL service.

## Full pipeline acceptance
After Docker is running and model downloads finish:
```sh
python scripts/smoke.py --recording fixtures/jfk.wav --consent --delete-after
```
This prompts for the password without embedding it in command arguments, uploads the sample, waits for a real job, validates basic output/evidence references and downloads all eight export formats. Use a longer consented multi-speaker meeting for diarization/summary quality evaluation. The JFK sample has no meeting action items; empty action/decision lists are expected to be valid.

For browser capture, follow PLATFORMS.md, verify both input meters, record both speakers and a pause/resume sequence, stop, listen and save. Verify transcript timestamps seek correctly after processing. Test denied permission and missing shared audio. Retest on Mac Chrome/Edge and Windows Chrome/Edge independently.

## Release limits
This is production-oriented source, not a production-certified deployment. Direct Python dependencies are pinned; transitive Python dependencies and container image digests are not fully locked. Frontend dependencies have a package lock. Perform dependency review and deployment-specific TLS, secrets, monitoring, backup/restore and capacity checks before production rollout. Optional external AI providers, attendance bots, real-time transcription and conversational RAG are not implemented in this Phase 1 release.

## Desktop addition

10 native policy/capture tests passed with Electron API doubles. Frontend production build and all 25 backend / 11 recorder tests passed. Mac ARM64 development app packaging completed; this is not a hardware capture test. Real muted-output capture and Windows packaging remain unverified. Follow SILENT_RECORDING.md before relying on the new mode.
