"""Typed request and response contracts shared by application routes."""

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
    date: date
    paid_by: Name
    vendor: Name
    category: Name
    project: Text = ""
    description: Text = ""
    amount: Money
    payment_method_id: int | None = Field(default=None, ge=1, strict=True)
    payment_source: Literal["Business", "Personal"]
    financial_treatment: Literal["Business Expense", "Reimbursement", "Capital Contribution"]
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
        if self.financial_treatment == "Capital Contribution" and self.payment_source != "Personal":
            raise ValueError("Capital contributions must be personally funded.")
        return self


class RevenueEntry(Model):
    """Project revenue, receipts and direct costs."""

    kind: Literal["revenue"] = "revenue"
    date: date
    revenue_stream: Name
    project: Text = ""
    client: Name
    generated_by: Name
    delivered_by: Name
    contract_value: Money
    amount_received: Money = Decimal(0)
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
    ownership_classification: Literal["Business-owned", "Personally-owned", "Shared", "Leased"]
    purchase_date: date
    maintenance_responsibility: Text = ""
    insurance_responsibility: Text = ""
    notes: Text = ""


Entry = Annotated[TimeEntry | ExpenseEntry | RevenueEntry | AssetEntry, Field(discriminator="kind")]
Kind = Literal["time", "expense", "revenue", "asset"]


class Record(Model):
    """Persisted record with attribution and concurrency revision."""

    id: int
    data: Entry
    created_by: int | None
    updated_by: int | None
    updated_at: str
    revision: int
    source: str


class RecordUpdate(Model):
    """Replace a record only when its revision is current."""

    data: Entry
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
