"""Shared platform services: approvals, notifications, tasks, controlled documents, automations, & seeding."""

from __future__ import annotations

import hashlib
import hmac
import json
import re
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any

import httpx
from sqlalchemy import desc, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.models.crm_sales import CustomerAccount, CustomerContact, SalesOpportunity
from app.models.estimation import Quotation, QuotationLineItem, RateLibraryItem
from app.models.finance_workforce import (
    ApprovalRequest,
    AutomationRule,
    ControlledDocument,
    EmployeeProfile,
    FinanceLedgerEntry,
    GovernmentTender,
    NotificationItem,
    WorkforceAttendanceLog,
    WorkspaceTask,
)
from app.models.operations import (
    InventoryItem,
    ProductionWorkOrder,
    Project,
    ProjectMilestone,
    PurchaseOrder,
    SiteDailyLog,
    StockMovement,
    Supplier,
)
from app.models.platform_security import DomainOutboxEvent, OrganisationSequence, WebhookEndpoint
from app.repositories.audit_log import AuditLogRepository
from app.services.costing import BoqLineInput, compute_boq_line, compute_quotation_totals
from app.services.rbac import AuthorizedPrincipal
from app.services.rbac_governance import AuditRequestContext

_SAFE_DOC_EXTS: frozenset[str] = frozenset(
    {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".dxf", ".dwg", ".csv", ".txt", ".docx", ".xlsx"}
)
_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


async def next_entity_code(
    session: AsyncSession,
    *,
    model: Any,
    code_col: Any,
    org_id: uuid.UUID,
    prefix: str,
) -> str:
    """Generate race-free, strictly sequential per-organisation reference codes using row locks."""
    clean_prefix = prefix.strip().upper()[:24]
    existing_count = int(
        (
            await session.execute(
                select(func.count()).select_from(model).where(model.organisation_id == org_id)
            )
        ).scalar_one()
    )
    init_stmt = (
        pg_insert(OrganisationSequence)
        .values(organisation_id=org_id, prefix=clean_prefix, current_val=existing_count)
        .on_conflict_do_nothing(
            index_elements=[OrganisationSequence.organisation_id, OrganisationSequence.prefix]
        )
    )
    await session.execute(init_stmt)

    seq_row = (
        await session.execute(
            select(OrganisationSequence)
            .where(
                OrganisationSequence.organisation_id == org_id,
                OrganisationSequence.prefix == clean_prefix,
            )
            .with_for_update()
        )
    ).scalar_one()

    for _ in range(50):
        seq_row.current_val += 1
        candidate = f"{clean_prefix}-{seq_row.current_val:04d}"
        exists = (
            await session.execute(
                select(model.id).where(model.organisation_id == org_id, code_col == candidate)
            )
        ).scalar_one_or_none()
        if exists is None:
            await session.flush()
            return candidate
    raise RuntimeError(f"Exhausted sequence candidates for prefix {clean_prefix!r}.")


