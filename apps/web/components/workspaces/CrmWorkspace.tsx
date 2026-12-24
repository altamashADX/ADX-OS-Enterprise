"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowUpRight, MessageSquare, Plus } from "lucide-react";
import { LiveEnquiriesPanel } from "./LiveEnquiriesPanel";
import { DEMO_CRM_RECORDS, type DemoCrmRecord } from "@/lib/demo-data";
import { osApiFetch } from "@/lib/os-client";
import {
  LiveConnectionBanner,
  useLiveResource,
} from "@/lib/use-live-resource";
import {
  useWorkspace,
  type InspectorRecord,
} from "@/components/shell/WorkspaceContext";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { FilterToolbar, type FilterOption } from "@/components/ui/FilterToolbar";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { DemoNotice, StateView } from "@/components/ui/StateView";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface LiveCustomer {
  id: string;
  code: string;
  name: string;
  customer_type: string;
  industry_sector: string;
  gstin: string | null;
  city: string | null;
  status: string;
  notes: string | null;
}

interface LiveOpportunity {
  id: string;
  code: string;
  customer_id: string;
  title: string;
  pillar: string;
  stage: string;
  probability_pct: number;
  estimated_value: string;
  expected_close_date: string | null;
}

interface LiveActivity {
  id: string;
  activity_type: string;
  subject: string;
  summary: string;
  outcome: string | null;
  created_at: string;
}

function toCrmInspector(record: DemoCrmRecord): InspectorRecord {
  return {
    id: record.id,
    code: record.code,
    title: record.accountName,
    subtitle: `${record.recordType} · ${record.sector}`,
    moduleId: "crm",
    status: record.status,
    isDemo: true,
    sections: [
      {
        heading: "Account & Contact (Demo)",
        fields: [
          { label: "Reference", value: record.code, mono: true },
          { label: "Contact", value: record.contactName },
          { label: "Role", value: record.contactRole },
          { label: "Channel", value: record.channel },
          { label: "Last Activity", value: record.lastTouch, mono: true },
        ],
      },
    ],
    notes: [record.briefSummary],
  };
}

