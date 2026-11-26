FROM python:3.11-slim-bookworm AS api
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 HF_HUB_DISABLE_TELEMETRY=1 DO_NOT_TRACK=1 PYANNOTE_METRICS_ENABLED=0 HF_HOME=/data/models/huggingface
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
RUN useradd --uid 10001 --create-home app && mkdir -p /data/media /data/models /data/secrets && chown -R app:app /data
USER app
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000 --no-access-log"]

FROM api AS worker
USER root
COPY requirements-worker.txt .
RUN pip install -r requirements-worker.txt
USER app
CMD ["celery", "-A", "app.worker.celery", "worker", "--loglevel=INFO", "--concurrency=1"]

FROM worker AS diarization
USER root
RUN pip install 'torch==2.8.0' 'torchaudio==2.8.0' --index-url https://download.pytorch.org/whl/cpu && pip install 'pyannote.audio==4.0.3'
USER app
