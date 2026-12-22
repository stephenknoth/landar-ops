"""Authenticated event, sales and import endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.database import connect
from app.core.security import current_user
from app.models.schemas import Message, RevenueEntry, User
from app.models.transactions import (
    Classification,
    Event,
    EventInput,
    EventUpdate,
    ImportConfirm,
    ImportPreview,
    ImportRequest,
    ReceiptConversion,
    Transaction,
    TransactionImport,
    TransactionInput,
    TransactionSource,
    TransactionUpdate,
)
from app.services.operations import audit, read_record
from app.services.transactions import (
    TRANSACTION_QUERY,
    list_transactions,
    preview_square,
    read_event,
    read_transaction,
    validate_classification,
)

router = APIRouter(prefix="/api", tags=["Transactions"])


@router.get("/events")
def events(user: User = Depends(current_user)) -> list[Event]:
    """List workspace events."""
    with connect() as db:
        return [read_event(row) for row in db.execute("SELECT * FROM events ORDER BY id DESC")]


@router.post("/events", status_code=201)
def create_event(data: EventInput, user: User = Depends(current_user)) -> Event:
    """Create an attributed event."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        validate_classification(db, Classification(revenue_stream=data.revenue_stream))
        event_id = db.execute(
            "INSERT INTO events(payload, created_by, updated_by) VALUES (?, ?, ?)",
            (data.model_dump_json(), user.id, user.id),
        ).lastrowid
        audit(db, user, "Event created", f"Event #{event_id}")
        return read_event(db.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone())


@router.put("/events/{event_id}")
def update_event(event_id: int, data: EventUpdate, user: User = Depends(current_user)) -> Event:
    """Update an event using its revision."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Event not found.")
        old = read_event(row)
        if old.revision != data.revision:
            raise HTTPException(409, "Event changed. Refresh and try again.")
        validate_classification(
            db,
            Classification(revenue_stream=data.revenue_stream),
            Classification(revenue_stream=old.revenue_stream),
        )
        db.execute(
            "UPDATE events SET payload = ?, updated_by = ?, revision = revision + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
            (data.model_dump_json(exclude={"revision"}), user.id, event_id),
        )
        audit(db, user, "Event updated", f"Event #{event_id}")
        return read_event(db.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone())


@router.delete("/events/{event_id}")
def delete_event(
    event_id: int, revision: int = Query(ge=1), user: User = Depends(current_user)
) -> Message:
    """Delete an unreferenced event."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute(
            "SELECT 1 FROM records WHERE event_id = ? UNION ALL SELECT 1 FROM transactions WHERE event_id = ?",
            (event_id, event_id),
        ).fetchone():
            raise HTTPException(409, "Event has associated records.")
        if not db.execute(
            "DELETE FROM events WHERE id = ? AND revision = ?", (event_id, revision)
        ).rowcount:
            raise HTTPException(409, "Event changed or was removed.")
        audit(db, user, "Event deleted", f"Event #{event_id}")
    return Message(message="Event deleted.")


@router.get("/transaction-sources")
def sources(user: User = Depends(current_user)) -> list[TransactionSource]:
    """List supported payment sources."""
    with connect() as db:
        return [
            TransactionSource(**dict(row))
            for row in db.execute("SELECT * FROM transaction_sources")
        ]


@router.get("/transactions")
def transactions(user: User = Depends(current_user)) -> list[Transaction]:
    """List sales, including source details."""
    with connect() as db:
        return list_transactions(db)


