"""Finance operational billing/ageing/Tally XML, tenders, workforce HR, Command Centre & BI analytics."""

from __future__ import annotations

import csv
import io
import uuid
from datetime import date, timedelta
from decimal import Decimal
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import Response
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    _parse_request_id,
    enforce_csrf_for_cookie_auth,
    extract_client_ip,
    get_current_principal,
    require_permissions,
)
from app.db.session import get_db_session
from app.models.crm_sales import CustomerAccount, SalesOpportunity
from app.models.enquiry import Enquiry
from app.models.estimation import Quotation
from app.models.finance_workforce import (
    ApprovalRequest,
    EmployeeProfile,
    FinanceLedgerEntry,
    GovernmentTender,
    WorkforceAttendanceLog,
    WorkspaceTask,
)
from app.models.operations import (
    InventoryItem,
    ProductionWorkOrder,
    Project,
    PurchaseOrder,
    StockMovement,
    Supplier,
)
from app.models.organisation import Department
from app.repositories.audit_log import AuditLogRepository
from app.schemas.erp import (
    AttendanceCreate,
    AttendanceResponse,
    BulkEmployeeImportRequest,
    EmployeeCreate,
    EmployeeResponse,
    FinanceRecordCreate,
    FinanceRecordResponse,
    LeaveRequestCreate,
    MyWorkforceProfileUpdate,
    PaymentAllocationRequest,
    TenderCreate,
    TenderResponse,
    TenderUpdate,
)
from app.services.costing import q2
from app.services.integrations import render_tally_voucher_xml
from app.services.membership import CurrentPrincipal
from app.services.pdf_export import render_document_pdf
from app.services.rbac import AuthorizedPrincipal
from app.services.rbac_governance import AuditRequestContext
from app.services.shared_platform import SharedPlatformService, next_entity_code

router = APIRouter(tags=["finance-workforce-bi"])


def _ctx(request: Request) -> AuditRequestContext:
    return AuditRequestContext(
        method=request.method,
        path=request.url.path,
        request_id=_parse_request_id(request),
        ip_address=extract_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
    )


# --- Module 10: Operational Finance & Tally XML Authority Handoff ---

