"""Permission-aware, tenant-scoped AI assistance and deterministic intelligence layer."""

from __future__ import annotations

import logging
from datetime import date, timedelta
from decimal import Decimal
from typing import Any

import httpx
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings

logger = logging.getLogger("app.ai_assist")
from app.models.crm_sales import SalesOpportunity
from app.models.enquiry import Enquiry
from app.models.estimation import Quotation
from app.models.finance_workforce import ApprovalRequest, FinanceLedgerEntry, GovernmentTender
from app.models.operations import InventoryItem, Project, PurchaseOrder
from app.services.rbac import AuthorizedPrincipal


class AiAssistService:
    """Delivers tenant-scoped operational insights without autonomous financial/legal execution."""

    @staticmethod
    async def analyze(
        session: AsyncSession,
        *,
        authorized: AuthorizedPrincipal,
        settings: Settings,
        mode: str,
        prompt: str | None = None,
    ) -> dict[str, Any]:
        org_id = authorized.principal.organisation.id
        perms = set(authorized.permissions)

        findings: list[dict[str, Any]] = []
        recommendations: list[dict[str, Any]] = []

        # Permission-gated operational queries (tenant-isolated by org_id)
        if "crm.enquiry.read" in perms or "command_centre.overview.read" in perms:
            new_enq_count = int(
                (
                    await session.execute(
                        select(func.count())
                        .select_from(Enquiry)
                        .where(Enquiry.organisation_id == org_id, Enquiry.status == "new")
                    )
                ).scalar_one()
            )
            open_opp_value = Decimal(
                str(
                    (
                        await session.execute(
                            select(func.coalesce(func.sum(SalesOpportunity.estimated_value), 0)).where(
                                SalesOpportunity.organisation_id == org_id,
                                SalesOpportunity.stage.notin_(["won", "lost"]),
                            )
                        )
                    ).scalar_one()
                )
            )
            findings.append(
                {
                    "domain": "sales_crm",
                    "title": "Pipeline & Enquiry Intake",
                    "detail": f"{new_enq_count} new enquiries awaiting qualification; active pipeline total INR {open_opp_value:,.2f}.",
                    "severity": "attention" if new_enq_count > 0 else "normal",
                }
            )
            if new_enq_count > 0:
                recommendations.append(
                    {
                        "action": "Assign and qualify new inbound enquiries within 4 hours",
                        "human_approval_required": False,
                        "module": "crm",
                    }
                )

        if "projects.job.read" in perms or "command_centre.exceptions.read" in perms:
            delayed_projects = int(
                (
                    await session.execute(
                        select(func.count())
                        .select_from(Project)
                        .where(
                            Project.organisation_id == org_id,
                            (Project.status == "delayed")
                            | (
                                (Project.target_end_date < date.today())
                                & (Project.status.notin_(["completed", "cancelled"]))
                            ),
                        )
                    )
                ).scalar_one()
            )
            findings.append(
                {
                    "domain": "projects",
                    "title": "Project Schedule Risk",
                    "detail": f"{delayed_projects} active projects flagged delayed or past target handover date.",
                    "severity": "high" if delayed_projects > 0 else "normal",
                }
            )
            if delayed_projects > 0:
                recommendations.append(
                    {
                        "action": "Review fabrication/site blockers and issue revised schedule milestones",
                        "human_approval_required": True,
                        "module": "projects",
                    }
                )

        if "procurement.requisition.read" in perms or "command_centre.exceptions.read" in perms:
            low_stock = int(
                (
                    await session.execute(
                        select(func.count())
                        .select_from(InventoryItem)
                        .where(
                            InventoryItem.organisation_id == org_id,
                            InventoryItem.is_active.is_(True),
                            (InventoryItem.quantity_on_hand - InventoryItem.quantity_reserved)
                            <= InventoryItem.reorder_level,
                        )
                    )
                ).scalar_one()
            )
            pending_pos = int(
                (
                    await session.execute(
                        select(func.count())
                        .select_from(PurchaseOrder)
                        .where(
                            PurchaseOrder.organisation_id == org_id,
                            PurchaseOrder.status == "pending_approval",
                        )
                    )
                ).scalar_one()
            )
            findings.append(
                {
                    "domain": "procurement_inventory",
                    "title": "Stock & Procurement Alerts",
                    "detail": f"{low_stock} SKUs at/below reorder point; {pending_pos} purchase orders awaiting human approval.",
                    "severity": "high" if low_stock > 0 or pending_pos > 0 else "normal",
                }
            )

        if "finance.invoice.read" in perms:
            overdue_inv = int(
                (
                    await session.execute(
                        select(func.count())
                        .select_from(FinanceLedgerEntry)
                        .where(
                            FinanceLedgerEntry.organisation_id == org_id,
                            FinanceLedgerEntry.record_type == "invoice",
                            FinanceLedgerEntry.status == "overdue",
                        )
                    )
                ).scalar_one()
            )
            findings.append(
                {
                    "domain": "finance",
                    "title": "Receivables & Ageing Risk",
                    "detail": f"{overdue_inv} issued invoices currently marked overdue.",
                    "severity": "high" if overdue_inv > 0 else "normal",
                }
            )

        if "commercial.quotation.read" in perms:
            pending_quotes = int(
                (
                    await session.execute(
                        select(func.count())
                        .select_from(Quotation)
                        .where(
                            Quotation.organisation_id == org_id,
                            Quotation.status == "pending_approval",
                        )
                    )
                ).scalar_one()
            )
            findings.append(
                {
                    "domain": "commercial",
                    "title": "Quotation Approval Queue",
                    "detail": f"{pending_quotes} commercial quotations awaiting management sign-off.",
                    "severity": "attention" if pending_quotes > 0 else "normal",
                }
            )

        pending_approvals = int(
            (
                await session.execute(
                    select(func.count())
                    .select_from(ApprovalRequest)
                    .where(
                        ApprovalRequest.organisation_id == org_id,
                        ApprovalRequest.status == "pending",
                    )
                )
            ).scalar_one()
        )
        upcoming_tenders = 0
        if "government_tenders.bid.read" in perms:
            upcoming_tenders = int(
                (
                    await session.execute(
                        select(func.count())
                        .select_from(GovernmentTender)
                        .where(
                            GovernmentTender.organisation_id == org_id,
                            GovernmentTender.submission_deadline.is_not(None),
                            GovernmentTender.submission_deadline <= date.today() + timedelta(days=14),
                            GovernmentTender.status.in_(["identified", "preparing", "compliance_review"]),
                        )
                    )
                ).scalar_one()
            )
            if upcoming_tenders > 0:
                findings.append(
                    {
                        "domain": "tenders",
                        "title": "Upcoming Tender Submissions",
                        "detail": f"{upcoming_tenders} active government tenders have submission deadlines within 14 days.",
                        "severity": "attention",
                    }
                )

        provider_configured = bool(settings.AI_PROVIDER_API_KEY)
        query_echo = (prompt or "").strip()
        summary_lines = [f["detail"] for f in findings]
        narrative = (
            " ".join(summary_lines)
            if summary_lines
            else "No accessible business risk findings under your current role permissions."
        )
        if query_echo:
            narrative = f"Query analysed for '{query_echo}' ({mode}): {narrative}"

        provider_mode = "deterministic_local"
        if provider_configured and summary_lines:
            try:
                base_url = settings.AI_PROVIDER_BASE_URL.rstrip("/")
                model_name = (
                    settings.AI_PROVIDER_MODEL
                    if settings.AI_PROVIDER_MODEL != "adx-deterministic-v1"
                    else "gpt-4o-mini"
                )
                sys_prompt = (
                    "You are ADX OS Executive Co-Pilot for a signage, fabrication, and infrastructure company. "
                    "Summarize the verified tenant metrics concisely with concrete operational next steps. "
                    "Never invent numbers not present in the context and remind that human sign-off is required."
                )
                user_ctx = (
                    f"Mode: {mode}\n"
                    f"User question: {query_echo or 'Operational briefing'}\n"
                    f"Verified metrics: {'; '.join(summary_lines)}\n"
                    f"Pending human approvals: {pending_approvals}"
                )
                async with httpx.AsyncClient(timeout=12.0) as client:
                    resp = await client.post(
                        f"{base_url}/chat/completions",
                        headers={
                            "Authorization": f"Bearer {settings.AI_PROVIDER_API_KEY}",
                            "Content-Type": "application/json",
                        },
                        json={
                            "model": model_name,
                            "temperature": 0.2,
                            "max_tokens": 350,
                            "messages": [
                                {"role": "system", "content": sys_prompt},
                                {"role": "user", "content": user_ctx},
                            ],
                        },
                    )
                    if resp.status_code == 200:
                        data = resp.json()
                        choices = data.get("choices") or []
                        content = choices[0].get("message", {}).get("content") if choices else None
                        if isinstance(content, str) and content.strip():
                            narrative = content.strip()[:2400]
                            provider_mode = "external_llm"
            except Exception as exc:
                logger.warning(
                    "ai_assist.external_fallback",
                    extra={"event": "ai_assist.external_fallback", "error_type": type(exc).__name__},
                )

        return {
            "provider_mode": provider_mode,
            "provider_configured": provider_configured,
            "mode": mode,
            "human_approval_required": True,
            "governance_notice": "AI Insights are strictly advisory. Financial postings, quotation releases, PO approvals, and contracts require explicit human sign-off.",
            "pending_approvals_count": pending_approvals,
            "narrative": narrative,
            "findings": findings,
            "recommendations": recommendations,
        }
