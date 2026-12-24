"""Comprehensive unit & PostgreSQL integration tests for complete ADX OS ERP workflows.

Verifies financial BOQ costing, PDF 1.4 export, Tally XML & integration honesty,
full Lead -> Customer -> Opportunity -> Quotation -> Approval -> Project -> PO/GRN
-> Inventory -> Production -> Site Log -> Invoice -> Settlement -> Task -> AI workflow,
RBAC permission enforcement, and strict cross-organisation tenant isolation.
"""

from __future__ import annotations

import uuid
from collections.abc import AsyncIterator, Iterator
from datetime import UTC, date, datetime
from decimal import Decimal
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.config import Settings, get_settings
from app.core.rate_limit import login_rate_limiter, recovery_rate_limiter
from app.core.security import hash_password
from app.db.seed.catalog import GLOBAL_PERMISSIONS
from app.db.session import dispose_engine, get_session_factory
from app.main import create_app
from app.models.organisation import Organisation
from app.models.rbac import Permission, Role, RolePermission, UserRole
from app.models.user import OrganisationMembership, User
from app.services.costing import BoqLineInput, compute_boq_line, compute_quotation_totals
from app.services.integrations import inspect_integrations, render_tally_voucher_xml
from app.services.pdf_export import render_document_pdf
from tests.disposable_db import (
    get_baseline_primary_url,
    managed_disposable_database,
    run_alembic_on_disposable_db,
)

_TEST_JWT_SECRET = "erp-integration-test-jwt-secret-key-at-least-32-chars"
_PASSWORD = "ErpWorkflow!StrongPassword#2026"


def test_boq_financial_costing_engine_precision_and_guards() -> None:
    line1 = compute_boq_line(
        BoqLineInput(
            description="SS 304 Backlit Fascia Letters",
            category="led_branding",
            unit="sqft",
            quantity=Decimal("2"),
            length_val=Decimal("10.5"),
            width_val=Decimal("3.2"),
            material_rate=Decimal("640.00"),
            labour_rate=Decimal("145.00"),
        )
    )
    # 10.5 * 3.2 * 2 = 67.200 sqft @ 785.00 = 52752.00
    assert line1.effective_quantity == Decimal("67.200")
    assert line1.unit_rate == Decimal("785.00")
    assert line1.line_total == Decimal("52752.00")

    summary = compute_quotation_totals(
        lines=[line1],
        manufacturing_cost=Decimal("2500.00"),
        installation_cost=Decimal("6500.00"),
        transport_cost=Decimal("1800.00"),
        subcontractor_cost=Decimal("0.00"),
        overhead_pct=Decimal("5.00"),
        contingency_pct=Decimal("3.00"),
        margin_pct=Decimal("15.00"),
        discount_amount=Decimal("2000.00"),
        gst_pct=Decimal("18.00"),
    )
    # Base = 52752 + 10800 = 63552.00
    # Overhead 5% = 3177.60, Contingency 3% = 1906.56 -> With loads = 68636.16
    # Margin 15% = 10295.42 -> Gross = 78931.58 -> Less discount 2000 = 76931.58
    # GST 18% = 13847.68 -> Grand total = 90779.26
    assert summary.base_cost == Decimal("63552.00")
    assert summary.overhead_amount == Decimal("3177.60")
    assert summary.contingency_amount == Decimal("1906.56")
    assert summary.taxable_total == Decimal("76931.58")
    assert summary.gst_amount == Decimal("13847.68")
    assert summary.grand_total == Decimal("90779.26")

    with pytest.raises(ValueError, match="Discount amount"):
        compute_quotation_totals(lines=[line1], discount_amount=Decimal("999999.00"))


def test_pdf_export_and_integrations_honesty() -> None:
    pdf_bytes = render_document_pdf(
        title="ADG BOQ QT-0001",
        subtitle="Architectural Signage & Interiors",
        metadata_lines=["Client: Bengal Retail Ltd", "GSTIN: 19AABCU9603R1ZM"],
        body_lines=["1. Channel Letters  67.200 sqft  INR 52752.00"],
    )
    assert pdf_bytes.startswith(b"%PDF-1.4")
    assert b"%%EOF" in pdf_bytes
    assert b"QT-0001" in pdf_bytes

    settings = Settings(
        DATABASE_URL="postgresql+asyncpg://u:p@127.0.0.1:5432/adx_os_unit_test",
        JWT_SECRET_KEY=_TEST_JWT_SECRET,
    )
    adapters = {a.key: a for a in inspect_integrations(settings)}
    assert adapters["tally"].status == "not_configured"
    assert adapters["tally"].connected is False
    assert "TALLY_ENDPOINT_URL" in adapters["tally"].missing_requirements
    assert adapters["smtp"].connected is False

    xml = render_tally_voucher_xml(
        organisation_name="AD Graphics & Company",
        voucher_code="INV-0001",
        voucher_type="invoice",
        party_name="Bengal & Co",
        issue_date_iso="2026-12-22",
        amount_str="90779.26",
        narration="Milestone 1 Billing",
    )
    assert "<VOUCHERNUMBER>INV-0001</VOUCHERNUMBER>" in xml
    assert "Bengal &amp; Co" in xml


@pytest.fixture(scope="module")
def erp_disposable_db() -> Iterator[str]:
    with managed_disposable_database("erp_full", seed=True) as test_db_url:
        yield test_db_url


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
async def _dispose_db_after_test() -> AsyncIterator[None]:
    login_rate_limiter.reset()
    recovery_rate_limiter.reset()
    yield
    await dispose_engine()
    get_settings.cache_clear()
    login_rate_limiter.reset()
    recovery_rate_limiter.reset()


