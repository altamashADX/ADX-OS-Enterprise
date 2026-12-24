"""Public website endpoints for enquiry submission and published CMS reads."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, status
from fastapi.responses import Response
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import desc, select, text as sa_text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import _parse_request_id, extract_client_ip
from app.core.config import Settings, get_settings
from app.core.rate_limit import enquiry_rate_limiter
from app.db.session import get_db_session, set_db_tenant_context
from app.models.crm_sales import CustomerAccount
from app.models.estimation import Quotation
from app.models.finance_workforce import ControlledDocument
from app.models.operations import Project, SiteDailyLog
from app.models.organisation import Organisation
from app.models.platform_security import ClientPortalLink
from app.repositories.audit_log import AuditLogRepository
from app.schemas.cms import CmsInsightResponse, CmsProjectResponse
from app.schemas.enquiry import PublicEnquiryCreate, PublicEnquiryResponse
from app.services.cms import CmsService
from app.services.enquiry import (
    EnquiryConfigError,
    EnquiryError,
    EnquiryService,
    EnquirySpamError,
    EnquiryValidationError,
)
from app.services.shared_platform import SharedPlatformService
from app.services.user_recovery import hash_action_token

router = APIRouter(prefix="/public", tags=["public"])


async def _parse_enquiry_request(
    request: Request,
    max_attachment_bytes: int,
) -> tuple[PublicEnquiryCreate, tuple[str, str | None, bytes] | None]:
    content_type = (request.headers.get("content-type") or "").lower()
    if "multipart/form-data" in content_type:
        form = await request.form()
        raw_data: dict[str, object] = {}
        attachment_tuple: tuple[str, str | None, bytes] | None = None
        for key, value in form.multi_items():
            if key == "attachment" and isinstance(value, UploadFile):
                if value.filename:
                    content = await value.read(max_attachment_bytes + 1)
                    if len(content) > max_attachment_bytes:
                        raise EnquiryValidationError(
                            f"Attachment exceeds maximum allowed size of {max_attachment_bytes // (1024 * 1024)} MB."
                        )
                    attachment_tuple = (
                        value.filename,
                        value.content_type,
                        content,
                    )
            elif isinstance(value, str):
                raw_data[key] = value
        if "form_rendered_at_ms" in raw_data and isinstance(raw_data["form_rendered_at_ms"], str):
            raw_val = raw_data["form_rendered_at_ms"].strip()
            raw_data["form_rendered_at_ms"] = int(raw_val) if raw_val.isdigit() else None
        payload = PublicEnquiryCreate.model_validate(raw_data)
        return payload, attachment_tuple

    body = await request.json()
    payload = PublicEnquiryCreate.model_validate(body)
    return payload, None


@router.post(
    "/enquiries",
    response_model=PublicEnquiryResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit public website enquiry or quote request",
)
async def submit_public_enquiry(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> PublicEnquiryResponse:
    client_ip = extract_client_ip(request)
    allowed, retry_after = await enquiry_rate_limiter.check_and_record(
        [f"enquiry:ip:{client_ip or 'unknown'}"],
        max_attempts=settings.ENQUIRY_RATE_LIMIT_MAX_ATTEMPTS,
        window_seconds=settings.ENQUIRY_RATE_LIMIT_WINDOW_SECONDS,
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many enquiry submissions. Please call +91 98310 62459 or try again shortly.",
            headers={"Retry-After": str(retry_after)},
        )

    try:
        payload, attachment = await _parse_enquiry_request(
            request,
            settings.ENQUIRY_MAX_ATTACHMENT_BYTES,
        )
    except ValidationError as exc:
        first_err = exc.errors()[0] if exc.errors() else {"msg": "Invalid input."}
        loc = ".".join(str(p) for p in first_err.get("loc", ()))
        msg = first_err.get("msg", "Invalid input.")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{loc}: {msg}" if loc else msg,
        ) from exc
    except EnquiryValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.detail,
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed enquiry payload.",
        ) from exc

    try:
        enquiry, dispatched = await EnquiryService.submit_public_enquiry(
            db,
            payload=payload,
            settings=settings,
            ip_address=client_ip,
            user_agent=request.headers.get("User-Agent"),
            request_id=_parse_request_id(request),
            attachment=attachment,
        )
    except (EnquirySpamError, EnquiryValidationError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.detail,
        ) from exc
    except EnquiryConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=exc.detail,
        ) from exc
    except EnquiryError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.detail,
        ) from exc

    return PublicEnquiryResponse(
        id=enquiry.id,
        reference_code=enquiry.reference_code,
        status="new",
        submitted_at=enquiry.created_at,
        notification_dispatched=dispatched,
        message="Your project enquiry has been logged with AD Graphics & Company.",
    )


@router.get(
    "/projects",
    response_model=list[CmsProjectResponse],
    summary="List published portfolio case studies",
)
async def list_public_projects(
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> list[CmsProjectResponse]:
    rows = await CmsService.list_public_projects(
        db,
        org_code=settings.PUBLIC_ENQUIRY_ORG_CODE,
    )
    return [CmsProjectResponse.model_validate(row) for row in rows]


@router.get(
    "/insights",
    response_model=list[CmsInsightResponse],
    summary="List published technical insights",
)
async def list_public_insights(
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> list[CmsInsightResponse]:
    rows = await CmsService.list_public_insights(
        db,
        org_code=settings.PUBLIC_ENQUIRY_ORG_CODE,
    )
    return [CmsInsightResponse.model_validate(row) for row in rows]


class PortalDecisionRequest(BaseModel):
    decision: str = Field(pattern="^(accepted|revision_requested)$")
    notes: str | None = Field(default=None, max_length=1000)


async def _resolve_portal_link(db: AsyncSession, raw_token: str) -> ClientPortalLink:
    cleaned = raw_token.strip()
    if len(cleaned) < 20:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid or expired client link.")
    tok_hash = hash_action_token(cleaned)
    await db.execute(sa_text("SELECT set_config('app.portal_token_hash', :h, true)"), {"h": tok_hash})
    link = (
        await db.execute(select(ClientPortalLink).where(ClientPortalLink.token_hash == tok_hash))
    ).scalar_one_or_none()
    now = datetime.now(UTC)
    if link is None or link.revoked_at is not None or link.expires_at <= now:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client portal link unavailable or expired.")
    await set_db_tenant_context(db, link.organisation_id)
    return link


@router.get("/portal/{token}")
async def get_client_portal_dossier(
    request: Request,
    token: str,
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, object]:
    client_ip = extract_client_ip(request)
    allowed, retry_after = await enquiry_rate_limiter.check_and_record(
        [f"portal:ip:{client_ip or 'unknown'}"],
        max_attempts=30,
        window_seconds=60,
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded.",
            headers={"Retry-After": str(retry_after)},
        )

    link = await _resolve_portal_link(db, token)
    org = (await db.execute(select(Organisation).where(Organisation.id == link.organisation_id))).scalar_one()
    link.last_accessed_at = datetime.now(UTC)

    payload: dict[str, object] = {
        "organisation_name": org.name,
        "organisation_code": org.code,
        "portal_type": link.portal_type,
        "label": link.label,
        "client_decision": link.client_decision,
        "client_decision_notes": link.client_decision_notes,
        "decided_at": link.decided_at.isoformat() if link.decided_at else None,
        "expires_at": link.expires_at.isoformat(),
    }

    if link.portal_type == "quotation":
        quote = (
            await db.execute(
                select(Quotation)
                .options(selectinload(Quotation.lines))
                .where(Quotation.organisation_id == link.organisation_id, Quotation.id == link.entity_id)
            )
        ).scalar_one_or_none()
        if quote is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quotation unavailable.")
        cust = (
            await db.execute(
                select(CustomerAccount).where(
                    CustomerAccount.organisation_id == link.organisation_id,
                    CustomerAccount.id == quote.customer_id,
                )
            )
        ).scalar_one_or_none()
        payload["quotation"] = {
            "code": quote.code,
            "revision_number": quote.revision_number,
            "project_title": quote.project_title,
            "site_location": quote.site_location,
            "work_category": quote.work_category,
            "customer_name": cust.name if cust else link.label,
            "status": quote.status,
            "tax_mode": quote.tax_mode,
            "subtotal": str(quote.subtotal),
            "cgst_amount": str(quote.cgst_amount),
            "sgst_amount": str(quote.sgst_amount),
            "igst_amount": str(quote.igst_amount),
            "gst_amount": str(quote.gst_amount),
            "grand_total": str(quote.grand_total),
            "valid_until": (quote.created_at + timedelta(days=quote.validity_days)).date().isoformat(),
            "terms_and_conditions": quote.terms_text,
            "line_items": [
                {
                    "line_number": ln.line_order,
                    "description": ln.description,
                    "unit": ln.unit,
                    "quantity": str(ln.quantity),
                    "unit_rate": str(ln.unit_rate),
                    "line_total": str(ln.line_total),
                }
                for ln in quote.lines
            ],
        }
    else:
        proj = (
            await db.execute(
                select(Project)
                .options(selectinload(Project.milestones))
                .where(Project.organisation_id == link.organisation_id, Project.id == link.entity_id)
            )
        ).scalar_one_or_none()
        if proj is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project unavailable.")
        logs = (
            (
                await db.execute(
                    select(SiteDailyLog)
                    .where(
                        SiteDailyLog.organisation_id == link.organisation_id,
                        SiteDailyLog.project_id == proj.id,
                    )
                    .order_by(desc(SiteDailyLog.log_date))
                    .limit(12)
                )
            )
            .scalars()
            .all()
        )
        photo_doc_ids: list[uuid.UUID] = []
        for lg in logs:
            for ref in lg.photo_refs:
                try:
                    photo_doc_ids.append(uuid.UUID(str(ref)))
                except ValueError:
                    continue
        photos_meta: list[dict[str, str]] = []
        if photo_doc_ids:
            docs = (
                (
                    await db.execute(
                        select(ControlledDocument).where(
                            ControlledDocument.organisation_id == link.organisation_id,
                            ControlledDocument.id.in_(photo_doc_ids),
                        )
                    )
                )
                .scalars()
                .all()
            )
            photos_meta = [
                {"id": str(d.id), "title": d.title, "filename": d.original_filename or d.code}
                for d in docs
            ]
        payload["project"] = {
            "code": proj.code,
            "name": proj.name,
            "stage": proj.stage,
            "status": proj.status,
            "progress_pct": proj.progress_pct,
            "site_address": proj.site_address,
            "target_end_date": proj.target_end_date.isoformat() if proj.target_end_date else None,
            "milestones": [
                {
                    "code": m.code,
                    "title": m.title,
                    "status": m.status,
                    "due_date": m.due_date.isoformat() if m.due_date else None,
                }
                for m in proj.milestones
            ],
            "recent_logs": [
                {
                    "log_date": lg.log_date.isoformat(),
                    "progress_pct": lg.progress_pct,
                    "work_completed": lg.work_completed,
                    "photo_refs": lg.photo_refs,
                }
                for lg in logs
            ],
            "photos": photos_meta,
        }

    await db.commit()
    return payload


@router.get("/portal/{token}/photos/{doc_id}")
async def download_portal_photo(
    token: str,
    doc_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> Response:
    link = await _resolve_portal_link(db, token)
    if link.portal_type != "project":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not available.")
    logs = (
        (
            await db.execute(
                select(SiteDailyLog).where(
                    SiteDailyLog.organisation_id == link.organisation_id,
                    SiteDailyLog.project_id == link.entity_id,
                )
            )
        )
        .scalars()
        .all()
    )
    allowed_ids = {str(ref) for lg in logs for ref in lg.photo_refs}
    if str(doc_id) not in allowed_ids:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo unavailable.")
    doc = (
        await db.execute(
            select(ControlledDocument).where(
                ControlledDocument.organisation_id == link.organisation_id,
                ControlledDocument.id == doc_id,
            )
        )
    ).scalar_one_or_none()
    if doc is None or not doc.storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo unavailable.")
    raw = SharedPlatformService.read_controlled_file(settings=settings, storage_key=doc.storage_key)
    if raw is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo unavailable.")
    return Response(content=raw, media_type=doc.content_type or "image/jpeg")


@router.post("/portal/{token}/decision")
async def submit_client_portal_decision(
    request: Request,
    token: str,
    payload: PortalDecisionRequest,
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, object]:
    client_ip = extract_client_ip(request)
    allowed, retry_after = await enquiry_rate_limiter.check_and_record(
        [f"portal_decision:ip:{client_ip or 'unknown'}"],
        max_attempts=10,
        window_seconds=300,
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded.",
            headers={"Retry-After": str(retry_after)},
        )

    link = await _resolve_portal_link(db, token)
    if link.portal_type != "quotation":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Decisions are only valid on quotation portals.")
    if link.client_decision != "pending":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Decision already recorded ({link.client_decision}).")

    quote = (
        await db.execute(
            select(Quotation)
            .where(Quotation.organisation_id == link.organisation_id, Quotation.id == link.entity_id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if quote is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quotation not found.")

    now = datetime.now(UTC)
    link.client_decision = payload.decision
    link.client_decision_notes = payload.notes.strip() if payload.notes else None
    link.decided_at = now
    link.decided_ip = client_ip
    quote.status = "accepted" if payload.decision == "accepted" else "revised"

    await SharedPlatformService.create_notification(
        db,
        organisation_id=link.organisation_id,
        category="commercial",
        title=f"Client Portal {payload.decision.replace('_', ' ').title()}: {quote.code}",
        message=link.client_decision_notes or f"Client {link.label} marked {quote.code} as {quote.status}.",
        entity_type="quotation",
        entity_id=str(quote.id),
    )
    await AuditLogRepository.record_event(
        db,
        organisation_id=link.organisation_id,
        actor_type="system",
        actor_membership_id=None,
        action=f"portal.quotation.{payload.decision}",
        entity_type="quotation",
        entity_id=str(quote.id),
        metadata={"portal_link_id": str(link.id), "quote_code": quote.code},
    )
    await SharedPlatformService.emit_outbox_event(
        db,
        organisation_id=link.organisation_id,
        event_type=f"portal.quotation.{payload.decision}",
        aggregate_type="quotation",
        aggregate_id=str(quote.id),
        payload={"quote_code": quote.code, "decision": payload.decision},
    )
    await db.commit()
    return {"status": quote.status, "client_decision": link.client_decision, "decided_at": now.isoformat()}
