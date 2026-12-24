"""CMS service layer for portfolio projects, insights, and service SEO overrides."""

from __future__ import annotations

from sqlalchemy import asc, desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.cms import CmsInsight, CmsProject, CmsServiceOverride
from app.models.organisation import Organisation
from app.db.session import set_db_tenant_context
from app.repositories.audit_log import AuditLogRepository
from app.schemas.cms import (
    CmsInsightUpsertRequest,
    CmsProjectUpsertRequest,
    CmsServiceOverrideUpsertRequest,
)
from app.services.rbac import AuthorizedPrincipal
from app.services.rbac_governance import AuditRequestContext


class CmsService:
    """Tenant-scoped CMS management and public published queries."""

    @staticmethod
    async def list_public_projects(
        session: AsyncSession,
        *,
        org_code: str,
    ) -> list[CmsProject]:
        org = (
            await session.execute(
                select(Organisation).where(
                    Organisation.code == org_code,
                    Organisation.is_active.is_(True),
                )
            )
        ).scalar_one_or_none()
        if org is None:
            return []
        await set_db_tenant_context(session, org.id)
        rows = (
            await session.execute(
                select(CmsProject)
                .where(
                    CmsProject.organisation_id == org.id,
                    CmsProject.is_published.is_(True),
                )
                .order_by(asc(CmsProject.display_order), desc(CmsProject.updated_at))
            )
        ).scalars().all()
        return list(rows)

    @staticmethod
    async def list_public_insights(
        session: AsyncSession,
        *,
        org_code: str,
    ) -> list[CmsInsight]:
        org = (
            await session.execute(
                select(Organisation).where(
                    Organisation.code == org_code,
                    Organisation.is_active.is_(True),
                )
            )
        ).scalar_one_or_none()
        if org is None:
            return []
        await set_db_tenant_context(session, org.id)
        rows = (
            await session.execute(
                select(CmsInsight)
                .where(
                    CmsInsight.organisation_id == org.id,
                    CmsInsight.is_published.is_(True),
                )
                .order_by(desc(CmsInsight.published_at), desc(CmsInsight.updated_at))
            )
        ).scalars().all()
        return list(rows)

    @staticmethod
    async def list_admin_projects(
        session: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
    ) -> list[CmsProject]:
        rows = (
            await session.execute(
                select(CmsProject)
                .where(CmsProject.organisation_id == authorized.principal.organisation.id)
                .order_by(asc(CmsProject.display_order), desc(CmsProject.updated_at))
            )
        ).scalars().all()
        return list(rows)

    @staticmethod
    async def upsert_project(
        session: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        payload: CmsProjectUpsertRequest,
        audit_ctx: AuditRequestContext,
    ) -> CmsProject:
        org_id = authorized.principal.organisation.id
        existing = (
            await session.execute(
                select(CmsProject).where(
                    CmsProject.organisation_id == org_id,
                    CmsProject.slug == payload.slug,
                )
            )
        ).scalar_one_or_none()

        if existing is None:
            record = CmsProject(organisation_id=org_id, **payload.model_dump())
            session.add(record)
            action = "cms.project.created"
        else:
            for field, val in payload.model_dump().items():
                setattr(existing, field, val)
            record = existing
            action = "cms.project.updated"

        await session.flush()
        await AuditLogRepository.record_event(
            session,
            organisation_id=org_id,
            actor_type="user",
            actor_membership_id=authorized.principal.membership.id,
            action=action,
            entity_type="cms_project",
            entity_id=str(record.id),
            request_id=audit_ctx.request_id,
            ip_address=audit_ctx.ip_address,
            user_agent=audit_ctx.user_agent,
            metadata={"slug": record.slug, "is_published": record.is_published},
        )
        await session.commit()
        await session.refresh(record)
        return record

    @staticmethod
    async def list_admin_insights(
        session: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
    ) -> list[CmsInsight]:
        rows = (
            await session.execute(
                select(CmsInsight)
                .where(CmsInsight.organisation_id == authorized.principal.organisation.id)
                .order_by(desc(CmsInsight.updated_at))
            )
        ).scalars().all()
        return list(rows)

    @staticmethod
    async def upsert_insight(
        session: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        payload: CmsInsightUpsertRequest,
        audit_ctx: AuditRequestContext,
    ) -> CmsInsight:
        org_id = authorized.principal.organisation.id
        existing = (
            await session.execute(
                select(CmsInsight).where(
                    CmsInsight.organisation_id == org_id,
                    CmsInsight.slug == payload.slug,
                )
            )
        ).scalar_one_or_none()

        if existing is None:
            record = CmsInsight(organisation_id=org_id, **payload.model_dump())
            session.add(record)
            action = "cms.insight.created"
        else:
            for field, val in payload.model_dump().items():
                setattr(existing, field, val)
            record = existing
            action = "cms.insight.updated"

        await session.flush()
        await AuditLogRepository.record_event(
            session,
            organisation_id=org_id,
            actor_type="user",
            actor_membership_id=authorized.principal.membership.id,
            action=action,
            entity_type="cms_insight",
            entity_id=str(record.id),
            request_id=audit_ctx.request_id,
            ip_address=audit_ctx.ip_address,
            user_agent=audit_ctx.user_agent,
            metadata={"slug": record.slug, "is_published": record.is_published},
        )
        await session.commit()
        await session.refresh(record)
        return record

    @staticmethod
    async def list_admin_services(
        session: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
    ) -> list[CmsServiceOverride]:
        rows = (
            await session.execute(
                select(CmsServiceOverride)
                .where(
                    CmsServiceOverride.organisation_id
                    == authorized.principal.organisation.id
                )
                .order_by(asc(CmsServiceOverride.slug))
            )
        ).scalars().all()
        return list(rows)

    @staticmethod
    async def upsert_service_override(
        session: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        payload: CmsServiceOverrideUpsertRequest,
        audit_ctx: AuditRequestContext,
    ) -> CmsServiceOverride:
        org_id = authorized.principal.organisation.id
        existing = (
            await session.execute(
                select(CmsServiceOverride).where(
                    CmsServiceOverride.organisation_id == org_id,
                    CmsServiceOverride.slug == payload.slug,
                )
            )
        ).scalar_one_or_none()

        if existing is None:
            record = CmsServiceOverride(organisation_id=org_id, **payload.model_dump())
            session.add(record)
            action = "cms.service.created"
        else:
            for field, val in payload.model_dump().items():
                setattr(existing, field, val)
            record = existing
            action = "cms.service.updated"

        await session.flush()
        await AuditLogRepository.record_event(
            session,
            organisation_id=org_id,
            actor_type="user",
            actor_membership_id=authorized.principal.membership.id,
            action=action,
            entity_type="cms_service",
            entity_id=str(record.id),
            request_id=audit_ctx.request_id,
            ip_address=audit_ctx.ip_address,
            user_agent=audit_ctx.user_agent,
            metadata={"slug": record.slug, "is_published": record.is_published},
        )
        await session.commit()
        await session.refresh(record)
        return record
