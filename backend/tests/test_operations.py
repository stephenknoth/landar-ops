"""Regression coverage for shared records, account access and workbook arithmetic."""

import base64
import json
from collections.abc import Iterator
from decimal import Decimal
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import TypeAdapter

from app.core.database import connect, initialize
from app.main import app
from app.models.schemas import (
    AuditEntry,
    DropdownAssignmentInput,
    DropdownCatalog,
    DropdownList,
    DropdownListUpdate,
    DropdownOptionInput,
    ExpenseEntry,
    PaymentMethod,
    Record,
    Summary,
    User,
)


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    """Isolate every test in a temporary persistent database."""
    monkeypatch.setenv("LANDAR_DB", str(tmp_path / "test.sqlite3"))
    with TestClient(app) as client:
        yield client


@pytest.fixture
def admin(client: TestClient) -> TestClient:
    """Initialize an authenticated administrator session."""
    response = client.post(
        "/api/auth/setup",
        json={
            "name": "Annalou",
            "email": "admin@example.com",
            "password": "test-admin-password",
        },
    )
    assert response.status_code == 201
    return client


def test_setup_and_workbook_import(client: TestClient) -> None:
    """Close first-run setup and preserve the workbook's exact contributions."""
    assert client.get("/api/records").status_code == 401
    assert client.get("/api/records/1/receipt").status_code == 401
    assert client.get("/api/payment-methods").status_code == 401
    response = client.post(
        "/api/auth/setup",
        json={
            "name": "Annalou",
            "email": "admin@example.com",
            "password": "test-admin-password",
            "role": "member",
        },
    )
    assert User.model_validate(response.json()).role == "admin"
    assert "HttpOnly" in response.headers["set-cookie"]
    assert "SameSite=strict" in response.headers["set-cookie"]
    assert (
        client.post(
            "/api/auth/setup",
            json={
                "name": "Other",
                "email": "other@example.com",
                "password": "another-password",
            },
        ).status_code
        == 409
    )
    summary = Summary.model_validate(client.get("/api/summary").json())
    assert summary.total_hours == Decimal("4.50")
    assert summary.time_value == Decimal("225.00")
    assert [(item.partner, item.hours_percentage) for item in summary.contributions] == [
        ("Annalou", Decimal("0.5")),
        ("Nathalie", Decimal("0.5")),
    ]
    assert client.get("/api/summary?start=2026-12-15&end=2026-12-14").status_code == 422


def test_shared_editing_concurrency_and_admin_boundaries(admin: TestClient) -> None:
    """Members edit one another's records but cannot manage accounts or clobber revisions."""
    response = admin.post(
        "/api/admin/users",
        json={
            "name": "Nathalie",
            "email": "member@example.com",
            "password": "test-member-password",
            "role": "member",
        },
    )
    assert response.status_code == 201
    original = Record.model_validate(admin.get("/api/records").json()[0])
    admin.post("/api/auth/logout")
    assert (
        admin.post(
            "/api/auth/login",
            json={"email": "member@example.com", "password": "test-member-password"},
        ).status_code
        == 200
    )
    assert admin.get("/api/admin/users").status_code == 403
    assert admin.get("/api/admin/audit").status_code == 403
    entry = original.data.model_dump(mode="json")
    entry["notes"] = "Shared update by another user"
    response = admin.put(
        f"/api/records/{original.id}", json={"data": entry, "revision": original.revision}
    )
    updated = Record.model_validate(response.json())
    assert updated.data.notes == "Shared update by another user"
    assert updated.revision == original.revision + 1
    assert (
        admin.put(
            f"/api/records/{original.id}", json={"data": entry, "revision": original.revision}
        ).status_code
        == 409
    )
    assert (
        admin.delete(f"/api/records/{original.id}?revision={original.revision}").status_code == 409
    )
    assert (
        admin.delete(f"/api/records/{original.id}?revision={updated.revision}").status_code == 200
    )


def test_reimbursement_authority_and_locked_amounts(admin: TestClient) -> None:
    """Prevent members from changing approved amounts, reclassifying or deleting decisions."""
    admin.post(
        "/api/admin/users",
        json={
            "name": "Nathalie",
            "email": "member@example.com",
            "password": "test-member-password",
        },
    )
    payload = {
        "kind": "expense",
        "date": "2026-12-14",
        "paid_by": "Nathalie",
        "vendor": "Print shop",
        "category": "Marketing & Advertising",
        "amount": "20.10",
        "payment_source": "Personal",
        "financial_treatment": "Reimbursement",
        "reimbursement_status": "Approved",
    }
    photo = b"\xff\xd8\xff\xe0\x00\x02\xff\xd9"
    assert (
        admin.post("/api/records", json={"data": payload, "receipt_jpeg": "YmFk"}).status_code
        == 422
    )
    record = Record.model_validate(
        admin.post(
            "/api/records", json={"data": payload, "receipt_jpeg": base64.b64encode(photo).decode()}
        ).json()
    )
    assert record.has_receipt
    path = f"/api/records/{record.id}/receipt"
    assert admin.get(path).content == photo
    listed = admin.get("/api/records").json()[0]
    assert listed["has_receipt"] and "receipt_jpeg" not in listed
    summary = Summary.model_validate(admin.get("/api/summary").json())
    assert summary.reimbursements_owed == Decimal("20.10")
    admin.post("/api/auth/logout")
    admin.post(
        "/api/auth/login", json={"email": "member@example.com", "password": "test-member-password"}
    )
    assert admin.post("/api/records", json=payload).status_code == 403
    assert (
        admin.put(
            f"/api/records/{record.id}",
            json={"data": payload, "receipt_jpeg": "", "revision": record.revision},
        ).status_code
        == 403
    )
    assert admin.get(path).content == photo
    payload["amount"] = "900.00"
    assert (
        admin.put(f"/api/records/{record.id}", json={"data": payload, "revision": 1}).status_code
        == 403
    )
    payload["reimbursement_status"] = "Pending"
    assert (
        admin.put(f"/api/records/{record.id}", json={"data": payload, "revision": 1}).status_code
        == 403
    )
    assert admin.delete(f"/api/records/{record.id}?revision=1").status_code == 403
    assert admin.post("/api/records", json=payload).status_code == 201


