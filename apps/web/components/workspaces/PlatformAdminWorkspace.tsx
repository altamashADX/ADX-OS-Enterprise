"use client";

import { useState, type FormEvent } from "react";
import { Building2, Copy, Plus, ShieldAlert } from "lucide-react";
import { osApiFetch } from "@/lib/os-client";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface TenantItem {
  id: string;
  code: string;
  name: string;
  slug: string;
  is_active: boolean;
  plan_tier: string;
  max_seats: number;
  max_storage_mb: number;
  active_seats: number;
  storage_mb: number;
  invoices_count: number;
  created_at: string;
}

interface PlatformOverview {
  total_organisations: number;
  total_seats: number;
  total_storage_mb: number;
  organisations: TenantItem[];
}

export function PlatformAdminWorkspace() {
  const ovRes = useLiveResource<PlatformOverview>("platform/overview");

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [planTier, setPlanTier] = useState<"starter" | "growth" | "enterprise">("enterprise");
  const [maxSeats, setMaxSeats] = useState("25");
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [issuedUrl, setIssuedUrl] = useState<string | null>(null);

  const provisionTenant = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setIssuedUrl(null);
    const res = await osApiFetch("platform/organisations", {
      method: "POST",
      body: JSON.stringify({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        owner_email: ownerEmail.trim(),
        owner_full_name: ownerName.trim(),
        plan_tier: planTier,
        max_seats: Number(maxSeats || 25),
      }),
    });
    const d = (await res.json().catch(() => ({}))) as {
      detail?: string;
      activation_path?: string;
    };
    if (!res.ok) {
      setErrMsg(d.detail || "Failed to provision tenant organisation.");
      return;
    }
    setCode("");
    setName("");
    setOwnerEmail("");
    setOwnerName("");
    if (d.activation_path) {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      setIssuedUrl(`${origin}${d.activation_path}`);
    }
    await ovRes.reload();
  };

  const toggleOrgActive = async (org: TenantItem) => {
    await osApiFetch(`platform/organisations/${org.id}/plan`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: !org.is_active }),
    });
    await ovRes.reload();
  };

  const cycleTier = async (org: TenantItem) => {
    const next =
      org.plan_tier === "starter"
        ? "growth"
        : org.plan_tier === "growth"
          ? "enterprise"
          : "starter";
    await osApiFetch(`platform/organisations/${org.id}/plan`, {
      method: "PATCH",
      body: JSON.stringify({ plan_tier: next }),
    });
    await ovRes.reload();
  };

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div className="absolute inset-y-0 left-0 w-[3px] bg-adx-gold" />
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-adx-gold">
          SaaS Control Plane · Multi-Tenant Governance
        </p>
        <h2 className="mt-1 text-lg font-bold text-adx-primary sm:text-xl">
          Platform Super-Admin &amp; Tenant Provisioning Console
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          Provision isolated client organisations, track active seat &amp; document storage quotas, and govern subscription plans (requires PLATFORM_ADMIN_EMAILS).
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={ovRes.authRequired}
        error={ovRes.error}
        loading={ovRes.loading}
        onReload={() => void ovRes.reload()}
        moduleLabel="Platform Super-Admin"
      />

      {ovRes.error && !ovRes.authRequired && (
        <div className="flex items-start gap-2 bg-amber-950/20 px-6 py-4 text-xs text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Access denied: add your operator email to <code className="font-mono">PLATFORM_ADMIN_EMAILS</code> in backend environment settings to manage multi-tenant SaaS organisations.
          </span>
        </div>
      )}

      {!ovRes.authRequired && ovRes.data && (
        <div className="divide-y divide-adx-border">
          <div className="grid grid-cols-3 gap-px bg-adx-border">
            <div className="bg-adx-bg p-4">
              <p className="font-mono text-[10px] uppercase text-adx-secondary">Tenant Orgs</p>
              <p className="mt-1 font-mono text-2xl font-bold text-adx-gold">
                {ovRes.data.total_organisations}
              </p>
            </div>
            <div className="bg-adx-bg p-4">
              <p className="font-mono text-[10px] uppercase text-adx-secondary">Total Allocated Seats</p>
              <p className="mt-1 font-mono text-2xl font-bold text-adx-primary">
                {ovRes.data.total_seats}
              </p>
            </div>
            <div className="bg-adx-bg p-4">
              <p className="font-mono text-[10px] uppercase text-adx-secondary">Storage Used</p>
              <p className="mt-1 font-mono text-2xl font-bold text-adx-primary">
                {ovRes.data.total_storage_mb} MB
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            <form
              onSubmit={provisionTenant}
              className="space-y-3 border-b border-adx-border bg-adx-bg p-5 lg:col-span-4 lg:border-b-0 lg:border-r"
            >
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
                + Provision Client Organisation
              </p>
              {errMsg && <p className="text-xs text-[#FCA5A5]">{errMsg}</p>}
              {issuedUrl && (
                <div className="space-y-1.5 border border-emerald-500/40 bg-emerald-950/25 p-3 text-xs text-emerald-200">
                  <p className="font-mono text-[10px] uppercase">Owner Activation Link Ready</p>
                  <p className="break-all font-mono text-[10px]">{issuedUrl}</p>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard?.writeText(issuedUrl)}
                    className="inline-flex items-center gap-1 rounded border border-emerald-400/50 px-2 py-0.5 font-mono text-[10px]"
                  >
                    <Copy className="h-3 w-3" /> Copy Link
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Code (e.g. ACME)"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-2 font-mono text-xs uppercase text-adx-primary"
                />
                <input
                  required
                  type="number"
                  min={1}
                  placeholder="Max Seats"
                  value={maxSeats}
                  onChange={(e) => setMaxSeats(e.target.value)}
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-2 font-mono text-xs text-adx-primary"
                />
              </div>
              <input
                required
                placeholder="Company Name *"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
              />
              <input
                required
                type="email"
                placeholder="Initial Owner Email *"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
              />
              <input
                required
                placeholder="Initial Owner Full Name *"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
              />
              <select
                value={planTier}
                onChange={(e) => setPlanTier(e.target.value as typeof planTier)}
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-2 font-mono text-xs text-adx-primary"
              >
                <option value="starter">Starter Tier</option>
                <option value="growth">Growth Tier</option>
                <option value="enterprise">Enterprise Tier</option>
              </select>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-[3px] bg-adx-gold px-3.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-black"
              >
                <Plus className="h-3.5 w-3.5" /> Provision Tenant + RBAC
              </button>
            </form>

            <div className="divide-y divide-adx-border lg:col-span-8">
              {ovRes.data.organisations.map((org) => (
                <div
                  key={org.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Building2 className="h-3.5 w-3.5 text-adx-gold" />
                      <span className="font-mono text-xs font-bold text-adx-gold">{org.code}</span>
                      <span className="text-sm font-semibold text-adx-primary">{org.name}</span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-adx-secondary">
                      Seats: {org.active_seats}/{org.max_seats} · Docs: {org.storage_mb}/{org.max_storage_mb} MB · Ledger entries: {org.invoices_count}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      status={org.is_active ? "approved" : "on-hold"}
                      label={org.is_active ? org.plan_tier : "suspended"}
                    />
                    <button
                      type="button"
                      onClick={() => void cycleTier(org)}
                      className="rounded border border-adx-border px-2 py-1 font-mono text-[10px] uppercase text-adx-secondary hover:border-adx-gold hover:text-adx-gold"
                    >
                      Cycle Tier
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleOrgActive(org)}
                      className="rounded border border-adx-border px-2 py-1 font-mono text-[10px] uppercase text-adx-secondary hover:border-adx-gold"
                    >
                      {org.is_active ? "Suspend" : "Activate"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
