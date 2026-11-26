import logging
import shutil
from datetime import timedelta, timezone
from celery import Celery
from sqlalchemy import select, delete, or_
from .config import config
from .db import Session
from .models import Meeting, Segment, Action, Setting, SessionToken, now, uid
from .schemas import Settings
from .services.media import normalize
from .services.transcription import transcribe, diarize
from .services.intelligence import summarize, embed

log = logging.getLogger(__name__)
celery = Celery('meetings', broker=config.redis_url)
celery.conf.update(task_acks_late=True, task_reject_on_worker_lost=True, worker_prefetch_multiplier=1,
    broker_connection_retry_on_startup=True, task_ignore_result=True,
    task_soft_time_limit=18000, task_time_limit=18600,
    broker_transport_options={'visibility_timeout': 21600},
    beat_schedule={'recover-and-retain': {'task': 'app.worker.maintenance', 'schedule': 60.0}})

class MeetingDeleted(Exception):
    pass


def progress(mid, value):
    with Session() as db:
        meeting = db.get(Meeting, mid)
        if not meeting or meeting.deleted:
            raise MeetingDeleted()
        meeting.progress = value
        db.commit()


@celery.task(bind=True, name='app.worker.process', max_retries=2)
def process(self, mid):
    with Session() as db:
        meeting = db.scalar(select(Meeting).where(Meeting.id == mid).with_for_update())
        if not meeting or meeting.deleted or meeting.status in ('ready', 'failed'):
            return
        if meeting.status == 'processing' and meeting.lease_until and meeting.lease_until.replace(tzinfo=timezone.utc) > now():
            return
        meeting.status = 'processing'
        meeting.lease_until = now() + timedelta(seconds=config.lease_seconds)
        meeting.attempts += 1
        meeting.error = None
        cfg, filename, template = meeting.processing_config, meeting.filename, meeting.template_prompt
        db.commit()
    directory = config.media_dir / mid
    try:
        progress(mid, 5)
        duration = normalize(directory / filename, directory / 'normalized.wav', config.max_duration_seconds)
        progress(mid, 15)
        raw, language = transcribe(directory / 'normalized.wav', cfg['whisper_model'], lambda value: progress(mid, value))
        if cfg['diarization'] == 'pyannote':
            raw = diarize(directory / 'normalized.wav', raw)
        segments = [dict(item, id=uid(), ordinal=i) for i, item in enumerate(raw)]
        progress(mid, 70)
        summary = summarize(segments, cfg['llm_model'], template)
        progress(mid, 90)
        if cfg['embeddings_enabled']:
            for offset in range(0, len(segments), 16):
                chunk = segments[offset:offset + 16]
                vectors = embed([s['text'] for s in chunk], cfg['embedding_model'])
                for segment, vector in zip(chunk, vectors):
                    segment.update(embedding=vector, embedding_model=cfg['embedding_model'])
        with Session() as db:
            meeting = db.scalar(select(Meeting).where(Meeting.id == mid).with_for_update())
            if not meeting or meeting.deleted:
                raise MeetingDeleted()
            db.execute(delete(Action).where(Action.meeting_id == mid))
            db.execute(delete(Segment).where(Segment.meeting_id == mid))
            for segment in segments:
                db.add(Segment(meeting_id=mid, **segment))
            db.flush()
            for item in summary.pop('actions'):
                item.pop('timestamp', None)
                db.add(Action(meeting_id=mid, **item))
            meeting.summary = summary
            meeting.duration, meeting.language = duration, language
            meeting.status, meeting.progress = 'ready', 100
            meeting.lease_until = None
            meeting.summary_stale = False
            db.commit()
        log.info('meeting_processed', extra={'meeting_id': mid})
    except MeetingDeleted:
        with Session() as db:
            meeting = db.get(Meeting, mid)
            if meeting:
                meeting.lease_until = None
                db.commit()
    except Exception as exc:
        # Do not log transcript content, credentials, model responses or HTTP bodies.
        log.error('processing_failed', extra={'meeting_id': mid, 'error_type': type(exc).__name__})
        with Session() as db:
            meeting = db.get(Meeting, mid)
            if meeting and not meeting.deleted:
                exhausted = self.request.retries >= self.max_retries or meeting.attempts >= 3
                meeting.status = 'failed' if exhausted else 'retrying'
                meeting.error = f'{type(exc).__name__}: processing failed. Check local model availability, media and worker configuration.'
                meeting.lease_until = now() + timedelta(minutes=3)
                db.commit()
            else:
                return
        if not exhausted:
            raise self.retry(exc=RuntimeError(type(exc).__name__), countdown=30 * (self.request.retries + 1))


@celery.task(name='app.worker.maintenance')
def maintenance():
    dispatch = []
    with Session() as db:
        setting = db.get(Setting, 1)
        cfg = Settings(**setting.value) if setting else Settings()
        if cfg.retention_days:
            for m in db.scalars(select(Meeting).where(Meeting.created_at < now() - timedelta(days=cfg.retention_days), Meeting.deleted.is_(False))):
                m.deleted = True
        for m in db.scalars(select(Meeting).where(Meeting.deleted.is_(True))):
            if not m.lease_until or m.lease_until.replace(tzinfo=timezone.utc) < now():
                try:
                    shutil.rmtree(config.media_dir / m.id)
                except FileNotFoundError:
                    pass
                except OSError as exc:
                    log.error('media_cleanup_failed', extra={'meeting_id': m.id, 'error_type': type(exc).__name__})
                    continue
                db.delete(m)
        for m in db.scalars(select(Meeting).where(Meeting.deleted.is_(False), Meeting.status.in_(['queued', 'processing', 'retrying']), or_(Meeting.lease_until.is_(None), Meeting.lease_until < now()))):
            if m.attempts >= 3:
                m.status, m.error = 'failed', 'Retry budget exhausted; inspect worker configuration before retrying.'
            else:
                m.status = 'queued'
                dispatch.append(m.id)
        db.execute(delete(SessionToken).where(SessionToken.expires_at < now()))
        db.commit()
    for mid in dispatch:
        process.delay(mid)