def test_financial_formulas_dates_and_asset_totals(admin: TestClient) -> None:
    """Match workbook cash formulas and avoid multiplying total asset row values."""
    assert (
        admin.post(
            "/api/records",
            json={
                "kind": "expense",
                "date": "2026-12-14",
                "paid_by": "Annalou",
                "vendor": "Supplier",
                "category": "Equipment",
                "amount": "0.10",
                "payment_source": "Personal",
                "financial_treatment": "Capital Contribution",
                "reimbursement_status": "Not applicable",
            },
        ).status_code
        == 201
    )
    assert (
        admin.post(
            "/api/records",
            json={
                "kind": "revenue",
                "date": "2026-12-14",
                "revenue_stream": "Creative Consulting",
                "client": "Client",
                "generated_by": "Annalou",
                "delivered_by": "Nathalie",
                "contract_value": "1000.00",
                "amount_received": "1000.00",
                "direct_expenses": "100.10",
                "member_compensation": "200.20",
                "payment_status": "Paid",
            },
        ).status_code
        == 201
    )
    assert (
        admin.post(
            "/api/records",
            json={
                "kind": "asset",
                "asset": "Lights",
                "category": "Equipment",
                "quantity": 2,
                "legal_owner": "Lándar",
                "original_purchase_price": "500.00",
                "current_market_value": "400.00",
                "ownership_classification": "Business-owned",
                "purchase_date": "2026-01-01",
            },
        ).status_code
        == 201
    )
    summary = Summary.model_validate(admin.get("/api/summary").json())
    assert summary.project_contribution == Decimal("699.70")
    assert summary.contributions[0].capital_contributions == Decimal("0.10")
    assert summary.contributions[0].revenue_generated == Decimal("1000.00")
    assert summary.asset_value == Decimal("400.00") and summary.asset_count == 2
    filtered = Summary.model_validate(admin.get("/api/summary?start=2026-12-15").json())
    assert filtered.revenue_received == filtered.total_hours == Decimal(0)
    assert filtered.asset_value == Decimal("400.00")
    audit = TypeAdapter(list[AuditEntry]).validate_python(admin.get("/api/admin/audit").json())
    assert len(audit) == 4 and audit[0].action == "Asset record created"


def test_account_deactivation_password_reset_and_self_protection(admin: TestClient) -> None:
    """Revoke existing cookies on access changes and preserve an active admin."""
    current = User.model_validate(admin.get("/api/auth/me").json())
    assert (
        admin.put(
            f"/api/admin/users/{current.id}",
            json={
                "name": current.name,
                "email": current.email,
                "role": "member",
                "active": True,
            },
        ).status_code
        == 409
    )
    created = User.model_validate(
        admin.post(
            "/api/admin/users",
            json={
                "name": "Member",
                "email": "member@example.com",
                "password": "test-member-password",
            },
        ).json()
    )
    with TestClient(app) as member:
        member.post(
            "/api/auth/login", json={"email": created.email, "password": "test-member-password"}
        )
        assert member.get("/api/records").status_code == 200
        assert (
            admin.put(
                f"/api/admin/users/{created.id}",
                json={
                    "name": created.name,
                    "email": created.email,
                    "role": "member",
                    "active": False,
                },
            ).status_code
            == 200
        )
        assert member.get("/api/records").status_code == 401
        assert (
            member.post(
                "/api/auth/login", json={"email": created.email, "password": "test-member-password"}
            ).status_code
            == 401
        )
        assert (
            admin.put(
                f"/api/admin/users/{created.id}",
                json={
                    "name": created.name,
                    "email": created.email,
                    "role": "member",
                    "active": True,
                    "password": "new-member-password",
                },
            ).status_code
            == 200
        )
        assert (
            member.post(
                "/api/auth/login", json={"email": created.email, "password": "test-member-password"}
            ).status_code
            == 401
        )
        assert (
            member.post(
                "/api/auth/login", json={"email": created.email, "password": "new-member-password"}
            ).status_code
            == 200
        )

        with TestClient(app) as previous_session:
            previous_session.cookies.update(member.cookies)
            assert (
                member.post(
                    "/api/auth/password",
                    json={
                        "current_password": "wrong",
                        "new_password": " changed-password ",
                    },
                ).status_code
                == 400
            )
            assert (
                member.post(
                    "/api/auth/password",
                    json={
                        "current_password": "new-member-password",
                        "new_password": " changed-password ",
                    },
                ).status_code
                == 200
            )
            assert member.get("/api/auth/me").status_code == 200
            assert previous_session.get("/api/auth/me").status_code == 401
        member.post("/api/auth/logout")
        assert (
            member.post(
                "/api/auth/login",
                json={
                    "email": created.email,
                    "password": "changed-password",
                },
            ).status_code
            == 401
        )
        assert (
            member.post(
                "/api/auth/login",
                json={
                    "email": created.email,
                    "password": " changed-password ",
                },
            ).status_code
            == 200
        )


