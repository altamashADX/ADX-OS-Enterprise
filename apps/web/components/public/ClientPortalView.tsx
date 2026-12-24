"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, FileCheck2, Loader2, XCircle } from "lucide-react";
import { AdxOsLogo } from "@/components/brand/AdxOsLogo";

interface PortalDossier {
  organisation_name: string;
  organisation_code: string;
  portal_type: "quotation" | "project";
  label: string;
  client_decision: "pending" | "accepted" | "revision_requested";
  client_decision_notes: string | null;
  decided_at: string | null;
  expires_at: string;
  quotation?: {
    code: string;
    revision_number: number;
    project_title: string;
    site_location: string;
    work_category: string;
    customer_name: string;
    status: string;
    tax_mode: string;
    subtotal: string;
    cgst_amount: string;
    sgst_amount: string;
    igst_amount: string;
    gst_amount: string;
    grand_total: string;
    valid_until: string | null;
    terms_and_conditions: string | null;
    line_items: {
      line_number: number;
      description: string;
      unit: string;
      quantity: string;
      unit_rate: string;
      line_total: string;
    }[];
  };
  project?: {
    code: string;
    name: string;
    stage: string;
    status: string;
    progress_pct: number;
    site_address: string | null;
    target_end_date: string | null;
    milestones: { code: string; title: string; status: string; due_date: string | null }[];
    recent_logs: { log_date: string; progress_pct: number; work_completed: string; photo_refs: string[] }[];
    photos: { id: string; title: string; filename: string }[];
  };
}

