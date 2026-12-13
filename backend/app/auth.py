import hashlib
import hmac
import secrets
from datetime import timedelta

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import MOCK_OTP, SESSION_TTL_DAYS
from app.database import get_db
from app.models import SessionToken, User, utcnow

bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return f"pbkdf2_sha256$120000${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    if not stored_hash:
        return False
    try:
        scheme, iter_s, salt_hex, hash_hex = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_s)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def issue_token(db: Session, user: User, device_name: str = "Signal Web") -> str:
    token = secrets.token_urlsafe(36)
    expires_at = utcnow() + timedelta(days=SESSION_TTL_DAYS)
    db.add(
        SessionToken(
            token=token,
            user_id=user.id,
            device_name=device_name[:120],
            expires_at=expires_at,
        )
    )
    user.last_seen = utcnow()
    db.commit()
    return token


def _valid_session(db: Session, token: str) -> SessionToken | None:
    row = db.query(SessionToken).filter(SessionToken.token == token).first()
    if not row:
        return None
    if row.expires_at and row.expires_at < utcnow():
        db.delete(row)
        db.commit()
        return None
    return row


def get_current_session(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> SessionToken:
    if creds is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    row = _valid_session(db, creds.credentials)
    if not row:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")
    return row


def get_current_user(
    session_row: SessionToken = Depends(get_current_session),
    db: Session = Depends(get_db),
) -> User:
    user = db.query(User).filter(User.id == session_row.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User missing")
    user.last_seen = utcnow()
    db.commit()
    db.refresh(user)
    return user


def user_from_token(db: Session, token: str) -> User | None:
    row = _valid_session(db, token)
    if not row:
        return None
    return db.query(User).filter(User.id == row.user_id).first()


__all__ = [
    "MOCK_OTP",
    "bearer",
    "get_current_session",
    "get_current_user",
    "hash_password",
    "issue_token",
    "user_from_token",
    "verify_password",
]