def test_validation_csrf_and_login_throttling(admin: TestClient) -> None:
    """Reject unsafe links, invalid decimal payloads and cross-origin mutations."""
    payload = {
        "kind": "expense",
        "date": "2026-12-14",
        "paid_by": "Annalou",
        "vendor": "Vendor",
        "category": "Other",
        "amount": "10.001",
        "payment_source": "Business",
        "financial_treatment": "Business Expense",
        "reimbursement_status": "Not applicable",
    }
    assert admin.post("/api/records", json=payload).status_code == 422
    payload["amount"] = "10.00"
    payload["receipt_link"] = "javascript:alert(1)"
    assert admin.post("/api/records", json=payload).status_code == 422
    assert (
        admin.post("/api/auth/logout", headers={"Origin": "https://elsewhere.example"}).status_code
        == 403
    )
    admin.post("/api/auth/logout")
    for _ in range(10):
        assert (
            admin.post(
                "/api/auth/login", json={"email": "admin@example.com", "password": "wrong"}
            ).status_code
            == 401
        )
    assert (
        admin.post(
            "/api/auth/login",
            json={"email": "admin@example.com", "password": "test-admin-password"},
        ).status_code
        == 429
    )


def test_payment_method_configuration_and_member_access(admin: TestClient) -> None:
    """Members can select methods but only administrators configure them."""
    method = PaymentMethod.model_validate(
        admin.post(
            "/api/admin/payment-methods",
            json={
                "name": "REI credit card",
                "default_paid_by": "Annalou",
                "payment_source": "Personal",
            },
        ).json()
    )
    assert method.active and method.revision == 1
    assert (
        admin.post(
            "/api/admin/payment-methods",
            json={
                "name": " rei CREDIT CARD ",
                "payment_source": "Personal",
            },
        ).status_code
        == 409
    )
    assert (
        admin.post(
            "/api/admin/payment-methods",
            json={
                "name": "  ",
                "payment_source": "Business",
            },
        ).status_code
        == 422
    )
    admin.post(
        "/api/admin/users",
        json={
            "name": "Member",
            "email": "member@example.com",
            "password": "test-member-password",
        },
    )
    admin.post("/api/auth/logout")
    admin.post(
        "/api/auth/login", json={"email": "member@example.com", "password": "test-member-password"}
    )
    listed = TypeAdapter(list[PaymentMethod]).validate_python(
        admin.get("/api/payment-methods").json()
    )
    assert listed == [method]
    assert (
        admin.post(
            "/api/admin/payment-methods",
            json={
                "name": "Other card",
                "payment_source": "Business",
            },
        ).status_code
        == 403
    )
    assert (
        admin.put(
            f"/api/admin/payment-methods/{method.id}",
            json={
                "name": method.name,
                "payment_source": "Personal",
                "active": False,
                "revision": 1,
            },
        ).status_code
        == 403
    )
    response = admin.post(
        "/api/records",
        json={
            "kind": "expense",
            "date": "2026-12-14",
            "paid_by": "Nathalie",
            "vendor": "Supplier",
            "category": "Equipment",
            "amount": "10.00",
            "payment_method_id": method.id,
            "payment_source": "Business",
            "financial_treatment": "Business Expense",
            "reimbursement_status": "Not applicable",
        },
    )
    record = Record.model_validate(response.json())
    assert isinstance(record.data, ExpenseEntry)
    assert record.data.payment_method_id == method.id
    assert record.data.paid_by == "Nathalie" and record.data.payment_source == "Business"


def test_inactive_methods_preserve_history_and_block_new_assignments(admin: TestClient) -> None:
    """Preserve historical values through renames and deactivation, with revision checks."""
    method = PaymentMethod.model_validate(
        admin.post(
            "/api/admin/payment-methods",
            json={
                "name": "REI credit card",
                "default_paid_by": "Annalou",
                "payment_source": "Personal",
            },
        ).json()
    )
    expense: dict[str, str | int | None] = {
        "kind": "expense",
        "date": "2026-12-14",
        "paid_by": "Annalou",
        "vendor": "Supplier",
        "category": "Equipment",
        "amount": "10.00",
        "payment_method_id": method.id,
        "payment_source": "Personal",
        "financial_treatment": "Business Expense",
        "reimbursement_status": "Not applicable",
    }
    record = Record.model_validate(admin.post("/api/records", json=expense).json())
    expense["payment_method_id"] = None
    unassigned = Record.model_validate(admin.post("/api/records", json=expense).json())
    updated_method = PaymentMethod.model_validate(
        admin.put(
            f"/api/admin/payment-methods/{method.id}",
            json={
                "name": "Old REI card",
                "default_paid_by": "Business",
                "payment_source": "Business",
                "active": False,
                "revision": 1,
            },
        ).json()
    )
    assert updated_method.revision == 2
    listed = TypeAdapter(list[Record]).validate_python(
        admin.get("/api/records?kind=expense").json()
    )
    historical = next(item for item in listed if item.id == record.id)
    assert isinstance(historical.data, ExpenseEntry)
    assert historical.data.payment_method_id == method.id
    assert historical.data.paid_by == "Annalou" and historical.data.payment_source == "Personal"
    assert historical.revision == 1
    assert TypeAdapter(list[PaymentMethod]).validate_python(
        admin.get("/api/payment-methods").json()
    ) == [updated_method]
    expense["payment_method_id"] = method.id
    assert admin.post("/api/records", json=expense).status_code == 422
    assert (
        admin.put(
            f"/api/records/{unassigned.id}", json={"data": expense, "revision": 1}
        ).status_code
        == 422
    )
    expense["notes"] = "Updated notes with historical method retained"
    assert (
        admin.put(f"/api/records/{record.id}", json={"data": expense, "revision": 1}).status_code
        == 200
    )
    expense["payment_method_id"] = 99999
    assert admin.post("/api/records", json=expense).status_code == 422
    assert (
        admin.put(
            f"/api/records/{unassigned.id}", json={"data": expense, "revision": 1}
        ).status_code
        == 422
    )
    assert (
        admin.put(
            f"/api/admin/payment-methods/{method.id}",
            json={
                "name": "Stale rename",
                "payment_source": "Personal",
                "revision": 1,
            },
        ).status_code
        == 409
    )
    assert (
        admin.put(
            f"/api/admin/payment-methods/{method.id}",
            json={
                "name": updated_method.name,
                "payment_source": "Personal",
                "active": True,
                "revision": 2,
            },
        ).status_code
        == 200
    )
    expense["payment_method_id"] = method.id
    assert admin.post("/api/records", json=expense).status_code == 201
    expense.pop("payment_method_id")
    legacy = Record.model_validate(admin.post("/api/records", json=expense).json())
    assert isinstance(legacy.data, ExpenseEntry) and legacy.data.payment_method_id is None
    audit = TypeAdapter(list[AuditEntry]).validate_python(admin.get("/api/admin/audit").json())
    assert any(item.action == "Payment method deactivated" for item in audit)


