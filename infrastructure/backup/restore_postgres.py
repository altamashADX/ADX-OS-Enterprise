"""Isolated PostgreSQL 16 backup verification, decryption, and restoration tool for ADX OS.

Security and safety invariants:
- Strictly restores into a newly created or verified-empty isolated database (catalog-wide
  emptiness across schemas, relations, materialized views, sequences, functions, custom
  types, extensions, and event triggers).
- Fail-closed destination identity: host-targeted and non-loopback restores require an
  explicit trusted allowlist (`allowed_targets` / `ADX_RESTORE_ALLOWED_TARGETS`), normalized
  DNS/IP validation against forbidden production hosts, PostgreSQL `system_identifier`
  checks, and server-level rejection of any instance hosting `adx_os`. Never accepts a
  boolean CLI bypass flag or unsafe default host/port.
- Never executes `DROP DATABASE`, `pg_restore --clean`, or `pg_restore --if-exists`.
- Never accepts raw private keys as CLI arguments or environment variables; reads
  decryption identities exclusively from a protected identity file or hidden TTY prompt
  (`getpass` rejecting `GetPassWarning`), avoiding on-disk identity materialization for
  prompted keys.
- Verifies POSIX 0600/0700 permissions fail-closed and inspects Windows NTFS ACLs via
  `icacls` (failing closed if broad non-owner principals hold access; Windows deployments
  without verifiable owner-restricted NTFS ACLs are unsupported).
- Streams decrypted dump payloads to `pg_restore` rather than loading full dumps in RAM.
- Note on abnormal termination: `try ... finally` and `SIGTERM`/`SIGHUP` handlers wipe
  temporary plaintext dumps and ephemeral files on normal errors and interrupts, whereas OS
  `SIGKILL` (`kill -9`) or sudden power loss cannot be intercepted in user space; inspect
  and delete any residual `adx_os_restore_*` temp directories after unclean termination.
"""

from __future__ import annotations

import argparse
import base64
import getpass
import hashlib
import ipaddress
import json
import logging
import os
import re
import secrets
import shutil
import signal
import socket
import stat
import subprocess
import sys
import tempfile
import warnings
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import IO, Any, Literal

try:
    import pyrage  # type: ignore[import-untyped]
except ImportError:  # pragma: no cover - optional when `age` CLI binary is installed
    pyrage = None  # type: ignore[assignment]

RestoreEnvironment = Literal["development", "test", "staging", "recovery"]
DecryptionBackend = Literal["auto", "cli", "pyrage"]
RoleVerifyMode = Literal["required", "if-present", "skip"]

TOOL_VERSION = "0.6.0-phase8.3.3.7"

_ALLOWED_ENVIRONMENTS: frozenset[str] = frozenset(
    {"development", "test", "staging", "recovery"}
)
_ALLOWED_SSL_MODES: frozenset[str] = frozenset(
    {"disable", "allow", "prefer", "require", "verify-ca", "verify-full"}
)
SslMode = Literal["disable", "allow", "prefer", "require", "verify-ca", "verify-full"]
_FORBIDDEN_TARGET_DBS: frozenset[str] = frozenset(
    {"adx_os", "postgres", "template0", "template1"}
)
_FORBIDDEN_CONTAINERS: frozenset[str] = frozenset({"adx_os_postgres"})
_FORBIDDEN_RESTORE_ROLES: frozenset[str] = frozenset({"adx_os_app", "adx_os_backup"})
_LOOPBACK_HOSTS: frozenset[str] = frozenset({"127.0.0.1", "localhost", "::1"})

_SAFE_DB_NAME_RE = re.compile(r"^[A-Za-z0-9_]+$")
_SAFE_HOST_RE = re.compile(r"^[A-Za-z0-9_.:-]+$")
_SAFE_CONTAINER_RE = re.compile(r"^[A-Za-z0-9_.-]+$")
_SAFE_USER_RE = re.compile(r"^[A-Za-z0-9_]+$")
_SAFE_REVISION_RE = re.compile(r"^[A-Za-z0-9_.-]+$")
_SHA256_HEX_RE = re.compile(r"^[0-9a-f]{64}$")

@dataclass(frozen=True, slots=True)
class _SchemaDelta:
    """Cumulative schema and least-privilege grant delta introduced by a migration revision."""

    tables: tuple[str, ...] = ()
    functions: tuple[str, ...] = ()
    triggers: tuple[tuple[str, str], ...] = ()
    indexes: tuple[str, ...] = ()
    foreign_keys: tuple[str, ...] = ()
    check_constraints: tuple[str, ...] = ()
    unique_constraints: tuple[str, ...] = ()
    removed_foreign_keys: tuple[str, ...] = ()
    app_table_grants: tuple[tuple[str, str], ...] = ()
    runtime_read_probe_tables: tuple[str, ...] = ()
    non_pii_count_tables: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True)
class _SchemaExpectation:
    """Resolved cumulative schema and grant expectations for a target Alembic revision."""

    revision: str
    tables: tuple[str, ...]
    functions: tuple[str, ...]
    triggers: tuple[tuple[str, str], ...]
    indexes: tuple[str, ...]
    foreign_keys: tuple[str, ...]
    check_constraints: tuple[str, ...]
    unique_constraints: tuple[str, ...]
    app_table_grants: tuple[tuple[str, str], ...]
    runtime_read_probe_tables: tuple[str, ...]
    non_pii_count_tables: tuple[str, ...]


_REV_004_DELTA = _SchemaDelta(
    tables=(
        "organisations",
        "departments",
        "roles",
        "permissions",
        "role_permissions",
        "users",
        "organisation_memberships",
        "user_roles",
        "user_sessions",
        "audit_logs",
        "alembic_version",
    ),
    functions=(
        "set_updated_at",
        "prevent_audit_log_mutation",
    ),
    triggers=(
        ("organisations", "trg_organisations_set_updated_at"),
        ("users", "trg_users_set_updated_at"),
        ("departments", "trg_departments_set_updated_at"),
        ("roles", "trg_roles_set_updated_at"),
        ("organisation_memberships", "trg_organisation_memberships_set_updated_at"),
        ("user_sessions", "trg_user_sessions_set_updated_at"),
        ("audit_logs", "trg_audit_logs_prevent_mutation"),
    ),
    indexes=(
        "ix_permissions_module",
        "ix_departments_organisation_id",
        "ix_roles_organisation_id",
        "ix_organisation_memberships_organisation_id_department_id",
        "ix_organisation_memberships_organisation_id_status",
        "ix_organisation_memberships_user_id_status",
        "ix_role_permissions_organisation_id_role_id",
        "ix_role_permissions_permission_id",
        "ix_audit_logs_metadata_gin",
        "ix_audit_logs_organisation_id_actor_created",
        "ix_audit_logs_organisation_id_created_at_desc",
        "ix_audit_logs_organisation_id_entity",
        "ix_user_roles_organisation_id_membership_id",
        "ix_user_roles_organisation_id_role_id",
        "ix_user_sessions_expires_at",
        "ix_user_sessions_token_family_id",
        "ix_user_sessions_user_id_revoked_at",
        "ix_user_sessions_active_organisation_id",
    ),
    foreign_keys=(
        "fk_departments_organisation_id_organisations",
        "fk_roles_organisation_id_organisations",
        "fk_organisation_memberships_org_department",
        "fk_organisation_memberships_organisation_id_organisations",
        "fk_organisation_memberships_user_id_users",
        "fk_role_permissions_org_role",
        "fk_role_permissions_organisation_id_organisations",
        "fk_role_permissions_permission_id_permissions",
        "fk_audit_logs_org_actor_membership",
        "fk_audit_logs_organisation_id_organisations",
        "fk_user_roles_org_assigned_by_membership",
        "fk_user_roles_org_membership",
        "fk_user_roles_org_role",
        "fk_user_roles_organisation_id_organisations",
        "fk_user_sessions_user_id_users",
        "fk_user_sessions_active_organisation_id_organisations",
    ),
    check_constraints=(
        "ck_organisations_code_upper",
        "ck_organisations_slug_lower",
        "ck_permissions_code_lower",
        "ck_users_email_lower",
        "ck_users_token_version_positive",
        "ck_departments_code_upper",
        "ck_roles_code_upper",
        "ck_organisation_memberships_lifecycle",
        "ck_organisation_memberships_status_valid",
        "ck_audit_logs_actor_integrity",
        "ck_user_sessions_token_version_snapshot_positive",
    ),
    app_table_grants=(
        ("alembic_version", "SELECT"),
        ("permissions", "SELECT"),
        ("organisations", "SELECT, UPDATE"),
        ("departments", "SELECT, INSERT, UPDATE"),
        ("users", "SELECT, INSERT, UPDATE"),
        ("organisation_memberships", "SELECT, INSERT, UPDATE"),
        ("roles", "SELECT, INSERT, UPDATE"),
        ("user_sessions", "SELECT, INSERT, UPDATE"),
        ("role_permissions", "SELECT, INSERT, UPDATE, DELETE"),
        ("user_roles", "SELECT, INSERT, UPDATE, DELETE"),
        ("audit_logs", "SELECT, INSERT"),
    ),
    runtime_read_probe_tables=(
        "departments",
        "users",
        "organisation_memberships",
        "roles",
        "permissions",
        "role_permissions",
        "user_roles",
        "user_sessions",
        "audit_logs",
    ),
    non_pii_count_tables=(
        "organisations",
        "departments",
        "roles",
        "permissions",
        "role_permissions",
        "users",
        "organisation_memberships",
        "user_roles",
        "user_sessions",
        "audit_logs",
    ),
)

_REV_005_DELTA = _SchemaDelta(
    tables=(
        "enquiries",
        "cms_projects",
        "cms_insights",
        "cms_service_overrides",
    ),
    indexes=(
        "ix_enquiries_organisation_id_created_at_desc",
        "ix_enquiries_organisation_id_status",
        "ix_cms_projects_organisation_id_published_order",
        "ix_cms_insights_organisation_id_published",
    ),
    foreign_keys=(
        "fk_enquiries_organisation_id_organisations",
        "fk_enquiries_org_assigned_membership",
        "fk_cms_projects_organisation_id_organisations",
        "fk_cms_insights_organisation_id_organisations",
        "fk_cms_service_overrides_organisation_id_organisations",
    ),
    check_constraints=(
        "ck_enquiries_enquiry_status_valid",
        "ck_cms_projects_cms_projects_pillar_valid",
    ),
    unique_constraints=(
        "uq_enquiries_organisation_id_reference_code",
        "uq_cms_projects_organisation_id_slug",
        "uq_cms_insights_organisation_id_slug",
        "uq_cms_service_overrides_organisation_id_slug",
    ),
    app_table_grants=(
        ("enquiries", "SELECT, INSERT, UPDATE"),
        ("cms_projects", "SELECT, INSERT, UPDATE"),
        ("cms_insights", "SELECT, INSERT, UPDATE"),
        ("cms_service_overrides", "SELECT, INSERT, UPDATE"),
    ),
    runtime_read_probe_tables=(
        "enquiries",
        "cms_projects",
        "cms_insights",
        "cms_service_overrides",
    ),
    non_pii_count_tables=(
        "enquiries",
        "cms_projects",
        "cms_insights",
        "cms_service_overrides",
    ),
)

