"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Building2,
  Check,
  Copy,
  KeyRound,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Webhook,
  X,
} from "lucide-react";
import { CmsManagerPanel } from "./CmsManagerPanel";
import { MODULE_REGISTRY, type ModuleDefinition } from "@/lib/modules";
import { osApiFetch } from "@/lib/os-client";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import { BRAND_TOKENS } from "@/lib/theme";
import { useWorkspace } from "@/components/shell/WorkspaceContext";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface LivePermission {
  id: string;
  code: string;
  module: string;
  resource: string;
  action: string;
  description: string | null;
}

interface LiveRole {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_system: boolean;
  is_active: boolean;
  permissions: string[];
}

interface LiveDepartment {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
}

interface LiveMembership {
  id: string;
  status: string;
  job_title: string | null;
  invited_at: string | null;
  joined_at: string | null;
  user: {
    id: string;
    email: string;
    full_name: string;
    is_active: boolean;
    is_verified: boolean;
  };
  department: LiveDepartment | null;
  roles: {
    id: string;
    code: string;
    name: string;
    is_system: boolean;
    is_active: boolean;
  }[];
}

interface LiveAuditItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  actor_type: string;
  created_at: string;
}

interface LiveWebhook {
  id: string;
  code: string;
  name: string;
  target_url: string;
  subscribed_events: string[];
  is_active: boolean;
  signing_secret_preview: string;
}

interface LiveOutboxEvent {
  id: string;
  event_type: string;
  status: string;
  attempts: number;
  created_at: string;
}

const MODULE_COLUMNS: readonly DataTableColumn<ModuleDefinition>[] = [
  {
    key: "group",
    header: "Group",
    sortable: true,
    sortValue: (m) => m.group,
    render: (m) => (
      <span className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
        {m.group}
      </span>
    ),
  },
  {
    key: "module",
    header: "Module",
    sortable: true,
    sortValue: (m) => m.name,
    render: (m) => <ModuleBadge moduleId={m.id} />,
  },
  {
    key: "route",
    header: "Route",
    render: (m) => (
      <span className="font-mono text-xs text-adx-primary">{m.route}</span>
    ),
  },
  {
    key: "color",
    header: "Token",
    render: (m) => (
      <span className="font-mono text-xs text-adx-secondary">{m.color}</span>
    ),
  },
  {
    key: "shellState",
    header: "Operational Status",
    align: "right",
    render: () => <StatusBadge status="approved" label="Live + Demo" />,
  },
];