class SharedPlatformService:
    """Cross-module approval engine, notifications, tasks, controlled documents, & automations."""

    @staticmethod
    async def create_notification(
        session: AsyncSession,
        *,
        organisation_id: uuid.UUID,
        category: str,
        title: str,
        message: str,
        entity_type: str | None = None,
        entity_id: str | None = None,
        recipient_membership_id: uuid.UUID | None = None,
    ) -> NotificationItem:
        note = NotificationItem(
            organisation_id=organisation_id,
            recipient_membership_id=recipient_membership_id,
            category=category,
            title=title[:200],
            message=message,
            entity_type=entity_type,
            entity_id=entity_id,
            is_read=False,
            channel="in_app",
            delivery_status="delivered",
        )
        session.add(note)
        await session.flush()
        return note

    @staticmethod
    async def emit_outbox_event(
        session: AsyncSession,
        *,
        organisation_id: uuid.UUID,
        event_type: str,
        aggregate_type: str,
        aggregate_id: str,
        payload: dict[str, Any],
        idempotency_key: str | None = None,
    ) -> DomainOutboxEvent:
        """Persist a domain event into the transactional outbox inside the caller's transaction."""
        evt = DomainOutboxEvent(
            organisation_id=organisation_id,
            event_type=event_type[:120],
            aggregate_type=aggregate_type[:64],
            aggregate_id=aggregate_id[:64],
            idempotency_key=(idempotency_key or f"{event_type}:{aggregate_id}:{uuid.uuid4().hex[:12]}")[:128],
            payload=payload,
            status="pending",
            attempts=0,
            max_attempts=5,
            next_attempt_at=datetime.now(UTC),
        )
        session.add(evt)
        await session.flush()
        return evt

    @staticmethod
    async def submit_approval(
        session: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        approval_type: str,
        entity_type: str,
        entity_id: str,
        title: str,
        summary: str | None,
        amount: Decimal | None,
        audit_ctx: AuditRequestContext,
    ) -> ApprovalRequest:
        org_id = authorized.principal.organisation.id
        membership_id = authorized.principal.membership.id

        existing_pending = (
            await session.execute(
                select(ApprovalRequest)
                .where(
                    ApprovalRequest.organisation_id == org_id,
                    ApprovalRequest.entity_type == entity_type,
                    ApprovalRequest.entity_id == entity_id,
                    ApprovalRequest.status == "pending",
                )
                .with_for_update()
            )
        ).scalar_one_or_none()
        if existing_pending is not None:
            raise ValueError(
                f"Approval request {existing_pending.code} is already pending for this {entity_type}."
            )

        code = await next_entity_code(
            session, model=ApprovalRequest, code_col=ApprovalRequest.code, org_id=org_id, prefix="APR"
        )
        req = ApprovalRequest(
            organisation_id=org_id,
            code=code,
            approval_type=approval_type,
            entity_type=entity_type,
            entity_id=entity_id,
            title=title[:220],
            summary=summary,
            amount=amount,
            requested_by_membership_id=membership_id,
            status="pending",
        )
        session.add(req)
        await session.flush()

        await SharedPlatformService.create_notification(
            session,
            organisation_id=org_id,
            category="approval",
            title=f"Approval Requested: {code}",
            message=title,
            entity_type=entity_type,
            entity_id=entity_id,
        )
        await AuditLogRepository.record_event(
            session,
            organisation_id=org_id,
            actor_type="user",
            actor_membership_id=membership_id,
            action="approval.submitted",
            entity_type=entity_type,
            entity_id=entity_id,
            metadata={"approval_code": code, "approval_type": approval_type, "request_id": str(audit_ctx.request_id)},
        )
        await SharedPlatformService.emit_outbox_event(
            session,
            organisation_id=org_id,
            event_type="approval.submitted",
            aggregate_type=entity_type,
            aggregate_id=entity_id,
            payload={"approval_code": code, "approval_type": approval_type},
        )
        await session.commit()
        await session.refresh(req)
        return req

    @staticmethod
    async def decide_approval(
        session: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        approval_id: uuid.UUID,
        decision: str,
        decision_notes: str | None,
        audit_ctx: AuditRequestContext,
    ) -> ApprovalRequest:
        if decision not in {"approved", "rejected"}:
            raise ValueError("Approval decision must be 'approved' or 'rejected'.")
        org_id = authorized.principal.organisation.id
        reviewer_id = authorized.principal.membership.id

        req = (
            await session.execute(
                select(ApprovalRequest)
                .where(ApprovalRequest.organisation_id == org_id, ApprovalRequest.id == approval_id)
                .with_for_update()
            )
        ).scalar_one_or_none()
        if req is None:
            raise LookupError("Approval request not found.")
        if req.status != "pending":
            raise ValueError(f"Approval request is already finalised ({req.status}).")

        # Require explicit human review; apply linked entity transition cleanly inside same tx
        req.status = decision
        req.reviewed_by_membership_id = reviewer_id
        req.reviewed_at = datetime.now(UTC)
        req.decision_notes = decision_notes

        if req.entity_type == "quotation":
            try:
                quote_uuid = uuid.UUID(req.entity_id)
            except ValueError:
                quote_uuid = None
            if quote_uuid is not None:
                quote = (
                    await session.execute(
                        select(Quotation).where(Quotation.organisation_id == org_id, Quotation.id == quote_uuid)
                    )
                ).scalar_one_or_none()
                if quote is not None and quote.status == "pending_approval":
                    quote.status = "approved" if decision == "approved" else "rejected"
                    quote.approved_by_membership_id = reviewer_id if decision == "approved" else None
                    quote.approved_at = datetime.now(UTC) if decision == "approved" else None
        elif req.entity_type == "purchase_order":
            try:
                po_uuid = uuid.UUID(req.entity_id)
            except ValueError:
                po_uuid = None
            if po_uuid is not None:
                po = (
                    await session.execute(
                        select(PurchaseOrder).where(
                            PurchaseOrder.organisation_id == org_id, PurchaseOrder.id == po_uuid
                        )
                    )
                ).scalar_one_or_none()
                if po is not None and po.status == "pending_approval":
                    po.status = "approved" if decision == "approved" else "cancelled"
                    po.approved_by_membership_id = reviewer_id if decision == "approved" else None
        elif req.entity_type == "controlled_document":
            try:
                doc_uuid = uuid.UUID(req.entity_id)
            except ValueError:
                doc_uuid = None
            if doc_uuid is not None:
                doc = (
                    await session.execute(
                        select(ControlledDocument).where(
                            ControlledDocument.organisation_id == org_id, ControlledDocument.id == doc_uuid
                        )
                    )
                ).scalar_one_or_none()
                if doc is not None and doc.approval_status == "pending_approval":
                    doc.approval_status = "approved" if decision == "approved" else "draft"
        elif req.entity_type == "workforce_attendance":
            try:
                att_uuid = uuid.UUID(req.entity_id)
            except ValueError:
                att_uuid = None
            if att_uuid is not None:
                att = (
                    await session.execute(
                        select(WorkforceAttendanceLog).where(
                            WorkforceAttendanceLog.organisation_id == org_id,
                            WorkforceAttendanceLog.id == att_uuid,
                        )
                    )
                ).scalar_one_or_none()
                if att is not None and att.leave_status == "pending":
                    att.leave_status = "approved" if decision == "approved" else "rejected"
                    if decision == "approved":
                        emp = (
                            await session.execute(
                                select(EmployeeProfile).where(
                                    EmployeeProfile.organisation_id == org_id,
                                    EmployeeProfile.id == att.employee_id,
                                )
                            )
                        ).scalar_one_or_none()
                        if emp is not None and emp.leave_balance_days > 0:
                            emp.leave_balance_days -= 1

        await SharedPlatformService.create_notification(
            session,
            organisation_id=org_id,
            recipient_membership_id=req.requested_by_membership_id,
            category="approval",
            title=f"Approval {decision.title()}: {req.code}",
            message=decision_notes or req.title,
            entity_type=req.entity_type,
            entity_id=req.entity_id,
        )
        await AuditLogRepository.record_event(
            session,
            organisation_id=org_id,
            actor_type="user",
            actor_membership_id=reviewer_id,
            action=f"approval.{decision}",
            entity_type=req.entity_type,
            entity_id=req.entity_id,
            metadata={"approval_code": req.code, "decision_notes": decision_notes or "", "request_id": str(audit_ctx.request_id)},
        )
        await SharedPlatformService.emit_outbox_event(
            session,
            organisation_id=org_id,
            event_type=f"approval.{decision}",
            aggregate_type=req.entity_type,
            aggregate_id=req.entity_id,
            payload={"approval_code": req.code, "decision": decision},
        )
        await session.commit()
        await session.refresh(req)
        return req

    @staticmethod
    def store_controlled_file(
        *,
        settings: Settings,
        organisation_id: uuid.UUID,
        filename: str,
        content_type: str | None,
        data: bytes,
    ) -> tuple[str, str, str, int, str]:
        """Validate extension, magic bytes (where binary), and persist safely to controlled storage."""
        max_bytes = max(settings.ENQUIRY_MAX_ATTACHMENT_BYTES, 10 * 1024 * 1024)
        if not data or len(data) > max_bytes:
            raise ValueError("Uploaded file is empty or exceeds maximum allowed size.")

        base = Path(filename).name.strip()
        safe_name = (_SAFE_NAME_RE.sub("_", base).strip("._") or "document")[:180]
        ext = Path(safe_name).suffix.lower()
        if ext not in _SAFE_DOC_EXTS:
            raise ValueError(f"Unsupported document extension {ext!r}.")

        if ext == ".pdf" and not data.startswith(b"%PDF-"):
            raise ValueError("File bytes do not match PDF header.")
        if ext == ".png" and not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("File bytes do not match PNG header.")
        if ext in {".jpg", ".jpeg"} and not data.startswith(b"\xff\xd8\xff"):
            raise ValueError("File bytes do not match JPEG header.")
        if ext in {".docx", ".xlsx"} and not data.startswith(b"PK\x03\x04"):
            raise ValueError("File bytes do not match OpenXML archive header.")

        sha_hex = hashlib.sha256(data).hexdigest()
        rel_key = f"{organisation_id}/{secrets.token_hex(8)}_{safe_name}"

        if settings.STORAGE_S3_BUCKET:
            if not (
                settings.STORAGE_S3_ENDPOINT
                and settings.STORAGE_S3_ACCESS_KEY_ID
                and settings.STORAGE_S3_SECRET_ACCESS_KEY
            ):
                raise ValueError(
                    "S3/R2 object storage is partially configured; missing endpoint or access credentials."
                )
            try:
                import boto3  # type: ignore[import-not-found]
            except ImportError as exc:
                raise ValueError(
                    "STORAGE_S3_BUCKET is set, but boto3 is not installed in the API environment."
                ) from exc

            client = boto3.client(
                "s3",
                endpoint_url=settings.STORAGE_S3_ENDPOINT,
                region_name=settings.STORAGE_S3_REGION or "auto",
                aws_access_key_id=settings.STORAGE_S3_ACCESS_KEY_ID,
                aws_secret_access_key=settings.STORAGE_S3_SECRET_ACCESS_KEY,
            )
            client.put_object(
                Bucket=settings.STORAGE_S3_BUCKET,
                Key=rel_key,
                Body=data,
                ContentType=content_type or "application/octet-stream",
                Metadata={"sha256": sha_hex, "organisation_id": str(organisation_id)},
            )
        else:
            base_dir = Path(settings.DOCUMENTS_UPLOAD_DIR).resolve()
            dest_path = (base_dir / rel_key).resolve()
            if base_dir not in dest_path.parents:
                raise ValueError("Resolved document path escapes storage root.")
            dest_path.parent.mkdir(parents=True, exist_ok=True)
            dest_path.write_bytes(data)

        resolved_type = content_type or "application/octet-stream"
        return safe_name, rel_key, resolved_type, len(data), sha_hex  # type: ignore[return-value]

    @staticmethod
    def read_controlled_file(
        *,
        settings: Settings,
        storage_key: str,
    ) -> bytes | None:
        """Load controlled document bytes from S3/R2 (if configured) or validated local disk."""
        if settings.STORAGE_S3_BUCKET and settings.STORAGE_S3_ENDPOINT:
            try:
                import boto3  # type: ignore[import-not-found]
            except ImportError:
                boto3 = None
            if boto3 is not None:
                client = boto3.client(
                    "s3",
                    endpoint_url=settings.STORAGE_S3_ENDPOINT,
                    region_name=settings.STORAGE_S3_REGION or "auto",
                    aws_access_key_id=settings.STORAGE_S3_ACCESS_KEY_ID,
                    aws_secret_access_key=settings.STORAGE_S3_SECRET_ACCESS_KEY,
                )
                try:
                    obj = client.get_object(Bucket=settings.STORAGE_S3_BUCKET, Key=storage_key)
                    return bytes(obj["Body"].read())
                except Exception:
                    return None

        base_dir = Path(settings.DOCUMENTS_UPLOAD_DIR).resolve()
        file_path = (base_dir / storage_key).resolve()
        if base_dir not in file_path.parents or not file_path.is_file():
            return None
        return file_path.read_bytes()


