"""Shared platform routes: Controlled Documents, Tasks, Approvals, Notifications, Automations, AI & Integrations."""

from __future__ import annotations

import secrets
import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    _parse_request_id,
    enforce_csrf_for_cookie_auth,
    extract_client_ip,
    require_permissions,
)
from app.core.config import Settings, get_settings
from app.core.rate_limit import recovery_rate_limiter
from app.db.session import get_db_session
from app.models.estimation import Quotation
from app.models.finance_workforce import (
    ApprovalRequest,
    AutomationRule,
    ControlledDocument,
    NotificationItem,
    WorkspaceTask,
)
from app.models.operations import Project
from app.models.platform_security import ClientPortalLink
from app.repositories.audit_log import AuditLogRepository
from app.schemas.erp import (
    AiAssistRequest,
    ApprovalCreate,
    ApprovalDecisionRequest,
    ApprovalResponse,
    AutomationRuleResponse,
    ControlledDocResponse,
    NotificationResponse,
    TaskCreate,
    TaskResponse,
    TaskUpdate,
)
from app.services.ai_assist import AiAssistService
from app.services.automation_worker import AutomationEngineService
from app.services.integrations import inspect_integrations
from app.services.rbac import AuthorizedPrincipal
from app.services.rbac_governance import AuditRequestContext
from app.services.shared_platform import (
    SharedPlatformService,
    initialize_adg_starter_workspace,
    next_entity_code,
)
from app.services.user_recovery import UserRecoveryService, hash_action_token

router = APIRouter(tags=["platform-shared"])


class SmtpTestRequest(BaseModel):
    recipient_email: EmailStr | None = None


class PortalLinkCreateRequest(BaseModel):
    portal_type: str = Field(pattern="^(quotation|project)$")
    entity_id: uuid.UUID
    label: str = Field(min_length=2, max_length=160)
    expires_days: int = Field(default=14, ge=1, le=90)


def _ctx(request: Request) -> AuditRequestContext:
    return AuditRequestContext(
        method=request.method,
        path=request.url.path,
        request_id=_parse_request_id(request),
        ip_address=extract_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
    )


# --- Module 13: Controlled Document Management ---

@router.get("/documents", response_model=list[ControlledDocResponse])
async def list_documents(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("documents.file.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[ControlledDocResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(ControlledDocument)
                .where(ControlledDocument.organisation_id == org_id)
                .order_by(desc(ControlledDocument.created_at))
            )
        )
        .scalars()
        .all()
    )
    return [ControlledDocResponse.model_validate(r) for r in rows]


