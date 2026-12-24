"""Commercial estimation rate library, BOQ costing quotations, approvals, & PDF export."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import Response
from sqlalchemy import delete, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import (
    _parse_request_id,
    enforce_csrf_for_cookie_auth,
    extract_client_ip,
    require_permissions,
)
from app.db.session import get_db_session
from app.models.crm_sales import CustomerAccount, SalesOpportunity
from app.models.estimation import Quotation, QuotationLineItem, RateLibraryItem
from app.models.finance_workforce import ApprovalRequest
from app.repositories.audit_log import AuditLogRepository
from app.schemas.erp import (
    QuotationCreate,
    QuotationLineInputSchema,
    QuotationResponse,
    QuotationUpdate,
    RateLibraryCreate,
    RateLibraryResponse,
)
from app.services.costing import BoqLineInput, compute_boq_line, compute_quotation_totals
from app.services.pdf_export import render_document_pdf
from app.services.rbac import AuthorizedPrincipal
from app.services.rbac_governance import AuditRequestContext
from app.services.shared_platform import SharedPlatformService, next_entity_code

router = APIRouter(prefix="/commercial", tags=["commercial-estimation"])


def _ctx(request: Request) -> AuditRequestContext:
    return AuditRequestContext(
        method=request.method,
        path=request.url.path,
        request_id=_parse_request_id(request),
        ip_address=extract_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
    )


@router.get("/rates", response_model=list[RateLibraryResponse])
async def list_rates(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("commercial.quotation.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[RateLibraryResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(RateLibraryItem)
                .where(RateLibraryItem.organisation_id == org_id)
                .order_by(RateLibraryItem.category, RateLibraryItem.code)
            )
        )
        .scalars()
        .all()
    )
    return [RateLibraryResponse.model_validate(r) for r in rows]


@router.post(
    "/rates",
    response_model=RateLibraryResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_rate_item(
    request: Request,
    payload: RateLibraryCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("commercial.quotation.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> RateLibraryResponse:
    org_id = authorized.principal.organisation.id
    item = RateLibraryItem(
        organisation_id=org_id,
        code=payload.code.strip().upper(),
        category=payload.category.strip().lower(),
        name=payload.name.strip(),
        specification=payload.specification,
        unit=payload.unit.strip(),
        material_rate=payload.material_rate,
        labour_rate=payload.labour_rate,
    )
    db.add(item)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="commercial.rate.created",
        entity_type="rate_library_item",
        entity_id=str(item.id),
        metadata={"code": item.code, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(item)
    return RateLibraryResponse.model_validate(item)


@router.get("/quotations", response_model=list[QuotationResponse])
async def list_quotations(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("commercial.quotation.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[QuotationResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(Quotation)
                .options(selectinload(Quotation.lines))
                .where(Quotation.organisation_id == org_id)
                .order_by(desc(Quotation.created_at))
            )
        )
        .scalars()
        .all()
    )
    return [QuotationResponse.model_validate(r) for r in rows]


@router.post(
    "/quotations",
    response_model=QuotationResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_quotation(
    request: Request,
    payload: QuotationCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("commercial.quotation.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> QuotationResponse:
    org_id = authorized.principal.organisation.id
    member_id = authorized.principal.membership.id

    cust = (
        await db.execute(
            select(CustomerAccount).where(
                CustomerAccount.organisation_id == org_id, CustomerAccount.id == payload.customer_id
            )
        )
    ).scalar_one_or_none()
    if cust is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer account not found.")
    if payload.opportunity_id is not None:
        opp = (
            await db.execute(
                select(SalesOpportunity).where(
                    SalesOpportunity.organisation_id == org_id,
                    SalesOpportunity.id == payload.opportunity_id,
                )
            )
        ).scalar_one_or_none()
        if opp is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sales opportunity not found.")

    computed_lines = []
    line_models: list[QuotationLineItem] = []
    try:
        for idx, line in enumerate(payload.lines, start=1):
            c_line = compute_boq_line(
                BoqLineInput(
                    description=line.description,
                    category=line.category,
                    unit=line.unit,
                    quantity=line.quantity,
                    material_rate=line.material_rate,
                    labour_rate=line.labour_rate,
                    unit_rate=line.unit_rate,
                    length_val=line.length_val,
                    width_val=line.width_val,
                    item_code=line.item_code,
                    specification=line.specification,
                )
            )
            computed_lines.append((idx, line, c_line))
        totals = compute_quotation_totals(
            lines=[c for _, _, c in computed_lines],
            manufacturing_cost=payload.manufacturing_cost,
            installation_cost=payload.installation_cost,
            transport_cost=payload.transport_cost,
            subcontractor_cost=payload.subcontractor_cost,
            overhead_pct=payload.overhead_pct,
            contingency_pct=payload.contingency_pct,
            margin_pct=payload.margin_pct,
            discount_amount=payload.discount_amount,
            gst_pct=payload.gst_pct,
            tax_mode=payload.tax_mode,
            is_tax_inclusive=payload.is_tax_inclusive,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    code = await next_entity_code(
        db, model=Quotation, code_col=Quotation.code, org_id=org_id, prefix="QT"
    )
    quote = Quotation(
        organisation_id=org_id,
        code=code,
        revision_number=1,
        customer_id=payload.customer_id,
        opportunity_id=payload.opportunity_id,
        project_title=payload.project_title.strip(),
        site_location=payload.site_location.strip(),
        work_category=payload.work_category,
        status="draft",
        subtotal=totals.subtotal,
        manufacturing_cost=totals.manufacturing_cost,
        installation_cost=totals.installation_cost,
        transport_cost=totals.transport_cost,
        subcontractor_cost=totals.subcontractor_cost,
        overhead_pct=payload.overhead_pct,
        contingency_pct=payload.contingency_pct,
        margin_pct=payload.margin_pct,
        discount_amount=totals.discount_amount,
        gst_pct=payload.gst_pct,
        tax_mode=totals.tax_mode,
        is_tax_inclusive=totals.is_tax_inclusive,
        taxable_total=totals.taxable_total,
        gst_amount=totals.gst_amount,
        cgst_amount=totals.cgst_amount,
        sgst_amount=totals.sgst_amount,
        igst_amount=totals.igst_amount,
        grand_total=totals.grand_total,
        validity_days=payload.validity_days,
        terms_text=payload.terms_text,
        prepared_by_membership_id=member_id,
    )
    db.add(quote)
    await db.flush()

    for idx, raw_line, c_line in computed_lines:
        lm = QuotationLineItem(
            organisation_id=org_id,
            quotation_id=quote.id,
            line_order=idx,
            item_code=raw_line.item_code,
            category=raw_line.category,
            description=raw_line.description.strip(),
            specification=raw_line.specification,
            unit=raw_line.unit,
            quantity=c_line.effective_quantity,
            length_val=raw_line.length_val,
            width_val=raw_line.width_val,
            material_rate=c_line.material_rate,
            labour_rate=c_line.labour_rate,
            unit_rate=c_line.unit_rate,
            line_total=c_line.line_total,
        )
        db.add(lm)
        line_models.append(lm)

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action="commercial.quotation.created",
        entity_type="quotation",
        entity_id=str(quote.id),
        metadata={"code": quote.code, "grand_total": str(quote.grand_total), "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="commercial.quotation.created",
        aggregate_type="quotation",
        aggregate_id=str(quote.id),
        payload={"code": quote.code, "grand_total": str(quote.grand_total)},
    )
    await db.commit()
    reloaded = (
        await db.execute(
            select(Quotation).options(selectinload(Quotation.lines)).where(Quotation.id == quote.id)
        )
    ).scalar_one()
    return QuotationResponse.model_validate(reloaded)


@router.patch(
    "/quotations/{quotation_id}",
    response_model=QuotationResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def update_quotation(
    request: Request,
    quotation_id: uuid.UUID,
    payload: QuotationUpdate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("commercial.quotation.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> QuotationResponse:
    """Update draft or revised quotation parameters/BOQ lines while locking approved/accepted records."""
    org_id = authorized.principal.organisation.id
    member_id = authorized.principal.membership.id
    quote = (
        await db.execute(
            select(Quotation)
            .options(selectinload(Quotation.lines))
            .where(Quotation.organisation_id == org_id, Quotation.id == quotation_id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if quote is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quotation not found.")
    if quote.status not in {"draft", "revised"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot edit quotation in {quote.status!r} status. Create a revision instead.",
        )

    raw_lines: list[QuotationLineInputSchema] = (
        payload.lines
        if payload.lines is not None
        else [
            QuotationLineInputSchema(
                item_code=ln.item_code,
                category=ln.category,
                description=ln.description,
                specification=ln.specification,
                unit=ln.unit,
                quantity=ln.quantity,
                length_val=ln.length_val,
                width_val=ln.width_val,
                material_rate=ln.material_rate,
                labour_rate=ln.labour_rate,
                unit_rate=ln.unit_rate,
            )
            for ln in quote.lines
        ]
    )

    if payload.project_title is not None:
        quote.project_title = payload.project_title.strip()
    if payload.site_location is not None:
        quote.site_location = payload.site_location.strip()
    if payload.work_category is not None:
        quote.work_category = payload.work_category
    if payload.manufacturing_cost is not None:
        quote.manufacturing_cost = payload.manufacturing_cost
    if payload.installation_cost is not None:
        quote.installation_cost = payload.installation_cost
    if payload.transport_cost is not None:
        quote.transport_cost = payload.transport_cost
    if payload.subcontractor_cost is not None:
        quote.subcontractor_cost = payload.subcontractor_cost
    if payload.overhead_pct is not None:
        quote.overhead_pct = payload.overhead_pct
    if payload.contingency_pct is not None:
        quote.contingency_pct = payload.contingency_pct
    if payload.margin_pct is not None:
        quote.margin_pct = payload.margin_pct
    if payload.discount_amount is not None:
        quote.discount_amount = payload.discount_amount
    if payload.gst_pct is not None:
        quote.gst_pct = payload.gst_pct
    if payload.tax_mode is not None:
        quote.tax_mode = payload.tax_mode
    if payload.is_tax_inclusive is not None:
        quote.is_tax_inclusive = payload.is_tax_inclusive
    if payload.validity_days is not None:
        quote.validity_days = payload.validity_days
    if payload.terms_text is not None:
        quote.terms_text = payload.terms_text

    computed_lines = []
    try:
        for idx, line in enumerate(raw_lines, start=1):
            c_line = compute_boq_line(
                BoqLineInput(
                    description=line.description,
                    category=line.category,
                    unit=line.unit,
                    quantity=line.quantity,
                    material_rate=line.material_rate,
                    labour_rate=line.labour_rate,
                    unit_rate=line.unit_rate,
                    length_val=line.length_val,
                    width_val=line.width_val,
                    item_code=line.item_code,
                    specification=line.specification,
                )
            )
            computed_lines.append((idx, line, c_line))
        totals = compute_quotation_totals(
            lines=[c for _, _, c in computed_lines],
            manufacturing_cost=quote.manufacturing_cost,
            installation_cost=quote.installation_cost,
            transport_cost=quote.transport_cost,
            subcontractor_cost=quote.subcontractor_cost,
            overhead_pct=quote.overhead_pct,
            contingency_pct=quote.contingency_pct,
            margin_pct=quote.margin_pct,
            discount_amount=quote.discount_amount,
            gst_pct=quote.gst_pct,
            tax_mode=quote.tax_mode,
            is_tax_inclusive=quote.is_tax_inclusive,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if payload.lines is not None:
        await db.execute(
            delete(QuotationLineItem).where(
                QuotationLineItem.organisation_id == org_id,
                QuotationLineItem.quotation_id == quote.id,
            )
        )
        for idx, raw_line, c_line in computed_lines:
            db.add(
                QuotationLineItem(
                    organisation_id=org_id,
                    quotation_id=quote.id,
                    line_order=idx,
                    item_code=raw_line.item_code,
                    category=raw_line.category,
                    description=raw_line.description.strip(),
                    specification=raw_line.specification,
                    unit=raw_line.unit,
                    quantity=c_line.effective_quantity,
                    length_val=raw_line.length_val,
                    width_val=raw_line.width_val,
                    material_rate=c_line.material_rate,
                    labour_rate=c_line.labour_rate,
                    unit_rate=c_line.unit_rate,
                    line_total=c_line.line_total,
                )
            )

    quote.subtotal = totals.subtotal
    quote.taxable_total = totals.taxable_total
    quote.gst_amount = totals.gst_amount
    quote.cgst_amount = totals.cgst_amount
    quote.sgst_amount = totals.sgst_amount
    quote.igst_amount = totals.igst_amount
    quote.grand_total = totals.grand_total

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action="commercial.quotation.updated",
        entity_type="quotation",
        entity_id=str(quote.id),
        metadata={"code": quote.code, "grand_total": str(quote.grand_total), "request_id": str(ctx.request_id)},
    )
    await db.commit()
    reloaded = (
        await db.execute(
            select(Quotation).options(selectinload(Quotation.lines)).where(Quotation.id == quote.id)
        )
    ).scalar_one()
    return QuotationResponse.model_validate(reloaded)


@router.post(
    "/quotations/{quotation_id}/revise",
    response_model=QuotationResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def revise_quotation(
    request: Request,
    quotation_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("commercial.quotation.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> QuotationResponse:
    """Create an immutable new revision draft from an existing quotation."""
    org_id = authorized.principal.organisation.id
    member_id = authorized.principal.membership.id
    source = (
        await db.execute(
            select(Quotation)
            .options(selectinload(Quotation.lines))
            .where(Quotation.organisation_id == org_id, Quotation.id == quotation_id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if source is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quotation not found.")

    base_code = source.code.split("-R")[0]
    max_rev = (
        await db.execute(
            select(func.coalesce(func.max(Quotation.revision_number), 1)).where(
                Quotation.organisation_id == org_id,
                (Quotation.code == base_code) | Quotation.code.like(f"{base_code}-R%"),
            )
        )
    ).scalar_one()
    next_rev = int(max_rev) + 1
    rev_code = f"{base_code}-R{next_rev}"

    if source.status in {"draft", "approved", "sent", "rejected"}:
        source.status = "revised"

    revised = Quotation(
        organisation_id=org_id,
        code=rev_code,
        revision_number=next_rev,
        parent_quotation_id=source.id,
        customer_id=source.customer_id,
        opportunity_id=source.opportunity_id,
        project_title=source.project_title,
        site_location=source.site_location,
        work_category=source.work_category,
        status="draft",
        subtotal=source.subtotal,
        manufacturing_cost=source.manufacturing_cost,
        installation_cost=source.installation_cost,
        transport_cost=source.transport_cost,
        subcontractor_cost=source.subcontractor_cost,
        overhead_pct=source.overhead_pct,
        contingency_pct=source.contingency_pct,
        margin_pct=source.margin_pct,
        discount_amount=source.discount_amount,
        gst_pct=source.gst_pct,
        tax_mode=source.tax_mode,
        is_tax_inclusive=source.is_tax_inclusive,
        taxable_total=source.taxable_total,
        gst_amount=source.gst_amount,
        cgst_amount=source.cgst_amount,
        sgst_amount=source.sgst_amount,
        igst_amount=source.igst_amount,
        grand_total=source.grand_total,
        validity_days=source.validity_days,
        terms_text=source.terms_text,
        prepared_by_membership_id=member_id,
    )
    db.add(revised)
    await db.flush()

    for ln in source.lines:
        db.add(
            QuotationLineItem(
                organisation_id=org_id,
                quotation_id=revised.id,
                line_order=ln.line_order,
                item_code=ln.item_code,
                category=ln.category,
                description=ln.description,
                specification=ln.specification,
                unit=ln.unit,
                quantity=ln.quantity,
                length_val=ln.length_val,
                width_val=ln.width_val,
                material_rate=ln.material_rate,
                labour_rate=ln.labour_rate,
                unit_rate=ln.unit_rate,
                line_total=ln.line_total,
            )
        )

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action="commercial.quotation.revised",
        entity_type="quotation",
        entity_id=str(revised.id),
        metadata={"code": revised.code, "parent_code": source.code, "revision_number": next_rev, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    reloaded = (
        await db.execute(
            select(Quotation).options(selectinload(Quotation.lines)).where(Quotation.id == revised.id)
        )
    ).scalar_one()
    return QuotationResponse.model_validate(reloaded)


@router.post(
    "/quotations/{quotation_id}/submit-approval",
    response_model=QuotationResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def submit_quotation_for_approval(
    request: Request,
    quotation_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("commercial.quotation.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> QuotationResponse:
    org_id = authorized.principal.organisation.id
    quote = (
        await db.execute(
            select(Quotation)
            .options(selectinload(Quotation.lines))
            .where(Quotation.organisation_id == org_id, Quotation.id == quotation_id)
        )
    ).scalar_one_or_none()
    if quote is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quotation not found.")
    if quote.status not in {"draft", "revised"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only draft quotations can be submitted.")

    quote.status = "pending_approval"
    ctx = _ctx(request)
    try:
        await SharedPlatformService.submit_approval(
            db,
            authorized=authorized,
            approval_type="quotation",
            entity_type="quotation",
            entity_id=str(quote.id),
            title=f"Approve Quotation {quote.code} (Rev {quote.revision_number}) — INR {quote.grand_total:,.2f}",
            summary=f"{quote.project_title} ({quote.site_location})",
            amount=quote.grand_total,
            audit_ctx=ctx,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    reloaded = (
        await db.execute(
            select(Quotation).options(selectinload(Quotation.lines)).where(Quotation.id == quote.id)
        )
    ).scalar_one()
    return QuotationResponse.model_validate(reloaded)


@router.post(
    "/quotations/{quotation_id}/approve",
    response_model=QuotationResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def approve_quotation_direct(
    request: Request,
    quotation_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("commercial.quotation.approve"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> QuotationResponse:
    """Human sign-off approving commercial quotation before client release."""
    org_id = authorized.principal.organisation.id
    member_id = authorized.principal.membership.id
    quote = (
        await db.execute(
            select(Quotation)
            .options(selectinload(Quotation.lines))
            .where(Quotation.organisation_id == org_id, Quotation.id == quotation_id)
        )
    ).scalar_one_or_none()
    if quote is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quotation not found.")
    if quote.status == "accepted":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Accepted quotation cannot be re-approved directly.")

    now = datetime.now(UTC)
    quote.status = "approved"
    quote.approved_by_membership_id = member_id
    quote.approved_at = now

    pending_apprs = (
        await db.execute(
            select(ApprovalRequest).where(
                ApprovalRequest.organisation_id == org_id,
                ApprovalRequest.entity_type == "quotation",
                ApprovalRequest.entity_id == str(quote.id),
                ApprovalRequest.status == "pending",
            )
        )
    ).scalars().all()
    for req in pending_apprs:
        req.status = "approved"
        req.reviewed_by_membership_id = member_id
        req.reviewed_at = now
        req.decision_notes = "Direct commercial approval"

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action="commercial.quotation.approved",
        entity_type="quotation",
        entity_id=str(quote.id),
        metadata={"code": quote.code, "grand_total": str(quote.grand_total), "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="commercial.quotation.approved",
        aggregate_type="quotation",
        aggregate_id=str(quote.id),
        payload={"code": quote.code, "grand_total": str(quote.grand_total)},
    )
    await db.commit()
    await db.refresh(quote)
    return QuotationResponse.model_validate(quote)


@router.post(
    "/quotations/{quotation_id}/accept",
    response_model=QuotationResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def mark_quotation_accepted(
    request: Request,
    quotation_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("commercial.quotation.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> QuotationResponse:
    org_id = authorized.principal.organisation.id
    quote = (
        await db.execute(
            select(Quotation)
            .options(selectinload(Quotation.lines))
            .where(Quotation.organisation_id == org_id, Quotation.id == quotation_id)
        )
    ).scalar_one_or_none()
    if quote is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quotation not found.")
    if quote.status not in {"approved", "sent"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Quotation must be approved before recording client acceptance.",
        )
    quote.status = "accepted"
    quote.client_accepted_at = datetime.now(UTC)

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="commercial.quotation.accepted",
        entity_type="quotation",
        entity_id=str(quote.id),
        metadata={"code": quote.code, "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="commercial.quotation.accepted",
        aggregate_type="quotation",
        aggregate_id=str(quote.id),
        payload={"code": quote.code, "grand_total": str(quote.grand_total)},
    )
    await db.commit()
    await db.refresh(quote)
    return QuotationResponse.model_validate(quote)


@router.get("/quotations/{quotation_id}/pdf")
async def export_quotation_pdf(
    quotation_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("commercial.quotation.export"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> Response:
    org_id = authorized.principal.organisation.id
    quote = (
        await db.execute(
            select(Quotation)
            .options(selectinload(Quotation.lines))
            .where(Quotation.organisation_id == org_id, Quotation.id == quotation_id)
        )
    ).scalar_one_or_none()
    if quote is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quotation not found.")

    cust = (
        await db.execute(
            select(CustomerAccount).where(
                CustomerAccount.organisation_id == org_id, CustomerAccount.id == quote.customer_id
            )
        )
    ).scalar_one()

    meta_lines = [
        f"Quote Code    : {quote.code} (Revision {quote.revision_number})   Status: {quote.status.upper()}",
        f"Client Account: {cust.name} ({cust.code})   Location: {quote.site_location}",
        f"Project Scope : {quote.project_title}",
        f"Validity      : {quote.validity_days} Days   Category: {quote.work_category}",
    ]
    body_lines = [
        f"{'#':<3} {'Description':<36} {'Unit':<6} {'Qty':>8} {'Rate':>10} {'Total':>12}",
        "-" * 88,
    ]
    for ln in quote.lines:
        body_lines.append(
            f"{ln.line_order:<3} {ln.description[:35]:<36} {ln.unit[:6]:<6} {ln.quantity:>8} {ln.unit_rate:>10} {ln.line_total:>12}"
        )
    body_lines.extend(
        [
            "-" * 88,
            f"BOQ Subtotal       : INR {quote.subtotal:>12}",
            f"Mfg/Inst/Trans/Sub : INR {quote.manufacturing_cost + quote.installation_cost + quote.transport_cost + quote.subcontractor_cost:>12}",
            f"Overhead / Conting : {quote.overhead_pct}% / {quote.contingency_pct}%   Margin: {quote.margin_pct}%   Discount: INR {quote.discount_amount}",
            f"Taxable Value      : INR {quote.taxable_total:>12}",
            (
                f"CGST + SGST ({quote.gst_pct}%) : INR {quote.cgst_amount:>8} + {quote.sgst_amount:>8}"
                if quote.tax_mode == "intra_state"
                else f"IGST ({quote.gst_pct}%)      : INR {quote.igst_amount:>12}"
            ),
            f"GRAND TOTAL        : INR {quote.grand_total:>12}",
        ]
    )
    pdf_bytes = render_document_pdf(
        title="AD GRAPHICS & COMPANY — COMMERCIAL BOQ & QUOTATION",
        subtitle=f"{authorized.principal.organisation.name} · Powered by ADX OS",
        metadata_lines=meta_lines,
        body_lines=body_lines,
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{quote.code}-rev{quote.revision_number}.pdf"'},
    )
