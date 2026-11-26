import os
import secrets
from sqlalchemy import select
from .config import config
from .db import Session
from .models import User, Template, Setting
from .schemas import Settings
from .security import password_hash

TEMPLATES = {
    'General business meeting': 'Capture discussion, decisions, actions, questions and follow-ups.',
    'Customer requirements': 'Emphasize customer requirements, acceptance criteria, constraints and unresolved questions.',
    'Technical architecture': 'Emphasize architectural decisions, alternatives, tradeoffs and dependencies.',
    'Project status': 'Emphasize milestones, progress, blockers and next steps.',
    'Sprint planning': 'Emphasize sprint scope, tasks, estimates explicitly mentioned and dependencies.',
    'Management review': 'Emphasize strategic decisions, risks and assigned follow-ups.',
    'Academic lecture': 'Emphasize concepts, definitions, examples and questions. Do not invent action items.',
    'Interview discussion': 'Summarize questions and stated responses. Do not infer personality or suitability.',
    'Minutes of Meeting': 'Produce formal minutes with discussion points, resolutions and assigned actions.',
}

def bootstrap():
    config.media_dir.mkdir(parents=True, exist_ok=True)
    with Session() as db:
        if not db.scalar(select(User).limit(1)):
            password = config.admin_password or secrets.token_urlsafe(24)
            if len(password) < 12:
                raise RuntimeError('ADMIN_PASSWORD must have at least 12 characters')
            db.add(User(email=config.admin_email.lower(), password=password_hash(password), role='admin'))
            if not config.admin_password:
                config.secrets_dir.mkdir(parents=True, exist_ok=True)
                path = config.secrets_dir / 'bootstrap-password'
                fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                with os.fdopen(fd, 'w') as out:
                    out.write(password + '\n')
        if not db.get(Setting, 1):
            db.add(Setting(id=1, value=Settings().model_dump()))
        if not db.scalar(select(Template).limit(1)):
            for name, prompt in TEMPLATES.items():
                db.add(Template(name=name, prompt=prompt))
        db.commit()
