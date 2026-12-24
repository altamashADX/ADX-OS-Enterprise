"""Project management, procurement, inventory, production, and site operations ORM models."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class Project(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Execution project spanning design, fabrication, QA, installation, and handover."""

    __tablename__ = "projects"
    __table_args__ = (
        UniqueConstraint("organisation_id", "code", name="uq_projects_organisation_id_code"),
        UniqueConstraint("organisation_id", "id", name="uq_projects_organisation_id_id"),
        ForeignKeyConstraint(
            ["organisation_id", "customer_id"],
            ["crm_customers.organisation_id", "crm_customers.id"],
            name="fk_projects_org_customer",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "quotation_id"],
            ["commercial_quotations.organisation_id", "commercial_quotations.id"],
            name="fk_projects_org_quotation",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "stage IN ('brief', 'design', 'fabrication', 'qa', 'installation', 'handover', 'closed')",
            name="projects_stage_valid",
        ),
        CheckConstraint(
            "status IN ('in_progress', 'on_hold', 'delayed', 'completed', 'cancelled')",
            name="projects_status_valid",
        ),
        CheckConstraint(
            "progress_pct >= 0 AND progress_pct <= 100",
            name="projects_progress_range",
        ),
        Index("ix_projects_organisation_id_status", "organisation_id", "status"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    customer_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    quotation_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    name: Mapped[str] = mapped_column(String(220), nullable=False)
    scope_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    pillar: Mapped[str] = mapped_column(String(64), nullable=False, default="signage-branding")
    stage: Mapped[str] = mapped_column(
        String(24), nullable=False, default="brief", server_default=text("'brief'")
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="in_progress", server_default=text("'in_progress'")
    )
    budget_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    actual_cost: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    progress_pct: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    target_end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    actual_end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    manager_membership_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    site_address: Mapped[str | None] = mapped_column(String(260), nullable=True)

    milestones: Mapped[list[ProjectMilestone]] = relationship(
        back_populates="project", order_by="ProjectMilestone.sequence_order"
    )


class ProjectMilestone(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Project stage gate, Gantt milestone, variation order, or handover sign-off."""

    __tablename__ = "project_milestones"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organisation_id", "project_id"],
            ["projects.organisation_id", "projects.id"],
            name="fk_project_milestones_org_project",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "status IN ('pending', 'in_progress', 'completed', 'delayed')",
            name="project_milestones_status_valid",
        ),
        Index("ix_project_milestones_org_project", "organisation_id", "project_id", "sequence_order"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    project_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    sequence_order: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="pending", server_default=text("'pending'")
    )
    signoff_by_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )
    variation_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    project: Mapped[Project] = relationship(back_populates="milestones")


class Supplier(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Approved vendor / supplier directory entry."""

    __tablename__ = "procurement_suppliers"
    __table_args__ = (
        UniqueConstraint(
            "organisation_id", "code", name="uq_procurement_suppliers_organisation_id_code"
        ),
        UniqueConstraint(
            "organisation_id", "id", name="uq_procurement_suppliers_organisation_id_id"
        ),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(120), nullable=False)
    gstin: Mapped[str | None] = mapped_column(String(24), nullable=True)
    contact_person: Mapped[str | None] = mapped_column(String(140), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    city: Mapped[str | None] = mapped_column(String(120), nullable=True)
    payment_terms: Mapped[str | None] = mapped_column(String(120), nullable=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )


class PurchaseOrder(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Material purchase requisition, supplier PO, and GRN tracking record."""

    __tablename__ = "procurement_orders"
    __table_args__ = (
        UniqueConstraint(
            "organisation_id", "code", name="uq_procurement_orders_organisation_id_code"
        ),
        ForeignKeyConstraint(
            ["organisation_id", "supplier_id"],
            ["procurement_suppliers.organisation_id", "procurement_suppliers.id"],
            name="fk_procurement_orders_org_supplier",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "project_id"],
            ["projects.organisation_id", "projects.id"],
            name="fk_procurement_orders_org_project",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "order_type IN ('requisition', 'purchase_order')",
            name="procurement_order_type_valid",
        ),
        CheckConstraint(
            "status IN ('draft', 'pending_approval', 'approved', 'ordered', 'partial_grn', 'received', 'returned', 'cancelled')",
            name="procurement_order_status_valid",
        ),
        Index("ix_procurement_orders_org_status", "organisation_id", "status"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    order_type: Mapped[str] = mapped_column(
        String(24), nullable=False, default="requisition", server_default=text("'requisition'")
    )
    supplier_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    project_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="draft", server_default=text("'draft'")
    )
    expected_delivery_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    subtotal: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    gst_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    total_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    comparative_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    items_json: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    requested_by_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )
    approved_by_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )


class InventoryItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Inventory material catalogue SKU with warehouse stock and reservation levels."""

    __tablename__ = "inventory_items"
    __table_args__ = (
        UniqueConstraint("organisation_id", "sku", name="uq_inventory_items_organisation_id_sku"),
        UniqueConstraint("organisation_id", "id", name="uq_inventory_items_organisation_id_id"),
        CheckConstraint("quantity_on_hand >= 0", name="inventory_qty_on_hand_non_neg"),
        CheckConstraint("quantity_reserved >= 0", name="inventory_qty_reserved_non_neg"),
        Index("ix_inventory_items_org_category", "organisation_id", "category"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    sku: Mapped[str] = mapped_column(String(48), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    unit: Mapped[str] = mapped_column(String(24), nullable=False, default="sheet")
    warehouse_location: Mapped[str] = mapped_column(
        String(120), nullable=False, default="Kolkata Main Store"
    )
    bin_code: Mapped[str | None] = mapped_column(String(40), nullable=True)
    quantity_on_hand: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), nullable=False, default=Decimal("0.000"), server_default=text("0.000")
    )
    quantity_reserved: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), nullable=False, default=Decimal("0.000"), server_default=text("0.000")
    )
    reorder_level: Mapped[Decimal] = mapped_column(
        Numeric(12, 3), nullable=False, default=Decimal("10.000"), server_default=text("10.000")
    )
    avg_unit_cost: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )


class StockMovement(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Immutable-style inventory stock movement ledger entry."""

    __tablename__ = "inventory_movements"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organisation_id", "item_id"],
            ["inventory_items.organisation_id", "inventory_items.id"],
            name="fk_inventory_movements_org_item",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "project_id"],
            ["projects.organisation_id", "projects.id"],
            name="fk_inventory_movements_org_project",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "movement_type IN ('receipt_grn', 'issue', 'return', 'transfer', 'adjustment', 'reserve', 'reconciliation')",
            name="inventory_movement_type_valid",
        ),
        Index("ix_inventory_movements_org_item", "organisation_id", "item_id", "created_at"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    item_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    project_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    movement_type: Mapped[str] = mapped_column(String(24), nullable=False)
    quantity_delta: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    balance_after: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    reference_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    performed_by_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )


class ProductionWorkOrder(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Workshop fabrication / CNC / LED / print job card & QC record."""

    __tablename__ = "production_work_orders"
    __table_args__ = (
        UniqueConstraint(
            "organisation_id", "code", name="uq_production_work_orders_organisation_id_code"
        ),
        ForeignKeyConstraint(
            ["organisation_id", "project_id"],
            ["projects.organisation_id", "projects.id"],
            name="fk_production_wo_org_project",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "status IN ('planned', 'in_progress', 'rework', 'qc_pending', 'completed', 'on_hold')",
            name="production_wo_status_valid",
        ),
        Index("ix_production_wo_org_status", "organisation_id", "status"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    project_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    workflow_type: Mapped[str] = mapped_column(String(40), nullable=False, default="fabrication")
    machine_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    assigned_team_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    lead_membership_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="planned", server_default=text("'planned'")
    )
    planned_qty: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    completed_qty: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    scrap_qty: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    scheduled_start: Mapped[date | None] = mapped_column(Date, nullable=True)
    scheduled_end: Mapped[date | None] = mapped_column(Date, nullable=True)
    qc_notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class SiteDailyLog(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Mobile-ready site supervisor daily progress report, safety, and client sign-off."""

    __tablename__ = "site_daily_logs"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organisation_id", "project_id"],
            ["projects.organisation_id", "projects.id"],
            name="fk_site_daily_logs_org_project",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "client_approval_status IN ('pending', 'approved', 'action_required')",
            name="site_daily_log_approval_valid",
        ),
        Index("ix_site_daily_logs_org_project_date", "organisation_id", "project_id", "log_date"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    project_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    supervisor_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )
    log_date: Mapped[date] = mapped_column(Date, nullable=False)
    workers_present: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    progress_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    work_completed: Mapped[str] = mapped_column(Text, nullable=False)
    materials_consumed: Mapped[str | None] = mapped_column(Text, nullable=True)
    safety_observations: Mapped[str | None] = mapped_column(Text, nullable=True)
    issues_delays: Mapped[str | None] = mapped_column(Text, nullable=True)
    client_approval_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="pending", server_default=text("'pending'")
    )
    handover_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    photo_refs: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
