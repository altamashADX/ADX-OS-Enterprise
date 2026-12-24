-- ADX OS — Least-Privilege Application Runtime Database Role Provisioning
--
-- Purpose:
--   Separate schema/migration ownership (handled by the admin/migration user,
--   e.g. `adx_os_user`) from ordinary runtime API operations (`adx_os_app`).
--
-- Security rules:
--   - NO passwords or credentials are stored in this file. An operator must set
--     the runtime role password out-of-band (e.g. via `psql` `\password adx_os_app`
--     or secret manager) before switching `DATABASE_URL` to `adx_os_app`.
--   - `adx_os_app` is strictly NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOINHERIT,
--     NOREPLICATION, and NOBYPASSRLS.
--   - `audit_logs` receives SELECT and INSERT only (no UPDATE, DELETE, or TRUNCATE),
--     complementing Migration 004's `trg_audit_logs_prevent_mutation` trigger.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'adx_os_app') THEN
        CREATE ROLE adx_os_app WITH
            LOGIN
            NOSUPERUSER
            NOCREATEDB
            NOCREATEROLE
            NOINHERIT
            NOREPLICATION
            NOBYPASSRLS;
    ELSE
        ALTER ROLE adx_os_app WITH
            LOGIN
            NOSUPERUSER
            NOCREATEDB
            NOCREATEROLE
            NOINHERIT
            NOREPLICATION
            NOBYPASSRLS;
    END IF;
END
$$;

-- Restrict schema DDL from PUBLIC and allow runtime USAGE only.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO adx_os_app;

-- Reset explicit table grants on public tables for idempotent re-application.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM adx_os_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM adx_os_app;

-- Migration metadata: read-only for future readiness checks.
GRANT SELECT ON TABLE public.alembic_version TO adx_os_app;

-- Global permission catalogue: read-only at API runtime (seeded by admin/migration role).
GRANT SELECT ON TABLE public.permissions TO adx_os_app;

-- Tenant root: SELECT + UPDATE needed for PostgreSQL `SELECT ... FOR UPDATE` serialization locks.
GRANT SELECT, UPDATE ON TABLE public.organisations TO adx_os_app;

-- Operational identity, membership, role, and session tables (no DELETE needed at runtime).
GRANT SELECT, INSERT, UPDATE ON TABLE public.departments TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.users TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.organisation_memberships TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.roles TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.user_sessions TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.enquiries TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.cms_projects TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.cms_insights TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.cms_service_overrides TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.crm_customers TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.crm_contacts TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.sales_opportunities TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.crm_activities TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.estimation_rate_library TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.commercial_quotations TO adx_os_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.commercial_quotation_lines TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.projects TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.project_milestones TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.procurement_suppliers TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.procurement_orders TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.inventory_items TO adx_os_app;
GRANT SELECT, INSERT ON TABLE public.inventory_movements TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.production_work_orders TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.site_daily_logs TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.finance_records TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.government_tenders TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.workforce_employees TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.workforce_attendance TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.controlled_documents TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.workspace_tasks TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.approval_requests TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.notifications TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.automation_rules TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.organisation_sequences TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.user_action_tokens TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.webhook_endpoints TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.domain_outbox_events TO adx_os_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.client_portal_links TO adx_os_app;

-- Mapping tables supporting atomic sync/revocation in RBAC governance.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.role_permissions TO adx_os_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_roles TO adx_os_app;

-- Immutable append-only audit log: strictly SELECT and INSERT only.
GRANT SELECT, INSERT ON TABLE public.audit_logs TO adx_os_app;

-- Sequences (if any) are usage/select only.
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO adx_os_app;
