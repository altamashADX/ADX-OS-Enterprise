"""enterprise_erp_core

Add complete ADX OS enterprise business module tables (CRM, Sales, Estimation &
Quotations, Project Management, Procurement, Inventory, Production, Site
Operations, Finance Ledger, Government Tenders, Workforce/HR, Controlled
Documents, Shared Tasks, Approval Engine, Notifications, and Automation Rules).

Revision ID: 006
Revises: 005
Create Date: 2026-12-22 17:30:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "006"
down_revision: str | Sequence[str] | None = "005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_NEW_MUTABLE_TABLES: tuple[str, ...] = (
    "crm_customers",
    "crm_contacts",
    "sales_opportunities",
    "crm_activities",
    "estimation_rate_library",
    "commercial_quotations",
    "commercial_quotation_lines",
    "projects",
    "project_milestones",
    "procurement_suppliers",
    "procurement_orders",
    "inventory_items",
    "inventory_movements",
    "production_work_orders",
    "site_daily_logs",
    "finance_records",
    "government_tenders",
    "workforce_employees",
    "workforce_attendance",
    "controlled_documents",
    "workspace_tasks",
    "approval_requests",
    "notifications",
    "automation_rules",
)


def _std_cols() -> list[sa.Column[object]]:
    return [
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("organisation_id", postgresql.UUID(as_uuid=True), nullable=False),
    ]


def upgrade() -> None:
    """Create all enterprise ERP tables, indexes, constraints, and triggers."""
    op.create_table(
        "crm_customers",
        *_std_cols(),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("customer_type", sa.String(length=32), server_default=sa.text("'commercial'"), nullable=False),
        sa.Column("industry_sector", sa.String(length=120), nullable=False),
        sa.Column("gstin", sa.String(length=24), nullable=True),
        sa.Column("billing_address", sa.Text(), nullable=True),
        sa.Column("city", sa.String(length=120), nullable=True),
        sa.Column("state", sa.String(length=120), nullable=True),
        sa.Column("lead_source", sa.String(length=80), nullable=True),
        sa.Column("owner_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("source_enquiry_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'active'"), nullable=False),
        sa.Column("tags", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["source_enquiry_id"], ["enquiries.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_crm_customers_organisation_id_code"),
        sa.UniqueConstraint("organisation_id", "id", name="uq_crm_customers_organisation_id_id"),
        sa.CheckConstraint("customer_type IN ('enterprise', 'commercial', 'government', 'architectural')", name="crm_customer_type_valid"),
        sa.CheckConstraint("status IN ('active', 'inactive', 'on_hold')", name="crm_customer_status_valid"),
    )
    op.create_index("ix_crm_customers_organisation_id_status", "crm_customers", ["organisation_id", "status"])

    op.create_table(
        "crm_contacts",
        *_std_cols(),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("full_name", sa.String(length=160), nullable=False),
        sa.Column("designation", sa.String(length=120), nullable=True),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("phone", sa.String(length=40), nullable=True),
        sa.Column("is_primary", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organisation_id", "customer_id"], ["crm_customers.organisation_id", "crm_customers.id"], name="fk_crm_contacts_org_customer", ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_crm_contacts_organisation_id_customer_id", "crm_contacts", ["organisation_id", "customer_id"])

    op.create_table(
        "sales_opportunities",
        *_std_cols(),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_enquiry_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("title", sa.String(length=220), nullable=False),
        sa.Column("pillar", sa.String(length=64), nullable=False),
        sa.Column("stage", sa.String(length=32), server_default=sa.text("'qualification'"), nullable=False),
        sa.Column("probability_pct", sa.Integer(), server_default=sa.text("25"), nullable=False),
        sa.Column("estimated_value", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("expected_close_date", sa.Date(), nullable=True),
        sa.Column("owner_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("lost_reason", sa.String(length=240), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organisation_id", "customer_id"], ["crm_customers.organisation_id", "crm_customers.id"], name="fk_sales_opportunities_org_customer", ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["source_enquiry_id"], ["enquiries.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_sales_opportunities_organisation_id_code"),
        sa.UniqueConstraint("organisation_id", "id", name="uq_sales_opportunities_organisation_id_id"),
        sa.CheckConstraint("stage IN ('qualification', 'site_survey', 'estimation', 'proposal_sent', 'negotiation', 'won', 'lost')", name="sales_opportunity_stage_valid"),
        sa.CheckConstraint("probability_pct >= 0 AND probability_pct <= 100", name="sales_opportunity_prob_range"),
    )
    op.create_index("ix_sales_opportunities_organisation_id_stage", "sales_opportunities", ["organisation_id", "stage"])

    op.create_table(
        "crm_activities",
        *_std_cols(),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("opportunity_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("enquiry_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("activity_type", sa.String(length=24), nullable=False),
        sa.Column("subject", sa.String(length=200), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("outcome", sa.String(length=160), nullable=True),
        sa.Column("follow_up_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("logged_by_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("meta_json", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["customer_id"], ["crm_customers.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["opportunity_id"], ["sales_opportunities.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["enquiry_id"], ["enquiries.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("activity_type IN ('call', 'meeting', 'site_visit', 'follow_up', 'note')", name="crm_activity_type_valid"),
    )
    op.create_index("ix_crm_activities_organisation_id_created", "crm_activities", ["organisation_id", "created_at"])

    op.create_table(
        "estimation_rate_library",
        *_std_cols(),
        sa.Column("code", sa.String(length=48), nullable=False),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("specification", sa.Text(), nullable=True),
        sa.Column("unit", sa.String(length=24), nullable=False),
        sa.Column("material_rate", sa.Numeric(precision=12, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("labour_rate", sa.Numeric(precision=12, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_estimation_rate_library_organisation_id_code"),
    )
    op.create_index("ix_estimation_rate_library_org_category", "estimation_rate_library", ["organisation_id", "category"])

    op.create_table(
        "commercial_quotations",
        *_std_cols(),
        sa.Column("code", sa.String(length=48), nullable=False),
        sa.Column("revision_number", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("opportunity_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("project_title", sa.String(length=220), nullable=False),
        sa.Column("site_location", sa.String(length=200), nullable=False),
        sa.Column("work_category", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'draft'"), nullable=False),
        sa.Column("subtotal", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("manufacturing_cost", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("installation_cost", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("transport_cost", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("subcontractor_cost", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("overhead_pct", sa.Numeric(precision=5, scale=2), server_default=sa.text("5.00"), nullable=False),
        sa.Column("contingency_pct", sa.Numeric(precision=5, scale=2), server_default=sa.text("3.00"), nullable=False),
        sa.Column("margin_pct", sa.Numeric(precision=5, scale=2), server_default=sa.text("18.00"), nullable=False),
        sa.Column("discount_amount", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("gst_pct", sa.Numeric(precision=5, scale=2), server_default=sa.text("18.00"), nullable=False),
        sa.Column("taxable_total", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("gst_amount", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("grand_total", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("validity_days", sa.Integer(), server_default=sa.text("30"), nullable=False),
        sa.Column("terms_text", sa.Text(), nullable=True),
        sa.Column("prepared_by_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("approved_by_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("client_accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organisation_id", "customer_id"], ["crm_customers.organisation_id", "crm_customers.id"], name="fk_commercial_quotations_org_customer", ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["opportunity_id"], ["sales_opportunities.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_commercial_quotations_organisation_id_code"),
        sa.UniqueConstraint("organisation_id", "id", name="uq_commercial_quotations_organisation_id_id"),
        sa.CheckConstraint("status IN ('draft', 'pending_approval', 'approved', 'sent', 'accepted', 'rejected', 'revised')", name="commercial_quotation_status_valid"),
        sa.CheckConstraint("revision_number >= 1", name="commercial_quotation_rev_positive"),
    )
    op.create_index("ix_commercial_quotations_org_status", "commercial_quotations", ["organisation_id", "status"])

    op.create_table(
        "commercial_quotation_lines",
        *_std_cols(),
        sa.Column("quotation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("line_order", sa.Integer(), nullable=False),
        sa.Column("item_code", sa.String(length=48), nullable=True),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("description", sa.String(length=240), nullable=False),
        sa.Column("specification", sa.Text(), nullable=True),
        sa.Column("unit", sa.String(length=24), nullable=False),
        sa.Column("quantity", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column("length_val", sa.Numeric(precision=10, scale=3), nullable=True),
        sa.Column("width_val", sa.Numeric(precision=10, scale=3), nullable=True),
        sa.Column("material_rate", sa.Numeric(precision=12, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("labour_rate", sa.Numeric(precision=12, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("unit_rate", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("line_total", sa.Numeric(precision=14, scale=2), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organisation_id", "quotation_id"], ["commercial_quotations.organisation_id", "commercial_quotations.id"], name="fk_commercial_quotation_lines_org_quote", ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_commercial_quotation_lines_org_quote", "commercial_quotation_lines", ["organisation_id", "quotation_id", "line_order"])

    op.create_table(
        "projects",
        *_std_cols(),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("quotation_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("name", sa.String(length=220), nullable=False),
        sa.Column("scope_summary", sa.Text(), nullable=True),
        sa.Column("pillar", sa.String(length=64), nullable=False),
        sa.Column("stage", sa.String(length=24), server_default=sa.text("'brief'"), nullable=False),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'in_progress'"), nullable=False),
        sa.Column("budget_amount", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("actual_cost", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("progress_pct", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=True),
        sa.Column("target_end_date", sa.Date(), nullable=True),
        sa.Column("actual_end_date", sa.Date(), nullable=True),
        sa.Column("manager_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("site_address", sa.String(length=260), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organisation_id", "customer_id"], ["crm_customers.organisation_id", "crm_customers.id"], name="fk_projects_org_customer", ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["quotation_id"], ["commercial_quotations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_projects_organisation_id_code"),
        sa.UniqueConstraint("organisation_id", "id", name="uq_projects_organisation_id_id"),
        sa.CheckConstraint("stage IN ('brief', 'design', 'fabrication', 'qa', 'installation', 'handover', 'closed')", name="projects_stage_valid"),
        sa.CheckConstraint("status IN ('in_progress', 'on_hold', 'delayed', 'completed', 'cancelled')", name="projects_status_valid"),
        sa.CheckConstraint("progress_pct >= 0 AND progress_pct <= 100", name="projects_progress_range"),
    )
    op.create_index("ix_projects_organisation_id_status", "projects", ["organisation_id", "status"])

    op.create_table(
        "project_milestones",
        *_std_cols(),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("sequence_order", sa.Integer(), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=True),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'pending'"), nullable=False),
        sa.Column("signoff_by_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("variation_notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organisation_id", "project_id"], ["projects.organisation_id", "projects.id"], name="fk_project_milestones_org_project", ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("status IN ('pending', 'in_progress', 'completed', 'delayed')", name="project_milestones_status_valid"),
    )
    op.create_index("ix_project_milestones_org_project", "project_milestones", ["organisation_id", "project_id", "sequence_order"])

    op.create_table(
        "procurement_suppliers",
        *_std_cols(),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("category", sa.String(length=120), nullable=False),
        sa.Column("gstin", sa.String(length=24), nullable=True),
        sa.Column("contact_person", sa.String(length=140), nullable=True),
        sa.Column("phone", sa.String(length=40), nullable=True),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("city", sa.String(length=120), nullable=True),
        sa.Column("payment_terms", sa.String(length=120), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_procurement_suppliers_organisation_id_code"),
        sa.UniqueConstraint("organisation_id", "id", name="uq_procurement_suppliers_organisation_id_id"),
    )

    op.create_table(
        "procurement_orders",
        *_std_cols(),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("order_type", sa.String(length=24), server_default=sa.text("'requisition'"), nullable=False),
        sa.Column("supplier_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'draft'"), nullable=False),
        sa.Column("expected_delivery_date", sa.Date(), nullable=True),
        sa.Column("subtotal", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("gst_amount", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("total_amount", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("comparative_notes", sa.Text(), nullable=True),
        sa.Column("items_json", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("requested_by_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("approved_by_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["supplier_id"], ["procurement_suppliers.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_procurement_orders_organisation_id_code"),
        sa.CheckConstraint("order_type IN ('requisition', 'purchase_order')", name="procurement_order_type_valid"),
        sa.CheckConstraint("status IN ('draft', 'pending_approval', 'approved', 'ordered', 'partial_grn', 'received', 'returned', 'cancelled')", name="procurement_order_status_valid"),
    )
    op.create_index("ix_procurement_orders_org_status", "procurement_orders", ["organisation_id", "status"])

    op.create_table(
        "inventory_items",
        *_std_cols(),
        sa.Column("sku", sa.String(length=48), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("unit", sa.String(length=24), nullable=False),
        sa.Column("warehouse_location", sa.String(length=120), nullable=False),
        sa.Column("bin_code", sa.String(length=40), nullable=True),
        sa.Column("quantity_on_hand", sa.Numeric(precision=12, scale=3), server_default=sa.text("0.000"), nullable=False),
        sa.Column("quantity_reserved", sa.Numeric(precision=12, scale=3), server_default=sa.text("0.000"), nullable=False),
        sa.Column("reorder_level", sa.Numeric(precision=12, scale=3), server_default=sa.text("10.000"), nullable=False),
        sa.Column("avg_unit_cost", sa.Numeric(precision=12, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "sku", name="uq_inventory_items_organisation_id_sku"),
        sa.UniqueConstraint("organisation_id", "id", name="uq_inventory_items_organisation_id_id"),
        sa.CheckConstraint("quantity_on_hand >= 0", name="inventory_qty_on_hand_non_neg"),
        sa.CheckConstraint("quantity_reserved >= 0", name="inventory_qty_reserved_non_neg"),
    )
    op.create_index("ix_inventory_items_org_category", "inventory_items", ["organisation_id", "category"])

    op.create_table(
        "inventory_movements",
        *_std_cols(),
        sa.Column("item_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("movement_type", sa.String(length=24), nullable=False),
        sa.Column("quantity_delta", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column("balance_after", sa.Numeric(precision=12, scale=3), nullable=False),
        sa.Column("reference_code", sa.String(length=64), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("performed_by_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organisation_id", "item_id"], ["inventory_items.organisation_id", "inventory_items.id"], name="fk_inventory_movements_org_item", ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("movement_type IN ('receipt_grn', 'issue', 'return', 'transfer', 'adjustment', 'reserve', 'reconciliation')", name="inventory_movement_type_valid"),
    )
    op.create_index("ix_inventory_movements_org_item", "inventory_movements", ["organisation_id", "item_id", "created_at"])

    op.create_table(
        "production_work_orders",
        *_std_cols(),
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("workflow_type", sa.String(length=40), nullable=False),
        sa.Column("machine_name", sa.String(length=120), nullable=True),
        sa.Column("assigned_team_name", sa.String(length=120), nullable=True),
        sa.Column("lead_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'planned'"), nullable=False),
        sa.Column("planned_qty", sa.Integer(), nullable=False),
        sa.Column("completed_qty", sa.Integer(), nullable=False),
        sa.Column("scrap_qty", sa.Integer(), nullable=False),
        sa.Column("scheduled_start", sa.Date(), nullable=True),
        sa.Column("scheduled_end", sa.Date(), nullable=True),
        sa.Column("qc_notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organisation_id", "project_id"], ["projects.organisation_id", "projects.id"], name="fk_production_wo_org_project", ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_production_work_orders_organisation_id_code"),
        sa.CheckConstraint("status IN ('planned', 'in_progress', 'rework', 'qc_pending', 'completed', 'on_hold')", name="production_wo_status_valid"),
    )
    op.create_index("ix_production_wo_org_status", "production_work_orders", ["organisation_id", "status"])

    op.create_table(
        "site_daily_logs",
        *_std_cols(),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("supervisor_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("log_date", sa.Date(), nullable=False),
        sa.Column("workers_present", sa.Integer(), nullable=False),
        sa.Column("progress_pct", sa.Integer(), nullable=False),
        sa.Column("work_completed", sa.Text(), nullable=False),
        sa.Column("materials_consumed", sa.Text(), nullable=True),
        sa.Column("safety_observations", sa.Text(), nullable=True),
        sa.Column("issues_delays", sa.Text(), nullable=True),
        sa.Column("client_approval_status", sa.String(length=24), server_default=sa.text("'pending'"), nullable=False),
        sa.Column("handover_notes", sa.Text(), nullable=True),
        sa.Column("photo_refs", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organisation_id", "project_id"], ["projects.organisation_id", "projects.id"], name="fk_site_daily_logs_org_project", ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("client_approval_status IN ('pending', 'approved', 'action_required')", name="site_daily_log_approval_valid"),
    )
    op.create_index("ix_site_daily_logs_org_project_date", "site_daily_logs", ["organisation_id", "project_id", "log_date"])

    op.create_table(
        "finance_records",
        *_std_cols(),
        sa.Column("code", sa.String(length=48), nullable=False),
        sa.Column("record_type", sa.String(length=24), nullable=False),
        sa.Column("customer_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("supplier_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("quotation_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("tally_voucher_ref", sa.String(length=80), nullable=True),
        sa.Column("issue_date", sa.Date(), nullable=False),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("total_amount", sa.Numeric(precision=14, scale=2), nullable=False),
        sa.Column("paid_amount", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'draft'"), nullable=False),
        sa.Column("milestone_label", sa.String(length=140), nullable=True),
        sa.Column("payment_history", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["customer_id"], ["crm_customers.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["supplier_id"], ["procurement_suppliers.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["quotation_id"], ["commercial_quotations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_finance_records_organisation_id_code"),
        sa.CheckConstraint("record_type IN ('invoice', 'proforma', 'advance', 'payable_bill', 'expense')", name="finance_record_type_valid"),
        sa.CheckConstraint("status IN ('draft', 'issued', 'partial', 'paid', 'overdue', 'void')", name="finance_record_status_valid"),
    )
    op.create_index("ix_finance_records_org_type_status", "finance_records", ["organisation_id", "record_type", "status"])

    op.create_table(
        "government_tenders",
        *_std_cols(),
        sa.Column("code", sa.String(length=48), nullable=False),
        sa.Column("tender_number", sa.String(length=120), nullable=False),
        sa.Column("authority_name", sa.String(length=200), nullable=False),
        sa.Column("title", sa.String(length=240), nullable=False),
        sa.Column("emd_amount", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("estimated_value", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("submission_deadline", sa.Date(), nullable=True),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'preparing'"), nullable=False),
        sa.Column("checklist", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("owner_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_government_tenders_organisation_id_code"),
        sa.CheckConstraint("status IN ('identified', 'preparing', 'compliance_review', 'submitted', 'awarded', 'lost', 'cancelled')", name="government_tender_status_valid"),
    )
    op.create_index("ix_government_tenders_org_status", "government_tenders", ["organisation_id", "status"])

    op.create_table(
        "workforce_employees",
        *_std_cols(),
        sa.Column("employee_code", sa.String(length=40), nullable=False),
        sa.Column("membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("department_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("full_name", sa.String(length=160), nullable=False),
        sa.Column("designation", sa.String(length=120), nullable=False),
        sa.Column("employment_type", sa.String(length=24), server_default=sa.text("'full_time'"), nullable=False),
        sa.Column("phone_masked", sa.String(length=40), nullable=True),
        sa.Column("skills", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("shift_name", sa.String(length=64), nullable=False),
        sa.Column("leave_balance_days", sa.Integer(), server_default=sa.text("18"), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "employee_code", name="uq_workforce_employees_organisation_id_code"),
        sa.UniqueConstraint("organisation_id", "id", name="uq_workforce_employees_organisation_id_id"),
        sa.CheckConstraint("employment_type IN ('full_time', 'contract', 'site_crew')", name="workforce_employment_type_valid"),
    )
    op.create_index("ix_workforce_employees_org_active", "workforce_employees", ["organisation_id", "is_active"])

    op.create_table(
        "workforce_attendance",
        *_std_cols(),
        sa.Column("employee_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("log_date", sa.Date(), nullable=False),
        sa.Column("check_in_status", sa.String(length=24), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("hours_worked", sa.Numeric(precision=5, scale=2), server_default=sa.text("8.00"), nullable=False),
        sa.Column("overtime_hours", sa.Numeric(precision=5, scale=2), server_default=sa.text("0.00"), nullable=False),
        sa.Column("leave_status", sa.String(length=24), server_default=sa.text("'none'"), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organisation_id", "employee_id"], ["workforce_employees.organisation_id", "workforce_employees.id"], name="fk_workforce_attendance_org_employee", ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("check_in_status IN ('present', 'absent', 'half_day', 'on_leave', 'site_duty')", name="workforce_attendance_status_valid"),
        sa.CheckConstraint("leave_status IN ('none', 'pending', 'approved', 'rejected')", name="workforce_leave_status_valid"),
    )
    op.create_index("ix_workforce_attendance_org_date", "workforce_attendance", ["organisation_id", "log_date"])

    op.create_table(
        "controlled_documents",
        *_std_cols(),
        sa.Column("code", sa.String(length=48), nullable=False),
        sa.Column("folder", sa.String(length=80), nullable=False),
        sa.Column("title", sa.String(length=220), nullable=False),
        sa.Column("version_label", sa.String(length=24), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=True),
        sa.Column("storage_key", sa.String(length=255), nullable=True),
        sa.Column("content_type", sa.String(length=120), nullable=True),
        sa.Column("size_bytes", sa.Integer(), nullable=True),
        sa.Column("sha256_hex", sa.String(length=64), nullable=True),
        sa.Column("entity_type", sa.String(length=64), nullable=True),
        sa.Column("entity_id", sa.String(length=64), nullable=True),
        sa.Column("uploaded_by_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("approval_status", sa.String(length=24), server_default=sa.text("'draft'"), nullable=False),
        sa.Column("expiry_date", sa.Date(), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_controlled_documents_organisation_id_code"),
        sa.CheckConstraint("approval_status IN ('draft', 'pending_approval', 'approved', 'expired', 'archived')", name="controlled_document_status_valid"),
    )
    op.create_index("ix_controlled_documents_org_folder", "controlled_documents", ["organisation_id", "folder"])

    op.create_table(
        "workspace_tasks",
        *_std_cols(),
        sa.Column("code", sa.String(length=48), nullable=False),
        sa.Column("title", sa.String(length=220), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("module_code", sa.String(length=48), nullable=False),
        sa.Column("entity_type", sa.String(length=64), nullable=True),
        sa.Column("entity_id", sa.String(length=64), nullable=True),
        sa.Column("priority", sa.String(length=16), server_default=sa.text("'medium'"), nullable=False),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'todo'"), nullable=False),
        sa.Column("assigned_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("is_recurring", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("recurrence_rule", sa.String(length=80), nullable=True),
        sa.Column("checklist", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("comments", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_workspace_tasks_organisation_id_code"),
        sa.CheckConstraint("priority IN ('low', 'medium', 'high', 'critical')", name="workspace_task_priority_valid"),
        sa.CheckConstraint("status IN ('todo', 'in_progress', 'blocked', 'review', 'done')", name="workspace_task_status_valid"),
    )
    op.create_index("ix_workspace_tasks_org_status", "workspace_tasks", ["organisation_id", "status"])

    op.create_table(
        "approval_requests",
        *_std_cols(),
        sa.Column("code", sa.String(length=48), nullable=False),
        sa.Column("approval_type", sa.String(length=32), nullable=False),
        sa.Column("entity_type", sa.String(length=64), nullable=False),
        sa.Column("entity_id", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=220), nullable=False),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("amount", sa.Numeric(precision=14, scale=2), nullable=True),
        sa.Column("requested_by_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'pending'"), nullable=False),
        sa.Column("reviewed_by_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decision_notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_approval_requests_organisation_id_code"),
        sa.CheckConstraint("approval_type IN ('quotation', 'discount', 'purchase_order', 'payment', 'budget_change', 'stock_adjustment', 'variation_order', 'leave_request', 'tender_submit', 'document')", name="approval_request_type_valid"),
        sa.CheckConstraint("status IN ('pending', 'approved', 'rejected', 'cancelled')", name="approval_request_status_valid"),
    )
    op.create_index("ix_approval_requests_org_status", "approval_requests", ["organisation_id", "status"])

    op.create_table(
        "notifications",
        *_std_cols(),
        sa.Column("recipient_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("entity_type", sa.String(length=64), nullable=True),
        sa.Column("entity_id", sa.String(length=64), nullable=True),
        sa.Column("is_read", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("channel", sa.String(length=24), nullable=False),
        sa.Column("delivery_status", sa.String(length=24), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_notifications_org_read", "notifications", ["organisation_id", "is_read", "created_at"])

    op.create_table(
        "automation_rules",
        *_std_cols(),
        sa.Column("code", sa.String(length=48), nullable=False),
        sa.Column("name", sa.String(length=180), nullable=False),
        sa.Column("trigger_event", sa.String(length=120), nullable=False),
        sa.Column("action_summary", sa.Text(), nullable=False),
        sa.Column("schedule_cron", sa.String(length=64), nullable=True),
        sa.Column("is_enabled", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("last_run_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_status", sa.String(length=32), nullable=True),
        sa.Column("config_json", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_automation_rules_organisation_id_code"),
    )

    for tbl in _NEW_MUTABLE_TABLES:
        op.execute(
            f"CREATE TRIGGER trg_{tbl}_set_updated_at BEFORE UPDATE ON {tbl} "
            f"FOR EACH ROW EXECUTE FUNCTION set_updated_at();"
        )


def downgrade() -> None:
    """Drop all enterprise ERP tables cleanly in reverse dependency order."""
    for tbl in reversed(_NEW_MUTABLE_TABLES):
        op.execute(f"DROP TRIGGER IF EXISTS trg_{tbl}_set_updated_at ON {tbl};")

    op.drop_table("automation_rules")
    op.drop_index("ix_notifications_org_read", table_name="notifications")
    op.drop_table("notifications")
    op.drop_index("ix_approval_requests_org_status", table_name="approval_requests")
    op.drop_table("approval_requests")
    op.drop_index("ix_workspace_tasks_org_status", table_name="workspace_tasks")
    op.drop_table("workspace_tasks")
    op.drop_index("ix_controlled_documents_org_folder", table_name="controlled_documents")
    op.drop_table("controlled_documents")
    op.drop_index("ix_workforce_attendance_org_date", table_name="workforce_attendance")
    op.drop_table("workforce_attendance")
    op.drop_index("ix_workforce_employees_org_active", table_name="workforce_employees")
    op.drop_table("workforce_employees")
    op.drop_index("ix_government_tenders_org_status", table_name="government_tenders")
    op.drop_table("government_tenders")
    op.drop_index("ix_finance_records_org_type_status", table_name="finance_records")
    op.drop_table("finance_records")
    op.drop_index("ix_site_daily_logs_org_project_date", table_name="site_daily_logs")
    op.drop_table("site_daily_logs")
    op.drop_index("ix_production_wo_org_status", table_name="production_work_orders")
    op.drop_table("production_work_orders")
    op.drop_index("ix_inventory_movements_org_item", table_name="inventory_movements")
    op.drop_table("inventory_movements")
    op.drop_index("ix_inventory_items_org_category", table_name="inventory_items")
    op.drop_table("inventory_items")
    op.drop_index("ix_procurement_orders_org_status", table_name="procurement_orders")
    op.drop_table("procurement_orders")
    op.drop_table("procurement_suppliers")
    op.drop_index("ix_project_milestones_org_project", table_name="project_milestones")
    op.drop_table("project_milestones")
    op.drop_index("ix_projects_organisation_id_status", table_name="projects")
    op.drop_table("projects")
    op.drop_index("ix_commercial_quotation_lines_org_quote", table_name="commercial_quotation_lines")
    op.drop_table("commercial_quotation_lines")
    op.drop_index("ix_commercial_quotations_org_status", table_name="commercial_quotations")
    op.drop_table("commercial_quotations")
    op.drop_index("ix_estimation_rate_library_org_category", table_name="estimation_rate_library")
    op.drop_table("estimation_rate_library")
    op.drop_index("ix_crm_activities_organisation_id_created", table_name="crm_activities")
    op.drop_table("crm_activities")
    op.drop_index("ix_sales_opportunities_organisation_id_stage", table_name="sales_opportunities")
    op.drop_table("sales_opportunities")
    op.drop_index("ix_crm_contacts_organisation_id_customer_id", table_name="crm_contacts")
    op.drop_table("crm_contacts")
    op.drop_index("ix_crm_customers_organisation_id_status", table_name="crm_customers")
    op.drop_table("crm_customers")
