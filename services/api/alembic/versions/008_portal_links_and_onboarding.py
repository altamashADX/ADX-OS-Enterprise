"""portal_links_and_onboarding

Implement:
1. Tenant-scoped `client_portal_links` table with strict PostgreSQL RLS (plus token-hash scoped public lookup).
2. `workforce_employees.onboarding_status` and `workforce_employees.onboarding_checklist` for HR approval queue.

Revision ID: 008
Revises: 007
Create Date: 2026-12-24 20:40:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "008"
down_revision: str | Sequence[str] | None = "007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Apply Migration 008: client portal links and workforce onboarding status."""
    op.create_table(
        "client_portal_links",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("organisation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("portal_type", sa.String(length=24), nullable=False),
        sa.Column("entity_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("token_hash", sa.String(length=128), nullable=False),
        sa.Column("label", sa.String(length=160), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_accessed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("client_decision", sa.String(length=24), server_default=sa.text("'pending'"), nullable=False),
        sa.Column("client_decision_notes", sa.Text(), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decided_ip", sa.String(length=64), nullable=True),
        sa.Column("created_by_membership_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.ForeignKeyConstraint(["organisation_id"], ["organisations.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash", name="uq_client_portal_links_token_hash"),
        sa.CheckConstraint("portal_type IN ('quotation', 'project')", name="client_portal_link_type_valid"),
        sa.CheckConstraint(
            "client_decision IN ('pending', 'accepted', 'revision_requested')",
            name="client_portal_decision_valid",
        ),
    )
    op.create_index(
        "ix_client_portal_links_org_entity",
        "client_portal_links",
        ["organisation_id", "portal_type", "entity_id"],
    )
    op.execute(
        "CREATE TRIGGER trg_client_portal_links_set_updated_at "
        "BEFORE UPDATE ON client_portal_links FOR EACH ROW EXECUTE FUNCTION set_updated_at();"
    )

    op.execute("ALTER TABLE client_portal_links ENABLE ROW LEVEL SECURITY;")
    op.execute("ALTER TABLE client_portal_links FORCE ROW LEVEL SECURITY;")
    op.execute(
        "CREATE POLICY tenant_select_client_portal_links ON client_portal_links FOR SELECT "
        "USING (current_user = 'adx_os_backup' "
        "OR organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid "
        "OR token_hash = NULLIF(current_setting('app.portal_token_hash', true), ''));"
    )
    op.execute(
        "CREATE POLICY tenant_insert_client_portal_links ON client_portal_links FOR INSERT "
        "WITH CHECK (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);"
    )
    op.execute(
        "CREATE POLICY tenant_update_client_portal_links ON client_portal_links FOR UPDATE "
        "USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid "
        "OR token_hash = NULLIF(current_setting('app.portal_token_hash', true), '')) "
        "WITH CHECK (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid "
        "OR token_hash = NULLIF(current_setting('app.portal_token_hash', true), ''));"
    )
    op.execute(
        "CREATE POLICY tenant_delete_client_portal_links ON client_portal_links FOR DELETE "
        "USING (organisation_id = NULLIF(current_setting('app.organisation_id', true), '')::uuid);"
    )

    op.add_column(
        "workforce_employees",
        sa.Column(
            "onboarding_status",
            sa.String(length=24),
            server_default=sa.text("'approved'"),
            nullable=False,
        ),
    )
    op.add_column(
        "workforce_employees",
        sa.Column(
            "onboarding_checklist",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
    )
    op.create_check_constraint(
        "workforce_onboarding_status_valid",
        "workforce_employees",
        "onboarding_status IN ('pending_activation', 'submitted', 'approved')",
    )


def downgrade() -> None:
    """Revert Migration 008 cleanly."""
    op.drop_constraint("workforce_onboarding_status_valid", "workforce_employees", type_="check")
    op.drop_column("workforce_employees", "onboarding_checklist")
    op.drop_column("workforce_employees", "onboarding_status")

    for act in ("delete", "update", "insert", "select"):
        op.execute(f"DROP POLICY IF EXISTS tenant_{act}_client_portal_links ON client_portal_links;")
    op.execute("ALTER TABLE client_portal_links NO FORCE ROW LEVEL SECURITY;")
    op.execute("ALTER TABLE client_portal_links DISABLE ROW LEVEL SECURITY;")
    op.execute("DROP TRIGGER IF EXISTS trg_client_portal_links_set_updated_at ON client_portal_links;")
    op.drop_index("ix_client_portal_links_org_entity", table_name="client_portal_links")
    op.drop_table("client_portal_links")