@pytest.fixture
def department(admin: TestClient) -> DropdownList:
    """Create one reusable list with two independently assigned fields."""
    response = admin.post(
        "/api/admin/dropdowns",
        json={
            "name": "Department",
            "options": [{"label": "Operations"}, {"label": "Marketing"}],
            "assignments": [
                {"kind": "expense", "label": "Department", "required": True},
                {"kind": "revenue", "label": "Department"},
            ],
        },
    )
    assert response.status_code == 201, response.text
    return DropdownList.model_validate(response.json())


@pytest.fixture
def example_expense() -> ExpenseEntry:
    """Provide a pending expense for selection and approval workflows."""
    return ExpenseEntry.model_validate(
        {
            "kind": "expense",
            "date": "2026-12-14",
            "paid_by": "Annalou",
            "vendor": "Print shop",
            "category": "Marketing & Advertising",
            "amount": "25.00",
            "payment_source": "Personal",
            "financial_treatment": "Reimbursement",
            "reimbursement_status": "Pending",
        }
    )


def dropdown_update(dropdown: DropdownList) -> DropdownListUpdate:
    """Keep immutable identities when editing a list through its typed contract."""
    return DropdownListUpdate(
        name=dropdown.name,
        active=dropdown.active,
        revision=dropdown.revision,
        options=[
            DropdownOptionInput.model_validate(option.model_dump(exclude={"value"}))
            for option in dropdown.options
        ],
        assignments=[
            DropdownAssignmentInput.model_validate(assignment.model_dump())
            for assignment in dropdown.assignments
        ],
    )


def test_workbook_dropdown_upgrade_preserves_configuration_and_records(
    admin: TestClient, example_expense: ExpenseEntry
) -> None:
    """Extend a partial pre-upgrade catalog once without overwriting labels or history."""
    catalog = DropdownCatalog.model_validate(admin.get("/api/dropdowns").json())
    assert {
        assignment.kind: len(dropdown.options)
        for dropdown in catalog.lists
        for assignment in dropdown.assignments
    } == {"time": 25, "expense": 20, "revenue": 14}
    expense_categories = next(item for item in catalog.lists if item.name == "Expense categories")
    equipment = next(option for option in expense_categories.options if option.value == "Equipment")
    example_expense.category = "Equipment"
    record = Record.model_validate(
        admin.post("/api/records", json=example_expense.model_dump(mode="json")).json()
    )
    with connect() as db:
        # Recreate a catalog from before the workbook option migration.
        db.execute("DELETE FROM metadata WHERE key='workbook_dropdown_import'")
        db.execute(
            "DELETE FROM dropdown_options WHERE dropdown_list_id=? AND id<>?",
            (expense_categories.id, equipment.id),
        )
        db.execute("UPDATE dropdown_options SET label='Tools',active=0 WHERE id=?", (equipment.id,))
        db.execute(
            "UPDATE dropdown_lists SET name='Custom expenses' WHERE id=?", (expense_categories.id,)
        )
    initialize()
    migrated = DropdownCatalog.model_validate(admin.get("/api/dropdowns").json())
    expense = next(item for item in migrated.lists if item.id == expense_categories.id)
    assert expense.name == "Custom expenses" and expense.revision == expense_categories.revision + 1
    assert len(expense.options) == 20
    retained = next(option for option in expense.options if option.id == equipment.id)
    assert retained.value == "Equipment" and retained.label == "Tools" and not retained.active
    assert any(option.label == "Contractors & Event Support" for option in expense.options)
    assert len(expense.assignments) == 1
    initialize()
    assert admin.get("/api/dropdowns").json() == migrated.model_dump(mode="json")
    assert (
        admin.post("/api/records", json=example_expense.model_dump(mode="json")).status_code == 422
    )
    assert (
        admin.put(
            f"/api/records/{record.id}",
            json={"data": record.data.model_dump(mode="json"), "revision": record.revision},
        ).status_code
        == 200
    )
    example_expense.category = "Food & Ingredients"
    assert (
        admin.post(
            "/api/records",
            json={
                "data": example_expense.model_dump(mode="json"),
                "dropdown_revision": catalog.revision,
            },
        ).status_code
        == 409
    )


