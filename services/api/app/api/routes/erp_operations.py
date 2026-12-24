"""Project execution, procurement/GRN, inventory movements, production work orders, & site daily logs."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import Response
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import _parse_request_id, enforce_csrf_for_cookie_auth, extract_client_ip, require_permissions
from app.db.session import get_db_session
from app.models.crm_sales import CustomerAccount
from app.models.estimation import Quotation
from app.models.finance_workforce import ApprovalRequest, ControlledDocument, FinanceLedgerEntry
from app.models.operations import (
    InventoryItem,
    ProductionWorkOrder,
    Project,
    ProjectMilestone,
    PurchaseOrder,
    SiteDailyLog,
    StockMovement,
    Supplier,
)
from app.repositories.audit_log import AuditLogRepository
from app.schemas.erp import (
    GrnReceiptRequest,
    InventoryItemCreate,
    InventoryItemResponse,
    MilestoneCreate,
    MilestoneResponse,
    ProjectCreate,
    ProjectResponse,
    ProjectUpdate,
    PurchaseOrderCreate,
    PurchaseOrderResponse,
    SiteDailyLogCreate,
    SiteDailyLogResponse,
    StockMovementCreate,
    StockMovementResponse,
    SupplierCreate,
    SupplierResponse,
    WorkOrderCreate,
    WorkOrderResponse,
    WorkOrderUpdate,
)
from app.services.costing import q2
from app.services.pdf_export import render_document_pdf
from app.services.rbac import AuthorizedPrincipal
from app.services.rbac_governance import AuditRequestContext
from app.services.shared_platform import SharedPlatformService, next_entity_code

router = APIRouter(tags=["operations"])


def _ctx(request: Request) -> AuditRequestContext:
    return AuditRequestContext(
        method=request.method,
        path=request.url.path,
        request_id=_parse_request_id(request),
        ip_address=extract_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
    )


# --- Module 5: Projects ---

@router.get("/projects", response_model=list[ProjectResponse])
async def list_projects(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("projects.job.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[ProjectResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(Project)
                .options(selectinload(Project.milestones))
                .where(Project.organisation_id == org_id)
                .order_by(desc(Project.created_at))
            )
        )
        .scalars()
        .all()
    )
    return [ProjectResponse.model_validate(r) for r in rows]


@router.post(
    "/projects",
    response_model=ProjectResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_project(
    request: Request,
    payload: ProjectCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("projects.job.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> ProjectResponse:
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
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found.")
    if payload.quotation_id is not None:
        quote = (
            await db.execute(
                select(Quotation).where(
                    Quotation.organisation_id == org_id,
                    Quotation.id == payload.quotation_id,
                )
            )
        ).scalar_one_or_none()
        if quote is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quotation not found.")

    code = await next_entity_code(db, model=Project, code_col=Project.code, org_id=org_id, prefix="PRJ")
    proj = Project(
        organisation_id=org_id,
        code=code,
        customer_id=payload.customer_id,
        quotation_id=payload.quotation_id,
        name=payload.name.strip(),
        scope_summary=payload.scope_summary,
        pillar=payload.pillar,
        stage="brief",
        status="in_progress",
        budget_amount=payload.budget_amount,
        start_date=payload.start_date,
        target_end_date=payload.target_end_date,
        manager_membership_id=member_id,
        site_address=payload.site_address,
    )
    db.add(proj)
    await db.flush()

    default_gates = ("Brief & Site Survey", "Design & Shop Drawing", "Workshop Fabrication", "QA Inspection", "Site Installation & Handover")
    for idx, title in enumerate(default_gates, start=1):
        db.add(
            ProjectMilestone(
                organisation_id=org_id,
                project_id=proj.id,
                code=f"MS-{idx:02d}",
                title=title,
                sequence_order=idx,
                status="in_progress" if idx == 1 else "pending",
            )
        )

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action="projects.job.created",
        entity_type="project",
        entity_id=str(proj.id),
        metadata={"code": proj.code, "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="projects.job.created",
        aggregate_type="project",
        aggregate_id=str(proj.id),
        payload={"code": proj.code, "name": proj.name},
    )
    await db.commit()
    reloaded = (
        await db.execute(select(Project).options(selectinload(Project.milestones)).where(Project.id == proj.id))
    ).scalar_one()
    return ProjectResponse.model_validate(reloaded)


@router.patch(
    "/projects/{project_id}",
    response_model=ProjectResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def update_project(
    request: Request,
    project_id: uuid.UUID,
    payload: ProjectUpdate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("projects.job.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> ProjectResponse:
    org_id = authorized.principal.organisation.id
    proj = (
        await db.execute(
            select(Project)
            .options(selectinload(Project.milestones))
            .where(Project.organisation_id == org_id, Project.id == project_id)
        )
    ).scalar_one_or_none()
    if proj is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    if payload.stage is not None:
        proj.stage = payload.stage
    if payload.status is not None:
        proj.status = payload.status
    if payload.progress_pct is not None:
        proj.progress_pct = payload.progress_pct
    if payload.actual_cost is not None:
        proj.actual_cost = payload.actual_cost
    if payload.target_end_date is not None:
        proj.target_end_date = payload.target_end_date
    if payload.scope_summary is not None:
        proj.scope_summary = payload.scope_summary

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="projects.job.updated",
        entity_type="project",
        entity_id=str(proj.id),
        metadata={"stage": proj.stage, "status": proj.status, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(proj)
    return ProjectResponse.model_validate(proj)


@router.post(
    "/projects/{project_id}/milestones",
    response_model=MilestoneResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def add_milestone(
    project_id: uuid.UUID,
    payload: MilestoneCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("projects.job.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> MilestoneResponse:
    org_id = authorized.principal.organisation.id
    proj = (
        await db.execute(select(Project).where(Project.organisation_id == org_id, Project.id == project_id))
    ).scalar_one_or_none()
    if proj is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    ms = ProjectMilestone(
        organisation_id=org_id,
        project_id=project_id,
        code=f"MS-{payload.sequence_order:02d}",
        title=payload.title.strip(),
        sequence_order=payload.sequence_order,
        start_date=payload.start_date,
        due_date=payload.due_date,
        variation_notes=payload.variation_notes,
    )
    db.add(ms)
    await db.commit()
    await db.refresh(ms)
    return MilestoneResponse.model_validate(ms)


@router.get("/projects/{project_id}/costing")
async def get_project_job_costing(
    project_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("projects.job.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, object]:
    org_id = authorized.principal.organisation.id
    proj = (
        await db.execute(
            select(Project).where(Project.organisation_id == org_id, Project.id == project_id)
        )
    ).scalar_one_or_none()
    if proj is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    quoted_amt = Decimal("0.00")
    if proj.quotation_id:
        q = (
            await db.execute(
                select(Quotation).where(Quotation.organisation_id == org_id, Quotation.id == proj.quotation_id)
            )
        ).scalar_one_or_none()
        if q is not None:
            quoted_amt = q.grand_total

    po_committed = q2(
        (
            await db.execute(
                select(func.coalesce(func.sum(PurchaseOrder.total_amount), 0)).where(
                    PurchaseOrder.organisation_id == org_id,
                    PurchaseOrder.project_id == proj.id,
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
                    FinanceLedgerEntry.project_id == proj.id,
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
                    FinanceLedgerEntry.project_id == proj.id,
                    FinanceLedgerEntry.record_type.in_(["invoice", "advance", "proforma"]),
                    FinanceLedgerEntry.status != "void",
                )
            )
        ).scalar_one()
    )
    committed = q2(max(proj.actual_cost, po_committed))
    rev_base = quoted_amt if quoted_amt > 0 else proj.budget_amount
    return {
        "project_id": str(proj.id),
        "code": proj.code,
        "name": proj.name,
        "quoted_amount": str(q2(quoted_amt)),
        "budget_amount": str(q2(proj.budget_amount)),
        "po_committed": str(po_committed),
        "actual_cost": str(q2(proj.actual_cost)),
        "total_committed_cost": str(committed),
        "budget_variance": str(q2(proj.budget_amount - committed)),
        "invoiced_amount": str(invoiced_amt),
        "collected_amount": str(collected_amt),
        "projected_margin_pct": round(float(((rev_base - committed) / rev_base) * 100), 1) if rev_base > 0 else 0.0,
    }


# --- Module 6: Procurement ---

@router.get("/procurement/suppliers", response_model=list[SupplierResponse])
async def list_suppliers(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("procurement.requisition.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[SupplierResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(Supplier).where(Supplier.organisation_id == org_id).order_by(Supplier.name)
            )
        )
        .scalars()
        .all()
    )
    return [SupplierResponse.model_validate(r) for r in rows]


@router.post(
    "/procurement/suppliers",
    response_model=SupplierResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_supplier(
    request: Request,
    payload: SupplierCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("procurement.requisition.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> SupplierResponse:
    org_id = authorized.principal.organisation.id
    code = await next_entity_code(db, model=Supplier, code_col=Supplier.code, org_id=org_id, prefix="SUP")
    sup = Supplier(
        organisation_id=org_id,
        code=code,
        name=payload.name.strip(),
        category=payload.category.strip(),
        gstin=payload.gstin.strip().upper() if payload.gstin else None,
        contact_person=payload.contact_person,
        phone=payload.phone,
        email=payload.email,
        city=payload.city,
        payment_terms=payload.payment_terms,
    )
    db.add(sup)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="procurement.supplier.created",
        entity_type="supplier",
        entity_id=str(sup.id),
        metadata={"code": sup.code, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(sup)
    return SupplierResponse.model_validate(sup)


@router.get("/procurement/orders", response_model=list[PurchaseOrderResponse])
async def list_purchase_orders(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("procurement.requisition.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[PurchaseOrderResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(PurchaseOrder)
                .where(PurchaseOrder.organisation_id == org_id)
                .order_by(desc(PurchaseOrder.created_at))
            )
        )
        .scalars()
        .all()
    )
    return [PurchaseOrderResponse.model_validate(r) for r in rows]


@router.post(
    "/procurement/orders",
    response_model=PurchaseOrderResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_purchase_order(
    request: Request,
    payload: PurchaseOrderCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("procurement.requisition.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> PurchaseOrderResponse:
    org_id = authorized.principal.organisation.id
    member_id = authorized.principal.membership.id
    if payload.supplier_id is not None:
        sup = (
            await db.execute(
                select(Supplier).where(
                    Supplier.organisation_id == org_id, Supplier.id == payload.supplier_id
                )
            )
        ).scalar_one_or_none()
        if sup is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Supplier not found.")
    if payload.project_id is not None:
        proj = (
            await db.execute(
                select(Project).where(
                    Project.organisation_id == org_id, Project.id == payload.project_id
                )
            )
        ).scalar_one_or_none()
        if proj is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    subtotal = q2(sum((ln.qty_ordered * ln.unit_price for ln in payload.items), Decimal("0.00")))
    gst_amount = q2(subtotal * payload.gst_pct / Decimal("100"))
    total = q2(subtotal + gst_amount)

    prefix = "PRQ" if payload.order_type == "requisition" else "PO"
    code = await next_entity_code(
        db, model=PurchaseOrder, code_col=PurchaseOrder.code, org_id=org_id, prefix=prefix
    )
    po = PurchaseOrder(
        organisation_id=org_id,
        code=code,
        order_type=payload.order_type,
        supplier_id=payload.supplier_id,
        project_id=payload.project_id,
        status="draft",
        expected_delivery_date=payload.expected_delivery_date,
        subtotal=subtotal,
        gst_amount=gst_amount,
        total_amount=total,
        comparative_notes=payload.comparative_notes,
        items_json=[
            {
                "sku": ln.sku,
                "item_name": ln.item_name,
                "unit": ln.unit,
                "qty_ordered": str(ln.qty_ordered),
                "qty_received": str(ln.qty_received),
                "unit_price": str(ln.unit_price),
            }
            for ln in payload.items
        ],
        requested_by_membership_id=member_id,
    )
    db.add(po)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action="procurement.order.created",
        entity_type="purchase_order",
        entity_id=str(po.id),
        metadata={"code": po.code, "total_amount": str(total), "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(po)
    return PurchaseOrderResponse.model_validate(po)


@router.post(
    "/procurement/orders/{order_id}/submit-approval",
    response_model=PurchaseOrderResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def submit_po_approval(
    request: Request,
    order_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("procurement.requisition.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> PurchaseOrderResponse:
    org_id = authorized.principal.organisation.id
    po = (
        await db.execute(
            select(PurchaseOrder).where(PurchaseOrder.organisation_id == org_id, PurchaseOrder.id == order_id)
        )
    ).scalar_one_or_none()
    if po is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    po.status = "pending_approval"
    try:
        await SharedPlatformService.submit_approval(
            db,
            authorized=authorized,
            approval_type="purchase_order",
            entity_type="purchase_order",
            entity_id=str(po.id),
            title=f"Approve {po.code} — INR {po.total_amount:,.2f}",
            summary=po.comparative_notes,
            amount=po.total_amount,
            audit_ctx=_ctx(request),
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    await db.refresh(po)
    return PurchaseOrderResponse.model_validate(po)


@router.post(
    "/procurement/orders/{order_id}/approve",
    response_model=PurchaseOrderResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def approve_purchase_order(
    request: Request,
    order_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("procurement.purchase_order.approve"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> PurchaseOrderResponse:
    org_id = authorized.principal.organisation.id
    member_id = authorized.principal.membership.id
    po = (
        await db.execute(
            select(PurchaseOrder).where(PurchaseOrder.organisation_id == org_id, PurchaseOrder.id == order_id)
        )
    ).scalar_one_or_none()
    if po is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    po.order_type = "purchase_order"
    po.status = "approved"
    po.approved_by_membership_id = member_id
    now = datetime.now(UTC)
    pending_apprs = (
        await db.execute(
            select(ApprovalRequest).where(
                ApprovalRequest.organisation_id == org_id,
                ApprovalRequest.entity_type == "purchase_order",
                ApprovalRequest.entity_id == str(po.id),
                ApprovalRequest.status == "pending",
            )
        )
    ).scalars().all()
    for req in pending_apprs:
        req.status = "approved"
        req.reviewed_by_membership_id = member_id
        req.reviewed_at = now
        req.decision_notes = "Direct procurement approval"

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action="procurement.purchase_order.approved",
        entity_type="purchase_order",
        entity_id=str(po.id),
        metadata={"code": po.code, "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="procurement.purchase_order.approved",
        aggregate_type="purchase_order",
        aggregate_id=str(po.id),
        payload={"code": po.code, "total_amount": str(po.total_amount)},
    )
    await db.commit()
    await db.refresh(po)
    return PurchaseOrderResponse.model_validate(po)


@router.post(
    "/procurement/orders/{order_id}/receive-grn",
    response_model=PurchaseOrderResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def receive_grn(
    request: Request,
    order_id: uuid.UUID,
    payload: GrnReceiptRequest,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("procurement.requisition.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> PurchaseOrderResponse:
    """Record partial or full Goods Received Note and credit Inventory StockMovements atomically."""
    org_id = authorized.principal.organisation.id
    member_id = authorized.principal.membership.id
    po = (
        await db.execute(
            select(PurchaseOrder)
            .where(PurchaseOrder.organisation_id == org_id, PurchaseOrder.id == order_id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if po is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if po.status not in {"approved", "ordered", "partial_grn"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="PO must be approved/ordered before receiving GRN.",
        )

    updated_items = []
    all_received = True
    for raw in po.items_json:
        item_dict = dict(raw)
        key = item_dict.get("sku") or item_dict["item_name"]
        inc = Decimal(str(payload.received_qtys.get(key, 0)))
        if inc < 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Received quantity cannot be negative.")
        prev = Decimal(str(item_dict.get("qty_received", "0")))
        ordered = Decimal(str(item_dict["qty_ordered"]))
        new_rec = prev + inc
        if new_rec > ordered:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Received quantity for {key} ({new_rec}) exceeds ordered quantity ({ordered}).",
            )
        item_dict["qty_received"] = str(new_rec)
        if new_rec < ordered:
            all_received = False
        updated_items.append(item_dict)

        if inc > 0 and item_dict.get("sku"):
            inv = (
                await db.execute(
                    select(InventoryItem)
                    .where(InventoryItem.organisation_id == org_id, InventoryItem.sku == item_dict["sku"])
                    .with_for_update()
                )
            ).scalar_one_or_none()
            if inv is not None:
                inv.quantity_on_hand = inv.quantity_on_hand + inc
                db.add(
                    StockMovement(
                        organisation_id=org_id,
                        item_id=inv.id,
                        project_id=po.project_id,
                        movement_type="receipt_grn",
                        quantity_delta=inc,
                        balance_after=inv.quantity_on_hand,
                        reference_code=po.code,
                        notes=payload.notes or f"GRN receipt against {po.code}",
                        performed_by_membership_id=member_id,
                    )
                )

    po.items_json = updated_items
    po.status = "received" if all_received else "partial_grn"
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action="procurement.grn.recorded",
        entity_type="purchase_order",
        entity_id=str(po.id),
        metadata={"code": po.code, "status": po.status, "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="procurement.grn.recorded",
        aggregate_type="purchase_order",
        aggregate_id=str(po.id),
        payload={"code": po.code, "status": po.status},
    )
    await db.commit()
    await db.refresh(po)
    return PurchaseOrderResponse.model_validate(po)


@router.get("/procurement/orders/{order_id}/pdf")
async def export_purchase_order_pdf(
    order_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("procurement.requisition.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> Response:
    org = authorized.principal.organisation
    po = (
        await db.execute(
            select(PurchaseOrder).where(PurchaseOrder.organisation_id == org.id, PurchaseOrder.id == order_id)
        )
    ).scalar_one_or_none()
    if po is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Purchase order not found.")
    sup_name = "Unassigned Supplier"
    sup_gst = "N/A"
    if po.supplier_id:
        sup = (
            await db.execute(
                select(Supplier).where(Supplier.organisation_id == org.id, Supplier.id == po.supplier_id)
            )
        ).scalar_one_or_none()
        if sup:
            sup_name = sup.name
            sup_gst = sup.gstin or "N/A"

    body_lines = [
        f"{idx + 1}. [{ln.get('sku', '-')}] {ln.get('item_name', '')[:34]} | Qty {ln.get('qty_ordered', '0')} {ln.get('unit', '')} @ {ln.get('unit_price', '0')}"
        for idx, ln in enumerate(po.items_json or [])
        if isinstance(ln, dict)
    ]
    body_lines.extend(
        [
            "-" * 88,
            f"Subtotal : INR {po.subtotal:,.2f}",
            f"GST      : INR {po.gst_amount:,.2f}",
            f"PO Total : INR {po.total_amount:,.2f}",
        ]
    )
    pdf_bytes = render_document_pdf(
        title=f"{org.name.upper()} — PURCHASE ORDER",
        subtitle=f"{po.code} · {po.order_type.upper()} · Status: {po.status.upper()}",
        metadata_lines=[
            f"Supplier : {sup_name} (GSTIN: {sup_gst})",
            f"Delivery : {po.expected_delivery_date.isoformat() if po.expected_delivery_date else 'Standard Lead Time'}",
            f"Notes    : {(po.comparative_notes or '-')[:72]}",
        ],
        body_lines=body_lines,
        footer_note=f"ADX OS · {org.name} · Authorized Purchase Document",
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{po.code}.pdf"'},
    )


# --- Module 7: Inventory ---

@router.get("/inventory/items", response_model=list[InventoryItemResponse])
async def list_inventory(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("procurement.requisition.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[InventoryItemResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(InventoryItem).where(InventoryItem.organisation_id == org_id).order_by(InventoryItem.sku)
            )
        )
        .scalars()
        .all()
    )
    return [InventoryItemResponse.model_validate(r) for r in rows]


@router.post(
    "/inventory/items",
    response_model=InventoryItemResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_inventory_item(
    request: Request,
    payload: InventoryItemCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("procurement.requisition.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> InventoryItemResponse:
    org_id = authorized.principal.organisation.id
    item = InventoryItem(
        organisation_id=org_id,
        sku=payload.sku.strip().upper(),
        name=payload.name.strip(),
        category=payload.category.strip().lower(),
        unit=payload.unit,
        warehouse_location=payload.warehouse_location,
        bin_code=payload.bin_code,
        quantity_on_hand=payload.quantity_on_hand,
        reorder_level=payload.reorder_level,
        avg_unit_cost=payload.avg_unit_cost,
    )
    db.add(item)
    await db.flush()
    if payload.quantity_on_hand > 0:
        db.add(
            StockMovement(
                organisation_id=org_id,
                item_id=item.id,
                movement_type="reconciliation",
                quantity_delta=payload.quantity_on_hand,
                balance_after=payload.quantity_on_hand,
                reference_code="OPENING",
                notes="Initial opening stock balance",
                performed_by_membership_id=authorized.principal.membership.id,
            )
        )
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="inventory.item.created",
        entity_type="inventory_item",
        entity_id=str(item.id),
        metadata={"sku": item.sku, "opening_qty": str(item.quantity_on_hand), "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(item)
    return InventoryItemResponse.model_validate(item)


@router.get("/inventory/movements", response_model=list[StockMovementResponse])
async def list_stock_movements(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("procurement.requisition.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[StockMovementResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(StockMovement)
                .where(StockMovement.organisation_id == org_id)
                .order_by(desc(StockMovement.created_at))
                .limit(200)
            )
        )
        .scalars()
        .all()
    )
    return [StockMovementResponse.model_validate(r) for r in rows]


@router.post(
    "/inventory/items/{item_id}/movements",
    response_model=StockMovementResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def record_stock_movement(
    request: Request,
    item_id: uuid.UUID,
    payload: StockMovementCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("procurement.requisition.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> StockMovementResponse:
    org_id = authorized.principal.organisation.id
    member_id = authorized.principal.membership.id
    item = (
        await db.execute(
            select(InventoryItem)
            .where(InventoryItem.organisation_id == org_id, InventoryItem.id == item_id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inventory SKU not found.")
    if payload.project_id is not None:
        proj = (
            await db.execute(
                select(Project).where(Project.organisation_id == org_id, Project.id == payload.project_id)
            )
        ).scalar_one_or_none()
        if proj is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    if payload.movement_type == "reserve":
        free = item.quantity_on_hand - item.quantity_reserved
        if payload.quantity > free:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Insufficient unreserved stock.")
        item.quantity_reserved = item.quantity_reserved + payload.quantity
        delta = payload.quantity
    elif payload.movement_type in {"issue"} or (payload.movement_type in {"adjustment", "reconciliation"} and payload.is_deduction):
        if payload.quantity > item.quantity_on_hand:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Insufficient stock on hand.")
        item.quantity_on_hand = item.quantity_on_hand - payload.quantity
        if item.quantity_reserved > item.quantity_on_hand:
            item.quantity_reserved = item.quantity_on_hand
        delta = -payload.quantity
    else:
        item.quantity_on_hand = item.quantity_on_hand + payload.quantity
        delta = payload.quantity

    mv = StockMovement(
        organisation_id=org_id,
        item_id=item.id,
        project_id=payload.project_id,
        movement_type=payload.movement_type,
        quantity_delta=delta,
        balance_after=item.quantity_on_hand,
        reference_code=payload.reference_code,
        notes=payload.notes,
        performed_by_membership_id=member_id,
    )
    db.add(mv)
    await db.flush()

    if (item.quantity_on_hand - item.quantity_reserved) <= item.reorder_level:
        await SharedPlatformService.create_notification(
            db,
            organisation_id=org_id,
            category="inventory_alert",
            title=f"Low Stock Alert: {item.sku}",
            message=f"{item.name} available stock is {item.quantity_on_hand - item.quantity_reserved} {item.unit} (reorder threshold {item.reorder_level}).",
            entity_type="inventory_item",
            entity_id=str(item.id),
        )
        await SharedPlatformService.emit_outbox_event(
            db,
            organisation_id=org_id,
            event_type="inventory.below_reorder",
            aggregate_type="inventory_item",
            aggregate_id=str(item.id),
            payload={"sku": item.sku, "available": str(item.quantity_on_hand - item.quantity_reserved)},
        )

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action=f"inventory.{payload.movement_type}",
        entity_type="inventory_item",
        entity_id=str(item.id),
        metadata={"sku": item.sku, "delta": str(delta), "balance": str(item.quantity_on_hand), "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(mv)
    return StockMovementResponse.model_validate(mv)


# --- Module 8 & 9: Production Work Orders & Site Daily Logs ---

@router.get("/production/work-orders", response_model=list[WorkOrderResponse])
async def list_work_orders(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("projects.job.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[WorkOrderResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(ProductionWorkOrder)
                .where(ProductionWorkOrder.organisation_id == org_id)
                .order_by(desc(ProductionWorkOrder.created_at))
            )
        )
        .scalars()
        .all()
    )
    return [WorkOrderResponse.model_validate(r) for r in rows]


@router.post(
    "/production/work-orders",
    response_model=WorkOrderResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_work_order(
    request: Request,
    payload: WorkOrderCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("projects.job.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> WorkOrderResponse:
    org_id = authorized.principal.organisation.id
    proj = (
        await db.execute(
            select(Project).where(Project.organisation_id == org_id, Project.id == payload.project_id)
        )
    ).scalar_one_or_none()
    if proj is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    code = await next_entity_code(
        db, model=ProductionWorkOrder, code_col=ProductionWorkOrder.code, org_id=org_id, prefix="WO"
    )
    wo = ProductionWorkOrder(
        organisation_id=org_id,
        code=code,
        project_id=payload.project_id,
        title=payload.title.strip(),
        workflow_type=payload.workflow_type,
        machine_name=payload.machine_name,
        assigned_team_name=payload.assigned_team_name,
        lead_membership_id=authorized.principal.membership.id,
        status="planned",
        planned_qty=payload.planned_qty,
        completed_qty=0,
        scrap_qty=0,
        scheduled_start=payload.scheduled_start,
        scheduled_end=payload.scheduled_end,
        qc_notes=payload.qc_notes,
    )
    db.add(wo)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="production.work_order.created",
        entity_type="production_work_order",
        entity_id=str(wo.id),
        metadata={"code": wo.code, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(wo)
    return WorkOrderResponse.model_validate(wo)


@router.patch(
    "/production/work-orders/{wo_id}",
    response_model=WorkOrderResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def update_work_order(
    request: Request,
    wo_id: uuid.UUID,
    payload: WorkOrderUpdate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("projects.job.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> WorkOrderResponse:
    org_id = authorized.principal.organisation.id
    wo = (
        await db.execute(
            select(ProductionWorkOrder).where(
                ProductionWorkOrder.organisation_id == org_id, ProductionWorkOrder.id == wo_id
            )
        )
    ).scalar_one_or_none()
    if wo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Work order not found.")
    if payload.status is not None:
        wo.status = payload.status
    if payload.completed_qty is not None:
        wo.completed_qty = payload.completed_qty
    if payload.scrap_qty is not None:
        wo.scrap_qty = payload.scrap_qty
    if payload.qc_notes is not None:
        wo.qc_notes = payload.qc_notes
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="production.work_order.updated",
        entity_type="production_work_order",
        entity_id=str(wo.id),
        metadata={"code": wo.code, "status": wo.status, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(wo)
    return WorkOrderResponse.model_validate(wo)


@router.get("/site-logs", response_model=list[SiteDailyLogResponse])
async def list_site_logs(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("projects.job.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[SiteDailyLogResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(SiteDailyLog)
                .where(SiteDailyLog.organisation_id == org_id)
                .order_by(desc(SiteDailyLog.log_date), desc(SiteDailyLog.created_at))
            )
        )
        .scalars()
        .all()
    )
    return [SiteDailyLogResponse.model_validate(r) for r in rows]


@router.post(
    "/site-logs",
    response_model=SiteDailyLogResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_site_log(
    request: Request,
    payload: SiteDailyLogCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("projects.job.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> SiteDailyLogResponse:
    org_id = authorized.principal.organisation.id
    proj = (
        await db.execute(
            select(Project).where(Project.organisation_id == org_id, Project.id == payload.project_id)
        )
    ).scalar_one_or_none()
    if proj is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    # Verify any UUID photo references belong to ControlledDocument records within this organisation
    validated_photo_refs: list[str] = []
    for raw_ref in payload.photo_refs:
        ref_str = str(raw_ref).strip()
        if not ref_str:
            continue
        try:
            doc_uuid = uuid.UUID(ref_str)
        except ValueError:
            validated_photo_refs.append(ref_str[:120])
            continue
        doc = (
            await db.execute(
                select(ControlledDocument).where(
                    ControlledDocument.organisation_id == org_id,
                    ControlledDocument.id == doc_uuid,
                )
            )
        ).scalar_one_or_none()
        if doc is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Referenced site proof photo document not found in this organisation.",
            )
        validated_photo_refs.append(str(doc.id))

    log = SiteDailyLog(
        organisation_id=org_id,
        project_id=payload.project_id,
        supervisor_membership_id=authorized.principal.membership.id,
        log_date=payload.log_date,
        workers_present=payload.workers_present,
        progress_pct=payload.progress_pct,
        work_completed=payload.work_completed.strip(),
        materials_consumed=payload.materials_consumed,
        safety_observations=payload.safety_observations,
        issues_delays=payload.issues_delays,
        client_approval_status=payload.client_approval_status,
        handover_notes=payload.handover_notes,
        photo_refs=validated_photo_refs,
    )
    db.add(log)
    if payload.progress_pct > proj.progress_pct:
        proj.progress_pct = payload.progress_pct
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="site.daily_log.created",
        entity_type="site_daily_log",
        entity_id=str(log.id),
        metadata={"project_id": str(proj.id), "progress_pct": payload.progress_pct, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(log)
    return SiteDailyLogResponse.model_validate(log)
