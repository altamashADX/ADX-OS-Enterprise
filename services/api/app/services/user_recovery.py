"""Secure user invite provisioning, password reset tokens, and authenticated password change."""

from __future__ import annotations

import hashlib
import logging
import secrets
import smtplib
import uuid
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.security import (
    PasswordPolicyError,
    hash_password,
    validate_password_policy,
    verify_password,
)
from app.db.session import set_db_tenant_context
from app.models.finance_workforce import EmployeeProfile
from app.models.organisation import Department
from app.models.platform_security import UserActionToken
from app.models.rbac import Role, UserRole
from app.models.session import UserSession
from app.models.user import OrganisationMembership, User
from app.repositories.audit_log import AuditLogRepository
from app.repositories.rbac import RbacRepository
from app.services.rbac import AuthorizedPrincipal
from app.services.rbac_governance import (
    AuditRequestContext,
    GovernanceConflictError,
    GovernanceNotFoundError,
    GovernancePermissionDeniedError,
    GovernanceValidationError,
    RbacGovernanceService,
)
from app.services.shared_platform import SharedPlatformService, next_entity_code

logger = logging.getLogger("app.security")
_EMAIL_ADAPTER = TypeAdapter(EmailStr)


def hash_action_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _send_token_email_sync(
    *,
    settings: Settings,
    recipient_email: str,
    subject: str,
    body_text: str,
) -> bool:
    if not settings.SMTP_HOST:
        return False
    sender = (
        settings.ENQUIRY_NOTIFICATION_FROM
        or settings.SMTP_USERNAME
        or "noreply@adxverse.com"
    ).strip()
    msg = EmailMessage()
    msg["Subject"] = subject.replace("\r", " ").replace("\n", " ").strip()
    msg["From"] = sender
    msg["To"] = recipient_email
    msg.set_content(body_text)
    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as client:
        if settings.SMTP_USE_TLS:
            client.starttls()
        if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
            client.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
        client.send_message(msg)
    return True


