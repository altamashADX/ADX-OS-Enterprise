"""Secure one-time Owner Bootstrap service for the seeded ADG organisation."""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import and_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.security import (
    PasswordPolicyError,
    hash_password,
    validate_password_policy,
)
from app.db.seed.catalog import GLOBAL_PERMISSIONS, INITIAL_ORGANISATION
from app.db.session import set_db_tenant_context
from app.models.audit import AuditLog
from app.models.organisation import Organisation
from app.models.rbac import Role, UserRole
from app.models.user import OrganisationMembership, User
from app.repositories.audit_log import AuditLogRepository
from app.repositories.rbac import RbacRepository
from app.repositories.user import UserRepository

logger = logging.getLogger(__name__)

_EMAIL_ADAPTER = TypeAdapter(EmailStr)
_GOVERNANCE_PERMISSIONS: tuple[str, str] = (
    "administration.role.manage",
    "administration.membership.manage",
)
_EXPECTED_OWNER_PERMISSIONS: frozenset[str] = frozenset(
    seed.code for seed in GLOBAL_PERMISSIONS
)


class OwnerBootstrapError(Exception):
    """Base domain error for Owner Bootstrap failures."""

    def __init__(self, detail: str) -> None:
        super().__init__(detail)
        self.detail = detail


class BootstrapDisabledError(OwnerBootstrapError):
    """Raised when OWNER_BOOTSTRAP_ENABLED is not explicitly enabled."""


class BootstrapValidationError(OwnerBootstrapError):
    """Raised when operator-supplied bootstrap email, name, or password is invalid."""


class BootstrapPrerequisiteError(OwnerBootstrapError):
    """Raised when ADG organisation or complete OWNER_DIRECTOR role prerequisites fail."""


class BootstrapAlreadyCompletedError(OwnerBootstrapError):
    """Raised when bootstrap history or an existing Owner blocks repeated provisioning."""


class BootstrapConflictError(OwnerBootstrapError):
    """Raised when target user email already exists or collides on uniqueness constraints."""


@dataclass(frozen=True, slots=True)
class BootstrapReport:
    """Non-sensitive confirmation summary returned after successful Owner Bootstrap."""

    organisation_code: str
    organisation_id: uuid.UUID
    user_id: uuid.UUID
    membership_id: uuid.UUID
    role_code: str
    audit_log_id: uuid.UUID


