"""Organisation-scoped RBAC and membership governance service."""

from __future__ import annotations

import re
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.organisation import Department, Organisation
from app.models.rbac import Permission, Role
from app.models.session import UserSession
from app.models.user import OrganisationMembership, User
from app.repositories.audit_log import AuditLogRepository
from app.repositories.membership import MembershipRepository
from app.repositories.rbac import RbacRepository
from app.schemas.admin import (
    AssignRoleRequest,
    DepartmentCreateRequest,
    MembershipAdminResponse,
    MembershipAllocationUpdateRequest,
    MembershipRoleAssignmentResponse,
    MembershipRoleRemovalResponse,
    MembershipStatusUpdateRequest,
    MemberUserSummary,
    PermissionCatalogItem,
    RoleCreateRequest,
    RolePermissionsUpdateRequest,
    RoleResponse,
    RoleSummaryItem,
    RoleUpdateRequest,
)
from app.schemas.auth import DepartmentSummary
from app.services.membership import CurrentPrincipal
from app.services.rbac import AuthorizedPrincipal, RbacService

_GOVERNANCE_PERMISSIONS: tuple[str, str] = (
    "administration.role.manage",
    "administration.membership.manage",
)
_ROLE_CODE_PATTERN = re.compile(r"^[A-Z0-9_]{2,64}$")
_ALLOWED_STATUS_TRANSITIONS: frozenset[tuple[str, str]] = frozenset(
    {
        ("invited", "active"),
        ("invited", "revoked"),
        ("active", "suspended"),
        ("active", "revoked"),
        ("suspended", "active"),
        ("suspended", "revoked"),
    }
)


class GovernanceError(Exception):
    """Base domain exception for RBAC governance operations."""

    def __init__(self, detail: str) -> None:
        super().__init__(detail)
        self.detail = detail


class GovernanceValidationError(GovernanceError):
    """Raised for invalid governance input (400)."""


class GovernanceReauthRequiredError(GovernanceError):
    """Raised when post-lock actor revalidation detects inactive/unverified/revoked auth (401)."""


class GovernancePermissionDeniedError(GovernanceError):
    """Raised when privilege escalation or post-lock authorization fails (403)."""


class GovernanceNotFoundError(GovernanceError):
    """Raised when target record does not exist in the active organisation (404)."""


class GovernanceConflictError(GovernanceError):
    """Raised for conflicts, lifecycle violations, or last-governance-holder invariants (409)."""


@dataclass(frozen=True, slots=True)
class AuditRequestContext:
    """Sanitized HTTP request metadata passed into governance audit events."""

    method: str
    path: str
    request_id: uuid.UUID | None
    ip_address: str | None
    user_agent: str | None


def _to_role_response(role: Role, permission_codes: Sequence[str]) -> RoleResponse:
    return RoleResponse(
        id=role.id,
        organisation_id=role.organisation_id,
        code=role.code,
        name=role.name,
        description=role.description,
        is_system=role.is_system,
        is_active=role.is_active,
        permissions=sorted(set(permission_codes)),
        created_at=role.created_at,
        updated_at=role.updated_at,
    )


def _to_membership_admin_response(
    membership: OrganisationMembership,
) -> MembershipAdminResponse:
    dept = membership.department
    roles = sorted(
        (
            RoleSummaryItem(
                id=assignment.role.id,
                code=assignment.role.code,
                name=assignment.role.name,
                is_system=assignment.role.is_system,
                is_active=assignment.role.is_active,
            )
            for assignment in membership.role_assignments
            if assignment.role is not None
        ),
        key=lambda item: (not item.is_system, item.code),
    )
    return MembershipAdminResponse(
        id=membership.id,
        organisation_id=membership.organisation_id,
        status=membership.status,
        job_title=membership.job_title,
        invited_at=membership.invited_at,
        joined_at=membership.joined_at,
        suspended_at=membership.suspended_at,
        revoked_at=membership.revoked_at,
        created_at=membership.created_at,
        updated_at=membership.updated_at,
        user=MemberUserSummary(
            id=membership.user.id,
            email=membership.user.email,
            full_name=membership.user.full_name,
            is_active=membership.user.is_active,
            is_verified=membership.user.is_verified,
        ),
        department=(
            DepartmentSummary(
                id=dept.id,
                code=dept.code,
                name=dept.name,
                is_active=dept.is_active,
            )
            if dept is not None
            else None
        ),
        roles=roles,
    )