def test_missing_workbook_financial_choices_round_trip_without_changing_totals(
    admin: TestClient, example_expense: ExpenseEntry
) -> None:
    """Store loans, undecided expenses and workbook ownership without treating them as capital."""
    for treatment in ("Member Loan", "Pending Review"):
        entry = example_expense.model_copy(
            update={"financial_treatment": treatment, "reimbursement_status": "Not applicable"}
        )
        response = admin.post("/api/records", json=entry.model_dump(mode="json"))
        assert response.status_code == 201, response.text
        assert Record.model_validate(response.json()).data == entry
    entry.payment_source = "Business"
    entry.financial_treatment = "Member Loan"
    assert admin.post("/api/records", json=entry.model_dump(mode="json")).status_code == 422
    for ownership in (
        "Personal - Shared Use",
        "Personal - Leased",
        "Capital Contribution",
        "Company-Owned",
        "Licensed",
        "Pending Decision",
    ):
        response = admin.post(
            "/api/records",
            json={
                "kind": "asset",
                "asset": "Equipment",
                "category": "Gear",
                "quantity": 1,
                "legal_owner": "Lándar",
                "original_purchase_price": "50.00",
                "current_market_value": "25.00",
                "purchase_date": "2026-12-14",
                "ownership_classification": ownership,
            },
        )
        assert response.status_code == 201, response.text
        assert response.json()["data"]["ownership_classification"] == ownership
    summary = Summary.model_validate(admin.get("/api/summary").json())
    assert summary.expenses == Decimal("50.00") and summary.asset_value == Decimal("150.00")
    assert summary.reimbursements_owed == 0 and summary.pending_reimbursements == 0
    assert all(item.capital_contributions == 0 for item in summary.contributions)


def test_dropdown_creation_is_audited_and_invalid_edits_roll_back(
    admin: TestClient,
    department: DropdownList,
) -> None:
    """Retain attributable creation history and avoid audit events for rolled-back writes."""
    events = TypeAdapter(list[AuditEntry]).validate_python(admin.get("/api/admin/audit").json())
    creation = next(event for event in events if event.action == "Dropdown list created")
    assert "admin@example.com" in creation.actor
    assert f"Dropdown #{department.id}" in creation.target and "Department" in creation.target
    assert any(event.action == "Dropdown field assigned" for event in events)
    before = admin.get("/api/dropdowns").json()
    change = dropdown_update(department)
    change.options.append(DropdownOptionInput(label="Legal"))
    change.assignments.append(
        DropdownAssignmentInput(
            kind="expense",
            label="Another department",
            field_key=department.assignments[0].field_key,
        )
    )
    response = admin.put(
        f"/api/admin/dropdowns/{department.id}", json=change.model_dump(mode="json")
    )
    assert response.status_code == 409
    assert admin.get("/api/dropdowns").json() == before
    assert admin.get("/api/admin/audit").json() == [event.model_dump() for event in events]
    assert (
        admin.post(
            "/api/admin/dropdowns",
            json={
                "name": "Failed creation",
                "options": [{"label": "Legal"}],
                "assignments": [
                    {
                        "kind": "expense",
                        "label": "Conflicting field",
                        "field_key": department.assignments[0].field_key,
                    }
                ],
            },
        ).status_code
        == 409
    )
    assert admin.get("/api/dropdowns").json() == before
    assert admin.get("/api/admin/audit").json() == [event.model_dump() for event in events]
    initialize()
    assert admin.get("/api/dropdowns").json() == before


def test_custom_selections_are_separate_atomic_and_preserved_for_legacy_clients(
    admin: TestClient,
    department: DropdownList,
    example_expense: ExpenseEntry,
) -> None:
    """Persist selections without extending the original business payload or losing omitted values."""
    assignment = department.assignments[0]
    option = department.options[0]
    response = admin.post(
        "/api/records",
        json={
            "data": example_expense.model_dump(mode="json"),
            "dropdown_values": {str(assignment.id): option.id},
        },
    )
    assert response.status_code == 201, response.text
    record = Record.model_validate(response.json())
    assert record.dropdown_values == {assignment.id: option.id}
    with connect() as connection:
        payload = json.loads(
            connection.execute("SELECT payload FROM records WHERE id=?", (record.id,)).fetchone()[0]
        )
    assert payload == example_expense.model_dump(mode="json")
    entry = example_expense.model_copy(update={"notes": "Updated by an older client"})
    response = admin.put(
        f"/api/records/{record.id}",
        json={"data": entry.model_dump(mode="json"), "revision": record.revision},
    )
    updated = Record.model_validate(response.json())
    assert updated.dropdown_values == record.dropdown_values
    assert updated.data.notes == "Updated by an older client"
    assert (
        admin.put(
            f"/api/records/{record.id}",
            json={
                "data": entry.model_dump(mode="json"),
                "revision": updated.revision,
                "dropdown_values": {str(assignment.id): None},
            },
        ).status_code
        == 422
    )
    assert (
        Record.model_validate(
            next(item for item in admin.get("/api/records").json() if item["id"] == record.id)
        ).revision
        == updated.revision
    )
    assert admin.delete(f"/api/records/{record.id}?revision={updated.revision}").status_code == 200
    with connect() as connection:
        assert not connection.execute(
            "SELECT 1 FROM record_dropdown_values WHERE record_id=?", (record.id,)
        ).fetchone()


