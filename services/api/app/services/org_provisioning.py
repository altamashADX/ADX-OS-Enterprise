"""Multi-tenant SaaS organisation provisioning service for ADX OS."""

from __future__ import annotations

import asyncio
import logging
import re
import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.seed.foundation import (
    EntitySeedCounts,
    _ensure_departments,
    _ensure_global_permissions,
    _ensure_owner_role_permissions,
    _ensure_roles,
)
from app.db.session import set_db_tenant_context
from app.models.finance_workforce import EmployeeProfile
from app.models.organisation import Organisation
from app.models.platform_security import UserActionToken
from app.models.rbac import UserRole
from app.models.user import OrganisationMembership, User
from app.repositories.audit_log import AuditLogRepository
from app.services.shared_platform import initialize_adg_starter_workspace, next_entity_code
from app.services.user_recovery import _build_full_action_url, _send_token_email_sync, hash_action_token

logger = logging.getLogger("app.provisioning")
_EMAIL_ADAPTER = TypeAdapter(EmailStr)
_ORG_CODE_RE = re.compile(r"^[A-Z0-9_]{2,24}$")
_ORG_SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$")


class OrganisationProvisioningError(Exception):
    """Base exception for multi-tenant organisation provisioning failures."""


@dataclass(frozen=True, slots=True)
class OrganisationProvisionResult:
    organisation_id: uuid.UUID
    organisation_code: str
    organisation_slug: str
    owner_user_id: uuid.UUID
    owner_membership_id: uuid.UUID
    employee_code: str
    activation_path: str
    expires_at: datetime
    email_dispatched: bool
    departments_created: int
    roles_created: int
    permissions_mapped: int


