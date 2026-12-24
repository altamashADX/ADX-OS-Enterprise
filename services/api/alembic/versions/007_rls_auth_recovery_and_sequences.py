"""rls_auth_recovery_and_sequences

Implement:
1. PostgreSQL Row-Level Security (ENABLE + FORCE + tenant policies) across all tenant-owned tables.
2. Composite (organisation_id, *_id) foreign keys on 006 ERP child/parent references.
3. Per-organisation atomic sequential counters (`organisation_sequences`).
4. User invite & password reset single-use hashed tokens (`user_action_tokens`).
5. Transactional outbox & HMAC-SHA256 webhooks (`domain_outbox_events`, `webhook_endpoints`).
6. Indian CGST/SGST/IGST & tax-inclusive + parent revision columns on `commercial_quotations`.
7. Database-level append-only immutability trigger on `inventory_movements`.

Revision ID: 007
Revises: 006
Create Date: 2026-12-22 18:15:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "007"
down_revision: str | Sequence[str] | None = "006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_NEW_MUTABLE_TABLES_007: tuple[str, ...] = (
    "organisation_sequences",
    "user_action_tokens",
    "webhook_endpoints",
    "domain_outbox_events",
)

_STANDARD_RLS_TENANT_TABLES: tuple[str, ...] = (
    "roles",
    "role_permissions",
    "user_roles",
    "audit_logs",
    "enquiries",
    "cms_projects",
    "cms_insights",
    "cms_service_overrides",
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
    "organisation_sequences",
    "webhook_endpoints",
    "domain_outbox_events",
)


def upgrade() -> None:
    """Apply Migration 007: composite FKs, sequences, auth tokens, outbox, GST fields, and RLS."""
    # 1. Enquires composite identity unique constraint
    op.create_unique_constraint(
        "uq_enquiries_organisation_id_id",
        "enquiries",
        ["organisation_id", "id"],
    )

    # 2. Upgrade single-column cross-tenant FKs to composite (organisation_id, *_id) FKs
    fk_upgrades = [
        ("crm_customers", ("fk_crm_customers_source_enquiry_id_enquiries", "crm_customers_source_enquiry_id_fkey"), "fk_crm_customers_org_enquiry", ["organisation_id", "source_enquiry_id"], "enquiries", ["organisation_id", "id"]),
        ("sales_opportunities", ("fk_sales_opportunities_source_enquiry_id_enquiries", "sales_opportunities_source_enquiry_id_fkey"), "fk_sales_opportunities_org_enquiry", ["organisation_id", "source_enquiry_id"], "enquiries", ["organisation_id", "id"]),
        ("crm_activities", ("fk_crm_activities_customer_id_crm_customers", "crm_activities_customer_id_fkey"), "fk_crm_activities_org_customer", ["organisation_id", "customer_id"], "crm_customers", ["organisation_id", "id"]),
        ("crm_activities", ("fk_crm_activities_opportunity_id_sales_opportunities", "crm_activities_opportunity_id_fkey"), "fk_crm_activities_org_opportunity", ["organisation_id", "opportunity_id"], "sales_opportunities", ["organisation_id", "id"]),
        ("crm_activities", ("fk_crm_activities_enquiry_id_enquiries", "crm_activities_enquiry_id_fkey"), "fk_crm_activities_org_enquiry", ["organisation_id", "enquiry_id"], "enquiries", ["organisation_id", "id"]),
        ("commercial_quotations", ("fk_commercial_quotations_opportunity_id_sales_opportunities", "commercial_quotations_opportunity_id_fkey"), "fk_commercial_quotations_org_opportunity", ["organisation_id", "opportunity_id"], "sales_opportunities", ["organisation_id", "id"]),
        ("projects", ("fk_projects_quotation_id_commercial_quotations", "projects_quotation_id_fkey"), "fk_projects_org_quotation", ["organisation_id", "quotation_id"], "commercial_quotations", ["organisation_id", "id"]),
        ("procurement_orders", ("fk_procurement_orders_supplier_id_procurement_suppliers", "procurement_orders_supplier_id_fkey"), "fk_procurement_orders_org_supplier", ["organisation_id", "supplier_id"], "procurement_suppliers", ["organisation_id", "id"]),
        ("procurement_orders", ("fk_procurement_orders_project_id_projects", "procurement_orders_project_id_fkey"), "fk_procurement_orders_org_project", ["organisation_id", "project_id"], "projects", ["organisation_id", "id"]),
        ("inventory_movements", ("fk_inventory_movements_project_id_projects", "inventory_movements_project_id_fkey"), "fk_inventory_movements_org_project", ["organisation_id", "project_id"], "projects", ["organisation_id", "id"]),
        ("finance_records", ("fk_finance_records_customer_id_crm_customers", "finance_records_customer_id_fkey"), "fk_finance_records_org_customer", ["organisation_id", "customer_id"], "crm_customers", ["organisation_id", "id"]),
        ("finance_records", ("fk_finance_records_supplier_id_procurement_suppliers", "finance_records_supplier_id_fkey"), "fk_finance_records_org_supplier", ["organisation_id", "supplier_id"], "procurement_suppliers", ["organisation_id", "id"]),
        ("finance_records", ("fk_finance_records_project_id_projects", "finance_records_project_id_fkey"), "fk_finance_records_org_project", ["organisation_id", "project_id"], "projects", ["organisation_id", "id"]),
        ("finance_records", ("fk_finance_records_quotation_id_commercial_quotations", "finance_records_quotation_id_fkey"), "fk_finance_records_org_quotation", ["organisation_id", "quotation_id"], "commercial_quotations", ["organisation_id", "id"]),
        ("workforce_attendance", ("fk_workforce_attendance_project_id_projects", "workforce_attendance_project_id_fkey"), "fk_workforce_attendance_org_project", ["organisation_id", "project_id"], "projects", ["organisation_id", "id"]),
    ]
    for tbl, old_fks, new_fk, local_cols, ref_tbl, ref_cols in fk_upgrades:
        for old_fk in old_fks:
            op.execute(f"ALTER TABLE {tbl} DROP CONSTRAINT IF EXISTS {old_fk};")
        op.create_foreign_key(new_fk, tbl, ref_tbl, local_cols, ref_cols, ondelete="RESTRICT")

    # 3. Quotation CGST/SGST/IGST breakdown, tax-inclusive flag, and revision lineage
    op.add_column("commercial_quotations", sa.Column("parent_quotation_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column("commercial_quotations", sa.Column("tax_mode", sa.String(length=24), server_default=sa.text("'intra_state'"), nullable=False))
    op.add_column("commercial_quotations", sa.Column("is_tax_inclusive", sa.Boolean(), server_default=sa.text("false"), nullable=False))
    op.add_column("commercial_quotations", sa.Column("cgst_amount", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False))
    op.add_column("commercial_quotations", sa.Column("sgst_amount", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False))
    op.add_column("commercial_quotations", sa.Column("igst_amount", sa.Numeric(precision=14, scale=2), server_default=sa.text("0.00"), nullable=False))
    op.create_check_constraint(
        "commercial_quotation_tax_mode_valid",
        "commercial_quotations",
        "tax_mode IN ('intra_state', 'inter_state')",
    )

    # 4. Atomic sequence counters
    op.create_table(
        "organisation_sequences",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("organisation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("prefix", sa.String(length=24), nullable=False),
        sa.Column("current_val", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "prefix", name="uq_organisation_sequences_organisation_id_prefix"),
        sa.CheckConstraint("current_val >= 0", name="org_sequence_non_neg"),
    )

    # 5. User invite and password reset tokens
    op.create_table(
        "user_action_tokens",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organisation_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("purpose", sa.String(length=24), nullable=False),
        sa.Column("token_hash", sa.String(length=128), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash", name="uq_user_action_tokens_token_hash"),
        sa.CheckConstraint("purpose IN ('invite', 'password_reset')", name="user_action_token_purpose_valid"),
    )
    op.create_index("ix_user_action_tokens_user_purpose", "user_action_tokens", ["user_id", "purpose"])

    # 6. Outbox & signed webhooks
    op.create_table(
        "webhook_endpoints",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("organisation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("code", sa.String(length=48), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("target_url", sa.String(length=500), nullable=False),
        sa.Column("signing_secret", sa.String(length=160), nullable=False),
        sa.Column("subscribed_events", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organisation_id", "code", name="uq_webhook_endpoints_organisation_id_code"),
    )
    op.create_index("ix_webhook_endpoints_org_active", "webhook_endpoints", ["organisation_id", "is_active"])

    op.create_table(
        "domain_outbox_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("organisation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("event_type", sa.String(length=120), nullable=False),
        sa.Column("aggregate_type", sa.String(length=64), nullable=False),
        sa.Column("aggregate_id", sa.String(length=64), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=False),
        sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'pending'"), nullable=False),
        sa.Column("attempts", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("max_attempts", sa.Integer(), server_default=sa.text("5"), nullable=False),
        sa.Column("next_attempt_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error", sa.Text(), nullable=True),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("status IN ('pending', 'delivered', 'dead_letter')", name="domain_outbox_status_valid"),
    )
    op.create_index("ix_domain_outbox_org_status", "domain_outbox_events", ["organisation_id", "status", "created_at"])

    for tbl in _NEW_MUTABLE_TABLES_007:
        op.execute(
            f"CREATE TRIGGER trg_{tbl}_set_updated_at BEFORE UPDATE ON {tbl} "
            f"FOR EACH ROW EXECUTE FUNCTION set_updated_at();"
        )

    # 7. Append-only database trigger on inventory_movements
    op.execute(
        """
        CREATE OR REPLACE FUNCTION prevent_inventory_movement_mutation()
        RETURNS TRIGGER AS $$
        BEGIN
            RAISE EXCEPTION 'inventory_movements rows are append-only and cannot be modified or deleted'
                USING ERRCODE = '42501';
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    op.execute(
        """
        CREATE TRIGGER trg_inventory_movements_immutable
            BEFORE UPDATE OR DELETE ON inventory_movements
            FOR EACH ROW
            EXECUTE FUNCTION prevent_inventory_movement_mutation();
        """
    )

    # 8. Enable & Force PostgreSQL Row-Level Security across all tenant-scoped tables
    for tbl in _STANDARD_RLS_TENANT_TABLES:
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE {tbl} FORCE ROW LEVEL SECURITY;")
        op.execute(
            f"CREATE POLICY tenant_select_{tbl} ON {tbl} FOR SELECT "
            f"USING (current_user = 'adx_os_backup' OR organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);"
        )
        op.execute(
            f"CREATE POLICY tenant_insert_{tbl} ON {tbl} FOR INSERT "
            f"WITH CHECK (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);"
        )
        op.execute(
            f"CREATE POLICY tenant_update_{tbl} ON {tbl} FOR UPDATE "
            f"USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid) "
            f"WITH CHECK (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);"
        )
        op.execute(
            f"CREATE POLICY tenant_delete_{tbl} ON {tbl} FOR DELETE "
            f"USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);"
        )

    # Special user+org SELECT visibility on organisation_memberships & departments for pre-selection context loading
    op.execute("ALTER TABLE organisation_memberships ENABLE ROW LEVEL SECURITY;")
    op.execute("ALTER TABLE organisation_memberships FORCE ROW LEVEL SECURITY;")
    op.execute(
        "CREATE POLICY tenant_select_organisation_memberships ON organisation_memberships FOR SELECT "
        "USING (current_user = 'adx_os_backup' "
        "OR organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid "
        "OR user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);"
    )
    op.execute(
        "CREATE POLICY tenant_insert_organisation_memberships ON organisation_memberships FOR INSERT "
        "WITH CHECK (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);"
    )
    op.execute(
        "CREATE POLICY tenant_update_organisation_memberships ON organisation_memberships FOR UPDATE "
        "USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid) "
        "WITH CHECK (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);"
    )
    op.execute(
        "CREATE POLICY tenant_delete_organisation_memberships ON organisation_memberships FOR DELETE "
        "USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);"
    )

    op.execute("ALTER TABLE departments ENABLE ROW LEVEL SECURITY;")
    op.execute("ALTER TABLE departments FORCE ROW LEVEL SECURITY;")
    op.execute(
        "CREATE POLICY tenant_select_departments ON departments FOR SELECT "
        "USING (current_user = 'adx_os_backup' "
        "OR organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid "
        "OR EXISTS (SELECT 1 FROM organisation_memberships om WHERE om.department_id = departments.id AND om.user_id = NULLIF(current_setting('app.user_id', true), '')::uuid));"
    )
    op.execute(
        "CREATE POLICY tenant_insert_departments ON departments FOR INSERT "
        "WITH CHECK (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);"
    )
    op.execute(
        "CREATE POLICY tenant_update_departments ON departments FOR UPDATE "
        "USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid) "
        "WITH CHECK (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);"
    )
    op.execute(
        "CREATE POLICY tenant_delete_departments ON departments FOR DELETE "
        "USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);"
    )