@pytest.mark.anyio
async def test_complete_end_to_end_erp_lifecycle_and_tenant_isolation(
    erp_disposable_db: str,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    _dispose_db_after_test: None,
) -> None:
    monkeypatch.setenv("DATABASE_URL", erp_disposable_db)
    monkeypatch.setenv("JWT_SECRET_KEY", _TEST_JWT_SECRET)
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.setenv("DOCUMENTS_UPLOAD_DIR", str(tmp_path / "docs"))
    get_settings.cache_clear()

    # Verify alembic check has ZERO schema diff at 006 on disposable DB
    api_root = str(Path(__file__).resolve().parents[1])
    run_alembic_on_disposable_db(
        "check",
        test_db_url=erp_disposable_db,
        primary_url=get_baseline_primary_url(),
        api_root=api_root,
    )

    session_factory = get_session_factory()
    async with session_factory() as db:
        adg = (await db.execute(select(Organisation).where(Organisation.code == "ADG"))).scalar_one()
        owner_role = (
            await db.execute(
                select(Role).where(Role.organisation_id == adg.id, Role.code == "OWNER_DIRECTOR")
            )
        ).scalar_one()

        # Provision Owner user on ADG
        u1 = User(
            email="director.erp@example.com",
            full_name="ERP Director",
            password_hash=hash_password(_PASSWORD),
            auth_provider="local",
            is_verified=True,
            is_active=True,
        )
        # Provision limited viewer on Org B to verify strict cross-tenant isolation & RBAC
        org_b = Organisation(code="ORGB", name="Other Tenant Co", slug="orgb", is_active=True, settings={})
        u2 = User(
            email="other.org@example.com",
            full_name="Org B Manager",
            password_hash=hash_password(_PASSWORD),
            auth_provider="local",
            is_verified=True,
            is_active=True,
        )
        db.add_all([u1, org_b, u2])
        await db.flush()

        now_utc = datetime.now(UTC)
        m1 = OrganisationMembership(organisation_id=adg.id, user_id=u1.id, status="active", joined_at=now_utc)
        role_b = Role(organisation_id=org_b.id, code="OWNER_DIRECTOR", name="Owner B", is_system=True, is_active=True)
        m2 = OrganisationMembership(organisation_id=org_b.id, user_id=u2.id, status="active", joined_at=now_utc)
        db.add_all([m1, role_b, m2])
        await db.flush()

        perms = (await db.execute(select(Permission))).scalars().all()
        assert len(perms) == len(GLOBAL_PERMISSIONS)
        for p in perms:
            db.add(RolePermission(organisation_id=org_b.id, role_id=role_b.id, permission_id=p.id))

        db.add(UserRole(organisation_id=adg.id, membership_id=m1.id, role_id=owner_role.id, assigned_by_membership_id=m1.id))
        db.add(UserRole(organisation_id=org_b.id, membership_id=m2.id, role_id=role_b.id, assigned_by_membership_id=m2.id))
        await db.commit()

    app = create_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. Authenticate ADG Director + Org B Manager via cookie + CSRF
        login1 = await client.post("/api/v1/auth/login", json={"email": "director.erp@example.com", "password": _PASSWORD})
        assert login1.status_code == 200
        tok1 = login1.json()["access_token"]
        h1 = {"Authorization": f"Bearer {tok1}"}

        # 2. Initialize ADG starter Rate Library & Automation Rules
        init_res = await client.post("/api/v1/workspace/initialize-starter", headers=h1)
        assert init_res.status_code == 200
        assert init_res.json()["rates"] >= 5

        # 3. Create Public Enquiry -> Convert to Customer & Opportunity
        pub_enq = await client.post(
            "/api/v1/public/enquiries",
            json={
                "name": "Rohan Chatterjee",
                "phone": "+91 98300 11223",
                "company": "Eastern Metro Retail",
                "email": "rohan@example.com",
                "service_required": "LED Fascia & ACP Cladding",
                "project_location": "Salt Lake Sector V, Kolkata",
                "project_description": "Full storefront signage + ACP cladding across 450 sqft elevation.",
            },
        )
        assert pub_enq.status_code == 201
        enq_list = await client.get("/api/v1/crm/enquiries", headers=h1)
        enq_id = enq_list.json()["items"][0]["id"]

        conv = await client.post(f"/api/v1/crm/enquiries/{enq_id}/convert", headers=h1)
        assert conv.status_code == 201
        opp = conv.json()
        cust_id = opp["customer_id"]

        # 4. Create Quotation -> Submit Approval -> Human Approve -> Client Accept -> Export PDF
        quote_res = await client.post(
            "/api/v1/commercial/quotations",
            headers=h1,
            json={
                "customer_id": cust_id,
                "opportunity_id": opp["id"],
                "project_title": "Eastern Metro Flagship Fascia",
                "site_location": "Salt Lake, Kolkata",
                "work_category": "signage",
                "installation_cost": "8500.00",
                "margin_pct": "15.00",
                "gst_pct": "18.00",
                "lines": [
                    {
                        "category": "led_branding",
                        "description": "SS 304 Backlit Fascia",
                        "unit": "sqft",
                        "quantity": "1",
                        "length_val": "20",
                        "width_val": "4",
                        "material_rate": "640.00",
                        "labour_rate": "145.00",
                    }
                ],
            },
        )
        assert quote_res.status_code == 201
        quote = quote_res.json()
        assert Decimal(quote["grand_total"]) > 0

        sub_q = await client.post(f"/api/v1/commercial/quotations/{quote['id']}/submit-approval", headers=h1)
        assert sub_q.status_code == 200
        assert sub_q.json()["status"] == "pending_approval"

        approvals = (await client.get("/api/v1/approvals", headers=h1)).json()
        assert len(approvals) >= 1
        dec = await client.post(
            f"/api/v1/approvals/{approvals[0]['id']}/decide",
            headers=h1,
            json={"decision": "approved", "decision_notes": "Margin & GST verified"},
        )
        assert dec.status_code == 200
        assert dec.json()["status"] == "approved"

        acc_q = await client.post(f"/api/v1/commercial/quotations/{quote['id']}/accept", headers=h1)
        assert acc_q.status_code == 200
        assert acc_q.json()["status"] == "accepted"

        pdf_res = await client.get(f"/api/v1/commercial/quotations/{quote['id']}/pdf", headers=h1)
        assert pdf_res.status_code == 200
        assert pdf_res.content.startswith(b"%PDF-1.4")

        # 5. Create Project -> Inventory SKU -> Supplier -> PO -> Approve -> GRN -> Issue -> Production -> Site Log
        proj_res = await client.post(
            "/api/v1/projects",
            headers=h1,
            json={
                "customer_id": cust_id,
                "quotation_id": quote["id"],
                "name": "Eastern Metro Signage Execution",
                "pillar": "signage-branding",
                "budget_amount": "65000.00",
                "start_date": date.today().isoformat(),
                "target_end_date": date.today().isoformat(),
            },
        )
        assert proj_res.status_code == 201
        proj = proj_res.json()
        assert len(proj["milestones"]) == 5

        inv_res = await client.post(
            "/api/v1/inventory/items",
            headers=h1,
            json={
                "sku": "INV-ACP-4MM",
                "name": "4mm PVDF ACP Sheet (Matte Black)",
                "category": "acp",
                "unit": "sheet",
                "quantity_on_hand": "5.000",
                "reorder_level": "8.000",
                "avg_unit_cost": "3200.00",
            },
        )
        assert inv_res.status_code == 201
        inv_id = inv_res.json()["id"]

        sup_res = await client.post(
            "/api/v1/procurement/suppliers",
            headers=h1,
            json={"name": "Bengal Architectural Metals", "category": "ACP & Profiles", "city": "Kolkata"},
        )
        assert sup_res.status_code == 201

        po_res = await client.post(
            "/api/v1/procurement/orders",
            headers=h1,
            json={
                "order_type": "requisition",
                "supplier_id": sup_res.json()["id"],
                "project_id": proj["id"],
                "items": [{"sku": "INV-ACP-4MM", "item_name": "4mm ACP Sheet", "unit": "sheet", "qty_ordered": "10", "unit_price": "3200.00"}],
            },
        )
        assert po_res.status_code == 201
        po_id = po_res.json()["id"]

        assert (await client.post(f"/api/v1/procurement/orders/{po_id}/approve", headers=h1)).status_code == 200
        grn_res = await client.post(
            f"/api/v1/procurement/orders/{po_id}/receive-grn",
            headers=h1,
            json={"received_qtys": {"INV-ACP-4MM": "10"}, "notes": "Batch verified at store"},
        )
        assert grn_res.status_code == 200
        assert grn_res.json()["status"] == "received"

        # Stock rose from 5 -> 15; now issue 4 sheets to project -> 11 remaining
        iss_res = await client.post(
            f"/api/v1/inventory/items/{inv_id}/movements",
            headers=h1,
            json={"movement_type": "issue", "quantity": "4", "project_id": proj["id"], "reference_code": proj["code"]},
        )
        assert iss_res.status_code == 201
        assert Decimal(iss_res.json()["balance_after"]) == Decimal("11.000")

        wo_res = await client.post(
            "/api/v1/production/work-orders",
            headers=h1,
            json={"project_id": proj["id"], "title": "CNC Channel Letter Routing", "workflow_type": "cnc", "planned_qty": 12},
        )
        assert wo_res.status_code == 201

        site_res = await client.post(
            "/api/v1/site-logs",
            headers=h1,
            json={
                "project_id": proj["id"],
                "log_date": date.today().isoformat(),
                "workers_present": 6,
                "progress_pct": 45,
                "work_completed": "Subframe anchored and elevation alignment checked.",
            },
        )
        assert site_res.status_code == 201

        # 6. Finance Invoice -> Issue -> Partial Payment -> Ageing -> Tally XML
        fin_res = await client.post(
            "/api/v1/finance/records",
            headers=h1,
            json={
                "record_type": "invoice",
                "customer_id": cust_id,
                "project_id": proj["id"],
                "quotation_id": quote["id"],
                "issue_date": date.today().isoformat(),
                "due_date": date.today().isoformat(),
                "total_amount": quote["grand_total"],
                "milestone_label": "Advance & Fabrication",
            },
        )
        assert fin_res.status_code == 201
        inv_rec = fin_res.json()
        assert (await client.post(f"/api/v1/finance/records/{inv_rec['id']}/issue", headers=h1)).status_code == 200
        pay_res = await client.post(
            f"/api/v1/finance/records/{inv_rec['id']}/record-payment",
            headers=h1,
            json={"amount": "25000.00", "reference": "UTR-998877", "mode": "NEFT"},
        )
        assert pay_res.status_code == 200
        assert pay_res.json()["status"] == "partial"

        tally_res = await client.get(f"/api/v1/finance/records/{inv_rec['id']}/tally-xml", headers=h1)
        assert tally_res.status_code == 200
        assert b"<VOUCHERNUMBER>" in tally_res.content

        # 7. Controlled Document Upload + Workforce + Tender + AI Assist + Overview
        doc_res = await client.post(
            "/api/v1/documents/upload",
            headers=h1,
            data={"title": "Shop Elevation Drawing", "folder": "Technical Drawings", "entity_type": "project", "entity_id": proj["id"]},
            files={"file": ("elevation.pdf", b"%PDF-1.4\n%test\n", "application/pdf")},
        )
        assert doc_res.status_code == 201

        overview = (await client.get("/api/v1/command-centre/overview", headers=h1)).json()
        assert Decimal(overview["kpis"]["total_collected"]) >= Decimal("25000.00")
        assert overview["kpis"]["active_projects"] >= 1

        ai_res = await client.post(
            "/api/v1/ai/assist",
            headers=h1,
            json={"mode": "executive_summary", "prompt": "Summarize billing & stock status"},
        )
        assert ai_res.status_code == 200
        assert ai_res.json()["human_approval_required"] is True
        assert ai_res.json()["provider_mode"] == "deterministic_local"

        # 8. Strict Cross-Tenant Isolation: Org B manager cannot see ADG customers, quotations, projects, or invoices!
        login2 = await client.post("/api/v1/auth/login", json={"email": "other.org@example.com", "password": _PASSWORD})
        assert login2.status_code == 200
        h2 = {"Authorization": f"Bearer {login2.json()['access_token']}"}
        assert (await client.get("/api/v1/crm/customers", headers=h2)).json() == []
        assert (await client.get("/api/v1/projects", headers=h2)).json() == []
        assert (await client.get("/api/v1/finance/records", headers=h2)).json() == []
        assert (await client.get(f"/api/v1/commercial/quotations/{quote['id']}/pdf", headers=h2)).status_code == 404


