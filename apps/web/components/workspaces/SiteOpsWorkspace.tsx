"use client";

import { useState, type FormEvent } from "react";
import { Camera, Plus } from "lucide-react";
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

interface LiveSiteLog {
  id: string;
  project_id: string;
  log_date: string;
  workers_present: number;
  progress_pct: number;
  work_completed: string;
  safety_observations: string | null;
  issues_delays: string | null;
  client_approval_status: string;
  photo_refs?: string[];
}

export function SiteOpsWorkspace() {
  const mod = getModuleById("site-ops");
  const logsRes = useLiveResource<LiveSiteLog[]>("site-logs");
  const projRes = useLiveResource<LiveProject[]>("projects");

  const [projectId, setProjectId] = useState("");
  const [workers, setWorkers] = useState("6");
  const [progress, setProgress] = useState("50");
  const [workCompleted, setWorkCompleted] = useState("");
  const [safetyObs, setSafetyObs] = useState("Full PPE, harness & barricade verified");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const submitLog = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const pid = projectId || projRes.data?.[0]?.id;
    if (!pid) {
      setErrMsg("Select an active project first.");
      return;
    }

    const photoRefs: string[] = [];
    if (photoFile) {
      const fd = new FormData();
      fd.append("title", `Site Proof (${new Date().toISOString().slice(0, 10)})`);
      fd.append("folder", "Site Proofs");
      fd.append("entity_type", "project");
      fd.append("entity_id", pid);
      fd.append("file", photoFile);
      const upRes = await osApiFetch("documents/upload", { method: "POST", body: fd });
      if (!upRes.ok) {
        setErrMsg("Photo proof upload failed (check size/format & documents.file.upload permission).");
        return;
      }
      const doc = (await upRes.json()) as { id: string };
      photoRefs.push(doc.id);
    }

    const res = await osApiFetch("site-logs", {
      method: "POST",
      body: JSON.stringify({
        project_id: pid,
        log_date: new Date().toISOString().slice(0, 10),
        workers_present: Number(workers || 0),
        progress_pct: Number(progress || 0),
        work_completed: workCompleted,
        safety_observations: safetyObs,
        photo_refs: photoRefs,
      }),
    });
    if (!res.ok) {
      setErrMsg("Failed to save site daily progress report.");
      return;
    }
    setWorkCompleted("");
    setPhotoFile(null);
    await logsRes.reload();
  };

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: mod.color }} />
        <ModuleBadge moduleId="site-ops" />
        <h2 className="mt-1.5 text-lg font-bold text-adx-primary">
          Site Operations &amp; Mobile Daily Progress Reports
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          Mobile-first installation logs, crew attendance count, safety compliance, delays, and client sign-offs.
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={logsRes.authRequired}
        error={logsRes.error}
        loading={logsRes.loading}
        onReload={() => void logsRes.reload()}
        moduleLabel="Site Operations"
      />

      {logsRes.authRequired ? (
        <div className="p-4 sm:p-6">
          <DemoNotice message="Previewing Site Operations DPR stream with DEMO entries while signed out. Sign in at /os/login to record live field reports." />
          <div className="mt-3 divide-y divide-adx-border border border-adx-border">
            {[
              { date: "2026-12-22 (DEMO)", crew: 8, pct: 78, work: "Completed East Wing ACP sub-frame anchor bolting and silicone weather-sealing (Salt Lake Sector V).", safety: "Full harness & perimeter barricade inspected" },
              { date: "2026-12-21 (DEMO)", crew: 5, pct: 100, work: "Final LED facade illumination burn-in test & client supervisor sign-off at Park Street Flagship.", safety: "Zero LTI · Isolation lockouts cleared" },
            ].map((lg) => (
              <div key={lg.date} className="p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-adx-gold">{lg.date} · {lg.crew} Crew</span>
                  <StatusBadge status={lg.pct === 100 ? "approved" : "in-progress"} label={`${lg.pct}%`} />
                </div>
                <p className="mt-1.5 text-xs text-adx-primary">{lg.work}</p>
                <p className="mt-1 font-mono text-[11px] text-adx-secondary">Safety: {lg.safety}</p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <form onSubmit={submitLog} className="space-y-3 border-b border-adx-border bg-adx-bg p-4 sm:p-5 lg:col-span-5 lg:border-b-0 lg:border-r">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
              + Submit Site Daily Log (Mobile-First)
            </p>
            {errMsg && <p className="text-xs text-[#EF4444]">{errMsg}</p>}
            <select value={projectId || projRes.data?.[0]?.id || ""} onChange={(e) => setProjectId(e.target.value)} className="h-10 w-full rounded-[3px] border border-adx-border bg-adx-card px-3 text-sm text-adx-primary">
              {(projRes.data || []).map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min={0} value={workers} onChange={(e) => setWorkers(e.target.value)} placeholder="Crew Count" className="h-10 rounded-[3px] border border-adx-border bg-adx-card px-3 font-mono text-sm text-adx-primary" />
              <input type="number" min={0} max={100} value={progress} onChange={(e) => setProgress(e.target.value)} placeholder="Progress %" className="h-10 rounded-[3px] border border-adx-border bg-adx-card px-3 font-mono text-sm text-adx-primary" />
            </div>
            <textarea required rows={3} placeholder="Work completed today *" value={workCompleted} onChange={(e) => setWorkCompleted(e.target.value)} className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-sm text-adx-primary" />
            <input placeholder="Safety observations" value={safetyObs} onChange={(e) => setSafetyObs(e.target.value)} className="h-10 w-full rounded-[3px] border border-adx-border bg-adx-card px-3 text-xs text-adx-primary" />
            <label className="flex cursor-pointer items-center gap-2 rounded-[3px] border border-dashed border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-secondary hover:border-adx-gold">
              <Camera className="h-4 w-4 text-adx-gold" />
              <span className="truncate">{photoFile ? photoFile.name : "Attach Site Photo / Proof (PNG, JPG, PDF)"}</span>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf"
                onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>
            <button type="submit" className="inline-flex h-10 w-full items-center justify-center gap-1 rounded-[3px] bg-adx-gold font-mono text-xs font-bold uppercase tracking-wider text-[#0D0D0D]">
              <Plus className="h-4 w-4" /> Log Site DPR
            </button>
          </form>

          <div className="divide-y divide-adx-border lg:col-span-7">
            {(logsRes.data || []).map((lg) => (
              <div key={lg.id} className="p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-adx-gold">{lg.log_date} · {lg.workers_present} Crew</span>
                  <StatusBadge status={lg.client_approval_status === "approved" ? "approved" : "pending"} label={`${lg.progress_pct}% · ${lg.client_approval_status}`} />
                </div>
                <p className="mt-1.5 text-sm text-adx-primary">{lg.work_completed}</p>
                {lg.safety_observations && (
                  <p className="mt-1 font-mono text-[11px] text-adx-secondary">Safety: {lg.safety_observations}</p>
                )}
                {lg.photo_refs && lg.photo_refs.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {lg.photo_refs.map((docId) => (
                      <a
                        key={docId}
                        href={`/api/os/documents/${docId}/download`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded border border-adx-gold/40 bg-adx-gold/10 px-2 py-0.5 font-mono text-[10px] text-adx-gold"
                      >
                        Proof Doc
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
