"use client";

import { useState, type FormEvent } from "react";
import { KeyRound, ShieldCheck, Sparkles, UserPlus } from "lucide-react";
import { CmsManagerPanel } from "./CmsManagerPanel";
import { MODULE_REGISTRY, type ModuleDefinition } from "@/lib/modules";
import { osApiFetch } from "@/lib/os-client";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import { BRAND_TOKENS } from "@/lib/theme";
import { useWorkspace } from "@/components/shell/WorkspaceContext";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface LiveRole {
  id: string;
  code: string;
  name: string;
  is_system: boolean;
  is_active: boolean;
  permissions: string[];
}

interface LiveMembership {
  id: string;
  user_email: string;
  user_full_name: string;
  status: string;
  roles: { code: string; name: string }[];
}

interface LiveAuditItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  actor_type: string;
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
  const membRes = useLiveResource<LiveMembership[]>("admin/memberships");
  const auditRes = useLiveResource<{ items: LiveAuditItem[] }>("admin/audit-logs?limit=25");

  const [seedMessage, setSeedMessage] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("");
  const [inviteTitle, setInviteTitle] = useState("");
  const [activationBanner, setActivationBanner] = useState<string | null>(null);
  const [roleCode, setRoleCode] = useState("");
  const [roleName, setRoleName] = useState("");

  const inviteMember = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setActivationBanner(null);
    const selectedRoleId = inviteRoleId || rolesRes.data?.[0]?.id;
    if (!selectedRoleId) {
      setErrMsg("Select an initial role for the invited staff user.");
      return;
    }
    const res = await osApiFetch("admin/users/invite", {
      method: "POST",
      body: JSON.stringify({
        email: inviteEmail.trim(),
        full_name: inviteName.trim(),
        role_id: selectedRoleId,
        job_title: inviteTitle.trim() || null,
      }),
    });
    const d = (await res.json().catch(() => ({}))) as {
      detail?: string;
      activation_path?: string;
      email?: string;
    };
    if (!res.ok) {
      setErrMsg(d.detail || "Staff invite failed (requires administration.membership.manage).");
      return;
    }
    setInviteEmail("");
    setInviteName("");
    setInviteTitle("");
    setActivationBanner(
      d.activation_path
        ? `Staff invite created for ${d.email}. One-time activation URL: ${d.activation_path}`
        : `Staff invite dispatched to ${d.email}.`,
    );
    await Promise.all([membRes.reload(), auditRes.reload()]);
  };

  const issueResetLink = async (membershipId: string) => {
    setErrMsg(null);
    setActivationBanner(null);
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
    setActivationBanner(
      `Reset link generated for ${d.email}: ${d.recovery_path ?? ""}`,
    );
    await auditRes.reload();
  };

  const createCustomRole = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const res = await osApiFetch("admin/roles", {
      method: "POST",
      body: JSON.stringify({
        code: roleCode.trim().toUpperCase(),
        name: roleName.trim(),
        description: "Created from ADX OS Administration governance console",
      }),
    });
    const d = (await res.json().catch(() => ({}))) as { detail?: string };
    if (!res.ok) {
      setErrMsg(d.detail || "Role creation failed (requires administration.role.manage).");
      return;
    }
    setRoleCode("");
    setRoleName("");
    setSeedMessage("Custom role created. Assign permissions or memberships via Governance API.");
    await Promise.all([rolesRes.reload(), auditRes.reload()]);
  };

  const initStarter = async () => {
    setErrMsg(null);
    setSeedMessage(null);
    const res = await osApiFetch("workspace/initialize-starter", { method: "POST" });
    if (!res.ok) {
      setErrMsg("Starter initialization failed (requires administration.organisation.update).");
      return;
    }
    const counts = (await res.json()) as { rate_items_added: number; automation_rules_added: number };
    setSeedMessage(
      `Starter workspace synchronized: +${counts.rate_items_added} rate items, +${counts.automation_rules_added} automation rules.`,
    );
  };

  const setMembershipStatus = async (membershipId: string, status: "active" | "suspended") => {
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

  const isLive = !rolesRes.authRequired && rolesRes.data !== null;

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
            System Governance, RBAC &amp; Audit Trail
          </h2>
          <p className="mt-1 text-xs text-adx-secondary">
            Organisation scope: {BRAND_TOKENS.organisation} · {BRAND_TOKENS.fullBrand}. Multi-tenant RBAC, membership lifecycle governance, and append-only audit trail.
          </p>
        </div>
        {isLive && (
          <button
            type="button"
            onClick={() => void initStarter()}
            className="inline-flex items-center gap-1.5 rounded-[3px] border border-adx-gold/50 bg-adx-gold/10 px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-adx-gold hover:bg-adx-gold/20"
          >
            <Sparkles className="h-3.5 w-3.5" /> Initialize Starter Catalogs
          </button>
        )}
      </section>

      <LiveConnectionBanner
        authRequired={rolesRes.authRequired}
        error={rolesRes.error}
        loading={rolesRes.loading}
        onReload={() => {
          void rolesRes.reload();
          void membRes.reload();
          void auditRes.reload();
        }}
        moduleLabel="RBAC & Administration"
      />

      {seedMessage && (
        <div className="bg-[#10B981]/10 px-6 py-2.5 font-mono text-xs text-[#4ADE80]">
          {seedMessage}
        </div>
      )}
      {activationBanner && (
        <div className="bg-adx-gold/10 px-6 py-2.5 font-mono text-xs text-adx-gold break-all">
          {activationBanner}
        </div>
      )}
      {errMsg && (
        <div className="bg-[#EF4444]/10 px-6 py-2.5 text-xs text-[#FCA5A5]">
          {errMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-px bg-adx-border sm:grid-cols-3">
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
            Registered Modules
          </p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-adx-primary">
            {String(MODULE_REGISTRY.length).padStart(2, "0")} Active Routes
          </p>
        </div>
        <div className="bg-adx-muted/60 px-5 py-3.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
            Security Posture
          </p>
          <p className="mt-1 font-mono text-xs font-medium text-adx-gold">
            Strict Tenant + Live RBAC
          </p>
        </div>
      </div>

      {isLive && (
        <div className="grid grid-cols-1 gap-px bg-adx-border lg:grid-cols-2">
          <div className="bg-adx-card p-5 space-y-5">
            <div>
              <div className="flex items-center gap-2 text-adx-gold">
                <UserPlus className="h-4 w-4" />
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest">
                  Invite / Provision Staff Account
                </p>
              </div>
              <form onSubmit={inviteMember} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  required
                  type="email"
                  placeholder="Staff Email *"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="rounded-[3px] border border-adx-border bg-adx-bg px-3 py-1.5 text-xs text-adx-primary"
                />
                <input
                  required
                  placeholder="Full Name *"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="rounded-[3px] border border-adx-border bg-adx-bg px-3 py-1.5 text-xs text-adx-primary"
                />
                <select
                  value={inviteRoleId || rolesRes.data?.[0]?.id || ""}
                  onChange={(e) => setInviteRoleId(e.target.value)}
                  className="rounded-[3px] border border-adx-border bg-adx-bg px-3 py-1.5 text-xs text-adx-primary"
                >
                  {(rolesRes.data ?? [])
                    .filter((r) => r.is_active)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} — {r.name}
                      </option>
                    ))}
                </select>
                <input
                  placeholder="Job Title (optional)"
                  value={inviteTitle}
                  onChange={(e) => setInviteTitle(e.target.value)}
                  className="rounded-[3px] border border-adx-border bg-adx-bg px-3 py-1.5 text-xs text-adx-primary"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 rounded-[3px] bg-adx-gold px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D0D0D]"
                >
                  Create Invited User &amp; Issue Activation Link
                </button>
              </form>
            </div>

            <div>
              <div className="flex items-center gap-2 text-adx-gold">
                <ShieldCheck className="h-4 w-4" />
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest">
                  Organisation Roles ({(rolesRes.data ?? []).length}) &amp; Memberships ({(membRes.data ?? []).length})
                </p>
              </div>
              <form onSubmit={createCustomRole} className="mt-2.5 flex flex-wrap gap-2">
                <input
                  required
                  placeholder="ROLE_CODE"
                  value={roleCode}
                  onChange={(e) => setRoleCode(e.target.value)}
                  className="w-36 rounded-[3px] border border-adx-border bg-adx-bg px-2.5 py-1 font-mono text-xs text-adx-primary"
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
                  className="rounded-[3px] border border-adx-gold/60 px-3 py-1 font-mono text-[10px] uppercase text-adx-gold hover:bg-adx-gold/10"
                >
                  + Create Role
                </button>
              </form>
              <div className="mt-3 divide-y divide-adx-border border border-adx-border bg-adx-bg">
                {(membRes.data ?? []).map((m) => (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                    <div>
                      <p className="text-xs font-medium text-adx-primary">{m.user_full_name}</p>
                      <p className="font-mono text-[10px] text-adx-secondary">
                        {m.user_email} · {m.roles.map((r) => r.code).join(", ") || "No role"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge
                        status={m.status === "active" ? "approved" : "overdue"}
                        label={m.status}
                      />
                      <button
                        type="button"
                        onClick={() => void issueResetLink(m.id)}
                        title="Issue one-time password reset link"
                        className="inline-flex items-center gap-1 rounded-[2px] border border-adx-border px-2 py-0.5 font-mono text-[10px] uppercase text-adx-secondary hover:border-adx-gold hover:text-adx-gold"
                      >
                        <KeyRound className="h-2.5 w-2.5" /> Reset Link
                      </button>
                      {m.status === "active" ? (
                        <button
                          type="button"
                          onClick={() => void setMembershipStatus(m.id, "suspended")}
                          className="rounded-[2px] border border-adx-border px-2 py-0.5 font-mono text-[10px] uppercase text-adx-secondary hover:border-[#EF4444] hover:text-[#FCA5A5]"
                        >
                          Suspend
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void setMembershipStatus(m.id, "active")}
                          className="rounded-[2px] border border-adx-border px-2 py-0.5 font-mono text-[10px] uppercase text-adx-gold"
                        >
                          Reinstate
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-adx-card p-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
              Recent Immutable Audit Events ({auditRes.data?.items?.length ?? 0})
            </p>
            <div className="mt-3 max-h-64 divide-y divide-adx-border overflow-y-auto border border-adx-border bg-adx-bg">
              {(auditRes.data?.items ?? []).map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs">
                  <span className="font-mono text-adx-gold">{ev.action}</span>
                  <span className="font-mono text-[10px] text-adx-secondary">
                    {ev.entity_type} · {ev.created_at.slice(0, 19)}
                  </span>
                </div>
              ))}
              {(auditRes.data?.items ?? []).length === 0 && (
                <p className="px-4 py-4 text-xs text-adx-secondary">No audit events loaded.</p>
              )}
            </div>
          </div>
        </div>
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