class UserRecoveryService:
    """Handles admin staff onboarding invites, forgot/reset password, and password rotation."""

    @staticmethod
    async def invite_member(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        email: str,
        full_name: str,
        role_id: uuid.UUID,
        department_id: uuid.UUID | None,
        job_title: str | None,
        audit_ctx: AuditRequestContext,
        settings: Settings,
        create_employee_profile: bool = True,
        employment_type: str = "full_time",
        shift_name: str = "General Shift (09:30-18:30)",
    ) -> dict[str, object]:
        actor = await RbacGovernanceService._lock_and_revalidate_actor(
            db,
            authorized=authorized,
            required_permission="administration.membership.manage",
            audit_ctx=audit_ctx,
        )
        org = actor.principal.organisation
        actor_id = actor.principal.membership.id
        await set_db_tenant_context(db, org.id)

        try:
            normalized_email = str(_EMAIL_ADAPTER.validate_python(email.strip().lower())).lower()
        except ValidationError as exc:
            raise GovernanceValidationError("A valid email address is required.") from exc

        cleaned_name = full_name.strip()
        if len(cleaned_name) < 2 or len(cleaned_name) > 160:
            raise GovernanceValidationError("Full name must be between 2 and 160 characters.")

        role = (
            await db.execute(
                select(Role).where(Role.organisation_id == org.id, Role.id == role_id)
            )
        ).scalar_one_or_none()
        if role is None or not role.is_active:
            raise GovernanceNotFoundError("Selected role not found or inactive in this organisation.")

        role_perms = await RbacRepository.get_role_permission_codes(
            db, organisation_id=org.id, role_id=role.id
        )
        missing = role_perms - set(actor.permissions)
        if missing:
            raise GovernancePermissionDeniedError(
                "Cannot assign a role containing permissions you do not hold."
            )

        dept_name: str | None = None
        if department_id is not None:
            dept = (
                await db.execute(
                    select(Department).where(
                        Department.organisation_id == org.id,
                        Department.id == department_id,
                    )
                )
            ).scalar_one_or_none()
            if dept is None or not dept.is_active:
                raise GovernanceNotFoundError("Selected department does not exist or is inactive in this organisation.")
            dept_name = dept.name

        user = (
            await db.execute(select(User).where(User.email == normalized_email))
        ).scalar_one_or_none()
        if user is None:
            user = User(
                email=normalized_email,
                full_name=cleaned_name,
                password_hash=None,
                auth_provider="local",
                is_verified=False,
                is_active=True,
                token_version=1,
            )
            db.add(user)
            await db.flush()

        existing_membership = (
            await db.execute(
                select(OrganisationMembership).where(
                    OrganisationMembership.organisation_id == org.id,
                    OrganisationMembership.user_id == user.id,
                )
            )
        ).scalar_one_or_none()
        if existing_membership is not None:
            raise GovernanceConflictError(
                "This user already has a membership record in the active organisation."
            )

        now = datetime.now(UTC)
        membership = OrganisationMembership(
            organisation_id=org.id,
            user_id=user.id,
            department_id=department_id,
            status="invited",
            job_title=job_title.strip()[:120] if job_title else None,
            invited_at=now,
        )
        db.add(membership)
        await db.flush()

        db.add(
            UserRole(
                organisation_id=org.id,
                membership_id=membership.id,
                role_id=role.id,
                assigned_by_membership_id=actor_id,
            )
        )

        employee_code: str | None = None
        if create_employee_profile:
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
                    employee_code=employee_code,
                    full_name=cleaned_name,
                    designation=(job_title.strip() if job_title and job_title.strip() else role.name)[:120],
                    employment_type=employment_type,
                    department_id=department_id,
                    shift_name=shift_name.strip()[:80] if shift_name and shift_name.strip() else "General Shift (09:30-18:30)",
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
            created_by_membership_id=actor_id,
        )
        db.add(token_rec)

        await AuditLogRepository.record_event(
            db,
            organisation_id=org.id,
            actor_type="user",
            actor_membership_id=actor_id,
            action="admin.membership.invited",
            entity_type="organisation_membership",
            entity_id=str(membership.id),
            request_id=audit_ctx.request_id,
            ip_address=audit_ctx.ip_address,
            user_agent=audit_ctx.user_agent,
            metadata={
                "role_code": role.code,
                "department_id": str(department_id) if department_id else None,
                "employee_code": employee_code,
                "expires_hours": 48,
            },
        )
        await SharedPlatformService.emit_outbox_event(
            db,
            organisation_id=org.id,
            event_type="admin.membership.invited",
            aggregate_type="organisation_membership",
            aggregate_id=str(membership.id),
            payload={
                "role_code": role.code,
                "department_id": str(department_id) if department_id else None,
                "employee_code": employee_code,
            },
        )
        await db.commit()

        activation_path = f"/os/reset-password?token={raw_token}&mode=invite"
        email_dispatched = False
        try:
            email_dispatched = _send_token_email_sync(
                settings=settings,
                recipient_email=normalized_email,
                subject=f"[{org.code}] ADX OS Account Activation Invite",
                body_text=(
                    f"Hello {user.full_name},\n\n"
                    f"You have been invited to ADX OS for {org.name} with role {role.name}.\n"
                    f"Open this single-use link (valid for 48 hours) to set your password and activate access:\n"
                    f"{activation_path}\n"
                ),
            )
        except Exception:
            logger.warning("invite.email_dispatch_failed", extra={"event": "invite.email_dispatch_failed"})

        return {
            "membership_id": membership.id,
            "user_id": user.id,
            "email": normalized_email,
            "full_name": user.full_name,
            "role_code": role.code,
            "department_name": dept_name,
            "employee_code": employee_code,
            "status": membership.status,
            "activation_path": activation_path,
            "expires_at": token_rec.expires_at,
            "email_dispatched": email_dispatched,
        }

    @staticmethod
    async def request_password_reset(
        db: AsyncSession,
        *,
        email: str,
        settings: Settings,
        ip_address: str | None = None,
    ) -> dict[str, object]:
        normalized = email.strip().lower()
        user = (await db.execute(select(User).where(User.email == normalized))).scalar_one_or_none()
        if user is None or not user.is_active or user.auth_provider != "local":
            return {"dispatched": False, "recovery_path": None}

        now = datetime.now(UTC)
        # Expire previous unused password_reset tokens for this user cleanly
        await db.execute(
            update(UserActionToken)
            .where(
                UserActionToken.user_id == user.id,
                UserActionToken.purpose == "password_reset",
                UserActionToken.used_at.is_(None),
            )
            .values(used_at=now)
        )

        raw_token = secrets.token_urlsafe(36)
        token_rec = UserActionToken(
            user_id=user.id,
            organisation_id=None,
            purpose="password_reset",
            token_hash=hash_action_token(raw_token),
            expires_at=now + timedelta(minutes=30),
        )
        db.add(token_rec)
        await db.commit()

        recovery_path = f"/os/reset-password?token={raw_token}&mode=reset"
        dispatched = False
        try:
            dispatched = _send_token_email_sync(
                settings=settings,
                recipient_email=normalized,
                subject="[ADX OS] Password Reset Request",
                body_text=(
                    f"Hello {user.full_name},\n\n"
                    f"A password reset was requested for your ADX OS account.\n"
                    f"Use this single-use link (expires in 30 minutes):\n{recovery_path}\n"
                ),
            )
        except Exception:
            logger.warning("reset.email_dispatch_failed", extra={"event": "reset.email_dispatch_failed"})

        # Only expose recovery_path in non-production environments when SMTP isn't configured
        exposed_path = (
            recovery_path
            if (settings.ENVIRONMENT == "development" and not dispatched)
            else None
        )
        return {"dispatched": dispatched, "recovery_path": exposed_path}

    @staticmethod
    async def admin_issue_reset_token(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        membership_id: uuid.UUID,
        audit_ctx: AuditRequestContext,
        settings: Settings,
    ) -> dict[str, object]:
        org_id = authorized.principal.organisation.id
        actor_id = authorized.principal.membership.id
        await set_db_tenant_context(db, org_id)

        membership = (
            await db.execute(
                select(OrganisationMembership).where(
                    OrganisationMembership.organisation_id == org_id,
                    OrganisationMembership.id == membership_id,
                )
            )
        ).scalar_one_or_none()
        if membership is None:
            raise GovernanceNotFoundError("Membership not found in active organisation.")

        user = (await db.execute(select(User).where(User.id == membership.user_id))).scalar_one()
        now = datetime.now(UTC)
        raw_token = secrets.token_urlsafe(36)
        purpose = "invite" if membership.status == "invited" else "password_reset"
        token_rec = UserActionToken(
            user_id=user.id,
            organisation_id=org_id,
            purpose=purpose,
            token_hash=hash_action_token(raw_token),
            expires_at=now + timedelta(hours=24),
            created_by_membership_id=actor_id,
        )
        db.add(token_rec)
        await AuditLogRepository.record_event(
            db,
            organisation_id=org_id,
            actor_type="user",
            actor_membership_id=actor_id,
            action="admin.membership.reset_link_issued",
            entity_type="organisation_membership",
            entity_id=str(membership.id),
            request_id=audit_ctx.request_id,
            ip_address=audit_ctx.ip_address,
            user_agent=audit_ctx.user_agent,
            metadata={"purpose": purpose},
        )
        await db.commit()
        recovery_path = f"/os/reset-password?token={raw_token}&mode={ 'invite' if purpose == 'invite' else 'reset' }"
        return {
            "membership_id": membership.id,
            "email": user.email,
            "recovery_path": recovery_path,
            "expires_at": token_rec.expires_at,
        }

    @staticmethod
    async def consume_token_and_set_password(
        db: AsyncSession,
        *,
        raw_token: str,
        new_password: str,
        settings: Settings,
    ) -> None:
        cleaned_token = raw_token.strip()
        if len(cleaned_token) < 20:
            raise GovernanceValidationError("Invalid or expired recovery token.")

        try:
            validate_password_policy(new_password, min_length=settings.PASSWORD_MIN_LENGTH)
        except PasswordPolicyError as exc:
            raise GovernanceValidationError(str(exc)) from exc

        token_hash = hash_action_token(cleaned_token)
        rec = (
            await db.execute(
                select(UserActionToken)
                .where(UserActionToken.token_hash == token_hash)
                .with_for_update()
            )
        ).scalar_one_or_none()
        now = datetime.now(UTC)
        if rec is None or rec.used_at is not None or rec.expires_at <= now:
            raise GovernanceValidationError("Invalid, already used, or expired recovery token.")

        user = (
            await db.execute(select(User).where(User.id == rec.user_id).with_for_update())
        ).scalar_one_or_none()
        if user is None or not user.is_active:
            raise GovernanceValidationError("Account is unavailable for password recovery.")

        user.password_hash = hash_password(new_password, enforce_policy=False)
        user.is_verified = True
        user.token_version += 1
        rec.used_at = now

        # Revoke all existing sessions cleanly on credential reset
        await db.execute(
            update(UserSession)
            .where(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )

        # Activate pending invited membership if present for the token's organisation
        if rec.organisation_id is not None:
            await set_db_tenant_context(db, rec.organisation_id)
            membership = (
                await db.execute(
                    select(OrganisationMembership)
                    .where(
                        OrganisationMembership.organisation_id == rec.organisation_id,
                        OrganisationMembership.user_id == user.id,
                    )
                    .with_for_update()
                )
            ).scalar_one_or_none()
            if membership is not None and membership.status == "invited":
                membership.status = "active"
                membership.joined_at = membership.joined_at or now
            if membership is not None:
                await AuditLogRepository.record_event(
                    db,
                    organisation_id=rec.organisation_id,
                    actor_type="user",
                    actor_membership_id=membership.id,
                    action=f"auth.{rec.purpose}.completed",
                    entity_type="user",
                    entity_id=str(user.id),
                    metadata={"purpose": rec.purpose},
                )

        await db.commit()

    @staticmethod
    async def change_password_authenticated(
        db: AsyncSession,
        *,
        user: User,
        current_session: UserSession,
        current_password: str,
        new_password: str,
        settings: Settings,
    ) -> int:
        if not user.password_hash or not verify_password(current_password, user.password_hash):
            raise GovernanceValidationError("Current password is incorrect.")
        try:
            validate_password_policy(new_password, min_length=settings.PASSWORD_MIN_LENGTH)
        except PasswordPolicyError as exc:
            raise GovernanceValidationError(str(exc)) from exc

        now = datetime.now(UTC)
        user.password_hash = hash_password(new_password, enforce_policy=False)
        user.token_version += 1

        # Revoke all active sessions so existing cookies and refresh tokens cannot be reused
        res = await db.execute(
            update(UserSession)
            .where(
                UserSession.user_id == user.id,
                UserSession.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
        await db.commit()
        return int(res.rowcount or 0)