@router.post("/transactions", status_code=201)
def create_transaction(data: TransactionInput, user: User = Depends(current_user)) -> Transaction:
    """Record a manual sale."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        validate_classification(db, data)
        transaction_id = db.execute(
            "INSERT INTO transactions(source_id, payload, event_id, project_revenue_id, created_by, updated_by) VALUES (2, ?, ?, ?, ?, ?)",
            (data.model_dump_json(), data.event_id, data.project_revenue_id, user.id, user.id),
        ).lastrowid
        audit(db, user, "Transaction created", f"Transaction #{transaction_id}")
        return read_transaction(
            db.execute(
                TRANSACTION_QUERY + " WHERE transactions.id = ?", (transaction_id,)
            ).fetchone()
        )


@router.put("/transactions/{transaction_id}")
def update_transaction(
    transaction_id: int, data: TransactionUpdate, user: User = Depends(current_user)
) -> Transaction:
    """Edit a manual sale or imported attribution."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            TRANSACTION_QUERY + " WHERE transactions.id = ?", (transaction_id,)
        ).fetchone()
        if not row:
            raise HTTPException(404, "Transaction not found.")
        old = read_transaction(row)
        if old.revision != data.revision:
            raise HTTPException(409, "Transaction changed. Refresh and try again.")
        source_fields = set(TransactionInput.model_fields) - set(Classification.model_fields)
        if old.source_id != 2 and old.model_dump(include=source_fields) != data.model_dump(
            include=source_fields
        ):
            raise HTTPException(422, "Imported payment values can only change through import.")
        validate_classification(db, data, old)
        db.execute(
            "UPDATE transactions SET payload = ?, event_id = ?, project_revenue_id = ?, updated_by = ?, revision = revision + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
            (
                data.model_dump_json(exclude={"revision"}),
                data.event_id,
                data.project_revenue_id,
                user.id,
                transaction_id,
            ),
        )
        audit(db, user, "Transaction updated", f"Transaction #{transaction_id}")
        return read_transaction(
            db.execute(
                TRANSACTION_QUERY + " WHERE transactions.id = ?", (transaction_id,)
            ).fetchone()
        )


@router.get("/transaction-imports")
def import_history(user: User = Depends(current_user)) -> list[TransactionImport]:
    """Return import history."""
    with connect() as db:
        return [
            TransactionImport(**dict(row))
            for row in db.execute("SELECT * FROM transaction_imports ORDER BY id DESC")
        ]


@router.post("/transaction-imports/preview")
def preview(data: ImportRequest, user: User = Depends(current_user)) -> ImportPreview:
    """Validate CSV without writing any records."""
    with connect() as db:
        db.execute("BEGIN")
        return preview_square(db, data.csv_text)


