"""Typed request and response contracts shared by application routes."""

import base64
from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    HttpUrl,
    StringConstraints,
    field_validator,
    model_validator,
)


class Model(BaseModel):
    """Reject unexpected fields and normalize surrounding whitespace."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


Money = Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=2)]
Text = Annotated[str, Field(max_length=500)]
Name = Annotated[str, Field(min_length=1, max_length=120)]
Role = Literal["admin", "member"]
Password = Annotated[str, StringConstraints(strip_whitespace=False, max_length=256)]


class User(Model):
    """Public user details without credentials."""

    id: int
    name: str
    email: str
    role: Role
    active: bool


class Login(Model):
    """Account login credentials."""

    email: EmailStr
    password: Password = Field(min_length=1)


class CreateUser(Model):
    """New account including its initial password."""

    name: Name
    email: EmailStr
    password: Password = Field(min_length=12)
    role: Role = "member"


class UpdateUser(Model):
    """Administrator-controlled account settings."""

    name: Name
    email: EmailStr
    role: Role
    active: bool
    password: Password | None = Field(default=None, min_length=12)


class PasswordChange(Model):
    """Authenticated password replacement."""

    current_password: Password = Field(min_length=1)
    new_password: Password = Field(min_length=12)


class Status(Model):
    """Application initialization status."""

    setup_required: bool


class Message(Model):
    """Simple successful operation result."""

    message: str


class PaymentMethodInput(Model):
    """Administrator-configured payment method and expense defaults."""

    name: Name
    default_paid_by: str = Field(default="", max_length=120)
    payment_source: Literal["Business", "Personal"]
    active: bool = True


class PaymentMethodUpdate(PaymentMethodInput):
    """Update method defaults without overwriting another administrator's edit."""

    revision: int = Field(ge=1)


class PaymentMethod(PaymentMethodInput):
    """Persisted method, retained when inactive for historical expenses."""

    id: int
    revision: int
    updated_at: str


class TimeEntry(Model):
    """Time contribution and compensation."""

    kind: Literal["time"] = "time"
    event_id: int | None = None
    date: date
    partner: Name
    category: Name
    project: Text = ""
    description: Text = ""
    hours: Decimal = Field(gt=0, le=24, max_digits=6, decimal_places=2)
    hourly_rate: Money
    compensation_paid: Money = Decimal(0)
    notes: Text = ""


class ExpenseEntry(Model):
    """Expense funding, financial treatment and reimbursement."""

    kind: Literal["expense"] = "expense"
    event_id: int | None = None
    date: date
    paid_by: Name
    vendor: Name
    category: Name
    project: Text = ""
    description: Text = ""
    amount: Money
    payment_method_id: int | None = Field(default=None, ge=1, strict=True)
    payment_source: Literal["Business", "Personal"]
    financial_treatment: Literal[
        "Business Expense", "Reimbursement", "Capital Contribution", "Member Loan", "Pending Review"
    ]
    reimbursement_status: Literal["Not applicable", "Pending", "Approved", "Paid", "Rejected"]
    receipt_link: str = Field(default="", max_length=2000)
    notes: Text = ""

    @field_validator("receipt_link")
    @classmethod
    def safe_receipt(cls, value: str) -> str:
        """Permit only HTTP receipt links."""
        return str(HttpUrl(value)) if value else value

    @model_validator(mode="after")
    def consistent_reimbursement(self) -> "ExpenseEntry":
        """Keep reimbursement decisions attached to personally funded reimbursements."""
        if self.financial_treatment == "Reimbursement":
            if self.payment_source != "Personal" or self.reimbursement_status == "Not applicable":
                raise ValueError(
                    "Reimbursements require Personal funding and a reimbursement status."
                )
        elif self.reimbursement_status != "Not applicable":
            raise ValueError("Only reimbursements can have a reimbursement status.")
        if (
            self.financial_treatment in ("Capital Contribution", "Member Loan")
            and self.payment_source != "Personal"
        ):
            raise ValueError("Capital contributions and member loans must be personally funded.")
        return self


class RevenueEntry(Model):
    """Project revenue, receipts and direct costs."""

    kind: Literal["revenue"] = "revenue"
    event_id: int | None = None
    date: date
    revenue_stream: Name
    project: Text = ""
    client: Name
    generated_by: Name
    delivered_by: Name
    contract_value: Money
    amount_received: Money = Decimal(0)
    receipt_mode: Literal["Manual", "Transaction-backed"] = "Manual"
    direct_expenses: Money = Decimal(0)
    member_compensation: Money = Decimal(0)
    payment_status: Literal["Unpaid", "Partially paid", "Paid"]
    notes: Text = ""


class AssetEntry(Model):
    """Asset ownership, value and responsibility."""

    kind: Literal["asset"] = "asset"
    asset: Name
    category: Name
    quantity: int = Field(ge=1, le=1000000)
    legal_owner: Name
    assigned_user: Text = ""
    original_purchase_price: Money
    current_market_value: Money
    ownership_classification: Literal[
        "Personal - Shared Use",
        "Personal - Leased",
        "Capital Contribution",
        "Company-Owned",
        "Licensed",
        "Pending Decision",
        "Business-owned",
        "Personally-owned",
        "Shared",
        "Leased",
    ]
    purchase_date: date
    maintenance_responsibility: Text = ""
    insurance_responsibility: Text = ""
    notes: Text = ""