export function ClientPortalView({ token }: { token: string }) {
  const [dossier, setDossier] = useState<PortalDossier | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadPortal = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`/api/os/public/portal/${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { detail?: string };
        throw new Error(d.detail || "Client portal link unavailable or expired.");
      }
      setDossier((await res.json()) as PortalDossier);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load client portal.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    if (!token) return;
    fetch(`/api/os/public/portal/${encodeURIComponent(token)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { detail?: string };
          throw new Error(d.detail || "Client portal link unavailable or expired.");
        }
        return (await res.json()) as PortalDossier;
      })
      .then((data) => {
        if (active) setDossier(data);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load client portal.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const submitDecision = async (decision: "accepted" | "revision_requested") => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/os/public/portal/${encodeURIComponent(token)}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, notes: notes.trim() || null }),
      });
      const d = (await res.json().catch(() => ({}))) as { detail?: string };
      if (!res.ok) {
        throw new Error(d.detail || "Unable to submit decision.");
      }
      await loadPortal();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090909] text-white">
        <Loader2 className="h-6 w-6 animate-spin text-[#D4AF37]" />
      </div>
    );
  }

  if (error || !dossier) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#090909] px-4 py-16 text-center text-white">
        <XCircle className="h-10 w-10 text-red-400" />
        <h1 className="mt-4 text-xl font-bold">Client Portal Unavailable</h1>
        <p className="mt-2 text-sm text-neutral-400">{error || "Invalid or expired link."}</p>
      </div>
    );
  }

  return (
    <div className="adx-os-shell min-h-screen bg-[#090909] text-neutral-100">
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
        <header className="border border-neutral-800 bg-[#111111] p-6">
          <div className="mb-3">
            <AdxOsLogo size="md" subtitle={dossier.organisation_name} badge="CLIENT PORTAL" />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold">
              {dossier.portal_type === "quotation" && dossier.quotation
                ? `${dossier.quotation.code} (Rev ${dossier.quotation.revision_number}) — ${dossier.quotation.project_title}`
                : dossier.project
                  ? `${dossier.project.code} — ${dossier.project.name}`
                  : dossier.label}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-1 font-mono text-xs uppercase text-[#D4AF37]">
              <Clock className="h-3.5 w-3.5" /> Valid until {dossier.expires_at.slice(0, 10)}
            </span>
          </div>
        </header>

        {dossier.portal_type === "quotation" && dossier.quotation && (
          <section className="space-y-6 border border-neutral-800 bg-[#111111] p-6">
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
              <div className="border border-neutral-800 bg-[#0B0B0B] p-3">
                <p className="font-mono text-[10px] uppercase text-neutral-400">Prepared For</p>
                <p className="mt-1 font-semibold text-white">{dossier.quotation.customer_name}</p>
              </div>
              <div className="border border-neutral-800 bg-[#0B0B0B] p-3">
                <p className="font-mono text-[10px] uppercase text-neutral-400">Site Location</p>
                <p className="mt-1 font-semibold text-white">{dossier.quotation.site_location}</p>
              </div>
              <div className="border border-neutral-800 bg-[#0B0B0B] p-3">
                <p className="font-mono text-[10px] uppercase text-neutral-400">Grand Total (Incl. GST)</p>
                <p className="mt-1 font-mono text-base font-bold text-[#D4AF37]">
                  INR {Number(dossier.quotation.grand_total).toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto border border-neutral-800">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-neutral-800 bg-[#161616] font-mono text-[10px] uppercase text-neutral-400">
                  <tr>
                    <th className="px-4 py-2.5">#</th>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5 text-right">Qty / Unit</th>
                    <th className="px-4 py-2.5 text-right">Rate</th>
                    <th className="px-4 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800">
                  {dossier.quotation.line_items.map((ln) => (
                    <tr key={ln.line_number}>
                      <td className="px-4 py-2.5 font-mono text-neutral-400">{ln.line_number}</td>
                      <td className="px-4 py-2.5 text-white">{ln.description}</td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {ln.quantity} {ln.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">₹{ln.unit_rate}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#D4AF37]">
                        ₹{ln.line_total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border-t border-neutral-800 pt-4">
              {dossier.client_decision !== "pending" ? (
                <div className="flex items-start gap-2 rounded border border-emerald-500/40 bg-emerald-950/25 p-4 text-xs text-emerald-200">
                  <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <div>
                    <p className="font-semibold uppercase">
                      Decision Recorded: {dossier.client_decision.replace("_", " ")}
                    </p>
                    {dossier.client_decision_notes && (
                      <p className="mt-1 text-emerald-100/80">{dossier.client_decision_notes}</p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#D4AF37]">
                    Client Sign-Off / Feedback
                  </p>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional remarks or revision comments..."
                    className="w-full rounded border border-neutral-800 bg-[#0B0B0B] px-3 py-2 text-xs text-white"
                  />
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void submitDecision("accepted")}
                      className="inline-flex items-center gap-1.5 rounded bg-[#D4AF37] px-4 py-2 font-mono text-xs font-bold uppercase text-black disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Accept &amp; Approve Quotation
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void submitDecision("revision_requested")}
                      className="inline-flex items-center gap-1.5 rounded border border-neutral-700 px-4 py-2 font-mono text-xs uppercase text-neutral-200 hover:border-[#D4AF37]"
                    >
                      Request Revision
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {dossier.portal_type === "project" && dossier.project && (
          <section className="space-y-6 border border-neutral-800 bg-[#111111] p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border border-neutral-800 bg-[#0B0B0B] p-4">
              <div>
                <p className="font-mono text-[10px] uppercase text-neutral-400">Execution Stage</p>
                <p className="text-lg font-bold uppercase text-[#D4AF37]">
                  {dossier.project.stage} ({dossier.project.progress_pct}%)
                </p>
              </div>
              {dossier.project.site_address && (
                <div className="text-right text-xs text-neutral-300">
                  {dossier.project.site_address}
                </div>
              )}
            </div>

            <div>
              <h2 className="font-mono text-xs uppercase tracking-wider text-neutral-400">
                Milestones
              </h2>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {dossier.project.milestones.map((m) => (
                  <div key={m.code} className="border border-neutral-800 bg-[#0B0B0B] p-3 text-xs">
                    <span className="font-mono text-[#D4AF37]">{m.code}</span> · {m.title}
                    <p className="mt-1 font-mono text-[10px] uppercase text-neutral-400">
                      {m.status} {m.due_date ? `· Due ${m.due_date}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {dossier.project.photos.length > 0 && (
              <div>
                <h2 className="font-mono text-xs uppercase tracking-wider text-neutral-400">
                  Verified Site Progress Proofs ({dossier.project.photos.length})
                </h2>
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {dossier.project.photos.map((ph) => (
                    <a
                      key={ph.id}
                      href={`/api/os/public/portal/${encodeURIComponent(token)}/photos/${ph.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="border border-neutral-800 bg-[#0B0B0B] p-3 text-xs hover:border-[#D4AF37]"
                    >
                      <p className="font-semibold text-white">{ph.title}</p>
                      <p className="mt-1 font-mono text-[10px] text-[#D4AF37]">{ph.filename}</p>
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h2 className="font-mono text-xs uppercase tracking-wider text-neutral-400">
                Daily Site Progress Logs
              </h2>
              <div className="mt-2 divide-y divide-neutral-800 border border-neutral-800">
                {dossier.project.recent_logs.map((lg, idx) => (
                  <div key={idx} className="bg-[#0B0B0B] p-3.5 text-xs">
                    <div className="flex justify-between font-mono text-[11px] text-[#D4AF37]">
                      <span>{lg.log_date}</span>
                      <span>{lg.progress_pct}%</span>
                    </div>
                    <p className="mt-1 text-neutral-200">{lg.work_completed}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
