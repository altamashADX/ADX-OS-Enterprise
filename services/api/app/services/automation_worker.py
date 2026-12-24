"""Background automation rule evaluator & outbox dispatch runner."""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import set_db_tenant_context
from app.models.finance_workforce import (
    ApprovalRequest,
    AutomationRule,
    FinanceLedgerEntry,
    NotificationItem,
    WorkspaceTask,
)
from app.models.operations import InventoryItem
from app.models.organisation import Organisation
from app.repositories.audit_log import AuditLogRepository
from app.services.shared_platform import OutboxService, SharedPlatformService, next_entity_code

logger = logging.getLogger("app.worker")


class AutomationEngineService:
    """Runs idempotent operational rule scans and outbox dispatch per organisation."""

    @staticmethod
    async def run_cycle_for_organisation(
        db: AsyncSession,
        *,
        organisation_id: uuid.UUID,
        actor_membership_id: uuid.UUID | None = None,
        now: datetime | None = None,
    ) -> dict[str, int]:
        current = now or datetime.now(UTC)
        today = current.date()
        await set_db_tenant_context(db, organisation_id)

        rules = (
            (
                await db.execute(
                    select(AutomationRule).where(
                        AutomationRule.organisation_id == organisation_id,
                        AutomationRule.is_enabled.is_(True),
                    )
                )
            )
            .scalars()
            .all()
        )
        enabled_triggers = {r.trigger_event for r in rules}

        low_stock_alerts = 0
        approval_escalations = 0
        invoices_marked_overdue = 0

        # Rule: Low inventory reorder alert
        if "inventory.below_reorder" in enabled_triggers:
            low_count = int(
                (
                    await db.execute(
                        select(func.count())
                        .select_from(InventoryItem)
                        .where(
                            InventoryItem.organisation_id == organisation_id,
                            InventoryItem.is_active.is_(True),
                            (InventoryItem.quantity_on_hand - InventoryItem.quantity_reserved)
                            <= InventoryItem.reorder_level,
                        )
                    )
                ).scalar_one()
            )
            if low_count > 0:
                alert_key = f"low_stock:{today.isoformat()}"
                exists = (
                    await db.execute(
                        select(NotificationItem.id).where(
                            NotificationItem.organisation_id == organisation_id,
                            NotificationItem.entity_type == "automation_digest",
                            NotificationItem.entity_id == alert_key,
                        )
                    )
                ).scalar_one_or_none()
                if exists is None:
                    await SharedPlatformService.create_notification(
                        db,
                        organisation_id=organisation_id,
                        category="inventory",
                        title=f"Low Stock Alert ({low_count} SKUs)",
                        message=f"{low_count} active inventory items are at or below reorder threshold.",
                        entity_type="automation_digest",
                        entity_id=alert_key,
                    )
                    low_stock_alerts = low_count

        # Rule: Approval escalation (>24h pending)
        if "approval.pending_24h" in enabled_triggers:
            cutoff = current - timedelta(hours=24)
            stale_approvals = (
                (
                    await db.execute(
                        select(ApprovalRequest).where(
                            ApprovalRequest.organisation_id == organisation_id,
                            ApprovalRequest.status == "pending",
                            ApprovalRequest.created_at <= cutoff,
                        )
                    )
                )
                .scalars()
                .all()
            )
            for req in stale_approvals:
                esc_key = f"approval_24h:{req.id}:{today.isoformat()}"
                exists = (
                    await db.execute(
                        select(NotificationItem.id).where(
                            NotificationItem.organisation_id == organisation_id,
                            NotificationItem.entity_type == "approval_escalation",
                            NotificationItem.entity_id == esc_key,
                        )
                    )
                ).scalar_one_or_none()
                if exists is None:
                    await SharedPlatformService.create_notification(
                        db,
                        organisation_id=organisation_id,
                        category="approval",
                        title=f"Approval Escalation: {req.code}",
                        message=f"{req.title} has been pending review for over 24 hours.",
                        entity_type="approval_escalation",
                        entity_id=esc_key,
                    )
                    approval_escalations += 1

        # Rule: Overdue receivable scan + reminder task
        if "finance.invoice_overdue" in enabled_triggers:
            overdue_rows = (
                (
                    await db.execute(
                        select(FinanceLedgerEntry)
                        .where(
                            FinanceLedgerEntry.organisation_id == organisation_id,
                            FinanceLedgerEntry.record_type.in_(["invoice", "proforma"]),
                            FinanceLedgerEntry.status.in_(["issued", "partial"]),
                            FinanceLedgerEntry.due_date.is_not(None),
                            FinanceLedgerEntry.due_date < today,
                        )
                        .with_for_update()
                    )
                )
                .scalars()
                .all()
            )
            for inv in overdue_rows:
                outstanding = inv.total_amount - inv.paid_amount
                if outstanding <= Decimal("0.00"):
                    continue
                inv.status = "overdue"
                invoices_marked_overdue += 1
                task_ref = f"overdue:{inv.id}"
                existing_task = (
                    await db.execute(
                        select(WorkspaceTask.id).where(
                            WorkspaceTask.organisation_id == organisation_id,
                            WorkspaceTask.entity_type == "finance_overdue",
                            WorkspaceTask.entity_id == task_ref,
                            WorkspaceTask.status != "done",
                        )
                    )
                ).scalar_one_or_none()
                if existing_task is None:
                    task_code = await next_entity_code(
                        db,
                        model=WorkspaceTask,
                        code_col=WorkspaceTask.code,
                        org_id=organisation_id,
                        prefix="TSK",
                    )
                    db.add(
                        WorkspaceTask(
                            organisation_id=organisation_id,
                            code=task_code,
                            title=f"Follow up overdue receivable {inv.code} (INR {outstanding:,.2f})",
                            description=f"Automated collection reminder triggered past due date {inv.due_date}.",
                            module_code="finance",
                            entity_type="finance_overdue",
                            entity_id=task_ref,
                            priority="high",
                            due_date=today + timedelta(days=2),
                            status="todo",
                        )
                    )
                await SharedPlatformService.create_notification(
                    db,
                    organisation_id=organisation_id,
                    category="finance",
                    title=f"Invoice Overdue: {inv.code}",
                    message=f"Receivable balance INR {outstanding:,.2f} is past due date ({inv.due_date}).",
                    entity_type="finance_record",
                    entity_id=str(inv.id),
                )

        # Update rule run timestamps cleanly
        for r in rules:
            r.last_run_at = current
            r.last_status = "completed"

        await AuditLogRepository.record_event(
            db,
            organisation_id=organisation_id,
            actor_type="user" if actor_membership_id else "worker",
            actor_membership_id=actor_membership_id,
            action="automations.cycle.executed",
            entity_type="organisation",
            entity_id=str(organisation_id),
            metadata={
                "rules_evaluated": len(rules),
                "low_stock_alerts": low_stock_alerts,
                "approval_escalations": approval_escalations,
                "invoices_marked_overdue": invoices_marked_overdue,
            },
        )
        await db.commit()

        # Dispatch transactional outbox events in its own commit cycle
        outbox_stats = await OutboxService.dispatch_pending(
            db,
            organisation_id=organisation_id,
            limit=50,
        )

        return {
            "rules_evaluated": len(rules),
            "low_stock_alerts": low_stock_alerts,
            "approval_escalations": approval_escalations,
            "invoices_marked_overdue": invoices_marked_overdue,
            "outbox_delivered": outbox_stats["delivered"],
            "outbox_retried": outbox_stats["retried"],
            "outbox_dead_lettered": outbox_stats["dead_lettered"],
        }

    @staticmethod
    async def run_all_active_organisations(db: AsyncSession) -> list[dict[str, object]]:
        orgs = (
            (await db.execute(select(Organisation).where(Organisation.is_active.is_(True))))
            .scalars()
            .all()
        )
        results: list[dict[str, object]] = []
        for org in orgs:
            try:
                stats = await AutomationEngineService.run_cycle_for_organisation(
                    db,
                    organisation_id=org.id,
                )
                results.append({"organisation_code": org.code, **stats})
            except Exception as exc:
                await db.rollback()
                logger.exception(
                    "worker.org_cycle_failed",
                    extra={"event": "worker.org_cycle_failed", "error_type": type(exc).__name__},
                )
        return results
