# REST API

Interactive OpenAPI: `http://localhost:8080/api/docs`. Machine-readable specification: `/api/openapi.json`, also committed as `openapi.json` in this directory. Cookie authentication is required for data endpoints. All mutation requests with an Origin header must match `PUBLIC_ORIGIN`; cross-site browser mutation requests are rejected. CLI clients can omit Origin but still require a valid session.

| Endpoint | Purpose |
|---|---|
| POST /api/auth/login | Email/password; sets 12-hour HttpOnly session cookie |
| GET /api/auth/me | Current identity/role |
| POST /api/auth/logout | Revoke current session |
| POST /api/auth/password | Change password and revoke all user sessions |
| POST /api/users | Admin creates member/admin |
| GET /api/health | DB + Redis readiness |
| GET/PUT /api/settings | Read settings / admin changes |
| GET /api/models | Admin checks local Ollama model availability |
| GET/POST /api/templates | List / admin creates |
| PUT /api/templates/{id} | Admin edits template |
| GET /api/meetings?q=&limit=&offset= | Authorized meetings, title/transcript filter |
| POST /api/meetings | Multipart title, consent, file; optional template_id, capture_source, recording_started_at, recorded_duration; returns 202 |
| GET/DELETE /api/meetings/{id} | Meeting detail / tombstone deletion |
| GET /api/meetings/{id}/events | Authenticated SSE progress, terminates at ready/failed |
| GET /api/meetings/{id}/media | Authenticated media with byte-range support; normalized WAV for browser captures, ?original=true for original |
| POST /api/meetings/{id}/retry | Retry failed meeting with current settings |
| PATCH /api/meetings/{id}/segments/{sid} | text, speaker; marks derived notes stale |
| PATCH /api/meetings/{id}/speakers | key, name display mapping |
| GET /api/actions | Authorized action items |
| PATCH /api/actions/{id} | completed boolean |
| GET /api/meetings/{id}/export/{format} | pdf/docx/csv/txt/srt/vtt/json/md |
| GET /api/search?q=&semantic=false | Up to 30 authorized transcript matches |

Typical statuses: 401 unauthenticated; 403 administrator or origin failure; 404 nonexistent or unauthorized meeting; 409 invalid job state; 413 upload size exceeded; 415 unsupported extension; 422 request validation error; 429 login throttled; 503 unavailable dependency.

Upload is durable before dispatch: Redis dispatch failure leaves a queued database row for the scheduled recovery task. Job failures retry up to three attempts and then require manual retry. HTTP 202 means accepted, not transcribed. A misleading file extension is accepted at ingestion but rejected by FFprobe in the worker. Auth cookies are Secure when `COOKIE_SECURE=true`; use TLS remotely.

`capture_source` also accepts `silent_system_audio` for the optional desktop companion. It uses the same queued transcription pipeline as other recording sources.