_REV_006_DELTA = _SchemaDelta(
    tables=(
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
    ),
    triggers=(
        ("crm_customers", "trg_crm_customers_set_updated_at"),
        ("crm_contacts", "trg_crm_contacts_set_updated_at"),
        ("sales_opportunities", "trg_sales_opportunities_set_updated_at"),
        ("crm_activities", "trg_crm_activities_set_updated_at"),
        ("estimation_rate_library", "trg_estimation_rate_library_set_updated_at"),
        ("commercial_quotations", "trg_commercial_quotations_set_updated_at"),
        ("commercial_quotation_lines", "trg_commercial_quotation_lines_set_updated_at"),
        ("projects", "trg_projects_set_updated_at"),
        ("project_milestones", "trg_project_milestones_set_updated_at"),
        ("procurement_suppliers", "trg_procurement_suppliers_set_updated_at"),
        ("procurement_orders", "trg_procurement_orders_set_updated_at"),
        ("inventory_items", "trg_inventory_items_set_updated_at"),
        ("inventory_movements", "trg_inventory_movements_set_updated_at"),
        ("production_work_orders", "trg_production_work_orders_set_updated_at"),
        ("site_daily_logs", "trg_site_daily_logs_set_updated_at"),
        ("finance_records", "trg_finance_records_set_updated_at"),
        ("government_tenders", "trg_government_tenders_set_updated_at"),
        ("workforce_employees", "trg_workforce_employees_set_updated_at"),
        ("workforce_attendance", "trg_workforce_attendance_set_updated_at"),
        ("controlled_documents", "trg_controlled_documents_set_updated_at"),
        ("workspace_tasks", "trg_workspace_tasks_set_updated_at"),
        ("approval_requests", "trg_approval_requests_set_updated_at"),
        ("notifications", "trg_notifications_set_updated_at"),
        ("automation_rules", "trg_automation_rules_set_updated_at"),
    ),
    indexes=(
        "ix_crm_customers_organisation_id_status",
        "ix_crm_contacts_organisation_id_customer_id",
        "ix_sales_opportunities_organisation_id_stage",
        "ix_crm_activities_organisation_id_created",
        "ix_estimation_rate_library_org_category",
        "ix_commercial_quotations_org_status",
        "ix_commercial_quotation_lines_org_quote",
        "ix_projects_organisation_id_status",
        "ix_project_milestones_org_project",
        "ix_procurement_orders_org_status",
        "ix_inventory_items_org_category",
        "ix_inventory_movements_org_item",
        "ix_production_wo_org_status",
        "ix_site_daily_logs_org_project_date",
        "ix_finance_records_org_type_status",
        "ix_government_tenders_org_status",
        "ix_workforce_employees_org_active",
        "ix_workforce_attendance_org_date",
        "ix_controlled_documents_org_folder",
        "ix_workspace_tasks_org_status",
        "ix_approval_requests_org_status",
        "ix_notifications_org_read",
    ),
    foreign_keys=(
        "fk_crm_customers_organisation_id_organisations",
        "fk_crm_customers_source_enquiry_id_enquiries",
        "fk_crm_contacts_organisation_id_organisations",
        "fk_crm_contacts_org_customer",
        "fk_sales_opportunities_organisation_id_organisations",
        "fk_sales_opportunities_org_customer",
        "fk_sales_opportunities_source_enquiry_id_enquiries",
        "fk_crm_activities_organisation_id_organisations",
        "fk_crm_activities_customer_id_crm_customers",
        "fk_crm_activities_opportunity_id_sales_opportunities",
        "fk_crm_activities_enquiry_id_enquiries",
        "fk_estimation_rate_library_organisation_id_organisations",
        "fk_commercial_quotations_organisation_id_organisations",
        "fk_commercial_quotations_org_customer",
        "fk_commercial_quotations_opportunity_id_sales_opportunities",
        "fk_commercial_quotation_lines_organisation_id_organisations",
        "fk_commercial_quotation_lines_org_quote",
        "fk_projects_organisation_id_organisations",
        "fk_projects_org_customer",
        "fk_projects_quotation_id_commercial_quotations",
        "fk_project_milestones_organisation_id_organisations",
        "fk_project_milestones_org_project",
        "fk_procurement_suppliers_organisation_id_organisations",
        "fk_procurement_orders_organisation_id_organisations",
        "fk_procurement_orders_supplier_id_procurement_suppliers",
        "fk_procurement_orders_project_id_projects",
        "fk_inventory_items_organisation_id_organisations",
        "fk_inventory_movements_organisation_id_organisations",
        "fk_inventory_movements_org_item",
        "fk_inventory_movements_project_id_projects",
        "fk_production_work_orders_organisation_id_organisations",
        "fk_production_wo_org_project",
        "fk_site_daily_logs_organisation_id_organisations",
        "fk_site_daily_logs_org_project",
        "fk_finance_records_organisation_id_organisations",
        "fk_finance_records_customer_id_crm_customers",
        "fk_finance_records_supplier_id_procurement_suppliers",
        "fk_finance_records_project_id_projects",
        "fk_finance_records_quotation_id_commercial_quotations",
        "fk_government_tenders_organisation_id_organisations",
        "fk_workforce_employees_organisation_id_organisations",
        "fk_workforce_attendance_organisation_id_organisations",
        "fk_workforce_attendance_org_employee",
        "fk_workforce_attendance_project_id_projects",
        "fk_controlled_documents_organisation_id_organisations",
        "fk_workspace_tasks_organisation_id_organisations",
        "fk_approval_requests_organisation_id_organisations",
        "fk_notifications_organisation_id_organisations",
        "fk_automation_rules_organisation_id_organisations",
    ),
    check_constraints=(
        "ck_crm_customers_crm_customer_type_valid",
        "ck_crm_customers_crm_customer_status_valid",
        "ck_sales_opportunities_sales_opportunity_stage_valid",
        "ck_sales_opportunities_sales_opportunity_prob_range",
        "ck_crm_activities_crm_activity_type_valid",
        "ck_commercial_quotations_commercial_quotation_status_valid",
        "ck_commercial_quotations_commercial_quotation_rev_positive",
        "ck_projects_projects_stage_valid",
        "ck_projects_projects_status_valid",
        "ck_projects_projects_progress_range",
        "ck_project_milestones_project_milestones_status_valid",
        "ck_procurement_orders_procurement_order_type_valid",
        "ck_procurement_orders_procurement_order_status_valid",
        "ck_inventory_items_inventory_qty_on_hand_non_neg",
        "ck_inventory_items_inventory_qty_reserved_non_neg",
        "ck_inventory_movements_inventory_movement_type_valid",
        "ck_production_work_orders_production_wo_status_valid",
        "ck_site_daily_logs_site_daily_log_approval_valid",
        "ck_finance_records_finance_record_type_valid",
        "ck_finance_records_finance_record_status_valid",
        "ck_government_tenders_government_tender_status_valid",
        "ck_workforce_employees_workforce_employment_type_valid",
        "ck_workforce_attendance_workforce_attendance_status_valid",
        "ck_workforce_attendance_workforce_leave_status_valid",
        "ck_controlled_documents_controlled_document_status_valid",
        "ck_workspace_tasks_workspace_task_priority_valid",
        "ck_workspace_tasks_workspace_task_status_valid",
        "ck_approval_requests_approval_request_type_valid",
        "ck_approval_requests_approval_request_status_valid",
    ),
    unique_constraints=(
        "uq_crm_customers_organisation_id_code",
        "uq_crm_customers_organisation_id_id",
        "uq_sales_opportunities_organisation_id_code",
        "uq_sales_opportunities_organisation_id_id",
        "uq_estimation_rate_library_organisation_id_code",
        "uq_commercial_quotations_organisation_id_code",
        "uq_commercial_quotations_organisation_id_id",
        "uq_projects_organisation_id_code",
        "uq_projects_organisation_id_id",
        "uq_procurement_suppliers_organisation_id_code",
        "uq_procurement_suppliers_organisation_id_id",
        "uq_procurement_orders_organisation_id_code",
        "uq_inventory_items_organisation_id_sku",
        "uq_inventory_items_organisation_id_id",
        "uq_production_work_orders_organisation_id_code",
        "uq_finance_records_organisation_id_code",
        "uq_government_tenders_organisation_id_code",
        "uq_workforce_employees_organisation_id_code",
        "uq_workforce_employees_organisation_id_id",
        "uq_controlled_documents_organisation_id_code",
        "uq_workspace_tasks_organisation_id_code",
        "uq_approval_requests_organisation_id_code",
        "uq_automation_rules_organisation_id_code",
    ),
    app_table_grants=(
        ("crm_customers", "SELECT, INSERT, UPDATE"),
        ("crm_contacts", "SELECT, INSERT, UPDATE"),
        ("sales_opportunities", "SELECT, INSERT, UPDATE"),
        ("crm_activities", "SELECT, INSERT, UPDATE"),
        ("estimation_rate_library", "SELECT, INSERT, UPDATE"),
        ("commercial_quotations", "SELECT, INSERT, UPDATE"),
        ("commercial_quotation_lines", "SELECT, INSERT, UPDATE, DELETE"),
        ("projects", "SELECT, INSERT, UPDATE"),
        ("project_milestones", "SELECT, INSERT, UPDATE"),
        ("procurement_suppliers", "SELECT, INSERT, UPDATE"),
        ("procurement_orders", "SELECT, INSERT, UPDATE"),
        ("inventory_items", "SELECT, INSERT, UPDATE"),
        ("inventory_movements", "SELECT, INSERT"),
        ("production_work_orders", "SELECT, INSERT, UPDATE"),
        ("site_daily_logs", "SELECT, INSERT, UPDATE"),
        ("finance_records", "SELECT, INSERT, UPDATE"),
        ("government_tenders", "SELECT, INSERT, UPDATE"),
        ("workforce_employees", "SELECT, INSERT, UPDATE"),
        ("workforce_attendance", "SELECT, INSERT, UPDATE"),
        ("controlled_documents", "SELECT, INSERT, UPDATE"),
        ("workspace_tasks", "SELECT, INSERT, UPDATE"),
        ("approval_requests", "SELECT, INSERT, UPDATE"),
        ("notifications", "SELECT, INSERT, UPDATE"),
        ("automation_rules", "SELECT, INSERT, UPDATE"),
    ),
    runtime_read_probe_tables=(
        "crm_customers",
        "projects",
        "commercial_quotations",
        "inventory_items",
        "finance_records",
        "approval_requests",
        "workspace_tasks",
    ),
    non_pii_count_tables=(
        "crm_customers",
        "sales_opportunities",
        "commercial_quotations",
        "projects",
        "procurement_orders",
        "inventory_items",
        "production_work_orders",
        "finance_records",
        "government_tenders",
        "workspace_tasks",
        "approval_requests",
    ),
)

_REV_007_DELTA = _SchemaDelta(
    tables=(
        "organisation_sequences",
        "user_action_tokens",
        "webhook_endpoints",
        "domain_outbox_events",
    ),
    functions=("prevent_inventory_movement_mutation",),
    triggers=(
        ("organisation_sequences", "trg_organisation_sequences_set_updated_at"),
        ("user_action_tokens", "trg_user_action_tokens_set_updated_at"),
        ("webhook_endpoints", "trg_webhook_endpoints_set_updated_at"),
        ("domain_outbox_events", "trg_domain_outbox_events_set_updated_at"),
        ("inventory_movements", "trg_inventory_movements_immutable"),
    ),
    indexes=(
        "ix_user_action_tokens_user_purpose",
        "ix_webhook_endpoints_org_active",
        "ix_domain_outbox_org_status",
    ),
    removed_foreign_keys=(
        "fk_crm_customers_source_enquiry_id_enquiries",
        "fk_sales_opportunities_source_enquiry_id_enquiries",
        "fk_crm_activities_customer_id_crm_customers",
        "fk_crm_activities_opportunity_id_sales_opportunities",
        "fk_crm_activities_enquiry_id_enquiries",
        "fk_commercial_quotations_opportunity_id_sales_opportunities",
        "fk_projects_quotation_id_commercial_quotations",
        "fk_procurement_orders_supplier_id_procurement_suppliers",
        "fk_procurement_orders_project_id_projects",
        "fk_inventory_movements_project_id_projects",
        "fk_finance_records_customer_id_crm_customers",
        "fk_finance_records_supplier_id_procurement_suppliers",
        "fk_finance_records_project_id_projects",
        "fk_finance_records_quotation_id_commercial_quotations",
        "fk_workforce_attendance_project_id_projects",
    ),
    foreign_keys=(
        "fk_organisation_sequences_organisation_id_organisations",
        "fk_user_action_tokens_user_id_users",
        "fk_user_action_tokens_organisation_id_organisations",
        "fk_webhook_endpoints_organisation_id_organisations",
        "fk_domain_outbox_events_organisation_id_organisations",
        "fk_crm_customers_org_enquiry",
        "fk_sales_opportunities_org_enquiry",
        "fk_crm_activities_org_customer",
        "fk_crm_activities_org_opportunity",
        "fk_crm_activities_org_enquiry",
        "fk_commercial_quotations_org_opportunity",
        "fk_projects_org_quotation",
        "fk_procurement_orders_org_supplier",
        "fk_procurement_orders_org_project",
        "fk_inventory_movements_org_project",
        "fk_finance_records_org_customer",
        "fk_finance_records_org_supplier",
        "fk_finance_records_org_project",
        "fk_finance_records_org_quotation",
        "fk_workforce_attendance_org_project",
    ),
    check_constraints=(
        "ck_commercial_quotations_commercial_quotation_tax_mode_valid",
        "ck_organisation_sequences_org_sequence_non_neg",
        "ck_user_action_tokens_user_action_token_purpose_valid",
        "ck_domain_outbox_events_domain_outbox_status_valid",
    ),
    unique_constraints=(
        "uq_enquiries_organisation_id_id",
        "uq_organisation_sequences_organisation_id_prefix",
        "uq_user_action_tokens_token_hash",
        "uq_webhook_endpoints_organisation_id_code",
    ),
    app_table_grants=(
        ("organisation_sequences", "SELECT, INSERT, UPDATE"),
        ("user_action_tokens", "SELECT, INSERT, UPDATE"),
        ("webhook_endpoints", "SELECT, INSERT, UPDATE"),
        ("domain_outbox_events", "SELECT, INSERT, UPDATE"),
    ),
    runtime_read_probe_tables=("organisation_sequences", "webhook_endpoints", "domain_outbox_events"),
    non_pii_count_tables=("organisation_sequences", "webhook_endpoints", "domain_outbox_events"),
)

_REV_008_DELTA = _SchemaDelta(
    tables=("client_portal_links",),
    triggers=(("client_portal_links", "trg_client_portal_links_set_updated_at"),),
    indexes=("ix_client_portal_links_org_entity",),
    foreign_keys=("fk_client_portal_links_organisation_id_organisations",),
    check_constraints=(
        "ck_client_portal_links_client_portal_link_type_valid",
        "ck_client_portal_links_client_portal_decision_valid",
        "ck_workforce_employees_workforce_onboarding_status_valid",
    ),
    unique_constraints=("uq_client_portal_links_token_hash",),
    app_table_grants=(("client_portal_links", "SELECT, INSERT, UPDATE"),),
    runtime_read_probe_tables=("client_portal_links",),
    non_pii_count_tables=("client_portal_links",),
)

_SCHEMA_REVISIONS: tuple[tuple[str, _SchemaDelta], ...] = (
    ("004", _REV_004_DELTA),
    ("005", _REV_005_DELTA),
    ("006", _REV_006_DELTA),
    ("007", _REV_007_DELTA),
    ("008", _REV_008_DELTA),
)


def _resolve_schema_expectation(revision: str) -> _SchemaExpectation:
    """Resolve cumulative schema, constraint, and runtime-grant expectations for a revision."""
    known_revs = [rev for rev, _ in _SCHEMA_REVISIONS]
    if revision not in known_revs:
        raise RestoreVerificationError(
            f"Unsupported schema verification revision {revision!r}; update _SCHEMA_REVISIONS before verifying."
        )

    tables: list[str] = []
    functions: list[str] = []
    triggers: list[tuple[str, str]] = []
    indexes: list[str] = []
    foreign_keys: list[str] = []
    check_constraints: list[str] = []
    unique_constraints: list[str] = []
    app_grants: list[tuple[str, str]] = []
    probe_tables: list[str] = []
    count_tables: list[str] = []

    for rev, delta in _SCHEMA_REVISIONS:
        tables.extend(delta.tables)
        functions.extend(delta.functions)
        triggers.extend(delta.triggers)
        indexes.extend(delta.indexes)
        if delta.removed_foreign_keys:
            removed_set = set(delta.removed_foreign_keys)
            foreign_keys = [fk for fk in foreign_keys if fk not in removed_set]
        foreign_keys.extend(delta.foreign_keys)
        check_constraints.extend(delta.check_constraints)
        unique_constraints.extend(delta.unique_constraints)
        app_grants.extend(delta.app_table_grants)
        probe_tables.extend(delta.runtime_read_probe_tables)
        count_tables.extend(delta.non_pii_count_tables)
        if rev == revision:
            break

    return _SchemaExpectation(
        revision=revision,
        tables=tuple(tables),
        functions=tuple(functions),
        triggers=tuple(triggers),
        indexes=tuple(indexes),
        foreign_keys=tuple(foreign_keys),
        check_constraints=tuple(check_constraints),
        unique_constraints=tuple(unique_constraints),
        app_table_grants=tuple(app_grants),
        runtime_read_probe_tables=tuple(probe_tables),
        non_pii_count_tables=tuple(count_tables),
    )


def _build_app_db_grants_sql(expectation: _SchemaExpectation) -> str:
    """Build explicit DB-local least-privilege `adx_os_app` grants for a schema revision."""
    lines = [
        "GRANT USAGE ON SCHEMA public TO adx_os_app;",
        "REVOKE ALL ON ALL TABLES IN SCHEMA public FROM adx_os_app;",
        "REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM adx_os_app;",
    ]
    for table_name, privileges in expectation.app_table_grants:
        lines.append(f"GRANT {privileges} ON TABLE public.{table_name} TO adx_os_app;")
    lines.append("GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO adx_os_app;")
    return "\n".join(lines)


_LATEST_EXPECTATION = _resolve_schema_expectation(_SCHEMA_REVISIONS[-1][0])
_EXPECTED_TABLES: tuple[str, ...] = _LATEST_EXPECTATION.tables
_EXPECTED_FUNCTIONS: tuple[str, ...] = _LATEST_EXPECTATION.functions
_EXPECTED_TRIGGERS: tuple[tuple[str, str], ...] = _LATEST_EXPECTATION.triggers
_EXPECTED_INDEXES: tuple[str, ...] = _LATEST_EXPECTATION.indexes
_EXPECTED_FOREIGN_KEYS: tuple[str, ...] = _LATEST_EXPECTATION.foreign_keys
_EXPECTED_CHECK_CONSTRAINTS: tuple[str, ...] = _LATEST_EXPECTATION.check_constraints
_EXPECTED_UNIQUE_CONSTRAINTS: tuple[str, ...] = _LATEST_EXPECTATION.unique_constraints