Entry = Annotated[TimeEntry | ExpenseEntry | RevenueEntry | AssetEntry, Field(discriminator="kind")]
Kind = Literal["time", "expense", "revenue", "asset"]


class DropdownOptionFields(Model):
    """Display settings for one choice; its stored value remains permanent."""

    label: Name
    sort_order: int = Field(default=0, ge=0, le=10000)
    active: bool = True


class DropdownOptionInput(DropdownOptionFields):
    """An existing option or a new choice in a list edit."""

    id: int | None = Field(default=None, ge=1, strict=True)


class DropdownOption(DropdownOptionFields):
    """Persisted choice, including its immutable value for existing fields."""

    id: int
    value: str


class DropdownAssignmentFields(Model):
    """Place a reusable list on a custom or supported descriptive field."""

    kind: Kind
    label: Name
    field_key: str = Field(default="", max_length=80, pattern=r"^[a-z0-9_]*$")
    target_field: Literal["category", "revenue_stream"] | None = None
    required: bool = False
    sort_order: int = Field(default=0, ge=0, le=10000)
    active: bool = True

    @model_validator(mode="after")
    def supported_target(self) -> "DropdownAssignmentFields":
        """Keep financial and permission-driving fields application-controlled."""
        if self.target_field is not None:
            expected = "revenue_stream" if self.kind == "revenue" else "category"
            if self.target_field != expected:
                raise ValueError("Choose a supported descriptive field for this area.")
        return self


class DropdownAssignmentInput(DropdownAssignmentFields):
    """An existing assignment or a new field in a list edit."""

    id: int | None = Field(default=None, ge=1, strict=True)


class DropdownAssignment(DropdownAssignmentFields):
    """Persisted area assignment with a permanent field key."""

    id: int


class DropdownListInput(Model):
    """Save one list's options and area assignments atomically."""

    name: Name
    active: bool = True
    options: list[DropdownOptionInput] = Field(default_factory=list, max_length=100)
    assignments: list[DropdownAssignmentInput] = Field(default_factory=list, max_length=50)


class DropdownListUpdate(DropdownListInput):
    """Prevent conflicting administrator changes to a shared list."""

    revision: int = Field(ge=1)


class DropdownList(Model):
    """Reusable list and all active and historical definitions."""

    id: int
    name: str
    active: bool
    revision: int
    updated_at: str
    options: list[DropdownOption]
    assignments: list[DropdownAssignment]


class DropdownCatalog(Model):
    """Authenticated form configuration with a concurrency revision."""

    revision: int
    lists: list[DropdownList]


class RecordCreate(Model):
    """Patch selected identifiers; omitted keys preserve historical selections."""

    data: Entry
    dropdown_values: (
        dict[Annotated[int, Field(ge=1)], Annotated[int, Field(ge=1, strict=True)] | None] | None
    ) = Field(default=None, max_length=100)
    dropdown_revision: int | None = Field(default=None, ge=0)
    receipt_jpeg: str | None = Field(default=None, max_length=1_000_000)

    @model_validator(mode="after")
    def validate_receipt(self) -> "RecordCreate":
        """Allow a bounded base64 JPEG on expenses, or an empty string to remove it."""
        if self.receipt_jpeg is not None and not isinstance(self.data, ExpenseEntry):
            raise ValueError("Only expenses can have receipts.")
        if self.receipt_jpeg:
            image = base64.b64decode(self.receipt_jpeg, validate=True)
            if not image.startswith(b"\xff\xd8\xff") or not image.endswith(b"\xff\xd9"):
                raise ValueError("Choose a JPEG receipt image.")
        return self


class Record(Model):
    """Persisted record with attribution and concurrency revision."""

    id: int
    data: Entry
    created_by: int | None
    updated_by: int | None
    updated_at: str
    revision: int
    source: str
    has_receipt: bool = False
    dropdown_values: dict[int, int] = Field(default_factory=dict)


class RecordUpdate(RecordCreate):
    """Replace a record only when its revision is current."""

    revision: int = Field(ge=1)


class Contribution(Model):
    """Workbook contribution summary for one partner."""

    partner: str
    hours: Decimal = Decimal(0)
    hours_percentage: Decimal = Decimal(0)
    time_value: Decimal = Decimal(0)
    compensation_paid: Decimal = Decimal(0)
    personal_expenses: Decimal = Decimal(0)
    reimbursements_owed: Decimal = Decimal(0)
    capital_contributions: Decimal = Decimal(0)
    revenue_generated: Decimal = Decimal(0)


class Summary(Model):
    """Business totals and workbook contribution calculations."""

    total_hours: Decimal
    time_value: Decimal
    expenses: Decimal
    revenue_received: Decimal
    project_contribution: Decimal
    transaction_processing_fees: Decimal = Decimal(0)
    reimbursements_owed: Decimal
    asset_value: Decimal
    asset_count: int
    pending_reimbursements: int
    contributions: list[Contribution]


class AuditEntry(Model):
    """Administrator-visible action history."""

    id: int
    actor: str
    action: str
    target: str
    created_at: str
