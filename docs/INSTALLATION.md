# Installation

For Mac and Windows setup and local Teams/Meet recording, see **PLATFORMS.md**.

## Linux CPU deployment
Install Docker Engine and the Docker Compose v2 plugin. Allow outbound downloads for container images and initial model installation. Budget disk for recordings and several GB of model weights. See `ARCHITECTURE.md` for sizing assumptions.

From this repository:
```sh
docker compose up -d --build
```
Open **http://localhost:8080**. The default admin email is `admin@localhost`.
Retrieve the one-time generated initial password:
```sh
docker compose exec api cat /data/secrets/bootstrap-password
```
Sign in and change the password in Settings. The bootstrap file is not updated when the password changes and can be removed afterward with `docker compose exec api rm /data/secrets/bootstrap-password`. If you supply `ADMIN_PASSWORD` before first startup, no password file is created. Changing this variable does not reset an existing user's password.

First startup pulls `qwen2.5:3b` and `nomic-embed-text` into the local Ollama volume. Worker startup waits for these pulls to succeed. Whisper downloads `small` when first used. Default speaker mode is **manual**; enable the optional diarization image below for automatic attribution. Model downloads are not meeting-content transmission. You can sign in while models download; uploaded jobs wait in the database/queue.

Inspect startup:
```sh
docker compose ps
docker compose logs --tail=100 model-init worker api
curl --fail http://localhost:8080/api/health
```

## Configuration
Optionally copy `.env.example` to `.env` before starting. Defaults bind only loopback. Set a unique URL-safe `POSTGRES_PASSWORD` before initializing persistent database storage for any shared installation. `.env` must not be committed; restrict its permissions. For stronger credential isolation, adapt your deployment to mount orchestrator-managed secrets. Existing database volumes retain their original password; changing an environment variable alone will not rotate it.

Administrators configure Whisper/LLM/embedding model names, diarization mode, retention and templates in Settings. Model settings are snapshotted per upload. Pull another Ollama model before selecting it:
```sh
docker compose exec ollama ollama pull qwen2.5:7b
```
Embedding generation is off by default. Enabling it affects new jobs; existing recordings are not reindexed. Changing the embedding model excludes old embeddings from semantic search. Literal transcript search always works. Model catalogs are not downloaded by the settings UI.

## Automatic speaker diarization
1. Accept the model's access conditions at https://huggingface.co/pyannote/speaker-diarization-community-1 and obtain a read-only Hugging Face token.
2. Set `WORKER_TARGET=diarization` and `HF_TOKEN=...` in `.env`.
3. Run `docker compose up -d --build worker`.
4. Select **Automatic · pyannote local model** in Settings before uploading.

The optional image is large and uses CPU PyTorch. Attribution is anonymous (`SPEAKER_00`, etc.); map speakers to names manually. Segment labels are chosen by greatest temporal overlap with exclusive diarization. This is not voice identity recognition and can mislabel overlaps. Gated model terms cannot be accepted automatically. Do not enable this mode without the image and model access: jobs will fail with a visible status.

## NVIDIA GPU (Linux)
Install NVIDIA drivers and the NVIDIA Container Toolkit first. Then:
```sh
docker compose -f docker-compose.yml -f docker-compose.gpu.yml up -d --build
```
The worker uses CUDA 12.6/cuDNN runtime and float16 Whisper; Ollama gets GPU access. The provided GPU worker does **not** include pyannote: use manual labels, or build and validate a compatible custom GPU diarization image. GPU override was configuration-validated only, not executed on NVIDIA hardware. Memory limits and model sizing are deployment-specific.

## Offline operation
First cache all required images and model weights on a connected host. Then use:
```sh
docker compose -f docker-compose.yml -f docker-compose.offline.yml up -d --build
```
This disables automatic Ollama pulls and enables Hugging Face offline mode. Install dependencies/images before disconnecting, or export/load built images. A fresh offline deployment cannot obtain missing models. For pyannote, mount a fully downloaded pipeline at `/data/models/diarization` and set `DIARIZATION_MODEL` to that path; include all referenced weights. Test disconnected operation before importing confidential material.

## Remote access and TLS
For remote deployments, terminate TLS at your organization's reverse proxy (Caddy, Nginx or ingress). Keep internal services unpublished. Set `PUBLIC_ORIGIN=https://your-domain.example` and `COOKIE_SECURE=true`, rebuild/restart API and worker, and forward the frontend through the TLS proxy. The browser must use exactly the configured origin; `localhost` and `127.0.0.1` are different origins. Do not expose plain HTTP login publicly. The repository does not provision certificates or DNS.

## Backups and upgrades
Back up PostgreSQL and the media volume together, plus encrypted settings/secrets and model caches if needed. Example database backup:
```sh
docker compose exec -T db pg_dump -U meeting meeting > meeting-backup.sql
```
Stop workers before taking a filesystem/database consistency snapshot. Test restoration into a separate deployment. Alembic applies schema migrations before the API starts. Do not run `docker compose down -v` unless you intend to permanently remove all application data and models.

## Development and verification
```sh
python3.11 -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements-test.txt
(cd backend && pytest -q)
(cd frontend && npm ci && npm run build)
docker compose config -q
```
The default tests use SQLite and mocked model adapters; they do not establish PostgreSQL locking behavior or model accuracy. Run the PostgreSQL integration test against a disposable migrated database using the instructions in `VALIDATION.md`. Run `python scripts/smoke.py --help` for an actual deployed recording pipeline check.
