# Architecture and feasibility

## Scope
Phase 1 is a self-hosted, single-organization application with isolated user-owned meetings and administrator support. The browser records microphone/shared audio or uploads recordings; CPU workers preprocess, transcribe, optionally diarize, summarize, and index them. Phase 2 streaming transcription, historical chat, and requirement tracking are not represented as finished features. Phase 3 integrations are design contracts only.

## Components and data flow
```mermaid
flowchart LR
  Browser[React browser] --> Web[Nginx :8080]
  Web --> API[FastAPI /api]
  API --> PG[(PostgreSQL + pgvector)]
  API --> Media[(Local media volume)]
  API --> Redis[(Redis)]
  Redis --> Worker[Celery worker]
  Worker --> FFmpeg[FFmpeg preprocessing]
  FFmpeg --> Whisper[faster-whisper]
  Whisper --> Diarization[Optional local pyannote]
  Diarization --> Ollama[Local Ollama]
  Worker --> PG
  Worker --> Media
```
The API reports persisted job progress over authenticated SSE. The database stores an outbox-equivalent queued state: a periodic recovery task re-dispatches queued and expired jobs. Workers take a database row lock and use a lease to prevent concurrent processing. Processing replaces derived content transactionally. Deleting a meeting marks it deleted first; an active worker checks the tombstone before publishing results. A periodic janitor removes tombstoned media after worker leases expire.

## Dependencies and decisions
- Python 3.11, FastAPI, SQLAlchemy 2, Alembic, psycopg 3; PostgreSQL 16 with pgvector. Schema managed by Alembic before API starts.
- React 19, TypeScript, Vite, Tailwind CSS 4. Same-origin Nginx proxy; no browser-stored access tokens.
- Celery 5 + Redis 7; late acknowledgements, bounded retries, single-job worker by default to bound model memory.
- faster-whisper 1.2.1, CPU int8 by default; FFmpeg normalizes to mono 16 kHz WAV. Whisper automatically detects language (Hindi and English supported; accent accuracy requires representative evaluation).
- Ollama local HTTP API, JSON-schema constrained extraction, short transcript batches. Evidence quotes and segment IDs validated server-side. This reduces fabrication but cannot prove semantic correctness; summaries require human review.
- pyannote.audio 4 optional image: community-1 requires accepted Hugging Face model terms and a read token for initial download. Local models can be mounted for offline use. No audio is sent to Hugging Face. Manual speaker mode is explicit and does not pretend to identify voices.
- Local Ollama embeddings stored as variable-dimension pgvector vectors, with model identity on each row. Exact cosine scan for Phase 1 avoids mismatched fixed dimensions. Keyword search works without embeddings.
- PDF/DOCX exports use ReportLab and python-docx. DejaVu fonts cover Latin; Hindi PDF rendering/shaping needs review and an appropriate font. TXT, SRT, VTT, JSON, Markdown and CSV preserve Unicode.

## Feasibility and operational limits
CPU-only execution is practical for asynchronous jobs; throughput varies considerably with recording length, model, and hardware. Plan for 8–16 GB RAM for small transcription + small LLM models, and additional disk for model caches and recordings; benchmark your workload. No real-time performance claim. GPU requires NVIDIA Linux drivers, Container Toolkit, CUDA/cuDNN-compatible CTranslate2 image; GPU override applies to transcription and Ollama. Docker Desktop on Apple Silicon cannot expose an NVIDIA GPU.

Browser recording is included in Phase 1 following the updated requirement. It depends on browser/OS capture permissions and system-audio support; mixed audio is held in browser memory until uploaded or downloaded. Screen selection is required by getDisplayMedia, but no video is recorded. Missing requested audio rejects capture setup. Pause/resume excludes paused time. Automatic stop on revoked sharing retains partial audio. Real-time transcription remains Phase 2. Meeting bots need platform-specific authorization and consent. No emotion, personality, or employee performance inference.

## Security boundaries
Random bootstrap administrator password is generated on first startup and written to a local Docker secret volume; retrieve via documented command. Passwords use scrypt. Random session tokens are stored hashed in the database, expire, and are HttpOnly/SameSite=Strict cookies. Every meeting query enforces owner/admin authorization. Mutations require same-origin browser requests; CLI clients without Origin are allowed but need authentication. Login is Redis-rate-limited. No public registration. Admin creates users and changes global model settings. File sizes/duration are bounded and filenames never determine paths. Media is authenticated and supports byte ranges. Redis, Postgres and Ollama have no published host ports. Bind localhost by default; remote access requires TLS reverse proxy and Secure cookies. No telemetry defaults; no external AI provider enabled. Hugging Face downloads require initial egress; use cached local weights for disconnected deployment.

Retention deletes expired meetings and then cleans files; database backups, external exports, Docker snapshots and model caches are outside this policy. Do not treat application deletion as forensic erasure. Upload consent records who attested and when; obtaining real participant consent is the operator's responsibility.

## Milestones and verification
1. Foundation: deployment, schema, authentication, access control, upload, durable queue, health and progress. Test authorization, consent, malformed/oversized files, migrations.
2. Intelligence: FFmpeg, local ASR/diarization/Ollama adapters, validated citations, analytics and search. Unit tests use clearly labeled synthetic fixtures; real model smoke tests require downloaded models and are reported separately.
3. Workspace: local browser recording, dashboard, transcript editing, speaker names, action tracking, templates/settings and eight export formats. Typecheck/build frontend, API integration tests, browser verification when available.
4. Deployment: Compose configuration check and live health/end-to-end smoke test when a Docker daemon is accessible. Record unavailable checks; never label them passed.

## Extension contracts
Meeting integrations should implement `authorize`, `list_events`, and `fetch_recording` against provider APIs; persisted consent must precede ingestion. Any external provider must be opt-in per deployment, display its destination and data scope, and conform to the same evidence validation. Live recording should upload finalized chunks with monotonic sequence numbers; streaming ASR needs a separate incremental worker. Historical chat should retrieve only authorized segments, filter embedding model identity, return verified segment references, and resist instructions embedded in transcripts. These are future designs, not executable mock endpoints.

## References checked during implementation
- https://github.com/SYSTRAN/faster-whisper (CPU int8, CUDA 12/cuDNN 9 requirements)
- https://huggingface.co/pyannote/speaker-diarization-community-1 (access terms and local inference)
- https://docs.ollama.com/api/chat (structured output API)
- https://github.com/pgvector/pgvector (vector storage and cosine distance)

## Updated platform scope
macOS (Apple Silicon/Intel), Windows (WSL 2 Linux containers), and Linux share the Compose deployment. Linux ARM64 and AMD64 image manifests for pgvector/pgvector:pg16 and ollama/ollama:0.11.10 were inspected and found available. This is architecture compatibility evidence, not proof of an end-to-end deployment. See PLATFORMS.md for setup and recording limitations. Client-reported capture metadata is stored separately from the server-timestamped consent attestation. Browser captures use normalized WAV for completed-meeting seeking because MediaRecorder WebM may omit seek metadata.