@router.post("/transaction-imports/confirm", status_code=201)
def confirm(data: ImportConfirm, user: User = Depends(current_user)) -> TransactionImport:
    """Revalidate and atomically commit selected payments and events."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        reviewed = preview_square(db, data.csv_text)
        rows = {row.row: row for row in reviewed.rows}
        selections = {selection.row: selection for selection in data.selections}
        if len(selections) != len(data.selections) or not selections.keys() <= rows.keys():
            raise HTTPException(422, "Invalid or repeated import selection.")
        inserted = updated = 0
        import_id = db.execute(
            "INSERT INTO transaction_imports(filename, source_id, created_by, inserted, updated, skipped) VALUES (?, 1, ?, 0, 0, 0)",
            (data.filename, user.id),
        ).lastrowid
        event_ids: dict[str, int] = {}
        for number, selection in selections.items():
            row = rows[number]
            if row.state == "unchanged":
                continue
            if row.previous and (
                not selection.confirm_update or selection.expected_revision != row.previous.revision
            ):
                raise HTTPException(
                    409, "Payment changed. Review the latest preview before importing."
                )
            if not row.previous and selection.expected_revision is not None:
                raise HTTPException(409, "Payment no longer matches the preview.")
            if selection.new_event_key is not None:
                key = selection.new_event_key
                if selection.event_id is not None or key not in data.new_events:
                    raise HTTPException(422, "Invalid proposed event.")
                if key not in event_ids:
                    event = data.new_events[key]
                    validate_classification(db, Classification(revenue_stream=event.revenue_stream))
                    event_id = db.execute(
                        "INSERT INTO events(payload, created_by, updated_by) VALUES (?, ?, ?)",
                        (event.model_dump_json(), user.id, user.id),
                    ).lastrowid
                    assert event_id is not None
                    event_ids[key] = event_id
                    audit(db, user, "Event created", f"Event #{event_id}")
                selection.event_id = event_ids[key]
            validate_classification(db, selection, row.previous)
            payment = row.incoming.data.model_copy(
                update=selection.model_dump(include=set(Classification.model_fields))
            )
            transaction_id: int | None
            if row.previous:
                transaction_id = row.previous.id
                db.execute(
                    "UPDATE transactions SET payload = ?, event_id = ?, project_revenue_id = ?, import_id = ?, updated_by = ?, revision = revision + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
                    (
                        payment.model_dump_json(),
                        payment.event_id,
                        payment.project_revenue_id,
                        import_id,
                        user.id,
                        transaction_id,
                    ),
                )
                updated += 1
            else:
                transaction_id = db.execute(
                    "INSERT INTO transactions(source_id, external_id, payload, event_id, project_revenue_id, import_id, created_by, updated_by) VALUES (1, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        row.incoming.details.payment_id,
                        payment.model_dump_json(),
                        payment.event_id,
                        payment.project_revenue_id,
                        import_id,
                        user.id,
                        user.id,
                    ),
                ).lastrowid
                assert transaction_id is not None
                inserted += 1
            db.execute(
                "INSERT OR REPLACE INTO square_transaction_details VALUES (?, ?)",
                (transaction_id, row.incoming.details.model_dump_json()),
            )
            audit(db, user, "Transaction imported", f"Transaction #{transaction_id}")
        db.execute(
            "UPDATE transaction_imports SET inserted = ?, updated = ?, skipped = ? WHERE id = ?",
            (
                inserted,
                updated,
                len(reviewed.rows) + len(reviewed.issues) - inserted - updated,
                import_id,
            ),
        )
        audit(db, user, "Square import confirmed", f"Import #{import_id}")
        return TransactionImport(
            **dict(
                db.execute(
                    "SELECT * FROM transaction_imports WHERE id = ?", (import_id,)
                ).fetchone()
            )
        )


@router.post("/records/{record_id}/convert-receipts")
def convert_receipts(
    record_id: int, data: ReceiptConversion, user: User = Depends(current_user)
) -> Message:
    """Convert a manual project and link reviewed payments atomically."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT * FROM records WHERE id = ?", (record_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Project not found.")
        record = read_record(row)
        if (
            not isinstance(record.data, RevenueEntry)
            or record.data.receipt_mode != "Manual"
            or not data.confirmed
        ):
            raise HTTPException(422, "Confirm conversion of a manual project.")
        if record.revision != data.revision:
            raise HTTPException(409, "Project changed. Review conversion again.")
        payments = {payment.id: payment for payment in list_transactions(db)}
        for payment_id, revision in data.payments.items():
            payment = payments.get(payment_id)
            if (
                payment is None
                or payment.revision != revision
                or payment.project_revenue_id is not None
            ):
                raise HTTPException(409, "A selected payment changed. Review conversion again.")
            payload = TransactionInput.model_validate(
                payment.model_dump(include=set(TransactionInput.model_fields))
            )
            payload.project_revenue_id = record_id
            db.execute(
                "UPDATE transactions SET payload = ?, project_revenue_id = ?, revision = revision + 1, updated_by = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
                (payload.model_dump_json(), record_id, user.id, payment_id),
            )
            audit(db, user, "Transaction linked", f"Transaction #{payment_id}")
        record.data.receipt_mode = "Transaction-backed"
        db.execute(
            "UPDATE records SET payload = ?, revision = revision + 1, updated_by = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
            (record.data.model_dump_json(), user.id, record_id),
        )
        audit(db, user, "Project receipts converted", f"Record #{record_id}")
    return Message(message="Project receipts converted.")
