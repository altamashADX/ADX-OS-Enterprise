"use client";

import { useState, type FormEvent } from "react";
import { FileDown, Plus, Share2 } from "lucide-react";
import { DEMO_QUOTATIONS } from "@/lib/demo-data";
import { getModuleById } from "@/lib/modules";
import { osApiFetch } from "@/lib/os-client";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { DemoNotice } from "@/components/ui/StateView";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface LiveCustomer {
  id: string;
  code: string;
  name: string;
}

interface LiveRate {
  id: string;
  code: string;
  category: string;
  name: string;
  unit: string;
  material_rate: string;
  labour_rate: string;
}

interface BoqLineDraft {
  category: string;
  description: string;
  unit: string;
  lengthVal: string;
  widthVal: string;
  qty: string;
  matRate: string;
  labRate: string;
}

interface LiveQuotation {
  id: string;
  code: string;
  revision_number: number;
  project_title: string;
  site_location: string;
  status: string;
  tax_mode?: string;
  is_tax_inclusive?: boolean;
  subtotal: string;
  taxable_total: string;
  gst_amount: string;
  cgst_amount?: string;
  sgst_amount?: string;
  igst_amount?: string;
  grand_total: string;
}

export function CommercialWorkspace() {
  const mod = getModuleById("commercial");
  const quotesRes = useLiveResource<LiveQuotation[]>("commercial/quotations");
  const ratesRes = useLiveResource<LiveRate[]>("commercial/rates");
  const customersRes = useLiveResource<LiveCustomer[]>("crm/customers");

  const [customerId, setCustomerId] = useState("");
  const [title, setTitle] = useState("");
  const [siteLocation, setSiteLocation] = useState("Kolkata");
  const [category, setCategory] = useState("signage");
  const [taxMode, setTaxMode] = useState<"intra_state" | "inter_state">("intra_state");
  const [isTaxInclusive, setIsTaxInclusive] = useState(false);
  const [lines, setLines] = useState<BoqLineDraft[]>([
    {
      category: "signage",
      description: "SS 304 Backlit Channel Letters & ACP Subframe",
      unit: "sqft",
      lengthVal: "12",
      widthVal: "3.5",
      qty: "1",
      matRate: "640",
      labRate: "145",
    },
  ]);
  const [marginPct, setMarginPct] = useState("18");
  const [gstPct, setGstPct] = useState("18");
  const [portalShareUrl, setPortalShareUrl] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const isLive = !quotesRes.authRequired;

  const updateLine = (idx: number, patch: Partial<BoqLineDraft>) => {
    setLines((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      {
        category,
        description: "",
        unit: "sqft",
        lengthVal: "",
        widthVal: "",
        qty: "1",
        matRate: "450",
        labRate: "120",
      },
    ]);
  };

  const removeLine = (idx: number) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const createQuotation = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const cid = customerId || customersRes.data?.[0]?.id;
    if (!cid) {
      setErrMsg("Register a Customer in CRM before drafting a BOQ quotation.");
      return;
    }
    const res = await osApiFetch("commercial/quotations", {
      method: "POST",
      body: JSON.stringify({
        customer_id: cid,
        project_title: title,
        site_location: siteLocation,
        work_category: category,
        margin_pct: Number(marginPct || 18),
        gst_pct: Number(gstPct || 18),
        tax_mode: taxMode,
        is_tax_inclusive: isTaxInclusive,
        lines: lines.map((ln) => ({
          category: ln.category || category,
          description: ln.description,
          unit: ln.unit || "sqft",
          quantity: Number(ln.qty || 1),
          length_val: Number(ln.lengthVal || 0) || null,
          width_val: Number(ln.widthVal || 0) || null,
          material_rate: Number(ln.matRate || 0),
          labour_rate: Number(ln.labRate || 0),
        })),
      }),
    });
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { detail?: string };
      setErrMsg(b.detail || "Failed to create quotation.");
      return;
    }
    setTitle("");
    await quotesRes.reload();
  };

  const runAction = async (
    id: string,
    action: "submit-approval" | "approve" | "accept" | "revise",
  ) => {
    setErrMsg(null);
    const res = await osApiFetch(`commercial/quotations/${id}/${action}`, { method: "POST" });
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { detail?: string };
      setErrMsg(b.detail || `Quotation ${action} failed.`);
      return;
    }
    await quotesRes.reload();
  };

  const sharePortalLink = async (q: LiveQuotation) => {
    setErrMsg(null);
    setPortalShareUrl(null);
    const res = await osApiFetch("portal-links", {
      method: "POST",
      body: JSON.stringify({
        portal_type: "quotation",
        entity_id: q.id,
        label: `${q.code} — ${q.project_title}`,
        expires_days: 14,
      }),
    });
    const d = (await res.json().catch(() => ({}))) as { detail?: string; portal_path?: string };
    if (!res.ok || !d.portal_path) {
      setErrMsg(d.detail || "Unable to create client portal link.");
      return;
    }
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const full = `${origin}${d.portal_path}`;
    setPortalShareUrl(full);
    await navigator.clipboard?.writeText(full).catch(() => null);
  };

  const estArea = lines
    .reduce(
      (sum, ln) =>
        sum +
        (Number(ln.lengthVal || 1) * Number(ln.widthVal || 1) * Number(ln.qty || 1)),
      0,
    )
    .toFixed(2);
  const estSubtotal = lines
    .reduce(
      (sum, ln) =>
        sum +
        Number(ln.lengthVal || 1) *
          Number(ln.widthVal || 1) *
          Number(ln.qty || 1) *
          (Number(ln.matRate || 0) + Number(ln.labRate || 0)),
      0,
    )
    .toFixed(2);

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: mod.color }} />
        <ModuleBadge moduleId="commercial" />
        <h2 className="mt-1.5 text-lg font-bold text-adx-primary">
          Estimation &amp; Commercial BOQ Quotations
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          Decimal-exact material/labour BOQ costing, overheads, margin, GST, human approval gate, and PDF export.
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={quotesRes.authRequired}
        error={quotesRes.error}
        loading={quotesRes.loading}
        onReload={() => {
          void quotesRes.reload();
          void ratesRes.reload();
        }}
        moduleLabel="Estimation & Quotations"
      />

      {!isLive ? (
        <div className="p-4 sm:p-6">
          <DemoNotice />
          <div className="mt-3 overflow-x-auto border border-adx-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-adx-border bg-adx-muted font-mono text-[10px] uppercase text-adx-secondary">
                <tr>
                  <th className="px-4 py-2.5">Code (DEMO)</th>
                  <th className="px-4 py-2.5">Scope</th>
                  <th className="px-4 py-2.5">Client</th>
                  <th className="px-4 py-2.5">Stage</th>
                  <th className="px-4 py-2.5 text-right">Estimate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-adx-border">
                {DEMO_QUOTATIONS.map((q) => (
                  <tr key={q.id}>
                    <td className="px-4 py-2.5 font-mono text-adx-gold">{q.code}</td>
                    <td className="px-4 py-2.5 text-adx-primary">{q.scopeTitle}</td>
                    <td className="px-4 py-2.5 text-adx-secondary">{q.client}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={q.status} label={q.stage} />
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">{q.amountDisplay}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <form
            onSubmit={createQuotation}
            className="space-y-3 border-b border-adx-border bg-adx-bg p-5 lg:col-span-4 lg:border-b-0 lg:border-r"
          >
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
              + Draft BOQ Quotation
            </p>
            {errMsg && (
              <p className="border border-[#EF4444]/40 bg-[#EF4444]/10 p-2 text-xs text-[#EF4444]">
                {errMsg}
              </p>
            )}
            <select
              value={customerId || customersRes.data?.[0]?.id || ""}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
            >
              {(customersRes.data || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Project / Quote Title *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Site Location"
                value={siteLocation}
                onChange={(e) => setSiteLocation(e.target.value)}
                className="rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
              >
                {["signage", "acp", "cnc_jali", "led_branding", "interiors", "printing", "fabrication"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2 border border-adx-border bg-adx-card p-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-adx-gold">
                  BOQ Line Items ({lines.length})
                </span>
                <button
                  type="button"
                  onClick={addLine}
                  className="rounded-[2px] border border-adx-border px-2 py-0.5 font-mono text-[10px] text-adx-gold hover:border-adx-gold"
                >
                  + Add Line
                </button>
              </div>
              {lines.map((ln, idx) => (
                <div key={idx} className="space-y-1.5 border-t border-adx-border pt-2 first:border-t-0 first:pt-0">
                  <div className="flex items-center gap-1.5">
                    <input
                      required
                      placeholder={`BOQ Item #${idx + 1} Description`}
                      value={ln.description}
                      onChange={(e) => updateLine(idx, { description: e.target.value })}
                      className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-2.5 py-1.5 text-xs text-adx-primary"
                    />
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLine(idx)}
                        className="rounded-[2px] border border-adx-border px-1.5 py-1 font-mono text-[10px] text-[#FCA5A5]"
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    <input type="number" step="0.01" value={ln.lengthVal} onChange={(e) => updateLine(idx, { lengthVal: e.target.value })} placeholder="L" title="Length" className="rounded-[3px] border border-adx-border bg-adx-bg px-2 py-1 font-mono text-[11px] text-adx-primary" />
                    <input type="number" step="0.01" value={ln.widthVal} onChange={(e) => updateLine(idx, { widthVal: e.target.value })} placeholder="W" title="Width" className="rounded-[3px] border border-adx-border bg-adx-bg px-2 py-1 font-mono text-[11px] text-adx-primary" />
                    <input type="number" step="0.01" value={ln.qty} onChange={(e) => updateLine(idx, { qty: e.target.value })} placeholder="Qty" title="Quantity" className="rounded-[3px] border border-adx-border bg-adx-bg px-2 py-1 font-mono text-[11px] text-adx-primary" />
                    <input type="number" step="0.01" value={ln.matRate} onChange={(e) => updateLine(idx, { matRate: e.target.value })} placeholder="Mat" title="Material Rate" className="rounded-[3px] border border-adx-border bg-adx-bg px-2 py-1 font-mono text-[11px] text-adx-primary" />
                    <input type="number" step="0.01" value={ln.labRate} onChange={(e) => updateLine(idx, { labRate: e.target.value })} placeholder="Lab" title="Labour Rate" className="rounded-[3px] border border-adx-border bg-adx-bg px-2 py-1 font-mono text-[11px] text-adx-primary" />
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="0.1" value={marginPct} onChange={(e) => setMarginPct(e.target.value)} title="Margin %" placeholder="Margin %" className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-1.5 font-mono text-xs text-adx-primary" />
              <input type="number" step="0.1" value={gstPct} onChange={(e) => setGstPct(e.target.value)} title="GST %" placeholder="GST %" className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-1.5 font-mono text-xs text-adx-primary" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={taxMode}
                onChange={(e) => setTaxMode(e.target.value as "intra_state" | "inter_state")}
                className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-1.5 font-mono text-[11px] text-adx-primary"
              >
                <option value="intra_state">Intra-State (CGST + SGST)</option>
                <option value="inter_state">Inter-State (IGST)</option>
              </select>
              <label className="flex items-center gap-2 rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-1.5 text-[11px] text-adx-primary">
                <input
                  type="checkbox"
                  checked={isTaxInclusive}
                  onChange={(e) => setIsTaxInclusive(e.target.checked)}
                />
                <span>GST Inclusive</span>
              </label>
            </div>
            <p className="font-mono text-[11px] text-adx-secondary">
              Preview BOQ Area: {estArea} sqft · Line Subtotal: INR {estSubtotal}
            </p>
            <button
              type="submit"
              className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-[3px] bg-adx-gold font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D0D0D]"
            >
              <Plus className="h-3.5 w-3.5" /> Compute &amp; Save Quotation
            </button>
          </form>

          <div className="lg:col-span-8">
            {portalShareUrl && (
              <div className="border-b border-adx-border bg-emerald-950/25 px-4 py-2.5 font-mono text-[11px] text-emerald-200">
                Client Portal Link Copied (14d):{" "}
                <a href={portalShareUrl} target="_blank" rel="noreferrer" className="underline text-adx-gold">
                  {portalShareUrl}
                </a>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-adx-border bg-adx-muted font-mono text-[10px] uppercase text-adx-secondary">
                  <tr>
                    <th className="px-4 py-2.5">Code</th>
                    <th className="px-4 py-2.5">Scope</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Grand Total (Incl GST)</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-adx-border">
                  {(quotesRes.data || []).map((q) => (
                    <tr key={q.id}>
                      <td className="px-4 py-2.5 font-mono text-adx-gold">
                        {q.code} R{q.revision_number}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-adx-primary">{q.project_title}</div>
                        <div className="text-[11px] text-adx-secondary">{q.site_location}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge
                          status={q.status === "approved" || q.status === "accepted" ? "approved" : q.status === "rejected" ? "rejected" : "pending"}
                          label={q.status}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-adx-primary">
                        <div>INR {Number(q.grand_total).toLocaleString("en-IN")}</div>
                        <div className="text-[10px] text-adx-secondary">
                          {q.tax_mode === "inter_state"
                            ? `IGST ₹${q.igst_amount ?? q.gst_amount}`
                            : `CGST ₹${q.cgst_amount ?? "0"} + SGST ₹${q.sgst_amount ?? "0"}`}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {(q.status === "draft" || q.status === "revised") && (
                            <button
                              type="button"
                              onClick={() => void runAction(q.id, "submit-approval")}
                              className="rounded-[2px] border border-adx-gold/50 px-2 py-0.5 font-mono text-[10px] text-adx-gold"
                            >
                              Submit
                            </button>
                          )}
                          {q.status === "pending_approval" && (
                            <button
                              type="button"
                              onClick={() => void runAction(q.id, "approve")}
                              className="rounded-[2px] border border-[#10B981]/50 px-2 py-0.5 font-mono text-[10px] text-[#10B981]"
                            >
                              Approve
                            </button>
                          )}
                          {q.status === "approved" && (
                            <button
                              type="button"
                              onClick={() => void runAction(q.id, "accept")}
                              className="rounded-[2px] border border-[#3B82F6]/50 px-2 py-0.5 font-mono text-[10px] text-[#3B82F6]"
                            >
                              Accept
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void runAction(q.id, "revise")}
                            className="rounded-[2px] border border-adx-border px-2 py-0.5 font-mono text-[10px] text-adx-secondary hover:border-adx-gold hover:text-adx-gold"
                          >
                            Revise
                          </button>
                          <a
                            href={`/api/os/commercial/quotations/${q.id}/pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-[2px] border border-adx-border bg-adx-muted px-2 py-0.5 font-mono text-[10px] text-adx-primary hover:border-adx-gold"
                          >
                            <FileDown className="h-3 w-3" /> PDF
                          </a>
                          <button
                            type="button"
                            onClick={() => void sharePortalLink(q)}
                            className="inline-flex items-center gap-1 rounded-[2px] border border-adx-gold/50 px-2 py-0.5 font-mono text-[10px] text-adx-gold hover:bg-adx-gold/15"
                          >
                            <Share2 className="h-3 w-3" /> Portal
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {ratesRes.data && ratesRes.data.length > 0 && (
              <div className="border-t border-adx-border p-4">
                <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                  Standard ADG Rate Library ({ratesRes.data.length} active cards)
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ratesRes.data.slice(0, 6).map((rt) => (
                    <div key={rt.id} className="border border-adx-border bg-adx-bg px-3 py-2 text-xs">
                      <span className="font-mono text-adx-gold">{rt.code}</span> ·{" "}
                      <span className="text-adx-primary">{rt.name}</span>
                      <div className="mt-0.5 font-mono text-[11px] text-adx-secondary">
                        Mat: INR {rt.material_rate}/{rt.unit} · Lab: INR {rt.labour_rate}/{rt.unit}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
