import os
os.environ['DATABASE_URL'] = 'sqlite://'
os.environ['MEDIA_DIR'] = '/tmp/vakyasmriti-test-media'
os.environ['SECRETS_DIR'] = '/tmp/vakyasmriti-test-secrets'
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from fastapi.testclient import TestClient
from app.db import Base, get_db
from app import models
from app.main import app
from app.security import password_hash, issue_session
from app.schemas import Settings

class FakeRedis:
    def __init__(self): self.data = {}
    def incr(self, key):
        self.data[key] = self.data.get(key, 0) + 1
        return self.data[key]
    def expire(self, *args): pass
    def delete(self, key): self.data.pop(key, None)
    def ping(self): return True

@pytest.fixture
def context(tmp_path, monkeypatch):
    engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    @event.listens_for(engine, 'connect')
    def foreign_keys(connection, _): connection.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    with factory() as db:
        owner = models.User(email='owner@test.local', password=password_hash('correct-password'), role='member')
        other = models.User(email='other@test.local', password=password_hash('correct-password'), role='member')
        admin = models.User(email='admin@test.local', password=password_hash('correct-password'), role='admin')
        db.add_all([owner, other, admin, models.Setting(id=1, value=Settings().model_dump())])
        db.commit()
        tokens = {u.role if u.role=='admin' else u.email.split('@')[0]: issue_session(db,u) for u in (owner,other,admin)}
        owner_id = owner.id
    def override():
        with factory() as db: yield db
    app.dependency_overrides[get_db] = override
    import app.main as main
    import app.worker as worker
    monkeypatch.setattr(main, 'broker', FakeRedis())
    monkeypatch.setattr(main, 'DBSession', factory)
    monkeypatch.setattr(worker, 'Session', factory)
    monkeypatch.setattr(main, 'bootstrap', lambda: None)
    monkeypatch.setattr(main.process, 'delay', lambda mid: None)
    monkeypatch.setattr(main.config, 'media_dir', tmp_path / 'media')
    with TestClient(app) as client:
        client.cookies.set('session',tokens['owner'])
        yield client, factory, tokens, owner_id
    app.dependency_overrides.clear()
    engine.dispose()