def test_dropdown_area_membership_required_fields_and_configuration_conflicts(
    admin: TestClient,
    department: DropdownList,
    example_expense: ExpenseEntry,
) -> None:
    """Reject forged choices, missing required fields, and stale form configuration atomically."""
    before = len(admin.get("/api/records").json())
    other = DropdownList.model_validate(
        admin.post(
            "/api/admin/dropdowns",
            json={
                "name": "Other choices",
                "options": [{"label": "Other"}],
            },
        ).json()
    )
    entry = example_expense.model_dump(mode="json")
    for selections in (
        {},
        {str(department.assignments[0].id): other.options[0].id},
        {str(department.assignments[1].id): department.options[0].id},
        {str(department.assignments[0].id): True},
    ):
        assert (
            admin.post(
                "/api/records", json={"data": entry, "dropdown_values": selections}
            ).status_code
            == 422
        )
    assert len(admin.get("/api/records").json()) == before
    catalog = DropdownCatalog.model_validate(admin.get("/api/dropdowns").json())
    change = dropdown_update(department)
    change.name = "Teams"
    assert (
        admin.put(
            f"/api/admin/dropdowns/{department.id}", json=change.model_dump(mode="json")
        ).status_code
        == 200
    )
    assert (
        admin.put(
            f"/api/admin/dropdowns/{department.id}", json=change.model_dump(mode="json")
        ).status_code
        == 409
    )
    assert (
        admin.post(
            "/api/records",
            json={
                "data": entry,
                "dropdown_values": {str(department.assignments[0].id): department.options[0].id},
                "dropdown_revision": catalog.revision,
            },
        ).status_code
        == 409
    )
    assert len(admin.get("/api/records").json()) == before


def test_renamed_and_archived_options_keep_historical_selections(
    admin: TestClient,
    department: DropdownList,
    example_expense: ExpenseEntry,
) -> None:
    """Keep identity and saved choices through rename, archiving, and reactivation."""
    assignment = department.assignments[0]
    option = department.options[0]
    record = Record.model_validate(
        admin.post(
            "/api/records",
            json={
                "data": example_expense.model_dump(mode="json"),
                "dropdown_values": {str(assignment.id): option.id},
            },
        ).json()
    )
    change = dropdown_update(department)
    change.options[0].label = "Business Operations"
    change.options[0].active = False
    response = admin.put(
        f"/api/admin/dropdowns/{department.id}", json=change.model_dump(mode="json")
    )
    renamed = DropdownList.model_validate(response.json())
    assert renamed.options[0].id == option.id and renamed.options[0].value == "Operations"
    assert (
        admin.post(
            "/api/records",
            json={
                "data": example_expense.model_dump(mode="json"),
                "dropdown_values": {str(assignment.id): option.id},
            },
        ).status_code
        == 422
    )
    update = {
        "data": record.data.model_dump(mode="json"),
        "revision": record.revision,
        "dropdown_values": {str(assignment.id): option.id},
    }
    updated = Record.model_validate(admin.put(f"/api/records/{record.id}", json=update).json())
    assert updated.dropdown_values == record.dropdown_values
    archived = dropdown_update(renamed)
    archived.active = False
    archive_response = admin.put(
        f"/api/admin/dropdowns/{department.id}", json=archived.model_dump(mode="json")
    )
    assert archive_response.status_code == 200
    retained = Record.model_validate(
        admin.put(
            f"/api/records/{record.id}",
            json={
                "data": updated.data.model_dump(mode="json"),
                "revision": updated.revision,
            },
        ).json()
    )
    assert retained.dropdown_values == record.dropdown_values
    reactivated = dropdown_update(DropdownList.model_validate(archive_response.json()))
    reactivated.active = True
    reactivated.options[0].active = True
    assert (
        admin.put(
            f"/api/admin/dropdowns/{department.id}", json=reactivated.model_dump(mode="json")
        ).status_code
        == 200
    )
    events = TypeAdapter(list[AuditEntry]).validate_python(admin.get("/api/admin/audit").json())
    assert {
        "Dropdown list created",
        "Dropdown option renamed",
        "Dropdown option archived",
        "Dropdown list archived",
        "Dropdown list reactivated",
        "Dropdown option reactivated",
    }.issubset({event.action for event in events})


def test_new_required_fields_grandfather_existing_records(
    admin: TestClient,
    example_expense: ExpenseEntry,
) -> None:
    """Adding a required field must not block unrelated edits to existing records."""
    record = Record.model_validate(
        admin.post("/api/records", json=example_expense.model_dump(mode="json")).json()
    )
    response = admin.post(
        "/api/admin/dropdowns",
        json={
            "name": "Department",
            "options": [{"label": "Operations"}],
            "assignments": [{"kind": "expense", "label": "Department", "required": True}],
        },
    )
    assert response.status_code == 201
    example_expense.notes = "Still editable"
    response = admin.put(
        f"/api/records/{record.id}",
        json={
            "data": example_expense.model_dump(mode="json"),
            "revision": record.revision,
            "dropdown_values": {},
        },
    )
    assert response.status_code == 200
    assert Record.model_validate(response.json()).dropdown_values == {}
    assert (
        admin.post("/api/records", json=example_expense.model_dump(mode="json")).status_code == 422
    )


