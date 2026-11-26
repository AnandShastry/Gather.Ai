"""Integration check using a disposable, already migrated PostgreSQL database.
Set DATABASE_URL before running from the backend directory:
  PYTHONPATH=. python ../scripts/postgres_check.py
Inserts random test rows and rolls them back. Does not mock PostgreSQL or pgvector.
"""
from sqlalchemy import text, select
from app.db import Session
from app.models import User, Meeting, Segment, Action

with Session() as db:
    version = db.scalar(text('SELECT extversion FROM pg_extension WHERE extname = :name'), {'name':'vector'})
    assert version, 'pgvector extension is not installed'
    user=User(email=__import__('uuid').uuid4().hex+'@integration.invalid',password='unused',role='member')
    db.add(user);db.flush()
    meeting=Meeting(owner_id=user.id,title='Integration fixture',filename='unused.wav',consent_text='Synthetic test')
    db.add(meeting);db.flush()
    segment=Segment(meeting_id=meeting.id,ordinal=0,start=0,end=1,text='fixture',speaker='A',embedding=[1.0,0.0,0.0],embedding_model='test')
    db.add(segment);db.flush()
    action=Action(meeting_id=meeting.id,text='test',owner='unspecified',deadline='unspecified',segment_id=segment.id,quote='fixture')
    db.add(action);db.flush()
    distance=db.scalar(select(Segment.embedding.cosine_distance([1.0,0.0,0.0])).where(Segment.id==segment.id))
    assert abs(distance)<1e-6
    assert db.scalar(select(Meeting).where(Meeting.id==meeting.id).with_for_update()).id==meeting.id
    db.delete(meeting);db.flush()
    assert not db.scalar(select(Segment.id).where(Segment.id==segment.id))
    assert not db.scalar(select(Action.id).where(Action.id==action.id))
    db.rollback()
print('PASS: PostgreSQL schema, pgvector cosine distance, row lock query and cascading deletion')
