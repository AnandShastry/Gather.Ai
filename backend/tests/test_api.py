from sqlalchemy import select
from app.models import Meeting, Segment, Action, SessionToken


def upload(client, **data):
    return client.post('/api/meetings', data={'title':'Test meeting','consent':'true',**data}, files={'file':('recording.wav', b'RIFF-test-data','audio/wav')})


def test_login_logout_and_password_change(context):
    client, factory, tokens, _ = context
    client.cookies.clear()
    assert client.get('/api/meetings').status_code == 401
    assert client.post('/api/auth/login',json={'email':'owner@test.local','password':'wrong'}).status_code == 401
    response=client.post('/api/auth/login',json={'email':'owner@test.local','password':'correct-password'})
    assert response.status_code == 200
    assert 'HttpOnly' in response.headers['set-cookie'] and 'SameSite=strict' in response.headers['set-cookie']
    assert client.post('/api/auth/password',json={'current_password':'correct-password','new_password':'new-correct-password'}).status_code == 200
    assert client.get('/api/auth/me').status_code == 401
    client.cookies.set('session',tokens['owner'])
    assert client.get('/api/auth/me').status_code == 401


def test_upload_consent_format_size_and_scope(context, monkeypatch):
    client,factory,tokens,_=context
    assert upload(client,consent='false').status_code==400
    assert client.post('/api/meetings',data={'title':'bad','consent':'true'},files={'file':('malware.exe',b'bad')}).status_code==415
    import app.main as main
    monkeypatch.setattr(main.config,'max_upload_mb',0)
    assert upload(client).status_code==413
    monkeypatch.setattr(main.config,'max_upload_mb',1024)
    response=upload(client)
    assert response.status_code==202
    mid=response.json()['id']
    assert client.get('/api/meetings/'+mid).status_code==200
    client.cookies.set('session',tokens['other'])
    assert client.get('/api/meetings').json()==[]
    for suffix in ('','/media','/export/json','/events'):
        assert client.get('/api/meetings/'+mid+suffix).status_code==404
    assert client.delete('/api/meetings/'+mid).status_code==404
    client.cookies.set('session',tokens['admin'])
    assert client.get('/api/meetings/'+mid).status_code==200


def test_csrf_rbac_rate_limit(context):
    client,_,_,_=context
    assert client.put('/api/settings',json={}).status_code==403
    assert client.post('/api/templates',json={'name':'test','prompt':'test'}).status_code==403
    assert client.post('/api/auth/logout',headers={'Origin':'https://attacker.invalid'}).status_code==403
    for _ in range(10):
        assert client.post('/api/auth/login',json={'email':'unknown','password':'wrong'}).status_code==401
    assert client.post('/api/auth/login',json={'email':'unknown','password':'wrong'}).status_code==429


def test_queue_failure_preserves_job(context,monkeypatch):
    client,factory,_,_=context
    import app.main as main
    def unavailable(mid): raise ConnectionError()
    monkeypatch.setattr(main.process,'delay',unavailable)
    response=upload(client)
    assert response.status_code==202
    with factory() as db:
        assert db.get(Meeting,response.json()['id']).status=='queued'


def test_edit_search_export_delete(context):
    client,factory,tokens,_=context
    mid=upload(client).json()['id']
    with factory() as db:
        m=db.get(Meeting,mid);m.status='ready';m.duration=10
        s=Segment(meeting_id=mid,ordinal=0,start=1,end=4,text='Priya will send notes.',speaker='SPEAKER_00')
        db.add(s);db.flush()
        a=Action(meeting_id=mid,text='Send notes',owner='Priya',deadline='unspecified',segment_id=s.id,quote=s.text)
        db.add(a);db.commit();sid,aid=s.id,a.id
    assert client.get('/api/search?q=Priya').json()[0]['segment_id']==sid
    client.cookies.set('session',tokens['other'])
    assert client.get('/api/search?q=Priya').json()==[]
    assert client.get('/api/actions').json()==[]
    assert client.patch('/api/actions/'+aid,json={'completed':True}).status_code==404
    client.cookies.set('session',tokens['owner'])
    assert client.patch(f'/api/meetings/{mid}/segments/{sid}',json={'text':'Revised transcript','speaker':'Priya'}).status_code==200
    assert client.get('/api/meetings/'+mid).json()['summary_stale']
    assert client.patch('/api/actions/'+aid,json={'completed':True}).status_code==200
    assert client.get('/api/meetings/'+mid+'/media',headers={'Range':'bytes=0-3'}).status_code==206
    for fmt in ('pdf','docx','csv','txt','srt','vtt','json','md'):
        response=client.get(f'/api/meetings/{mid}/export/{fmt}')
        assert response.status_code==200 and response.content
        assert 'attachment' in response.headers['content-disposition']
    assert client.delete('/api/meetings/'+mid).status_code==204
    assert client.get('/api/meetings/'+mid).status_code==404
    assert client.get('/api/search?q=Revised').json()==[]


def test_local_capture_metadata_is_persisted(context):
    client,_,_,_=context
    response=upload(client,capture_source='microphone_and_shared_audio',recording_started_at='2026-11-26T12:00:00Z',recorded_duration='12.5')
    assert response.status_code==202
    data=client.get('/api/meetings/'+response.json()['id']).json()
    assert data['capture']['source']=='microphone_and_shared_audio'
    assert data['capture']['recorded_seconds']==12.5
    assert data['capture']['client_reported'] is True
    assert upload(client,capture_source='hidden-bot').status_code==422


def test_browser_capture_playback_uses_seekable_wav(context):
    from app.config import config
    client,factory,_,_=context
    mid=upload(client,capture_source='microphone').json()['id']
    with factory() as db:
        db.get(Meeting,mid).status='ready';db.commit()
    (config.media_dir/mid/'normalized.wav').write_bytes(b'RIFF-normalized-test')
    assert client.get('/api/meetings/'+mid+'/media').content==b'RIFF-normalized-test'
    assert client.get('/api/meetings/'+mid+'/media?original=true').content==b'RIFF-test-data'


def test_silent_capture_is_additive_and_uses_same_transcription_queue(context):
    client,factory,_,_=context
    for source in ('upload','microphone','shared_audio','microphone_and_shared_audio','silent_system_audio'):
        response=upload(client,capture_source=source)
        assert response.status_code==202
        mid=response.json()['id']
        with factory() as db:
            meeting=db.get(Meeting,mid)
            assert meeting.status=='queued'
            assert meeting.capture_metadata['source']==source
        assert client.get('/api/meetings/'+mid).json()['capture']['source']==source