def test_existing_field_bindings_preserve_legacy_strings_and_immutable_values(
    admin: TestClient,
    example_expense: ExpenseEntry,
) -> None:
    """Drive existing descriptive fields without duplicating or rewriting their stored values."""
    record = Record.model_validate(
        admin.post("/api/records", json=example_expense.model_dump(mode="json")).json()
    )
    seeded = next(
        item
        for item in DropdownCatalog.model_validate(admin.get("/api/dropdowns").json()).lists
        if any(a.kind == "expense" and a.target_field == "category" for a in item.assignments)
    )
    definition = dropdown_update(seeded)
    for option in definition.options:
        option.active = False
    definition.options.append(DropdownOptionInput(label="Software"))
    dropdown = DropdownList.model_validate(
        admin.put(
            f"/api/admin/dropdowns/{seeded.id}", json=definition.model_dump(mode="json")
        ).json()
    )
    example_expense.notes = "Unrelated edit"
    assert (
        admin.put(
            f"/api/records/{record.id}",
            json={
                "data": example_expense.model_dump(mode="json"),
                "revision": record.revision,
            },
        ).status_code
        == 200
    )
    assert (
        admin.post("/api/records", json=example_expense.model_dump(mode="json")).status_code == 422
    )
    change = dropdown_update(dropdown)
    change.options[-1].label = "Subscriptions"
    assert (
        admin.put(
            f"/api/admin/dropdowns/{dropdown.id}", json=change.model_dump(mode="json")
        ).status_code
        == 200
    )
    example_expense.category = "Software"
    selected = Record.model_validate(
        admin.post("/api/records", json=example_expense.model_dump(mode="json")).json()
    )
    assert isinstance(selected.data, ExpenseEntry) and selected.data.category == "Software"
    assert selected.dropdown_values == {}
    replacement = {
        "name": "Replacement categories",
        "options": [{"label": "Equipment"}],
        "assignments": [{"kind": "expense", "label": "Category", "target_field": "category"}],
    }
    assert admin.post("/api/admin/dropdowns", json=replacement).status_code == 409
    current = next(
        item
        for item in DropdownCatalog.model_validate(admin.get("/api/dropdowns").json()).lists
        if item.id == dropdown.id
    )
    archive = dropdown_update(current)
    archive.active = False
    assert (
        admin.put(
            f"/api/admin/dropdowns/{dropdown.id}", json=archive.model_dump(mode="json")
        ).status_code
        == 200
    )
    assert admin.post("/api/admin/dropdowns", json=replacement).status_code == 201
    assert (
        admin.put(
            f"/api/records/{selected.id}",
            json={
                "data": selected.data.model_dump(mode="json"),
                "revision": selected.revision,
            },
        ).status_code
        == 200
    )
    assert (
        admin.post(
            "/api/admin/dropdowns",
            json={
                "name": "Financial treatments",
                "options": [{"label": "Anything"}],
                "assignments": [
                    {"kind": "expense", "label": "Treatment", "target_field": "financial_treatment"}
                ],
            },
        ).status_code
        == 422
    )


def test_members_cannot_manage_lists_or_edit_custom_values_on_approved_expenses(
    admin: TestClient,
    department: DropdownList,
    example_expense: ExpenseEntry,
) -> None:
    """Apply existing authorization rules to custom field changes as well as core fields."""
    example_expense.reimbursement_status = "Approved"
    record = Record.model_validate(
        admin.post(
            "/api/records",
            json={
                "data": example_expense.model_dump(mode="json"),
                "dropdown_values": {str(department.assignments[0].id): department.options[0].id},
            },
        ).json()
    )
    admin.post(
        "/api/admin/users",
        json={"name": "Member", "email": "member@example.com", "password": "test-member-password"},
    )
    admin.post("/api/auth/logout")
    assert admin.get("/api/dropdowns").status_code == 401
    admin.post(
        "/api/auth/login", json={"email": "member@example.com", "password": "test-member-password"}
    )
    assert admin.get("/api/dropdowns").status_code == 200
    assert admin.post("/api/admin/dropdowns", json={"name": "Unauthorized"}).status_code == 403
    assert (
        admin.put(
            f"/api/admin/dropdowns/{department.id}",
            json=dropdown_update(department).model_dump(mode="json"),
        ).status_code
        == 403
    )
    assert (
        admin.put(
            f"/api/records/{record.id}",
            json={
                "data": record.data.model_dump(mode="json"),
                "revision": record.revision,
                "dropdown_values": {str(department.assignments[0].id): department.options[1].id},
            },
        ).status_code
        == 403
    )