@pytest.mark.anyio
async def test_enterprise_negative_rbac_guards_and_stock_safety(
    erp_disposable_db: str,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    _dispose_db_after_test: None,
) -> None:
    """Verify negative RBAC 403 denials, stock non-negative guard, approval rejection, and tender submit lock."""
    from app.models.crm_sales import CustomerAccount

    monkeypatch.setenv("DATABASE_URL", erp_disposable_db)
    monkeypatch.setenv("JWT_SECRET_KEY", _TEST_JWT_SECRET)
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.setenv("DOCUMENTS_UPLOAD_DIR", str(tmp_path / "docs"))
    get_settings.cache_clear()

    async with get_session_factory()() as db:
        adg = (await db.execute(select(Organisation).where(Organisation.code == "ADG"))).scalar_one()
        owner_role = (
            await db.execute(select(Role).where(Role.organisation_id == adg.id, Role.code == "OWNER_DIRECTOR"))
        ).scalar_one()
        accounts_role = (
            await db.execute(select(Role).where(Role.organisation_id == adg.id, Role.code == "ACCOUNTS"))
        ).scalar_one()
        u_owner = User(
            email="owner.guard@example.com",
            full_name="Owner Guard",
            password_hash=hash_password(_PASSWORD),
            auth_provider="local",
            is_verified=True,
            is_active=True,
        )
        u_acc = User(
            email="acc.guard@example.com",
            full_name="Accounts Guard",
            password_hash=hash_password(_PASSWORD),
            auth_provider="local",
            is_verified=True,
            is_active=True,
        )
        db.add_all([u_owner, u_acc])
        await db.flush()

        now_utc = datetime.now(UTC)
        m_owner = OrganisationMembership(organisation_id=adg.id, user_id=u_owner.id, status="active", joined_at=now_utc)
        m_acc = OrganisationMembership(organisation_id=adg.id, user_id=u_acc.id, status="active", joined_at=now_utc)
        db.add_all([m_owner, m_acc])
        await db.flush()

        db.add(UserRole(organisation_id=adg.id, membership_id=m_owner.id, role_id=owner_role.id, assigned_by_membership_id=m_owner.id))
        db.add(UserRole(organisation_id=adg.id, membership_id=m_acc.id, role_id=accounts_role.id, assigned_by_membership_id=m_owner.id))

        cust = CustomerAccount(organisation_id=adg.id, code="CUS-GUARD-1", name="Guard Retail", city="Kolkata")
        db.add(cust)
        await db.commit()
        cust_id = str(cust.id)

    app = create_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        owner_tok = (await client.post("/api/v1/auth/login", json={"email": "owner.guard@example.com", "password": _PASSWORD})).json()["access_token"]
        acc_tok = (await client.post("/api/v1/auth/login", json={"email": "acc.guard@example.com", "password": _PASSWORD})).json()["access_token"]
        h_owner = {"Authorization": f"Bearer {owner_tok}"}
        h_acc = {"Authorization": f"Bearer {acc_tok}"}

        # 1. Limited ACCOUNTS role receives 403 on restricted routes
        assert (await client.post("/api/v1/workspace/initialize-starter", headers=h_acc)).status_code == 403
        assert (await client.post("/api/v1/commercial/quotations", headers=h_acc, json={"customer_id": cust_id, "project_title": "X", "lines": [{"description": "Item", "unit": "sqft", "quantity": "1", "material_rate": "100", "labour_rate": "0"}]})).status_code == 403

        # 2. Inventory stock cannot go negative
        item_res = await client.post(
            "/api/v1/inventory/items",
            headers=h_owner,
            json={"sku": "GUARD-LED-1", "name": "LED Module", "category": "led", "quantity_on_hand": "2"},
        )
        assert item_res.status_code == 201
        inv_id = item_res.json()["id"]
        neg_res = await client.post(
            f"/api/v1/inventory/items/{inv_id}/movements",
            headers=h_owner,
            json={"movement_type": "issue", "quantity": "5"},
        )
        assert neg_res.status_code == 400

        # 3. Approval rejection prevents quotation client acceptance
        q_res = await client.post(
            "/api/v1/commercial/quotations",
            headers=h_owner,
            json={
                "customer_id": cust_id,
                "project_title": "Rejected Quote Flow",
                "lines": [{"description": "Test Line", "unit": "nos", "quantity": "2", "material_rate": "500", "labour_rate": "100"}],
            },
        )
        assert q_res.status_code == 201
        qid = q_res.json()["id"]
        assert (await client.post(f"/api/v1/commercial/quotations/{qid}/submit-approval", headers=h_owner)).status_code == 200
        appr_list = (await client.get("/api/v1/approvals", headers=h_owner)).json()
        q_appr = next(a for a in appr_list if a["entity_id"] == qid)
        rej = await client.post(
            f"/api/v1/approvals/{q_appr['id']}/decide",
            headers=h_owner,
            json={"decision": "rejected", "decision_notes": "Margin below policy"},
        )
        assert rej.status_code == 200
        assert rej.json()["status"] == "rejected"
        acc_attempt = await client.post(f"/api/v1/commercial/quotations/{qid}/accept", headers=h_owner)
        assert acc_attempt.status_code == 400

        # 4. Tender PATCH cannot bypass /submit permission gate
        t_res = await client.post(
            "/api/v1/tenders",
            headers=h_owner,
            json={"tender_number": "NIT-403", "authority_name": "WBSEDCL", "title": "HQ Signage Bid"},
        )
        assert t_res.status_code == 201
        tid = t_res.json()["id"]
        bypass_res = await client.patch(f"/api/v1/tenders/{tid}", headers=h_owner, json={"status": "submitted"})
        assert bypass_res.status_code == 403


