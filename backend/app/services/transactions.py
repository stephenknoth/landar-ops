"""Square parsing and exact transaction aggregation."""

import csv
import io
import json
import sqlite3
from collections import Counter
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from pydantic import ValidationError

from app.models.transactions import (
    Classification,
    Event,
    Financials,
    ImportIssue,
    ImportPreview,
    ImportRow,
    SquareTransactionDetails,
    SquareTransactionRow,
    Transaction,
    TransactionInput,
)


def read_event(row: sqlite3.Row) -> Event:
    """Deserialize an event."""
    return Event(
        **{key: row[key] for key in row.keys() if key != "payload"}, **json.loads(row["payload"])
    )


def read_transaction(row: sqlite3.Row) -> Transaction:
    """Deserialize transaction and optional Square details."""
    data = TransactionInput.model_validate_json(row["payload"])
    return Transaction(
        **data.model_dump(),
        **{
            key: row[key]
            for key in (
                "id",
                "source_id",
                "external_id",
                "import_id",
                "revision",
                "created_by",
                "updated_by",
                "updated_at",
            )
        },
        square_details=SquareTransactionDetails.model_validate_json(row["details"])
        if row["details"]
        else None,
    )


TRANSACTION_QUERY = """SELECT transactions.*, square_transaction_details.payload AS details
FROM transactions LEFT JOIN square_transaction_details
ON transactions.id = square_transaction_details.transaction_id"""


def list_transactions(db: sqlite3.Connection) -> list[Transaction]:
    """Retrieve normalized sales and source metadata."""
    return [read_transaction(row) for row in db.execute(TRANSACTION_QUERY + " ORDER BY id DESC")]


def validate_classification(
    db: sqlite3.Connection, value: Classification, previous: Classification | None = None
) -> None:
    """Validate associations and configurable revenue stream choices."""
    if (
        value.event_id is not None
        and not db.execute("SELECT 1 FROM events WHERE id = ?", (value.event_id,)).fetchone()
    ):
        raise HTTPException(422, "Selected event does not exist.")
    if (
        value.project_revenue_id is not None
        and not db.execute(
            "SELECT 1 FROM records WHERE id = ? AND kind = 'revenue' AND json_extract(payload, '$.receipt_mode') = 'Transaction-backed'",
            (value.project_revenue_id,),
        ).fetchone()
    ):
        raise HTTPException(422, "Choose a transaction-backed project.")
    if (
        value.revenue_stream
        and (previous is None or previous.revenue_stream != value.revenue_stream)
        and not db.execute(
            """SELECT 1 FROM dropdown_options o JOIN dropdown_lists l ON l.id = o.dropdown_list_id
        JOIN dropdown_assignments a ON a.dropdown_list_id = l.id
        WHERE a.kind = 'revenue' AND a.target_field = 'revenue_stream'
        AND o.value = ? AND o.active AND l.active AND a.active""",
            (value.revenue_stream,),
        ).fetchone()
    ):
        raise HTTPException(422, "Choose an active revenue stream.")