@router.post(
    "/documents/upload",
    response_model=ControlledDocResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def upload_controlled_document(
    request: Request,
    title: Annotated[str, Form(min_length=2, max_length=220)],
    folder: Annotated[str, Form(min_length=2, max_length=80)],
    version_label: Annotated[str, Form(max_length=24)] = "v1.0",
    entity_type: Annotated[str | None, Form(max_length=64)] = None,
    entity_id: Annotated[str | None, Form(max_length=64)] = None,
    expiry_date: Annotated[date | None, Form()] = None,
    file: UploadFile = File(...),
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("documents.file.upload"))] = ...,  # type: ignore[assignment]
    db: Annotated[AsyncSession, Depends(get_db_session)] = ...,  # type: ignore[assignment]
    settings: Annotated[Settings, Depends(get_settings)] = ...,  # type: ignore[assignment]
) -> ControlledDocResponse:
    org_id = authorized.principal.organisation.id
    raw_bytes = await file.read()
    try:
        safe_name, rel_key, ctype, size_bytes, sha_hex = SharedPlatformService.store_controlled_file(
            settings=settings,
            organisation_id=org_id,
            filename=file.filename or "document.pdf",
            content_type=file.content_type,
            data=raw_bytes,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    code = await next_entity_code(
        db, model=ControlledDocument, code_col=ControlledDocument.code, org_id=org_id, prefix="DOC"
    )
    doc = ControlledDocument(
        organisation_id=org_id,
        code=code,
        folder=folder.strip(),
        title=title.strip(),
        version_label=version_label.strip(),
        original_filename=safe_name,
        storage_key=rel_key,
        content_type=ctype,
        size_bytes=size_bytes,
        sha256_hex=sha_hex,
        entity_type=entity_type,
        entity_id=entity_id,
        uploaded_by_membership_id=authorized.principal.membership.id,
        approval_status="draft",
        expiry_date=expiry_date,
    )
    db.add(doc)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="documents.file.uploaded",
        entity_type="controlled_document",
        entity_id=str(doc.id),
        metadata={"code": doc.code, "sha256": sha_hex, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(doc)
    return ControlledDocResponse.model_validate(doc)


@router.get("/documents/{doc_id}/download")
async def download_controlled_document(
    doc_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("documents.file.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> Response:
    org_id = authorized.principal.organisation.id
    doc = (
        await db.execute(
            select(ControlledDocument).where(
                ControlledDocument.organisation_id == org_id, ControlledDocument.id == doc_id
            )
        )
    ).scalar_one_or_none()
    if doc is None or not doc.storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    raw_bytes = SharedPlatformService.read_controlled_file(
        settings=settings,
        storage_key=doc.storage_key,
    )
    if raw_bytes is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file unavailable.")

    return Response(
        content=raw_bytes,
        media_type=doc.content_type or "application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{doc.original_filename or doc.code}"'},
    )


@router.post(
    "/documents/{doc_id}/approve",
    response_model=ControlledDocResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def approve_controlled_document(
    request: Request,
    doc_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("documents.file.approve"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> ControlledDocResponse:
    org_id = authorized.principal.organisation.id
    doc = (
        await db.execute(
            select(ControlledDocument).where(
                ControlledDocument.organisation_id == org_id, ControlledDocument.id == doc_id
            )
        )
    ).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    doc.approval_status = "approved"
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="documents.file.approved",
        entity_type="controlled_document",
        entity_id=str(doc.id),
        metadata={"code": doc.code, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(doc)
    return ControlledDocResponse.model_validate(doc)


# --- Module 12: Shared Cross-Module Tasks ---

@router.get("/tasks", response_model=list[TaskResponse])
async def list_tasks(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("command_centre.overview.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[TaskResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(WorkspaceTask)
                .where(WorkspaceTask.organisation_id == org_id)
                .order_by(desc(WorkspaceTask.created_at))
            )
        )
        .scalars()
        .all()
    )
    return [TaskResponse.model_validate(r) for r in rows]


@router.post(
    "/tasks",
    response_model=TaskResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_task(
    request: Request,
    payload: TaskCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("projects.job.create"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> TaskResponse:
    org_id = authorized.principal.organisation.id
    code = await next_entity_code(
        db, model=WorkspaceTask, code_col=WorkspaceTask.code, org_id=org_id, prefix="TSK"
    )
    row = WorkspaceTask(
        organisation_id=org_id,
        code=code,
        title=payload.title.strip(),
        description=payload.description,
        module_code=payload.module_code,
        entity_type=payload.entity_type,
        entity_id=payload.entity_id,
        priority=payload.priority,
        status="todo",
        assigned_membership_id=authorized.principal.membership.id,
        due_date=payload.due_date,
        is_recurring=payload.is_recurring,
        recurrence_rule=payload.recurrence_rule,
        checklist=payload.checklist,
    )
    db.add(row)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="tasks.task.created",
        entity_type="workspace_task",
        entity_id=str(row.id),
        metadata={"code": row.code, "priority": row.priority, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(row)
    return TaskResponse.model_validate(row)


@router.patch(
    "/tasks/{task_id}",
    response_model=TaskResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def update_task(
    request: Request,
    task_id: uuid.UUID,
    payload: TaskUpdate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("projects.job.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> TaskResponse:
    org_id = authorized.principal.organisation.id
    row = (
        await db.execute(
            select(WorkspaceTask).where(WorkspaceTask.organisation_id == org_id, WorkspaceTask.id == task_id)
        )
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
    if payload.status is not None:
        row.status = payload.status
    if payload.priority is not None:
        row.priority = payload.priority
    if payload.checklist is not None:
        row.checklist = payload.checklist
    if payload.comment:
        comments = list(row.comments)
        comments.append({"author": authorized.principal.user.full_name, "text": payload.comment.strip()})
        row.comments = comments
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="tasks.task.updated",
        entity_type="workspace_task",
        entity_id=str(row.id),
        metadata={"code": row.code, "status": row.status, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(row)
    return TaskResponse.model_validate(row)


# --- Module 15: Reusable Approval Engine ---

@router.get("/approvals", response_model=list[ApprovalResponse])
async def list_approvals(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("command_centre.overview.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[ApprovalResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(ApprovalRequest)
                .where(ApprovalRequest.organisation_id == org_id)
                .order_by(desc(ApprovalRequest.created_at))
            )
        )
        .scalars()
        .all()
    )
    return [ApprovalResponse.model_validate(r) for r in rows]


@router.post(
    "/approvals",
    response_model=ApprovalResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def submit_approval_request(
    request: Request,
    payload: ApprovalCreate,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("command_centre.overview.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> ApprovalResponse:
    try:
        req = await SharedPlatformService.submit_approval(
            db,
            authorized=authorized,
            approval_type=payload.approval_type,
            entity_type=payload.entity_type,
            entity_id=payload.entity_id,
            title=payload.title,
            summary=payload.summary,
            amount=payload.amount,
            audit_ctx=_ctx(request),
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    return ApprovalResponse.model_validate(req)


@router.post(
    "/approvals/{approval_id}/decide",
    response_model=ApprovalResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def decide_approval_request(
    request: Request,
    approval_id: uuid.UUID,
    payload: ApprovalDecisionRequest,
    authorized: Annotated[
        AuthorizedPrincipal,
        Depends(require_permissions("commercial.quotation.approve", "procurement.purchase_order.approve", match_all=False)),
    ],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> ApprovalResponse:
    try:
        req = await SharedPlatformService.decide_approval(
            db,
            authorized=authorized,
            approval_id=approval_id,
            decision=payload.decision,
            decision_notes=payload.decision_notes,
            audit_ctx=_ctx(request),
        )
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return ApprovalResponse.model_validate(req)


# --- Module 16: Notifications & Automations & AI & Integrations ---

@router.get("/notifications", response_model=list[NotificationResponse])
async def list_notifications(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("command_centre.overview.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[NotificationResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(NotificationItem)
                .where(NotificationItem.organisation_id == org_id)
                .order_by(desc(NotificationItem.created_at))
                .limit(100)
            )
        )
        .scalars()
        .all()
    )
    return [NotificationResponse.model_validate(r) for r in rows]


@router.post(
    "/notifications/{notification_id}/read",
    response_model=NotificationResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def mark_notification_read(
    notification_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("command_centre.overview.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> NotificationResponse:
    org_id = authorized.principal.organisation.id
    note = (
        await db.execute(
            select(NotificationItem).where(
                NotificationItem.organisation_id == org_id, NotificationItem.id == notification_id
            )
        )
    ).scalar_one_or_none()
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    note.is_read = True
    await db.commit()
    await db.refresh(note)
    return NotificationResponse.model_validate(note)


@router.get("/automations", response_model=list[AutomationRuleResponse])
async def list_automations(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("ai_automations.rule.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[AutomationRuleResponse]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(AutomationRule).where(AutomationRule.organisation_id == org_id).order_by(AutomationRule.code)
            )
        )
        .scalars()
        .all()
    )
    return [AutomationRuleResponse.model_validate(r) for r in rows]


@router.patch(
    "/automations/{rule_id}/toggle",
    response_model=AutomationRuleResponse,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def toggle_automation_rule(
    request: Request,
    rule_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("ai_automations.rule.manage"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> AutomationRuleResponse:
    org_id = authorized.principal.organisation.id
    rule = (
        await db.execute(
            select(AutomationRule).where(
                AutomationRule.organisation_id == org_id, AutomationRule.id == rule_id
            )
        )
    ).scalar_one_or_none()
    if rule is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Automation rule not found.")
    rule.is_enabled = not rule.is_enabled
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="automations.rule.toggled",
        entity_type="automation_rule",
        entity_id=str(rule.id),
        metadata={"code": rule.code, "is_enabled": rule.is_enabled, "request_id": str(ctx.request_id)},
    )
    await db.commit()
    await db.refresh(rule)
    return AutomationRuleResponse.model_validate(rule)


@router.post(
    "/automations/run-now",
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def run_automations_now(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("ai_automations.rule.manage"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, int]:
    return await AutomationEngineService.run_cycle_for_organisation(
        db,
        organisation_id=authorized.principal.organisation.id,
        actor_membership_id=authorized.principal.membership.id,
    )


@router.post(
    "/ai/assist",
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def run_ai_assist(
    payload: AiAssistRequest,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("ai_automations.rule.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    return await AiAssistService.analyze(
        db,
        authorized=authorized,
        settings=settings,
        mode=payload.mode,
        prompt=payload.prompt,
    )


@router.get("/integrations/status")
async def get_integrations_status(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("settings.workspace.read"))],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    adapters = inspect_integrations(settings)
    return {
        "adapters": [
            {
                "key": a.key,
                "name": a.name,
                "category": a.category,
                "status": a.status,
                "connected": a.connected,
                "summary": a.summary,
                "missing_requirements": list(a.missing_requirements),
                "documentation_ref": a.documentation_ref,
            }
            for a in adapters
        ]
    }


@router.post(
    "/integrations/test-smtp",
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def test_smtp_delivery(
    request: Request,
    payload: SmtpTestRequest,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("administration.organisation.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    client_ip = extract_client_ip(request)
    allowed, retry_after = await recovery_rate_limiter.check_and_record(
        [f"smtp_test:org:{authorized.principal.organisation.id}:{client_ip or 'unknown'}"],
        max_attempts=5,
        window_seconds=300,
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many SMTP diagnostic checks. Please wait before retrying.",
            headers={"Retry-After": str(retry_after)},
        )
    target = str(payload.recipient_email or authorized.principal.user.email)
    sent, detail = await UserRecoveryService.send_test_email(
        settings=settings,
        recipient_email=target,
    )
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=authorized.principal.organisation.id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="integrations.smtp.tested",
        entity_type="integration",
        entity_id="smtp",
        request_id=ctx.request_id,
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
        metadata={"sent": sent},
    )
    await db.commit()
    return {"sent": sent, "detail": detail}


@router.post(
    "/workspace/initialize-starter",
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def initialize_starter_workspace(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("administration.organisation.update"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, int]:
    return await initialize_adg_starter_workspace(
        db,
        organisation_id=authorized.principal.organisation.id,
        actor_membership_id=authorized.principal.membership.id,
    )


@router.get("/portal-links")
async def list_portal_links(
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("crm.client.read"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> list[dict[str, object]]:
    org_id = authorized.principal.organisation.id
    rows = (
        (
            await db.execute(
                select(ClientPortalLink)
                .where(ClientPortalLink.organisation_id == org_id)
                .order_by(desc(ClientPortalLink.created_at))
                .limit(100)
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": str(r.id),
            "portal_type": r.portal_type,
            "entity_id": str(r.entity_id),
            "label": r.label,
            "client_decision": r.client_decision,
            "client_decision_notes": r.client_decision_notes,
            "expires_at": r.expires_at.isoformat(),
            "revoked_at": r.revoked_at.isoformat() if r.revoked_at else None,
            "last_accessed_at": r.last_accessed_at.isoformat() if r.last_accessed_at else None,
            "decided_at": r.decided_at.isoformat() if r.decided_at else None,
        }
        for r in rows
    ]


@router.post(
    "/portal-links",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def create_portal_link(
    request: Request,
    payload: PortalLinkCreateRequest,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("commercial.quotation.export"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, object]:
    org_id = authorized.principal.organisation.id
    if payload.portal_type == "quotation":
        entity = (
            await db.execute(
                select(Quotation).where(Quotation.organisation_id == org_id, Quotation.id == payload.entity_id)
            )
        ).scalar_one_or_none()
    else:
        entity = (
            await db.execute(
                select(Project).where(Project.organisation_id == org_id, Project.id == payload.entity_id)
            )
        ).scalar_one_or_none()
    if entity is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{payload.portal_type.title()} not found.")

    raw_token = secrets.token_urlsafe(32)
    expires_at = datetime.now(UTC) + timedelta(days=payload.expires_days)
    link = ClientPortalLink(
        organisation_id=org_id,
        portal_type=payload.portal_type,
        entity_id=payload.entity_id,
        token_hash=hash_action_token(raw_token),
        label=payload.label.strip(),
        expires_at=expires_at,
        created_by_membership_id=authorized.principal.membership.id,
    )
    db.add(link)
    await db.flush()
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="portal.link.created",
        entity_type="client_portal_link",
        entity_id=str(link.id),
        request_id=ctx.request_id,
        ip_address=ctx.ip_address,
        user_agent=ctx.user_agent,
        metadata={"portal_type": payload.portal_type, "entity_id": str(payload.entity_id)},
    )
    await db.commit()
    return {
        "id": str(link.id),
        "portal_type": link.portal_type,
        "entity_id": str(link.entity_id),
        "label": link.label,
        "portal_path": f"/portal/{raw_token}",
        "expires_at": link.expires_at.isoformat(),
    }


@router.delete(
    "/portal-links/{link_id}",
    dependencies=[Depends(enforce_csrf_for_cookie_auth)],
)
async def revoke_portal_link(
    request: Request,
    link_id: uuid.UUID,
    authorized: Annotated[AuthorizedPrincipal, Depends(require_permissions("commercial.quotation.export"))],
    db: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, str]:
    org_id = authorized.principal.organisation.id
    link = (
        await db.execute(
            select(ClientPortalLink).where(
                ClientPortalLink.organisation_id == org_id, ClientPortalLink.id == link_id
            )
        )
    ).scalar_one_or_none()
    if link is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Portal link not found.")
    link.revoked_at = datetime.now(UTC)
    ctx = _ctx(request)
    await AuditLogRepository.record_event(
        db,
        organisation_id=org_id,
        actor_type="user",
        actor_membership_id=authorized.principal.membership.id,
        action="portal.link.revoked",
        entity_type="client_portal_link",
        entity_id=str(link.id),
        request_id=ctx.request_id,
    )
    await db.commit()
    return {"detail": "Client portal link revoked."}
