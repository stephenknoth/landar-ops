"""Administrator account management and audit history."""

import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from app.core.database import connect
from app.core.security import admin_user, hash_password
from app.models.schemas import AuditEntry, CreateUser, UpdateUser, User
from app.services.operations import audit

router = APIRouter(prefix="/api/admin", tags=["Administration"])


@router.get("/users")
def list_users(user: User = Depends(admin_user)) -> list[User]:
    """List workspace accounts without password hashes."""
    with connect() as db:
        return [
            User.model_validate(dict(row))
            for row in db.execute(
                "SELECT id, name, email, role, active FROM users ORDER BY name COLLATE NOCASE"
            )
        ]


@router.post("/users", status_code=201)
def create_user(payload: CreateUser, user: User = Depends(admin_user)) -> User:
    """Create a user with an administrator-assigned initial password."""
    try:
        with connect() as db:
            cursor = db.execute(
                "INSERT INTO users(name, email, password_hash, role) VALUES (?, ?, ?, ?)",
                (
                    payload.name,
                    str(payload.email).lower(),
                    hash_password(payload.password),
                    payload.role,
                ),
            )
            created = User(
                id=int(cursor.lastrowid or 0),
                name=payload.name,
                email=str(payload.email).lower(),
                role=payload.role,
                active=True,
            )
            audit(db, user, "User created", created.email)
            return created
    except sqlite3.IntegrityError as error:
        raise HTTPException(409, "A user with this email already exists.") from error


@router.put("/users/{user_id}")
def update_user(user_id: int, payload: UpdateUser, user: User = Depends(admin_user)) -> User:
    """Update access while preserving an active administrator."""
    try:
        with connect() as db:
            db.execute("BEGIN IMMEDIATE")
            existing = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            if not existing:
                raise HTTPException(404, "User not found.")
            if user_id == user.id and (not payload.active or payload.role != "admin"):
                raise HTTPException(409, "You cannot deactivate or demote your own admin account.")
            if (
                existing["role"] == "admin"
                and existing["active"]
                and (not payload.active or payload.role != "admin")
            ):
                count = db.execute(
                    "SELECT COUNT(*) FROM users WHERE role = 'admin' AND active = 1"
                ).fetchone()[0]
                if count <= 1:
                    raise HTTPException(409, "At least one active administrator is required.")
            db.execute(
                "UPDATE users SET name = ?, email = ?, role = ?, active = ? WHERE id = ?",
                (
                    payload.name,
                    str(payload.email).lower(),
                    payload.role,
                    payload.active,
                    user_id,
                ),
            )
            if payload.password:
                db.execute(
                    "UPDATE users SET password_hash = ? WHERE id = ?",
                    (hash_password(payload.password), user_id),
                )
            if payload.password or not payload.active or payload.role != existing["role"]:
                db.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
            audit(
                db,
                user,
                "User updated" + ("; password reset" if payload.password else ""),
                str(payload.email),
            )
            return User(
                id=user_id,
                name=payload.name,
                email=str(payload.email).lower(),
                role=payload.role,
                active=payload.active,
            )
    except sqlite3.IntegrityError as error:
        raise HTTPException(409, "A user with this email already exists.") from error


@router.get("/audit")
def audit_history(user: User = Depends(admin_user), limit: int = 100) -> list[AuditEntry]:
    """Return the most recent attributed changes, newest first."""
    with connect() as db:
        return [
            AuditEntry.model_validate(dict(row))
            for row in db.execute(
                "SELECT * FROM audit ORDER BY id DESC LIMIT ?", (min(max(limit, 1), 500),)
            )
        ]
