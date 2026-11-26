from datetime import timedelta
from sqlalchemy import select
from app.models import Meeting, Segment, Action, now
from app.schemas import Settings
from app import worker


def add_meeting(factory,owner_id,**kwargs):
    with factory() as db:
        m=Meeting(owner_id=owner_id,title='Test',filename='original.wav',consent_text='test',processing_config=Settings().model_dump(),**kwargs)
        db.add(m);db.commit();return m.id


def test_pipeline_transaction_and_duplicate_delivery(context, monkeypatch):
    _,factory,_,owner=context
    mid=add_meeting(factory,owner)
    monkeypatch.setattr(worker,'normalize',lambda *args: 20)
    calls=[]
    def transcribe(*args):
        calls.append(1)
        return [{'start':1,'end':5,'text':'Priya will send notes.','speaker':'UNASSIGNED'}],'en'
    monkeypatch.setattr(worker,'transcribe',transcribe)
    monkeypatch.setattr(worker,'summarize',lambda segments,*args:{'executive_summary':'Test', 'actions':[{'text':'Send notes','owner':'Priya','deadline':'unspecified','segment_id':segments[0]['id'],'quote':segments[0]['text'],'timestamp':1}]})
    worker.process.run(mid)
    worker.process.run(mid)
    with factory() as db:
        assert db.get(Meeting,mid).status=='ready'
        assert len(list(db.scalars(select(Action))))==1
        assert len(list(db.scalars(select(Segment))))==1
    assert len(calls)==1


def test_active_lease_prevents_duplicate(context, monkeypatch):
    _,factory,_,owner=context
    mid=add_meeting(factory,owner,status='processing',lease_until=now()+timedelta(hours=1))
    monkeypatch.setattr(worker,'normalize',lambda *args: (_ for _ in ()).throw(AssertionError('must not execute')))
    worker.process.run(mid)


def test_deleted_meeting_never_publishes(context, monkeypatch):
    _,factory,_,owner=context
    mid=add_meeting(factory,owner)
    monkeypatch.setattr(worker,'normalize',lambda *args: 20)
    def transcribe(*args):
        with factory() as db:
            db.get(Meeting,mid).deleted=True;db.commit()
        return [{'start':1,'end':5,'text':'Hello','speaker':'UNASSIGNED'}],'en'
    monkeypatch.setattr(worker,'transcribe',transcribe)
    worker.process.run(mid)
    with factory() as db:
        assert list(db.scalars(select(Segment)))==[]


def test_maintenance_recovers_queue_and_cleans_deleted(context, monkeypatch):
    _,factory,_,owner=context
    queued=add_meeting(factory,owner)
    deleted=add_meeting(factory,owner,deleted=True)
    dispatched=[]
    monkeypatch.setattr(worker.process,'delay',dispatched.append)
    worker.maintenance.run()
    assert queued in dispatched
    with factory() as db:
        assert db.get(Meeting,deleted) is None


def test_failure_is_terminal_at_retry_budget(context,monkeypatch):
    _,factory,_,owner=context
    mid=add_meeting(factory,owner,attempts=2)
    monkeypatch.setattr(worker,'normalize',lambda *args: (_ for _ in ()).throw(ValueError('private content must not leak')))
    worker.process.run(mid)
    with factory() as db:
        m=db.get(Meeting,mid)
        assert m.status=='failed'
        assert 'private content' not in m.error
        assert m.attempts==3


def test_retention_respects_active_lease(context,monkeypatch):
    from app.models import Setting
    _,factory,_,owner=context
    mid=add_meeting(factory,owner,created_at=now()-timedelta(days=10),status='processing',lease_until=now()+timedelta(hours=1))
    with factory() as db:
        db.get(Setting,1).value={**Settings().model_dump(),'retention_days':1};db.commit()
    worker.maintenance.run()
    with factory() as db:
        assert db.get(Meeting,mid).deleted
        db.get(Meeting,mid).lease_until=now()-timedelta(seconds=1);db.commit()
    worker.maintenance.run()
    with factory() as db:
        assert db.get(Meeting,mid) is None


def test_failed_file_cleanup_keeps_tombstone_for_retry(context,monkeypatch):
    _,factory,_,owner=context
    mid=add_meeting(factory,owner,deleted=True)
    monkeypatch.setattr(worker.shutil,'rmtree',lambda *args: (_ for _ in ()).throw(PermissionError()))
    worker.maintenance.run()
    with factory() as db:
        assert db.get(Meeting,mid).deleted