def test_gst_modes_and_tax_inclusive_boq_precision() -> None:
    line = compute_boq_line(
        BoqLineInput(
            description="Acrylic Signage",
            category="signage",
            unit="sqft",
            quantity=Decimal("10"),
            material_rate=Decimal("100.00"),
            labour_rate=Decimal("0.00"),
        )
    )
    intra = compute_quotation_totals(
        lines=[line],
        overhead_pct=Decimal("0.00"),
        contingency_pct=Decimal("0.00"),
        margin_pct=Decimal("0.00"),
        gst_pct=Decimal("18.00"),
        tax_mode="intra_state",
        is_tax_inclusive=False,
    )
    assert intra.taxable_total == Decimal("1000.00")
    assert intra.cgst_amount == Decimal("90.00")
    assert intra.sgst_amount == Decimal("90.00")
    assert intra.igst_amount == Decimal("0.00")
    assert intra.grand_total == Decimal("1180.00")

    inter = compute_quotation_totals(
        lines=[line],
        overhead_pct=Decimal("0.00"),
        contingency_pct=Decimal("0.00"),
        margin_pct=Decimal("0.00"),
        gst_pct=Decimal("18.00"),
        tax_mode="inter_state",
        is_tax_inclusive=False,
    )
    assert inter.cgst_amount == Decimal("0.00")
    assert inter.sgst_amount == Decimal("0.00")
    assert inter.igst_amount == Decimal("180.00")
    assert inter.grand_total == Decimal("1180.00")

    inclusive = compute_quotation_totals(
        lines=[line],
        overhead_pct=Decimal("0.00"),
        contingency_pct=Decimal("0.00"),
        margin_pct=Decimal("0.00"),
        gst_pct=Decimal("18.00"),
        tax_mode="intra_state",
        is_tax_inclusive=True,
    )
    assert inclusive.grand_total == Decimal("1000.00")
    assert inclusive.taxable_total == Decimal("847.46")
    assert inclusive.gst_amount == Decimal("152.54")
    assert inclusive.cgst_amount + inclusive.sgst_amount == Decimal("152.54")