# Explicit DB-local grants ONLY (no CREATE/ALTER ROLE, no schema-wide PUBLIC changes).
_APP_DB_GRANTS_SQL = _build_app_db_grants_sql(_LATEST_EXPECTATION)

_BACKUP_DB_GRANTS_SQL = """
DO $$
BEGIN
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO adx_os_backup', current_database());
END
$$;
GRANT USAGE ON SCHEMA public TO adx_os_backup;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM adx_os_backup;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM adx_os_backup;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO adx_os_backup;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO adx_os_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO adx_os_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO adx_os_backup;
""".strip()

_SENSITIVE_LOG_MARKERS: tuple[str, ...] = (
    "password",
    "secret",
    "token",
    "pgpass",
    "private_key",
    "identity",
    "credential",
    "database_url",
)

_WINDOWS_DISALLOWED_ACL_PRINCIPALS: frozenset[str] = frozenset(
    {
        "everyone",
        "builtin\\users",
        "users",
        "nt authority\\authenticated users",
        "authenticated users",
        "domain users",
        "builtin\\guests",
        "guests",
        "nt authority\\network",
    }
)
_WINDOWS_ALLOWED_SYSTEM_PRINCIPALS: frozenset[str] = frozenset(
    {
        "nt authority\\system",
        "builtin\\administrators",
        "owner rights",
    }
)

logger = logging.getLogger("adx_restore")


class RestoreError(Exception):
    """Base error for fail-closed restore operations."""


class RestoreConfigError(RestoreError):
    """Raised when configuration, permissions, key source, or ACLs are invalid."""


class RestoreManifestError(RestoreError):
    """Raised when backup manifest is missing, malformed, or unsafe."""


class RestoreVerificationError(RestoreError):
    """Raised when artifact checksums, dump TOC, or post-restore checks fail."""


class RestoreDecryptionError(RestoreError):
    """Raised when age decryption fails or decrypted plaintext fails validation."""


class RestoreTargetError(RestoreError):
    """Raised when the target server or database violates isolation/safety rules."""


class RestoreExecutionError(RestoreError):
    """Raised when pg_restore or DB-local grant application fails."""


@dataclass(frozen=True, slots=True)
class RestoreConfig:
    """Validated configuration for isolated backup verification and restoration."""

    environment: RestoreEnvironment
    manifest_path: Path
    target_host: str
    target_port: int
    target_database: str
    target_user: str
    identity_file: Path | None = None
    prompt_identity: bool = False
    pgpass_file: Path | None = None
    password: str | None = None
    docker_container: str | None = None
    allowed_targets: tuple[str, ...] = ()
    forbidden_hosts: tuple[str, ...] = ()
    forbidden_system_ids: tuple[str, ...] = ()
    create_target_db: bool = False
    require_checksum_file: bool = True
    decrypt_backend: DecryptionBackend = "auto"
    apply_db_grants: bool = False
    verify_roles: RoleVerifyMode | None = None
    expect_bootstrapped: bool | None = None
    allow_unbootstrapped: bool = False
    alembic_api_root: Path | None = None
    expected_alembic_revision: str | None = None
    ssl_mode: SslMode | None = None
    ssl_root_cert: Path | None = None


@dataclass(frozen=True, slots=True)
class _PinnedTarget:
    """Validated destination identity pinned across all subprocess connections."""

    norm_host: str
    pinned_ip: str | None
    is_ip_literal: bool


@dataclass(frozen=True, slots=True)
class ValidatedManifest:
    """Strictly validated untrusted manifest metadata."""

    schema_version: int
    alembic_revision: str
    encrypted_path: Path
    checksum_path: Path
    encrypted_bytes: int
    encrypted_sha256: str
    plaintext_bytes: int
    plaintext_sha256: str
    source_environment: str
    source_tier: str


@dataclass(frozen=True, slots=True)
class VerificationReport:
    """Non-sensitive summary of post-restore database integrity verification."""

    target_database: str
    environment: str
    alembic_revision: str
    alembic_check_ran: bool
    alembic_check_passed: bool | None
    tables_verified: int
    sequences_verified: int
    triggers_verified: int
    updated_at_probe_verified: bool
    indexes_verified: int
    foreign_keys_verified: int
    check_constraints_verified: int
    audit_immutability_verified: bool
    adg_active: bool
    owner_director_permission_count: int
    foundation_seed_present: bool
    bootstrap_seal_present: bool
    bootstrap_owner_active: bool
    counts: dict[str, int]
    role_checks: dict[str, str]


def _configure_restore_logging() -> None:
    if logger.handlers:
        return
    handler = logging.StreamHandler(sys.stderr)
    handler.setFormatter(logging.Formatter("%(message)s"))
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    logger.propagate = "pytest" in sys.modules


def _emit_telemetry(level: int, event: str, **fields: Any) -> None:
    """Emit structured JSON telemetry omitting any secret-bearing keys or PII."""
    _configure_restore_logging()
    safe_fields: dict[str, Any] = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "event": event,
    }
    for key, value in fields.items():
        lowered = key.lower()
        if any(marker in lowered for marker in _SENSITIVE_LOG_MARKERS):
            safe_fields[key] = "[REDACTED]"
            continue
        if isinstance(value, Path):
            safe_fields[key] = str(value)
        elif isinstance(value, str) and (
            "AGE-SECRET-KEY-" in value.upper() or "://" in value
        ):
            safe_fields[key] = "[REDACTED]"
        else:
            safe_fields[key] = value
    logger.log(level, json.dumps(safe_fields, separators=(",", ":"), sort_keys=True))


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while True:
            chunk = handle.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)
    return digest.hexdigest()


def _escape_pgpass_field(value: str) -> str:
    return value.replace("\\", "\\\\").replace(":", "\\:")


def _format_pgpass_line(host: str, port: int, database: str, user: str, password: str) -> str:
    return (
        f"{_escape_pgpass_field(host)}:{port}:{_escape_pgpass_field(database)}:"
        f"{_escape_pgpass_field(user)}:{_escape_pgpass_field(password)}"
    )


def _split_pgpass_fields(line: str) -> list[str]:
    fields: list[str] = []
    current: list[str] = []
    escaped = False
    for ch in line:
        if escaped:
            current.append(ch)
            escaped = False
        elif ch == "\\":
            escaped = True
        elif ch == ":":
            fields.append("".join(current))
            current = []
        else:
            current.append(ch)
    fields.append("".join(current))
    return fields


def _lookup_pgpass_password(
    pgpass_path: Path,
    *,
    host: str,
    port: int,
    database: str,
    user: str,
) -> str | None:
    norm_target = _normalize_host(host)
    for raw_line in pgpass_path.read_text(encoding="utf-8").splitlines():
        stripped = raw_line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        parts = _split_pgpass_fields(stripped)
        if len(parts) != 5:
            continue
        p_host, p_port, p_db, p_user, p_pw = parts
        if p_host == "*":
            host_matches = True
        elif p_host == host:
            host_matches = True
        else:
            try:
                host_matches = _normalize_host(p_host) == norm_target
            except RestoreTargetError:
                host_matches = False
        if (
            host_matches
            and p_port in {"*", str(port)}
            and p_db in {"*", database}
            and p_user in {"*", user}
        ):
            return p_pw
    return None


def _normalize_host(raw_host: str) -> str:
    """Normalize hostnames/IPs, stripping trailing DNS dots and IPv6 brackets."""
    cleaned = raw_host.strip()
    if not cleaned or any(bad in cleaned for bad in ("://", "/", "@", "?", "#", " ", "\t", "\n")):
        raise RestoreTargetError(f"Invalid or URI-like target host: {raw_host!r}")
    if cleaned.startswith("[") and cleaned.endswith("]"):
        cleaned = cleaned[1:-1].strip()
    cleaned = cleaned.rstrip(".").lower()
    if not cleaned or not _SAFE_HOST_RE.fullmatch(cleaned):
        raise RestoreTargetError(f"Invalid target host format: {raw_host!r}")
    try:
        ip_obj = ipaddress.ip_address(cleaned)
        if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped is not None:
            return ip_obj.ipv4_mapped.compressed
        return ip_obj.compressed
    except ValueError:
        return cleaned


def _is_ip_literal(normalized_host: str) -> bool:
    try:
        ipaddress.ip_address(normalized_host)
        return True
    except ValueError:
        return False


def _format_url_host(host: str) -> str:
    try:
        ip_obj = ipaddress.ip_address(host)
        if isinstance(ip_obj, ipaddress.IPv6Address):
            return f"[{ip_obj.compressed}]"
        return ip_obj.compressed
    except ValueError:
        return host


def _resolve_host_ips(
    normalized_host: str, *, allow_unresolvable: bool = False
) -> tuple[str, ...]:
    """Resolve IP literals or DNS hostnames into deduplicated ordered IP strings."""
    try:
        ip_obj = ipaddress.ip_address(normalized_host)
        if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped is not None:
            return (ip_obj.ipv4_mapped.compressed,)
        return (ip_obj.compressed,)
    except ValueError:
        pass

    ordered_ips: list[str] = []
    seen: set[str] = set()
    try:
        infos = socket.getaddrinfo(normalized_host, None, type=socket.SOCK_STREAM)
        for info in infos:
            addr = info[4][0]
            try:
                ip_obj = ipaddress.ip_address(addr)
                if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped is not None:
                    ip_str = ip_obj.ipv4_mapped.compressed
                else:
                    ip_str = ip_obj.compressed
            except ValueError:
                continue
            if ip_str not in seen:
                seen.add(ip_str)
                ordered_ips.append(ip_str)
    except OSError as exc:
        if not allow_unresolvable:
            raise RestoreTargetError(
                f"Cannot resolve target host {normalized_host!r} for destination identity verification."
            ) from exc
    if not ordered_ips and not allow_unresolvable:
        raise RestoreTargetError(
            f"Target host {normalized_host!r} resolved to zero IP addresses."
        )
    return tuple(ordered_ips)


def _parse_host_port_spec(spec: str, *, require_port: bool) -> tuple[str, int | None]:
    raw = spec.strip()
    if not raw:
        raise RestoreTargetError("Empty host/target specification in allowlist/denylist.")
    if raw.startswith("["):
        end_bracket = raw.find("]")
        if end_bracket == -1:
            raise RestoreTargetError(f"Malformed IPv6 target specification: {spec!r}")
        host_part = _normalize_host(raw[1:end_bracket])
        rest = raw[end_bracket + 1 :].strip()
        if rest:
            if not rest.startswith(":"):
                raise RestoreTargetError(f"Malformed host:port specification: {spec!r}")
            port_str = rest[1:]
            return host_part, _parse_port(port_str, raw_spec=spec)
        if require_port:
            raise RestoreTargetError(f"Allowlist entry must include explicit port (`host:port`): {spec!r}")
        return host_part, None

    if raw.count(":") == 1:
        host_str, port_str = raw.split(":", 1)
        return _normalize_host(host_str), _parse_port(port_str, raw_spec=spec)
    if require_port:
        raise RestoreTargetError(f"Allowlist entry must include explicit port (`host:port`): {spec!r}")
    return _normalize_host(raw), None


def _parse_port(port_str: str, *, raw_spec: str) -> int:
    try:
        port = int(port_str)
    except ValueError as exc:
        raise RestoreTargetError(f"Invalid port in target spec: {raw_spec!r}") from exc
    if port < 1 or port > 65535:
        raise RestoreTargetError(f"Port out of range in target spec: {raw_spec!r}")
    return port


def _get_windows_current_principals() -> set[str]:
    allowed = set(_WINDOWS_ALLOWED_SYSTEM_PRINCIPALS)
    username = (os.environ.get("USERNAME") or "").strip().lower()
    domain = (os.environ.get("USERDOMAIN") or "").strip().lower()
    if username:
        allowed.add(username)
        if domain:
            allowed.add(f"{domain}\\{username}")
    return allowed


