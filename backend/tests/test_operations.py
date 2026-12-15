"""Regression coverage for shared records, account access and workbook arithmetic."""

from collections.abc import Iterator
from decimal import Decimal
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import TypeAdapter

from app.main import app
from app.models.schemas import AuditEntry, ExpenseEntry, PaymentMethod, Record, Summary, User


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
    record = Record.model_validate(admin.post("/api/records", json=payload).json())
    summary = Summary.model_validate(admin.get("/api/summary").json())
    assert summary.reimbursements_owed == Decimal("20.10")
    admin.post("/api/auth/logout")
    admin.post(
        "/api/auth/login", json={"email": "member@example.com", "password": "test-member-password"}
    )
    assert admin.post("/api/records", json=payload).status_code == 403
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
                "revenue_stream": "Consulting",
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