async def provision_client_organisation(
    db: AsyncSession,
    *,
    org_code: str,
    org_name: str,
    org_slug: str | None = None,
    owner_email: str,
    owner_full_name: str,
    settings: Settings,
    initialize_starter: bool = True,
) -> OrganisationProvisionResult:
    """Atomically provision a new isolated tenant organisation and its initial Owner invite."""
    cleaned_code = org_code.strip().upper()
    if not _ORG_CODE_RE.match(cleaned_code):
        raise OrganisationProvisioningError(
            "Organisation code must be 2-24 uppercase letters, digits, or underscores."
        )

    cleaned_name = org_name.strip()
    if len(cleaned_name) < 2 or len(cleaned_name) > 160:
        raise OrganisationProvisioningError(
            "Organisation name must be between 2 and 160 characters."
        )

    derived_slug = (org_slug or cleaned_code.lower().replace("_", "-")).strip().lower()
    if not _ORG_SLUG_RE.match(derived_slug):
        raise OrganisationProvisioningError(
            "Organisation slug must be 3-64 lowercase alphanumeric or hyphen characters."
        )

    try:
        normalized_email = str(_EMAIL_ADAPTER.validate_python(owner_email.strip().lower())).lower()
    except ValidationError as exc:
        raise OrganisationProvisioningError("Valid owner email address is required.") from exc

    cleaned_owner_name = owner_full_name.strip()
    if len(cleaned_owner_name) < 2 or len(cleaned_owner_name) > 160:
        raise OrganisationProvisioningError(
            "Owner full name must be between 2 and 160 characters."
        )

    existing_org = (
        await db.execute(
            select(Organisation).where(
                (Organisation.code == cleaned_code) | (Organisation.slug == derived_slug)
            )
        )
    ).scalar_one_or_none()
    if existing_org is not None:
        raise OrganisationProvisioningError(
            f"Organisation code '{cleaned_code}' or slug '{derived_slug}' already exists."
        )

    org = Organisation(
        code=cleaned_code,
        name=cleaned_name,
        slug=derived_slug,
        is_active=True,
        settings={"tenant_tier": "enterprise", "provisioned_via": "cli"},
    )
    db.add(org)
    await db.flush()

    await set_db_tenant_context(db, org.id)
    created = EntitySeedCounts(organisations=1)
    skipped = EntitySeedCounts()
    await _ensure_departments(db, org, created, skipped)
    roles_by_code = await _ensure_roles(db, org, created, skipped)
    permissions = await _ensure_global_permissions(db, created, skipped)
    owner_role = roles_by_code["OWNER_DIRECTOR"]
    await _ensure_owner_role_permissions(db, org, owner_role, permissions, created, skipped)

    user = (
        await db.execute(select(User).where(User.email == normalized_email))
    ).scalar_one_or_none()
    if user is None:
        user = User(
            email=normalized_email,
            full_name=cleaned_owner_name,
            password_hash=None,
            auth_provider="local",
            is_verified=False,
            is_active=True,
            token_version=1,
        )
        db.add(user)
        await db.flush()

    now = datetime.now(UTC)
    membership = OrganisationMembership(
        organisation_id=org.id,
        user_id=user.id,
        department_id=None,
        status="invited",
        job_title="Owner / Managing Director",
        invited_at=now,
    )
    db.add(membership)
    await db.flush()

    db.add(
        UserRole(
            organisation_id=org.id,
            membership_id=membership.id,
            role_id=owner_role.id,
            assigned_by_membership_id=None,
        )
    )

    employee_code = await next_entity_code(
        db,
        model=EmployeeProfile,
        code_col=EmployeeProfile.employee_code,
        org_id=org.id,
        prefix="EMP",
    )
    db.add(
        EmployeeProfile(
            organisation_id=org.id,
            membership_id=membership.id,
            employee_code=employee_code,
            full_name=user.full_name,
            designation="Owner / Managing Director",
            employment_type="full_time",
            department_id=None,
            shift_name="General Shift (09:30-18:30)",
            is_active=True,
        )
    )

    raw_token = secrets.token_urlsafe(36)
    token_rec = UserActionToken(
        user_id=user.id,
        organisation_id=org.id,
        purpose="invite",
        token_hash=hash_action_token(raw_token),
        expires_at=now + timedelta(hours=48),
        created_by_membership_id=None,
    )
    db.add(token_rec)

    await AuditLogRepository.record_event(
        db,
        organisation_id=org.id,
        actor_type="system",
        actor_membership_id=None,
        action="platform.organisation.provisioned",
        entity_type="organisation",
        entity_id=str(org.id),
        metadata={
            "organisation_code": org.code,
            "departments_created": created.departments,
            "roles_created": created.roles,
            "permissions_mapped": created.role_permissions,
            "owner_employee_code": employee_code,
        },
    )

    if initialize_starter:
        await initialize_adg_starter_workspace(
            db,
            organisation_id=org.id,
            actor_membership_id=membership.id,
        )
    else:
        await db.commit()

    activation_path = f"/os/reset-password?token={raw_token}&mode=invite"
    activation_url = _build_full_action_url(settings, activation_path)
    email_dispatched = False
    try:
        email_dispatched = await asyncio.to_thread(
            _send_token_email_sync,
            settings=settings,
            recipient_email=normalized_email,
            subject=f"[{org.code}] ADX OS Tenant Provisioned — Owner Activation",
            body_text=(
                f"Hello {user.full_name},\n\n"
                f"Your ADX OS tenant '{org.name}' ({org.code}) has been provisioned.\n"
                f"Activate your Owner/Director account within 48 hours:\n{activation_url}\n"
            ),
        )
    except Exception:
        logger.warning(
            "org_provision.email_dispatch_failed",
            extra={"event": "org_provision.email_dispatch_failed"},
        )

    return OrganisationProvisionResult(
        organisation_id=org.id,
        organisation_code=org.code,
        organisation_slug=org.slug,
        owner_user_id=user.id,
        owner_membership_id=membership.id,
        employee_code=employee_code,
        activation_path=activation_path,
        expires_at=token_rec.expires_at,
        email_dispatched=email_dispatched,
        departments_created=created.departments,
        roles_created=created.roles,
        permissions_mapped=created.role_permissions,
    )