def _verify_windows_ntfs_acl(path: Path) -> None:
    """Verify Windows NTFS DACL permits no broad non-owner principals (`icacls`)."""
    proc = subprocess.run(
        ["icacls", str(path)],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RestoreConfigError(
            f"Windows NTFS ACL verification (`icacls`) failed on {path.name}; refusing unverified permissions."
        )

    allowed_principals = _get_windows_current_principals()
    path_str = str(path)
    parsed_aces = 0

    for raw_line in proc.stdout.splitlines():
        line = raw_line.rstrip()
        if not line or line.lower().startswith("successfully processed"):
            continue
        if line.startswith(path_str):
            line = line[len(path_str) :]
        cleaned = line.strip()
        if not cleaned or ":" not in cleaned:
            continue
        principal_raw, _perms = cleaned.split(":", 1)
        principal = principal_raw.strip().lower()
        if not principal:
            continue
        parsed_aces += 1
        if principal in _WINDOWS_DISALLOWED_ACL_PRINCIPALS or principal not in allowed_principals:
            raise RestoreConfigError(
                f"Insecure Windows NTFS ACL on {path.name}: unauthorized principal {principal_raw.strip()!r} has access."
            )

    if parsed_aces == 0:
        raise RestoreConfigError(
            f"Unable to parse Windows NTFS ACLs for {path.name}; failing closed."
        )


def _enforce_path_security(path: Path, *, expected_dir: bool = False) -> None:
    """Enforce owner-only permissions on POSIX and owner-restricted NTFS ACLs on Windows."""
    if expected_dir:
        if not path.is_dir():
            raise RestoreConfigError("Protected temporary directory is missing.")
    elif not path.is_file():
        raise RestoreConfigError("Protected sensitive file is missing.")

    if os.name == "posix":
        mode = stat.S_IMODE(path.stat().st_mode)
        if mode & 0o077:
            raise RestoreConfigError(
                f"Insecure POSIX permissions ({oct(mode)}) on {path.name}; require owner-only (0600/0700)."
            )
    elif os.name == "nt":
        _verify_windows_ntfs_acl(path)
    else:
        raise RestoreConfigError(
            f"Unsupported operating system {os.name!r}: cannot verify file access controls."
        )


def _chmod_and_verify_posix(path: Path, mode: int) -> None:
    if os.name != "posix":
        return
    try:
        os.chmod(path, mode)
    except OSError as exc:
        raise RestoreConfigError(
            f"Failed to set restrictive POSIX permissions on {path.name}."
        ) from exc
    actual = stat.S_IMODE(path.stat().st_mode)
    if actual & 0o077:
        raise RestoreConfigError(
            f"Post-chmod POSIX permission check failed on {path.name} ({oct(actual)})."
        )


def _write_restricted_file(path: Path, payload: bytes) -> None:
    """Create a sensitive file atomically with restrictive mode and verify ACL/mode."""
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
    fd = os.open(path, flags, 0o600)
    try:
        view = memoryview(payload)
        written = 0
        while written < len(payload):
            written += os.write(fd, view[written:])
    finally:
        os.close(fd)
    _chmod_and_verify_posix(path, 0o600)
    if os.name == "nt":
        _verify_windows_ntfs_acl(path)


def _secure_unlink(path: Path) -> None:
    try:
        if path.is_file():
            path.unlink(missing_ok=True)
    except OSError:
        pass


def _read_age_identities_from_file(identity_file: Path) -> list[str]:
    """Read and validate private age identities from a protected local file."""
    if not identity_file.is_file():
        raise RestoreConfigError("Configured age identity file does not exist.")
    _enforce_path_security(identity_file, expected_dir=False)
    raw_text = identity_file.read_text(encoding="utf-8")
    return _extract_and_validate_identities(raw_text)


def _prompt_age_identity() -> list[str]:
    """Read age private identity via hidden terminal prompt; fail on echoed fallback."""
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always", getpass.GetPassWarning)
        secret = getpass.getpass("Enter age secret identity (AGE-SECRET-KEY-...): ")
    if any(issubclass(w.category, getpass.GetPassWarning) for w in caught):
        raise RestoreConfigError(
            "Hidden terminal input unavailable for identity prompt; supply a protected --identity-file instead."
        )
    return _extract_and_validate_identities(secret)


def _extract_and_validate_identities(raw_text: str) -> list[str]:
    identities: list[str] = []
    for raw_line in raw_text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("age1"):
            raise RestoreConfigError(
                "Public age recipient supplied where private decryption identity (`AGE-SECRET-KEY-...`) is required."
            )
        if not line.upper().startswith("AGE-SECRET-KEY-"):
            raise RestoreConfigError("Invalid line in age decryption identity input.")
        identities.append(line)
    if not identities:
        raise RestoreConfigError("No valid `AGE-SECRET-KEY-...` identity found.")
    return identities


def _validate_target_destination(config: RestoreConfig) -> _PinnedTarget:
    """Validate destination host, port, container, all DNS answers, and return a pinned target."""
    norm_host = _normalize_host(config.target_host)
    is_ip_literal = _is_ip_literal(norm_host)

    # Parse forbidden production hosts (from env + config) with trailing-dot & DNS/IP normalization.
    env_forbidden = [
        item.strip()
        for item in (os.environ.get("ADX_RESTORE_PRODUCTION_HOSTS") or "").split(",")
        if item.strip()
    ]
    all_forbidden_specs = [*env_forbidden, *config.forbidden_hosts]

    parsed_forbidden = [
        _parse_host_port_spec(raw_spec, require_port=False)
        for raw_spec in all_forbidden_specs
    ]
    for f_host, f_port in parsed_forbidden:
        if f_port is not None and f_port != config.target_port:
            continue
        if norm_host == f_host:
            raise RestoreTargetError(
                f"Refusing forbidden production endpoint {config.target_host!r}."
            )

    ordered_target_ips: tuple[str, ...] | None = None
    target_ips: set[str] | None = None
    is_container_loopback = (
        config.docker_container is not None and norm_host in _LOOPBACK_HOSTS
    )
    if not is_container_loopback:
        ordered_target_ips = _resolve_host_ips(norm_host)
        target_ips = set(ordered_target_ips)

    for f_host, f_port in parsed_forbidden:
        if f_port is not None and f_port != config.target_port:
            continue
        if target_ips is not None:
            f_ips = set(_resolve_host_ips(f_host, allow_unresolvable=True))
            if target_ips & f_ips:
                raise RestoreTargetError(
                    f"Target host {config.target_host!r} resolves to forbidden production IP address."
                )

    if config.docker_container is not None:
        if not config.docker_container or not _SAFE_CONTAINER_RE.fullmatch(
            config.docker_container
        ):
            raise RestoreConfigError(
                f"Invalid Docker container name: {config.docker_container!r}"
            )
        env_forbidden_containers = {
            c.strip().lower()
            for c in (os.environ.get("ADX_RESTORE_FORBIDDEN_CONTAINERS") or "").split(",")
            if c.strip()
        }
        if config.docker_container.lower() in (_FORBIDDEN_CONTAINERS | env_forbidden_containers):
            raise RestoreTargetError(
                f"Refusing forbidden primary Docker container {config.docker_container!r}."
            )
        if norm_host in _LOOPBACK_HOSTS:
            # Isolated container loopback requires no external host allowlist unless env restricts containers.
            env_allowed_containers = {
                c.strip().lower()
                for c in (os.environ.get("ADX_RESTORE_ALLOWED_CONTAINERS") or "").split(",")
                if c.strip()
            }
            if env_allowed_containers and config.docker_container.lower() not in env_allowed_containers:
                raise RestoreTargetError(
                    f"Docker container {config.docker_container!r} is not in ADX_RESTORE_ALLOWED_CONTAINERS."
                )
            return _PinnedTarget(
                norm_host=norm_host,
                pinned_ip=None,
                is_ip_literal=is_ip_literal,
            )

    # Host-targeted restore OR non-loopback jump from a container requires explicit allowlist.
    if (
        config.environment in {"development", "test"}
        and config.target_port == 5432
        and (
            norm_host in _LOOPBACK_HOSTS
            or (
                target_ips is not None
                and any(ipaddress.ip_address(ip).is_loopback for ip in target_ips)
            )
        )
    ):
        raise RestoreTargetError(
            "Development/test host restores must not target loopback port 5432; use an isolated container or non-5432 isolated endpoint."
        )

    env_allowed_specs = [
        item.strip()
        for item in (os.environ.get("ADX_RESTORE_ALLOWED_TARGETS") or "").split(",")
        if item.strip()
    ]
    raw_allowlist = [*config.allowed_targets, *env_allowed_specs]
    if not raw_allowlist:
        raise RestoreTargetError(
            "Host-targeted restore requires an explicit trusted allowlist in ADX_RESTORE_ALLOWED_TARGETS / allowed_targets."
        )

    assert ordered_target_ips is not None and target_ips is not None
    approved_ips: set[str] = set()
    for spec in raw_allowlist:
        a_host, a_port = _parse_host_port_spec(spec, require_port=True)
        if a_port != config.target_port:
            continue
        approved_ips.update(_resolve_host_ips(a_host, allow_unresolvable=True))

    if not approved_ips or not target_ips <= approved_ips:
        raise RestoreTargetError(
            f"Target endpoint {norm_host}:{config.target_port} resolves to address(es) outside the trusted isolated allowlist."
        )

    return _PinnedTarget(
        norm_host=norm_host,
        pinned_ip=ordered_target_ips[0],
        is_ip_literal=is_ip_literal,
    )


def validate_restore_config(config: RestoreConfig) -> _PinnedTarget:
    """Enforce isolated target server, environment, credential, TLS, and key-source safety."""
    if config.environment not in _ALLOWED_ENVIRONMENTS:
        raise RestoreTargetError(
            f"Unsupported restore environment: {config.environment!r}"
        )
    if config.target_port < 1 or config.target_port > 65535:
        raise RestoreConfigError(f"Invalid target port: {config.target_port!r}")
    if not config.target_database or not _SAFE_DB_NAME_RE.fullmatch(config.target_database):
        raise RestoreTargetError(
            f"Invalid target database identifier: {config.target_database!r}"
        )
    if not config.target_user or not _SAFE_USER_RE.fullmatch(config.target_user):
        raise RestoreConfigError(f"Invalid target database user: {config.target_user!r}")

    if config.target_user.lower() in _FORBIDDEN_RESTORE_ROLES:
        raise RestoreConfigError(
            f"Refusing restore role {config.target_user!r}: restoration requires admin/schema-owner role (e.g. 'adx_os_user')."
        )

    if config.ssl_mode is not None and config.ssl_mode not in _ALLOWED_SSL_MODES:
        raise RestoreConfigError(f"Unsupported ssl_mode: {config.ssl_mode!r}")
    if config.ssl_root_cert is not None and not config.ssl_root_cert.is_file():
        raise RestoreConfigError("Configured ssl_root_cert file does not exist.")

    lowered_db = config.target_database.lower()
    if lowered_db in _FORBIDDEN_TARGET_DBS:
        raise RestoreTargetError(
            f"Refusing forbidden restore target database {config.target_database!r}."
        )
    if config.environment == "test" and not (
        lowered_db.endswith("_test") or "_test_" in lowered_db or "_restore" in lowered_db
    ):
        raise RestoreTargetError(
            f"Test restores must target an explicit *_test or *_restore_* database, refusing {config.target_database!r}."
        )
    if config.environment == "development" and not (
        lowered_db.endswith("_dev")
        or "_dev_" in lowered_db
        or lowered_db.endswith("_test")
        or "_test_" in lowered_db
        or "_restore" in lowered_db
    ):
        raise RestoreTargetError(
            f"Development restores must target an isolated *_dev/*_test/*_restore database, refusing {config.target_database!r}."
        )

    if config.expect_bootstrapped and config.allow_unbootstrapped:
        raise RestoreConfigError(
            "Cannot combine --expect-bootstrapped with --allow-unbootstrapped."
        )
    if config.docker_container is not None and config.alembic_api_root is not None:
        raise RestoreConfigError(
            "Cannot combine --docker-container with --alembic-api-root: Docker pg_restore targets the container "
            "whereas host `alembic check` would connect from the host network. Omit --alembic-api-root for container "
            "drills or target an isolated host endpoint without --docker-container."
        )

    pinned = _validate_target_destination(config)

    if (
        config.alembic_api_root is not None
        and not pinned.is_ip_literal
        and config.ssl_mode in {"verify-ca", "verify-full"}
    ):
        raise RestoreConfigError(
            "Alembic check with TLS verification (`verify-ca`/`verify-full`) requires an explicit IP literal target; "
            "asyncpg does not separate TCP hostaddr from TLS SNI/hostname verification."
        )

    if config.identity_file is None and not config.prompt_identity:
        raise RestoreConfigError(
            "Decryption identity required: supply --identity-file or --prompt-identity."
        )
    if config.identity_file is not None and config.prompt_identity:
        raise RestoreConfigError(
            "Specify either --identity-file or --prompt-identity, not both."
        )

    if config.pgpass_file is None and not config.password:
        raise RestoreConfigError(
            "Target database credential missing: supply PGPASSFILE or ADX_RESTORE_DB_PASSWORD."
        )
    if config.pgpass_file is not None:
        if not config.pgpass_file.is_file():
            raise RestoreConfigError("Configured PGPASSFILE does not exist.")
        _enforce_path_security(config.pgpass_file, expected_dir=False)

    if config.alembic_api_root is not None and not config.alembic_api_root.is_dir():
        raise RestoreConfigError("Configured alembic_api_root does not exist.")

    return pinned


def validate_manifest_and_artifacts(
    manifest_path: Path,
    *,
    require_checksum_file: bool = True,
) -> ValidatedManifest:
    """Strictly parse and validate backup manifest and encrypted artifact checksums."""
    if not manifest_path.is_file():
        raise RestoreManifestError("Backup manifest file does not exist.")

    try:
        raw = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise RestoreManifestError("Backup manifest is unreadable or invalid JSON.") from exc

    if not isinstance(raw, dict):
        raise RestoreManifestError("Backup manifest root must be a JSON object.")
    if raw.get("schema_version") != 1:
        raise RestoreManifestError(
            f"Unsupported manifest schema_version: {raw.get('schema_version')!r}"
        )
    if raw.get("dump_format") != "postgresql_custom_fc":
        raise RestoreManifestError(
            f"Unsupported manifest dump_format: {raw.get('dump_format')!r}"
        )

    alembic_rev = raw.get("alembic_revision")
    if (
        not isinstance(alembic_rev, str)
        or not alembic_rev
        or not _SAFE_REVISION_RE.fullmatch(alembic_rev)
    ):
        raise RestoreManifestError("Manifest contains missing or invalid alembic_revision.")

    enc_name = raw.get("encrypted_filename")
    if (
        not isinstance(enc_name, str)
        or not enc_name
        or Path(enc_name).name != enc_name
        or "/" in enc_name
        or "\\" in enc_name
        or ".." in enc_name
    ):
        raise RestoreManifestError("Manifest contains unsafe or invalid encrypted_filename.")

    enc_bytes = raw.get("encrypted_bytes")
    pt_bytes = raw.get("plaintext_bytes")
    if (
        isinstance(enc_bytes, bool)
        or not isinstance(enc_bytes, int)
        or enc_bytes <= 0
    ):
        raise RestoreManifestError("Manifest contains invalid encrypted_bytes.")
    if (
        isinstance(pt_bytes, bool)
        or not isinstance(pt_bytes, int)
        or pt_bytes <= 5
    ):
        raise RestoreManifestError("Manifest contains invalid plaintext_bytes.")

    enc_sha = raw.get("encrypted_sha256")
    pt_sha = raw.get("plaintext_sha256")
    if not isinstance(enc_sha, str) or not _SHA256_HEX_RE.fullmatch(enc_sha):
        raise RestoreManifestError("Manifest contains invalid encrypted_sha256.")
    if not isinstance(pt_sha, str) or not _SHA256_HEX_RE.fullmatch(pt_sha):
        raise RestoreManifestError("Manifest contains invalid plaintext_sha256.")

    src_env = raw.get("environment")
    src_tier = raw.get("tier")
    if not isinstance(src_env, str) or not src_env:
        raise RestoreManifestError("Manifest missing source environment.")
    if not isinstance(src_tier, str) or not src_tier:
        raise RestoreManifestError("Manifest missing source tier.")

    manifest_dir = manifest_path.resolve().parent
    encrypted_path = (manifest_dir / enc_name).resolve()
    if encrypted_path.parent != manifest_dir:
        raise RestoreManifestError("Encrypted artifact path escapes manifest directory.")
    if not encrypted_path.is_file():
        raise RestoreVerificationError("Referenced encrypted backup artifact does not exist.")

    checksum_path = manifest_dir / f"{enc_name}.sha256"
    actual_size = encrypted_path.stat().st_size
    if actual_size != enc_bytes:
        raise RestoreVerificationError(
            f"Encrypted artifact size mismatch: expected {enc_bytes}, got {actual_size}."
        )

    actual_enc_sha = _sha256_file(encrypted_path)
    if actual_enc_sha != enc_sha:
        raise RestoreVerificationError(
            "Encrypted artifact SHA-256 does not match manifest encrypted_sha256."
        )

    if checksum_path.is_file():
        sidecar = checksum_path.read_text(encoding="utf-8").strip()
        expected_sidecar = f"{enc_sha}  {enc_name}"
        if sidecar != expected_sidecar:
            raise RestoreVerificationError(
                "Encrypted artifact checksum file does not match manifest."
            )
    elif require_checksum_file:
        raise RestoreVerificationError("Required `.sha256` sidecar checksum file is missing.")

    return ValidatedManifest(
        schema_version=1,
        alembic_revision=alembic_rev,
        encrypted_path=encrypted_path,
        checksum_path=checksum_path,
        encrypted_bytes=enc_bytes,
        encrypted_sha256=enc_sha,
        plaintext_bytes=pt_bytes,
        plaintext_sha256=pt_sha,
        source_environment=src_env,
        source_tier=src_tier,
    )


def _decrypt_and_verify_dump(
    *,
    manifest: ValidatedManifest,
    identities: list[str],
    tmp_root: Path,
    backend: DecryptionBackend,
    identity_file: Path | None,
) -> Path:
    """Decrypt `.dump.age` into restricted temp dir without materializing prompted keys on disk."""
    plaintext_path = tmp_root / "restored_verify.dump"
    age_cli = shutil.which("age")

    # Prefer pyrage when prompted so prompted identities stay strictly in memory, unless CLI forced.
    if backend == "pyrage":
        use_cli = False
    elif backend == "cli":
        use_cli = True
    else:
        use_cli = age_cli is not None and identity_file is not None

    if use_cli:
        if age_cli is None:
            raise RestoreDecryptionError("`age` CLI requested but executable not found on PATH.")
        out_fd = os.open(
            plaintext_path,
            os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0),
            0o600,
        )
        os.close(out_fd)
        _chmod_and_verify_posix(plaintext_path, 0o600)

        if identity_file is not None:
            proc = subprocess.run(
                [
                    age_cli,
                    "-d",
                    "-i",
                    str(identity_file),
                    "-o",
                    str(plaintext_path),
                    str(manifest.encrypted_path),
                ],
                capture_output=True,
                text=True,
                check=False,
            )
        else:
            # Stream prompted identity via `-i -` so it never touches disk.
            proc = subprocess.run(
                [
                    age_cli,
                    "-d",
                    "-i",
                    "-",
                    "-o",
                    str(plaintext_path),
                    str(manifest.encrypted_path),
                ],
                input=("\n".join(identities) + "\n"),
                capture_output=True,
                text=True,
                check=False,
            )
        if proc.returncode != 0:
            raise RestoreDecryptionError(
                f"`age` CLI decryption failed with exit code {proc.returncode}."
            )
    else:
        if pyrage is None:
            raise RestoreDecryptionError(
                "Neither `age` CLI nor `pyrage` library is available for decryption."
            )
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
        fd = os.open(plaintext_path, flags, 0o600)
        try:
            parsed_identities = [
                pyrage.x25519.Identity.from_str(item) for item in identities
            ]
            with manifest.encrypted_path.open("rb") as src_handle, os.fdopen(
                fd, "wb"
            ) as dst_handle:
                fd = -1
                pyrage.decrypt_io(src_handle, dst_handle, parsed_identities)
        except Exception as exc:
            if fd >= 0:
                try:
                    os.close(fd)
                except OSError:
                    pass
            raise RestoreDecryptionError(
                f"age decryption failed: {type(exc).__name__}"
            ) from exc

    _enforce_path_security(plaintext_path, expected_dir=False)

    actual_pt_bytes = plaintext_path.stat().st_size
    if actual_pt_bytes != manifest.plaintext_bytes:
        raise RestoreDecryptionError(
            f"Decrypted dump size mismatch: expected {manifest.plaintext_bytes}, got {actual_pt_bytes}."
        )
    with plaintext_path.open("rb") as handle:
        magic = handle.read(5)
    if magic != b"PGDMP":
        raise RestoreDecryptionError(
            "Decrypted file failed PostgreSQL custom-format PGDMP header check."
        )

    actual_pt_sha = _sha256_file(plaintext_path)
    if actual_pt_sha != manifest.plaintext_sha256:
        raise RestoreVerificationError(
            "Decrypted dump SHA-256 does not match manifest plaintext_sha256."
        )

    return plaintext_path


