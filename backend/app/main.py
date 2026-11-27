import asyncio
import json
import logging
import shutil
from contextlib import asynccontextmanager
from pathlib import Path
from datetime import timezone, datetime
from typing import Literal
import httpx
import redis
from fastapi import FastAPI, Depends, HTTPException, Request, Response, UploadFile, File, Form, Query
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy import select, delete, or_, text
from sqlalchemy.orm import Session
from .config import config
from .db import get_db, Session as DBSession
from .models import User, SessionToken, Meeting, Segment, Action, Setting, Template, uid, now
from .security import current_user, admin, verify_password, password_hash, issue_session, token_hash
from .schemas import Login, NewUser, Settings, SegmentEdit, SpeakerEdit, ActionEdit, TemplateInput, PasswordChange
from .bootstrap import bootstrap
from .services.analytics import analytics
from .services.exports import export_meeting
from .services.intelligence import embed
from .worker import process

class JsonLog(logging.Formatter):
    def format(self, record):
        return json.dumps({'level': record.levelname, 'event': record.getMessage(), **{k: getattr(record, k) for k in ('meeting_id', 'error_type') if hasattr(record, k)}})

handler = logging.StreamHandler()
handler.setFormatter(JsonLog())
logging.getLogger().handlers = [handler]
logging.getLogger().setLevel(logging.INFO)
log = logging.getLogger(__name__)
broker = redis.Redis.from_url(config.redis_url)

@asynccontextmanager
async def lifespan(app):
    bootstrap()
    yield

app = FastAPI(title='Meeting Intelligence', version='0.1.0', lifespan=lifespan, docs_url='/api/docs', openapi_url='/api/openapi.json')

@app.middleware('http')
async def origin_and_headers(request: Request, call_next):
    if request.method not in ('GET', 'HEAD', 'OPTIONS'):
        origin = request.headers.get('origin')
        if origin and origin != config.public_origin:
            return Response('Cross-origin mutation rejected', status_code=403)
        if request.headers.get('sec-fetch-site') == 'cross-site':
            return Response('Cross-site mutation rejected', status_code=403)
    response = await call_next(request)
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Referrer-Policy'] = 'same-origin'
    response.headers['Cache-Control'] = 'no-store'
    return response


def access(db, mid, user):
    meeting = db.get(Meeting, mid)
    if not meeting or meeting.deleted or (meeting.owner_id != user.id and user.role != 'admin'):
        raise HTTPException(404, 'Meeting not found')
    return meeting


def scope(user):
    return True if user.role == 'admin' else Meeting.owner_id == user.id


def brief(m):
    return {key: getattr(m, key) for key in ('id', 'title', 'created_at', 'status', 'progress', 'error', 'duration', 'language', 'summary_stale')}


def serialize(db, meeting):
    segments = [{'id': s.id, 'start': s.start, 'end': s.end, 'text': s.text, 'speaker': s.speaker} for s in db.scalars(select(Segment).where(Segment.meeting_id == meeting.id).order_by(Segment.ordinal))]
    starts = {s['id']: s['start'] for s in segments}
    actions = [dict(id=a.id, text=a.text, owner=a.owner, deadline=a.deadline, completed=a.completed, segment_id=a.segment_id, quote=a.quote, timestamp=starts.get(a.segment_id, 0)) for a in db.scalars(select(Action).where(Action.meeting_id == meeting.id))]
    return {**brief(meeting), 'created_at': meeting.created_at.isoformat(), 'segments': segments, 'actions': actions,
            'summary': meeting.summary, 'speakers': meeting.speakers, 'analytics': analytics(segments, meeting.duration),
            'consent': {'attested_by': meeting.owner_id, 'at': meeting.consent_at.isoformat(), 'text': meeting.consent_text},
            'processing_config': meeting.processing_config, 'capture': meeting.capture_metadata, 'revision': meeting.revision}

@app.get('/api/health')
def health(db: Session = Depends(get_db)):
    try:
        db.execute(text('SELECT 1'))
        broker.ping()
    except Exception:
        raise HTTPException(503, 'Database or broker unavailable')
    return {'status': 'ok'}

