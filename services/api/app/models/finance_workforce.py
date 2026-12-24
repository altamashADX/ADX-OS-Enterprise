"""Finance operational ledger, tenders, workforce, documents, tasks, approvals, notifications & automations."""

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
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class FinanceLedgerEntry(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Operational billing, collections, payables & Tally-synced financial register."""

    __tablename__ = "finance_records"
    __table_args__ = (
        UniqueConstraint("organisation_id", "code", name="uq_finance_records_organisation_id_code"),
        ForeignKeyConstraint(
            ["organisation_id", "customer_id"],
            ["crm_customers.organisation_id", "crm_customers.id"],
            name="fk_finance_records_org_customer",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "supplier_id"],
            ["procurement_suppliers.organisation_id", "procurement_suppliers.id"],
            name="fk_finance_records_org_supplier",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "project_id"],
            ["projects.organisation_id", "projects.id"],
            name="fk_finance_records_org_project",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "quotation_id"],
            ["commercial_quotations.organisation_id", "commercial_quotations.id"],
            name="fk_finance_records_org_quotation",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "record_type IN ('invoice', 'proforma', 'advance', 'payable_bill', 'expense')",
            name="finance_record_type_valid",
        ),
        CheckConstraint(
            "status IN ('draft', 'issued', 'partial', 'paid', 'overdue', 'void')",
            name="finance_record_status_valid",
        ),
        Index("ix_finance_records_org_type_status", "organisation_id", "record_type", "status"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(48), nullable=False)
    record_type: Mapped[str] = mapped_column(String(24), nullable=False)
    customer_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    supplier_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    project_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    quotation_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    tally_voucher_ref: Mapped[str | None] = mapped_column(String(80), nullable=True)
    issue_date: Mapped[date] = mapped_column(Date, nullable=False)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    paid_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="draft", server_default=text("'draft'")
    )
    milestone_label: Mapped[str | None] = mapped_column(String(140), nullable=True)
    payment_history: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class GovernmentTender(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Public sector & PSU tender dossier and compliance tracker."""

    __tablename__ = "government_tenders"
    __table_args__ = (
        UniqueConstraint(
            "organisation_id", "code", name="uq_government_tenders_organisation_id_code"
        ),
        CheckConstraint(
            "status IN ('identified', 'preparing', 'compliance_review', 'submitted', 'awarded', 'lost', 'cancelled')",
            name="government_tender_status_valid",
        ),
        Index("ix_government_tenders_org_status", "organisation_id", "status"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(48), nullable=False)
    tender_number: Mapped[str] = mapped_column(String(120), nullable=False)
    authority_name: Mapped[str] = mapped_column(String(200), nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    emd_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    estimated_value: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    submission_deadline: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="preparing", server_default=text("'preparing'")
    )
    checklist: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    owner_membership_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class EmployeeProfile(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Workforce profile with department, designation, skills, and shift metadata."""

    __tablename__ = "workforce_employees"
    __table_args__ = (
        UniqueConstraint(
            "organisation_id", "employee_code", name="uq_workforce_employees_organisation_id_code"
        ),
        UniqueConstraint(
            "organisation_id", "id", name="uq_workforce_employees_organisation_id_id"
        ),
        CheckConstraint(
            "employment_type IN ('full_time', 'contract', 'site_crew')",
            name="workforce_employment_type_valid",
        ),
        CheckConstraint(
            "onboarding_status IN ('pending_activation', 'submitted', 'approved')",
            name="workforce_onboarding_status_valid",
        ),
        Index("ix_workforce_employees_org_active", "organisation_id", "is_active"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    employee_code: Mapped[str] = mapped_column(String(40), nullable=False)
    membership_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    department_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    designation: Mapped[str] = mapped_column(String(120), nullable=False)
    employment_type: Mapped[str] = mapped_column(
        String(24), nullable=False, default="full_time", server_default=text("'full_time'")
    )
    phone_masked: Mapped[str | None] = mapped_column(String(40), nullable=True)
    skills: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    shift_name: Mapped[str] = mapped_column(String(64), nullable=False, default="General Shift (09:30-18:30)")
    leave_balance_days: Mapped[int] = mapped_column(
        Integer, nullable=False, default=18, server_default=text("18")
    )
    onboarding_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="approved", server_default=text("'approved'")
    )
    onboarding_checklist: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )


class WorkforceAttendanceLog(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Employee attendance, timesheet hours, and leave tracking record."""

    __tablename__ = "workforce_attendance"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organisation_id", "employee_id"],
            ["workforce_employees.organisation_id", "workforce_employees.id"],
            name="fk_workforce_attendance_org_employee",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["organisation_id", "project_id"],
            ["projects.organisation_id", "projects.id"],
            name="fk_workforce_attendance_org_project",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "check_in_status IN ('present', 'absent', 'half_day', 'on_leave', 'site_duty')",
            name="workforce_attendance_status_valid",
        ),
        CheckConstraint(
            "leave_status IN ('none', 'pending', 'approved', 'rejected')",
            name="workforce_leave_status_valid",
        ),
        Index("ix_workforce_attendance_org_date", "organisation_id", "log_date"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    employee_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    log_date: Mapped[date] = mapped_column(Date, nullable=False)
    check_in_status: Mapped[str] = mapped_column(String(24), nullable=False, default="present")
    project_id: Mapped[uuid.UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    hours_worked: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, default=Decimal("8.00"), server_default=text("8.00")
    )
    overtime_hours: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, default=Decimal("0.00"), server_default=text("0.00")
    )
    leave_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="none", server_default=text("'none'")
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class ControlledDocument(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Controlled document management record with versioning, SHA-256, and approval gate."""

    __tablename__ = "controlled_documents"
    __table_args__ = (
        UniqueConstraint("organisation_id", "code", name="uq_controlled_documents_organisation_id_code"),
        CheckConstraint(
            "approval_status IN ('draft', 'pending_approval', 'approved', 'expired', 'archived')",
            name="controlled_document_status_valid",
        ),
        Index("ix_controlled_documents_org_folder", "organisation_id", "folder"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(48), nullable=False)
    folder: Mapped[str] = mapped_column(String(80), nullable=False)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    version_label: Mapped[str] = mapped_column(String(24), nullable=False, default="v1.0")
    original_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    storage_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    content_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    size_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sha256_hex: Mapped[str | None] = mapped_column(String(64), nullable=True)
    entity_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    entity_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    uploaded_by_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )
    approval_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="draft", server_default=text("'draft'")
    )
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)


class WorkspaceTask(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Cross-module shared task, subtask, checklist, reminder & escalation item."""

    __tablename__ = "workspace_tasks"
    __table_args__ = (
        UniqueConstraint("organisation_id", "code", name="uq_workspace_tasks_organisation_id_code"),
        CheckConstraint(
            "priority IN ('low', 'medium', 'high', 'critical')",
            name="workspace_task_priority_valid",
        ),
        CheckConstraint(
            "status IN ('todo', 'in_progress', 'blocked', 'review', 'done')",
            name="workspace_task_status_valid",
        ),
        Index("ix_workspace_tasks_org_status", "organisation_id", "status"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(48), nullable=False)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    module_code: Mapped[str] = mapped_column(String(48), nullable=False, default="projects")
    entity_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    entity_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    priority: Mapped[str] = mapped_column(
        String(16), nullable=False, default="medium", server_default=text("'medium'")
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="todo", server_default=text("'todo'")
    )
    assigned_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_recurring: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    recurrence_rule: Mapped[str | None] = mapped_column(String(80), nullable=True)
    checklist: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )
    comments: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb")
    )


class ApprovalRequest(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Central human-approval governance queue across all consequential actions."""

    __tablename__ = "approval_requests"
    __table_args__ = (
        UniqueConstraint("organisation_id", "code", name="uq_approval_requests_organisation_id_code"),
        CheckConstraint(
            "approval_type IN ('quotation', 'discount', 'purchase_order', 'payment', 'budget_change', 'stock_adjustment', 'variation_order', 'leave_request', 'tender_submit', 'document')",
            name="approval_request_type_valid",
        ),
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected', 'cancelled')",
            name="approval_request_status_valid",
        ),
        Index("ix_approval_requests_org_status", "organisation_id", "status"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(48), nullable=False)
    approval_type: Mapped[str] = mapped_column(String(32), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(64), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    amount: Mapped[Decimal | None] = mapped_column(Numeric(14, 2), nullable=True)
    requested_by_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="pending", server_default=text("'pending'")
    )
    reviewed_by_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    decision_notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class NotificationItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """In-app & email-adapter notification feed scoped to organisation & membership."""

    __tablename__ = "notifications"
    __table_args__ = (
        Index("ix_notifications_org_read", "organisation_id", "is_read", "created_at"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    recipient_membership_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), nullable=True
    )
    category: Mapped[str] = mapped_column(String(32), nullable=False, default="system")
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    entity_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    entity_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_read: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    channel: Mapped[str] = mapped_column(String(24), nullable=False, default="in_app")
    delivery_status: Mapped[str] = mapped_column(String(24), nullable=False, default="delivered")


class AutomationRule(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Configurable operational workflow automation & alert trigger rule."""

    __tablename__ = "automation_rules"
    __table_args__ = (
        UniqueConstraint("organisation_id", "code", name="uq_automation_rules_organisation_id_code"),
    )

    organisation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("organisations.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(48), nullable=False)
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    trigger_event: Mapped[str] = mapped_column(String(120), nullable=False)
    action_summary: Mapped[str] = mapped_column(Text, nullable=False)
    schedule_cron: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    config_json: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb")
    )