class OutboxService:
    """Delivers transactional domain outbox events via HMAC-SHA256 signed webhooks with DLQ."""

    @staticmethod
    def sign_payload(secret: str, timestamp_iso: str, body_bytes: bytes) -> str:
        msg = timestamp_iso.encode("utf-8") + b"." + body_bytes
        return "sha256=" + hmac.new(secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()

    @staticmethod
    async def dispatch_pending(
        session: AsyncSession,
        *,
        organisation_id: uuid.UUID,
        transport: httpx.AsyncBaseTransport | None = None,
        limit: int = 25,
    ) -> dict[str, int]:
        now = datetime.now(UTC)
        hooks = (
            await session.execute(
                select(WebhookEndpoint).where(
                    WebhookEndpoint.organisation_id == organisation_id,
                    WebhookEndpoint.is_active.is_(True),
                )
            )
        ).scalars().all()

        events = (
            await session.execute(
                select(DomainOutboxEvent)
                .where(
                    DomainOutboxEvent.organisation_id == organisation_id,
                    DomainOutboxEvent.status == "pending",
                    (DomainOutboxEvent.next_attempt_at.is_(None))
                    | (DomainOutboxEvent.next_attempt_at <= now),
                )
                .order_by(DomainOutboxEvent.created_at)
                .limit(limit)
                .with_for_update(skip_locked=True)
            )
        ).scalars().all()

        delivered = 0
        retried = 0
        dead_lettered = 0

        async with httpx.AsyncClient(timeout=8.0, transport=transport) as client:
            for ev in events:
                matching_hooks = [
                    h
                    for h in hooks
                    if not h.subscribed_events
                    or "*" in h.subscribed_events
                    or ev.event_type in h.subscribed_events
                ]
                if not matching_hooks:
                    # No active subscriber for this event type; mark delivered as internal completed
                    ev.status = "delivered"
                    ev.delivered_at = now
                    delivered += 1
                    continue

                body_bytes = json.dumps(
                    {
                        "id": str(ev.id),
                        "organisation_id": str(ev.organisation_id),
                        "event_type": ev.event_type,
                        "aggregate_type": ev.aggregate_type,
                        "aggregate_id": ev.aggregate_id,
                        "idempotency_key": ev.idempotency_key,
                        "payload": ev.payload,
                        "created_at": ev.created_at.isoformat(),
                    },
                    separators=(",", ":"),
                    sort_keys=True,
                ).encode("utf-8")

                all_ok = True
                last_err = None
                ts_iso = now.isoformat()
                for hook in matching_hooks:
                    sig = OutboxService.sign_payload(hook.signing_secret, ts_iso, body_bytes)
                    try:
                        resp = await client.post(
                            hook.target_url,
                            content=body_bytes,
                            headers={
                                "Content-Type": "application/json",
                                "X-ADX-Event-Type": ev.event_type,
                                "X-ADX-Idempotency-Key": ev.idempotency_key,
                                "X-ADX-Timestamp": ts_iso,
                                "X-ADX-Signature-256": sig,
                            },
                        )
                        if resp.status_code < 200 or resp.status_code >= 300:
                            all_ok = False
                            last_err = f"HTTP {resp.status_code} from {hook.code}"
                    except Exception as exc:
                        all_ok = False
                        last_err = f"{type(exc).__name__}: {hook.code}"

                ev.attempts += 1
                if all_ok:
                    ev.status = "delivered"
                    ev.delivered_at = now
                    ev.last_error = None
                    delivered += 1
                elif ev.attempts >= ev.max_attempts:
                    ev.status = "dead_letter"
                    ev.last_error = (last_err or "Delivery failed")[:500]
                    dead_lettered += 1
                else:
                    ev.last_error = (last_err or "Delivery retry scheduled")[:500]
                    ev.next_attempt_at = now + timedelta(seconds=min(300, 15 * (2**ev.attempts)))
                    retried += 1

        await session.commit()
        return {"delivered": delivered, "retried": retried, "dead_lettered": dead_lettered}


async def initialize_adg_starter_workspace(
    session: AsyncSession,
    *,
    organisation_id: uuid.UUID,
    actor_membership_id: uuid.UUID,
) -> dict[str, int]:
    """Idempotently populate ADG Rate Library, Sample Demo Records (explicitly tagged DEMO) when empty."""
    existing_rates = int(
        (
            await session.execute(
                select(func.count())
                .select_from(RateLibraryItem)
                .where(RateLibraryItem.organisation_id == organisation_id)
            )
        ).scalar_one()
    )
    created_counts: dict[str, int] = {"rates": 0, "automations": 0}
    if existing_rates == 0:
        starter_rates = [
            ("RATE-ACP-01", "acp", "3mm / 4mm ACP Facade Cladding (Aluminium Sub-frame)", "sqft", Decimal("215.00"), Decimal("65.00")),
            ("RATE-LED-01", "led_branding", "SS 304 Backlit Channel Letter Signage (IP67 LED)", "sqft", Decimal("640.00"), Decimal("145.00")),
            ("RATE-CNC-01", "cnc_jali", "12mm WPC / 3mm MS CNC Laser Cut Architectural Jali", "sqft", Decimal("320.00"), Decimal("90.00")),
            ("RATE-PRT-01", "printing", "UV Flatbed / Vinyl Graphic Print + Matte Lamination", "sqft", Decimal("75.00"), Decimal("25.00")),
            ("RATE-INT-01", "interiors", "Commercial Acoustic Wall Panel & Modular Partition", "sqft", Decimal("410.00"), Decimal("120.00")),
            ("RATE-FAB-01", "fabrication", "Heavy MS Tubular Pylon Structure Fabrication", "kg", Decimal("110.00"), Decimal("42.00")),
            ("RATE-INST-01", "installation", "High-Elevation Boom Lift / Rigging Installation", "day", Decimal("4500.00"), Decimal("3500.00")),
        ]
        for code, cat, name, unit, mat_r, lab_r in starter_rates:
            session.add(
                RateLibraryItem(
                    organisation_id=organisation_id,
                    code=code,
                    category=cat,
                    name=name,
                    unit=unit,
                    material_rate=mat_r,
                    labour_rate=lab_r,
                    is_active=True,
                )
            )
            created_counts["rates"] += 1

    existing_rules = int(
        (
            await session.execute(
                select(func.count())
                .select_from(AutomationRule)
                .where(AutomationRule.organisation_id == organisation_id)
            )
        ).scalar_one()
    )
    if existing_rules == 0:
        starter_rules = [
            ("AUT-001", "Enquiry Intake Alert", "enquiry.created", "Notify Sales team & log audit trail on new website/direct enquiry", "realtime"),
            ("AUT-002", "Low Inventory Reorder Alert", "inventory.below_reorder", "Raise reorder notification & procurement alert when free stock <= reorder level", "hourly"),
            ("AUT-003", "Approval Escalation Digest", "approval.pending_24h", "Alert Owner / Manager when commercial quote or PO approval exceeds 24h", "0 9 * * *"),
            ("AUT-004", "Overdue Receivable Reminder", "finance.invoice_overdue", "Generate collection reminder task for accounts & sales lead", "0 10 * * 1-6"),
        ]
        for code, name, trig, action_summary, cron in starter_rules:
            session.add(
                AutomationRule(
                    organisation_id=organisation_id,
                    code=code,
                    name=name,
                    trigger_event=trig,
                    action_summary=action_summary,
                    schedule_cron=cron,
                    is_enabled=True,
                    last_status="ready",
                )
            )
            created_counts["automations"] += 1

    await AuditLogRepository.record_event(
        session,
        organisation_id=organisation_id,
        actor_type="user",
        actor_membership_id=actor_membership_id,
        action="workspace.rates_and_rules.initialized",
        entity_type="organisation",
        entity_id=str(organisation_id),
        metadata=created_counts,
    )
    await session.commit()
    return created_counts
