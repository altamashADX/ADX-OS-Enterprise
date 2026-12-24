"""Public enquiry intake, attachment validation, notification, and CRM service."""

from __future__ import annotations

import asyncio
import logging
import os
import re
import secrets
import smtplib
import time
import uuid
from datetime import UTC, datetime
from email.message import EmailMessage
from pathlib import Path
from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.session import set_db_tenant_context
from app.models.enquiry import Enquiry
from app.models.organisation import Organisation
from app.models.user import OrganisationMembership
from app.repositories.audit_log import AuditLogRepository
from app.schemas.enquiry import (
    EnquiryAdminUpdateRequest,
    EnquiryStatus,
    PublicEnquiryCreate,
)
from app.services.rbac import AuthorizedPrincipal
from app.services.rbac_governance import AuditRequestContext

logger = logging.getLogger("app.enquiries")

_ALLOWED_EXTENSIONS: frozenset[str] = frozenset(
    {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".dxf", ".dwg"}
)
_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


class EnquiryError(Exception):
    """Base domain error for enquiry processing."""

    def __init__(self, detail: str) -> None:
        super().__init__(detail)
        self.detail = detail


class EnquiryValidationError(EnquiryError):
    pass


class EnquirySpamError(EnquiryError):
    pass


class EnquiryNotFoundError(EnquiryError):
    pass


class EnquiryConfigError(EnquiryError):
    pass


def _sanitize_filename(raw_name: str) -> str:
    base = Path(raw_name).name.strip()
    cleaned = _SAFE_FILENAME_RE.sub("_", base).strip("._")
    return (cleaned or "attachment")[:180]