class RbacGovernanceService:
    """Implements strictly tenant-scoped, row-locked RBAC and membership governance."""

    @staticmethod
    async def _lock_and_revalidate_actor(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        required_permission: str,
        audit_ctx: AuditRequestContext,
    ) -> AuthorizedPrincipal:
        """Steps 1-6: Capture actor UUIDs, lock org row, reload & revalidate live state."""
        user_id = authorized.principal.user.id
        session_id = authorized.principal.session.id
        organisation_id = authorized.principal.organisation.id
        membership_id = authorized.principal.membership.id

        organisation = await RbacRepository.lock_organisation_for_update(
            db,
            organisation_id=organisation_id,
        )
        if organisation is None or not organisation.is_active:
            raise GovernancePermissionDeniedError("Organisation access denied.")

        user, user_session, membership = await RbacRepository.reload_actor_records(
            db,
            organisation_id=organisation.id,
            user_id=user_id,
            session_id=session_id,
            membership_id=membership_id,
        )
        now = datetime.now(timezone.utc)
        if (
            user is None
            or not user.is_active
            or not user.is_verified
            or user_session is None
            or user_session.user_id != user.id
            or user_session.revoked_at is not None
            or user_session.expires_at <= now
            or user_session.token_version_snapshot != user.token_version
        ):
            raise GovernanceReauthRequiredError("Invalid or expired session.")

        if (
            membership is None
            or membership.organisation_id != organisation.id
            or membership.status != "active"
        ):
            raise GovernancePermissionDeniedError("Organisation access denied.")

        live_roles, live_permissions = (
            await RbacRepository.get_effective_roles_and_permissions(
                db,
                organisation_id=organisation.id,
                membership_id=membership.id,
            )
        )
        revalidated_principal = CurrentPrincipal(
            user=user,
            session=user_session,
            organisation=organisation,
            membership=membership,
            department=None,
        )
        if required_permission not in live_permissions:
            org_id_val = organisation.id
            user_id_val = user.id
            session_id_val = user_session.id
            membership_id_val = membership.id
            await db.rollback()
            # Pass unattached transient stubs after rollback so isolated denial auditing
            # never triggers expired-attribute lazy loading or waits on a held org lock.
            audit_principal = CurrentPrincipal(
                user=User(id=user_id_val),
                session=UserSession(id=session_id_val),
                organisation=Organisation(id=org_id_val),
                membership=OrganisationMembership(id=membership_id_val),
                department=None,
            )
            await RbacService.record_permission_denied_audit(
                principal=audit_principal,
                required_permissions=(required_permission,),
                match_all=True,
                granted_roles=live_roles,
                method=audit_ctx.method,
                path=audit_ctx.path,
                request_id=audit_ctx.request_id,
                ip_address=audit_ctx.ip_address,
                user_agent=audit_ctx.user_agent,
            )
            raise GovernancePermissionDeniedError("Insufficient permissions.")

        return AuthorizedPrincipal(
            principal=revalidated_principal,
            roles=live_roles,
            permissions=live_permissions,
        )

    @staticmethod
    async def _resolve_requested_permissions(
        db: AsyncSession,
        *,
        permission_codes: Sequence[str],
    ) -> list[Permission]:
        unique_codes = list(dict.fromkeys(code.strip() for code in permission_codes))
        if any(not code for code in unique_codes):
            raise GovernanceValidationError("Permission codes must not be empty.")
        found = await RbacRepository.get_permissions_by_codes(db, codes=unique_codes)
        found_by_code = {perm.code: perm for perm in found}
        missing = [code for code in unique_codes if code not in found_by_code]
        if missing:
            raise GovernanceValidationError("One or more requested permissions do not exist.")
        return [found_by_code[code] for code in unique_codes]

    @staticmethod
    async def _assert_governance_coverage_preserved(
        db: AsyncSession,
        *,
        organisation_id: uuid.UUID,
    ) -> None:
        holders = await RbacRepository.count_active_governance_holders(
            db,
            organisation_id=organisation_id,
            required_codes=_GOVERNANCE_PERMISSIONS,
        )
        if holders < 1:
            raise GovernanceConflictError(
                "Organisation must retain at least one active governance administrator."
            )

    @staticmethod
    async def list_permissions(db: AsyncSession) -> list[PermissionCatalogItem]:
        rows = await RbacRepository.list_all_permissions(db)
        return [
            PermissionCatalogItem(
                id=item.id,
                code=item.code,
                module=item.module,
                resource=item.resource,
                action=item.action,
                description=item.description,
            )
            for item in rows
        ]

    @staticmethod
    async def list_roles(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
    ) -> list[RoleResponse]:
        rows = await RbacRepository.list_roles_with_permissions(
            db,
            organisation_id=authorized.principal.organisation.id,
        )
        return [_to_role_response(role, codes) for role, codes in rows]

    @staticmethod
    async def create_role(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        payload: RoleCreateRequest,
        audit_ctx: AuditRequestContext,
    ) -> RoleResponse:
        try:
            actor = await RbacGovernanceService._lock_and_revalidate_actor(
                db,
                authorized=authorized,
                required_permission="administration.role.manage",
                audit_ctx=audit_ctx,
            )
            org_id = actor.principal.organisation.id

            normalized_code = payload.code.strip().upper()
            if not _ROLE_CODE_PATTERN.fullmatch(normalized_code):
                raise GovernanceValidationError(
                    "Role code must be 2-64 uppercase alphanumeric or underscore characters."
                )
            normalized_name = payload.name.strip()
            if len(normalized_name) < 2:
                raise GovernanceValidationError("Role name must be at least 2 characters.")
            normalized_desc = (
                payload.description.strip() if payload.description is not None else None
            )

            target_permissions = await RbacGovernanceService._resolve_requested_permissions(
                db,
                permission_codes=payload.permission_codes,
            )
            desired_codes = {perm.code for perm in target_permissions}
            if not desired_codes.issubset(actor.permissions):
                raise GovernancePermissionDeniedError(
                    "Cannot grant permissions you do not possess."
                )

            try:
                role = await RbacRepository.create_role(
                    db,
                    organisation_id=org_id,
                    code=normalized_code,
                    name=normalized_name,
                    description=normalized_desc,
                )
            except IntegrityError as exc:
                raise GovernanceConflictError(
                    "Role with this code or name already exists."
                ) from exc

            added_codes, _ = await RbacRepository.sync_role_permissions(
                db,
                organisation_id=org_id,
                role_id=role.id,
                target_permissions=target_permissions,
            )

            await AuditLogRepository.record_event(
                db,
                organisation_id=org_id,
                actor_type="user",
                actor_membership_id=actor.principal.membership.id,
                action="rbac.role.created",
                entity_type="role",
                entity_id=str(role.id),
                request_id=audit_ctx.request_id,
                ip_address=audit_ctx.ip_address,
                user_agent=audit_ctx.user_agent,
                metadata={
                    "code": role.code,
                    "name": role.name,
                    "is_system": role.is_system,
                    "permission_codes": added_codes,
                },
            )
            await db.commit()
            return _to_role_response(role, added_codes)
        except Exception:
            await db.rollback()
            raise

    @staticmethod
    async def update_role(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        role_id: uuid.UUID,
        payload: RoleUpdateRequest,
        audit_ctx: AuditRequestContext,
    ) -> RoleResponse:
        try:
            actor = await RbacGovernanceService._lock_and_revalidate_actor(
                db,
                authorized=authorized,
                required_permission="administration.role.manage",
                audit_ctx=audit_ctx,
            )
            org_id = actor.principal.organisation.id

            if not payload.model_fields_set:
                raise GovernanceValidationError("At least one field must be provided for update.")

            role = await RbacRepository.get_role_by_id(
                db,
                organisation_id=org_id,
                role_id=role_id,
            )
            if role is None:
                raise GovernanceNotFoundError("Role not found.")

            current_perm_codes = await RbacRepository.get_role_permission_codes(
                db,
                organisation_id=org_id,
                role_id=role.id,
            )
            if not current_perm_codes.issubset(actor.permissions):
                raise GovernancePermissionDeniedError(
                    "Cannot modify a role containing permissions you do not possess."
                )

            changes: dict[str, dict[str, object]] = {}
            was_active = role.is_active

            if "name" in payload.model_fields_set:
                if payload.name is None or len(payload.name.strip()) < 2:
                    raise GovernanceValidationError("Role name must be at least 2 characters.")
                new_name = payload.name.strip()
                if new_name != role.name:
                    changes["name"] = {"old": role.name, "new": new_name}
                    role.name = new_name

            if "description" in payload.model_fields_set:
                new_desc = (
                    payload.description.strip() if payload.description is not None else None
                )
                if new_desc != role.description:
                    changes["description"] = {"old": role.description, "new": new_desc}
                    role.description = new_desc

            if "is_active" in payload.model_fields_set:
                if payload.is_active is None:
                    raise GovernanceValidationError("is_active must be a boolean.")
                if payload.is_active != role.is_active:
                    changes["is_active"] = {"old": role.is_active, "new": payload.is_active}
                    role.is_active = payload.is_active

            try:
                await db.flush()
            except IntegrityError as exc:
                raise GovernanceConflictError(
                    "Role with this name already exists."
                ) from exc

            if was_active and not role.is_active:
                await RbacGovernanceService._assert_governance_coverage_preserved(
                    db,
                    organisation_id=org_id,
                )

            await db.refresh(role, attribute_names=["updated_at"])

            await AuditLogRepository.record_event(
                db,
                organisation_id=org_id,
                actor_type="user",
                actor_membership_id=actor.principal.membership.id,
                action="rbac.role.updated",
                entity_type="role",
                entity_id=str(role.id),
                request_id=audit_ctx.request_id,
                ip_address=audit_ctx.ip_address,
                user_agent=audit_ctx.user_agent,
                metadata={
                    "code": role.code,
                    "changes": changes,
                },
            )
            await db.commit()
            return _to_role_response(role, sorted(current_perm_codes))
        except Exception:
            await db.rollback()
            raise

    @staticmethod
    async def replace_role_permissions(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        role_id: uuid.UUID,
        payload: RolePermissionsUpdateRequest,
        audit_ctx: AuditRequestContext,
    ) -> RoleResponse:
        try:
            actor = await RbacGovernanceService._lock_and_revalidate_actor(
                db,
                authorized=authorized,
                required_permission="administration.role.manage",
                audit_ctx=audit_ctx,
            )
            org_id = actor.principal.organisation.id

            role = await RbacRepository.get_role_by_id(
                db,
                organisation_id=org_id,
                role_id=role_id,
            )
            if role is None:
                raise GovernanceNotFoundError("Role not found.")

            current_perm_codes = await RbacRepository.get_role_permission_codes(
                db,
                organisation_id=org_id,
                role_id=role.id,
            )
            if not current_perm_codes.issubset(actor.permissions):
                raise GovernancePermissionDeniedError(
                    "Cannot modify a role containing permissions you do not possess."
                )

            target_permissions = await RbacGovernanceService._resolve_requested_permissions(
                db,
                permission_codes=payload.permission_codes,
            )
            desired_codes = {perm.code for perm in target_permissions}
            if not desired_codes.issubset(actor.permissions):
                raise GovernancePermissionDeniedError(
                    "Cannot grant permissions you do not possess."
                )

            added_codes, removed_codes = await RbacRepository.sync_role_permissions(
                db,
                organisation_id=org_id,
                role_id=role.id,
                target_permissions=target_permissions,
            )

            if role.is_active and any(
                code in removed_codes for code in _GOVERNANCE_PERMISSIONS
            ):
                await RbacGovernanceService._assert_governance_coverage_preserved(
                    db,
                    organisation_id=org_id,
                )

            await AuditLogRepository.record_event(
                db,
                organisation_id=org_id,
                actor_type="user",
                actor_membership_id=actor.principal.membership.id,
                action="rbac.role.permissions_updated",
                entity_type="role",
                entity_id=str(role.id),
                request_id=audit_ctx.request_id,
                ip_address=audit_ctx.ip_address,
                user_agent=audit_ctx.user_agent,
                metadata={
                    "code": role.code,
                    "added_permissions": added_codes,
                    "removed_permissions": removed_codes,
                    "resulting_count": len(desired_codes),
                },
            )
            await db.commit()
            return _to_role_response(role, sorted(desired_codes))
        except Exception:
            await db.rollback()
            raise

    @staticmethod
    async def list_memberships(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
    ) -> list[MembershipAdminResponse]:
        rows = await MembershipRepository.list_for_organisation(
            db,
            organisation_id=authorized.principal.organisation.id,
        )
        return [_to_membership_admin_response(item) for item in rows]

    @staticmethod
    async def assign_role_to_membership(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        membership_id: uuid.UUID,
        payload: AssignRoleRequest,
        audit_ctx: AuditRequestContext,
    ) -> MembershipRoleAssignmentResponse:
        try:
            actor = await RbacGovernanceService._lock_and_revalidate_actor(
                db,
                authorized=authorized,
                required_permission="administration.membership.manage",
                audit_ctx=audit_ctx,
            )
            org_id = actor.principal.organisation.id

            target_membership = await MembershipRepository.get_for_organisation_by_id(
                db,
                organisation_id=org_id,
                membership_id=membership_id,
            )
            if target_membership is None:
                raise GovernanceNotFoundError("Membership not found.")

            if target_membership.status == "revoked":
                raise GovernanceConflictError(
                    "Cannot modify roles on a revoked membership."
                )
            if target_membership.status == "suspended":
                raise GovernanceConflictError(
                    "Cannot assign roles to a suspended membership."
                )

            target_role = await RbacRepository.get_role_by_id(
                db,
                organisation_id=org_id,
                role_id=payload.role_id,
            )
            if target_role is None:
                raise GovernanceNotFoundError("Role not found.")
            if not target_role.is_active:
                raise GovernanceConflictError("Cannot assign an inactive role.")

            role_perm_codes = await RbacRepository.get_role_permission_codes(
                db,
                organisation_id=org_id,
                role_id=target_role.id,
            )
            if not role_perm_codes.issubset(actor.permissions):
                raise GovernancePermissionDeniedError(
                    "Cannot assign a role whose permissions exceed your own."
                )

            existing = await RbacRepository.get_user_role(
                db,
                organisation_id=org_id,
                membership_id=target_membership.id,
                role_id=target_role.id,
            )
            if existing is not None:
                raise GovernanceConflictError(
                    "Role is already assigned to this membership."
                )

            assignment = await RbacRepository.create_user_role(
                db,
                organisation_id=org_id,
                membership_id=target_membership.id,
                role_id=target_role.id,
                assigned_by_membership_id=actor.principal.membership.id,
            )

            await AuditLogRepository.record_event(
                db,
                organisation_id=org_id,
                actor_type="user",
                actor_membership_id=actor.principal.membership.id,
                action="rbac.user_role.assigned",
                entity_type="user_role",
                entity_id=str(assignment.id),
                request_id=audit_ctx.request_id,
                ip_address=audit_ctx.ip_address,
                user_agent=audit_ctx.user_agent,
                metadata={
                    "target_membership_id": str(target_membership.id),
                    "role_id": str(target_role.id),
                    "role_code": target_role.code,
                },
            )
            await db.commit()
            return MembershipRoleAssignmentResponse(
                id=assignment.id,
                organisation_id=assignment.organisation_id,
                membership_id=assignment.membership_id,
                role_id=assignment.role_id,
                role_code=target_role.code,
                role_name=target_role.name,
                assigned_by_membership_id=assignment.assigned_by_membership_id,
                created_at=assignment.created_at,
            )
        except Exception:
            await db.rollback()
            raise

    @staticmethod
    async def remove_role_from_membership(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        membership_id: uuid.UUID,
        role_id: uuid.UUID,
        audit_ctx: AuditRequestContext,
    ) -> MembershipRoleRemovalResponse:
        try:
            actor = await RbacGovernanceService._lock_and_revalidate_actor(
                db,
                authorized=authorized,
                required_permission="administration.membership.manage",
                audit_ctx=audit_ctx,
            )
            org_id = actor.principal.organisation.id

            target_membership = await MembershipRepository.get_for_organisation_by_id(
                db,
                organisation_id=org_id,
                membership_id=membership_id,
            )
            if target_membership is None:
                raise GovernanceNotFoundError("Membership not found.")
            if target_membership.status == "revoked":
                raise GovernanceConflictError(
                    "Cannot modify roles on a revoked membership."
                )

            target_role = await RbacRepository.get_role_by_id(
                db,
                organisation_id=org_id,
                role_id=role_id,
            )
            if target_role is None:
                raise GovernanceNotFoundError("Role not found.")

            assignment = await RbacRepository.get_user_role(
                db,
                organisation_id=org_id,
                membership_id=target_membership.id,
                role_id=target_role.id,
            )
            if assignment is None:
                raise GovernanceNotFoundError("Role assignment not found.")

            role_perm_codes = await RbacRepository.get_role_permission_codes(
                db,
                organisation_id=org_id,
                role_id=target_role.id,
            )
            if not role_perm_codes.issubset(actor.permissions):
                raise GovernancePermissionDeniedError(
                    "Cannot remove a role whose permissions exceed your own."
                )

            assignment_id = assignment.id
            original_assigner = assignment.assigned_by_membership_id
            original_created_at = assignment.created_at

            await RbacRepository.delete_user_role(
                db,
                organisation_id=org_id,
                user_role_id=assignment_id,
            )

            if target_membership.status == "active" and target_role.is_active and any(
                code in role_perm_codes for code in _GOVERNANCE_PERMISSIONS
            ):
                await RbacGovernanceService._assert_governance_coverage_preserved(
                    db,
                    organisation_id=org_id,
                )

            await AuditLogRepository.record_event(
                db,
                organisation_id=org_id,
                actor_type="user",
                actor_membership_id=actor.principal.membership.id,
                action="rbac.user_role.revoked",
                entity_type="user_role",
                entity_id=str(assignment_id),
                request_id=audit_ctx.request_id,
                ip_address=audit_ctx.ip_address,
                user_agent=audit_ctx.user_agent,
                metadata={
                    "target_membership_id": str(target_membership.id),
                    "role_id": str(target_role.id),
                    "role_code": target_role.code,
                    "originally_assigned_by_membership_id": (
                        str(original_assigner) if original_assigner else None
                    ),
                    "originally_assigned_at": original_created_at.isoformat(),
                },
            )
            await db.commit()
            return MembershipRoleRemovalResponse(
                detail="Role assignment removed.",
                membership_id=target_membership.id,
                role_id=target_role.id,
                role_code=target_role.code,
            )
        except Exception:
            await db.rollback()
            raise

    @staticmethod
    async def update_membership_status(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        membership_id: uuid.UUID,
        payload: MembershipStatusUpdateRequest,
        audit_ctx: AuditRequestContext,
    ) -> MembershipAdminResponse:
        try:
            actor = await RbacGovernanceService._lock_and_revalidate_actor(
                db,
                authorized=authorized,
                required_permission="administration.membership.manage",
                audit_ctx=audit_ctx,
            )
            org_id = actor.principal.organisation.id

            target_membership = await MembershipRepository.get_for_organisation_by_id(
                db,
                organisation_id=org_id,
                membership_id=membership_id,
            )
            if target_membership is None:
                raise GovernanceNotFoundError("Membership not found.")

            new_status = payload.status
            previous_status = target_membership.status

            if target_membership.id == actor.principal.membership.id and new_status in {
                "suspended",
                "revoked",
            }:
                raise GovernanceConflictError(
                    "Administrators cannot suspend or revoke their own membership."
                )

            if (previous_status, new_status) not in _ALLOWED_STATUS_TRANSITIONS:
                raise GovernanceConflictError(
                    f"Invalid membership status transition from '{previous_status}' to '{new_status}'."
                )

            _, target_permissions = await RbacRepository.get_effective_roles_and_permissions(
                db,
                organisation_id=org_id,
                membership_id=target_membership.id,
            )
            if not target_permissions.issubset(actor.permissions):
                raise GovernancePermissionDeniedError(
                    "Cannot modify status of a membership with permissions you do not possess."
                )

            now = datetime.now(timezone.utc)
            target_membership.status = new_status
            if new_status == "active":
                if target_membership.joined_at is None:
                    target_membership.joined_at = now
                target_membership.suspended_at = None
            elif new_status == "suspended":
                target_membership.suspended_at = now
            elif new_status == "revoked":
                target_membership.revoked_at = now

            await db.flush()

            if previous_status == "active" and new_status != "active":
                await RbacGovernanceService._assert_governance_coverage_preserved(
                    db,
                    organisation_id=org_id,
                )

            reason = payload.reason.strip() if payload.reason else None
            await AuditLogRepository.record_event(
                db,
                organisation_id=org_id,
                actor_type="user",
                actor_membership_id=actor.principal.membership.id,
                action="membership.status.updated",
                entity_type="organisation_membership",
                entity_id=str(target_membership.id),
                request_id=audit_ctx.request_id,
                ip_address=audit_ctx.ip_address,
                user_agent=audit_ctx.user_agent,
                metadata={
                    "previous_status": previous_status,
                    "new_status": new_status,
                    "reason": reason,
                },
            )
            await db.commit()

            refreshed = await MembershipRepository.get_for_organisation_by_id(
                db,
                organisation_id=org_id,
                membership_id=target_membership.id,
            )
            assert refreshed is not None
            return _to_membership_admin_response(refreshed)
        except Exception:
            await db.rollback()
            raise

    @staticmethod
    async def list_departments(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
    ) -> list[DepartmentSummary]:
        org_id = authorized.principal.organisation.id
        rows = (
            (
                await db.execute(
                    select(Department)
                    .where(Department.organisation_id == org_id)
                    .order_by(Department.code)
                )
            )
            .scalars()
            .all()
        )
        return [
            DepartmentSummary(id=d.id, code=d.code, name=d.name, is_active=d.is_active)
            for d in rows
        ]

    @staticmethod
    async def create_department(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        payload: DepartmentCreateRequest,
        audit_ctx: AuditRequestContext,
    ) -> DepartmentSummary:
        code = payload.code.strip().upper()
        name = payload.name.strip()
        if not re.match(r"^[A-Z0-9_]{2,24}$", code):
            raise GovernanceValidationError(
                "Department code must be 2-24 uppercase alphanumeric or underscore characters."
            )
        if len(name) < 2:
            raise GovernanceValidationError("Department name is required.")

        try:
            actor = await RbacGovernanceService._lock_and_revalidate_actor(
                db,
                authorized=authorized,
                required_permission="administration.role.manage",
                audit_ctx=audit_ctx,
            )
            org_id = actor.principal.organisation.id

            existing = (
                await db.execute(
                    select(Department).where(
                        Department.organisation_id == org_id,
                        Department.code == code,
                    )
                )
            ).scalar_one_or_none()
            if existing is not None:
                raise GovernanceConflictError(f"Department code {code!r} already exists.")

            dept = Department(
                organisation_id=org_id,
                code=code,
                name=name,
                is_active=True,
            )
            db.add(dept)
            await db.flush()
            await AuditLogRepository.record_event(
                db,
                organisation_id=org_id,
                actor_type="user",
                actor_membership_id=actor.principal.membership.id,
                action="admin.department.created",
                entity_type="department",
                entity_id=str(dept.id),
                request_id=audit_ctx.request_id,
                ip_address=audit_ctx.ip_address,
                user_agent=audit_ctx.user_agent,
                metadata={"code": dept.code, "name": dept.name},
            )
            await db.commit()
            return DepartmentSummary(id=dept.id, code=dept.code, name=dept.name, is_active=dept.is_active)
        except Exception:
            await db.rollback()
            raise

    @staticmethod
    async def update_membership_allocation(
        db: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        membership_id: uuid.UUID,
        payload: MembershipAllocationUpdateRequest,
        audit_ctx: AuditRequestContext,
    ) -> MembershipAdminResponse:
        try:
            actor = await RbacGovernanceService._lock_and_revalidate_actor(
                db,
                authorized=authorized,
                required_permission="administration.membership.manage",
                audit_ctx=audit_ctx,
            )
            org_id = actor.principal.organisation.id

            target_membership = await MembershipRepository.get_for_organisation_by_id(
                db,
                organisation_id=org_id,
                membership_id=membership_id,
            )
            if target_membership is None:
                raise GovernanceNotFoundError("Membership not found.")
            if target_membership.status == "revoked":
                raise GovernanceConflictError("Cannot modify a revoked membership.")

            _, target_permissions = await RbacRepository.get_effective_roles_and_permissions(
                db,
                organisation_id=org_id,
                membership_id=target_membership.id,
            )
            if not target_permissions.issubset(actor.permissions):
                raise GovernancePermissionDeniedError(
                    "Cannot modify allocation of a membership exceeding your permissions."
                )

            if "department_id" in payload.model_fields_set:
                if payload.department_id is not None:
                    dept = (
                        await db.execute(
                            select(Department).where(
                                Department.organisation_id == org_id,
                                Department.id == payload.department_id,
                            )
                        )
                    ).scalar_one_or_none()
                    if dept is None or not dept.is_active:
                        raise GovernanceNotFoundError(
                            "Department not found or inactive in this organisation."
                        )
                target_membership.department_id = payload.department_id

            if "job_title" in payload.model_fields_set:
                target_membership.job_title = (
                    payload.job_title.strip()[:120] if payload.job_title and payload.job_title.strip() else None
                )

            await AuditLogRepository.record_event(
                db,
                organisation_id=org_id,
                actor_type="user",
                actor_membership_id=actor.principal.membership.id,
                action="admin.membership.allocated",
                entity_type="organisation_membership",
                entity_id=str(target_membership.id),
                request_id=audit_ctx.request_id,
                ip_address=audit_ctx.ip_address,
                user_agent=audit_ctx.user_agent,
                metadata={
                    "department_id": str(target_membership.department_id) if target_membership.department_id else None,
                    "job_title": target_membership.job_title,
                },
            )
            await db.commit()

            refreshed = await MembershipRepository.get_for_organisation_by_id(
                db,
                organisation_id=org_id,
                membership_id=target_membership.id,
            )
            assert refreshed is not None
            return _to_membership_admin_response(refreshed)
        except Exception:
            await db.rollback()
            raise