def test_transaction_import_and_project_receipts(admin: TestClient) -> None:
    """Review, atomically import, deduplicate and convert receipts without double counting."""
    import csv
    import io

    stream = io.StringIO()
    source_row = {
        "Date": "2026-12-17",
        "Time": "14:23:44",
        "Time Zone": "Pacific Time (US & Canada)",
        "Event Type": "Payment",
        "Transaction Status": "Complete",
        "Channel": "",
        "Source": "Point of Sale",
        "Payment ID": "payment-1",
        "Transaction ID": "transaction-1",
        "Description": "Coffee",
        "Location": "Pop-up",
        "Deposit ID": "deposit-1",
        "Deposit Date": "2026-12-17",
        "Deposit Details": "",
        "Card Entry Methods": "Tapped",
        "Gross Sales": "$10",
        "Discounts": "-$2",
        "Net Sales": "$8",
        "Tax": "$0",
        "Tip": "$1",
        "Total Collected": "$9",
        "Fees": "-$0.50",
        "Net Total": "$8.50",
        "Partial Refunds": "$0",
        "Card": "$9",
        "Cash": "$0",
        "Square Gift Card": "$0",
        "Other Tender": "$0",
        "Cash App": "$0",
        "Service Charges": "$0",
        "Gift Card Sales": "$0",
        "Third Party Fees": "$0",
        "International Fee": "$0",
    }
    writer = csv.DictWriter(stream, fieldnames=list(source_row))
    writer.writeheader()
    writer.writerow(source_row)
    writer.writerow({**source_row, "Payment ID": "payment-2", "Transaction ID": "transaction-2"})
    request = {"filename": "square.csv", "csv_text": stream.getvalue()}
    preview = admin.post("/api/transaction-imports/preview", json=request)
    assert preview.status_code == 200
    assert not preview.json()["issues"]
    invalid = admin.post(
        "/api/transaction-imports/preview",
        json={**request, "csv_text": request["csv_text"].replace("Complete", "Refunded")},
    ).json()
    assert not invalid["rows"]
    assert len(invalid["issues"]) == 2
    assert Decimal(preview.json()["totals"]["net_sales"]) == 16
    event = {"name": "Pop-up", "start_date": "2026-12-17", "end_date": "2026-12-17"}
    payload = {
        **request,
        "selections": [{"row": 2, "new_event_key": "day"}, {"row": 3, "event_id": 999}],
        "new_events": {"day": event},
    }
    failed = admin.post("/api/transaction-imports/confirm", json=payload)
    assert failed.status_code == 422
    assert admin.get("/api/events").json() == []
    assert admin.get("/api/transactions").json() == []
    assert admin.get("/api/transaction-imports").json() == []
    payload["selections"] = [{"row": 2, "new_event_key": "day"}, {"row": 3, "new_event_key": "day"}]
    imported = admin.post("/api/transaction-imports/confirm", json=payload)
    assert imported.status_code == 201, imported.text
    assert imported.json()["inserted"] == 2
    assert admin.post("/api/transaction-imports/confirm", json=payload).json()["inserted"] == 0
    events = admin.get("/api/events").json()
    assert len(events) == 1
    event_id = events[0]["id"]
    payments = admin.get("/api/transactions").json()
    assert all(payment["event_id"] == event_id for payment in payments)
    assert admin.delete(f"/api/events/{event_id}?revision=1").status_code == 409
    summary = Summary.model_validate(admin.get("/api/summary").json())
    assert summary.revenue_received == 16
    assert summary.transaction_processing_fees == 1
    assert Decimal(admin.get("/api/summary?end=2026-12-16").json()["revenue_received"]) == 0
    # A source change must be explicitly reviewed at the latest transaction revision.
    changed_csv = request["csv_text"].replace("Coffee", "Coffee beans")
    changed = admin.post(
        "/api/transaction-imports/preview", json={**request, "csv_text": changed_csv}
    ).json()
    assert all(row["state"] == "changed" for row in changed["rows"])
    assert (
        admin.post(
            "/api/transaction-imports/confirm", json={**payload, "csv_text": changed_csv}
        ).status_code
        == 409
    )
    first = changed["rows"][0]
    updated = admin.post(
        "/api/transaction-imports/confirm",
        json={
            **request,
            "csv_text": changed_csv,
            "selections": [
                {
                    "row": first["row"],
                    "expected_revision": first["previous"]["revision"],
                    "confirm_update": True,
                    "event_id": event_id,
                }
            ],
        },
    )
    assert updated.status_code == 201
    assert updated.json()["updated"] == 1
    # Manually entered cash sale, associated with the same event.
    manual = admin.post(
        "/api/transactions",
        json={
            "timestamp": "2026-12-17T16:00:00-08:00",
            "business_date": "2026-12-17",
            "channel": "In person",
            "payment_methods": ["Cash"],
            "gross_sales": "4",
            "net_sales": "4",
            "total_collected": "4",
            "net_proceeds": "4",
            "event_id": event_id,
        },
    )
    assert manual.status_code == 201
    assert Decimal(admin.get("/api/summary").json()["revenue_received"]) == 20
    project = admin.post(
        "/api/records",
        json={
            "kind": "revenue",
            "date": "2026-12-01",
            "revenue_stream": "Corporate Events",
            "client": "Client",
            "generated_by": "Annalou",
            "delivered_by": "Annalou",
            "contract_value": "100",
            "amount_received": "10",
            "payment_status": "Partially paid",
            "event_id": event_id,
        },
    )
    assert project.status_code == 201, project.text
    record = project.json()
    payment = manual.json()
    conversion = {
        "revision": record["revision"],
        "payments": {str(payment["id"]): payment["revision"]},
        "confirmed": False,
    }
    url = f"/api/records/{record['id']}/convert-receipts"
    assert admin.post(url, json=conversion).status_code == 422
    assert admin.post(url, json={**conversion, "confirmed": True}).status_code == 200
    assert Decimal(admin.get("/api/summary").json()["revenue_received"]) == 20
    project_record = next(r for r in admin.get("/api/records").json() if r["id"] == record["id"])
    assert project_record["data"]["receipt_mode"] == "Transaction-backed"
    assert Decimal(project_record["data"]["amount_received"]) == 4
    assert project_record["data"]["payment_status"] == "Partially paid"
