"""Record serialization, audit attribution and workbook calculations."""

import sqlite3
from datetime import date
from decimal import Decimal

from pydantic import TypeAdapter

from app.models.schemas import (
    AssetEntry,
    Contribution,
    Entry,
    ExpenseEntry,
    Record,
    RevenueEntry,
    Summary,
    TimeEntry,
    User,
)
from app.models.transactions import Transaction


def read_record(row: sqlite3.Row, dropdown_values: dict[int, int] | None = None) -> Record:
    """Validate a stored payload before exposing it to clients."""
    return Record(
        id=row["id"],
        data=TypeAdapter(Entry).validate_json(row["payload"]),
        created_by=row["created_by"],
        updated_by=row["updated_by"],
        updated_at=row["updated_at"],
        revision=row["revision"],
        source=row["source"],
        has_receipt=row["has_receipt"] if "has_receipt" in row.keys() else False,
        dropdown_values=dropdown_values or {},
    )


def audit(db: sqlite3.Connection, user: User, action: str, target: str) -> None:
    """Append an attributed action in the same transaction as a mutation."""
    db.execute(
        "INSERT INTO audit(actor, action, target) VALUES (?, ?, ?)",
        (
            f"{user.name} ({user.email})",
            action,
            target,
        ),
    )


def summarize(
    records: list[Record],
    start: date | None,
    end: date | None,
    transactions: list[Transaction] | None = None,
) -> Summary:
    """Reproduce workbook contribution formulas with exact decimal arithmetic."""
    contributions: dict[str, Contribution] = {}
    expenses = revenue = project_contribution = asset_value = Decimal(0)
    asset_count = pending = 0
    for record in records:
        entry = record.data
        if isinstance(entry, AssetEntry):
            # Asset values are totals per register row, not unit prices or period cash flows.
            asset_value += entry.current_market_value
            asset_count += entry.quantity
            continue
        if (start and entry.date < start) or (end and entry.date > end):
            continue
        if isinstance(entry, TimeEntry):
            item = contributions.setdefault(entry.partner, Contribution(partner=entry.partner))
            item.hours += entry.hours
            item.time_value += entry.hours * entry.hourly_rate
            item.compensation_paid += entry.compensation_paid
        elif isinstance(entry, ExpenseEntry):
            expenses += entry.amount
            item = contributions.setdefault(entry.paid_by, Contribution(partner=entry.paid_by))
            if entry.payment_source == "Personal":
                item.personal_expenses += entry.amount
                if entry.financial_treatment == "Capital Contribution":
                    item.capital_contributions += entry.amount
                if entry.financial_treatment == "Reimbursement":
                    if entry.reimbursement_status == "Approved":
                        item.reimbursements_owed += entry.amount
                    elif entry.reimbursement_status == "Pending":
                        pending += 1
        elif isinstance(entry, RevenueEntry):
            if entry.receipt_mode == "Manual":
                revenue += entry.amount_received
            project_contribution += (
                entry.amount_received - entry.direct_expenses - entry.member_compensation
            )
            item = contributions.setdefault(
                entry.generated_by, Contribution(partner=entry.generated_by)
            )
            if entry.receipt_mode == "Manual":
                item.revenue_generated += entry.amount_received
    fees = Decimal(0)
    for transaction in transactions or []:
        if (start and transaction.business_date < start) or (
            end and transaction.business_date > end
        ):
            continue
        revenue += transaction.net_sales
        fees += transaction.processing_fees
        if transaction.partner:
            item = contributions.setdefault(
                transaction.partner, Contribution(partner=transaction.partner)
            )
            item.revenue_generated += transaction.net_sales
    hours = sum((item.hours for item in contributions.values()), Decimal(0))
    for item in contributions.values():
        item.hours_percentage = item.hours / hours if hours else Decimal(0)
    return Summary(
        total_hours=hours,
        transaction_processing_fees=fees,
        time_value=sum((item.time_value for item in contributions.values()), Decimal(0)),
        expenses=expenses,
        revenue_received=revenue,
        project_contribution=project_contribution,
        reimbursements_owed=sum(
            (item.reimbursements_owed for item in contributions.values()), Decimal(0)
        ),
        asset_value=asset_value,
        asset_count=asset_count,
        pending_reimbursements=pending,
        contributions=sorted(contributions.values(), key=lambda item: item.partner.casefold()),
    )
