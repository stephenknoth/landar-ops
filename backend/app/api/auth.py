"""Bootstrap, authentication and password lifecycle routes."""

import hashlib
import time

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from app.core.database import connect
from app.core.security import current_user, hash_password, start_session, verify_password
from app.models.schemas import CreateUser, Login, Message, PasswordChange, Status, User
from app.services.operations import audit

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.get("/status")
def status() -> Status:
    """Indicate whether the first administrator must be created."""
    with connect() as db:
        return Status(setup_required=not bool(db.execute("SELECT 1 FROM users LIMIT 1").fetchone()))


@router.post("/setup", status_code=201)
def setup(payload: CreateUser, response: Response) -> User:
    """Create the first admin atomically; close setup permanently afterward."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT 1 FROM users LIMIT 1").fetchone():
            raise HTTPException(409, "Setup is already complete. Please sign in.")
        cursor = db.execute(
            "INSERT INTO users(name, email, password_hash, role) VALUES (?, ?, ?, 'admin')",
            (payload.name, str(payload.email).lower(), hash_password(payload.password)),
        )
        user = User(
            id=int(cursor.lastrowid or 0),
            name=payload.name,
            email=str(payload.email).lower(),
            role="admin",
            active=True,
        )
        audit(db, user, "Workspace initialized", "First administrator")
    start_session(response, user.id)
    return user


@router.post("/login")
def login(payload: Login, request: Request, response: Response) -> User:
    """Authenticate with persisted throttling and a generic failure response."""
    now = int(time.time())
    ip = request.client.host if request.client else "unknown"
    identifiers = [f"email:{str(payload.email).lower()}", f"ip:{ip}"]
    with connect() as db:
        for identifier in identifiers:
            attempt = db.execute(
                "SELECT * FROM login_attempts WHERE identifier = ?", (identifier,)
            ).fetchone()
            limit = 10 if identifier.startswith("email:") else 100
            if attempt and attempt["expires_at"] > now and attempt["failures"] >= limit:
                raise HTTPException(429, "Too many sign-in attempts. Try again in 15 minutes.")
        row = db.execute(
            "SELECT * FROM users WHERE email = ?", (str(payload.email).lower(),)
        ).fetchone()
        # Use the KDF even for unknown accounts to avoid a fast account-enumeration path.
        encoded = row["password_hash"] if row else "00" * 16 + ":" + "00" * 64
        valid = verify_password(payload.password, encoded)
        if not row or not valid or not row["active"]:
            for identifier in identifiers:
                db.execute(
                    "INSERT INTO login_attempts VALUES (?, 1, ?) ON CONFLICT(identifier) DO UPDATE SET "
                    "failures = CASE WHEN expires_at < ? THEN 1 ELSE failures + 1 END, "
                    "expires_at = CASE WHEN expires_at < ? THEN ? ELSE expires_at END",
                    (identifier, now + 900, now, now, now + 900),
                )
            user = None
        else:
            user = User.model_validate(
                {key: row[key] for key in ("id", "name", "email", "role", "active")}
            )
            db.execute("DELETE FROM login_attempts WHERE identifier = ?", (identifiers[0],))
    if user is None:
        raise HTTPException(401, "The email or password is incorrect.")
    start_session(response, user.id)
    return user


@router.get("/me")
def me(user: User = Depends(current_user)) -> User:
    """Return the signed-in account."""
    return user


@router.post("/logout")
def logout(request: Request, response: Response) -> Message:
    """Revoke the current session and clear its cookie."""
    token = request.cookies.get("landar_session", "")
    with connect() as db:
        db.execute(
            "DELETE FROM sessions WHERE token_hash = ?",
            (hashlib.sha256(token.encode()).hexdigest(),),
        )
    response.delete_cookie("landar_session", httponly=True, samesite="strict")
    return Message(message="Signed out.")


@router.post("/password")
def change_password(
    payload: PasswordChange, response: Response, user: User = Depends(current_user)
) -> Message:
    """Change the current password and revoke every previous session."""
    with connect() as db:
        row = db.execute("SELECT password_hash FROM users WHERE id = ?", (user.id,)).fetchone()
        if not verify_password(payload.current_password, row["password_hash"]):
            raise HTTPException(400, "The current password is incorrect.")
        db.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (hash_password(payload.new_password), user.id),
        )
        db.execute("DELETE FROM sessions WHERE user_id = ?", (user.id,))
        audit(db, user, "Password changed", user.email)
    start_session(response, user.id)
    return Message(message="Password updated. Other sessions were signed out.")