class OwnerBootstrapService:
    """Performs atomic, row-locked initial Owner provisioning for ADG."""

    @staticmethod
    def _validate_inputs(
        *,
        email: str,
        full_name: str,
        password: str,
        settings: Settings,
    ) -> tuple[str, str, str]:
        raw_email = email.strip().lower()
        try:
            normalized_email = str(_EMAIL_ADAPTER.validate_python(raw_email)).lower()
        except ValidationError as exc:
            raise BootstrapValidationError("A valid email address is required.") from exc

        normalized_name = full_name.strip()
        if len(normalized_name) < 2 or len(normalized_name) > 160:
            raise BootstrapValidationError(
                "Full name must be between 2 and 160 characters."
            )

        try:
            validate_password_policy(password, min_length=settings.PASSWORD_MIN_LENGTH)
            password_hash = hash_password(password, enforce_policy=False)
        except PasswordPolicyError as exc:
            raise BootstrapValidationError(str(exc)) from exc

        return normalized_email, normalized_name, password_hash

    @staticmethod
    async def bootstrap_owner(
        db: AsyncSession,
        *,
        email: str,
        full_name: str,
        password: str,
        settings: Settings | None = None,
    ) -> BootstrapReport:
        """Provision the single initial verified ADG Owner atomically and once only."""
        cfg = settings or get_settings()
        if not cfg.OWNER_BOOTSTRAP_ENABLED:
            raise BootstrapDisabledError(
                "Owner bootstrap is disabled. Set OWNER_BOOTSTRAP_ENABLED=true for initial provisioning."
            )

        normalized_email, normalized_name, password_hash = (
            OwnerBootstrapService._validate_inputs(
                email=email,
                full_name=full_name,
                password=password,
                settings=cfg,
            )
        )

        try:
            org = (
                await db.execute(
                    select(Organisation)
                    .where(Organisation.code == INITIAL_ORGANISATION.code)
                    .with_for_update()
                    .execution_options(populate_existing=True)
                )
            ).scalar_one_or_none()
            if org is None or not org.is_active:
                raise BootstrapPrerequisiteError(
                    "Initial organisation 'ADG' is missing or inactive."
                )

            await set_db_tenant_context(db, org.id)

            # Permanent one-time seal: reject even if prior Owner memberships/roles were revoked
            existing_bootstrap_audit = (
                await db.execute(
                    select(AuditLog.id)
                    .where(
                        AuditLog.organisation_id == org.id,
                        AuditLog.action == "bootstrap.owner.provisioned",
                    )
                    .limit(1)
                )
            ).scalar_one_or_none()
            if existing_bootstrap_audit is not None:
                raise BootstrapAlreadyCompletedError(
                    "Initial owner bootstrap has already been completed for ADG."
                )

            owner_role = (
                await db.execute(
                    select(Role)
                    .where(
                        Role.organisation_id == org.id,
                        Role.code == "OWNER_DIRECTOR",
                    )
                    .execution_options(populate_existing=True)
                )
            ).scalar_one_or_none()
            if (
                owner_role is None
                or not owner_role.is_system
                or not owner_role.is_active
            ):
                raise BootstrapPrerequisiteError(
                    "System role 'OWNER_DIRECTOR' is missing or inactive in ADG."
                )

            granted_codes = await RbacRepository.get_role_permission_codes(
                db,
                organisation_id=org.id,
                role_id=owner_role.id,
            )
            missing_codes = _EXPECTED_OWNER_PERMISSIONS - granted_codes
            if missing_codes:
                raise BootstrapPrerequisiteError(
                    f"OWNER_DIRECTOR role is incomplete ({len(missing_codes)} expected permissions missing). Run foundation seeding first."
                )

            existing_owner_assignment = (
                await db.execute(
                    select(UserRole.id)
                    .join(
                        OrganisationMembership,
                        and_(
                            OrganisationMembership.organisation_id
                            == UserRole.organisation_id,
                            OrganisationMembership.id == UserRole.membership_id,
                        ),
                    )
                    .where(
                        UserRole.organisation_id == org.id,
                        UserRole.role_id == owner_role.id,
                        OrganisationMembership.status != "revoked",
                    )
                    .limit(1)
                )
            ).scalar_one_or_none()
            active_governance_holders = await RbacRepository.count_active_governance_holders(
                db,
                organisation_id=org.id,
                required_codes=_GOVERNANCE_PERMISSIONS,
            )
            if existing_owner_assignment is not None or active_governance_holders > 0:
                raise BootstrapAlreadyCompletedError(
                    "ADG already has an existing owner or active governance administrator."
                )

            existing_user = await UserRepository.get_by_email(db, normalized_email)
            if existing_user is not None:
                raise BootstrapConflictError(
                    "A global user with this email already exists."
                )

            now = datetime.now(timezone.utc)
            user = User(
                email=normalized_email,
                full_name=normalized_name,
                password_hash=password_hash,
                auth_provider="local",
                is_verified=True,
                is_active=True,
                token_version=1,
            )
            db.add(user)
            await db.flush()

            membership = OrganisationMembership(
                organisation_id=org.id,
                user_id=user.id,
                department_id=None,
                job_title="Owner / Director",
                status="active",
                joined_at=now,
            )
            db.add(membership)
            await db.flush()

            role_assignment = UserRole(
                organisation_id=org.id,
                membership_id=membership.id,
                role_id=owner_role.id,
                assigned_by_membership_id=None,
            )
            db.add(role_assignment)
            await db.flush()

            audit_entry = await AuditLogRepository.record_event(
                db,
                organisation_id=org.id,
                actor_type="system",
                actor_membership_id=None,
                action="bootstrap.owner.provisioned",
                entity_type="organisation_membership",
                entity_id=str(membership.id),
                metadata={
                    "organisation_code": org.code,
                    "user_id": str(user.id),
                    "role_code": owner_role.code,
                    "department_assigned": False,
                    "permission_count": len(granted_codes),
                },
            )
            await db.commit()

            logger.info(
                "owner_bootstrap_completed",
                extra={
                    "event": "owner_bootstrap_completed",
                    "organisation_code": org.code,
                    "user_id": str(user.id),
                    "membership_id": str(membership.id),
                    "audit_log_id": str(audit_entry.id),
                },
            )

            return BootstrapReport(
                organisation_code=org.code,
                organisation_id=org.id,
                user_id=user.id,
                membership_id=membership.id,
                role_code=owner_role.code,
                audit_log_id=audit_entry.id,
            )
        except IntegrityError as exc:
            await db.rollback()
            raise BootstrapConflictError(
                "Owner bootstrap conflicted with an existing database record."
            ) from exc
        except Exception:
            await db.rollback()
            raise
