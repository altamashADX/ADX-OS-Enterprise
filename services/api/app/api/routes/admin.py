"""Organisation-scoped RBAC and membership governance administrative endpoints."""

from __future__ import annotations

import secrets
import uuid
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    _parse_request_id,
    enforce_csrf_for_cookie_auth,
    extract_client_ip,
    require_permissions,
)
from app.core.config import Settings, get_settings
from app.db.session import get_db_session, set_db_tenant_context
from app.models.platform_security import DomainOutboxEvent, WebhookEndpoint
from app.repositories.audit_log import AuditLogRepository
from app.schemas.admin import (
    AssignRoleRequest,
    DepartmentCreateRequest,
    InviteMemberRequest,
    InviteMemberResponse,
    MembershipAdminResponse,
    MembershipAllocationUpdateRequest,
    MembershipRoleAssignmentResponse,
    MembershipRoleRemovalResponse,
    MembershipStatusUpdateRequest,
    OutboxDispatchResponse,
    OutboxEventResponse,
    PermissionCatalogItem,
    ResetLinkIssueResponse,
    RoleCreateRequest,
    RolePermissionsUpdateRequest,
    RoleResponse,
    RoleUpdateRequest,
    WebhookCreateRequest,
    WebhookResponse,
)
from app.schemas.audit import AuditLogItemResponse, AuditLogListResponse
from app.schemas.auth import DepartmentSummary
from app.services.audit_log import (
    AuditLogAccessAuditError,
    AuditLogNotFoundError,
    AuditLogQueryFilters,
    AuditLogService,
    AuditLogServiceError,
    AuditLogValidationError,
)
from app.services.rbac import AuthorizedPrincipal
from app.services.rbac_governance import (
    AuditRequestContext,
    GovernanceConflictError,
    GovernanceError,
    GovernanceNotFoundError,
    GovernancePermissionDeniedError,
    GovernanceReauthRequiredError,
    GovernanceValidationError,
    RbacGovernanceService,
)
from app.services.shared_platform import OutboxService, SharedPlatformService, next_entity_code
from app.services.user_recovery import UserRecoveryService

router = APIRouter(prefix="/admin", tags=["admin"])


def _build_audit_context(request: Request) -> AuditRequestContext:
    return AuditRequestContext(
        method=request.method,
        path=request.url.path,
        request_id=_parse_request_id(request),
        ip_address=extract_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
    )


def _raise_http_for_governance_error(exc: GovernanceError) -> HTTPException:
    if isinstance(exc, GovernanceValidationError):
        return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=exc.detail)
    if isinstance(exc, GovernanceReauthRequiredError):
        return HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=exc.detail,
            headers={"WWW-Authenticate": "Bearer"},
        )
    if isinstance(exc, GovernancePermissionDeniedError):
        return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=exc.detail)
    if isinstance(exc, GovernanceNotFoundError):
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=exc.detail)
    if isinstance(exc, GovernanceConflictError):
        return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=exc.detail)
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=exc.detail)


