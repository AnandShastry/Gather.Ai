# Scope and implementation milestones

The user moved **local microphone + shared meeting audio recording** into Phase 1 and requested macOS and Windows support in addition to Linux. This repository incorporates those changes.

| Capability | Implementation / verification status |
|---|---|
| Architecture, schema/migrations, deployment files | Written; migration SQL generated; Compose variants parse successfully. Live Docker deployment blocked by unavailable daemon. |
| Authentication, owner/admin scope, consent, secure cookies/origin checks | Implemented; API tests and sign-in UI check pass. Remote TLS must be supplied by the deployment. |
| File ingestion, background processing, retries, recovery, retention | Implemented; worker behavior tested with SQLite/model doubles. Live Redis health and authentication exercised. PostgreSQL/Celery distributed integration not run here. |
| Local recording without attendee bot | Implemented in Phase 1: microphone/shared audio, mixing, meters, consent, pause/resume/stop, preview/download, upload. Seven lifecycle tests with browser API doubles pass; real capture needs OS/browser/device acceptance testing. |
| Whisper auto-language, timestamps | Real CPU tiny-model smoke on an English sample passes. Hindi, Indian English accuracy and long recordings not benchmarked. |
| Automatic diarization | pyannote community-1 adapter and optional image implemented. Model access terms/token required; not executed here. Manual labels/editing implemented and tested. |
| Structured meeting intelligence | Ollama adapter, batching, evidence validation and categories implemented and adapter-tested. Actual Ollama inference not verified: native runtime crashed on this Mac; container runtime unavailable. |
| Search and pgvector | Literal search tested. Semantic adapter/vector schema implemented; live vector query integration script supplied but not executed. |
| UI and analytics | Dashboard, meetings, transcripts, actions, templates, settings, estimates and light/dark mode implemented. Core UI flows inspected. |
| Exports | PDF, DOCX, CSV, TXT, SRT, VTT, JSON, Markdown endpoints tested. Unicode PDF shaping and visual document QA remain limited. |
| Mac/Windows deployment | Docker Desktop instructions and shell/PowerShell helpers supplied. AMD64/ARM64 pgvector and Ollama manifests verified. Neither full Docker Desktop deployment nor Windows capture tested. |
| CI | Workflow supplied for tests, PostgreSQL migrations/vector/cascade checks, frontend build and CPU Docker startup. Not run on a hosted CI runner. |

## Phase 1 remaining acceptance gates
- Run `docker compose up -d --build` on Linux and Docker Desktop Mac/Windows.
- Validate actual Whisper + optional pyannote + selected Ollama model on consented multi-speaker English/Hindi recordings.
- Use Chrome/Edge on each target OS to test both sides of a Teams/Meet call, pause/resume, permission rejection, browser stop-sharing, playback and upload.
- Run PostgreSQL integration checks and confirm worker recovery after broker/worker restart.
- Review PDF/DOCX layout, Hindi rendering, long exports and long-recording resource consumption.
- Review deployment-specific TLS, backup/restore, retention and account lifecycle requirements before production use.

## Phase 2
Real-time incremental transcription, citation-based conversational assistant for one/many meetings, cross-meeting requirements, durable incremental browser recording recovery, regeneration/reindexing after transcript edits, sharing and scalable pagination UX. Recording itself is already in Phase 1.

## Phase 3
Calendar/provider authorization, approved recording retrieval, Teams/Meet/Zoom attendance bots where permitted, email delivery and external integrations. No functioning bot or provider connection is claimed in Phase 1. An integration must obtain applicable authorization/consent, minimize scopes, and route media through the same ingestion/evidence controls.
