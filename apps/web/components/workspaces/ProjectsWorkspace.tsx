"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Plus, Share2 } from "lucide-react";
import { DEMO_ACTIVE_PROJECTS } from "@/lib/demo-data";
import { getModuleById } from "@/lib/modules";
import { osApiFetch } from "@/lib/os-client";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { ProgressIndicator } from "@/components/ui/ProgressIndicator";
import { DemoNotice } from "@/components/ui/StateView";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface LiveCustomer {
  id: string;
  code: string;
  name: string;
}

interface LiveMilestone {
  id: string;
  code: string;
  title: string;
  sequence_order: number;
  status: string;
}

interface LiveProject {
  id: string;
  code: string;
  name: string;
  pillar: string;
  stage: string;
  status: string;
  budget_amount: string;
  actual_cost: string;
  progress_pct: number;
  milestones: LiveMilestone[];
}

interface JobCostingRow {
  project_id: string;
  po_committed: string;
  total_committed_cost: string;
  budget_variance: string;
  projected_margin_pct: number;
}

export function ProjectsWorkspace() {
  const mod = getModuleById("projects");
  const projRes = useLiveResource<LiveProject[]>("projects");
  const custRes = useLiveResource<LiveCustomer[]>("crm/customers");
  const costRes = useLiveResource<JobCostingRow[]>("bi/job-costing");

  const [customerId, setCustomerId] = useState("");
  const [name, setName] = useState("");
  const [budget, setBudget] = useState("150000");
  const [portalUrl, setPortalUrl] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const isLive = !projRes.authRequired;

  const createProject = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const cid = customerId || custRes.data?.[0]?.id;
    if (!cid) {
      setErrMsg("Register a Customer in CRM first.");
      return;
    }
    const res = await osApiFetch("projects", {
      method: "POST",
      body: JSON.stringify({
        customer_id: cid,
        name,
        budget_amount: Number(budget || 0),
        pillar: "signage-branding",
      }),
    });
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { detail?: string };
      setErrMsg(b.detail || "Unable to create project.");
      return;
    }
    setName("");
    await projRes.reload();
  };

  const advanceProject = async (id: string, stage: string, progress: number) => {
    await osApiFetch(`projects/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ stage, progress_pct: progress }),
    });
    await projRes.reload();
  };

  const completeMilestone = async (projectId: string, milestoneId: string) => {
    await osApiFetch(`projects/${projectId}/milestones/${milestoneId}/complete`, {
      method: "POST",
    });
    await projRes.reload();
  };

  const shareProjectTracker = async (p: LiveProject) => {
    setErrMsg(null);
    setPortalUrl(null);
    const res = await osApiFetch("portal-links", {
      method: "POST",
      body: JSON.stringify({
        portal_type: "project",
        entity_id: p.id,
        label: `${p.code} — ${p.name}`,
        expires_days: 30,
      }),
    });
    const d = (await res.json().catch(() => ({}))) as { detail?: string; portal_path?: string };
    if (!res.ok || !d.portal_path) {
      setErrMsg(d.detail || "Unable to issue client tracker link.");
      return;
    }
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const full = `${origin}${d.portal_path}`;
    setPortalUrl(full);
    await navigator.clipboard?.writeText(full).catch(() => null);
  };

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: mod.color }} />
        <ModuleBadge moduleId="projects" />
        <h2 className="mt-1.5 text-lg font-bold text-adx-primary">
          Projects, Stage Gates &amp; Execution Timeline
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          Track active budgets, milestones, fabrication/installation stage gates, delays, and client handovers.
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={projRes.authRequired}
        error={projRes.error}
        loading={projRes.loading}
        onReload={() => void projRes.reload()}
        moduleLabel="Projects & Milestones"
      />

      {!isLive ? (
        <div className="p-4 sm:p-6">
          <DemoNotice />
          <div className="mt-3 divide-y divide-adx-border border border-adx-border">
            {DEMO_ACTIVE_PROJECTS.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 text-xs">
                <div>
                  <span className="font-mono text-adx-gold">{p.code}</span> ·{" "}
                  <span className="font-semibold text-adx-primary">{p.title}</span>
                  <p className="text-[11px] text-adx-secondary">
                    {p.client} · {p.stage} ({p.targetWindow})
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-28">
                    <ProgressIndicator value={p.progress} moduleId="projects" />
                  </div>
                  <StatusBadge status={p.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <form
            onSubmit={createProject}
            className="space-y-3 border-b border-adx-border bg-adx-bg p-5 lg:col-span-4 lg:border-b-0 lg:border-r"
          >
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
              + Launch Execution Project
            </p>
            {errMsg && <p className="text-xs text-[#EF4444]">{errMsg}</p>}
            <select
              value={customerId || custRes.data?.[0]?.id || ""}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
            >
              {(custRes.data || []).map((c) => (
                <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
              ))}
            </select>
            <input
              required
              placeholder="Project Name *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
            />
            <input
              type="number"
              step="0.01"
              placeholder="Project Budget (INR)"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 font-mono text-xs text-adx-primary"
            />
            <button
              type="submit"
              className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-[3px] bg-adx-gold font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D0D0D]"
            >
              <Plus className="h-3.5 w-3.5" /> Create Project &amp; 5 Stage Gates
            </button>
          </form>

          <div className="divide-y divide-adx-border lg:col-span-8">
            {portalUrl && (
              <div className="bg-emerald-950/25 px-5 py-2.5 font-mono text-[11px] text-emerald-200">
                Client Tracker Link Copied (30d):{" "}
                <a href={portalUrl} target="_blank" rel="noreferrer" className="underline text-adx-gold">
                  {portalUrl}
                </a>
              </div>
            )}
            {(projRes.data || []).map((p) => {
              const cost = (costRes.data ?? []).find((c) => c.project_id === p.id);
              return (
              <div key={p.id} className="p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-xs font-semibold text-adx-gold">{p.code}</span>
                    <h3 className="text-sm font-bold text-adx-primary">{p.name}</h3>
                    <p className="font-mono text-[11px] text-adx-secondary">
                      Budget INR {Number(p.budget_amount).toLocaleString("en-IN")} · Committed INR {Number(cost?.total_committed_cost ?? p.actual_cost).toLocaleString("en-IN")}
                      {cost ? ` · Variance ₹${cost.budget_variance} (${cost.projected_margin_pct}% margin)` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void shareProjectTracker(p)}
                      className="inline-flex items-center gap-1 rounded-[2px] border border-adx-gold/50 px-2 py-1 font-mono text-[10px] text-adx-gold hover:bg-adx-gold/15"
                    >
                      <Share2 className="h-3 w-3" /> Client Tracker
                    </button>
                    <select
                      value={p.stage}
                      onChange={(e) => void advanceProject(p.id, e.target.value, Math.min(100, p.progress_pct + 15))}
                      className="rounded-[2px] border border-adx-border bg-adx-bg px-2 py-1 font-mono text-[11px] text-adx-primary"
                    >
                      {["brief", "design", "fabrication", "qa", "installation", "handover", "closed"].map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                    <StatusBadge status={p.status === "delayed" ? "overdue" : p.status === "completed" ? "approved" : "in-progress"} label={`${p.progress_pct}%`} />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-5">
                  {p.milestones.map((ms) => (
                    <button
                      key={ms.id}
                      type="button"
                      disabled={ms.status === "completed"}
                      onClick={() => void completeMilestone(p.id, ms.id)}
                      className={`flex items-center justify-between gap-1 rounded-[2px] border px-2 py-1.5 text-left font-mono text-[10px] ${
                        ms.status === "completed"
                          ? "border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]"
                          : "border-adx-border bg-adx-bg text-adx-secondary hover:border-adx-gold/50 hover:text-adx-primary"
                      }`}
                    >
                      <span className="truncate">{ms.code} {ms.title}</span>
                      {ms.status === "completed" && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>
            );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