def _validate_attachment_bytes(
    *,
    filename: str,
    content_type: str | None,
    data: bytes,
    max_bytes: int,
) -> tuple[str, str]:
    if not data:
        raise EnquiryValidationError("Uploaded attachment is empty.")
    if len(data) > max_bytes:
        raise EnquiryValidationError(
            f"Attachment exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB."
        )

    safe_name = _sanitize_filename(filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in _ALLOWED_EXTENSIONS:
        raise EnquiryValidationError(
            "Unsupported attachment format. Allowed formats: PDF, PNG, JPG, WEBP, DXF, DWG."
        )

    # Magic-byte verification for common formats
    if ext == ".pdf" and not data.startswith(b"%PDF-"):
        raise EnquiryValidationError("Attachment file signature does not match PDF.")
    if ext == ".png" and not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise EnquiryValidationError("Attachment file signature does not match PNG.")
    if ext in {".jpg", ".jpeg"} and not data.startswith(b"\xff\xd8\xff"):
        raise EnquiryValidationError("Attachment file signature does not match JPEG.")
    if ext == ".webp" and not (data.startswith(b"RIFF") and data[8:12] == b"WEBP"):
        raise EnquiryValidationError("Attachment file signature does not match WEBP.")
    if ext == ".dwg" and not data.startswith(b"AC10"):
        raise EnquiryValidationError("Attachment file signature does not match DWG.")

    resolved_type = (content_type or "application/octet-stream").split(";")[0].strip()[:120]
    return safe_name, resolved_type


def _store_attachment_file(
    *,
    upload_dir: str,
    safe_name: str,
    data: bytes,
) -> str:
    ext = Path(safe_name).suffix.lower()
    storage_key = f"{datetime.now(UTC).strftime('%Y%m')}/{uuid.uuid4().hex}{ext}"
    root = Path(upload_dir).resolve()
    target = (root / storage_key).resolve()
    if root not in target.parents:
        raise EnquiryValidationError("Invalid attachment storage target.")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    if os.name == "posix":
        os.chmod(target, 0o600)
    return storage_key


def _strip_email_header(value: str) -> str:
    return value.replace("\r", " ").replace("\n", " ").strip()


def _send_smtp_notification_sync(
    *,
    settings: Settings,
    enquiry: Enquiry,
) -> bool:
    if not settings.SMTP_HOST or not settings.ENQUIRY_NOTIFICATION_TO:
        return False

    sender = _strip_email_header(
        settings.ENQUIRY_NOTIFICATION_FROM or settings.SMTP_USERNAME or "noreply@adgraphicscompany.com"
    )
    recipient = _strip_email_header(settings.ENQUIRY_NOTIFICATION_TO)

    msg = EmailMessage()
    msg["Subject"] = _strip_email_header(
        f"[ADG Enquiry {enquiry.reference_code}] {enquiry.service_required} — {enquiry.project_location}"
    )
    msg["From"] = sender
    msg["To"] = recipient
    if enquiry.email:
        msg["Reply-To"] = _strip_email_header(enquiry.email)

    body_lines = [
        f"Reference Code: {enquiry.reference_code}",
        f"Submitted At (UTC): {enquiry.created_at.isoformat()}",
        f"Name: {enquiry.name}",
        f"Phone: {enquiry.phone}",
        f"Company: {enquiry.company or '—'}",
        f"Email: {enquiry.email or '—'}",
        f"Service Required: {enquiry.service_required}",
        f"Project Location: {enquiry.project_location}",
        f"Approximate Dimensions: {enquiry.approximate_dimensions or '—'}",
        f"Indicative Budget: {enquiry.indicative_budget or '—'}",
        "",
        "Project Description:",
        enquiry.project_description,
        "",
        "Attribution:",
        f"Source URL: {enquiry.source_url or '—'}",
        f"Landing Page: {enquiry.landing_page or '—'}",
        f"UTM: {enquiry.utm_source or '—'} / {enquiry.utm_medium or '—'} / {enquiry.utm_campaign or '—'}",
    ]
    msg.set_content("\n".join(body_lines))

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as client:
        if settings.SMTP_USE_TLS:
            client.starttls()
        if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
            client.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
        client.send_message(msg)
    return True


class EnquiryService:
    """Service layer for public enquiry intake and CRM workflow."""

    @staticmethod
    async def submit_public_enquiry(
        session: AsyncSession,
        *,
        payload: PublicEnquiryCreate,
        settings: Settings,
        ip_address: str | None,
        user_agent: str | None,
        request_id: uuid.UUID | None,
        attachment: tuple[str, str | None, bytes] | None = None,
    ) -> tuple[Enquiry, bool]:
        if payload.website_url and payload.website_url.strip():
            raise EnquirySpamError("Unable to process submission.")

        if payload.form_rendered_at_ms is not None:
            now_ms = int(time.time() * 1000)
            elapsed = now_ms - payload.form_rendered_at_ms
            if 0 <= elapsed < 1200:
                raise EnquirySpamError("Please review your details before submitting.")

        org = (
            await session.execute(
                select(Organisation).where(
                    Organisation.code == settings.PUBLIC_ENQUIRY_ORG_CODE,
                    Organisation.is_active.is_(True),
                )
            )
        ).scalar_one_or_none()
        if org is None:
            raise EnquiryConfigError(
                "Enquiry intake target organisation is not initialised."
            )

        await set_db_tenant_context(session, org.id)

        att_name: str | None = None
        att_type: str | None = None
        att_size: int | None = None
        att_key: str | None = None
        if attachment is not None:
            raw_name, raw_ct, raw_bytes = attachment
            att_name, att_type = _validate_attachment_bytes(
                filename=raw_name,
                content_type=raw_ct,
                data=raw_bytes,
                max_bytes=settings.ENQUIRY_MAX_ATTACHMENT_BYTES,
            )
            att_size = len(raw_bytes)
            att_key = _store_attachment_file(
                upload_dir=settings.ENQUIRY_UPLOAD_DIR,
                safe_name=att_name,
                data=raw_bytes,
            )

        ref_code = f"ADG-ENQ-{datetime.now(UTC).strftime('%Y%m%d')}-{secrets.token_hex(3).upper()}"

        enquiry = Enquiry(
            organisation_id=org.id,
            reference_code=ref_code,
            name=payload.name,
            phone=payload.phone,
            company=payload.company,
            email=payload.email,
            service_required=payload.service_required,
            project_location=payload.project_location,
            approximate_dimensions=payload.approximate_dimensions,
            indicative_budget=payload.indicative_budget,
            project_description=payload.project_description,
            attachment_filename=att_name,
            attachment_content_type=att_type,
            attachment_size_bytes=att_size,
            attachment_storage_key=att_key,
            source_url=payload.source_url,
            landing_page=payload.landing_page,
            referrer=payload.referrer,
            utm_source=payload.utm_source,
            utm_medium=payload.utm_medium,
            utm_campaign=payload.utm_campaign,
            status="new",
            ip_address=ip_address,
            user_agent=(user_agent[:512] if user_agent else None),
        )
        session.add(enquiry)
        await session.flush()

        await AuditLogRepository.record_event(
            session,
            organisation_id=org.id,
            actor_type="system",
            action="public.enquiry.submitted",
            entity_type="enquiry",
            entity_id=str(enquiry.id),
            request_id=request_id,
            ip_address=ip_address,
            user_agent=user_agent,
            metadata={
                "reference_code": enquiry.reference_code,
                "service_required": enquiry.service_required,
                "project_location": enquiry.project_location,
                "utm_source": enquiry.utm_source,
                "has_attachment": bool(att_name),
            },
        )
        await session.commit()
        await session.refresh(enquiry)

        dispatched = False
        try:
            dispatched = await asyncio.to_thread(
                _send_smtp_notification_sync,
                settings=settings,
                enquiry=enquiry,
            )
        except Exception as exc:
            logger.warning(
                "public.enquiry.notification_failed",
                extra={
                    "event": "public.enquiry.notification_failed",
                    "reference_code": enquiry.reference_code,
                    "exception_type": type(exc).__name__,
                },
            )

        logger.info(
            "public.enquiry.persisted",
            extra={
                "event": "public.enquiry.persisted",
                "reference_code": enquiry.reference_code,
                "service_required": enquiry.service_required,
                "notification_dispatched": dispatched,
            },
        )
        return enquiry, dispatched

    @staticmethod
    async def list_enquiries(
        session: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        status_filter: EnquiryStatus | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[Enquiry], int]:
        org_id = authorized.principal.organisation.id
        base_stmt = select(Enquiry).where(Enquiry.organisation_id == org_id)
        count_stmt = select(func.count(Enquiry.id)).where(Enquiry.organisation_id == org_id)
        if status_filter is not None:
            base_stmt = base_stmt.where(Enquiry.status == status_filter)
            count_stmt = count_stmt.where(Enquiry.status == status_filter)

        total = int((await session.execute(count_stmt)).scalar_one() or 0)
        rows = (
            await session.execute(
                base_stmt.order_by(desc(Enquiry.created_at)).limit(limit).offset(offset)
            )
        ).scalars().all()
        return list(rows), total

    @staticmethod
    async def get_enquiry(
        session: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        enquiry_id: uuid.UUID,
    ) -> Enquiry:
        org_id = authorized.principal.organisation.id
        enquiry = (
            await session.execute(
                select(Enquiry).where(
                    Enquiry.organisation_id == org_id,
                    Enquiry.id == enquiry_id,
                )
            )
        ).scalar_one_or_none()
        if enquiry is None:
            raise EnquiryNotFoundError("Enquiry record not found.")
        return enquiry

    @staticmethod
    async def update_enquiry(
        session: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        enquiry_id: uuid.UUID,
        payload: EnquiryAdminUpdateRequest,
        audit_ctx: AuditRequestContext,
    ) -> Enquiry:
        org_id = authorized.principal.organisation.id
        enquiry = (
            await session.execute(
                select(Enquiry)
                .where(
                    Enquiry.organisation_id == org_id,
                    Enquiry.id == enquiry_id,
                )
                .with_for_update()
            )
        ).scalar_one_or_none()
        if enquiry is None:
            raise EnquiryNotFoundError("Enquiry record not found.")

        changed: dict[str, Any] = {}
        if payload.status is not None and payload.status != enquiry.status:
            changed["status"] = {"from": enquiry.status, "to": payload.status}
            enquiry.status = payload.status

        if payload.assigned_membership_id is not None:
            member = (
                await session.execute(
                    select(OrganisationMembership).where(
                        OrganisationMembership.organisation_id == org_id,
                        OrganisationMembership.id == payload.assigned_membership_id,
                    )
                )
            ).scalar_one_or_none()
            if member is None:
                raise EnquiryValidationError(
                    "Assigned membership does not belong to the active organisation."
                )
            changed["assigned_membership_id"] = str(member.id)
            enquiry.assigned_membership_id = member.id

        if payload.internal_notes is not None:
            changed["internal_notes_updated"] = True
            enquiry.internal_notes = payload.internal_notes

        await AuditLogRepository.record_event(
            session,
            organisation_id=org_id,
            actor_type="user",
            actor_membership_id=authorized.principal.membership.id,
            action="crm.enquiry.updated",
            entity_type="enquiry",
            entity_id=str(enquiry.id),
            request_id=audit_ctx.request_id,
            ip_address=audit_ctx.ip_address,
            user_agent=audit_ctx.user_agent,
            metadata={"reference_code": enquiry.reference_code, "changes": changed},
        )
        await session.commit()
        await session.refresh(enquiry)
        return enquiry
