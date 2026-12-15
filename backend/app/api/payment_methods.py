"""Shared payment-method lookup and administrator-only configuration."""

import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from app.core.database import connect
from app.core.security import admin_user, current_user
from app.models.schemas import PaymentMethod, PaymentMethodInput, PaymentMethodUpdate, User
from app.services.operations import audit

router = APIRouter(prefix="/api", tags=["Payment methods"])


@router.get("/payment-methods")
def list_payment_methods(user: User = Depends(current_user)) -> list[PaymentMethod]:
    """Include inactive methods so historical expenses retain a readable name."""
    with connect() as db:
        return [
            PaymentMethod.model_validate(dict(row))
            for row in db.execute(
                "SELECT * FROM payment_methods ORDER BY active DESC, name COLLATE NOCASE"
            )
        ]


@router.post("/admin/payment-methods", status_code=201)
def create_payment_method(
    payload: PaymentMethodInput, user: User = Depends(admin_user)
) -> PaymentMethod:
    """Create a named method without changing existing expenses."""
    try:
        with connect() as db:
            cursor = db.execute(
                "INSERT INTO payment_methods(name, default_paid_by, payment_source, active) VALUES (?, ?, ?, ?)",
                (payload.name, payload.default_paid_by, payload.payment_source, payload.active),
            )
            method = PaymentMethod.model_validate(
                dict(
                    db.execute(
                        "SELECT * FROM payment_methods WHERE id = ?", (cursor.lastrowid,)
                    ).fetchone()
                )
            )
            audit(
                db, user, "Payment method created", f"Payment method #{method.id} · {method.name}"
            )
            return method
    except sqlite3.IntegrityError as error:
        raise HTTPException(409, "A payment method with this name already exists.") from error


@router.put("/admin/payment-methods/{method_id}")
def update_payment_method(
    method_id: int, payload: PaymentMethodUpdate, user: User = Depends(admin_user)
) -> PaymentMethod:
    """Rename or deactivate a method while preserving expense links and values."""
    try:
        with connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT * FROM payment_methods WHERE id = ?", (method_id,)).fetchone()
            if not row:
                raise HTTPException(404, "Payment method not found.")
            if row["revision"] != payload.revision:
                raise HTTPException(409, "This payment method changed. Refresh and try again.")
            db.execute(
                "UPDATE payment_methods SET name = ?, default_paid_by = ?, payment_source = ?, active = ?, "
                "revision = revision + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
                (
                    payload.name,
                    payload.default_paid_by,
                    payload.payment_source,
                    payload.active,
                    method_id,
                ),
            )
            method = PaymentMethod.model_validate(
                dict(
                    db.execute(
                        "SELECT * FROM payment_methods WHERE id = ?", (method_id,)
                    ).fetchone()
                )
            )
            action = "Payment method updated"
            if bool(row["active"]) != payload.active:
                action = (
                    "Payment method reactivated" if payload.active else "Payment method deactivated"
                )
            audit(db, user, action, f"Payment method #{method.id} · {method.name}")
            return method
    except sqlite3.IntegrityError as error:
        raise HTTPException(409, "A payment method with this name already exists.") from error
