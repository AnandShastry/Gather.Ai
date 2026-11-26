import hashlib
import hmac
import secrets
from datetime import timedelta
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session
from .db import get_db
from .models import SessionToken, User, now


def password_hash(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1).hex()
    return f'{salt}:{digest}'


def verify_password(password: str, stored: str) -> bool:
    salt, expected = stored.split(':')
    actual = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1).hex()
    return hmac.compare_digest(actual, expected)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get('session', '')
    session = db.get(SessionToken, token_hash(token))
    if not session:
        raise HTTPException(401, 'Sign in required')
    expiry = session.expires_at
    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=now().tzinfo)
    if expiry <= now():
        raise HTTPException(401, 'Session expired')
    user = db.get(User, session.user_id)
    if not user:
        raise HTTPException(401, 'Sign in required')
    return user


def admin(user: User = Depends(current_user)) -> User:
    if user.role != 'admin':
        raise HTTPException(403, 'Administrator role required')
    return user


def issue_session(db: Session, user: User) -> str:
    token = secrets.token_urlsafe(48)
    db.add(SessionToken(token_hash=token_hash(token), user_id=user.id, expires_at=now() + timedelta(hours=12)))
    db.commit()
    return token
