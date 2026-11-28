# Troubleshooting

| Symptom | Checks and resolution |
|---|---|
| Cannot connect to Docker daemon | Start Docker Engine/Desktop and verify `docker info`. A CLI alone cannot build/run containers. |
| UI unavailable | Check `docker compose ps` and API logs. Migration or DB readiness failure prevents frontend startup. Port 8080 may already be in use. |
| Worker waiting / uploads queued | Inspect `model-init` logs. It must finish pulling Ollama models successfully. Check outbound download access and disk space. |
| Login invalid | Retrieve bootstrap password only for initial installation; later environment changes do not reset it. Default email is admin@localhost. |
| Login 429 | Wait five minutes after repeated failures for that account. Redis stores the throttle. |
| Cross-origin mutation rejected | Open the exact PUBLIC_ORIGIN; configure it for your TLS hostname. Do not mix localhost and 127.0.0.1. |
| Job failed with HTTPStatusError | Inspect Ollama service health and selected model availability. Pull the selected model, then retry the job. Model output/evidence failures are not silently replaced with fake notes. |
| Job failed with validation/JSON error | The selected model may not follow structured output reliably. Try a larger compatible local model and retry. |
| Automatic diarization fails | Build the diarization target; accept community-1 terms; provide a read token and reachable/cached model. Manual mode is the default. |
| No speech detected | Listen to the uploaded media. Check audio track, volume, language and model size. A silent file is expected to fail transcription. |
| Wrong speakers/overlaps | Diarization is approximate. Correct segment speaker IDs and display names manually. |
| GPU fails | Verify NVIDIA Toolkit and CUDA/cuDNN compatibility. The GPU override does not support Apple GPU passthrough or bundle pyannote. Fall back to CPU. |
| Semantic search has no results | Enable embeddings before upload, install the embedding model, and ensure the same model remains selected. Edited segments have their old vectors removed. |
| Notes are stale after an edit | This is intentional. Source text changed; review or export the current transcript. Regeneration from edited transcripts is deferred. |
| PDF Hindi glyphs look wrong | Use DOCX/TXT/JSON for Unicode, or extend and validate PDF font shaping. DejaVu is only a baseline font. |
| Deleted media still on disk | Cleanup runs on Celery. Active jobs have a six-hour lease; a crashed worker may delay cleanup until expiry. Check scheduler and worker. |
| Disk usage remains high | Models, Redis/Postgres volumes, exported copies and backups are separate from media retention. Monitor all volumes. |
| Shutdown loses a long job | Worker late acknowledgements and database leases allow recovery after lease expiry. Do not reduce the lease below the hard task timeout. |

Application logs omit transcript contents, credentials and model response bodies. Errors identify the failure class. To investigate a model incompatibility, reproduce with a nonconfidential recording before enabling more verbose third-party logging.

## Local recording
- **No shared audio was provided:** choose the meeting browser tab and enable its audio checkbox. Window/screen capture may not expose audio on your platform. The app does not silently record microphone-only when both sources were requested.
- **Browser permission denied/cancelled:** retry Start recording and allow the requested sources. If permissions are blocked persistently, adjust the site's microphone/screen capture permissions in your browser/OS settings.
- **Only your voice or only remote voices:** inspect the selected capture mode and both meters; use microphone + shared audio for both sides. Headphones help avoid feedback/duplicate audio.
- **Stopped when sharing ended:** this is intentional. The partial recording remains available to preview/download/upload.
- **Tab closed or browser crashed before saving:** Phase 1 keeps chunks in memory. The recording may be unrecoverable; download or save it after stopping. Do not leave the tab before saving.
- **Cannot play/seek a newly recorded WebM:** preview support varies. After processing, Vakyasmriti serves normalized WAV for browser recordings to support seeking; `?original=true` accesses the original container.
- **Recording controls absent in embedded browser:** open localhost in a full Chrome/Edge browser that exposes capture permissions. No browser/OS audio capability is assumed solely from the OS name.