@router.get(
    "/permissions",
    response_model=list[PermissionCatalogItem],
    summary="List central global permission catalogue",
)
async def list_permissions(
    _: Annotated[AuthorizedPrincipal, Depends(require_permissions("administration.role.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[PermissionCatalogItem]:
    return await RbacGovernanceService.list_permissions(db)


@router.get(
    "/roles",
    response_model=list[RoleResponse],
    summary="List roles and granted permissions for active organisation",
)
async def list_roles(
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.role.read")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[RoleResponse]:
    return await RbacGovernanceService.list_roles(db, authorized=authorized)


@router.post(
    "/roles",
    response_model=RoleResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Create custom role within active organisation",
)
async def create_role(
    request: Request,
    payload: RoleCreateRequest,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.role.manage")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> RoleResponse:
    try:
        return await RbacGovernanceService.create_role(
            db,
            authorized=authorized,
            payload=payload,
            audit_ctx=_build_audit_context(request),
        )
    except GovernanceError as exc:
        raise _raise_http_for_governance_error(exc) from exc


@router.patch(
    "/roles/{role_id}",
    response_model=RoleResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Update role metadata or activation state within active organisation",
)
async def update_role(
    request: Request,
    role_id: uuid.UUID,
    payload: RoleUpdateRequest,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.role.manage")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> RoleResponse:
    try:
        return await RbacGovernanceService.update_role(
            db,
            authorized=authorized,
            role_id=role_id,
            payload=payload,
            audit_ctx=_build_audit_context(request),
        )
    except GovernanceError as exc:
        raise _raise_http_for_governance_error(exc) from exc


@router.put(
    "/roles/{role_id}/permissions",
    response_model=RoleResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Atomically replace granted permissions for a role in active organisation",
)
async def replace_role_permissions(
    request: Request,
    role_id: uuid.UUID,
    payload: RolePermissionsUpdateRequest,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.role.manage")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> RoleResponse:
    try:
        return await RbacGovernanceService.replace_role_permissions(
            db,
            authorized=authorized,
            role_id=role_id,
            payload=payload,
            audit_ctx=_build_audit_context(request),
        )
    except GovernanceError as exc:
        raise _raise_http_for_governance_error(exc) from exc


@router.get(
    "/departments",
    response_model=list[DepartmentSummary],
    summary="List departments within active organisation",
)
async def list_departments(
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.membership.read")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[DepartmentSummary]:
    return await RbacGovernanceService.list_departments(db, authorized=authorized)


@router.post(
    "/departments",
    response_model=DepartmentSummary,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Create a new department in active organisation",
)
async def create_department(
    request: Request,
    payload: DepartmentCreateRequest,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.role.manage")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> DepartmentSummary:
    try:
        return await RbacGovernanceService.create_department(
            db,
            authorized=authorized,
            payload=payload,
            audit_ctx=_build_audit_context(request),
        )
    except GovernanceError as exc:
        raise _raise_http_for_governance_error(exc) from exc


@router.get(
    "/memberships",
    response_model=list[MembershipAdminResponse],
    summary="List memberships and assigned roles for active organisation",
)
async def list_memberships(
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.membership.read")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[MembershipAdminResponse]:
    return await RbacGovernanceService.list_memberships(db, authorized=authorized)


@router.patch(
    "/memberships/{membership_id}",
    response_model=MembershipAdminResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Allocate or update employee department and job title within active organisation",
)
async def update_membership_allocation(
    request: Request,
    membership_id: uuid.UUID,
    payload: MembershipAllocationUpdateRequest,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.membership.manage")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> MembershipAdminResponse:
    try:
        return await RbacGovernanceService.update_membership_allocation(
            db,
            authorized=authorized,
            membership_id=membership_id,
            payload=payload,
            audit_ctx=_build_audit_context(request),
        )
    except GovernanceError as exc:
        raise _raise_http_for_governance_error(exc) from exc


@router.post(
    "/memberships/{membership_id}/roles",
    response_model=MembershipRoleAssignmentResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Assign an active tenant role to an organisation membership",
)
async def assign_role_to_membership(
    request: Request,
    membership_id: uuid.UUID,
    payload: AssignRoleRequest,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.membership.manage")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> MembershipRoleAssignmentResponse:
    try:
        return await RbacGovernanceService.assign_role_to_membership(
            db,
            authorized=authorized,
            membership_id=membership_id,
            payload=payload,
            audit_ctx=_build_audit_context(request),
        )
    except GovernanceError as exc:
        raise _raise_http_for_governance_error(exc) from exc


@router.delete(
    "/memberships/{membership_id}/roles/{role_id}",
    response_model=MembershipRoleRemovalResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Remove a role assignment from an organisation membership",
)
async def remove_role_from_membership(
    request: Request,
    membership_id: uuid.UUID,
    role_id: uuid.UUID,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.membership.manage")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> MembershipRoleRemovalResponse:
    try:
        return await RbacGovernanceService.remove_role_from_membership(
            db,
            authorized=authorized,
            membership_id=membership_id,
            role_id=role_id,
            audit_ctx=_build_audit_context(request),
        )
    except GovernanceError as exc:
        raise _raise_http_for_governance_error(exc) from exc


@router.patch(
    "/memberships/{membership_id}/status",
    response_model=MembershipAdminResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Transition membership lifecycle status within active organisation",
)
async def update_membership_status(
    request: Request,
    membership_id: uuid.UUID,
    payload: MembershipStatusUpdateRequest,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.membership.manage")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> MembershipAdminResponse:
    try:
        return await RbacGovernanceService.update_membership_status(
            db,
            authorized=authorized,
            membership_id=membership_id,
            payload=payload,
            audit_ctx=_build_audit_context(request),
        )
    except GovernanceError as exc:
        raise _raise_http_for_governance_error(exc) from exc


def _raise_http_for_audit_error(exc: AuditLogServiceError) -> HTTPException:
    if isinstance(exc, AuditLogValidationError):
        return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=exc.detail)
    if isinstance(exc, AuditLogNotFoundError):
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=exc.detail)
    if isinstance(exc, AuditLogAccessAuditError):
        return HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal server error.",
        )
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=exc.detail)


@router.get(
    "/audit-logs",
    response_model=AuditLogListResponse,
    summary="List read-only audit log entries for active organisation",
)
async def list_audit_logs(
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.audit_log.read")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    actor_membership_id: uuid.UUID | None = Query(default=None),
    actor_type: Literal["user", "system", "worker"] | None = Query(default=None),
    action: str | None = Query(default=None, min_length=1, max_length=120),
    entity_type: str | None = Query(default=None, min_length=1, max_length=80),
    entity_id: str | None = Query(default=None, min_length=1, max_length=64),
    request_id: uuid.UUID | None = Query(default=None),
    limit: int | None = Query(default=None, ge=1, le=500),
    offset: int = Query(default=0, ge=0, le=1_000_000),
) -> AuditLogListResponse:
    try:
        return await AuditLogService.list_audit_logs(
            db,
            authorized=authorized,
            filters=AuditLogQueryFilters(
                date_from=date_from,
                date_to=date_to,
                actor_membership_id=actor_membership_id,
                actor_type=actor_type,
                action=action,
                entity_type=entity_type,
                entity_id=entity_id,
                request_id=request_id,
                limit=limit,
                offset=offset,
            ),
            settings=settings,
        )
    except AuditLogServiceError as exc:
        raise _raise_http_for_audit_error(exc) from exc


@router.get(
    "/audit-logs/{audit_id}",
    response_model=AuditLogItemResponse,
    summary="Inspect a single audit log entry within active organisation",
)
async def get_audit_log_detail(
    request: Request,
    audit_id: uuid.UUID,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.audit_log.read")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> AuditLogItemResponse:
    try:
        return await AuditLogService.get_audit_log_detail(
            db,
            authorized=authorized,
            audit_id=audit_id,
            audit_ctx=_build_audit_context(request),
        )
    except AuditLogServiceError as exc:
        raise _raise_http_for_audit_error(exc) from exc


@router.post(
    "/users/invite",
    response_model=InviteMemberResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Invite or provision a staff member in active organisation with one-time activation link",
)
async def invite_member(
    request: Request,
    payload: InviteMemberRequest,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.membership.manage")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> InviteMemberResponse:
    try:
        result = await UserRecoveryService.invite_member(
            db,
            authorized=authorized,
            email=payload.email,
            full_name=payload.full_name,
            role_id=payload.role_id,
            department_id=payload.department_id,
            job_title=payload.job_title,
            audit_ctx=_build_audit_context(request),
            settings=settings,
            create_employee_profile=payload.create_employee_profile,
            employment_type=payload.employment_type,
            shift_name=payload.shift_name,
        )
    except GovernanceError as exc:
        raise _raise_http_for_governance_error(exc) from exc
    return InviteMemberResponse(**result)  # type: ignore[arg-type]


@router.post(
    "/memberships/{membership_id}/reset-link",
    response_model=ResetLinkIssueResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Generate an administrative one-time password reset or re-invite link for a staff member",
)
async def issue_membership_reset_link(
    request: Request,
    membership_id: uuid.UUID,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.membership.manage")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> ResetLinkIssueResponse:
    try:
        result = await UserRecoveryService.admin_issue_reset_token(
            db,
            authorized=authorized,
            membership_id=membership_id,
            audit_ctx=_build_audit_context(request),
            settings=settings,
        )
    except GovernanceError as exc:
        raise _raise_http_for_governance_error(exc) from exc
    return ResetLinkIssueResponse(**result)  # type: ignore[arg-type]


@router.get(
    "/webhooks",
    response_model=list[WebhookResponse],
    summary="List configured HMAC-signed outbound webhooks for active organisation",
)
async def list_webhooks(
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.role.read")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[WebhookResponse]:
    org_id = authorized.principal.organisation.id
    await set_db_tenant_context(db, org_id)
    rows = (
        await db.execute(
            select(WebhookEndpoint)
            .where(WebhookEndpoint.organisation_id == org_id)
            .order_by(WebhookEndpoint.created_at.desc())
        )
    ).scalars().all()
    return [
        WebhookResponse(
            id=row.id,
            code=row.code,
            name=row.name,
            target_url=row.target_url,
            subscribed_events=list(row.subscribed_events),
            is_active=row.is_active,
            signing_secret_preview=f"whsec_...{row.signing_secret[-6:]}",
            created_at=row.created_at,
        )
        for row in rows
    ]


@router.post(
    "/webhooks",
    response_model=WebhookResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Register an outbound HMAC-SHA256 webhook endpoint for active organisation",
)
async def create_webhook(
    request: Request,
    payload: WebhookCreateRequest,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.role.manage")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> WebhookResponse:
    org_id = authorized.principal.organisation.id
    await set_db_tenant_context(db, org_id)
    target = payload.target_url.strip()
    if not target.startswith(("https://", "http://")):
        raise HTTPException(status_code=400, detail="Webhook URL must use http:// or https://.")
    code = await next_entity_code(
        db, model=WebhookEndpoint, code_col=WebhookEndpoint.code, org_id=org_id, prefix="WHK"
    )
    secret_val = payload.signing_secret.strip() if payload.signing_secret else f"whsec_{secrets.token_urlsafe(32)}"
    events = [ev.strip() for ev in payload.subscribed_events if ev.strip()] or ["*"]
    webhook = WebhookEndpoint(
        organisation_id=org_id,
        code=code,
        name=payload.name.strip(),
        target_url=target,
        signing_secret=secret_val,
        subscribed_events=events,
        is_active=True,
    )
    db.add(webhook)
    await db.flush()
    audit_ctx = _build_audit_context(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="admin.webhook.created",
        entity_type="webhook_endpoint",
        entity_id=str(webhook.id),
        request_id=audit_ctx.request_id,
        ip_address=audit_ctx.ip_address,
        user_agent=audit_ctx.user_agent,
        metadata={"code": webhook.code, "subscribed_events": events},
    )
    await db.commit()
    await db.refresh(webhook)
    return WebhookResponse(
        id=webhook.id,
        code=webhook.code,
        name=webhook.name,
        target_url=webhook.target_url,
        subscribed_events=list(webhook.subscribed_events),
        is_active=webhook.is_active,
        signing_secret_preview=f"whsec_...{webhook.signing_secret[-6:]}",
        created_at=webhook.created_at,
    )


@router.get(
    "/outbox",
    response_model=list[OutboxEventResponse],
    summary="List recent transactional outbox domain events for active organisation",
)
async def list_outbox_events(
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.audit_log.read")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    limit: int = Query(default=50, ge=1, le=200),
) -> list[OutboxEventResponse]:
    org_id = authorized.principal.organisation.id
    await set_db_tenant_context(db, org_id)
    rows = (
        await db.execute(
            select(DomainOutboxEvent)
            .where(DomainOutboxEvent.organisation_id == org_id)
            .order_by(DomainOutboxEvent.created_at.desc())
            .limit(limit)
        )
    ).scalars().all()
    return [
        OutboxEventResponse(
            id=row.id,
            event_type=row.event_type,
            aggregate_type=row.aggregate_type,
            aggregate_id=row.aggregate_id,
            idempotency_key=row.idempotency_key,
            status=row.status,
            attempts=row.attempts,
            max_attempts=row.max_attempts,
            last_error=row.last_error,
            delivered_at=row.delivered_at,
            created_at=row.created_at,
        )
        for row in rows
    ]


@router.post(
    "/outbox/dispatch",
    response_model=OutboxDispatchResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
    summary="Manually dispatch pending outbox events for active organisation",
)
async def dispatch_outbox_events(
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("administration.role.manage")),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> OutboxDispatchResponse:
    org_id = authorized.principal.organisation.id
    await set_db_tenant_context(db, org_id)
    result = await OutboxService.dispatch_pending(db, organisation_id=org_id)
    await db.commit()
    return OutboxDispatchResponse(**result)