def _resolve_credential_password(config: RestoreConfig, *, database: str) -> str:
    if config.password:
        return config.password
    assert config.pgpass_file is not None
    pw = _lookup_pgpass_password(
        config.pgpass_file,
        host=config.target_host,
        port=config.target_port,
        database=database,
        user=config.target_user,
    )
    if pw is None:
        pw = _lookup_pgpass_password(
            config.pgpass_file,
            host=config.target_host,
            port=config.target_port,
            database="*",
            user=config.target_user,
        )
    if not pw:
        raise RestoreConfigError(
            "No matching entry found in PGPASSFILE for target restore host/database/role."
        )
    return pw


def _resolve_credential_line(config: RestoreConfig, *, database: str) -> str:
    pw = _resolve_credential_password(config, database=database)
    return _format_pgpass_line(
        _normalize_host(config.target_host),
        config.target_port,
        database,
        config.target_user,
        pw,
    )


def _sanitized_host_env() -> dict[str, str]:
    env = os.environ.copy()
    for var_name in (
        "PGPASSWORD",
        "PGPASSFILE",
        "PGHOSTADDR",
        "PGHOST",
        "PGPORT",
        "PGUSER",
        "PGDATABASE",
        "PGSERVICE",
        "PGSERVICEFILE",
        "PGSYSCONFDIR",
        "PGOPTIONS",
        "PGSSLMODE",
        "PGSSLROOTCERT",
        "PGSSLCERT",
        "PGSSLKEY",
        "PGSSLCRL",
        "PGTARGETSESSIONATTRS",
        "ADX_RESTORE_DB_PASSWORD",
        "ADX_BACKUP_DB_PASSWORD",
        "ADX_ALEMBIC_CREDENTIAL_FILE",
        "DATABASE_URL",
    ):
        env.pop(var_name, None)
    return env


def _run_pg_command_host(
    args: list[str],
    *,
    config: RestoreConfig,
    database: str,
    tmp_dir: Path,
    pinned: _PinnedTarget | None = None,
) -> subprocess.CompletedProcess[bytes]:
    env = _sanitized_host_env()
    if pinned is not None and pinned.pinned_ip is not None:
        env["PGHOSTADDR"] = pinned.pinned_ip
    if config.ssl_mode is not None:
        env["PGSSLMODE"] = config.ssl_mode
    if config.ssl_root_cert is not None:
        env["PGSSLROOTCERT"] = str(config.ssl_root_cert)

    ephemeral_pgpass: Path | None = None

    if config.pgpass_file is not None and config.password is None:
        env["PGPASSFILE"] = str(config.pgpass_file)
    else:
        ephemeral_pgpass = tmp_dir / f".pgpass_{database}_{secrets.token_hex(4)}"
        _write_restricted_file(
            ephemeral_pgpass,
            (_resolve_credential_line(config, database=database) + "\n").encode("utf-8"),
        )
        env["PGPASSFILE"] = str(ephemeral_pgpass)

    try:
        return subprocess.run(
            args,
            env=env,
            capture_output=True,
            check=False,
        )
    finally:
        if ephemeral_pgpass is not None:
            _secure_unlink(ephemeral_pgpass)