@router.get("/finance/records", response_model=list[FinanceRecordResponse])
async def list_finance_records(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("finance.invoice.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    record_type: str | None = None,
) -> list[FinanceRecordResponse]:
    org_id = authorized.principal.organisation.id
    stmt = (
        select(FinanceLedgerEntry)
        .where(FinanceLedgerEntry.organisation_id == org_id)
        .order_by(desc(FinanceLedgerEntry.issue_date), desc(FinanceLedgerEntry.created_at))
    )
    if record_type:
        stmt = stmt.where(FinanceLedgerEntry.record_type == record_type)
    rows = (await db.execute(stmt)).scalars().all()
    return [FinanceRecordResponse.model_validate(r) for r in rows]


@router.post(
    "/finance/records",
    response_model=FinanceRecordResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_finance_record(
    request: Request,
    payload: FinanceRecordCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("finance.invoice.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> FinanceRecordResponse:
    org_id = authorized.principal.organisation.id
    if payload.customer_id is not None:
        cust = (
            await db.execute(
                select(CustomerAccount).where(
                    CustomerAccount.organisation_id == org_id, CustomerAccount.id == payload.customer_id
                )
            )
        ).scalar_one_or_none()
        if cust is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer account not found.")
    if payload.supplier_id is not None:
        sup = (
            await db.execute(
                select(Supplier).where(Supplier.organisation_id == org_id, Supplier.id == payload.supplier_id)
            )
        ).scalar_one_or_none()
        if sup is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Supplier not found.")
    if payload.project_id is not None:
        proj = (
            await db.execute(
                select(Project).where(Project.organisation_id == org_id, Project.id == payload.project_id)
            )
        ).scalar_one_or_none()
        if proj is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    if payload.quotation_id is not None:
        quote = (
            await db.execute(
                select(Quotation).where(Quotation.organisation_id == org_id, Quotation.id == payload.quotation_id)
            )
        ).scalar_one_or_none()
        if quote is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quotation not found.")

    prefix_map = {
        "invoice": "INV",
        "proforma": "PI",
        "advance": "ADV",
        "payable_bill": "BILL",
        "expense": "EXP",
    }
    code = await next_entity_code(
        db,
        model=FinanceLedgerEntry,
        code_col=FinanceLedgerEntry.code,
        org_id=org_id,
        prefix=prefix_map.get(payload.record_type, "FIN"),
    )
    entry = FinanceLedgerEntry(
        organisation_id=org_id,
        code=code,
        record_type=payload.record_type,
        customer_id=payload.customer_id,
        supplier_id=payload.supplier_id,
        project_id=payload.project_id,
        quotation_id=payload.quotation_id,
        tally_voucher_ref=payload.tally_voucher_ref,
        issue_date=payload.issue_date,
        due_date=payload.due_date,
        total_amount=q2(payload.total_amount),
        paid_amount=Decimal("0.00"),
        status="draft",
        milestone_label=payload.milestone_label,
        notes=payload.notes,
    )
    db.add(entry)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="finance.record.created",
        entity_type="finance_record",
        entity_id=str(entry.id),
        metadata={"code": entry.code, "type": entry.record_type, "amount": str(entry.total_amount), "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="finance.record.created",
        aggregate_type="finance_record",
        aggregate_id=str(entry.id),
        payload={"code": entry.code, "type": entry.record_type, "amount": str(entry.total_amount)},
    )
    await db.commit()
    await db.refresh(entry)
    return FinanceRecordResponse.model_validate(entry)


@router.post(
    "/finance/records/{record_id}/issue",
    response_model=FinanceRecordResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def issue_finance_record(
    request: Request,
    record_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("finance.invoice.issue"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> FinanceRecordResponse:
    org_id = authorized.principal.organisation.id
    entry = (
        await db.execute(
            select(FinanceLedgerEntry).where(
                FinanceLedgerEntry.organisation_id == org_id, FinanceLedgerEntry.id == record_id
            )
        )
    ).scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Finance record not found.")
    if entry.status != "draft":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only draft records can be issued.")

    entry.status = "issued"
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="finance.record.issued",
        entity_type="finance_record",
        entity_id=str(entry.id),
        metadata={"code": entry.code, "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="finance.record.issued",
        aggregate_type="finance_record",
        aggregate_id=str(entry.id),
        payload={"code": entry.code, "total_amount": str(entry.total_amount)},
    )
    await db.commit()
    await db.refresh(entry)
    return FinanceRecordResponse.model_validate(entry)


@router.post(
    "/finance/records/{record_id}/record-payment",
    response_model=FinanceRecordResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def record_payment_settlement(
    request: Request,
    record_id: uuid.UUID,
    payload: PaymentAllocationRequest,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("finance.receivables.reconcile"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> FinanceRecordResponse:
    org_id = authorized.principal.organisation.id
    entry = (
        await db.execute(
            select(FinanceLedgerEntry)
            .where(FinanceLedgerEntry.organisation_id == org_id, FinanceLedgerEntry.id == record_id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Finance record not found.")
    if entry.status == "void":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot settle voided record.")

    clean_ref = (payload.reference or "").strip()
    if clean_ref:
        existing_refs = {
            str(item.get("reference", "")).strip().lower()
            for item in entry.payment_history
            if isinstance(item, dict) and item.get("reference")
        }
        if clean_ref.lower() in existing_refs:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Payment reference {clean_ref!r} has already been recorded for {entry.code}.",
            )

    inc = q2(payload.amount)
    new_paid = q2(entry.paid_amount + inc)
    if new_paid > entry.total_amount:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Settlement exceeds outstanding balance.")

    history = list(entry.payment_history)
    history.append(
        {
            "date": date.today().isoformat(),
            "amount": str(inc),
            "reference": clean_ref or None,
            "mode": payload.mode,
        }
    )
    entry.payment_history = history
    entry.paid_amount = new_paid
    entry.status = "paid" if new_paid == entry.total_amount else "partial"

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="finance.payment.recorded",
        entity_type="finance_record",
        entity_id=str(entry.id),
        metadata={"code": entry.code, "paid": str(inc), "status": entry.status, "reference": clean_ref, "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="finance.payment.recorded",
        aggregate_type="finance_record",
        aggregate_id=str(entry.id),
        payload={"code": entry.code, "paid": str(inc), "status": entry.status},
    )
    await db.commit()
    await db.refresh(entry)
    return FinanceRecordResponse.model_validate(entry)


@router.get("/finance/ageing")
async def get_ageing_report(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("finance.invoice.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, object]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(FinanceLedgerEntry).where(
                    FinanceLedgerEntry.organisation_id == org_id,
                    FinanceLedgerEntry.status.notin_(["paid", "void"]),
                )
            )
        )
        .scalars()
        .all()
    )
    today = date.today()
    receivables = {"0-30": Decimal("0.00"), "31-60": Decimal("0.00"), "61-90": Decimal("0.00"), "90+": Decimal("0.00")}
    payables = {"0-30": Decimal("0.00"), "31-60": Decimal("0.00"), "61-90": Decimal("0.00"), "90+": Decimal("0.00")}

    for r in rows:
        outstanding = q2(r.total_amount - r.paid_amount)
        if outstanding <= 0:
            continue
        ref_date = r.due_date or r.issue_date
        age = max(0, (today - ref_date).days)
        bucket = "0-30" if age <= 30 else ("31-60" if age <= 60 else ("61-90" if age <= 90 else "90+"))
        if r.record_type in {"invoice", "proforma"}:
            receivables[bucket] = q2(receivables[bucket] + outstanding)
        else:
            payables[bucket] = q2(payables[bucket] + outstanding)

    return {
        "accounting_authority_notice": "Tally Prime remains the official statutory accounting ledger.",
        "receivables_ageing": {k: str(v) for k, v in receivables.items()},
        "payables_ageing": {k: str(v) for k, v in payables.items()},
    }


@router.get("/finance/records/{record_id}/tally-xml")
async def export_tally_xml(
    record_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("finance.ledger.export"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> Response:
    org = authorized.principal.organisation
    entry = (
        await db.execute(
            select(FinanceLedgerEntry).where(
                FinanceLedgerEntry.organisation_id == org.id, FinanceLedgerEntry.id == record_id
            )
        )
    ).scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Finance record not found.")

    party_name = "Cash / General Party"
    if entry.customer_id:
        cust = (
            await db.execute(
                select(CustomerAccount).where(
                    CustomerAccount.organisation_id == org.id, CustomerAccount.id == entry.customer_id
                )
            )
        ).scalar_one_or_none()
        if cust:
            party_name = cust.name
    elif entry.supplier_id:
        sup = (
            await db.execute(
                select(Supplier).where(Supplier.organisation_id == org.id, Supplier.id == entry.supplier_id)
            )
        ).scalar_one_or_none()
        if sup:
            party_name = sup.name

    cgst_str: str | None = None
    sgst_str: str | None = None
    igst_str: str | None = None
    if entry.quotation_id:
        linked_quote = (
            await db.execute(
                select(Quotation).where(Quotation.organisation_id == org.id, Quotation.id == entry.quotation_id)
            )
        ).scalar_one_or_none()
        if linked_quote is not None:
            cgst_str = str(linked_quote.cgst_amount)
            sgst_str = str(linked_quote.sgst_amount)
            igst_str = str(linked_quote.igst_amount)

    xml = render_tally_voucher_xml(
        organisation_name=org.name,
        voucher_code=entry.code,
        voucher_type=entry.record_type,
        party_name=party_name,
        issue_date_iso=entry.issue_date.isoformat(),
        amount_str=str(entry.total_amount),
        narration=entry.notes or entry.milestone_label or f"ADX OS {entry.code}",
        cgst_amount=cgst_str,
        sgst_amount=sgst_str,
        igst_amount=igst_str,
    )
    return Response(
        content=xml,
        media_type="application/xml",
        headers={"Content-Disposition": f'attachment; filename="{entry.code}-tally.xml"'},
    )


@router.get("/finance/records/{record_id}/pdf")
async def export_finance_record_pdf(
    record_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("finance.invoice.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> Response:
    org = authorized.principal.organisation
    entry = (
        await db.execute(
            select(FinanceLedgerEntry).where(
                FinanceLedgerEntry.organisation_id == org.id, FinanceLedgerEntry.id == record_id
            )
        )
    ).scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Finance record not found.")

    party_name = "General Account"
    party_gstin = "Unregistered"
    if entry.customer_id:
        cust = (
            await db.execute(
                select(CustomerAccount).where(
                    CustomerAccount.organisation_id == org.id, CustomerAccount.id == entry.customer_id
                )
            )
        ).scalar_one_or_none()
        if cust:
            party_name = cust.name
            party_gstin = cust.gstin or "Unregistered"
    elif entry.supplier_id:
        sup = (
            await db.execute(
                select(Supplier).where(Supplier.organisation_id == org.id, Supplier.id == entry.supplier_id)
            )
        ).scalar_one_or_none()
        if sup:
            party_name = sup.name
            party_gstin = sup.gstin or "Unregistered"

    body_lines = [
        f"Milestone / Narrative : {entry.milestone_label or entry.record_type.title()}",
        f"Total Billed Amount   : INR {entry.total_amount:,.2f}",
        f"Paid / Settled        : INR {entry.paid_amount:,.2f}",
        f"Balance Outstanding   : INR {q2(entry.total_amount - entry.paid_amount):,.2f}",
    ]
    if entry.quotation_id:
        q = (
            await db.execute(
                select(Quotation).where(Quotation.organisation_id == org.id, Quotation.id == entry.quotation_id)
            )
        ).scalar_one_or_none()
        if q is not None:
            body_lines.extend(
                [
                    f"Linked Quotation      : {q.code} (Tax mode: {q.tax_mode})",
                    f"Taxable Subtotal      : INR {q.subtotal:,.2f}",
                    f"CGST / SGST / IGST    : INR {q.cgst_amount:,.2f} / {q.sgst_amount:,.2f} / {q.igst_amount:,.2f}",
                ]
            )
    if entry.payment_history:
        body_lines.append("-" * 88)
        body_lines.append("Payment History:")
        for p in entry.payment_history:
            if isinstance(p, dict):
                body_lines.append(
                    f"  - {p.get('date', '')} | {p.get('mode', '')} | Ref: {p.get('reference', '-')} | INR {p.get('amount', '0.00')}"
                )

    pdf_bytes = render_document_pdf(
        title=f"{org.name.upper()} — {entry.record_type.replace('_', ' ').upper()}",
        subtitle=f"{entry.code} · Status: {entry.status.upper()} · Tally Ref: {entry.tally_voucher_ref or 'Pending'}",
        metadata_lines=[
            f"Party Name  : {party_name}",
            f"Party GSTIN : {party_gstin}",
            f"Issue Date  : {entry.issue_date.isoformat()} · Due Date: {entry.due_date.isoformat() if entry.due_date else 'On Receipt'}",
        ],
        body_lines=body_lines,
        footer_note=f"ADX OS · {org.name} · Tally Prime remains statutory accounting authority",
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{entry.code}.pdf"'},
    )


# --- Government Tenders ---

@router.get("/tenders", response_model=list[TenderResponse])
async def list_tenders(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("government_tenders.bid.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[TenderResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(GovernmentTender)
                .where(GovernmentTender.organisation_id == org_id)
                .order_by(desc(GovernmentTender.created_at))
            )
        )
        .scalars()
        .all()
    )
    return [TenderResponse.model_validate(r) for r in rows]


@router.post(
    "/tenders",
    response_model=TenderResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_tender(
    request: Request,
    payload: TenderCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("government_tenders.bid.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> TenderResponse:
    org_id = authorized.principal.organisation.id
    code = await next_entity_code(
        db, model=GovernmentTender, code_col=GovernmentTender.code, org_id=org_id, prefix="TND"
    )
    row = GovernmentTender(
        organisation_id=org_id,
        code=code,
        tender_number=payload.tender_number.strip(),
        authority_name=payload.authority_name.strip(),
        title=payload.title.strip(),
        emd_amount=payload.emd_amount,
        estimated_value=payload.estimated_value,
        submission_deadline=payload.submission_deadline,
        status="preparing",
        checklist=payload.checklist,
        owner_membership_id=authorized.principal.membership.id,
        notes=payload.notes,
    )
    db.add(row)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="tender.bid.created",
        entity_type="government_tender",
        entity_id=str(row.id),
        metadata={"code": row.code, "tender_number": row.tender_number, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(row)
    return TenderResponse.model_validate(row)


@router.patch(
    "/tenders/{tender_id}",
    response_model=TenderResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def update_tender(
    request: Request,
    tender_id: uuid.UUID,
    payload: TenderUpdate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("government_tenders.bid.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> TenderResponse:
    org_id = authorized.principal.organisation.id
    row = (
        await db.execute(
            select(GovernmentTender).where(
                GovernmentTender.organisation_id == org_id, GovernmentTender.id == tender_id
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tender not found.")
    if payload.status == "submitted":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Use /submit endpoint requiring government_tenders.bid.submit permission.",
        )
    if payload.status is not None:
        row.status = payload.status
    if payload.checklist is not None:
        row.checklist = payload.checklist
    if payload.notes is not None:
        row.notes = payload.notes
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="tender.bid.updated",
        entity_type="government_tender",
        entity_id=str(row.id),
        metadata={"code": row.code, "status": row.status, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(row)
    return TenderResponse.model_validate(row)


@router.post(
    "/tenders/{tender_id}/submit",
    response_model=TenderResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def submit_tender_bid(
    request: Request,
    tender_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("government_tenders.bid.submit"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> TenderResponse:
    org_id = authorized.principal.organisation.id
    row = (
        await db.execute(
            select(GovernmentTender).where(
                GovernmentTender.organisation_id == org_id, GovernmentTender.id == tender_id
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tender not found.")
    row.status = "submitted"
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="tender.bid.submitted",
        entity_type="government_tender",
        entity_id=str(row.id),
        metadata={"code": row.code, "tender_number": row.tender_number, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(row)
    return TenderResponse.model_validate(row)


# --- Module 11: Workforce / HR ---

@router.get("/workforce/employees", response_model=list[EmployeeResponse])
async def list_employees(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("workforce.roster.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[EmployeeResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(EmployeeProfile)
                .where(EmployeeProfile.organisation_id == org_id)
                .order_by(EmployeeProfile.employee_code)
            )
        )
        .scalars()
        .all()
    )
    return [EmployeeResponse.model_validate(r) for r in rows]


@router.post(
    "/workforce/employees",
    response_model=EmployeeResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_employee(
    request: Request,
    payload: EmployeeCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("workforce.roster.manage"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> EmployeeResponse:
    org_id = authorized.principal.organisation.id
    if payload.department_id is not None:
        dept = (
            await db.execute(
                select(Department).where(
                    Department.organisation_id == org_id, Department.id == payload.department_id
                )
            )
        ).scalar_one_or_none()
        if dept is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found.")
    code = await next_entity_code(
        db, model=EmployeeProfile, code_col=EmployeeProfile.employee_code, org_id=org_id, prefix="EMP"
    )
    emp = EmployeeProfile(
        organisation_id=org_id,
        employee_code=code,
        full_name=payload.full_name.strip(),
        designation=payload.designation.strip(),
        employment_type=payload.employment_type,
        department_id=payload.department_id,
        phone_masked=payload.phone_masked,
        skills=payload.skills,
        shift_name=payload.shift_name,
        leave_balance_days=payload.leave_balance_days,
    )
    db.add(emp)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="workforce.employee.created",
        entity_type="employee_profile",
        entity_id=str(emp.id),
        metadata={"employee_code": emp.employee_code, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(emp)
    return EmployeeResponse.model_validate(emp)


@router.get("/workforce/my-profile", response_model=EmployeeResponse | None)
async def get_my_workforce_profile(
    principal: Annotated[CurrentPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> EmployeeResponse | None:
    """Return the signed-in user's own linked EmployeeProfile for the active organisation."""
    emp = (
        await db.execute(
            select(EmployeeProfile).where(
                EmployeeProfile.organisation_id == principal.organisation.id,
                EmployeeProfile.membership_id == principal.membership.id,
            )
        )
    ).scalar_one_or_none()
    return EmployeeResponse.model_validate(emp) if emp is not None else None


@router.patch(
    "/workforce/my-profile",
    response_model=EmployeeResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def update_my_workforce_profile(
    request: Request,
    payload: MyWorkforceProfileUpdate,
    principal: Annotated[CurrentPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> EmployeeResponse:
    """Allow an active employee to complete or update their own contact/skills onboarding."""
    org_id = principal.organisation.id
    emp = (
        await db.execute(
            select(EmployeeProfile)
            .where(
                EmployeeProfile.organisation_id == org_id,
                EmployeeProfile.membership_id == principal.membership.id,
            )
            .with_for_update()
        )
    ).scalar_one_or_none()
    if emp is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No linked employee roster profile exists for your membership.",
        )

    if "phone_masked" in payload.model_fields_set:
        emp.phone_masked = payload.phone_masked.strip()[:40] if payload.phone_masked and payload.phone_masked.strip() else None
    if "skills" in payload.model_fields_set and payload.skills is not None:
        emp.skills = [s.strip()[:60] for s in payload.skills if isinstance(s, str) and s.strip()][:20]
    if "onboarding_checklist" in payload.model_fields_set and payload.onboarding_checklist is not None:
        emp.onboarding_checklist = payload.onboarding_checklist[:20]
    if emp.onboarding_status == "pending_activation":
        emp.onboarding_status = "submitted"

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=principal.membership.id,
        action="workforce.self_profile.updated",
        entity_type="employee_profile",
        entity_id=str(emp.id),
        metadata={"employee_code": emp.employee_code, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(emp)
    return EmployeeResponse.model_validate(emp)


@router.post(
    "/workforce/employees/{emp_id}/approve-onboarding",
    response_model=EmployeeResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def approve_employee_onboarding(
    request: Request,
    emp_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("workforce.roster.manage"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> EmployeeResponse:
    org_id = authorized.principal.organisation.id
    emp = (
        await db.execute(
            select(EmployeeProfile).where(
                EmployeeProfile.organisation_id == org_id, EmployeeProfile.id == emp_id
            )
        )
    ).scalar_one_or_none()
    if emp is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee profile not found.")
    emp.onboarding_status = "approved"
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="workforce.onboarding.approved",
        entity_type="employee_profile",
        entity_id=str(emp.id),
        metadata={"employee_code": emp.employee_code, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(emp)
    return EmployeeResponse.model_validate(emp)


@router.post(
    "/workforce/bulk-import",
    response_model=list[EmployeeResponse],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def bulk_import_employees(
    request: Request,
    payload: BulkEmployeeImportRequest,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("workforce.roster.manage"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[EmployeeResponse]:
    org_id = authorized.principal.organisation.id
    created: list[EmployeeProfile] = []
    for item in payload.employees:
        code = await next_entity_code(
            db, model=EmployeeProfile, code_col=EmployeeProfile.employee_code, org_id=org_id, prefix="EMP"
        )
        emp = EmployeeProfile(
            organisation_id=org_id,
            employee_code=code,
            full_name=item.full_name.strip(),
            designation=item.designation.strip(),
            employment_type=item.employment_type,
            phone_masked=item.phone_masked.strip()[:40] if item.phone_masked else None,
            skills=[s.strip()[:60] for s in item.skills if s.strip()][:20],
            shift_name=item.shift_name.strip()[:64],
            onboarding_status="approved",
        )
        db.add(emp)
        created.append(emp)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="workforce.employees.bulk_imported",
        entity_type="employee_profile",
        entity_id="bulk",
        metadata={"count": len(created), "request_id": str(ctx.request_id)},
    )
    await db.commit()
    for emp in created:
        await db.refresh(emp)
    return [EmployeeResponse.model_validate(e) for e in created]


@router.post(
    "/workforce/leave-requests",
    response_model=AttendanceResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def submit_leave_request(
    request: Request,
    payload: LeaveRequestCreate,
    principal: Annotated[CurrentPrincipal, Depends(get_current_principal)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> AttendanceResponse:
    org_id = principal.organisation.id
    emp = (
        await db.execute(
            select(EmployeeProfile).where(
                EmployeeProfile.organisation_id == org_id,
                EmployeeProfile.membership_id == principal.membership.id,
            )
        )
    ).scalar_one_or_none()
    if emp is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No linked employee roster profile exists for your membership.",
        )

    row = WorkforceAttendanceLog(
        organisation_id=org_id,
        employee_id=emp.id,
        log_date=payload.log_date,
        check_in_status="on_leave",
        hours_worked=Decimal("0.00"),
        overtime_hours=Decimal("0.00"),
        leave_status="pending",
        notes=payload.reason.strip(),
    )
    db.add(row)
    await db.flush()

    apr_code = await next_entity_code(
        db, model=ApprovalRequest, code_col=ApprovalRequest.code, org_id=org_id, prefix="APR"
    )
    db.add(
        ApprovalRequest(
            organisation_id=org_id,
            code=apr_code,
            approval_type="leave_request",
            entity_type="workforce_attendance",
            entity_id=str(row.id),
            title=f"Leave Request: {emp.full_name} ({payload.log_date.isoformat()})",
            summary=payload.reason.strip(),
            requested_by_membership_id=principal.membership.id,
            status="pending",
        )
    )
    await SharedPlatformService.create_notification(
        db,
        organisation_id=org_id,
        category="workforce",
        title=f"Leave Request {apr_code}",
        message=f"{emp.full_name} requested leave on {payload.log_date.isoformat()}.",
        entity_type="workforce_attendance",
        entity_id=str(row.id),
    )
    await db.commit()
    await db.refresh(row)
    return AttendanceResponse.model_validate(row)


@router.get("/workforce/payroll-export", response_model=None)
async def export_payroll_summary(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("workforce.roster.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    month: str | None = None,
    format: str = "json",
) -> Any:
    org_id = authorized.principal.organisation.id
    today = date.today()
    try:
        year, mon = (int(x) for x in (month or today.strftime("%Y-%m")).split("-", 1))
        start_d = date(year, mon, 1)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid month format; use YYYY-MM.") from exc
    next_month = date(year + (1 if mon == 12 else 0), 1 if mon == 12 else mon + 1, 1)

    emps = (
        (
            await db.execute(
                select(EmployeeProfile)
                .where(EmployeeProfile.organisation_id == org_id)
                .order_by(EmployeeProfile.employee_code)
            )
        )
        .scalars()
        .all()
    )
    logs = (
        (
            await db.execute(
                select(WorkforceAttendanceLog).where(
                    WorkforceAttendanceLog.organisation_id == org_id,
                    WorkforceAttendanceLog.log_date >= start_d,
                    WorkforceAttendanceLog.log_date < next_month,
                )
            )
        )
        .scalars()
        .all()
    )

    by_emp: dict[uuid.UUID, list[WorkforceAttendanceLog]] = {}
    for lg in logs:
        by_emp.setdefault(lg.employee_id, []).append(lg)

    summary_rows: list[dict[str, object]] = []
    for emp in emps:
        emp_logs = by_emp.get(emp.id, [])
        present_days = sum(1 for x in emp_logs if x.check_in_status in {"present", "site_duty"})
        site_days = sum(1 for x in emp_logs if x.check_in_status == "site_duty")
        half_days = sum(1 for x in emp_logs if x.check_in_status == "half_day")
        leave_days = sum(1 for x in emp_logs if x.check_in_status == "on_leave")
        hours = q2(sum((x.hours_worked for x in emp_logs), Decimal("0.00")))
        overtime = q2(sum((x.overtime_hours for x in emp_logs), Decimal("0.00")))
        summary_rows.append(
            {
                "employee_code": emp.employee_code,
                "full_name": emp.full_name,
                "designation": emp.designation,
                "employment_type": emp.employment_type,
                "month": start_d.strftime("%Y-%m"),
                "present_days": present_days,
                "site_duty_days": site_days,
                "half_days": half_days,
                "leave_days": leave_days,
                "total_hours": str(hours),
                "overtime_hours": str(overtime),
                "leave_balance_days": emp.leave_balance_days,
            }
        )

    if format.lower() == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            [
                "EmployeeCode",
                "FullName",
                "Designation",
                "EmploymentType",
                "Month",
                "PresentDays",
                "SiteDutyDays",
                "HalfDays",
                "LeaveDays",
                "TotalHours",
                "OvertimeHours",
                "LeaveBalance",
            ]
        )
        for row in summary_rows:
            writer.writerow(list(row.values()))
        return Response(
            content=buf.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="adx-payroll-{start_d.strftime("%Y-%m")}.csv"'},
        )

    return summary_rows


@router.get("/workforce/attendance", response_model=list[AttendanceResponse])
async def list_attendance(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("workforce.roster.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[AttendanceResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(WorkforceAttendanceLog)
                .where(WorkforceAttendanceLog.organisation_id == org_id)
                .order_by(desc(WorkforceAttendanceLog.log_date))
                .limit(200)
            )
        )
        .scalars()
        .all()
    )
    return [AttendanceResponse.model_validate(r) for r in rows]


@router.post(
    "/workforce/attendance",
    response_model=AttendanceResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def record_attendance(
    request: Request,
    payload: AttendanceCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("workforce.roster.manage"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> AttendanceResponse:
    org_id = authorized.principal.organisation.id
    emp = (
        await db.execute(
            select(EmployeeProfile).where(
                EmployeeProfile.organisation_id == org_id, EmployeeProfile.id == payload.employee_id
            )
        )
    ).scalar_one_or_none()
    if emp is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee profile not found.")
    if payload.project_id is not None:
        proj = (
            await db.execute(
                select(Project).where(Project.organisation_id == org_id, Project.id == payload.project_id)
            )
        ).scalar_one_or_none()
        if proj is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    row = WorkforceAttendanceLog(
        organisation_id=org_id,
        employee_id=payload.employee_id,
        log_date=payload.log_date,
        check_in_status=payload.check_in_status,
        project_id=payload.project_id,
        hours_worked=payload.hours_worked,
        overtime_hours=payload.overtime_hours,
        leave_status=payload.leave_status,
        notes=payload.notes,
    )
    db.add(row)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="workforce.attendance.recorded",
        entity_type="workforce_attendance",
        entity_id=str(row.id),
        metadata={"employee_id": str(payload.employee_id), "status": row.check_in_status, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(row)
    return AttendanceResponse.model_validate(row)


# --- Module 1 & Module 14: Executive Command Centre & BI Analytics ---

@router.get("/command-centre/overview")
async def get_command_centre_overview(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("command_centre.overview.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, object]:
    """Live cross-module executive Command Centre KPIs strictly scoped by organisation."""
    org_id = authorized.principal.organisation.id
    today = date.today()
    month_start = today.replace(day=1)

    total_billed = q2(
        (
            await db.execute(
                select(func.coalesce(func.sum(FinanceLedgerEntry.total_amount), 0)).where(
                    FinanceLedgerEntry.organisation_id == org_id,
                    FinanceLedgerEntry.record_type == "invoice",
                    FinanceLedgerEntry.status != "void",
                )
            )
        ).scalar_one()
    )
    monthly_billed = q2(
        (
            await db.execute(
                select(func.coalesce(func.sum(FinanceLedgerEntry.total_amount), 0)).where(
                    FinanceLedgerEntry.organisation_id == org_id,
                    FinanceLedgerEntry.record_type == "invoice",
                    FinanceLedgerEntry.status != "void",
                    FinanceLedgerEntry.issue_date >= month_start,
                )
            )
        ).scalar_one()
    )
    total_collected = q2(
        (
            await db.execute(
                select(func.coalesce(func.sum(FinanceLedgerEntry.paid_amount), 0)).where(
                    FinanceLedgerEntry.organisation_id == org_id,
                    FinanceLedgerEntry.record_type.in_(["invoice", "advance"]),
                    FinanceLedgerEntry.status != "void",
                )
            )
        ).scalar_one()
    )
    outstanding_receivables = q2(
        (
            await db.execute(
                select(
                    func.coalesce(func.sum(FinanceLedgerEntry.total_amount - FinanceLedgerEntry.paid_amount), 0)
                ).where(
                    FinanceLedgerEntry.organisation_id == org_id,
                    FinanceLedgerEntry.record_type == "invoice",
                    FinanceLedgerEntry.status.in_(["issued", "partial", "overdue"]),
                )
            )
        ).scalar_one()
    )
    outstanding_payables = q2(
        (
            await db.execute(
                select(
                    func.coalesce(func.sum(FinanceLedgerEntry.total_amount - FinanceLedgerEntry.paid_amount), 0)
                ).where(
                    FinanceLedgerEntry.organisation_id == org_id,
                    FinanceLedgerEntry.record_type.in_(["payable_bill", "expense"]),
                    FinanceLedgerEntry.status.in_(["issued", "partial", "overdue", "draft"]),
                )
            )
        ).scalar_one()
    )
    active_projects = int(
        (
            await db.execute(
                select(func.count())
                .select_from(Project)
                .where(Project.organisation_id == org_id, Project.status == "in_progress")
            )
        ).scalar_one()
    )
    delayed_projects = int(
        (
            await db.execute(
                select(func.count())
                .select_from(Project)
                .where(Project.organisation_id == org_id, Project.status == "delayed")
            )
        ).scalar_one()
    )
    quote_pipeline_value = q2(
        (
            await db.execute(
                select(func.coalesce(func.sum(Quotation.grand_total), 0)).where(
                    Quotation.organisation_id == org_id,
                    Quotation.status.in_(["draft", "pending_approval", "approved", "sent"]),
                )
            )
        ).scalar_one()
    )
    pending_approvals = int(
        (
            await db.execute(
                select(func.count())
                .select_from(ApprovalRequest)
                .where(ApprovalRequest.organisation_id == org_id, ApprovalRequest.status == "pending")
            )
        ).scalar_one()
    )
    low_stock_alerts = int(
        (
            await db.execute(
                select(func.count())
                .select_from(InventoryItem)
                .where(
                    InventoryItem.organisation_id == org_id,
                    InventoryItem.is_active.is_(True),
                    (InventoryItem.quantity_on_hand - InventoryItem.quantity_reserved) <= InventoryItem.reorder_level,
                )
            )
        ).scalar_one()
    )
    open_tasks = int(
        (
            await db.execute(
                select(func.count())
                .select_from(WorkspaceTask)
                .where(WorkspaceTask.organisation_id == org_id, WorkspaceTask.status != "done")
            )
        ).scalar_one()
    )
    new_enquiries = int(
        (
            await db.execute(
                select(func.count())
                .select_from(Enquiry)
                .where(Enquiry.organisation_id == org_id, Enquiry.status == "new")
            )
        ).scalar_one()
    )

    return {
        "kpis": {
            "total_billed": str(total_billed),
            "monthly_billed": str(monthly_billed),
            "total_collected": str(total_collected),
            "outstanding_receivables": str(outstanding_receivables),
            "outstanding_payables": str(outstanding_payables),
            "net_cashflow_position": str(q2(total_collected - outstanding_payables)),
            "quote_pipeline_value": str(quote_pipeline_value),
            "active_projects": active_projects,
            "delayed_projects": delayed_projects,
            "pending_approvals": pending_approvals,
            "low_stock_alerts": low_stock_alerts,
            "open_tasks": open_tasks,
            "new_enquiries": new_enquiries,
        }
    }


@router.get("/bi/analytics")
async def get_bi_analytics(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("command_centre.overview.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, object]:
    org_id = authorized.principal.organisation.id

    opp_total = int(
        (
            await db.execute(
                select(func.count()).select_from(SalesOpportunity).where(SalesOpportunity.organisation_id == org_id)
            )
        ).scalar_one()
    )
    opp_won = int(
        (
            await db.execute(
                select(func.count())
                .select_from(SalesOpportunity)
                .where(SalesOpportunity.organisation_id == org_id, SalesOpportunity.stage == "won")
            )
        ).scalar_one()
    )
    quote_total = int(
        (await db.execute(select(func.count()).select_from(Quotation).where(Quotation.organisation_id == org_id))).scalar_one()
    )
    quote_accepted = int(
        (
            await db.execute(
                select(func.count())
                .select_from(Quotation)
                .where(Quotation.organisation_id == org_id, Quotation.status == "accepted")
            )
        ).scalar_one()
    )
    inventory_val = q2(
        (
            await db.execute(
                select(
                    func.coalesce(func.sum(InventoryItem.quantity_on_hand * InventoryItem.avg_unit_cost), 0)
                ).where(InventoryItem.organisation_id == org_id)
            )
        ).scalar_one()
    )
    wo_completed = int(
        (
            await db.execute(
                select(func.count())
                .select_from(ProductionWorkOrder)
                .where(ProductionWorkOrder.organisation_id == org_id, ProductionWorkOrder.status == "completed")
            )
        ).scalar_one()
    )
    wo_total = int(
        (
            await db.execute(
                select(func.count())
                .select_from(ProductionWorkOrder)
                .where(ProductionWorkOrder.organisation_id == org_id)
            )
        ).scalar_one()
    )
    po_received = int(
        (
            await db.execute(
                select(func.count())
                .select_from(PurchaseOrder)
                .where(PurchaseOrder.organisation_id == org_id, PurchaseOrder.status == "received")
            )
        ).scalar_one()
    )

    return {
        "sales_conversion_pct": round((opp_won / opp_total) * 100, 1) if opp_total else 0.0,
        "quotation_conversion_pct": round((quote_accepted / quote_total) * 100, 1) if quote_total else 0.0,
        "inventory_valuation": str(inventory_val),
        "production_completion_pct": round((wo_completed / wo_total) * 100, 1) if wo_total else 0.0,
        "procurement_orders_fulfilled": po_received,
        "opportunities_total": opp_total,
        "quotations_total": quote_total,
    }


@router.get("/bi/export-csv")
async def export_bi_projects_csv(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("command_centre.overview.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> Response:
    org_id = authorized.principal.organisation.id
    projects = (
        (await db.execute(select(Project).where(Project.organisation_id == org_id).order_by(Project.code)))
        .scalars()
        .all()
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Code", "Name", "Pillar", "Stage", "Status", "Budget", "ActualCost", "ProgressPct"])
    for p in projects:
        writer.writerow([p.code, p.name, p.pillar, p.stage, p.status, str(p.budget_amount), str(p.actual_cost), p.progress_pct])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="adx-os-projects-bi.csv"'},
    )


@router.get("/bi/job-costing")
async def get_job_costing_variance_report(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("command_centre.overview.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[dict[str, object]]:
    """Live Job Costing vs. Budget Variance across all projects in the active organisation."""
    org_id = authorized.principal.organisation.id
    projects = (
        (await db.execute(select(Project).where(Project.organisation_id == org_id).order_by(desc(Project.created_at))))
        .scalars()
        .all()
    )
    report: list[dict[str, object]] = []
    for p in projects:
        quoted_val = Decimal("0.00")
        if p.quotation_id:
            q_row = (
                await db.execute(
                    select(Quotation).where(Quotation.organisation_id == org_id, Quotation.id == p.quotation_id)
                )
            ).scalar_one_or_none()
            if q_row is not None:
                quoted_val = q_row.grand_total

        po_committed = q2(
            (
                await db.execute(
                    select(func.coalesce(func.sum(PurchaseOrder.total_amount), 0)).where(
                        PurchaseOrder.organisation_id == org_id,
                        PurchaseOrder.project_id == p.id,
                        PurchaseOrder.status != "cancelled",
                    )
                )
            ).scalar_one()
        )
        invoiced_amt = q2(
            (
                await db.execute(
                    select(func.coalesce(func.sum(FinanceLedgerEntry.total_amount), 0)).where(
                        FinanceLedgerEntry.organisation_id == org_id,
                        FinanceLedgerEntry.project_id == p.id,
                        FinanceLedgerEntry.record_type.in_(["invoice", "proforma"]),
                        FinanceLedgerEntry.status != "void",
                    )
                )
            ).scalar_one()
        )
        collected_amt = q2(
            (
                await db.execute(
                    select(func.coalesce(func.sum(FinanceLedgerEntry.paid_amount), 0)).where(
                        FinanceLedgerEntry.organisation_id == org_id,
                        FinanceLedgerEntry.project_id == p.id,
                        FinanceLedgerEntry.record_type.in_(["invoice", "advance", "proforma"]),
                        FinanceLedgerEntry.status != "void",
                    )
                )
            ).scalar_one()
        )
        total_committed_cost = q2(max(p.actual_cost, po_committed))
        variance_amt = q2(p.budget_amount - total_committed_cost)
        rev_base = quoted_val if quoted_val > 0 else p.budget_amount
        margin_pct = round(float(((rev_base - total_committed_cost) / rev_base) * 100), 1) if rev_base > 0 else 0.0
        report.append(
            {
                "project_id": str(p.id),
                "code": p.code,
                "name": p.name,
                "stage": p.stage,
                "status": p.status,
                "progress_pct": p.progress_pct,
                "quoted_amount": str(q2(quoted_val)),
                "budget_amount": str(q2(p.budget_amount)),
                "po_committed": str(po_committed),
                "actual_cost": str(q2(p.actual_cost)),
                "total_committed_cost": str(total_committed_cost),
                "budget_variance": str(variance_amt),
                "invoiced_amount": str(invoiced_amt),
                "collected_amount": str(collected_amt),
                "projected_margin_pct": margin_pct,
            }
        )
    return report
