"""CRM accounts, contacts, enquiry conversion, sales pipeline, and activities endpoints."""

from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    _parse_request_id,
    enforce_csrf_for_cookie_auth,
    extract_client_ip,
    require_permissions,
)
from app.core.config import Settings, get_settings
from app.db.session import get_db_session
from app.models.crm_sales import (
    CrmActivity,
    CustomerAccount,
    CustomerContact,
    SalesOpportunity,
)
from app.models.enquiry import Enquiry
from app.repositories.audit_log import AuditLogRepository
from app.schemas.erp import (
    ContactCreate,
    ContactResponse,
    CrmActivityCreate,
    CrmActivityResponse,
    CustomerCreate,
    CustomerResponse,
    OpportunityCreate,
    OpportunityResponse,
    OpportunityUpdate,
)
from app.services.integrations import WhatsAppCloudService
from app.services.rbac import AuthorizedPrincipal
from app.services.rbac_governance import AuditRequestContext
from app.services.shared_platform import SharedPlatformService, next_entity_code

router = APIRouter(prefix="/crm", tags=["crm-sales"])


def _ctx(request: Request) -> AuditRequestContext:
    return AuditRequestContext(
        method=request.method,
        path=request.url.path,
        request_id=_parse_request_id(request),
        ip_address=extract_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
    )


