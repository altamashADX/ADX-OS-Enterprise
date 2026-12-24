"""Organisation-scoped RBAC authorization evaluation and isolated denial auditing."""

from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import Iterable
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_session_factory, set_db_tenant_context
from app.repositories.audit_log import AuditLogRepository
from app.repositories.rbac import RbacRepository
from app.services.membership import CurrentPrincipal

logger = logging.getLogger(__name__)


class AuthorizationDeniedError(Exception):
    """Raised when an authenticated principal lacks required organisation permissions."""

    def __init__(
        self,
        *,
        required_permissions: tuple[str, ...],
        match_all: bool,
        granted_roles: tuple[str, ...],
        detail: str = "Insufficient permissions.",
    ) -> None:
        super().__init__(detail)
        self.required_permissions = required_permissions
        self.match_all = match_all
        self.granted_roles = granted_roles
        self.detail = detail


@dataclass(frozen=True, slots=True)
class AuthorizedPrincipal:
    """Immutable tenant-verified principal enriched with live RBAC roles and permissions."""

    principal: CurrentPrincipal
    roles: tuple[str, ...]
    permissions: frozenset[str]

    def has_permission(self, permission_code: str) -> bool:
        return permission_code in self.permissions

    def has_all_permissions(self, permission_codes: Iterable[str]) -> bool:
        return all(code in self.permissions for code in permission_codes)

    def has_any_permission(self, permission_codes: Iterable[str]) -> bool:
        return any(code in self.permissions for code in permission_codes)


class RbacService:
    """Resolves live RBAC permissions and enforces authorization without role bypasses."""

    @staticmethod
    async def resolve_authorized_principal(
        db: AsyncSession,
        *,
        principal: CurrentPrincipal,
    ) -> AuthorizedPrincipal:
        roles, permissions = await RbacRepository.get_effective_roles_and_permissions(
            db,
            organisation_id=principal.organisation.id,
            membership_id=principal.membership.id,
        )
        return AuthorizedPrincipal(
            principal=principal,
            roles=roles,
            permissions=permissions,
        )

    @staticmethod
    async def authorize(
        db: AsyncSession,
        *,
        principal: CurrentPrincipal,
        required_permissions: tuple[str, ...],
        match_all: bool = True,
    ) -> AuthorizedPrincipal:
        authorized = await RbacService.resolve_authorized_principal(
            db,
            principal=principal,
        )
        allowed = (
            authorized.has_all_permissions(required_permissions)
            if match_all
            else authorized.has_any_permission(required_permissions)
        )
        if not allowed:
            raise AuthorizationDeniedError(
                required_permissions=required_permissions,
                match_all=match_all,
                granted_roles=authorized.roles,
            )
        return authorized

    @staticmethod
    async def record_permission_denied_audit(
        *,
        principal: CurrentPrincipal,
        required_permissions: tuple[str, ...],
        match_all: bool,
        granted_roles: tuple[str, ...],
        method: str,
        path: str,
        request_id: uuid.UUID | None,
        ip_address: str | None,
        user_agent: str | None,
    ) -> None:
        """Persist a permission-denial audit event inside a fully isolated transaction.

        Never uses or commits the caller's request-scoped AsyncSession. If session
        acquisition, audit persistence, commit, rollback, or cleanup fails, logs a
        structured non-sensitive error so the caller still returns 403 Forbidden
        without leaking internal errors. Cancellation errors are preserved.
        """
        try:
            session_factory = get_session_factory()
            async with session_factory() as audit_db:
                try:
                    await set_db_tenant_context(audit_db, principal.organisation.id)
                    await AuditLogRepository.record_event(
                        audit_db,
                        organisation_id=principal.organisation.id,
                        actor_type="user",
                        actor_membership_id=principal.membership.id,
                        action="rbac.permission.denied",
                        entity_type="endpoint",
                        entity_id=path[:64],
                        request_id=request_id,
                        ip_address=ip_address,
                        user_agent=user_agent[:512] if user_agent else None,
                        metadata={
                            "method": method,
                            "path": path,
                            "required_permissions": list(required_permissions),
                            "match_all": match_all,
                            "granted_roles": list(granted_roles),
                        },
                    )
                    await audit_db.commit()
                except asyncio.CancelledError:
                    raise
                except Exception:
                    try:
                        await audit_db.rollback()
                    except asyncio.CancelledError:
                        raise
                    except Exception:
                        pass
                    raise
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.error(
                "rbac_permission_denial_audit_failed",
                extra={
                    "event": "rbac_permission_denial_audit_failed",
                    "organisation_id": str(principal.organisation.id),
                    "membership_id": str(principal.membership.id),
                    "method": method,
                    "path": path,
                    "required_permissions": list(required_permissions),
                    "error_type": type(exc).__name__,
                },
            )