def downgrade() -> None:
    """Revert Migration 007 cleanly."""
    for tbl in ("departments", "organisation_memberships", *reversed(_STANDARD_RLS_TENANT_TABLES)):
        op.execute(f"DROP POLICY IF EXISTS tenant_delete_{tbl} ON {tbl};")
        op.execute(f"DROP POLICY IF EXISTS tenant_update_{tbl} ON {tbl};")
        op.execute(f"DROP POLICY IF EXISTS tenant_insert_{tbl} ON {tbl};")
        op.execute(f"DROP POLICY IF EXISTS tenant_select_{tbl} ON {tbl};")
        op.execute(f"ALTER TABLE {tbl} NO FORCE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE {tbl} DISABLE ROW LEVEL SECURITY;")

    op.execute("DROP TRIGGER IF EXISTS trg_inventory_movements_immutable ON inventory_movements;")
    op.execute("DROP FUNCTION IF EXISTS prevent_inventory_movement_mutation();")

    for tbl in reversed(_NEW_MUTABLE_TABLES_007):
        op.execute(f"DROP TRIGGER IF EXISTS trg_{tbl}_set_updated_at ON {tbl};")

    op.drop_index("ix_domain_outbox_org_status", table_name="domain_outbox_events")
    op.drop_table("domain_outbox_events")
    op.drop_index("ix_webhook_endpoints_org_active", table_name="webhook_endpoints")
    op.drop_table("webhook_endpoints")
    op.drop_index("ix_user_action_tokens_user_purpose", table_name="user_action_tokens")
    op.drop_table("user_action_tokens")
    op.drop_table("organisation_sequences")

    op.drop_constraint("commercial_quotation_tax_mode_valid", "commercial_quotations", type_="check")
    op.drop_column("commercial_quotations", "igst_amount")
    op.drop_column("commercial_quotations", "sgst_amount")
    op.drop_column("commercial_quotations", "cgst_amount")
    op.drop_column("commercial_quotations", "is_tax_inclusive")
    op.drop_column("commercial_quotations", "tax_mode")
    op.drop_column("commercial_quotations", "parent_quotation_id")

    fk_reverts = [
        ("workforce_attendance", "fk_workforce_attendance_org_project", "fk_workforce_attendance_project_id_projects", ["project_id"], "projects", ["id"]),
        ("finance_records", "fk_finance_records_org_quotation", "fk_finance_records_quotation_id_commercial_quotations", ["quotation_id"], "commercial_quotations", ["id"]),
        ("finance_records", "fk_finance_records_org_project", "fk_finance_records_project_id_projects", ["project_id"], "projects", ["id"]),
        ("finance_records", "fk_finance_records_org_supplier", "fk_finance_records_supplier_id_procurement_suppliers", ["supplier_id"], "procurement_suppliers", ["id"]),
        ("finance_records", "fk_finance_records_org_customer", "fk_finance_records_customer_id_crm_customers", ["customer_id"], "crm_customers", ["id"]),
        ("inventory_movements", "fk_inventory_movements_org_project", "fk_inventory_movements_project_id_projects", ["project_id"], "projects", ["id"]),
        ("procurement_orders", "fk_procurement_orders_org_project", "fk_procurement_orders_project_id_projects", ["project_id"], "projects", ["id"]),
        ("procurement_orders", "fk_procurement_orders_org_supplier", "fk_procurement_orders_supplier_id_procurement_suppliers", ["supplier_id"], "procurement_suppliers", ["id"]),
        ("projects", "fk_projects_org_quotation", "fk_projects_quotation_id_commercial_quotations", ["quotation_id"], "commercial_quotations", ["id"]),
        ("commercial_quotations", "fk_commercial_quotations_org_opportunity", "fk_commercial_quotations_opportunity_id_sales_opportunities", ["opportunity_id"], "sales_opportunities", ["id"]),
        ("crm_activities", "fk_crm_activities_org_enquiry", "fk_crm_activities_enquiry_id_enquiries", ["enquiry_id"], "enquiries", ["id"]),
        ("crm_activities", "fk_crm_activities_org_opportunity", "fk_crm_activities_opportunity_id_sales_opportunities", ["opportunity_id"], "sales_opportunities", ["id"]),
        ("crm_activities", "fk_crm_activities_org_customer", "fk_crm_activities_customer_id_crm_customers", ["customer_id"], "crm_customers", ["id"]),
        ("sales_opportunities", "fk_sales_opportunities_org_enquiry", "fk_sales_opportunities_source_enquiry_id_enquiries", ["source_enquiry_id"], "enquiries", ["id"]),
        ("crm_customers", "fk_crm_customers_org_enquiry", "fk_crm_customers_source_enquiry_id_enquiries", ["source_enquiry_id"], "enquiries", ["id"]),
    ]
    for tbl, new_fk, old_fk, local_cols, ref_tbl, ref_cols in fk_reverts:
        op.drop_constraint(new_fk, tbl, type_="foreignkey")
        op.create_foreign_key(old_fk, tbl, ref_tbl, local_cols, ref_cols, ondelete="RESTRICT")

    op.drop_constraint("uq_enquiries_organisation_id_id", "enquiries", type_="unique")