def parse_square(row: dict[str, str]) -> SquareTransactionRow:
    """Normalize a completed, non-split Square payment."""
    amounts = {
        key: Decimal(row[key].replace("$", "").replace(",", ""))
        for key in (
            "Gross Sales",
            "Discounts",
            "Net Sales",
            "Tax",
            "Tip",
            "Total Collected",
            "Fees",
            "Net Total",
            "Partial Refunds",
            "Card",
            "Cash",
            "Square Gift Card",
            "Other Tender",
            "Cash App",
            "Service Charges",
            "Gift Card Sales",
            "Third Party Fees",
            "International Fee",
        )
    }
    methods = [
        key
        for key in ("Card", "Cash", "Square Gift Card", "Other Tender", "Cash App")
        if amounts[key]
    ]
    if (
        row["Event Type"] != "Payment"
        or row["Transaction Status"] != "Complete"
        or any(
            amounts[key]
            for key in (
                "Partial Refunds",
                "Service Charges",
                "Gift Card Sales",
                "Third Party Fees",
                "International Fee",
            )
        )
        or len(methods) > 1
        or sum(amounts[key] for key in methods) != amounts["Total Collected"]
    ):
        raise ValueError("Unsupported refund, split payment or payment format.")
    zones = {
        "Pacific Time (US & Canada)": "America/Los_Angeles",
        "Mountain Time (US & Canada)": "America/Denver",
        "Central Time (US & Canada)": "America/Chicago",
        "Eastern Time (US & Canada)": "America/New_York",
    }
    timestamp = datetime.fromisoformat(row["Date"] + "T" + row["Time"]).replace(
        tzinfo=ZoneInfo(zones[row["Time Zone"]])
    )
    return SquareTransactionRow(
        data=TransactionInput(
            timestamp=timestamp,
            business_date=timestamp.date(),
            channel=row["Channel"] or row["Source"],
            payment_methods=methods or ["None"],
            description=row["Description"],
            gross_sales=amounts["Gross Sales"],
            discounts=-amounts["Discounts"],
            net_sales=amounts["Net Sales"],
            tax=amounts["Tax"],
            tips=amounts["Tip"],
            total_collected=amounts["Total Collected"],
            processing_fees=-amounts["Fees"],
            net_proceeds=amounts["Net Total"],
        ),
        details=SquareTransactionDetails(
            payment_id=row["Payment ID"],
            transaction_id=row["Transaction ID"],
            location=row["Location"],
            description=row["Description"],
            deposit_id=row["Deposit ID"],
            deposit_date=row["Deposit Date"],
            deposit_details=row["Deposit Details"],
            source=row["Source"],
            card_entry_method=row["Card Entry Methods"],
        ),
    )


def financial_totals(rows: list[TransactionInput]) -> Financials:
    """Sum normalized payments without floating point arithmetic."""
    return Financials.model_validate(
        {
            key: sum((getattr(row, key) for row in rows), Decimal(0))
            for key in Financials.model_fields
        }
    )


def preview_square(db: sqlite3.Connection, csv_text: str) -> ImportPreview:
    """Parse and compare source data against current stored payments."""
    reader = csv.DictReader(io.StringIO(csv_text.lstrip("\ufeff")), strict=True)
    rows: list[ImportRow] = []
    issues: list[ImportIssue] = []
    existing = {t.external_id: t for t in list_transactions(db) if t.source_id == 1}
    existing_transaction_ids = {
        t.square_details.transaction_id: t.external_id
        for t in existing.values()
        if t.square_details is not None
    }
    try:
        raw = list(reader)
    except csv.Error as exc:
        return ImportPreview(
            rows=[],
            issues=[ImportIssue(row=reader.line_num, message=str(exc))],
            totals=Financials(),
        )
    counts = Counter(row.get("Transaction ID") for row in raw)
    payments = Counter(row.get("Payment ID") for row in raw)
    for number, row in enumerate(raw, 2):
        try:
            if counts[row.get("Transaction ID")] > 1 or payments[row.get("Payment ID")] > 1:
                raise ValueError("Repeated transaction/payment identifier or split payment.")
            incoming = parse_square(row)
            if (
                incoming.details.transaction_id in existing_transaction_ids
                and existing_transaction_ids[incoming.details.transaction_id]
                != incoming.details.payment_id
            ):
                raise ValueError(
                    "Transaction identifier already belongs to another payment; review split payment."
                )
            previous = existing.get(incoming.details.payment_id)
            state: Literal["new", "unchanged", "changed"] = "new"
            if previous:
                current = TransactionInput.model_validate(
                    previous.model_dump(include=set(TransactionInput.model_fields))
                )
                source_fields = set(TransactionInput.model_fields) - set(
                    Classification.model_fields
                )
                state = (
                    "unchanged"
                    if (
                        current.model_dump(include=source_fields)
                        == incoming.data.model_dump(include=source_fields)
                        and previous.square_details == incoming.details
                    )
                    else "changed"
                )
            rows.append(ImportRow(row=number, incoming=incoming, state=state, previous=previous))
        except (
            ValueError,
            KeyError,
            InvalidOperation,
            TypeError,
            AttributeError,
            ValidationError,
        ) as exc:
            issues.append(ImportIssue(row=number, message=str(exc)))
    if not raw:
        issues.append(ImportIssue(row=1, message="The file has no payment rows."))
    return ImportPreview(
        rows=rows, issues=issues, totals=financial_totals([r.incoming.data for r in rows])
    )