@pytest.mark.anyio
async def test_postgresql_rls_composite_fk_and_hardening_guards(
    erp_disposable_db: str,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    _dispose_db_after_test: None,
) -> None:
    """Verify real adx_os_app RLS isolation, composite FKs, PATCH/revise, GRN over-receipt, and payment idempotency."""
    import hashlib
    import hmac
    import httpx
    from sqlalchemy import text
    from sqlalchemy.exc import DBAPIError, IntegrityError
    from app.db.session import set_db_tenant_context
    from app.models.crm_sales import CustomerAccount
    from app.models.estimation import Quotation
    from app.models.operations import InventoryItem, StockMovement
    from app.models.platform_security import DomainOutboxEvent, WebhookEndpoint
    from app.services.shared_platform import OutboxService, SharedPlatformService

    monkeypatch.setenv("DATABASE_URL", erp_disposable_db)
    monkeypatch.setenv("JWT_SECRET_KEY", _TEST_JWT_SECRET)
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.setenv("DOCUMENTS_UPLOAD_DIR", str(tmp_path / "docs"))
    get_settings.cache_clear()

    try:
        async with get_session_factory()() as db:
            # Ensure adx_os_app holds DML privileges in this disposable test DB
            await db.execute(text("GRANT USAGE ON SCHEMA public TO adx_os_app"))
            await db.execute(
                text("GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO adx_os_app")
            )
            await db.execute(text("REVOKE UPDATE, DELETE ON TABLE public.audit_logs FROM adx_os_app"))
            await db.execute(
                text("REVOKE UPDATE, DELETE ON TABLE public.inventory_movements FROM adx_os_app")
            )

            adg = (await db.execute(select(Organisation).where(Organisation.code == "ADG"))).scalar_one()
            org_b = (await db.execute(select(Organisation).where(Organisation.code == "ORGB"))).scalar_one()
            owner_role = (
                await db.execute(
                    select(Role).where(Role.organisation_id == adg.id, Role.code == "OWNER_DIRECTOR")
                )
            ).scalar_one()
            rls_user = User(
                email="rls.tester@example.com",
                full_name="RLS Tester",
                password_hash=hash_password(_PASSWORD),
                auth_provider="local",
                is_verified=True,
                is_active=True,
            )
            db.add(rls_user)
            await db.flush()
            m_rls = OrganisationMembership(
                organisation_id=adg.id, user_id=rls_user.id, status="active", joined_at=datetime.now(UTC)
            )
            db.add(m_rls)
            await db.flush()
            db.add(
                UserRole(
                    organisation_id=adg.id,
                    membership_id=m_rls.id,
                    role_id=owner_role.id,
                    assigned_by_membership_id=m_rls.id,
                )
            )
            c_adg = CustomerAccount(
                organisation_id=adg.id, code="RLS-ADG-1", name="RLS ADG Client", city="Kolkata"
            )
            c_b = CustomerAccount(
                organisation_id=org_b.id, code="RLS-ORGB-1", name="RLS OrgB Client", city="Delhi"
            )
            inv = InventoryItem(
                organisation_id=adg.id, sku="RLS-SKU-1", name="SS Sheet", category="metal", quantity_on_hand=Decimal("5.000")
            )
            db.add_all([c_adg, c_b, inv])
            await db.flush()
            mv = StockMovement(
                organisation_id=adg.id,
                item_id=inv.id,
                movement_type="receipt_grn",
                quantity_delta=Decimal("5.000"),
                balance_after=Decimal("5.000"),
            )
            db.add(mv)
            await db.commit()
            c_adg_id, c_b_id, mv_id = c_adg.id, c_b.id, mv.id

            # 1. Inventory immutability trigger rejects UPDATE and DELETE
            sp_mv1 = await db.begin_nested()
            with pytest.raises(DBAPIError):
                await db.execute(
                    text("UPDATE inventory_movements SET quantity_delta = 99 WHERE id = :id"),
                    {"id": mv_id},
                )
            await sp_mv1.rollback()

            sp_mv2 = await db.begin_nested()
            with pytest.raises(DBAPIError):
                await db.execute(text("DELETE FROM inventory_movements WHERE id = :id"), {"id": mv_id})
            await sp_mv2.rollback()

            # 2. Composite FK blocks cross-tenant Quotation -> Customer reference even as owner
            sp_fk = await db.begin_nested()
            with pytest.raises(IntegrityError):
                await db.execute(
                    text(
                        "INSERT INTO commercial_quotations "
                        "(organisation_id, code, customer_id, project_title) "
                        "VALUES (:org_id, 'CROSS-FK-1', :cust_id, 'Bad Cross FK')"
                    ),
                    {"org_id": adg.id, "cust_id": c_b_id},
                )
            await sp_fk.rollback()

            # 3. Runtime adx_os_app FORCE ROW LEVEL SECURITY enforcement
            await db.execute(text("SET LOCAL ROLE adx_os_app"))
            # With unset app.organisation_id -> 0 rows visible and INSERT blocked
            no_ctx_count = (
                await db.execute(text("SELECT count(*) FROM crm_customers"))
            ).scalar_one()
            assert no_ctx_count == 0
            sp_rls_ins = await db.begin_nested()
            with pytest.raises(DBAPIError):
                await db.execute(
                    text(
                        "INSERT INTO crm_customers (organisation_id, code, name) "
                        "VALUES (:org_id, 'FAIL-NOCTX', 'No Context')"
                    ),
                    {"org_id": adg.id},
                )
            await sp_rls_ins.rollback()

            # Set tenant context to ADG -> sees only ADG rows, cannot insert for Org B
            await set_db_tenant_context(db, adg.id)
            adg_codes = (await db.execute(text("SELECT code FROM crm_customers"))).scalars().all()
            assert "RLS-ADG-1" in adg_codes
            assert "RLS-ORGB-1" not in adg_codes

            sp_rls_cross = await db.begin_nested()
            with pytest.raises(DBAPIError):
                await db.execute(
                    text(
                        "INSERT INTO crm_customers (organisation_id, code, name) "
                        "VALUES (:org_id, 'FAIL-CROSS', 'Cross Tenant')"
                    ),
                    {"org_id": org_b.id},
                )
            await sp_rls_cross.rollback()
            await db.commit()

            # Reusing same session in next tx switched to Org B -> ADG invisible!
            await db.execute(text("SET LOCAL ROLE adx_os_app"))
            await set_db_tenant_context(db, org_b.id)
            org_b_codes = (await db.execute(text("SELECT code FROM crm_customers"))).scalars().all()
            assert "RLS-ORGB-1" in org_b_codes
            assert "RLS-ADG-1" not in org_b_codes
            await db.rollback()

        app = create_app()
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            tok = (
                await client.post(
                    "/api/v1/auth/login",
                    json={"email": "rls.tester@example.com", "password": _PASSWORD},
                )
            ).json()["access_token"]
            h = {"Authorization": f"Bearer {tok}"}

            # 4. Quotation PATCH in draft, lock after submit, and Rev N+1 creation
            q_create = await client.post(
                "/api/v1/commercial/quotations",
                headers=h,
                json={
                    "customer_id": str(c_adg_id),
                    "project_title": "Revision Test Signage",
                    "tax_mode": "inter_state",
                    "lines": [
                        {
                            "description": "Fascia Sign",
                            "unit": "sqft",
                            "quantity": "10",
                            "material_rate": "500",
                            "labour_rate": "100",
                        }
                    ],
                },
            )
            assert q_create.status_code == 201
            qd = q_create.json()
            assert Decimal(qd["igst_amount"]) > Decimal("0")
            assert Decimal(qd["cgst_amount"]) == Decimal("0.00")

            q_patch = await client.patch(
                f"/api/v1/commercial/quotations/{qd['id']}",
                headers=h,
                json={"project_title": "Revision Test Signage Updated", "tax_mode": "intra_state"},
            )
            assert q_patch.status_code == 200
            assert Decimal(q_patch.json()["cgst_amount"]) > Decimal("0")

            assert (
                await client.post(f"/api/v1/commercial/quotations/{qd['id']}/submit-approval", headers=h)
            ).status_code == 200
            # Re-submitting already-pending quotation rejected (400), and direct duplicate /approvals rejected (409)
            assert (
                await client.post(f"/api/v1/commercial/quotations/{qd['id']}/submit-approval", headers=h)
            ).status_code == 400
            assert (
                await client.post(
                    "/api/v1/approvals",
                    headers=h,
                    json={
                        "approval_type": "quotation",
                        "entity_type": "quotation",
                        "entity_id": qd["id"],
                        "title": "Duplicate Approval Check",
                    },
                )
            ).status_code == 409
            # Editing non-draft locked (400)
            assert (
                await client.patch(
                    f"/api/v1/commercial/quotations/{qd['id']}",
                    headers=h,
                    json={"project_title": "Illegal Edit"},
                )
            ).status_code == 400

            rev_res = await client.post(
                f"/api/v1/commercial/quotations/{qd['id']}/revise", headers=h
            )
            assert rev_res.status_code == 201
            assert rev_res.json()["revision_number"] == 2
            assert rev_res.json()["code"].endswith("-R2")
            assert rev_res.json()["parent_quotation_id"] == qd["id"]

            # 5. GRN over-receipt blocked (400)
            po_res = await client.post(
                "/api/v1/procurement/orders",
                headers=h,
                json={
                    "order_type": "purchase_order",
                    "items": [
                        {
                            "sku": "RLS-SKU-1",
                            "item_name": "SS Sheet",
                            "unit": "sheet",
                            "qty_ordered": "10",
                            "unit_price": "1500",
                        }
                    ],
                },
            )
            assert po_res.status_code == 201
            po_id = po_res.json()["id"]
            assert (await client.post(f"/api/v1/procurement/orders/{po_id}/approve", headers=h)).status_code == 200
            over_grn = await client.post(
                f"/api/v1/procurement/orders/{po_id}/receive-grn",
                headers=h,
                json={"received_qtys": {"RLS-SKU-1": "12"}},
            )
            assert over_grn.status_code == 400

            # 6. Payment settlement duplicate reference idempotency (409)
            inv_res = await client.post(
                "/api/v1/finance/records",
                headers=h,
                json={
                    "record_type": "invoice",
                    "customer_id": str(c_adg_id),
                    "issue_date": "2026-12-23",
                    "total_amount": "50000.00",
                },
            )
            assert inv_res.status_code == 201
            fin_id = inv_res.json()["id"]
            assert (await client.post(f"/api/v1/finance/records/{fin_id}/issue", headers=h)).status_code == 200
            p1 = await client.post(
                f"/api/v1/finance/records/{fin_id}/record-payment",
                headers=h,
                json={"amount": "10000.00", "reference": "UTR-998877", "mode": "neft"},
            )
            assert p1.status_code == 200
            p2 = await client.post(
                f"/api/v1/finance/records/{fin_id}/record-payment",
                headers=h,
                json={"amount": "10000.00", "reference": "utr-998877", "mode": "neft"},
            )
            assert p2.status_code == 409

            # 7. Webhook registration + HMAC-SHA256 Outbox dispatch + retry/DLQ
            wh_res = await client.post(
                "/api/v1/admin/webhooks",
                headers=h,
                json={
                    "name": "ADX AI Bridge",
                    "target_url": "https://hooks.adxverse.local/events",
                    "subscribed_events": ["*"],
                    "signing_secret": "whsec_test_hmac_secret_123456",
                },
            )
            assert wh_res.status_code == 201

            delivered_sigs: list[tuple[str, str, bytes]] = []

            async def _mock_handler(request: httpx.Request) -> httpx.Response:
                if "fail" in str(request.url):
                    return httpx.Response(500)
                delivered_sigs.append(
                    (
                        request.headers["X-ADX-Timestamp"],
                        request.headers["X-ADX-Signature-256"],
                        request.content,
                    )
                )
                return httpx.Response(202, json={"ok": True})

            async with get_session_factory()() as db:
                adg = (await db.execute(select(Organisation).where(Organisation.code == "ADG"))).scalar_one()
                await set_db_tenant_context(db, adg.id)
                stats = await OutboxService.dispatch_pending(
                    db,
                    organisation_id=adg.id,
                    transport=httpx.MockTransport(_mock_handler),
                )
                assert stats["delivered"] >= 1
                assert delivered_sigs
                ts, sig, body = delivered_sigs[0]
                expected_sig = (
                    "sha256="
                    + hmac.new(
                        b"whsec_test_hmac_secret_123456",
                        ts.encode("utf-8") + b"." + body,
                        hashlib.sha256,
                    ).hexdigest()
                )
                assert hmac.compare_digest(sig, expected_sig)

            # 8. Complete Admin Department + Invite -> Workforce Roster -> Allocation -> Activate -> Login -> Reset -> Change Password
            depts_res = await client.get("/api/v1/admin/departments", headers=h)
            assert depts_res.status_code == 200
            depts = depts_res.json()
            assert len(depts) == 8
            sales_dept = next(d for d in depts if d["code"] == "SALES")
            qa_dept = await client.post(
                "/api/v1/admin/departments",
                headers=h,
                json={"code": "QA_QC", "name": "Quality & Assurance"},
            )
            assert qa_dept.status_code == 201
            qa_dept_id = qa_dept.json()["id"]

            roles = (await client.get("/api/v1/admin/roles", headers=h)).json()
            sales_role = next(r for r in roles if r["code"] == "SALES_EXECUTIVE")
            ops_mgr_role = next(r for r in roles if r["code"] == "OPERATIONS_MANAGER")
            inv_user = await client.post(
                "/api/v1/admin/users/invite",
                headers=h,
                json={
                    "email": "staff.new@example.com",
                    "full_name": "Invited Sales Executive",
                    "role_id": sales_role["id"],
                    "department_id": sales_dept["id"],
                    "job_title": "Senior Sales",
                    "create_employee_profile": True,
                    "employment_type": "site_crew",
                },
            )
            assert inv_user.status_code == 201
            inv_data = inv_user.json()
            assert inv_data["employee_code"].startswith("EMP-")
            assert inv_data["department_name"] == sales_dept["name"]

            # Auto-created EmployeeProfile appears in Workforce roster and links membership_id
            emp_list = (await client.get("/api/v1/workforce/employees", headers=h)).json()
            created_emp = next(e for e in emp_list if e["employee_code"] == inv_data["employee_code"])
            assert created_emp["membership_id"] == inv_data["membership_id"]

            # SMTP test diagnostic fails cleanly with honest detail when SMTP_HOST is unset
            smtp_diag = await client.post("/api/v1/integrations/test-smtp", headers=h, json={})
            assert smtp_diag.status_code == 200
            assert smtp_diag.json()["sent"] is False

            # Administrator allocates new department + Operations Manager admin role
            alloc_res = await client.patch(
                f"/api/v1/admin/memberships/{inv_data['membership_id']}",
                headers=h,
                json={"department_id": qa_dept_id, "job_title": "QA & Sales Lead"},
            )
            assert alloc_res.status_code == 200
            assert alloc_res.json()["department"]["code"] == "QA_QC"
            assert alloc_res.json()["job_title"] == "QA & Sales Lead"

            role_alloc = await client.post(
                f"/api/v1/admin/memberships/{inv_data['membership_id']}/roles",
                headers=h,
                json={"role_id": ops_mgr_role["id"]},
            )
            assert role_alloc.status_code == 201

            act_path = inv_data["activation_path"]
            invite_token = act_path.split("token=")[1].split("&")[0]

            pw1 = "InvitedStaff#Pass123"
            act_res = await client.post(
                "/api/v1/auth/reset-password",
                json={
                    "token": invite_token,
                    "new_password": pw1,
                    "phone": "+91 98300 11223",
                    "skills": ["ACP Cladding", "Site Rigging"],
                },
            )
            assert act_res.status_code == 200

            staff_login1 = await client.post(
                "/api/v1/auth/login",
                json={"email": "staff.new@example.com", "password": pw1},
            )
            assert staff_login1.status_code == 200
            staff_tok1 = staff_login1.json()["access_token"]
            h_staff1 = {"Authorization": f"Bearer {staff_tok1}"}
            assert (
                await client.get("/api/v1/auth/me", headers=h_staff1)
            ).status_code == 200

            # Self-onboarding profile reflects invite contact & skills and can be updated cleanly
            my_prof = await client.get("/api/v1/workforce/my-profile", headers=h_staff1)
            assert my_prof.status_code == 200
            assert my_prof.json()["phone_masked"] == "+91 98300 11223"
            assert my_prof.json()["skills"] == ["ACP Cladding", "Site Rigging"]

            my_prof_upd = await client.patch(
                "/api/v1/workforce/my-profile",
                headers=h_staff1,
                json={"skills": ["ACP Cladding", "CNC Jali", "AutoCAD"]},
            )
            assert my_prof_upd.status_code == 200
            assert "CNC Jali" in my_prof_upd.json()["skills"]

            # 9. Multi-tenant SaaS provisioning creates an isolated second tenant with Owner invite
            from app.services.org_provisioning import provision_client_organisation

            async with get_session_factory()() as db:
                prov = await provision_client_organisation(
                    db,
                    org_code="ACME",
                    org_name="Acme Signcraft Ltd",
                    owner_email="founder@acme.example",
                    owner_full_name="Acme Founder",
                    settings=get_settings(),
                    initialize_starter=True,
                )
            assert prov.organisation_code == "ACME"
            assert prov.departments_created == 8
            assert prov.roles_created == 7
            assert prov.permissions_mapped == 46

            acme_tok = prov.activation_path.split("token=")[1].split("&")[0]
            assert (
                await client.post(
                    "/api/v1/auth/reset-password",
                    json={"token": acme_tok, "new_password": "AcmeFounder#Pass999"},
                )
            ).status_code == 200

            acme_login = await client.post(
                "/api/v1/auth/login",
                json={"email": "founder@acme.example", "password": "AcmeFounder#Pass999"},
            )
            assert acme_login.status_code == 200
            h_acme = {"Authorization": f"Bearer {acme_login.json()['access_token']}"}
            acme_depts = (await client.get("/api/v1/admin/departments", headers=h_acme)).json()
            assert len(acme_depts) == 8
            # Verify strict tenant boundary: ACME cannot see ADG's QA_QC department or ADG staff
            assert all(d["code"] != "QA_QC" for d in acme_depts)
            acme_staff = (await client.get("/api/v1/workforce/employees", headers=h_acme)).json()
            assert all(e["employee_code"] == "EMP-0001" for e in acme_staff)

            # Forgot password -> reset password -> old session token MUST return 401!
            forgot_res = await client.post(
                "/api/v1/auth/forgot-password",
                json={"email": "staff.new@example.com"},
            )
            assert forgot_res.status_code == 200
            reset_path = forgot_res.json()["recovery_path"]
            assert reset_path
            reset_token = reset_path.split("token=")[1].split("&")[0]

            pw2 = "ResetStaff#Pass456!"
            assert (
                await client.post(
                    "/api/v1/auth/reset-password",
                    json={"token": reset_token, "new_password": pw2},
                )
            ).status_code == 200

            # Old access token must be rejected after reset
            assert (
                await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {staff_tok1}"})
            ).status_code == 401

            staff_login2 = await client.post(
                "/api/v1/auth/login",
                json={"email": "staff.new@example.com", "password": pw2},
            )
            assert staff_login2.status_code == 200
            staff_tok2 = staff_login2.json()["access_token"]

            pw3 = "ChangedStaff#Pass789!"
            chg_res = await client.post(
                "/api/v1/auth/change-password",
                headers={"Authorization": f"Bearer {staff_tok2}"},
                json={"current_password": pw2, "new_password": pw3},
            )
            assert chg_res.status_code == 200
            assert (
                await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {staff_tok2}"})
            ).status_code == 401
            assert (
                await client.post(
                    "/api/v1/auth/login",
                    json={"email": "staff.new@example.com", "password": pw3},
                )
            ).status_code == 200
    finally:
        await dispose_engine()
        get_settings.cache_clear()