@app.post('/api/auth/login')
def login(body: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    # Rate limit by account as the same-origin proxy may share a source IP.
    import hashlib
    key = 'login:' + hashlib.sha256(body.email.lower().encode()).hexdigest()
    try:
        attempts = broker.incr(key)
        if attempts == 1:
            broker.expire(key, 300)
        if attempts > 10:
            raise HTTPException(429, 'Too many attempts; try again in five minutes')
    except redis.RedisError:
        raise HTTPException(503, 'Authentication temporarily unavailable')
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if not user or not verify_password(body.password, user.password):
        raise HTTPException(401, 'Invalid email or password')
    broker.delete(key)
    response.set_cookie('session', issue_session(db, user), httponly=True, secure=config.cookie_secure, samesite='strict', max_age=43200, path='/')
    return {'id': user.id, 'email': user.email, 'role': user.role}

@app.get('/api/auth/me')
def me(user: User = Depends(current_user)):
    return {'id': user.id, 'email': user.email, 'role': user.role}

@app.post('/api/auth/logout')
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    db.execute(delete(SessionToken).where(SessionToken.token_hash == token_hash(request.cookies.get('session', ''))))
    db.commit()
    response.delete_cookie('session', path='/')
    return {'ok': True}

@app.post('/api/auth/password')
def change_password(body: PasswordChange, response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.password):
        raise HTTPException(400, 'Current password is incorrect')
    user.password = password_hash(body.new_password)
    db.execute(delete(SessionToken).where(SessionToken.user_id == user.id))
    db.commit()
    response.delete_cookie('session', path='/')
    return {'ok': True}

@app.post('/api/users', status_code=201)
def create_user(body: NewUser, user: User = Depends(admin), db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(409, 'Email already exists')
    new = User(email=body.email.lower(), password=password_hash(body.password), role=body.role)
    db.add(new)
    db.commit()
    return {'id': new.id, 'email': new.email, 'role': new.role}

@app.get('/api/settings')
def settings(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return Settings(**db.get(Setting, 1).value)

@app.put('/api/settings')
def save_settings(body: Settings, user: User = Depends(admin), db: Session = Depends(get_db)):
    db.get(Setting, 1).value = body.model_dump()
    db.commit()
    return body

@app.get('/api/models')
def model_status(user: User = Depends(admin)):
    try:
        response = httpx.get(f'{config.ollama_url}/api/tags', timeout=5)
        response.raise_for_status()
        return {'available': True, 'models': [m['name'] for m in response.json()['models']]}
    except Exception:
        return {'available': False, 'models': []}

@app.get('/api/templates')
def templates(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [{'id': t.id, 'name': t.name, 'prompt': t.prompt} for t in db.scalars(select(Template).order_by(Template.name))]

@app.post('/api/templates', status_code=201)
def add_template(body: TemplateInput, user: User = Depends(admin), db: Session = Depends(get_db)):
    template = Template(**body.model_dump())
    db.add(template)
    db.commit()
    return {'id': template.id, **body.model_dump()}

@app.put('/api/templates/{tid}')
def edit_template(tid: str, body: TemplateInput, user: User = Depends(admin), db: Session = Depends(get_db)):
    template = db.get(Template, tid)
    if not template:
        raise HTTPException(404, 'Template not found')
    template.name, template.prompt = body.name, body.prompt
    db.commit()
    return {'id': template.id, **body.model_dump()}

@app.get('/api/meetings')
def meetings(q: str = Query('', max_length=240), limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0), user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = select(Meeting).where(Meeting.deleted.is_(False), scope(user))
    if q:
        pattern = '%' + q.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%'
        matching = select(Segment.meeting_id).where(Segment.text.ilike(pattern, escape='\\'))
        query = query.where(or_(Meeting.title.ilike(pattern, escape='\\'), Meeting.id.in_(matching)))
    return [brief(m) for m in db.scalars(query.order_by(Meeting.created_at.desc()).offset(offset).limit(limit))]

@app.post('/api/meetings', status_code=202)
def upload(title: str = Form(..., min_length=1, max_length=240), consent: bool = Form(...), template_id: str = Form(''), capture_source: Literal['upload','microphone','microphone_and_shared_audio','shared_audio','silent_system_audio'] = Form('upload'), recording_started_at: datetime | None = Form(None), recorded_duration: float | None = Form(None, ge=0, le=14405), file: UploadFile = File(...), user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not consent:
        raise HTTPException(400, 'Recording consent attestation is required')
    suffix = Path(file.filename or '').suffix.lower()
    if suffix not in {'.mp3', '.wav', '.m4a', '.mp4', '.webm'}:
        raise HTTPException(415, 'Supported formats: MP3, WAV, M4A, MP4, WebM')
    template = db.get(Template, template_id) if template_id else None
    if template_id and not template:
        raise HTTPException(400, 'Unknown template')
    mid = uid()
    directory = config.media_dir / mid
    directory.mkdir(parents=True)
    filename = 'original' + suffix
    total = 0
    try:
        with (directory / filename).open('wb') as out:
            while chunk := file.file.read(1024 * 1024):
                total += len(chunk)
                if total > config.max_upload_mb * 1024 * 1024:
                    raise HTTPException(413, 'Recording is too large')
                out.write(chunk)
        if not total:
            raise HTTPException(400, 'Empty recording')
        meeting = Meeting(id=mid, owner_id=user.id, title=title, filename=filename,
                          consent_text='Uploader attests that all required participant recording consents have been obtained.',
                          processing_config=Settings(**db.get(Setting, 1).value).model_dump(),
                          template_prompt=template.prompt if template else 'General business meeting',
                          capture_metadata={'source':capture_source, 'started_at':recording_started_at.isoformat() if recording_started_at else None, 'recorded_seconds':recorded_duration, 'client_reported':True})
        db.add(meeting)
        db.commit()
    except Exception:
        db.rollback()
        shutil.rmtree(directory, ignore_errors=True)
        raise
    finally:
        file.file.close()
    try:
        process.delay(mid)
    except Exception:
        log.warning('dispatch_deferred', extra={'meeting_id': mid})
    return brief(meeting)

@app.get('/api/meetings/{mid}')
def detail(mid: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return serialize(db, access(db, mid, user))

@app.get('/api/meetings/{mid}/events')
def events(mid: str, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    access(db, mid, user)
    session_hash = token_hash(request.cookies.get('session', ''))
    async def stream():
        for _ in range(900):
            if await request.is_disconnected():
                return
            with DBSession() as session:
                token = session.get(SessionToken, session_hash)
                expiry = token.expires_at.replace(tzinfo=timezone.utc) if token and token.expires_at.tzinfo is None else (token.expires_at if token else now())
                if not token or expiry <= now():
                    return
                m = session.get(Meeting, mid)
                if not m or m.deleted:
                    yield 'event: removed\ndata: {}\n\n'
                    return
                yield 'data: ' + json.dumps({'status': m.status, 'progress': m.progress, 'error': m.error}) + '\n\n'
                if m.status in ('ready', 'failed'):
                    return
            await asyncio.sleep(2)
    return StreamingResponse(stream(), media_type='text/event-stream', headers={'X-Accel-Buffering': 'no'})

@app.get('/api/meetings/{mid}/media')
def media(mid: str, original: bool = False, user: User = Depends(current_user), db: Session = Depends(get_db)):
    meeting = access(db, mid, user)
    path = config.media_dir / mid / meeting.filename
    if not original and meeting.status == 'ready' and meeting.capture_metadata.get('source', 'upload') != 'upload':
        path = config.media_dir / mid / 'normalized.wav'
    if not path.is_file():
        raise HTTPException(404, 'Media unavailable')
    return FileResponse(path)

@app.delete('/api/meetings/{mid}', status_code=204)
def remove(mid: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    meeting = access(db, mid, user)
    meeting.deleted = True
    db.commit()
    return Response(status_code=204)

@app.post('/api/meetings/{mid}/retry', status_code=202)
def retry(mid: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    meeting = access(db, mid, user)
    if meeting.status != 'failed':
        raise HTTPException(409, 'Only failed jobs can be retried')
    meeting.status, meeting.progress, meeting.attempts = 'queued', 0, 0
    meeting.lease_until, meeting.error = None, None
    meeting.processing_config = Settings(**db.get(Setting, 1).value).model_dump()
    db.commit()
    try:
        process.delay(mid)
    except Exception:
        log.warning('dispatch_deferred', extra={'meeting_id': mid})
    return brief(meeting)

@app.patch('/api/meetings/{mid}/segments/{sid}')
def edit_segment(mid: str, sid: str, body: SegmentEdit, user: User = Depends(current_user), db: Session = Depends(get_db)):
    meeting = access(db, mid, user)
    segment = db.get(Segment, sid)
    if not segment or segment.meeting_id != mid:
        raise HTTPException(404, 'Segment not found')
    if meeting.status != 'ready':
        raise HTTPException(409, 'Wait for processing to complete')
    segment.text, segment.speaker = body.text, body.speaker
    segment.embedding, segment.embedding_model = None, None
    meeting.summary_stale = True
    meeting.revision += 1
    db.commit()
    return {'ok': True}

@app.patch('/api/meetings/{mid}/speakers')
def rename_speaker(mid: str, body: SpeakerEdit, user: User = Depends(current_user), db: Session = Depends(get_db)):
    meeting = access(db, mid, user)
    meeting.speakers = {**meeting.speakers, body.key: body.name}
    db.commit()
    return meeting.speakers

@app.get('/api/actions')
def actions(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(Action, Meeting, Segment).join(Meeting, Action.meeting_id == Meeting.id).join(Segment, Action.segment_id == Segment.id).where(Meeting.deleted.is_(False), scope(user)).order_by(Meeting.created_at.desc()).limit(1000))
    return [dict(id=a.id, meeting_id=m.id, meeting_title=m.title, text=a.text, owner=a.owner, deadline=a.deadline, completed=a.completed, timestamp=s.start, summary_stale=m.summary_stale) for a, m, s in rows]

@app.patch('/api/actions/{aid}')
def update_action(aid: str, body: ActionEdit, user: User = Depends(current_user), db: Session = Depends(get_db)):
    action = db.get(Action, aid)
    if not action:
        raise HTTPException(404, 'Action not found')
    access(db, action.meeting_id, user)
    action.completed = body.completed
    db.commit()
    return {'ok': True}

@app.get('/api/meetings/{mid}/export/{fmt}')
def export(mid: str, fmt: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    meeting = access(db, mid, user)
    if fmt not in ('pdf', 'docx', 'csv', 'txt', 'srt', 'vtt', 'json', 'md'):
        raise HTTPException(400, 'Unsupported export format')
    data, media_type = export_meeting(serialize(db, meeting), fmt)
    return Response(data, media_type=media_type, headers={'Content-Disposition': f'attachment; filename="meeting-{mid}.{fmt}"'})

@app.get('/api/search')
def search(q: str = Query(..., min_length=1, max_length=500), semantic: bool = False, user: User = Depends(current_user), db: Session = Depends(get_db)):
    cfg = Settings(**db.get(Setting, 1).value)
    query = select(Segment, Meeting).join(Meeting).where(Meeting.deleted.is_(False), scope(user))
    if semantic:
        if not cfg.embeddings_enabled:
            raise HTTPException(409, 'Enable embeddings before semantic search')
        try:
            vector = embed([q], cfg.embedding_model)[0]
        except Exception:
            raise HTTPException(503, 'Embedding model unavailable')
        query = query.where(Segment.embedding_model == cfg.embedding_model, Segment.embedding.is_not(None)).order_by(Segment.embedding.cosine_distance(vector))
    else:
        pattern = '%' + q.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%'
        query = query.where(Segment.text.ilike(pattern, escape='\\')).order_by(Meeting.created_at.desc(), Segment.ordinal)
    return [{'meeting_id': m.id, 'meeting_title': m.title, 'segment_id': s.id, 'start': s.start, 'text': s.text} for s, m in db.execute(query.limit(30))]
