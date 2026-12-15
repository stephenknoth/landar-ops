"""Password hashing and revocable server-side sessions."""

import hashlib
import hmac
import os
import secrets
import time

from fastapi import Depends, HTTPException, Request, Response

from app.core.database import connect
from app.models.schemas import User


def hash_password(password: str) -> str:
    """Hash passwords with a fresh salt and the standard-library scrypt KDF."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1)
    return salt.hex() + ":" + digest.hex()


def verify_password(password: str, encoded: str) -> bool:
    """Compare password hashes in constant time."""
    salt, expected = encoded.split(":")
    actual = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1)
    return hmac.compare_digest(actual.hex(), expected)


def start_session(response: Response, user_id: int) -> None:
    """Issue an opaque HTTP-only cookie and store only its digest."""
    token = secrets.token_urlsafe(32)
    with connect() as db:
        db.execute("DELETE FROM sessions WHERE expires_at < ?", (int(time.time()),))
        db.execute(
            "INSERT INTO sessions VALUES (?, ?, ?)",
            (
                hashlib.sha256(token.encode()).hexdigest(),
                user_id,
                int(time.time()) + 43200,
            ),
        )
    response.set_cookie(
        "landar_session",
        token,
        httponly=True,
        samesite="strict",
        max_age=43200,
        secure=os.environ.get("LANDAR_SECURE_COOKIES", "false").lower() == "true",
    )
    response.headers["Cache-Control"] = "no-store"


def current_user(request: Request) -> User:
    """Resolve an unexpired session and require an active account."""
    token = request.cookies.get("landar_session", "")
    with connect() as db:
        row = db.execute(
            "SELECT u.id, u.name, u.email, u.role, u.active FROM users u "
            "JOIN sessions s ON s.user_id = u.id "
            "WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1",
            (hashlib.sha256(token.encode()).hexdigest(), int(time.time())),
        ).fetchone()
    if not row:
        raise HTTPException(401, "Please sign in to continue.")
    return User.model_validate(dict(row))


def admin_user(user: User = Depends(current_user)) -> User:
    """Require the administrator role at the API boundary."""
    if user.role != "admin":
        raise HTTPException(403, "Administrator access is required.")
    return user
