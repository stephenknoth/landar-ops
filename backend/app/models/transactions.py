"""Contracts for events, sales and reviewed Square imports."""

from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import Field, model_validator

from app.models.schemas import Model, Money, Name, Text


class EventInput(Model):
    """Editable business event."""

    name: Name
    start_date: date
    end_date: date
    location: Text = ""
    notes: Text = ""
    revenue_stream: Text = ""

    @model_validator(mode="after")
    def date_range(self) -> "EventInput":
        """Validate the event period."""
        if self.end_date < self.start_date:
            raise ValueError("End date must be on or after start date.")
        return self


class Event(EventInput):
    """Persisted event with revision and attribution."""

    id: int
    revision: int
    created_by: int
    updated_by: int
    updated_at: str


class EventUpdate(EventInput):
    """Revision-checked event edit."""

    revision: int


class TransactionSource(Model):
    """Originating system."""

    id: int
    name: str


class Classification(Model):
    """Business attribution independent of payment source."""

    event_id: int | None = None
    revenue_stream: Text = ""
    partner: Text = ""
    project_revenue_id: int | None = None
    notes: Text = ""


class Financials(Model):
    """Exact amounts, with discounts and fees represented as positive costs."""

    gross_sales: Money = Decimal(0)
    discounts: Money = Decimal(0)
    net_sales: Money = Decimal(0)
    tax: Money = Decimal(0)
    tips: Money = Decimal(0)
    total_collected: Money = Decimal(0)
    processing_fees: Money = Decimal(0)
    net_proceeds: Money = Decimal(0)


class TransactionInput(Financials, Classification):
    """Normalized payment."""

    timestamp: datetime
    business_date: date
    currency: Literal["USD"] = "USD"
    type: Literal["Payment"] = "Payment"
    status: Literal["Complete"] = "Complete"
    channel: Name
    payment_methods: list[Name] = Field(min_length=1)
    description: Text = ""

    @model_validator(mode="after")
    def reconcile(self) -> "TransactionInput":
        """Ensure supported payment amounts reconcile."""
        if (
            self.gross_sales - self.discounts != self.net_sales
            or self.net_sales + self.tax + self.tips != self.total_collected
            or self.total_collected - self.processing_fees != self.net_proceeds
        ):
            raise ValueError("Sales, collected total and proceeds must reconcile.")
        return self


class SquareTransactionDetails(Model):
    """Square metadata relevant to reconciliation."""

    payment_id: Name
    transaction_id: Name
    location: Text
    description: Text
    deposit_id: Text
    deposit_date: Text
    deposit_details: Text
    source: Text
    card_entry_method: Text


class SquareTransactionRow(Model):
    """Parsed source payment and its metadata."""

    data: TransactionInput
    details: SquareTransactionDetails


class Transaction(TransactionInput):
    """Stored sale with provenance and revision."""

    id: int
    source_id: int
    external_id: str | None
    import_id: int | None
    revision: int
    created_by: int
    updated_by: int
    updated_at: str
    square_details: SquareTransactionDetails | None = None


class TransactionUpdate(TransactionInput):
    """Revision-checked manual edit or imported classification edit."""

    revision: int


class ImportRequest(Model):
    """Square CSV text supplied by the client."""

    filename: Name
    csv_text: str = Field(min_length=1, max_length=5_000_000)
    source_id: Literal[1] = 1


class ImportRow(Model):
    """Source row, duplicate state and previous values."""

    row: int
    incoming: SquareTransactionRow
    state: Literal["new", "unchanged", "changed"]
    previous: Transaction | None = None


class ImportIssue(Model):
    """Unsupported or invalid source row."""

    row: int
    message: str


class ImportPreview(Model):
    """Validated import preview."""

    rows: list[ImportRow]
    issues: list[ImportIssue]
    totals: Financials


class ImportSelection(Classification):
    """Explicit selection and reviewed version of an incoming payment."""

    row: int
    expected_revision: int | None = None
    confirm_update: bool = False
    new_event_key: str | None = None


class ImportConfirm(ImportRequest):
    """Reviewed import choices, including proposed event definitions."""

    selections: list[ImportSelection]
    new_events: dict[str, EventInput] = Field(default_factory=dict)


class TransactionImport(Model):
    """Persisted import result."""

    id: int
    filename: str
    source_id: int
    created_by: int
    created_at: str
    inserted: int
    updated: int
    skipped: int


class ReceiptConversion(Model):
    """Explicit project receipt conversion and selected payment revisions."""

    revision: int
    payments: dict[int, int]
    confirmed: bool