def _stream_into_docker_proc(
    cmd: list[str],
    *,
    prefix_bytes: bytes,
    stream_file: IO[bytes] | None,
) -> subprocess.CompletedProcess[bytes]:
    """Stream prefix + open file handle into a subprocess without full-dump RAM buffering."""
    proc = subprocess.Popen(
        cmd,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    assert proc.stdin is not None
    try:
        if prefix_bytes:
            proc.stdin.write(prefix_bytes)
        if stream_file is not None:
            shutil.copyfileobj(stream_file, proc.stdin, length=1024 * 1024)
        proc.stdin.close()
    except BrokenPipeError:
        pass
    except BaseException:
        proc.kill()
        proc.wait()
        raise
    stdout_bytes = proc.stdout.read() if proc.stdout is not None else b""
    stderr_bytes = proc.stderr.read() if proc.stderr is not None else b""
    returncode = proc.wait()
    return subprocess.CompletedProcess(cmd, returncode, stdout_bytes, stderr_bytes)


def _run_pg_command_docker(
    tool_args: list[str],
    *,
    config: RestoreConfig,
    database: str,
    payload_path: Path | None = None,
    payload_bytes: bytes | None = None,
    pinned: _PinnedTarget | None = None,
) -> subprocess.CompletedProcess[bytes]:
    """Run psql/pg_restore inside Docker streaming `.pgpass`, optional CA, and payload cleanly."""
    if payload_path is not None and payload_bytes is not None:
        raise ValueError("Provide either payload_path or payload_bytes, not both.")
    assert config.docker_container is not None
    pgpass_line = _resolve_credential_line(config, database=database)

    ca_b64 = ""
    if config.ssl_root_cert is not None:
        ca_b64 = base64.b64encode(config.ssl_root_cert.read_bytes()).decode("ascii")

    pin_exports: list[str] = [
        "unset PGPASSWORD PGPASSFILE PGHOSTADDR PGHOST PGPORT PGUSER PGDATABASE "
        "PGSERVICE PGSERVICEFILE PGSYSCONFDIR PGOPTIONS PGSSLMODE PGSSLROOTCERT "
        "PGSSLCERT PGSSLKEY PGSSLCRL PGTARGETSESSIONATTRS"
    ]
    if pinned is not None and pinned.pinned_ip is not None:
        validated_ip = ipaddress.ip_address(pinned.pinned_ip).compressed
        pin_exports.append(f"export PGHOSTADDR='{validated_ip}'")
    if config.ssl_mode is not None:
        if config.ssl_mode not in _ALLOWED_SSL_MODES:
            raise RestoreConfigError(f"Unsupported ssl_mode: {config.ssl_mode!r}")
        pin_exports.append(f"export PGSSLMODE='{config.ssl_mode}'")
    env_setup = "; ".join(pin_exports) + "; "

    if payload_path is None and payload_bytes is None:
        inner_script = (
            env_setup
            + 'IFS= read -r pgpass_line || exit 91; '
            + 'IFS= read -r ca_b64 || exit 91; '
            + 'tmp_pg=$(mktemp /tmp/adx_pgpass.XXXXXX) || exit 92; '
            + 'tmp_ca=""; '
            + 'cleanup() { rm -f "$tmp_pg" ${tmp_ca:+"$tmp_ca"}; }; '
            + 'trap cleanup EXIT INT TERM HUP; '
            + 'chmod 600 "$tmp_pg" || exit 93; '
            + 'printf "%s\\n" "$pgpass_line" > "$tmp_pg" || exit 94; '
            + 'if [ -n "$ca_b64" ]; then '
            + 'tmp_ca=$(mktemp /tmp/adx_ca.XXXXXX) || exit 95; '
            + 'chmod 600 "$tmp_ca" || exit 95; '
            + 'printf "%s" "$ca_b64" | base64 -d > "$tmp_ca" || exit 95; '
            + 'export PGSSLROOTCERT="$tmp_ca"; '
            + 'fi; '
            + 'export PGPASSFILE="$tmp_pg"; '
            + '"$@"; status=$?; '
            + 'cleanup; '
            + 'exit "$status"'
        )
        prefix = (pgpass_line + "\n" + ca_b64 + "\n").encode("utf-8")
        stream_handle = None
    else:
        inner_script = (
            env_setup
            + 'IFS= read -r pgpass_line || exit 91; '
            + 'IFS= read -r ca_b64 || exit 91; '
            + 'tmp_pg=$(mktemp /tmp/adx_pgpass.XXXXXX) || exit 92; '
            + 'tmp_in=$(mktemp /tmp/adx_restore_in.XXXXXX) || { rm -f "$tmp_pg"; exit 93; }; '
            + 'tmp_ca=""; '
            + 'cleanup() { rm -f "$tmp_pg" "$tmp_in" ${tmp_ca:+"$tmp_ca"}; }; '
            + 'trap cleanup EXIT INT TERM HUP; '
            + 'chmod 600 "$tmp_pg" "$tmp_in" || exit 94; '
            + 'printf "%s\\n" "$pgpass_line" > "$tmp_pg" || exit 95; '
            + 'if [ -n "$ca_b64" ]; then '
            + 'tmp_ca=$(mktemp /tmp/adx_ca.XXXXXX) || exit 95; '
            + 'chmod 600 "$tmp_ca" || exit 95; '
            + 'printf "%s" "$ca_b64" | base64 -d > "$tmp_ca" || exit 95; '
            + 'export PGSSLROOTCERT="$tmp_ca"; '
            + 'fi; '
            + 'cat > "$tmp_in" || exit 96; '
            + 'export PGPASSFILE="$tmp_pg"; '
            + '"$@" "$tmp_in"; status=$?; '
            + 'cleanup; '
            + 'exit "$status"'
        )
        prefix = (pgpass_line + "\n" + ca_b64 + "\n").encode("utf-8")
        if payload_bytes is not None:
            prefix += payload_bytes
            stream_handle = None
        else:
            stream_handle = payload_path  # opened below

    cmd = [
        "docker",
        "exec",
        "-i",
        config.docker_container,
        "sh",
        "-c",
        inner_script,
        "--",
        *tool_args,
    ]
    if stream_handle is not None:
        with stream_handle.open("rb") as fh:
            return _stream_into_docker_proc(cmd, prefix_bytes=prefix, stream_file=fh)
    return _stream_into_docker_proc(cmd, prefix_bytes=prefix, stream_file=None)


def _exec_psql(
    sql: str,
    *,
    config: RestoreConfig,
    database: str,
    tmp_dir: Path,
    psql_vars: dict[str, str] | None = None,
    pinned: _PinnedTarget | None = None,
) -> subprocess.CompletedProcess[bytes]:
    if psql_vars:
        # Execute via -f so psql expands :'var' safely without -c interpolation errors.
        return _exec_psql_file_bytes(
            (sql.rstrip() + "\n").encode("utf-8"),
            config=config,
            database=database,
            tmp_dir=tmp_dir,
            single_transaction=False,
            psql_vars=psql_vars,
            tuples_only_unaligned=True,
            pinned=pinned,
        )

    connect_host = pinned.norm_host if pinned is not None else _normalize_host(config.target_host)

    if config.docker_container is not None:
        tool_args = [
            "psql",
            "-X",
            "-q",
            "-v",
            "ON_ERROR_STOP=1",
            "-h",
            connect_host,
            "-p",
            str(config.target_port),
            "-U",
            config.target_user,
            "-d",
            database,
            "-tAc",
            sql,
        ]
        return _run_pg_command_docker(
            tool_args, config=config, database=database, pinned=pinned
        )

    psql_bin = shutil.which("psql")
    if not psql_bin:
        raise RestoreExecutionError("`psql` executable not found on PATH.")
    tool_args = [
        psql_bin,
        "-X",
        "-q",
        "-v",
        "ON_ERROR_STOP=1",
        "-h",
        connect_host,
        "-p",
        str(config.target_port),
        "-U",
        config.target_user,
        "-d",
        database,
        "-tAc",
        sql,
    ]
    return _run_pg_command_host(
        tool_args, config=config, database=database, tmp_dir=tmp_dir, pinned=pinned
    )


def _exec_psql_file_bytes(
    sql_bytes: bytes,
    *,
    config: RestoreConfig,
    database: str,
    tmp_dir: Path,
    single_transaction: bool = False,
    psql_vars: dict[str, str] | None = None,
    tuples_only_unaligned: bool = False,
    pinned: _PinnedTarget | None = None,
) -> subprocess.CompletedProcess[bytes]:
    extra_flags: list[str] = ["--single-transaction"] if single_transaction else []
    if tuples_only_unaligned:
        extra_flags.extend(["-t", "-A"])
    if psql_vars:
        for k, v in psql_vars.items():
            extra_flags.extend(["-v", f"{k}={v}"])

    connect_host = pinned.norm_host if pinned is not None else _normalize_host(config.target_host)

    if config.docker_container is not None:
        tool_args = [
            "psql",
            "-X",
            "-q",
            "-v",
            "ON_ERROR_STOP=1",
            *extra_flags,
            "-h",
            connect_host,
            "-p",
            str(config.target_port),
            "-U",
            config.target_user,
            "-d",
            database,
            "-f",
        ]
        return _run_pg_command_docker(
            tool_args,
            config=config,
            database=database,
            payload_bytes=sql_bytes,
            pinned=pinned,
        )

    psql_bin = shutil.which("psql")
    if not psql_bin:
        raise RestoreExecutionError("`psql` executable not found on PATH.")
    sql_tmp = tmp_dir / f"script_{secrets.token_hex(4)}.sql"
    _write_restricted_file(sql_tmp, sql_bytes)
    try:
        tool_args = [
            psql_bin,
            "-X",
            "-q",
            "-v",
            "ON_ERROR_STOP=1",
            *extra_flags,
            "-h",
            connect_host,
            "-p",
            str(config.target_port),
            "-U",
            config.target_user,
            "-d",
            database,
            "-f",
            str(sql_tmp),
        ]
        return _run_pg_command_host(
            tool_args,
            config=config,
            database=database,
            tmp_dir=tmp_dir,
            pinned=pinned,
        )
    finally:
        _secure_unlink(sql_tmp)


def _verify_pg_restore_toc(
    dump_path: Path,
    *,
    config: RestoreConfig,
) -> str:
    """Validate `pg_restore --list` by streaming the dump without loading full bytes in RAM."""
    if config.docker_container is not None:
        with dump_path.open("rb") as fh:
            proc = _stream_into_docker_proc(
                ["docker", "exec", "-i", config.docker_container, "pg_restore", "--list"],
                prefix_bytes=b"",
                stream_file=fh,
            )
    else:
        pg_restore_bin = shutil.which("pg_restore")
        if not pg_restore_bin:
            raise RestoreExecutionError("`pg_restore` executable not found on PATH.")
        proc = subprocess.run(
            [pg_restore_bin, "--list", str(dump_path)],
            capture_output=True,
            check=False,
        )

    if proc.returncode != 0:
        raise RestoreVerificationError("pg_restore --list rejected decrypted dump artifact.")
    toc_text = proc.stdout.decode("utf-8", errors="replace")
    if "TABLE DATA" not in toc_text and "TABLE public" not in toc_text:
        raise RestoreVerificationError("Decrypted dump TOC contains no expected table entries.")
    return toc_text


def _prepare_and_validate_target_database(
    *,
    config: RestoreConfig,
    tmp_dir: Path,
    pinned: _PinnedTarget | None = None,
) -> None:
    """Verify server isolation (`adx_os` absent + system_identifier check) and target emptiness."""
    server_sql = (
        "SELECT json_build_object("
        "'has_adx_os', EXISTS (SELECT 1 FROM pg_database WHERE datname = 'adx_os'),"
        "'system_identifier', (SELECT system_identifier::text FROM pg_control_system())"
        ")::text;"
    )
    server_probe = _exec_psql(
        server_sql,
        config=config,
        database="postgres",
        tmp_dir=tmp_dir,
        pinned=pinned,
    )
    if server_probe.returncode != 0:
        raise RestoreTargetError("Failed to inspect target PostgreSQL server catalog.")
    raw_probe = server_probe.stdout.decode("utf-8", errors="replace").strip()
    try:
        srv_info = json.loads(raw_probe)
    except json.JSONDecodeError as exc:
        raise RestoreTargetError(
            "Target PostgreSQL server returned invalid server catalog metadata."
        ) from exc
    if not isinstance(srv_info, dict):
        raise RestoreTargetError("Target PostgreSQL server catalog payload must be a JSON object.")
    if srv_info.get("has_adx_os"):
        raise RestoreTargetError(
            "Target PostgreSQL server hosts primary database 'adx_os'; refusing restore on primary server."
        )

    env_forbidden_sys_ids = {
        s.strip()
        for s in (os.environ.get("ADX_RESTORE_FORBIDDEN_SYSTEM_IDS") or "").split(",")
        if s.strip()
    }
    all_forbidden_sys_ids = env_forbidden_sys_ids | {
        s.strip() for s in config.forbidden_system_ids if s.strip()
    }
    raw_sys_id = srv_info.get("system_identifier")
    if raw_sys_id is None or isinstance(raw_sys_id, bool) or not isinstance(raw_sys_id, (str, int)):
        raise RestoreTargetError(
            "Target PostgreSQL server returned missing or invalid system_identifier."
        )
    actual_sys_id = str(raw_sys_id).strip()
    if not actual_sys_id or not actual_sys_id.isdigit():
        raise RestoreTargetError(
            "Target PostgreSQL server returned empty or non-numeric system_identifier."
        )
    if actual_sys_id in all_forbidden_sys_ids:
        raise RestoreTargetError(
            "Target PostgreSQL cluster system_identifier matches forbidden production server."
        )

    # Parameterized target DB existence query (never f-string interpolated into SQL).
    exists_proc = _exec_psql(
        "SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db_name')::text;",
        config=config,
        database="postgres",
        tmp_dir=tmp_dir,
        psql_vars={"db_name": config.target_database},
        pinned=pinned,
    )
    if exists_proc.returncode != 0:
        raise RestoreTargetError("Failed to query target database existence.")
    target_exists = (
        exists_proc.stdout.decode("utf-8", errors="replace").strip().lower() == "true"
    )

    if config.create_target_db:
        if target_exists:
            raise RestoreTargetError(
                f"Target database {config.target_database!r} already exists; refusing to drop or overwrite."
            )
        create_proc = _exec_psql_file_bytes(
            b"SELECT format('CREATE DATABASE %I', :'db_name') \\gexec\n",
            config=config,
            database="postgres",
            tmp_dir=tmp_dir,
            single_transaction=False,
            psql_vars={"db_name": config.target_database},
            pinned=pinned,
        )
        if create_proc.returncode != 0:
            raise RestoreTargetError(
                f"Failed to create isolated target database {config.target_database!r}."
            )
    else:
        if not target_exists:
            raise RestoreTargetError(
                f"Target database {config.target_database!r} does not exist (pass --create-target-db to create cleanly)."
            )

    # Catalog-wide emptiness check across all non-system schemas and object categories.
    empty_sql = """
    SELECT json_build_object(
        'extra_schemas', (
            SELECT count(*) FROM pg_namespace n
            WHERE n.nspname NOT IN ('pg_catalog', 'information_schema', 'public')
              AND n.nspname NOT LIKE 'pg_toast%'
              AND n.nspname NOT LIKE 'pg_temp_%'
        ),
        'relations', (
            SELECT count(*) FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
              AND n.nspname NOT LIKE 'pg_toast%'
              AND n.nspname NOT LIKE 'pg_temp_%'
              AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f', 'c')
        ),
        'functions', (
            SELECT count(*) FROM pg_proc p
            JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
              AND n.nspname NOT LIKE 'pg_toast%'
              AND n.nspname NOT LIKE 'pg_temp_%'
        ),
        'types', (
            SELECT count(*) FROM pg_type t
            JOIN pg_namespace n ON n.oid = t.typnamespace
            WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
              AND n.nspname NOT LIKE 'pg_toast%'
              AND n.nspname NOT LIKE 'pg_temp_%'
              AND t.typtype IN ('c', 'e', 'd', 'r', 'm', 'b')
              AND NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.oid = t.typrelid)
        ),
        'extensions', (
            SELECT count(*) FROM pg_extension WHERE extname <> 'plpgsql'
        ),
        'event_triggers', (
            SELECT count(*) FROM pg_event_trigger
        )
    )::text;
    """.strip()
    empty_proc = _exec_psql(
        empty_sql,
        config=config,
        database=config.target_database,
        tmp_dir=tmp_dir,
        pinned=pinned,
    )
    if empty_proc.returncode != 0:
        raise RestoreTargetError("Failed to verify catalog-wide emptiness of target database.")
    empty_counts = json.loads(empty_proc.stdout.decode("utf-8", errors="replace").strip())
    non_empty_categories = {
        k: int(v) for k, v in empty_counts.items() if int(v) != 0
    }
    if non_empty_categories:
        raise RestoreTargetError(
            f"Target database {config.target_database!r} is not empty ({non_empty_categories}); refusing overwrite."
        )


def _execute_pg_restore(
    dump_path: Path,
    *,
    config: RestoreConfig,
    tmp_dir: Path,
    pinned: _PinnedTarget | None = None,
) -> None:
    """Run atomic PostgreSQL 16 pg_restore without --clean or --if-exists, streaming dump payload."""
    connect_host = pinned.norm_host if pinned is not None else _normalize_host(config.target_host)
    if config.docker_container is not None:
        tool_args = [
            "pg_restore",
            "-h",
            connect_host,
            "-p",
            str(config.target_port),
            "-U",
            config.target_user,
            "-d",
            config.target_database,
            "--format=custom",
            "--no-owner",
            "--no-acl",
            "--exit-on-error",
            "--single-transaction",
        ]
        proc = _run_pg_command_docker(
            tool_args,
            config=config,
            database=config.target_database,
            payload_path=dump_path,
            pinned=pinned,
        )
    else:
        pg_restore_bin = shutil.which("pg_restore")
        if not pg_restore_bin:
            raise RestoreExecutionError("`pg_restore` executable not found on PATH.")
        tool_args = [
            pg_restore_bin,
            "-h",
            connect_host,
            "-p",
            str(config.target_port),
            "-U",
            config.target_user,
            "-d",
            config.target_database,
            "--format=custom",
            "--no-owner",
            "--no-acl",
            "--exit-on-error",
            "--single-transaction",
            str(dump_path),
        ]
        proc = _run_pg_command_host(
            tool_args,
            config=config,
            database=config.target_database,
            tmp_dir=tmp_dir,
            pinned=pinned,
        )

    if proc.returncode != 0:
        raise RestoreExecutionError(
            f"pg_restore failed with exit code {proc.returncode}."
        )


def _inspect_cluster_roles(
    *,
    config: RestoreConfig,
    tmp_dir: Path,
    pinned: _PinnedTarget | None = None,
) -> dict[str, tuple[bool, bool, bool, bool, bool, bool, bool] | None]:
    sql = (
        "SELECT COALESCE(json_object_agg(rolname, json_build_array("
        "rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolinherit, rolreplication, rolbypassrls"
        ")), '{}'::json)::text "
        "FROM pg_roles WHERE rolname IN ('adx_os_app', 'adx_os_backup');"
    )
    proc = _exec_psql(
        sql,
        config=config,
        database=config.target_database,
        tmp_dir=tmp_dir,
        pinned=pinned,
    )
    if proc.returncode != 0:
        raise RestoreVerificationError("Failed to inspect pg_roles on target server.")
    raw = json.loads(proc.stdout.decode("utf-8", errors="replace").strip() or "{}")
    parsed: dict[str, tuple[bool, bool, bool, bool, bool, bool, bool] | None] = {
        "adx_os_app": None,
        "adx_os_backup": None,
    }
    for role_name in ("adx_os_app", "adx_os_backup"):
        arr = raw.get(role_name)
        if arr is not None:
            parsed[role_name] = tuple(bool(x) for x in arr)  # type: ignore[assignment]
    return parsed


def _apply_db_local_grants(
    *,
    config: RestoreConfig,
    tmp_dir: Path,
    revision: str,
    pinned: _PinnedTarget | None = None,
) -> None:
    """Apply explicit DB-local grants atomically; fail closed if roles are missing."""
    expectation = _resolve_schema_expectation(revision)
    roles = _inspect_cluster_roles(config=config, tmp_dir=tmp_dir, pinned=pinned)
    missing = [name for name, flags in roles.items() if flags is None]
    if missing:
        raise RestoreVerificationError(
            f"Cannot apply DB-local grants; required cluster roles missing (never auto-created): {', '.join(missing)}"
        )

    combined = _build_app_db_grants_sql(expectation) + "\n\n" + _BACKUP_DB_GRANTS_SQL + "\n"
    proc = _exec_psql_file_bytes(
        combined.encode("utf-8"),
        config=config,
        database=config.target_database,
        tmp_dir=tmp_dir,
        single_transaction=True,
        pinned=pinned,
    )
    if proc.returncode != 0:
        raise RestoreExecutionError("Failed to apply explicit DB-local role grants atomically.")


def _run_optional_alembic_check(
    config: RestoreConfig,
    *,
    tmp_dir: Path,
    pinned: _PinnedTarget | None = None,
) -> bool:
    """Execute `alembic check` via ephemeral credential file + URL.create() with pinned host."""
    assert config.alembic_api_root is not None
    if pinned is None:
        pinned = validate_restore_config(config)

    connect_host = pinned.pinned_ip or pinned.norm_host
    password = _resolve_credential_password(config, database=config.target_database)
    env = _sanitized_host_env()

    ephemeral_cred_file = tmp_dir / f".alembic_creds_{secrets.token_hex(6)}.json"
    cred_payload: dict[str, Any] = {
        "drivername": "postgresql+asyncpg",
        "username": config.target_user,
        "password": password,
        "host": connect_host,
        "port": config.target_port,
        "database": config.target_database,
        "ssl_mode": config.ssl_mode,
        "ssl_root_cert": str(config.ssl_root_cert) if config.ssl_root_cert is not None else None,
    }
    _write_restricted_file(
        ephemeral_cred_file,
        json.dumps(cred_payload, separators=(",", ":")).encode("utf-8"),
    )
    env["ADX_ALEMBIC_CREDENTIAL_FILE"] = str(ephemeral_cred_file)
    # Also set passwordless DATABASE_URL cleanly so Settings never picks up stray env/.env values.
    env["DATABASE_URL"] = (
        f"postgresql+asyncpg://{config.target_user}@"
        f"{_format_url_host(connect_host)}:{config.target_port}/{config.target_database}"
    )

    try:
        proc = subprocess.run(
            [sys.executable, "-m", "alembic", "check"],
            cwd=str(config.alembic_api_root),
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
    finally:
        _secure_unlink(ephemeral_cred_file)

    if proc.returncode != 0:
        raise RestoreVerificationError("alembic check failed on restored database.")
    return True


def _effective_expect_bootstrapped(
    *,
    config: RestoreConfig,
    manifest: ValidatedManifest,
) -> bool:
    if config.allow_unbootstrapped:
        return False
    if config.expect_bootstrapped is not None:
        return config.expect_bootstrapped
    if (
        config.environment in {"staging", "recovery"}
        or manifest.source_environment == "production"
    ):
        return True
    return False


def _effective_verify_roles(
    *,
    config: RestoreConfig,
    manifest: ValidatedManifest,
) -> RoleVerifyMode:
    if config.verify_roles is not None:
        return config.verify_roles
    if (
        config.apply_db_grants
        or config.environment in {"staging", "recovery"}
        or manifest.source_environment == "production"
    ):
        return "required"
    return "if-present"


def verify_restored_database(
    *,
    config: RestoreConfig,
    manifest: ValidatedManifest,
    tmp_dir: Path,
    pinned: _PinnedTarget | None = None,
) -> VerificationReport:
    """Verify schema, constraints, triggers, immutability, RBAC, bootstrap seal, and roles."""
    if pinned is None:
        pinned = validate_restore_config(config)
    expected_rev = config.expected_alembic_revision or manifest.alembic_revision

    rev_proc = _exec_psql(
        "SELECT version_num FROM public.alembic_version LIMIT 1;",
        config=config,
        database=config.target_database,
        tmp_dir=tmp_dir,
        pinned=pinned,
    )
    if rev_proc.returncode != 0:
        raise RestoreVerificationError("Missing or unreadable public.alembic_version.")
    actual_rev = rev_proc.stdout.decode("utf-8", errors="replace").strip()
    if actual_rev != expected_rev:
        raise RestoreVerificationError(
            f"Alembic revision mismatch: expected {expected_rev!r}, got {actual_rev!r}."
        )
    expectation = _resolve_schema_expectation(actual_rev)

    meta_sql = """
    SELECT json_build_object(
        'tables', (SELECT COALESCE(json_agg(table_name ORDER BY table_name), '[]'::json)
                   FROM information_schema.tables
                   WHERE table_schema = 'public' AND table_type = 'BASE TABLE'),
        'sequences', (SELECT COALESCE(json_agg(sequence_name ORDER BY sequence_name), '[]'::json)
                      FROM information_schema.sequences
                      WHERE sequence_schema = 'public'),
        'functions', (SELECT COALESCE(json_agg(p.proname ORDER BY p.proname), '[]'::json)
                      FROM pg_proc p
                      JOIN pg_namespace n ON n.oid = p.pronamespace
                      WHERE n.nspname = 'public'),
        'triggers', (SELECT COALESCE(json_agg(json_build_array(c.relname, t.tgname) ORDER BY c.relname, t.tgname), '[]'::json)
                     FROM pg_trigger t
                     JOIN pg_class c ON c.oid = t.tgrelid
                     JOIN pg_namespace n ON n.oid = c.relnamespace
                     WHERE n.nspname = 'public' AND NOT t.tgisinternal AND t.tgenabled <> 'D'),
        'indexes', (SELECT COALESCE(json_agg(indexname ORDER BY indexname), '[]'::json)
                    FROM pg_indexes WHERE schemaname = 'public'),
        'fks', (SELECT COALESCE(json_agg(con.conname ORDER BY con.conname), '[]'::json)
                FROM pg_constraint con
                JOIN pg_namespace n ON n.oid = con.connamespace
                WHERE n.nspname = 'public' AND con.contype = 'f'),
        'checks', (SELECT COALESCE(json_agg(con.conname ORDER BY con.conname), '[]'::json)
                   FROM pg_constraint con
                   JOIN pg_namespace n ON n.oid = con.connamespace
                   WHERE n.nspname = 'public' AND con.contype = 'c'),
        'uniques', (SELECT COALESCE(json_agg(con.conname ORDER BY con.conname), '[]'::json)
                    FROM pg_constraint con
                    JOIN pg_namespace n ON n.oid = con.connamespace
                    WHERE n.nspname = 'public' AND con.contype = 'u')
    )::text;
    """.strip()
    meta_proc = _exec_psql(
        meta_sql,
        config=config,
        database=config.target_database,
        tmp_dir=tmp_dir,
        pinned=pinned,
    )
    if meta_proc.returncode != 0:
        raise RestoreVerificationError("Failed to inspect restored PostgreSQL schema metadata.")
    meta = json.loads(meta_proc.stdout.decode("utf-8", errors="replace").strip())

    tables = set(meta.get("tables", []))
    missing_tables = [t for t in expectation.tables if t not in tables]
    if missing_tables:
        raise RestoreVerificationError(f"Restored database missing tables: {missing_tables}")

    sequences = list(meta.get("sequences", []))

    funcs = set(meta.get("functions", []))
    missing_funcs = [f for f in expectation.functions if f not in funcs]
    if missing_funcs:
        raise RestoreVerificationError(
            f"Restored database missing trigger functions: {missing_funcs}"
        )

    triggers = {(pair[0], pair[1]) for pair in meta.get("triggers", [])}
    missing_triggers = [pair for pair in expectation.triggers if pair not in triggers]
    if missing_triggers:
        raise RestoreVerificationError(
            f"Restored database missing active triggers: {missing_triggers}"
        )

    indexes = set(meta.get("indexes", []))
    missing_indexes = [ix for ix in expectation.indexes if ix not in indexes]
    if missing_indexes:
        raise RestoreVerificationError(f"Restored database missing indexes: {missing_indexes}")

    fks = set(meta.get("fks", []))
    missing_fks = [fk for fk in expectation.foreign_keys if fk not in fks]
    if missing_fks:
        raise RestoreVerificationError(
            f"Restored database missing foreign keys: {missing_fks}"
        )

    checks = set(meta.get("checks", []))
    missing_checks = [ck for ck in expectation.check_constraints if ck not in checks]
    if missing_checks:
        raise RestoreVerificationError(
            f"Restored database missing check constraints: {missing_checks}"
        )

    uniques = set(meta.get("uniques", []))
    missing_uniques = [uq for uq in expectation.unique_constraints if uq not in uniques]
    if missing_uniques:
        raise RestoreVerificationError(
            f"Restored database missing unique constraints: {missing_uniques}"
        )

    # Rolled-back audit immutability AND set_updated_at() functional probes
    probe_sql = """
    BEGIN;
    DO $$
    DECLARE
        v_org_id uuid;
        v_audit_id uuid;
        v_blocked boolean;
        v_msg text;
        v_before_ts timestamptz;
        v_after_ts timestamptz;
    BEGIN
        -- 1. Functional set_updated_at() probe
        INSERT INTO public.organisations (code, name, slug, is_active, settings, updated_at)
        VALUES ('_PROBE_UPD', 'Probe UpdatedAt', '_probe_upd', true, '{}'::jsonb, '2020-01-01T00:00:00Z'::timestamptz)
        RETURNING id, updated_at INTO v_org_id, v_before_ts;

        PERFORM set_config('app.organisation_id', v_org_id::text, true);

        UPDATE public.organisations SET name = 'Probe UpdatedAt 2' WHERE id = v_org_id
        RETURNING updated_at INTO v_after_ts;

        IF v_after_ts IS NULL OR v_after_ts <= v_before_ts THEN
            RAISE EXCEPTION 'set_updated_at() trigger did not advance updated_at';
        END IF;

        -- 2. Audit immutability probe requiring explicit trigger message ('append-only')
        SELECT id INTO v_audit_id FROM public.audit_logs LIMIT 1;
        IF v_audit_id IS NULL THEN
            INSERT INTO public.audit_logs (organisation_id, actor_type, action, entity_type, entity_id, metadata)
            VALUES (v_org_id, 'system', 'restore.probe', 'organisation', v_org_id::text, '{}'::jsonb)
            RETURNING id INTO v_audit_id;
        END IF;

        v_blocked := false;
        BEGIN
            UPDATE public.audit_logs SET action = 'tampered' WHERE id = v_audit_id;
        EXCEPTION WHEN insufficient_privilege THEN
            GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
            IF v_msg ILIKE '%append-only%' THEN
                v_blocked := true;
            ELSE
                RAISE EXCEPTION 'Blocked by unexpected insufficient_privilege instead of audit trigger: %', v_msg;
            END IF;
        END;
        IF NOT v_blocked THEN
            RAISE EXCEPTION 'audit_logs UPDATE was NOT blocked by trigger';
        END IF;

        v_blocked := false;
        BEGIN
            DELETE FROM public.audit_logs WHERE id = v_audit_id;
        EXCEPTION WHEN insufficient_privilege THEN
            GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
            IF v_msg ILIKE '%append-only%' THEN
                v_blocked := true;
            ELSE
                RAISE EXCEPTION 'Blocked by unexpected insufficient_privilege instead of audit trigger: %', v_msg;
            END IF;
        END;
        IF NOT v_blocked THEN
            RAISE EXCEPTION 'audit_logs DELETE was NOT blocked by trigger';
        END IF;
    END
    $$;
    ROLLBACK;
    """.strip()
    probe_proc = _exec_psql_file_bytes(
        probe_sql.encode("utf-8"),
        config=config,
        database=config.target_database,
        tmp_dir=tmp_dir,
        pinned=pinned,
    )
    if probe_proc.returncode != 0:
        raise RestoreVerificationError(
            "Audit immutability trigger (`append-only`) or set_updated_at() probe failed."
        )

    # Non-PII counts, ADG/OWNER_DIRECTOR RBAC integrity, and bootstrap seal check
    count_entries = ",\n            ".join(
        f"'{tbl}', (SELECT count(*) FROM public.{tbl})"
        for tbl in expectation.non_pii_count_tables
    )
    domain_sql = f"""
    BEGIN;
    DO $$
    DECLARE
        v_adg_id uuid;
    BEGIN
        SELECT id INTO v_adg_id FROM public.organisations WHERE code = 'ADG';
        IF v_adg_id IS NOT NULL THEN
            PERFORM set_config('app.organisation_id', v_adg_id::text, true);
        END IF;
    END
    $$;
    SELECT json_build_object(
        'counts', json_build_object(
            {count_entries}
        ),
        'adg_active', COALESCE((SELECT is_active FROM public.organisations WHERE code = 'ADG'), false),
        'owner_perm_count', COALESCE((
            SELECT count(DISTINCT p.id)
            FROM public.organisations o
            JOIN public.roles r ON r.organisation_id = o.id AND r.code = 'OWNER_DIRECTOR' AND r.is_active = true
            JOIN public.role_permissions rp ON rp.organisation_id = o.id AND rp.role_id = r.id
            JOIN public.permissions p ON p.id = rp.permission_id
            WHERE o.code = 'ADG'
        ), 0),
        'foundation_seed_present', EXISTS (
            SELECT 1 FROM public.audit_logs a
            JOIN public.organisations o ON o.id = a.organisation_id
            WHERE o.code = 'ADG'
              AND a.action = 'seed.foundation.executed'
              AND a.actor_type = 'system'
              AND a.actor_membership_id IS NULL
        ),
        'bootstrap_seal_present', EXISTS (
            SELECT 1 FROM public.audit_logs a
            JOIN public.organisations o ON o.id = a.organisation_id
            WHERE o.code = 'ADG'
              AND a.action = 'bootstrap.owner.provisioned'
              AND a.actor_type = 'user'
              AND a.actor_membership_id IS NOT NULL
        ),
        'bootstrap_owner_active', EXISTS (
            SELECT 1
            FROM public.organisations o
            JOIN public.organisation_memberships om ON om.organisation_id = o.id AND om.status = 'active'
            JOIN public.users u ON u.id = om.user_id AND u.is_active = true AND u.is_verified = true
            JOIN public.user_roles ur ON ur.organisation_id = o.id AND ur.membership_id = om.id
            JOIN public.roles r ON r.organisation_id = o.id AND r.id = ur.role_id
                AND r.code = 'OWNER_DIRECTOR' AND r.is_active = true
            WHERE o.code = 'ADG'
        )
    )::text;
    COMMIT;
    """.strip()
    domain_proc = _exec_psql_file_bytes(
        domain_sql.encode("utf-8"),
        config=config,
        database=config.target_database,
        tmp_dir=tmp_dir,
        pinned=pinned,
    )
    if domain_proc.returncode != 0:
        raise RestoreVerificationError("Failed to verify restored domain/RBAC relationships.")
    domain_lines = [
        line.strip()
        for line in domain_proc.stdout.decode("utf-8", errors="replace").splitlines()
        if line.strip().startswith("{")
    ]
    if not domain_lines:
        raise RestoreVerificationError("Failed to parse restored domain/RBAC verification output.")
    domain = json.loads(domain_lines[-1])

    counts = {str(k): int(v) for k, v in domain["counts"].items()}
    adg_active = bool(domain["adg_active"])
    owner_perm_count = int(domain["owner_perm_count"])
    foundation_seed_present = bool(domain["foundation_seed_present"])
    bootstrap_seal_present = bool(domain["bootstrap_seal_present"])
    bootstrap_owner_active = bool(domain["bootstrap_owner_active"])

    if not adg_active:
        raise RestoreVerificationError("Restored ADG organisation is missing or inactive.")
    if counts["permissions"] != 46 or owner_perm_count != 46:
        raise RestoreVerificationError(
            f"Expected 46 global permissions and 46 OWNER_DIRECTOR grants on ADG; got {counts['permissions']} / {owner_perm_count}."
        )

    require_bootstrap = _effective_expect_bootstrapped(config=config, manifest=manifest)
    if require_bootstrap and (not bootstrap_seal_present or not bootstrap_owner_active):
        raise RestoreVerificationError(
            "Expected Owner bootstrap seal (`bootstrap.owner.provisioned`) and active OWNER_DIRECTOR user on ADG, but verification failed."
        )

    role_mode = _effective_verify_roles(config=config, manifest=manifest)
    role_checks: dict[str, str] = {}
    if role_mode != "skip":
        roles = _inspect_cluster_roles(config=config, tmp_dir=tmp_dir, pinned=pinned)
        expected_flags = (True, False, False, False, False, False, False)
        for role_name in ("adx_os_app", "adx_os_backup"):
            flags = roles[role_name]
            if flags is None:
                if role_mode == "required":
                    raise RestoreVerificationError(
                        f"Required role {role_name!r} missing from target PostgreSQL cluster."
                    )
                role_checks[role_name] = "skipped_missing"
                continue
            if flags != expected_flags:
                raise RestoreVerificationError(
                    f"Role {role_name!r} has unsafe PostgreSQL attributes: {flags}."
                )

        if roles["adx_os_app"] is not None:
            app_read_stmts = "\n                ".join(
                f"PERFORM count(*) FROM public.{tbl};"
                for tbl in expectation.runtime_read_probe_tables
            )
            priv_checks: list[str] = []
            for tbl, privs_csv in expectation.app_table_grants:
                allowed_set = {p.strip().upper() for p in privs_csv.split(",") if p.strip()}
                for priv in ("SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE"):
                    if priv in allowed_set:
                        priv_checks.append(
                            f"IF NOT has_table_privilege('adx_os_app', 'public.{tbl}', '{priv}') THEN "
                            f"RAISE EXCEPTION 'adx_os_app missing {priv} on public.{tbl}'; END IF;"
                        )
                    else:
                        priv_checks.append(
                            f"IF has_table_privilege('adx_os_app', 'public.{tbl}', '{priv}') THEN "
                            f"RAISE EXCEPTION 'adx_os_app unexpectedly holds {priv} on public.{tbl}'; END IF;"
                        )
            app_priv_checks_sql = "\n                ".join(priv_checks)
            app_probe_sql = f"""
            BEGIN;
            SET LOCAL ROLE adx_os_app;
            DO $$
            DECLARE
                v_org uuid;
                v_blocked boolean;
            BEGIN
                SELECT id INTO v_org FROM public.organisations WHERE code = 'ADG';
                PERFORM set_config('app.organisation_id', v_org::text, true);
                {app_read_stmts}
                {app_priv_checks_sql}

                EXECUTE
                    'INSERT INTO public.audit_logs (organisation_id, actor_type, action, entity_type, entity_id, metadata) '
                    'VALUES ($1, ''system'', ''restore.app_role.probe'', ''organisation'', $1::text, ''{{}}''::jsonb)'
                USING v_org;

                v_blocked := false;
                BEGIN
                    EXECUTE 'UPDATE public.audit_logs SET action = ''tampered''';
                EXCEPTION WHEN insufficient_privilege THEN
                    v_blocked := true;
                END;
                IF NOT v_blocked THEN
                    RAISE EXCEPTION 'adx_os_app UPDATE on audit_logs was not rejected';
                END IF;

                v_blocked := false;
                BEGIN
                    EXECUTE 'DELETE FROM public.audit_logs';
                EXCEPTION WHEN insufficient_privilege THEN
                    v_blocked := true;
                END;
                IF NOT v_blocked THEN
                    RAISE EXCEPTION 'adx_os_app DELETE on audit_logs was not rejected';
                END IF;

                v_blocked := false;
                BEGIN
                    EXECUTE 'DELETE FROM public.users';
                EXCEPTION WHEN insufficient_privilege THEN
                    v_blocked := true;
                END;
                IF NOT v_blocked THEN
                    RAISE EXCEPTION 'adx_os_app DELETE on users was not rejected';
                END IF;

                v_blocked := false;
                BEGIN
                    EXECUTE 'CREATE TABLE public.app_probe_should_fail (id int)';
                EXCEPTION WHEN insufficient_privilege THEN
                    v_blocked := true;
                END;
                IF NOT v_blocked THEN
                    RAISE EXCEPTION 'adx_os_app DDL in public was not rejected';
                END IF;
            END
            $$;
            ROLLBACK;
            """.strip()
            app_proc = _exec_psql_file_bytes(
                app_probe_sql.encode("utf-8"),
                config=config,
                database=config.target_database,
                tmp_dir=tmp_dir,
                pinned=pinned,
            )
            if app_proc.returncode != 0:
                raise RestoreVerificationError(
                    "Least-privilege runtime role (`adx_os_app`) verification failed."
                )
            role_checks["adx_os_app"] = "verified"

        if roles["adx_os_backup"] is not None:
            bkp_select_stmts = "\n                ".join(
                f"PERFORM count(*) FROM public.{tbl};"
                for tbl in expectation.tables
                if tbl != "alembic_version"
            )
            default_acl_probe = ""
            if config.apply_db_grants:
                default_acl_probe = """
                IF NOT EXISTS (
                    SELECT 1
                    FROM pg_default_acl d
                    JOIN pg_namespace n ON n.oid = d.defaclnamespace,
                         aclexplode(d.defaclacl) a
                    WHERE n.nspname = 'public'
                      AND d.defaclobjtype = 'r'
                      AND a.grantee = 'adx_os_backup'::regrole
                      AND a.privilege_type = 'SELECT'
                ) THEN
                    RAISE EXCEPTION 'adx_os_backup missing default SELECT privilege on future tables';
                END IF;
                IF NOT EXISTS (
                    SELECT 1
                    FROM pg_default_acl d
                    JOIN pg_namespace n ON n.oid = d.defaclnamespace,
                         aclexplode(d.defaclacl) a
                    WHERE n.nspname = 'public'
                      AND d.defaclobjtype = 'S'
                      AND a.grantee = 'adx_os_backup'::regrole
                      AND a.privilege_type IN ('USAGE', 'SELECT')
                ) THEN
                    RAISE EXCEPTION 'adx_os_backup missing default USAGE/SELECT privilege on future sequences';
                END IF;
                """.strip()
            bkp_probe_sql = f"""
            BEGIN;
            SET LOCAL ROLE adx_os_backup;
            DO $$
            DECLARE
                v_org uuid;
                v_blocked boolean;
            BEGIN
                PERFORM version_num FROM public.alembic_version;
                SELECT id INTO v_org FROM public.organisations WHERE code = 'ADG';
                {bkp_select_stmts}
                {default_acl_probe}

                v_blocked := false;
                BEGIN
                    EXECUTE
                        'INSERT INTO public.audit_logs (organisation_id, actor_type, action, entity_type, entity_id, metadata) '
                        'VALUES ($1, ''system'', ''restore.bkp_role.fail'', ''organisation'', $1::text, ''{{}}''::jsonb)'
                    USING v_org;
                EXCEPTION WHEN insufficient_privilege THEN
                    v_blocked := true;
                END;
                IF NOT v_blocked THEN
                    RAISE EXCEPTION 'adx_os_backup INSERT on audit_logs was not rejected';
                END IF;

                v_blocked := false;
                BEGIN
                    EXECUTE 'DELETE FROM public.organisations';
                EXCEPTION WHEN insufficient_privilege THEN
                    v_blocked := true;
                END;
                IF NOT v_blocked THEN
                    RAISE EXCEPTION 'adx_os_backup DELETE on organisations was not rejected';
                END IF;

                v_blocked := false;
                BEGIN
                    EXECUTE 'CREATE TABLE public.bkp_probe_should_fail (id int)';
                EXCEPTION WHEN insufficient_privilege THEN
                    v_blocked := true;
                END;
                IF NOT v_blocked THEN
                    RAISE EXCEPTION 'adx_os_backup DDL was not rejected';
                END IF;
            END
            $$;
            ROLLBACK;
            """.strip()
            bkp_proc = _exec_psql_file_bytes(
                bkp_probe_sql.encode("utf-8"),
                config=config,
                database=config.target_database,
                tmp_dir=tmp_dir,
                pinned=pinned,
            )
            if bkp_proc.returncode != 0:
                raise RestoreVerificationError(
                    "Read-only backup role (`adx_os_backup`) verification failed."
                )
            role_checks["adx_os_backup"] = "verified"

    alembic_check_ran = False
    alembic_check_passed: bool | None = None
    if config.alembic_api_root is not None:
        alembic_check_ran = True
        alembic_check_passed = _run_optional_alembic_check(
            config, tmp_dir=tmp_dir, pinned=pinned
        )

    return VerificationReport(
        target_database=config.target_database,
        environment=config.environment,
        alembic_revision=actual_rev,
        alembic_check_ran=alembic_check_ran,
        alembic_check_passed=alembic_check_passed,
        tables_verified=len(expectation.tables),
        sequences_verified=len(sequences),
        triggers_verified=len(expectation.triggers),
        updated_at_probe_verified=True,
        indexes_verified=len(expectation.indexes),
        foreign_keys_verified=len(expectation.foreign_keys),
        check_constraints_verified=len(expectation.check_constraints),
        audit_immutability_verified=True,
        adg_active=adg_active,
        owner_director_permission_count=owner_perm_count,
        foundation_seed_present=foundation_seed_present,
        bootstrap_seal_present=bootstrap_seal_present,
        bootstrap_owner_active=bootstrap_owner_active,
        counts=counts,
        role_checks=role_checks,
    )


def restore_and_verify(config: RestoreConfig) -> VerificationReport:
    """Verify artifact, decrypt, restore to an isolated empty DB, and verify integrity."""
    pinned = validate_restore_config(config)
    manifest = validate_manifest_and_artifacts(
        config.manifest_path,
        require_checksum_file=config.require_checksum_file,
    )

    if config.identity_file is not None:
        identities = _read_age_identities_from_file(config.identity_file)
    else:
        identities = _prompt_age_identity()

    _emit_telemetry(
        logging.INFO,
        "restore.started",
        environment=config.environment,
        target_database=config.target_database,
        alembic_revision=manifest.alembic_revision,
        encrypted_sha256=manifest.encrypted_sha256,
    )

    tmp_root = Path(tempfile.mkdtemp(prefix="adx_os_restore_"))
    try:
        _chmod_and_verify_posix(tmp_root, 0o700)
        if os.name == "nt":
            _verify_windows_ntfs_acl(tmp_root)

        dump_path = _decrypt_and_verify_dump(
            manifest=manifest,
            identities=identities,
            tmp_root=tmp_root,
            backend=config.decrypt_backend,
            identity_file=config.identity_file,
        )
        _verify_pg_restore_toc(dump_path, config=config)

        _prepare_and_validate_target_database(
            config=config, tmp_dir=tmp_root, pinned=pinned
        )
        _execute_pg_restore(dump_path, config=config, tmp_dir=tmp_root, pinned=pinned)

        if config.apply_db_grants:
            _apply_db_local_grants(
                config=config,
                tmp_dir=tmp_root,
                revision=manifest.alembic_revision,
                pinned=pinned,
            )

        report = verify_restored_database(
            config=config,
            manifest=manifest,
            tmp_dir=tmp_root,
            pinned=pinned,
        )

        _emit_telemetry(
            logging.INFO,
            "restore.verified",
            environment=config.environment,
            target_database=config.target_database,
            alembic_revision=report.alembic_revision,
            tables_verified=report.tables_verified,
            triggers_verified=report.triggers_verified,
            bootstrap_seal_present=report.bootstrap_seal_present,
        )
        return report
    except BaseException as exc:
        _emit_telemetry(
            logging.ERROR,
            "restore.failed",
            environment=config.environment,
            target_database=config.target_database,
            error_type=type(exc).__name__,
        )
        raise
    finally:
        shutil.rmtree(tmp_root, ignore_errors=True)


def _handle_termination_signal(signum: int, _frame: Any) -> None:
    raise SystemExit(128 + signum)


def _build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="ADX OS isolated backup verification & restoration CLI (PostgreSQL 16).",
        allow_abbrev=False,
    )
    parser.add_argument(
        "--environment",
        choices=sorted(_ALLOWED_ENVIRONMENTS),
        required=True,
        help="Isolated restore environment scope (never live production).",
    )
    parser.add_argument(
        "--manifest",
        required=True,
        help="Path to backup `.manifest.json` file.",
    )
    parser.add_argument(
        "--target-host",
        required=True,
        help="Target isolated PostgreSQL host (must be explicitly provided).",
    )
    parser.add_argument(
        "--target-port",
        type=int,
        required=True,
        help="Target isolated PostgreSQL port (must be explicitly provided).",
    )
    parser.add_argument(
        "--target-database",
        required=True,
        help="Explicitly named newly created/empty isolated target database.",
    )
    parser.add_argument(
        "--target-user",
        default="adx_os_user",
        help="Schema-owner role for isolated restoration (default: adx_os_user).",
    )
    parser.add_argument(
        "--identity-file",
        default=None,
        help="Path to protected (0600) age secret identity file.",
    )
    parser.add_argument(
        "--prompt-identity",
        action="store_true",
        default=False,
        help="Read age secret identity securely from hidden TTY prompt.",
    )
    parser.add_argument(
        "--pgpass-file",
        default=os.environ.get("PGPASSFILE") or None,
        help="Path to 0600 .pgpass file for isolated target PostgreSQL.",
    )
    parser.add_argument(
        "--docker-container",
        default=None,
        help="Isolated disposable Docker container name (never adx_os_postgres).",
    )
    parser.add_argument(
        "--create-target-db",
        action="store_true",
        default=False,
        help="Create target database (fails closed if it already exists).",
    )
    parser.add_argument(
        "--decrypt-backend",
        choices=("auto", "cli", "pyrage"),
        default="auto",
        help="age decryption backend.",
    )
    parser.add_argument(
        "--apply-db-grants",
        action="store_true",
        default=False,
        help="Apply explicit DB-local grants atomically for existing adx_os_app/adx_os_backup roles.",
    )
    parser.add_argument(
        "--verify-roles",
        choices=("required", "if-present", "skip"),
        default=None,
        help="Verification mode for least-privilege runtime and backup roles.",
    )
    parser.add_argument(
        "--expect-bootstrapped",
        action="store_true",
        default=False,
        help="Require active ADG Owner bootstrap seal and OWNER_DIRECTOR user.",
    )
    parser.add_argument(
        "--allow-unbootstrapped",
        action="store_true",
        default=False,
        help="Explicitly allow unbootstrapped foundation backup during recovery/staging restore.",
    )
    parser.add_argument(
        "--alembic-api-root",
        default=None,
        help="Optional path to services/api to run `alembic check` on isolated host.",
    )
    parser.add_argument(
        "--ssl-mode",
        choices=sorted(_ALLOWED_SSL_MODES),
        default=None,
        help="Optional PostgreSQL TLS sslmode (e.g. verify-full).",
    )
    parser.add_argument(
        "--ssl-root-cert",
        default=None,
        help="Optional CA certificate path for TLS verify-ca / verify-full.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_arg_parser()
    args = parser.parse_args(argv)
    config = RestoreConfig(
        environment=args.environment,
        manifest_path=Path(args.manifest),
        target_host=args.target_host,
        target_port=args.target_port,
        target_database=args.target_database,
        target_user=args.target_user,
        identity_file=Path(args.identity_file) if args.identity_file else None,
        prompt_identity=args.prompt_identity,
        pgpass_file=Path(args.pgpass_file) if args.pgpass_file else None,
        password=os.environ.get("ADX_RESTORE_DB_PASSWORD") or None,
        docker_container=args.docker_container,
        create_target_db=args.create_target_db,
        decrypt_backend=args.decrypt_backend,
        apply_db_grants=args.apply_db_grants,
        verify_roles=args.verify_roles,
        expect_bootstrapped=True if args.expect_bootstrapped else None,
        allow_unbootstrapped=args.allow_unbootstrapped,
        alembic_api_root=Path(args.alembic_api_root) if args.alembic_api_root else None,
        ssl_mode=args.ssl_mode,
        ssl_root_cert=Path(args.ssl_root_cert) if args.ssl_root_cert else None,
    )

    prev_handlers: dict[int, Any] = {}
    for sig_name in ("SIGTERM", "SIGHUP"):
        sig = getattr(signal, sig_name, None)
        if sig is not None:
            try:
                prev_handlers[sig] = signal.signal(sig, _handle_termination_signal)
            except (OSError, ValueError):
                pass
    try:
        report = restore_and_verify(config)
    except RestoreError as exc:
        print(f"RESTORE_FAILED: {exc}", file=sys.stderr)
        return 1
    finally:
        for sig, prev in prev_handlers.items():
            try:
                signal.signal(sig, prev)
            except (OSError, ValueError):
                pass

    print(
        json.dumps(
            {
                "status": "verified",
                "target_database": report.target_database,
                "environment": report.environment,
                "alembic_revision": report.alembic_revision,
                "alembic_check_passed": report.alembic_check_passed,
                "tables_verified": report.tables_verified,
                "sequences_verified": report.sequences_verified,
                "triggers_verified": report.triggers_verified,
                "updated_at_probe_verified": report.updated_at_probe_verified,
                "indexes_verified": report.indexes_verified,
                "foreign_keys_verified": report.foreign_keys_verified,
                "check_constraints_verified": report.check_constraints_verified,
                "audit_immutability_verified": report.audit_immutability_verified,
                "adg_active": report.adg_active,
                "owner_director_permission_count": report.owner_director_permission_count,
                "foundation_seed_present": report.foundation_seed_present,
                "bootstrap_seal_present": report.bootstrap_seal_present,
                "bootstrap_owner_active": report.bootstrap_owner_active,
                "counts": report.counts,
                "role_checks": report.role_checks,
            },
            indent=2,
            sort_keys=True,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