export function AdministrationWorkspace() {
  const { viewState, setViewState } = useWorkspace();

  const rolesRes = useLiveResource<LiveRole[]>("admin/roles");
  const deptsRes = useLiveResource<LiveDepartment[]>("admin/departments");
  const membRes = useLiveResource<LiveMembership[]>("admin/memberships");
  const permsRes = useLiveResource<LivePermission[]>("admin/permissions");
  const auditRes = useLiveResource<{ items: LiveAuditItem[] }>("admin/audit-logs?limit=25");
  const hookRes = useLiveResource<LiveWebhook[]>("admin/webhooks");
  const outboxRes = useLiveResource<LiveOutboxEvent[]>("admin/outbox?limit=15");

  const [seedMessage, setSeedMessage] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [issuedLink, setIssuedLink] = useState<{
    label: string;
    path: string;
    employeeCode?: string | null;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  // Employee Appointment form state (Administrator-only channel)
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("");
  const [inviteDeptId, setInviteDeptId] = useState("");
  const [inviteTitle, setInviteTitle] = useState("");
  const [employmentType, setEmploymentType] = useState<"full_time" | "contract" | "site_crew">("full_time");
  const [shiftName, setShiftName] = useState("General Shift (09:30-18:30)");
  const [syncWorkforce, setSyncWorkforce] = useState(true);

  // Membership directory filter & per-row draft state
  const [memberFilter, setMemberFilter] = useState<"operational" | "all" | "inactive">("operational");
  const [memberSearch, setMemberSearch] = useState("");
  const [roleAssignChoice, setRoleAssignChoice] = useState<Record<string, string>>({});
  const [deptDraft, setDeptDraft] = useState<Record<string, string>>({});
  const [titleDraft, setTitleDraft] = useState<Record<string, string>>({});

  // Department & Custom Role governance state
  const [deptCode, setDeptCode] = useState("");
  const [deptName, setDeptName] = useState("");
  const [roleCode, setRoleCode] = useState("");
  const [roleName, setRoleName] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [editingPerms, setEditingPerms] = useState<string[] | null>(null);

  // Webhook state
  const [whName, setWhName] = useState("");
  const [whUrl, setWhUrl] = useState("");

  const isLive = !rolesRes.authRequired && rolesRes.data !== null;

  const reloadAll = async () => {
    await Promise.all([
      rolesRes.reload(),
      deptsRes.reload(),
      membRes.reload(),
      permsRes.reload(),
      auditRes.reload(),
      hookRes.reload(),
      outboxRes.reload(),
    ]);
  };

  const copyInviteUrl = async (relativePath: string) => {
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${relativePath}`
        : relativePath;
    await navigator.clipboard?.writeText(fullUrl).catch(() => null);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const initStarter = async () => {
    setErrMsg(null);
    setSeedMessage(null);
    const res = await osApiFetch("workspace/initialize-starter", { method: "POST" });
    if (!res.ok) {
      setErrMsg("Starter initialization failed (requires administration.organisation.update).");
      return;
    }
    const counts = (await res.json()) as { rates?: number; automations?: number };
    setSeedMessage(
      `Starter catalogs synchronized: +${counts.rates ?? 0} rate cards, +${counts.automations ?? 0} automation rules.`,
    );
    await auditRes.reload();
  };

  const appointEmployee = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setIssuedLink(null);
    setSeedMessage(null);
    const activeRoles = (rolesRes.data ?? []).filter((r) => r.is_active);
    const defaultStaffRole =
      activeRoles.find((r) => r.code !== "OWNER_DIRECTOR") ?? activeRoles[0];
    const selectedRoleIdVal = inviteRoleId || defaultStaffRole?.id;
    if (!selectedRoleIdVal) {
      setErrMsg("Select an initial role before appointing staff.");
      return;
    }
    const res = await osApiFetch("admin/users/invite", {
      method: "POST",
      body: JSON.stringify({
        email: inviteEmail.trim(),
        full_name: inviteName.trim(),
        role_id: selectedRoleIdVal,
        department_id: inviteDeptId || null,
        job_title: inviteTitle.trim() || null,
        create_employee_profile: syncWorkforce,
        employment_type: employmentType,
        shift_name: shiftName.trim() || "General Shift (09:30-18:30)",
      }),
    });
    const d = (await res.json().catch(() => ({}))) as {
      detail?: string;
      activation_path?: string;
      email?: string;
      role_code?: string;
      employee_code?: string | null;
      department_name?: string | null;
    };
    if (!res.ok) {
      setErrMsg(d.detail || "Employee appointment failed (requires administration.membership.manage).");
      return;
    }
    setInviteEmail("");
    setInviteName("");
    setInviteTitle("");
    setIssuedLink({
      label: `Appointed ${d.email} (${d.role_code}${d.department_name ? ` · ${d.department_name}` : ""})`,
      path: d.activation_path || "/os/reset-password?mode=invite",
      employeeCode: d.employee_code,
    });
    await reloadAll();
  };

  const allocateRole = async (membershipId: string, roleId: string) => {
    setErrMsg(null);
    if (!roleId) return;
    const res = await osApiFetch(`admin/memberships/${membershipId}/roles`, {
      method: "POST",
      body: JSON.stringify({ role_id: roleId }),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { detail?: string };
      setErrMsg(d.detail || "Role allocation rejected.");
      return;
    }
    setSeedMessage("Role / Administrator allocation applied.");
    await Promise.all([membRes.reload(), auditRes.reload()]);
  };

  const removeRole = async (membershipId: string, roleId: string) => {
    setErrMsg(null);
    const res = await osApiFetch(`admin/memberships/${membershipId}/roles/${roleId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { detail?: string };
      setErrMsg(d.detail || "Cannot remove role (last-governance-holder or permission check).");
      return;
    }
    await Promise.all([membRes.reload(), auditRes.reload()]);
  };

  const saveMemberAllocation = async (m: LiveMembership) => {
    setErrMsg(null);
    const nextDept =
      m.id in deptDraft ? deptDraft[m.id] : (m.department?.id ?? "");
    const nextTitle =
      m.id in titleDraft ? titleDraft[m.id] : (m.job_title ?? "");
    const res = await osApiFetch(`admin/memberships/${m.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        department_id: nextDept || null,
        job_title: nextTitle || null,
      }),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { detail?: string };
      setErrMsg(d.detail || "Failed to update employee department/designation.");
      return;
    }
    setSeedMessage(`Updated allocation for ${m.user.full_name}.`);
    await Promise.all([membRes.reload(), auditRes.reload()]);
  };

  const setMembershipStatus = async (
    membershipId: string,
    status: "active" | "suspended" | "revoked",
  ) => {
    if (status === "revoked" && !window.confirm("Revoke this staff account permanently?")) {
      return;
    }
    setErrMsg(null);
    const res = await osApiFetch(`admin/memberships/${membershipId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => null)) as { detail?: string } | null;
      setErrMsg(d?.detail || "Membership update rejected (last-governance-holder protection or RBAC).");
      return;
    }
    await Promise.all([membRes.reload(), auditRes.reload()]);
  };

  const issueResetLink = async (membershipId: string) => {
    setErrMsg(null);
    setIssuedLink(null);
    const res = await osApiFetch(`admin/memberships/${membershipId}/reset-link`, {
      method: "POST",
    });
    const d = (await res.json().catch(() => ({}))) as {
      detail?: string;
      recovery_path?: string;
      email?: string;
    };
    if (!res.ok) {
      setErrMsg(d.detail || "Failed to generate reset link.");
      return;
    }
    setIssuedLink({
      label: `Single-use credential reset link for ${d.email}`,
      path: d.recovery_path || "/os/reset-password",
    });
    await auditRes.reload();
  };

  const createDepartment = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const res = await osApiFetch("admin/departments", {
      method: "POST",
      body: JSON.stringify({ code: deptCode.trim().toUpperCase(), name: deptName.trim() }),
    });
    const d = (await res.json().catch(() => ({}))) as { detail?: string };
    if (!res.ok) {
      setErrMsg(d.detail || "Failed to create department.");
      return;
    }
    setDeptCode("");
    setDeptName("");
    setSeedMessage("Department created.");
    await Promise.all([deptsRes.reload(), auditRes.reload()]);
  };

  const createCustomRole = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const res = await osApiFetch("admin/roles", {
      method: "POST",
      body: JSON.stringify({
        code: roleCode.trim().toUpperCase(),
        name: roleName.trim(),
        description: "Created via ADX OS Administrator Allocation Console",
      }),
    });
    const d = (await res.json().catch(() => ({}))) as { detail?: string };
    if (!res.ok) {
      setErrMsg(d.detail || "Role creation failed (requires administration.role.manage).");
      return;
    }
    setRoleCode("");
    setRoleName("");
    setSeedMessage("Custom role created. Select it below to toggle granular permissions.");
    await Promise.all([rolesRes.reload(), auditRes.reload()]);
  };

  const saveRolePermissions = async (roleId: string, codes: string[]) => {
    setErrMsg(null);
    const res = await osApiFetch(`admin/roles/${roleId}/permissions`, {
      method: "PUT",
      body: JSON.stringify({ permission_codes: codes }),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { detail?: string };
      setErrMsg(d.detail || "Permission update rejected.");
      return;
    }
    setEditingPerms(null);
    setSeedMessage("Role permissions updated atomically.");
    await Promise.all([rolesRes.reload(), auditRes.reload()]);
  };

  const createWebhook = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const res = await osApiFetch("admin/webhooks", {
      method: "POST",
      body: JSON.stringify({ name: whName.trim(), target_url: whUrl.trim() }),
    });
    const d = (await res.json().catch(() => ({}))) as { detail?: string };
    if (!res.ok) {
      setErrMsg(d.detail || "Webhook creation failed.");
      return;
    }
    setWhName("");
    setWhUrl("");
    setSeedMessage("Outbound HMAC webhook registered.");
    await Promise.all([hookRes.reload(), auditRes.reload()]);
  };

  const dispatchOutbox = async () => {
    setErrMsg(null);
    const res = await osApiFetch("admin/outbox/dispatch", { method: "POST" });
    if (!res.ok) {
      setErrMsg("Outbox dispatch failed.");
      return;
    }
    const stats = (await res.json()) as { delivered: number; retried: number; dead_lettered: number };
    setSeedMessage(
      `Outbox dispatched: ${stats.delivered} delivered, ${stats.retried} retried, ${stats.dead_lettered} dead-lettered.`,
    );
    await outboxRes.reload();
  };

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return (membRes.data ?? []).filter((m) => {
      if (memberFilter === "operational" && m.status !== "active" && m.status !== "invited") {
        return false;
      }
      if (memberFilter === "inactive" && m.status !== "suspended" && m.status !== "revoked") {
        return false;
      }
      if (!q) return true;
      return (
        m.user.full_name.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q) ||
        (m.department?.name.toLowerCase().includes(q) ?? false) ||
        m.roles.some((r) => r.code.toLowerCase().includes(q))
      );
    });
  }, [membRes.data, memberFilter, memberSearch]);

  const activeRoleInspect = useMemo(() => {
    const roles = rolesRes.data ?? [];
    return roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null;
  }, [rolesRes.data, selectedRoleId]);

  const operationalCount = (membRes.data ?? []).filter(
    (m) => m.status === "active" || m.status === "invited",
  ).length;
  const adminCount = (membRes.data ?? []).filter(
    (m) =>
      (m.status === "active" || m.status === "invited") &&
      m.roles.some((r) => r.code === "OWNER_DIRECTOR" || r.code === "OPERATIONS_MANAGER"),
  ).length;

  return (
    <div className="w-full divide-y divide-adx-border">
      <section className="relative flex flex-wrap items-center justify-between gap-4 bg-adx-card px-4 py-4 sm:px-6">
        <div
          className="absolute inset-y-0 left-0 w-[3px] bg-[#64748B]"
          aria-hidden="true"
        />
        <div>
          <ModuleBadge moduleId="administration" />
          <h2 className="mt-1.5 text-lg font-bold tracking-tight text-adx-primary sm:text-xl">
            Administrator Allocation &amp; Employee Appointment Console
          </h2>
          <p className="mt-1 text-xs text-adx-secondary">
            Admin-only onboarding for {BRAND_TOKENS.organisation} · Public signup disabled · Live RBAC governance, department assignment, and immutable audit ledger.
          </p>
        </div>
        {isLive && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/os/platform-admin"
              className="inline-flex items-center gap-1.5 rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-adx-secondary hover:border-adx-gold hover:text-adx-gold"
            >
              <Building2 className="h-3.5 w-3.5" /> SaaS Tenants
            </Link>
            <button
              type="button"
              onClick={() => void initStarter()}
              className="inline-flex items-center gap-1.5 rounded-[3px] border border-adx-gold/50 bg-adx-gold/10 px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-adx-gold hover:bg-adx-gold/20"
            >
              <Sparkles className="h-3.5 w-3.5" /> Initialize Starter Catalogs
            </button>
          </div>
        )}
      </section>

      <LiveConnectionBanner
        authRequired={rolesRes.authRequired}
        error={rolesRes.error}
        loading={rolesRes.loading}
        onReload={() => void reloadAll()}
        moduleLabel="RBAC & Administration"
      />

      {seedMessage && (
        <div className="bg-[#10B981]/10 px-6 py-2.5 font-mono text-xs text-[#4ADE80]">
          {seedMessage}
        </div>
      )}
      {errMsg && (
        <div className="bg-[#EF4444]/10 px-6 py-2.5 text-xs text-[#FCA5A5]">
          {errMsg}
        </div>
      )}
      {issuedLink && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-adx-gold/10 px-6 py-3">
          <div className="space-y-0.5">
            <p className="font-mono text-xs font-semibold text-adx-gold">
              {issuedLink.label}
              {issuedLink.employeeCode ? ` · Roster ${issuedLink.employeeCode}` : ""}
            </p>
            <p className="break-all font-mono text-[11px] text-adx-primary">
              {typeof window !== "undefined" ? `${window.location.origin}${issuedLink.path}` : issuedLink.path}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void copyInviteUrl(issuedLink.path)}
            className="inline-flex items-center gap-1.5 rounded-[3px] border border-adx-gold bg-adx-gold px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D0D0D]"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied URL" : "Copy Activation URL"}</span>
          </button>
        </div>
      )}

      {/* Telemetry Summary Strip */}
      <div className="grid grid-cols-2 gap-px bg-adx-border sm:grid-cols-4">
        <div className="bg-adx-muted/60 px-5 py-3.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
            Operating Entity
          </p>
          <p className="mt-1 text-sm font-semibold text-adx-primary">
            {BRAND_TOKENS.organisation}
          </p>
        </div>
        <div className="bg-adx-muted/60 px-5 py-3.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
            Active &amp; Invited Staff
          </p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-adx-primary">
            {isLive ? `${operationalCount} Members (${adminCount} Admins)` : "Sign In Required"}
          </p>
        </div>
        <div className="bg-adx-muted/60 px-5 py-3.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
            Active Departments
          </p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-adx-primary">
            {isLive ? `${(deptsRes.data ?? []).length} Units` : "08 Standard Units"}
          </p>
        </div>
        <div className="bg-adx-muted/60 px-5 py-3.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
            Appointment Policy
          </p>
          <p className="mt-1 font-mono text-xs font-medium text-adx-gold">
            Administrator-Only Channel
          </p>
        </div>
      </div>

      {isLive && (
        <>
          {/* Admin-Only Appointment + Directory Grid */}
          <div className="grid grid-cols-1 gap-px bg-adx-border lg:grid-cols-12">
            {/* Employee Appointment Channel Form */}
            <div className="bg-adx-card p-5 lg:col-span-5">
              <div className="flex items-center gap-2 text-adx-gold">
                <UserPlus className="h-4 w-4" />
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest">
                  Administrator-Only Employee Appointment Channel
                </p>
              </div>
              <p className="mt-1 text-xs text-adx-secondary">
                Self-signup is locked. Appoint a staff member or co-administrator, allocate their department &amp; RBAC role, and issue a single-use activation link.
              </p>

              <form onSubmit={appointEmployee} className="mt-4 space-y-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                      Full Name *
                    </label>
                    <input
                      required
                      placeholder="e.g. Subhajit Sen"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                      Work Email *
                    </label>
                    <input
                      required
                      type="email"
                      placeholder="subhajit@adgraphics.in"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                      Appointed Role / Admin Level *
                    </label>
                    <select
                      value={
                        inviteRoleId ||
                        (rolesRes.data ?? []).find((r) => r.is_active && r.code !== "OWNER_DIRECTOR")?.id ||
                        (rolesRes.data ?? [])[0]?.id ||
                        ""
                      }
                      onChange={(e) => setInviteRoleId(e.target.value)}
                      className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary"
                    >
                      {(rolesRes.data ?? [])
                        .filter((r) => r.is_active)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.code} — {r.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                      Department Allocation
                    </label>
                    <select
                      value={inviteDeptId}
                      onChange={(e) => setInviteDeptId(e.target.value)}
                      className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary"
                    >
                      <option value="">Unassigned (Org-Wide / Executive)</option>
                      {(deptsRes.data ?? [])
                        .filter((d) => d.is_active)
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.code} — {d.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                      Designation / Job Title
                    </label>
                    <input
                      placeholder="e.g. Senior Estimator / Site Lead"
                      value={inviteTitle}
                      onChange={(e) => setInviteTitle(e.target.value)}
                      className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                      Employment
                    </label>
                    <select
                      value={employmentType}
                      onChange={(e) =>
                        setEmploymentType(e.target.value as "full_time" | "contract" | "site_crew")
                      }
                      className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary"
                    >
                      <option value="full_time">Full-Time</option>
                      <option value="contract">Contract</option>
                      <option value="site_crew">Site Crew</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    placeholder="Shift Window"
                    value={shiftName}
                    onChange={(e) => setShiftName(e.target.value)}
                    className="rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary"
                  />
                  <label className="flex items-center gap-2 rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary">
                    <input
                      type="checkbox"
                      checked={syncWorkforce}
                      onChange={(e) => setSyncWorkforce(e.target.checked)}
                    />
                    <span>Create HR Roster Profile (EMP)</span>
                  </label>
                </div>

                <button
                  type="submit"
                  className="w-full rounded-[3px] bg-adx-gold px-4 py-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#0D0D0D] hover:opacity-90"
                >
                  Appoint Employee &amp; Issue Activation Link
                </button>
              </form>
            </div>

            {/* Staff & Administrator Allocation Matrix */}
            <div className="bg-adx-card p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-adx-gold">
                  <UserCheck className="h-4 w-4" />
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-widest">
                    Administrator &amp; Employee Allocation Directory ({filteredMembers.length})
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "operational", label: "Active & Invited" },
                      { id: "all", label: "All" },
                      { id: "inactive", label: "Suspended / Revoked" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setMemberFilter(f.id)}
                      className={`rounded-[2px] border px-2 py-0.5 font-mono text-[10px] uppercase ${
                        memberFilter === f.id
                          ? "border-adx-gold bg-adx-gold/15 text-adx-gold"
                          : "border-adx-border text-adx-secondary hover:text-adx-primary"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="search"
                placeholder="Search staff by name, email, department, or role code..."
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                className="mt-3 w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-1.5 text-xs text-adx-primary"
              />

              <div className="mt-3 max-h-[540px] divide-y divide-adx-border overflow-y-auto border border-adx-border bg-adx-bg">
                {filteredMembers.map((m) => {
                  const unassignedRoles = (rolesRes.data ?? []).filter(
                    (r) => r.is_active && !m.roles.some((mr) => mr.id === r.id),
                  );
                  const currentDeptVal =
                    m.id in deptDraft ? deptDraft[m.id] : (m.department?.id ?? "");
                  const currentTitleVal =
                    m.id in titleDraft ? titleDraft[m.id] : (m.job_title ?? "");

                  return (
                    <div key={m.id} className="space-y-2.5 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-adx-primary">
                              {m.user.full_name}
                            </span>
                            <StatusBadge
                              status={
                                m.status === "active"
                                  ? "approved"
                                  : m.status === "invited"
                                    ? "pending"
                                    : "overdue"
                              }
                              label={m.status}
                            />
                            {m.department && (
                              <span className="rounded-[2px] border border-adx-border bg-adx-muted px-1.5 py-0.5 font-mono text-[10px] text-adx-primary">
                                {m.department.code}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-adx-secondary">
                            {m.user.email}
                            {m.job_title ? ` · ${m.job_title}` : ""}
                            {!m.user.is_verified ? " · Pending Activation" : ""}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void issueResetLink(m.id)}
                            className="inline-flex items-center gap-1 rounded-[2px] border border-adx-border px-2 py-1 font-mono text-[10px] uppercase text-adx-secondary hover:border-adx-gold hover:text-adx-gold"
                          >
                            <KeyRound className="h-3 w-3" /> Reset / Invite Link
                          </button>
                          {m.status === "active" && (
                            <button
                              type="button"
                              onClick={() => void setMembershipStatus(m.id, "suspended")}
                              className="rounded-[2px] border border-adx-border px-2 py-1 font-mono text-[10px] uppercase text-adx-secondary hover:border-[#F59E0B] hover:text-[#FBBF24]"
                            >
                              Suspend
                            </button>
                          )}
                          {m.status === "suspended" && (
                            <button
                              type="button"
                              onClick={() => void setMembershipStatus(m.id, "active")}
                              className="rounded-[2px] border border-adx-gold/50 px-2 py-1 font-mono text-[10px] uppercase text-adx-gold"
                            >
                              Reinstate
                            </button>
                          )}
                          {(m.status === "active" || m.status === "invited" || m.status === "suspended") && (
                            <button
                              type="button"
                              onClick={() => void setMembershipStatus(m.id, "revoked")}
                              className="rounded-[2px] border border-adx-border px-2 py-1 font-mono text-[10px] uppercase text-adx-secondary hover:border-[#EF4444] hover:text-[#FCA5A5]"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Assigned Roles & Administrator Allocation */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {m.roles.map((r) => (
                          <span
                            key={r.id}
                            className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 font-mono text-[10px] ${
                              r.code === "OWNER_DIRECTOR" || r.code === "OPERATIONS_MANAGER"
                                ? "border-adx-gold/50 bg-adx-gold/10 text-adx-gold"
                                : "border-adx-border bg-adx-card text-adx-primary"
                            }`}
                          >
                            <span>{r.code}</span>
                            {m.status !== "revoked" && (
                              <button
                                type="button"
                                aria-label={`Remove ${r.code} from ${m.user.full_name}`}
                                onClick={() => void removeRole(m.id, r.id)}
                                className="ml-0.5 text-adx-secondary hover:text-[#FCA5A5]"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            )}
                          </span>
                        ))}

                        {m.status !== "revoked" && unassignedRoles.length > 0 && (
                          <div className="inline-flex items-center gap-1">
                            <select
                              value={roleAssignChoice[m.id] || unassignedRoles[0]?.id || ""}
                              onChange={(e) =>
                                setRoleAssignChoice((prev) => ({
                                  ...prev,
                                  [m.id]: e.target.value,
                                }))
                              }
                              className="rounded-[2px] border border-adx-border bg-adx-card px-2 py-0.5 font-mono text-[10px] text-adx-primary"
                            >
                              {unassignedRoles.map((r) => (
                                <option key={r.id} value={r.id}>
                                  + {r.code}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                void allocateRole(
                                  m.id,
                                  roleAssignChoice[m.id] || unassignedRoles[0]?.id || "",
                                )
                              }
                              className="rounded-[2px] border border-adx-gold/50 px-2 py-0.5 font-mono text-[10px] uppercase text-adx-gold hover:bg-adx-gold/10"
                            >
                              Allocate
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Department & Designation Editor */}
                      {m.status !== "revoked" && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <select
                            value={currentDeptVal}
                            onChange={(e) =>
                              setDeptDraft((prev) => ({ ...prev, [m.id]: e.target.value }))
                            }
                            className="rounded-[2px] border border-adx-border bg-adx-card px-2 py-1 text-[11px] text-adx-primary"
                          >
                            <option value="">No Department</option>
                            {(deptsRes.data ?? []).map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.code} — {d.name}
                              </option>
                            ))}
                          </select>
                          <input
                            placeholder="Job Title / Designation"
                            value={currentTitleVal}
                            onChange={(e) =>
                              setTitleDraft((prev) => ({ ...prev, [m.id]: e.target.value }))
                            }
                            className="flex-1 rounded-[2px] border border-adx-border bg-adx-card px-2 py-1 text-[11px] text-adx-primary"
                          />
                          <button
                            type="button"
                            onClick={() => void saveMemberAllocation(m)}
                            className="rounded-[2px] border border-adx-border bg-adx-muted px-2.5 py-1 font-mono text-[10px] uppercase text-adx-primary hover:border-adx-gold hover:text-adx-gold"
                          >
                            Save Allocation
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {filteredMembers.length === 0 && (
                  <p className="px-4 py-6 text-xs text-adx-secondary">
                    No matching employee or administrator records in this view.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Departments, Role Permissions & Outbox Webhooks */}
          <div className="grid grid-cols-1 gap-px bg-adx-border lg:grid-cols-3">
            {/* Departments & Audit Stream */}
            <div className="space-y-4 bg-adx-card p-5">
              <div>
                <div className="flex items-center gap-2 text-adx-gold">
                  <Building2 className="h-4 w-4" />
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-widest">
                    Departments ({(deptsRes.data ?? []).length})
                  </p>
                </div>
                <form onSubmit={createDepartment} className="mt-2.5 flex gap-2">
                  <input
                    required
                    placeholder="CODE"
                    value={deptCode}
                    onChange={(e) => setDeptCode(e.target.value)}
                    className="w-24 rounded-[3px] border border-adx-border bg-adx-bg px-2.5 py-1 font-mono text-xs text-adx-primary"
                  />
                  <input
                    required
                    placeholder="Department Name"
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    className="flex-1 rounded-[3px] border border-adx-border bg-adx-bg px-2.5 py-1 text-xs text-adx-primary"
                  />
                  <button
                    type="submit"
                    className="rounded-[3px] border border-adx-gold/60 px-2.5 py-1 font-mono text-[10px] uppercase text-adx-gold"
                  >
                    + Add
                  </button>
                </form>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(deptsRes.data ?? []).map((d) => (
                    <span
                      key={d.id}
                      className="rounded-[2px] border border-adx-border bg-adx-bg px-2 py-1 font-mono text-[10px] text-adx-primary"
                    >
                      <span className="text-adx-gold">{d.code}</span> · {d.name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="border-t border-adx-border pt-4">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                  Recent Immutable Audit Events ({auditRes.data?.items?.length ?? 0})
                </p>
                <div className="mt-2 max-h-52 divide-y divide-adx-border overflow-y-auto border border-adx-border bg-adx-bg">
                  {(auditRes.data?.items ?? []).map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px]"
                    >
                      <span className="font-mono text-adx-gold">{ev.action}</span>
                      <span className="font-mono text-[10px] text-adx-secondary">
                        {ev.created_at.slice(11, 19)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Role & Permission Matrix */}
            <div className="space-y-3 bg-adx-card p-5">
              <div className="flex items-center gap-2 text-adx-gold">
                <ShieldCheck className="h-4 w-4" />
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest">
                  Roles &amp; 46-Permission Governance
                </p>
              </div>
              <form onSubmit={createCustomRole} className="flex gap-2">
                <input
                  required
                  placeholder="ROLE_CODE"
                  value={roleCode}
                  onChange={(e) => setRoleCode(e.target.value)}
                  className="w-28 rounded-[3px] border border-adx-border bg-adx-bg px-2.5 py-1 font-mono text-xs text-adx-primary"
                />
                <input
                  required
                  placeholder="Custom Role Title"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  className="flex-1 rounded-[3px] border border-adx-border bg-adx-bg px-2.5 py-1 text-xs text-adx-primary"
                />
                <button
                  type="submit"
                  className="rounded-[3px] border border-adx-gold/60 px-2.5 py-1 font-mono text-[10px] uppercase text-adx-gold"
                >
                  + Role
                </button>
              </form>

              <select
                value={activeRoleInspect?.id ?? ""}
                onChange={(e) => {
                  setSelectedRoleId(e.target.value);
                  setEditingPerms(null);
                }}
                className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-1.5 font-mono text-xs text-adx-primary"
              >
                {(rolesRes.data ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} ({r.permissions.length} perms) {r.is_system ? "[System]" : "[Custom]"}
                  </option>
                ))}
              </select>

              {activeRoleInspect && (
                <div className="space-y-2 border border-adx-border bg-adx-bg p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-adx-primary">
                      {activeRoleInspect.name}
                    </span>
                    {!activeRoleInspect.is_system && (
                      editingPerms === null ? (
                        <button
                          type="button"
                          onClick={() => setEditingPerms(activeRoleInspect.permissions)}
                          className="font-mono text-[10px] uppercase text-adx-gold hover:underline"
                        >
                          Edit Permissions
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void saveRolePermissions(activeRoleInspect.id, editingPerms)
                          }
                          className="rounded-[2px] bg-adx-gold px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0D0D0D]"
                        >
                          Save ({editingPerms.length})
                        </button>
                      )
                    )}
                  </div>
                  <div className="max-h-48 space-y-1 overflow-y-auto pr-1 text-[11px]">
                    {(permsRes.data ?? []).map((perm) => {
                      const activeList = editingPerms ?? activeRoleInspect.permissions;
                      const checked = activeList.includes(perm.code);
                      if (editingPerms === null && !checked) return null;
                      return (
                        <label
                          key={perm.code}
                          className="flex items-center justify-between gap-2 border-b border-adx-border/50 py-1 font-mono text-[10px]"
                        >
                          <span className={checked ? "text-adx-primary" : "text-adx-secondary"}>
                            {perm.code}
                          </span>
                          {editingPerms !== null ? (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setEditingPerms((prev) => {
                                  const base = prev ?? [];
                                  return e.target.checked
                                    ? [...base, perm.code]
                                    : base.filter((c) => c !== perm.code);
                                });
                              }}
                            />
                          ) : (
                            <span className="text-adx-gold">GRANTED</span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Outbox & Webhooks Bridge */}
            <div className="space-y-3 bg-adx-card p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-adx-gold">
                  <Webhook className="h-4 w-4" />
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-widest">
                    Outbox &amp; Signed Webhooks ({(hookRes.data ?? []).length})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void dispatchOutbox()}
                  className="rounded-[2px] border border-adx-border px-2 py-0.5 font-mono text-[10px] uppercase text-adx-gold hover:border-adx-gold"
                >
                  Dispatch Now
                </button>
              </div>
              <form onSubmit={createWebhook} className="space-y-2">
                <input
                  required
                  placeholder="Webhook Name (e.g. ADX AI Sync)"
                  value={whName}
                  onChange={(e) => setWhName(e.target.value)}
                  className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-2.5 py-1.5 text-xs text-adx-primary"
                />
                <div className="flex gap-2">
                  <input
                    required
                    type="url"
                    placeholder="https://..."
                    value={whUrl}
                    onChange={(e) => setWhUrl(e.target.value)}
                    className="flex-1 rounded-[3px] border border-adx-border bg-adx-bg px-2.5 py-1.5 text-xs text-adx-primary"
                  />
                  <button
                    type="submit"
                    className="rounded-[3px] border border-adx-gold/60 px-3 py-1.5 font-mono text-[10px] uppercase text-adx-gold"
                  >
                    + Hook
                  </button>
                </div>
              </form>
              <div className="max-h-48 divide-y divide-adx-border overflow-y-auto border border-adx-border bg-adx-bg">
                {(outboxRes.data ?? []).map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px]"
                  >
                    <span className="font-mono text-adx-primary">{ev.event_type}</span>
                    <StatusBadge
                      status={ev.status === "delivered" ? "approved" : ev.status === "dead_letter" ? "overdue" : "pending"}
                      label={ev.status}
                    />
                  </div>
                ))}
                {(outboxRes.data ?? []).length === 0 && (
                  <p className="px-3 py-4 text-xs text-adx-secondary">
                    No outbox events queued yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      <CmsManagerPanel />

      <div className="bg-adx-card">
        <DataTable
          rows={MODULE_REGISTRY}
          columns={MODULE_COLUMNS}
          getRowId={(m) => m.id}
          caption="Registered ADX OS system modules"
          viewState={viewState === "loading" || viewState === "error" ? viewState : "demo"}
          onRecoverError={() => setViewState("demo")}
          maxHeightClassName="max-h-[540px]"
        />
      </div>
    </div>
  );
}
