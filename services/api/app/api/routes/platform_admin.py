"""Guarded Platform Super-Admin console endpoints for multi-tenant SaaS governance."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    _parse_request_id,
    enforce_csrf_for_cookie_auth,
    extract_client_ip,
    get_current_auth,
)
from app.core.config import Settings, get_settings
from app.db.session import get_db_session, set_db_tenant_context
from app.models.finance_workforce import ControlledDocument, FinanceLedgerEntry
from app.models.organisation import Organisation
from app.models.session import UserSession
from app.models.user import OrganisationMembership, User
from app.repositories.audit_log import AuditLogRepository
from app.services.org_provisioning import (
    OrganisationProvisioningError,
    provision_client_organisation,
)

router = APIRouter(prefix="/platform", tags=["platform-admin"])


class PlatformOrgCreateRequest(BaseModel):
    code: str = Field(min_length=2, max_length=24)
    name: str = Field(min_length=2, max_length=160)
    slug: str | None = Field(default=None, max_length=64)
    owner_email: EmailStr
    owner_full_name: str = Field(min_length=2, max_length=160)
    plan_tier: str = Field(default="enterprise", pattern="^(starter|growth|enterprise)$")
    max_seats: int = Field(default=25, ge=1, le=5000)


class PlatformOrgPlanUpdateRequest(BaseModel):
    plan_tier: str | None = Field(default=None, pattern="^(starter|growth|enterprise)$")
    max_seats: int | None = Field(default=None, ge=1, le=5000)
    max_storage_mb: int | None = Field(default=None, ge=100, le=1024000)
    is_active: bool | None = None


def _require_platform_admin(
    auth: Annotated[tuple[User, UserSession], Depends(get_current_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> tuple[User, UserSession]:
    user, session = auth
    allowlist = {e.strip().lower() for e in settings.PLATFORM_ADMIN_EMAILS if e.strip()}
    if not allowlist or user.email.strip().lower() not in allowlist:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Platform administrator privilege required (configure PLATFORM_ADMIN_EMAILS).",
        )
    return user, session


@router.get("/overview")
async def get_platform_overview(
    auth: Annotated[tuple[User, UserSession], Depends(_require_platform_admin)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, object]:
    _ = auth
    orgs = (await db.execute(select(Organisation).order_by(Organisation.created_at))).scalars().all()
    items: list[dict[str, object]] = []
    total_seats = 0
    total_storage_bytes = 0

    for org in orgs:
        await set_db_tenant_context(db, org.id)
        active_seats = int(
            (
                await db.execute(
                    select(func.count())
                    .select_from(OrganisationMembership)
                    .where(
                        OrganisationMembership.organisation_id == org.id,
                        OrganisationMembership.status.in_(["active", "invited"]),
                    )
                )
            ).scalar_one()
        )
        storage_bytes = int(
            (
                await db.execute(
                    select(func.coalesce(func.sum(ControlledDocument.size_bytes), 0)).where(
                        ControlledDocument.organisation_id == org.id
                    )
                )
            ).scalar_one()
        )
        invoices_count = int(
            (
                await db.execute(
                    select(func.count())
                    .select_from(FinanceLedgerEntry)
                    .where(FinanceLedgerEntry.organisation_id == org.id)
                )
            ).scalar_one()
        )
        total_seats += active_seats
        total_storage_bytes += storage_bytes
        settings_dict = dict(org.settings or {})
        items.append(
            {
                "id": str(org.id),
                "code": org.code,
                "name": org.name,
                "slug": org.slug,
                "is_active": org.is_active,
                "plan_tier": settings_dict.get("plan_tier") or settings_dict.get("tenant_tier") or "enterprise",
                "max_seats": int(settings_dict.get("max_seats", 25)),
                "max_storage_mb": int(settings_dict.get("max_storage_mb", 5120)),
                "active_seats": active_seats,
                "storage_mb": round(storage_bytes / (1024 * 1024), 2),
                "invoices_count": invoices_count,
                "created_at": org.created_at.isoformat(),
            }
        )

    return {
        "total_organisations": len(items),
        "total_seats": total_seats,
        "total_storage_mb": round(total_storage_bytes / (1024 * 1024), 2),
        "organisations": items,
    }


@router.post(
    "/organisations",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_tenant_organisation(
    payload: PlatformOrgCreateRequest,
    auth: Annotated[tuple[User, UserSession], Depends(_require_platform_admin)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    _ = auth
    try:
        res = await provision_client_organisation(
            db,
            org_code=payload.code,
            org_name=payload.name,
            org_slug=payload.slug,
            owner_email=str(payload.owner_email),
            owner_full_name=payload.owner_full_name,
            settings=settings,
            initialize_starter=True,
        )
    except OrganisationProvisioningError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    org = (await db.execute(select(Organisation).where(Organisation.id == res.organisation_id))).scalar_one()
    org.settings = {**(org.settings or {}), "plan_tier": payload.plan_tier, "max_seats": payload.max_seats}
    await db.commit()

    return {
        "organisation_id": str(res.organisation_id),
        "organisation_code": res.organisation_code,
        "organisation_slug": res.organisation_slug,
        "activation_path": res.activation_path,
        "email_dispatched": res.email_dispatched,
        "expires_at": res.expires_at.isoformat(),
    }


@router.patch(
    "/organisations/{org_id}/plan",
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def update_tenant_plan(
    request: Request,
    org_id: uuid.UUID,
    payload: PlatformOrgPlanUpdateRequest,
    auth: Annotated[tuple[User, UserSession], Depends(_require_platform_admin)],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, object]:
    user, _ = auth
    org = (await db.execute(select(Organisation).where(Organisation.id == org_id))).scalar_one_or_none()
    if org is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organisation not found.")

    await set_db_tenant_context(db, org.id)
    next_settings = dict(org.settings or {})
    if payload.plan_tier is not None:
        next_settings["plan_tier"] = payload.plan_tier
    if payload.max_seats is not None:
        next_settings["max_seats"] = payload.max_seats
    if payload.max_storage_mb is not None:
        next_settings["max_storage_mb"] = payload.max_storage_mb
    org.settings = next_settings
    if payload.is_active is not None:
        org.is_active = payload.is_active

    await AuditLogRepository.record_event(
        db,
        organisation_id=org.id,
        actor_type="system",
        actor_membership_id=None,
        action="platform.organisation.plan_updated",
        entity_type="organisation",
        entity_id=str(org.id),
        request_id=_parse_request_id(request),
        ip_address=extract_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
        metadata={"updated_by": user.email, "is_active": org.is_active, "plan_tier": next_settings.get("plan_tier")},
    )
    await db.commit()
    return {
        "id": str(org.id),
        "code": org.code,
        "is_active": org.is_active,
        "plan_tier": next_settings.get("plan_tier", "enterprise"),
        "max_seats": next_settings.get("max_seats", 25),
        "max_storage_mb": next_settings.get("max_storage_mb", 5120),
    }