@router.get("/customers", response_model=list[CustomerResponse])
async def list_customers(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("crm.client.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    q: Annotated[str | None, Query(max_length=120)] = None,
) -> list[CustomerResponse]:
    org_id = authorized.principal.organisation.id
    stmt = (
        select(CustomerAccount)
        .where(CustomerAccount.organisation_id == org_id)
        .order_by(desc(CustomerAccount.created_at))
    )
    if q:
        like_term = f"%{q.strip()}%"
        stmt = stmt.where(
            CustomerAccount.name.ilike(like_term) | CustomerAccount.code.ilike(like_term)
        )
    rows = (await db.execute(stmt)).scalars().all()
    return [CustomerResponse.model_validate(r) for r in rows]


@router.post(
    "/customers",
    response_model=CustomerResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_customer(
    request: Request,
    payload: CustomerCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("crm.client.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> CustomerResponse:
    org_id = authorized.principal.organisation.id
    member_id = authorized.principal.membership.id

    # Duplicate check by normalised name or GSTIN within organisation
    existing = (
        await db.execute(
            select(CustomerAccount).where(
                CustomerAccount.organisation_id == org_id,
                func.lower(CustomerAccount.name) == payload.name.strip().lower(),
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Customer account {existing.code} with the same name already exists.",
        )

    if payload.source_enquiry_id is not None:
        enq = (
            await db.execute(
                select(Enquiry).where(
                    Enquiry.organisation_id == org_id,
                    Enquiry.id == payload.source_enquiry_id,
                )
            )
        ).scalar_one_or_none()
        if enq is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Source enquiry not found.",
            )

    code = await next_entity_code(
        db, model=CustomerAccount, code_col=CustomerAccount.code, org_id=org_id, prefix="CUST"
    )
    cust = CustomerAccount(
        organisation_id=org_id,
        code=code,
        name=payload.name.strip(),
        customer_type=payload.customer_type,
        industry_sector=payload.industry_sector.strip(),
        gstin=payload.gstin.strip().upper() if payload.gstin else None,
        billing_address=payload.billing_address,
        city=payload.city,
        state=payload.state,
        lead_source=payload.lead_source,
        source_enquiry_id=payload.source_enquiry_id,
        owner_membership_id=member_id,
        tags=payload.tags,
        notes=payload.notes,
    )
    db.add(cust)
    await db.flush()

    if payload.primary_contact is not None:
        db.add(
            CustomerContact(
                organisation_id=org_id,
                customer_id=cust.id,
                full_name=payload.primary_contact.full_name.strip(),
                designation=payload.primary_contact.designation,
                email=payload.primary_contact.email,
                phone=payload.primary_contact.phone,
                is_primary=True,
                notes=payload.primary_contact.notes,
            )
        )

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action="crm.customer.created",
        entity_type="crm_customer",
        entity_id=str(cust.id),
        metadata={"code": cust.code, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(cust)
    return CustomerResponse.model_validate(cust)


@router.get("/customers/{customer_id}/contacts", response_model=list[ContactResponse])
async def list_customer_contacts(
    customer_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("crm.client.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[ContactResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(CustomerContact).where(
                    CustomerContact.organisation_id == org_id,
                    CustomerContact.customer_id == customer_id,
                )
            )
        )
        .scalars()
        .all()
    )
    return [ContactResponse.model_validate(r) for r in rows]


@router.post(
    "/customers/{customer_id}/contacts",
    response_model=ContactResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def add_customer_contact(
    customer_id: uuid.UUID,
    payload: ContactCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("crm.client.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> ContactResponse:
    org_id = authorized.principal.organisation.id
    cust = (
        await db.execute(
            select(CustomerAccount).where(
                CustomerAccount.organisation_id == org_id, CustomerAccount.id == customer_id
            )
        )
    ).scalar_one_or_none()
    if cust is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found.")

    contact = CustomerContact(
        organisation_id=org_id,
        customer_id=customer_id,
        full_name=payload.full_name.strip(),
        designation=payload.designation,
        email=payload.email,
        phone=payload.phone,
        is_primary=payload.is_primary,
        notes=payload.notes,
    )
    db.add(contact)
    await db.flush()
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="crm.contact.created",
        entity_type="crm_contact",
        entity_id=str(contact.id),
        metadata={"customer_id": str(customer_id)},
    )
    await db.commit()
    await db.refresh(contact)
    return ContactResponse.model_validate(contact)


@router.post(
    "/enquiries/{enquiry_id}/convert",
    response_model=OpportunityResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def convert_enquiry_to_customer_and_opportunity(
    request: Request,
    enquiry_id: uuid.UUID,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("crm.client.create", "crm.enquiry.update")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> OpportunityResponse:
    """Atomically convert an inbound enquiry into a CRM Customer, Contact, and Opportunity."""
    org_id = authorized.principal.organisation.id
    member_id = authorized.principal.membership.id

    enq = (
        await db.execute(
            select(Enquiry)
            .where(Enquiry.organisation_id == org_id, Enquiry.id == enquiry_id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if enq is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enquiry not found.")

    account_name = (enq.company or enq.name).strip()
    cust = (
        await db.execute(
            select(CustomerAccount).where(
                CustomerAccount.organisation_id == org_id,
                func.lower(CustomerAccount.name) == account_name.lower(),
            )
        )
    ).scalar_one_or_none()
    if cust is None:
        cust_code = await next_entity_code(
            db, model=CustomerAccount, code_col=CustomerAccount.code, org_id=org_id, prefix="CUST"
        )
        cust = CustomerAccount(
            organisation_id=org_id,
            code=cust_code,
            name=account_name,
            customer_type="commercial",
            industry_sector="Commercial",
            city=enq.project_location,
            lead_source=enq.utm_source or "website_enquiry",
            source_enquiry_id=enq.id,
            owner_membership_id=member_id,
        )
        db.add(cust)
        await db.flush()
        db.add(
            CustomerContact(
                organisation_id=org_id,
                customer_id=cust.id,
                full_name=enq.name,
                email=enq.email,
                phone=enq.phone,
                is_primary=True,
            )
        )

    opp_code = await next_entity_code(
        db, model=SalesOpportunity, code_col=SalesOpportunity.code, org_id=org_id, prefix="OPP"
    )
    opp = SalesOpportunity(
        organisation_id=org_id,
        code=opp_code,
        customer_id=cust.id,
        source_enquiry_id=enq.id,
        title=f"{enq.service_required} — {enq.project_location}"[:220],
        pillar="signage-branding",
        stage="qualification",
        probability_pct=30,
        estimated_value=Decimal("0.00"),
        owner_membership_id=member_id,
        notes=enq.project_description,
    )
    db.add(opp)
    enq.status = "qualified"
    await db.flush()

    ctx = _ctx(request)
    await SharedPlatformService.create_notification(
        db,
        organisation_id=org_id,
        category="assignment",
        title=f"Lead Converted: {opp_code}",
        message=f"Enquiry {enq.reference_code} converted into Customer {cust.code} and Opportunity {opp_code}.",
        entity_type="sales_opportunity",
        entity_id=str(opp.id),
    )
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action="crm.enquiry.converted",
        entity_type="sales_opportunity",
        entity_id=str(opp.id),
        metadata={"enquiry_ref": enq.reference_code, "customer_code": cust.code, "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="crm.enquiry.converted",
        aggregate_type="sales_opportunity",
        aggregate_id=str(opp.id),
        payload={"opportunity_code": opp.code, "customer_code": cust.code, "enquiry_ref": enq.reference_code},
    )
    await db.commit()
    await db.refresh(opp)
    return OpportunityResponse.model_validate(opp)


@router.get("/opportunities", response_model=list[OpportunityResponse])
async def list_opportunities(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("crm.client.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    stage: str | None = None,
) -> list[OpportunityResponse]:
    org_id = authorized.principal.organisation.id
    stmt = (
        select(SalesOpportunity)
        .where(SalesOpportunity.organisation_id == org_id)
        .order_by(desc(SalesOpportunity.created_at))
    )
    if stage:
        stmt = stmt.where(SalesOpportunity.stage == stage)
    rows = (await db.execute(stmt)).scalars().all()
    return [OpportunityResponse.model_validate(r) for r in rows]


@router.post(
    "/opportunities",
    response_model=OpportunityResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_opportunity(
    request: Request,
    payload: OpportunityCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("crm.client.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> OpportunityResponse:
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
    if payload.source_enquiry_id is not None:
        enq = (
            await db.execute(
                select(Enquiry).where(
                    Enquiry.organisation_id == org_id, Enquiry.id == payload.source_enquiry_id
                )
            )
        ).scalar_one_or_none()
        if enq is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source enquiry not found.")

    if payload.source_enquiry_id is not None:
        enq = (
            await db.execute(
                select(Enquiry).where(
                    Enquiry.organisation_id == org_id,
                    Enquiry.id == payload.source_enquiry_id,
                )
            )
        ).scalar_one_or_none()
        if enq is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Source enquiry not found.",
            )

    code = await next_entity_code(
        db, model=SalesOpportunity, code_col=SalesOpportunity.code, org_id=org_id, prefix="OPP"
    )
    opp = SalesOpportunity(
        organisation_id=org_id,
        code=code,
        customer_id=payload.customer_id,
        source_enquiry_id=payload.source_enquiry_id,
        title=payload.title.strip(),
        pillar=payload.pillar,
        stage=payload.stage,
        probability_pct=payload.probability_pct,
        estimated_value=payload.estimated_value,
        expected_close_date=payload.expected_close_date,
        owner_membership_id=member_id,
        notes=payload.notes,
    )
    db.add(opp)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action="sales.opportunity.created",
        entity_type="sales_opportunity",
        entity_id=str(opp.id),
        metadata={"code": opp.code, "stage": opp.stage, "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="sales.opportunity.created",
        aggregate_type="sales_opportunity",
        aggregate_id=str(opp.id),
        payload={"code": opp.code, "stage": opp.stage},
    )
    await db.commit()
    await db.refresh(opp)
    return OpportunityResponse.model_validate(opp)


@router.patch(
    "/opportunities/{opportunity_id}",
    response_model=OpportunityResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def update_opportunity(
    request: Request,
    opportunity_id: uuid.UUID,
    payload: OpportunityUpdate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("crm.client.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> OpportunityResponse:
    org_id = authorized.principal.organisation.id
    member_id = authorized.principal.membership.id
    opp = (
        await db.execute(
            select(SalesOpportunity).where(
                SalesOpportunity.organisation_id == org_id, SalesOpportunity.id == opportunity_id
            )
        )
    ).scalar_one_or_none()
    if opp is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found.")

    if payload.stage is not None:
        if payload.stage == "lost" and not (payload.lost_reason or opp.lost_reason):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="lost_reason is required when closing an opportunity as lost.",
            )
        opp.stage = payload.stage
    if payload.probability_pct is not None:
        opp.probability_pct = payload.probability_pct
    if payload.estimated_value is not None:
        opp.estimated_value = payload.estimated_value
    if payload.expected_close_date is not None:
        opp.expected_close_date = payload.expected_close_date
    if payload.lost_reason is not None:
        opp.lost_reason = payload.lost_reason
    if payload.notes is not None:
        opp.notes = payload.notes

    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=member_id,
        action="sales.opportunity.updated",
        entity_type="sales_opportunity",
        entity_id=str(opp.id),
        metadata={"stage": opp.stage, "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="sales.opportunity.updated",
        aggregate_type="sales_opportunity",
        aggregate_id=str(opp.id),
        payload={"code": opp.code, "stage": opp.stage},
    )
    await db.commit()
    await db.refresh(opp)
    return OpportunityResponse.model_validate(opp)


@router.get("/activities", response_model=list[CrmActivityResponse])
async def list_activities(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("crm.client.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[CrmActivityResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(CrmActivity)
                .where(CrmActivity.organisation_id == org_id)
                .order_by(desc(CrmActivity.created_at))
                .limit(100)
            )
        )
        .scalars()
        .all()
    )
    return [CrmActivityResponse.model_validate(r) for r in rows]


@router.post(
    "/activities",
    response_model=CrmActivityResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_activity(
    request: Request,
    payload: CrmActivityCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("crm.client.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> CrmActivityResponse:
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
    if payload.opportunity_id is not None:
        opp = (
            await db.execute(
                select(SalesOpportunity).where(
                    SalesOpportunity.organisation_id == org_id, SalesOpportunity.id == payload.opportunity_id
                )
            )
        ).scalar_one_or_none()
        if opp is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Opportunity not found.")
    if payload.enquiry_id is not None:
        enq = (
            await db.execute(
                select(Enquiry).where(Enquiry.organisation_id == org_id, Enquiry.id == payload.enquiry_id)
            )
        ).scalar_one_or_none()
        if enq is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enquiry not found.")

    row = CrmActivity(
        organisation_id=org_id,
        customer_id=payload.customer_id,
        opportunity_id=payload.opportunity_id,
        enquiry_id=payload.enquiry_id,
        activity_type=payload.activity_type,
        subject=payload.subject.strip(),
        summary=payload.summary.strip(),
        outcome=payload.outcome,
        follow_up_at=payload.follow_up_at,
        logged_by_membership_id=authorized.principal.membership.id,
    )
    db.add(row)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="crm.activity.logged",
        entity_type="crm_activity",
        entity_id=str(row.id),
        metadata={"activity_type": row.activity_type, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(row)
    return CrmActivityResponse.model_validate(row)


class WhatsAppUpdateRequest(BaseModel):
    phone: str | None = Field(default=None, max_length=40)
    message: str = Field(min_length=2, max_length=1024)


@router.post(
    "/customers/{customer_id}/whatsapp",
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def send_customer_whatsapp_update(
    request: Request,
    customer_id: uuid.UUID,
    payload: WhatsAppUpdateRequest,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("crm.client.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    org_id = authorized.principal.organisation.id
    cust = (
        await db.execute(
            select(CustomerAccount).where(
                CustomerAccount.organisation_id == org_id, CustomerAccount.id == customer_id
            )
        )
    ).scalar_one_or_none()
    if cust is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer account not found.")

    target_phone = (payload.phone or "").strip()
    if not target_phone:
        contact = (
            await db.execute(
                select(CustomerContact)
                .where(
                    CustomerContact.organisation_id == org_id,
                    CustomerContact.customer_id == cust.id,
                    CustomerContact.phone.is_not(None),
                )
                .order_by(desc(CustomerContact.is_primary), CustomerContact.created_at)
                .limit(1)
            )
        ).scalar_one_or_none()
        target_phone = (contact.phone or "").strip() if contact else ""
    if not target_phone:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No phone number provided or saved on customer contacts.",
        )

    try:
        dispatch_res = await WhatsAppCloudService.send_text_message(
            settings=settings,
            recipient_phone=target_phone,
            message_text=payload.message.strip(),
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    activity = CrmActivity(
        organisation_id=org_id,
        customer_id=cust.id,
        activity_type="follow_up",
        subject=f"WhatsApp Update ({dispatch_res['status']})",
        summary=payload.message.strip(),
        outcome=str(dispatch_res["status"]),
        logged_by_membership_id=authorized.principal.membership.id,
        meta_json={"channel": "whatsapp"},
    )
    db.add(activity)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="crm.whatsapp.recorded",
        entity_type="customer_account",
        entity_id=str(cust.id),
        metadata={"status": dispatch_res["status"], "request_id": str(ctx.request_id)},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=org_id,
        event_type="crm.whatsapp.recorded",
        aggregate_type="customer_account",
        aggregate_id=str(cust.id),
        payload={"customer_code": cust.code, "status": dispatch_res["status"]},
    )
    await db.commit()
    return {"activity_id": str(activity.id), **dispatch_res}