export function CrmWorkspace() {
  const { viewState, setViewState, openInspector } = useWorkspace();

  const customersRes = useLiveResource<LiveCustomer[]>("crm/customers");
  const oppsRes = useLiveResource<LiveOpportunity[]>("crm/opportunities");
  const actsRes = useLiveResource<LiveActivity[]>("crm/activities");

  const [tab, setTab] = useState<"customers" | "opportunities" | "activities">("customers");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const [custName, setCustName] = useState("");
  const [custSector, setCustSector] = useState("Retail & Commercial");
  const [custCity, setCustCity] = useState("Kolkata");
  const [custGstin, setCustGstin] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [waCustomerId, setWaCustomerId] = useState("");
  const [waPhone, setWaPhone] = useState("");
  const [waMsg, setWaMsg] = useState("");
  const [waStatus, setWaStatus] = useState<string | null>(null);

  const [oppTitle, setOppTitle] = useState("");
  const [oppCustId, setOppCustId] = useState("");
  const [oppVal, setOppVal] = useState("150000");

  const [actSubject, setActSubject] = useState("");
  const [actSummary, setActSummary] = useState("");

  const isLive = !customersRes.authRequired;

  const filteredDemo = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DEMO_CRM_RECORDS.filter(
      (r) =>
        !q ||
        r.code.toLowerCase().includes(q) ||
        r.accountName.toLowerCase().includes(q) ||
        r.contactName.toLowerCase().includes(q),
    );
  }, [query]);

  const activeDemo = useMemo(
    () =>
      filteredDemo.find((r) => r.id === selectedId) ?? filteredDemo[0] ?? null,
    [filteredDemo, selectedId],
  );

  const handleCreateCustomer = async (e: FormEvent) => {
    e.preventDefault();
    setActionErr(null);
    const res = await osApiFetch("crm/customers", {
      method: "POST",
      body: JSON.stringify({
        name: custName,
        industry_sector: custSector,
        city: custCity,
        gstin: custGstin || null,
        primary_contact: contactName
          ? { full_name: contactName, phone: contactPhone || null, is_primary: true }
          : null,
      }),
    });
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { detail?: string };
      setActionErr(b.detail || "Failed to create customer account.");
      return;
    }
    setCustName("");
    setCustGstin("");
    setContactName("");
    setContactPhone("");
    await customersRes.reload();
  };

  const handleCreateOpp = async (e: FormEvent) => {
    e.preventDefault();
    setActionErr(null);
    const cid = oppCustId || customersRes.data?.[0]?.id;
    if (!cid) {
      setActionErr("Create or select a customer first.");
      return;
    }
    const res = await osApiFetch("crm/opportunities", {
      method: "POST",
      body: JSON.stringify({
        customer_id: cid,
        title: oppTitle,
        estimated_value: Number(oppVal || 0),
        stage: "qualification",
      }),
    });
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { detail?: string };
      setActionErr(b.detail || "Failed to create sales opportunity.");
      return;
    }
    setOppTitle("");
    await oppsRes.reload();
  };

  const handleUpdateOppStage = async (id: string, stage: string) => {
    let lostReason: string | undefined;
    if (stage === "lost") {
      lostReason = window.prompt("Lost reason (required):") || "Budget / Competitor";
    }
    await osApiFetch(`crm/opportunities/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ stage, lost_reason: lostReason }),
    });
    await oppsRes.reload();
  };

  const handleLogActivity = async (e: FormEvent) => {
    e.preventDefault();
    const res = await osApiFetch("crm/activities", {
      method: "POST",
      body: JSON.stringify({
        customer_id: customersRes.data?.[0]?.id ?? null,
        activity_type: "call",
        subject: actSubject,
        summary: actSummary,
      }),
    });
    if (res.ok) {
      setActSubject("");
      setActSummary("");
      await actsRes.reload();
    }
  };

  const sendWhatsAppUpdate = async (e: FormEvent) => {
    e.preventDefault();
    setActionErr(null);
    setWaStatus(null);
    const targetCid = waCustomerId || customersRes.data?.[0]?.id;
    if (!targetCid) {
      setActionErr("Select a customer account first.");
      return;
    }
    const res = await osApiFetch(`crm/customers/${targetCid}/whatsapp`, {
      method: "POST",
      body: JSON.stringify({
        phone: waPhone.trim() || null,
        message: waMsg.trim(),
      }),
    });
    const d = (await res.json().catch(() => ({}))) as { detail?: string; status?: string };
    if (!res.ok) {
      setActionErr(d.detail || "Unable to send/log WhatsApp update.");
      return;
    }
    setWaMsg("");
    setWaStatus(`WhatsApp activity logged (${d.status ?? "ok"}).`);
    await actsRes.reload();
  };

  const demoColumns: readonly DataTableColumn<DemoCrmRecord>[] = useMemo(
    () => [
      {
        key: "code",
        header: "Ref",
        render: (r) => (
          <span className="font-mono text-xs font-semibold text-adx-gold">
            {r.code}
          </span>
        ),
      },
      {
        key: "account",
        header: "Account / Lead (DEMO)",
        render: (r) => (
          <div>
            <span className="font-medium text-adx-primary">{r.accountName}</span>
            <p className="text-[11px] text-adx-secondary">{r.sector}</p>
          </div>
        ),
      },
      {
        key: "status",
        header: "Status",
        align: "right",
        render: (r) => <StatusBadge status={r.status} />,
      },
    ],
    [],
  );

  const tabOptions: readonly FilterOption[] = [
    { value: "customers", label: "Customers", count: customersRes.data?.length ?? 0 },
    { value: "opportunities", label: "Sales Pipeline", count: oppsRes.data?.length ?? 0 },
    { value: "activities", label: "Call & Meeting Log", count: actsRes.data?.length ?? 0 },
  ];

  return (
    <div className="w-full">
      <LiveEnquiriesPanel />

      <LiveConnectionBanner
        authRequired={customersRes.authRequired}
        error={customersRes.error || oppsRes.error}
        loading={customersRes.loading}
        onReload={() => {
          void customersRes.reload();
          void oppsRes.reload();
          void actsRes.reload();
        }}
        moduleLabel="CRM & Sales Pipeline"
      />

      {!isLive ? (
        <>
          <DemoNotice />
          <div className="grid grid-cols-1 divide-y divide-adx-border lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            <section className="bg-adx-card lg:col-span-7">
              <div className="border-b border-adx-border px-4 py-3 sm:px-6">
                <ModuleBadge moduleId="crm" />
                <h2 className="mt-1.5 text-base font-bold text-adx-primary">
                  CRM Directory &amp; Pipeline (Demo Preview)
                </h2>
              </div>
              <FilterToolbar
                searchQuery={query}
                onSearchChange={setQuery}
                searchPlaceholder="Filter accounts..."
              />
              <DataTable
                rows={filteredDemo}
                columns={demoColumns}
                getRowId={(r) => r.id}
                selectedRowId={activeDemo?.id}
                onRowClick={(r) => setSelectedId(r.id)}
                viewState={viewState}
                onResetFilters={() => setQuery("")}
                onRecoverError={() => setViewState("demo")}
              />
            </section>
            <aside className="bg-adx-bg p-5 lg:col-span-5">
              {activeDemo ? (
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-adx-gold">{activeDemo.code}</span>
                    <button
                      type="button"
                      onClick={() => openInspector(toCrmInspector(activeDemo))}
                      className="inline-flex items-center gap-1 rounded-[3px] border border-adx-gold/40 px-2.5 py-1 font-mono text-[10px] text-adx-gold"
                    >
                      Inspector <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-adx-primary">{activeDemo.accountName}</h3>
                  <p className="mt-2 text-xs text-adx-secondary">{activeDemo.briefSummary}</p>
                </div>
              ) : (
                <StateView variant="empty" />
              )}
            </aside>
          </div>
        </>
      ) : (
        <div className="divide-y divide-adx-border bg-adx-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-adx-border px-4 py-3 sm:px-6">
            <div>
              <ModuleBadge moduleId="crm" />
              <h2 className="mt-1 text-lg font-bold text-adx-primary">
                CRM Accounts, Sales Pipeline &amp; Interactions
              </h2>
            </div>
            <div className="flex gap-1.5">
              {tabOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTab(opt.value as typeof tab)}
                  className={`rounded-[3px] border px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider ${
                    tab === opt.value
                      ? "border-adx-gold bg-adx-gold font-semibold text-[#0D0D0D]"
                      : "border-adx-border bg-adx-muted text-adx-secondary"
                  }`}
                >
                  {opt.label} ({opt.count})
                </button>
              ))}
            </div>
          </div>

          {actionErr && (
            <div className="bg-[#EF4444]/10 px-6 py-2 font-mono text-xs text-[#EF4444]">
              {actionErr}
            </div>
          )}

          {tab === "customers" && (
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <form
                onSubmit={handleCreateCustomer}
                className="space-y-3 border-b border-adx-border bg-adx-bg p-5 lg:col-span-4 lg:border-b-0 lg:border-r"
              >
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
                  + Register Customer Account
                </p>
                <input
                  required
                  placeholder="Account / Company Name *"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Sector"
                    value={custSector}
                    onChange={(e) => setCustSector(e.target.value)}
                    className="rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
                  />
                  <input
                    placeholder="City"
                    value={custCity}
                    onChange={(e) => setCustCity(e.target.value)}
                    className="rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
                  />
                </div>
                <input
                  placeholder="GSTIN (optional)"
                  value={custGstin}
                  onChange={(e) => setCustGstin(e.target.value)}
                  className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 font-mono text-xs text-adx-primary"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Primary Contact"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
                  />
                  <input
                    placeholder="Contact Phone"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-[3px] bg-adx-gold font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D0D0D]"
                >
                  <Plus className="h-3.5 w-3.5" /> Create Customer
                </button>
              </form>

              <div className="overflow-x-auto lg:col-span-8">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-adx-border bg-adx-muted font-mono text-[10px] uppercase text-adx-secondary">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Customer</th>
                      <th className="px-4 py-2.5">Sector / City</th>
                      <th className="px-4 py-2.5">GSTIN</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-adx-border">
                    {(customersRes.data || []).map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-2.5 font-mono text-adx-gold">{c.code}</td>
                        <td className="px-4 py-2.5 font-medium text-adx-primary">{c.name}</td>
                        <td className="px-4 py-2.5 text-adx-secondary">
                          {c.industry_sector} {c.city ? `· ${c.city}` : ""}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-adx-secondary">{c.gstin || "—"}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status="approved" label={c.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <form
                  onSubmit={sendWhatsAppUpdate}
                  className="flex flex-wrap items-center gap-2 border-t border-adx-border bg-adx-bg/70 p-4"
                >
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-adx-gold">
                    <MessageSquare className="h-3.5 w-3.5" /> WhatsApp Update
                  </span>
                  <select
                    value={waCustomerId || customersRes.data?.[0]?.id || ""}
                    onChange={(e) => setWaCustomerId(e.target.value)}
                    className="rounded border border-adx-border bg-adx-card px-2 py-1.5 text-xs text-adx-primary"
                  >
                    {(customersRes.data || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder="+91 Phone"
                    className="w-32 rounded border border-adx-border bg-adx-card px-2 py-1.5 text-xs text-adx-primary"
                  />
                  <input
                    required
                    value={waMsg}
                    onChange={(e) => setWaMsg(e.target.value)}
                    placeholder="Order milestone / quote update..."
                    className="min-w-[200px] flex-1 rounded border border-adx-border bg-adx-card px-2.5 py-1.5 text-xs text-adx-primary"
                  />
                  <button
                    type="submit"
                    className="rounded border border-adx-gold/60 bg-adx-gold/15 px-3 py-1.5 font-mono text-[10px] uppercase text-adx-gold hover:bg-adx-gold/25"
                  >
                    Send / Log
                  </button>
                  {waStatus && (
                    <span className="w-full font-mono text-[10px] text-emerald-300">{waStatus}</span>
                  )}
                </form>
              </div>
            </div>
          )}

          {tab === "opportunities" && (
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <form
                onSubmit={handleCreateOpp}
                className="space-y-3 border-b border-adx-border bg-adx-bg p-5 lg:col-span-4 lg:border-b-0 lg:border-r"
              >
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
                  + New Sales Opportunity
                </p>
                <select
                  value={oppCustId || customersRes.data?.[0]?.id || ""}
                  onChange={(e) => setOppCustId(e.target.value)}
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
                  placeholder="Opportunity Title *"
                  value={oppTitle}
                  onChange={(e) => setOppTitle(e.target.value)}
                  className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="Estimated Value (INR)"
                  value={oppVal}
                  onChange={(e) => setOppVal(e.target.value)}
                  className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 font-mono text-xs text-adx-primary"
                />
                <button
                  type="submit"
                  className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-[3px] bg-adx-gold font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D0D0D]"
                >
                  Create Opportunity
                </button>
              </form>

              <div className="overflow-x-auto lg:col-span-8">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-adx-border bg-adx-muted font-mono text-[10px] uppercase text-adx-secondary">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Opportunity</th>
                      <th className="px-4 py-2.5 text-right">Est. Value</th>
                      <th className="px-4 py-2.5">Stage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-adx-border">
                    {(oppsRes.data || []).map((o) => (
                      <tr key={o.id}>
                        <td className="px-4 py-2.5 font-mono text-adx-gold">{o.code}</td>
                        <td className="px-4 py-2.5 text-adx-primary">{o.title}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-adx-primary">
                          INR {Number(o.estimated_value).toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-2.5">
                          <select
                            value={o.stage}
                            onChange={(e) => void handleUpdateOppStage(o.id, e.target.value)}
                            className="rounded-[2px] border border-adx-border bg-adx-bg px-2 py-1 font-mono text-[11px] text-adx-primary"
                          >
                            {["qualification", "site_survey", "estimation", "proposal_sent", "negotiation", "won", "lost"].map(
                              (st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ),
                            )}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "activities" && (
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <form
                onSubmit={handleLogActivity}
                className="space-y-3 border-b border-adx-border bg-adx-bg p-5 lg:col-span-4 lg:border-b-0 lg:border-r"
              >
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
                  + Log Call / Site Meeting
                </p>
                <input
                  required
                  placeholder="Subject *"
                  value={actSubject}
                  onChange={(e) => setActSubject(e.target.value)}
                  className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
                />
                <textarea
                  required
                  rows={3}
                  placeholder="Call notes / outcome *"
                  value={actSummary}
                  onChange={(e) => setActSummary(e.target.value)}
                  className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
                />
                <button
                  type="submit"
                  className="inline-flex h-8 w-full items-center justify-center rounded-[3px] bg-adx-gold font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D0D0D]"
                >
                  Save Interaction
                </button>
              </form>
              <div className="divide-y divide-adx-border lg:col-span-8">
                {(actsRes.data || []).map((a) => (
                  <div key={a.id} className="px-5 py-3">
                    <div className="flex items-center justify-between font-mono text-[10px] text-adx-gold">
                      <span>{a.activity_type.toUpperCase()}</span>
                      <span className="text-adx-secondary">
                        {new Date(a.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-adx-primary">{a.subject}</p>
                    <p className="mt-0.5 text-xs text-adx-secondary">{a.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
