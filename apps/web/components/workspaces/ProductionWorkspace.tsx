"use client";

import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { getModuleById } from "@/lib/modules";
import { osApiFetch } from "@/lib/os-client";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { DemoNotice } from "@/components/ui/StateView";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface LiveProject {
  id: string;
  code: string;
  name: string;
}

interface LiveWorkOrder {
  id: string;
  code: string;
  project_id: string;
  title: string;
  workflow_type: string;
  machine_name: string | null;
  status: string;
  planned_qty: number;
  completed_qty: number;
  scrap_qty: number;
}

export function ProductionWorkspace() {
  const mod = getModuleById("production");
  const woRes = useLiveResource<LiveWorkOrder[]>("production/work-orders");
  const projRes = useLiveResource<LiveProject[]>("projects");

  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [workflowType, setWorkflowType] = useState("cnc");
  const [machineName, setMachineName] = useState("CNC Router #1 (4x8)");
  const [plannedQty, setPlannedQty] = useState("10");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const createWo = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const pid = projectId || projRes.data?.[0]?.id;
    if (!pid) {
      setErrMsg("Create a Project first before raising a Production Work Order.");
      return;
    }
    const res = await osApiFetch("production/work-orders", {
      method: "POST",
      body: JSON.stringify({
        project_id: pid,
        title,
        workflow_type: workflowType,
        machine_name: machineName,
        planned_qty: Number(plannedQty || 1),
      }),
    });
    if (!res.ok) {
      setErrMsg("Unable to create work order.");
      return;
    }
    setTitle("");
    await woRes.reload();
  };

  const updateStatus = async (id: string, status: string) => {
    await osApiFetch(`production/work-orders/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await woRes.reload();
  };

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: mod.color }} />
        <ModuleBadge moduleId="production" />
        <h2 className="mt-1.5 text-lg font-bold text-adx-primary">
          Production Work Orders, CNC &amp; Fabrication Floor
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          Machine &amp; team job cards for CNC routing, MS/SS fabrication, LED channel lettering, ACP, UV printing &amp; QC.
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={woRes.authRequired}
        error={woRes.error}
        loading={woRes.loading}
        onReload={() => void woRes.reload()}
        moduleLabel="Production & CNC"
      />

      {woRes.authRequired ? (
        <div className="p-4 sm:p-6">
          <DemoNotice message="Previewing CNC & Fabrication Workshop floor with DEMO job cards while signed out. Sign in at /os/login to issue live work orders." />
          <div className="mt-3 overflow-x-auto border border-adx-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-adx-border bg-adx-muted font-mono text-[10px] uppercase text-adx-secondary">
                <tr>
                  <th className="px-4 py-2.5">Job Card (DEMO)</th>
                  <th className="px-4 py-2.5">Work Order</th>
                  <th className="px-4 py-2.5">Bay / Flow</th>
                  <th className="px-4 py-2.5 text-right">Planned Qty</th>
                  <th className="px-4 py-2.5">Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-adx-border">
                {[
                  { code: "DEMO-WO-11", title: "3mm MS CNC Laser Cut Entrance Jali", bay: "CNC Router #1", qty: 18, status: "in-progress" as const, label: "in_progress" },
                  { code: "DEMO-WO-12", title: "SS 304 Backlit Channel Letters (36-inch)", bay: "LED Fabrication Bay", qty: 24, status: "pending" as const, label: "qc_pending" },
                  { code: "DEMO-WO-13", title: "UV Flatbed Glass Partition Vinyl Graphics", bay: "UV Print Bay", qty: 40, status: "approved" as const, label: "completed" },
                ].map((d) => (
                  <tr key={d.code}>
                    <td className="px-4 py-2.5 font-mono text-adx-gold">{d.code}</td>
                    <td className="px-4 py-2.5 text-adx-primary">{d.title}</td>
                    <td className="px-4 py-2.5 text-adx-secondary">{d.bay}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{d.qty}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={d.status} label={d.label} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <form onSubmit={createWo} className="space-y-3 border-b border-adx-border bg-adx-bg p-5 lg:col-span-4 lg:border-b-0 lg:border-r">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
              + Issue Job Card / Work Order
            </p>
            {errMsg && <p className="text-xs text-[#EF4444]">{errMsg}</p>}
            <select value={projectId || projRes.data?.[0]?.id || ""} onChange={(e) => setProjectId(e.target.value)} className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary">
              {(projRes.data || []).map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
              ))}
            </select>
            <input required placeholder="Job Card Title *" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary" />
            <div className="grid grid-cols-2 gap-2">
              <select value={workflowType} onChange={(e) => setWorkflowType(e.target.value)} className="rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary">
                {["cnc", "fabrication", "signage", "acp", "led", "printing", "interiors"].map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
              <input type="number" min={1} value={plannedQty} onChange={(e) => setPlannedQty(e.target.value)} placeholder="Qty" className="rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 font-mono text-xs text-adx-primary" />
            </div>
            <input placeholder="Machine / Bay" value={machineName} onChange={(e) => setMachineName(e.target.value)} className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary" />
            <button type="submit" className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-[3px] bg-adx-gold font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D0D0D]">
              <Plus className="h-3.5 w-3.5" /> Create Work Order
            </button>
          </form>

          <div className="overflow-x-auto lg:col-span-8">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-adx-border bg-adx-muted font-mono text-[10px] uppercase text-adx-secondary">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Work Order</th>
                  <th className="px-4 py-2.5">Bay / Flow</th>
                  <th className="px-4 py-2.5 text-right">Planned</th>
                  <th className="px-4 py-2.5">Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-adx-border">
                {(woRes.data || []).map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-2.5 font-mono text-adx-gold">{w.code}</td>
                    <td className="px-4 py-2.5 font-medium text-adx-primary">{w.title}</td>
                    <td className="px-4 py-2.5 text-adx-secondary">{w.workflow_type.toUpperCase()} · {w.machine_name || "Shopfloor"}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{w.planned_qty}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={w.status === "completed" ? "approved" : w.status === "rework" ? "overdue" : "in-progress"} label={w.status} />
                        <select value={w.status} onChange={(e) => void updateStatus(w.id, e.target.value)} className="rounded-[2px] border border-adx-border bg-adx-bg px-1.5 py-0.5 font-mono text-[10px]">
                          {["planned", "in_progress", "rework", "qc_pending", "completed", "on_hold"].map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