@pytest.mark.anyio
async def test_market_ready_tier1_tier2_tier3_suite(
    erp_disposable_db: str,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    _dispose_db_after_test: None,
) -> None:
    """Verify Worker, Portal Links, Invoice/PO PDFs, Site Photos, Job Costing, Payroll/Leave, WhatsApp, and Platform Admin."""
    from datetime import timedelta

    monkeypatch.setenv("DATABASE_URL", erp_disposable_db)
    monkeypatch.setenv("JWT_SECRET_KEY", _TEST_JWT_SECRET)
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.setenv("DOCUMENTS_UPLOAD_DIR", str(tmp_path / "docs"))
    monkeypatch.setenv("PLATFORM_ADMIN_EMAILS", '["super.admin@example.com"]')
    get_settings.cache_clear()

    async with get_session_factory()() as db:
        adg = (await db.execute(select(Organisation).where(Organisation.code == "ADG"))).scalar_one()
        owner_role = (
            await db.execute(select(Role).where(Role.organisation_id == adg.id, Role.code == "OWNER_DIRECTOR"))
        ).scalar_one()
        u = User(
            email="super.admin@example.com",
            full_name="Super Admin Owner",
            password_hash=hash_password(_PASSWORD),
            auth_provider="local",
            is_verified=True,
            is_active=True,
        )
        db.add(u)
        await db.flush()
        now_utc = datetime.now(UTC)
        m = OrganisationMembership(organisation_id=adg.id, user_id=u.id, status="active", joined_at=now_utc)
        db.add(m)
        await db.flush()
        db.add(UserRole(organisation_id=adg.id, membership_id=m.id, role_id=owner_role.id, assigned_by_membership_id=m.id))
        await db.commit()

    app = create_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        tok = (await client.post("/api/v1/auth/login", json={"email": "super.admin@example.com", "password": _PASSWORD})).json()["access_token"]
        h = {"Authorization": f"Bearer {tok}"}

        # Starter catalogs for worker rules + rate library
        assert (await client.post("/api/v1/workspace/initialize-starter", headers=h)).status_code == 200

        # Customer + WhatsApp log
        cust = (
            await client.post(
                "/api/v1/crm/customers",
                headers=h,
                json={"name": "Eastern Metro Corp", "contact_phone": "+919830012345", "city": "Kolkata"},
            )
        ).json()
        wa_res = await client.post(
            f"/api/v1/crm/customers/{cust['id']}/whatsapp",
            headers=h,
            json={"phone": "+919830012345", "message": "Your signage fabrication is scheduled for dispatch tomorrow."},
        )
        assert wa_res.status_code == 200
        assert wa_res.json()["status"] == "logged_offline_not_configured"

        # Quotation + Client Portal Link -> Client Decision updates status to accepted!
        quote_res = await client.post(
            "/api/v1/commercial/quotations",
            headers=h,
            json={
                "customer_id": cust["id"],
                "project_title": "Metro Pylon & LED Signage",
                "lines": [
                    {
                        "category": "signage",
                        "description": "LED Pylon Sign",
                        "unit": "sqft",
                        "length_val": "10",
                        "width_val": "4",
                        "quantity": "1",
                        "material_rate": "800",
                        "labour_rate": "200",
                    }
                ],
            },
        )
        assert quote_res.status_code == 201
        quote = quote_res.json()
        q_link = await client.post(
            "/api/v1/portal-links",
            headers=h,
            json={"portal_type": "quotation", "entity_id": quote["id"], "label": "Eastern Metro Sign-Off"},
        )
        assert q_link.status_code == 201
        q_token = q_link.json()["portal_path"].split("/portal/")[1]

        portal_get = await client.get(f"/api/v1/public/portal/{q_token}")
        assert portal_get.status_code == 200
        assert portal_get.json()["quotation"]["code"] == quote["code"]

        portal_dec = await client.post(
            f"/api/v1/public/portal/{q_token}/decision",
            json={"decision": "accepted", "notes": "Approved for immediate fabrication."},
        )
        assert portal_dec.status_code == 200
        assert portal_dec.json()["status"] == "accepted"

        # Project + Site Photo Proof upload + Site Log + Project Portal Link + Job Costing + PO PDF + Invoice PDF
        proj = (
            await client.post(
                "/api/v1/projects",
                headers=h,
                json={"customer_id": cust["id"], "quotation_id": quote["id"], "name": "Metro Station Pylons", "budget_amount": "55000"},
            )
        ).json()

        photo_doc = await client.post(
            "/api/v1/documents/upload",
            headers=h,
            data={"title": "Site Proof Day 1", "folder": "Site Proofs", "entity_type": "project", "entity_id": proj["id"]},
            files={"file": ("site1.png", b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR", "image/png")},
        )
        assert photo_doc.status_code == 201
        photo_id = photo_doc.json()["id"]

        site_log = await client.post(
            "/api/v1/site-logs",
            headers=h,
            json={
                "project_id": proj["id"],
                "log_date": date.today().isoformat(),
                "workers_present": 5,
                "progress_pct": 40,
                "work_completed": "Erected foundation anchor bolts.",
                "photo_refs": [photo_id],
            },
        )
        assert site_log.status_code == 201
        assert photo_id in site_log.json()["photo_refs"]

        p_link = await client.post(
            "/api/v1/portal-links",
            headers=h,
            json={"portal_type": "project", "entity_id": proj["id"], "label": "Metro Tracker"},
        )
        assert p_link.status_code == 201
        p_token = p_link.json()["portal_path"].split("/portal/")[1]
        p_get = await client.get(f"/api/v1/public/portal/{p_token}")
        assert p_get.status_code == 200
        assert len(p_get.json()["project"]["photos"]) == 1
        assert (await client.get(f"/api/v1/public/portal/{p_token}/photos/{photo_id}")).status_code == 200

        # Supplier PO + PDF
        sup = (await client.post("/api/v1/procurement/suppliers", headers=h, json={"name": "AluBond India", "category": "ACP"})).json()
        po = (
            await client.post(
                "/api/v1/procurement/orders",
                headers=h,
                json={
                    "order_type": "purchase_order",
                    "supplier_id": sup["id"],
                    "project_id": proj["id"],
                    "items": [{"sku": "ACP-4MM", "item_name": "4mm ACP Sheet", "unit": "sheet", "qty_ordered": 10, "unit_price": 1800}],
                },
            )
        ).json()
        po_pdf = await client.get(f"/api/v1/procurement/orders/{po['id']}/pdf", headers=h)
        assert po_pdf.status_code == 200
        assert po_pdf.content.startswith(b"%PDF-1.4")

        # Overdue invoice -> worker cycle -> Finance PDF + Job Costing
        past_due = (date.today() - timedelta(days=5)).isoformat()
        inv = (
            await client.post(
                "/api/v1/finance/records",
                headers=h,
                json={
                    "record_type": "invoice",
                    "customer_id": cust["id"],
                    "project_id": proj["id"],
                    "quotation_id": quote["id"],
                    "issue_date": past_due,
                    "due_date": past_due,
                    "total_amount": "25000.00",
                    "milestone_label": "Milestone 1",
                },
            )
        ).json()
        assert (await client.post(f"/api/v1/finance/records/{inv['id']}/issue", headers=h)).status_code == 200
        inv_pdf = await client.get(f"/api/v1/finance/records/{inv['id']}/pdf", headers=h)
        assert inv_pdf.status_code == 200
        assert inv_pdf.content.startswith(b"%PDF-1.4")

        worker_res = await client.post("/api/v1/automations/run-now", headers=h)
        assert worker_res.status_code == 200
        assert worker_res.json()["invoices_marked_overdue"] >= 1

        costing = await client.get(f"/api/v1/projects/{proj['id']}/costing", headers=h)
        assert costing.status_code == 200
        assert Decimal(costing.json()["po_committed"]) > Decimal("0.00")
        assert (await client.get("/api/v1/bi/job-costing", headers=h)).status_code == 200

        # Workforce Bulk Import + Invite + Onboarding Approval + Leave + Payroll CSV
        roles = (await client.get("/api/v1/admin/roles", headers=h)).json()
        fab_role = next(r for r in roles if r["code"] == "FABRICATION_TEAM")
        inv_staff = await client.post(
            "/api/v1/admin/users/invite",
            headers=h,
            json={"email": "crew.lead@example.com", "full_name": "Crew Lead", "role_id": fab_role["id"]},
        )
        assert inv_staff.status_code == 201
        tok_staff = inv_staff.json()["activation_path"].split("token=")[1].split("&")[0]
        assert (
            await client.post(
                "/api/v1/auth/reset-password",
                json={"token": tok_staff, "new_password": "CrewLead#Pass2026!", "phone": "+919000011111", "skills": ["Welding"]},
            )
        ).status_code == 200
        crew_login = (await client.post("/api/v1/auth/login", json={"email": "crew.lead@example.com", "password": "CrewLead#Pass2026!"})).json()
        h_crew = {"Authorization": f"Bearer {crew_login['access_token']}"}
        assert (
            await client.post(
                "/api/v1/workforce/leave-requests",
                headers=h_crew,
                json={"log_date": (date.today() + timedelta(days=2)).isoformat(), "hours_requested": 8, "reason": "Family event"},
            )
        ).status_code == 201

        bulk = await client.post(
            "/api/v1/workforce/bulk-import",
            headers=h,
            json={"employees": [{"full_name": "Bulk Helper", "designation": "Fitter", "employment_type": "site_crew"}]},
        )
        assert bulk.status_code == 201

        roster = (await client.get("/api/v1/workforce/employees", headers=h)).json()
        crew_emp = next(e for e in roster if e["employee_code"] == inv_staff.json()["employee_code"])
        assert crew_emp["onboarding_status"] == "submitted"
        assert (await client.post(f"/api/v1/workforce/employees/{crew_emp['id']}/approve-onboarding", headers=h)).json()["onboarding_status"] == "approved"

        payroll_csv = await client.get("/api/v1/workforce/payroll-export?format=csv", headers=h)
        assert payroll_csv.status_code == 200
        assert b"EmployeeCode,FullName" in payroll_csv.content

        # Platform Super-Admin fail-closed for crew, open for PLATFORM_ADMIN_EMAILS
        assert (await client.get("/api/v1/platform/overview", headers=h_crew)).status_code == 403
        plat_ov = await client.get("/api/v1/platform/overview", headers=h)
        assert plat_ov.status_code == 200
        assert plat_ov.json()["total_organisations"] >= 1

        new_org = await client.post(
            "/api/v1/platform/organisations",
            headers=h,
            json={
                "code": "NOVA",
                "name": "Nova Architectural Graphics",
                "owner_email": "owner@nova.example",
                "owner_full_name": "Nova Director",
                "plan_tier": "growth",
                "max_seats": 15,
            },
        )
        assert new_org.status_code == 201
        upd_plan = await client.patch(
            f"/api/v1/platform/organisations/{new_org.json()['organisation_id']}/plan",
            headers=h,
            json={"plan_tier": "enterprise", "max_seats": 50},
        )
    assert upd_plan.status_code == 200
    assert upd_plan.json()["max_seats"] == 50
    await dispose_engine()
    get_settings.cache_clear()
