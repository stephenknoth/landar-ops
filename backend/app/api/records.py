"""Shared business records, administrator approvals and contribution totals."""

import base64
from datetime import date

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Response

from app.core.database import connect
from app.core.security import current_user
from app.models.schemas import (
    Entry,
    ExpenseEntry,
    Kind,
    Message,
    Record,
    RecordCreate,
    RecordUpdate,
    Summary,
    User,
)
from app.services.dropdowns import read_dropdown_values, save_record_dropdowns
from app.services.operations import audit, read_record, summarize

router = APIRouter(prefix="/api", tags=["Operations"])


@router.get("/records")
def list_records(kind: Kind | None = None, user: User = Depends(current_user)) -> list[Record]:
    """Return all shared business records, optionally filtered by domain."""
    with connect() as db:
        db.execute("BEGIN")
        dropdown_values = read_dropdown_values(db)
        rows = db.execute(
            "SELECT * FROM record_details WHERE (? IS NULL OR kind = ?) ORDER BY id DESC",
            (kind, kind),
        )
        return [read_record(row, dropdown_values.get(row["id"])) for row in rows]


@router.get("/records/{record_id}/receipt", response_class=Response)
def receipt(record_id: int, user: User = Depends(current_user)) -> Response:
    """Serve a single shared receipt, keeping images out of record lists."""
    with connect() as db:
        row = db.execute("SELECT jpeg FROM receipts WHERE record_id = ?", (record_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Receipt not found.")
    return Response(
        row["jpeg"],
        media_type="image/jpeg",
        headers={"Content-Security-Policy": "default-src 'none'; sandbox"},
    )


@router.post("/records", status_code=201)
def create_record(
    payload: RecordCreate | Entry = Body(), user: User = Depends(current_user)
) -> Record:
    """Create an attributed record and enforce administrator approval authority."""
    data = payload.data if isinstance(payload, RecordCreate) else payload
    if (
        isinstance(data, ExpenseEntry)
        and user.role != "admin"
        and data.reimbursement_status in ("Approved", "Paid", "Rejected")
    ):
        raise HTTPException(403, "Only administrators can approve, reject or pay reimbursements.")
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        if isinstance(data, ExpenseEntry) and data.payment_method_id is not None:
            method = db.execute(
                "SELECT active FROM payment_methods WHERE id = ?", (data.payment_method_id,)
            ).fetchone()
            if not method:
                raise HTTPException(422, "The selected payment method does not exist.")
            if not method["active"]:
                raise HTTPException(
                    422,
                    "The selected payment method is inactive. Choose an active method or leave it unassigned.",
                )
        cursor = db.execute(
            "INSERT INTO records(kind, payload, created_by, updated_by) VALUES (?, ?, ?, ?)",
            (
                data.kind,
                data.model_dump_json(),
                user.id,
                user.id,
            ),
        )
        assert cursor.lastrowid is not None
        if isinstance(payload, RecordCreate) and payload.receipt_jpeg:
            db.execute(
                "INSERT INTO receipts VALUES (?, ?)",
                (cursor.lastrowid, base64.b64decode(payload.receipt_jpeg)),
            )
        save_record_dropdowns(
            db,
            cursor.lastrowid,
            data,
            payload.dropdown_values if isinstance(payload, RecordCreate) else None,
            payload.dropdown_revision if isinstance(payload, RecordCreate) else None,
            user,
        )
        audit(db, user, f"{data.kind.title()} record created", f"Record #{cursor.lastrowid}")
        return read_record(
            db.execute("SELECT * FROM record_details WHERE id = ?", (cursor.lastrowid,)).fetchone(),
            read_dropdown_values(db, cursor.lastrowid).get(cursor.lastrowid),
        )


@router.put("/records/{record_id}")
def update_record(
    record_id: int, payload: RecordUpdate, user: User = Depends(current_user)
) -> Record:
    """Update a shared record without overwriting another user's newer edit."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT * FROM records WHERE id = ?", (record_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Record not found.")
        old = read_record(row, read_dropdown_values(db, record_id).get(record_id))
        if old.revision != payload.revision:
            raise HTTPException(
                409, "This record was changed by another user. Refresh and try again."
            )
        data = payload.data
        if old.data.kind != data.kind:
            raise HTTPException(422, "A record's type cannot be changed.")
        if isinstance(data, ExpenseEntry) and data.payment_method_id is not None:
            method = db.execute(
                "SELECT active FROM payment_methods WHERE id = ?", (data.payment_method_id,)
            ).fetchone()
            if not method:
                raise HTTPException(422, "The selected payment method does not exist.")
            if (
                not method["active"]
                and isinstance(old.data, ExpenseEntry)
                and old.data.payment_method_id != data.payment_method_id
            ):
                raise HTTPException(
                    422,
                    "The selected payment method is inactive. Choose an active method or leave it unassigned.",
                )
        if (
            isinstance(data, ExpenseEntry)
            and isinstance(old.data, ExpenseEntry)
            and user.role != "admin"
        ):
            if old.data.reimbursement_status in (
                "Approved",
                "Paid",
                "Rejected",
            ) or data.reimbursement_status in ("Approved", "Paid", "Rejected"):
                if data != old.data or payload.receipt_jpeg is not None:
                    raise HTTPException(
                        403, "An administrator must change an approved, paid or rejected expense."
                    )
        save_record_dropdowns(
            db, record_id, data, payload.dropdown_values, payload.dropdown_revision, user, old
        )
        if payload.receipt_jpeg is not None:
            if payload.receipt_jpeg:
                db.execute(
                    "INSERT OR REPLACE INTO receipts VALUES (?, ?)",
                    (record_id, base64.b64decode(payload.receipt_jpeg)),
                )
            else:
                db.execute("DELETE FROM receipts WHERE record_id = ?", (record_id,))
        db.execute(
            "UPDATE records SET payload = ?, updated_by = ?, revision = revision + 1, "
            "updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
            (data.model_dump_json(), user.id, record_id),
        )
        audit(db, user, f"{data.kind.title()} record updated", f"Record #{record_id}")
        return read_record(
            db.execute("SELECT * FROM record_details WHERE id = ?", (record_id,)).fetchone(),
            read_dropdown_values(db, record_id).get(record_id),
        )


@router.delete("/records/{record_id}")
def delete_record(
    record_id: int, revision: int = Query(ge=1), user: User = Depends(current_user)
) -> Message:
    """Delete shared records with a revision check and a durable audit event."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT * FROM records WHERE id = ?", (record_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Record not found.")
        old = read_record(row)
        if old.revision != revision:
            raise HTTPException(409, "This record changed. Refresh before deleting it.")
        if (
            isinstance(old.data, ExpenseEntry)
            and old.data.reimbursement_status in ("Approved", "Paid", "Rejected")
            and user.role != "admin"
        ):
            raise HTTPException(
                403, "An administrator must delete an approved, paid or rejected expense."
            )
        db.execute("DELETE FROM records WHERE id = ?", (record_id,))
        audit(db, user, f"{old.data.kind.title()} record deleted", f"Record #{record_id}")
    return Message(message="Record deleted.")


@router.get("/summary")
def summary(
    start: date | None = None, end: date | None = None, user: User = Depends(current_user)
) -> Summary:
    """Calculate date-bounded business activity and current asset holdings."""
    if start and end and start > end:
        raise HTTPException(422, "The start date must be before the end date.")
    with connect() as db:
        records = [read_record(row) for row in db.execute("SELECT * FROM records")]
    return summarize(records, start, end)
