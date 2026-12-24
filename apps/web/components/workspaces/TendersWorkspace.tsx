"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Lock, Plus } from "lucide-react";
import { DEMO_TENDER_RECORDS, type DemoTenderRecord } from "@/lib/demo-data";
import { getModuleById } from "@/lib/modules";
import { osApiFetch } from "@/lib/os-client";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import {
  useWorkspace,
  type InspectorRecord,
} from "@/components/shell/WorkspaceContext";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { FilterToolbar } from "@/components/ui/FilterToolbar";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { ProgressIndicator } from "@/components/ui/ProgressIndicator";
import { DemoNotice } from "@/components/ui/StateView";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { OperationalStatus } from "@/lib/statuses";

interface LiveTender {
  id: string;
  code: string;
  tender_number: string;
  authority_name: string;
  title: string;
  emd_amount: string;
  estimated_value: string;
  submission_deadline: string | null;
  status: string;
}

function mapTenderStatus(s: string): OperationalStatus {
  if (s === "awarded") return "approved";
  if (s === "submitted" || s === "compliance_review") return "in-progress";
  if (s === "lost" || s === "cancelled") return "rejected";
  return "pending";
}

function toTenderInspector(t: DemoTenderRecord): InspectorRecord {
  return {
    id: t.id,
    code: t.code,
    title: t.title,
    subtitle: `${t.authority} · Cutoff: ${t.submissionWindow}`,
    moduleId: "government-tenders",
    status: t.status,
    isDemo: true,
    sections: [
      {
        heading: "Bid Compliance Summary (Demo)",
        fields: [
          { label: "Tender Ref", value: t.code, mono: true },
          { label: "Authority", value: t.authority },
          { label: "Submission Window", value: t.submissionWindow, mono: true },
          { label: "Compliance Score", value: `${t.compliancePct}%`, mono: true },
        ],
      },
    ],
    notes: t.checklistSummary,
  };
}

export function TendersWorkspace() {
  const mod = getModuleById("government-tenders");
  const {
    viewState,
    setViewState,
    openInspector,
    inspectorRecord,
    inspectParam,
  } = useWorkspace();

  const tenderRes = useLiveResource<LiveTender[]>("tenders");

  const [tenderNumber, setTenderNumber] = useState("");
  const [authority, setAuthority] = useState("");
  const [title, setTitle] = useState("");
  const [emd, setEmd] = useState("25000");
  const [estValue, setEstValue] = useState("1500000");
  const [deadline, setDeadline] = useState("");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    if (!inspectParam) return;
    const match = DEMO_TENDER_RECORDS.find((t) => t.code === inspectParam);
    if (match) openInspector(toTenderInspector(match));
  }, [inspectParam, openInspector]);

  const createTender = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const res = await osApiFetch("tenders", {
      method: "POST",
      body: JSON.stringify({
        tender_number: tenderNumber,
        authority_name: authority,
        title,
        emd_amount: Number(emd || 0),
        estimated_value: Number(estValue || 0),
        submission_deadline: deadline || null,
      }),
    });
    if (!res.ok) {
      setErrMsg("Unable to register tender (requires government_tenders.bid.create).");
      return;
    }
    setTenderNumber("");
    setAuthority("");
    setTitle("");
    await tenderRes.reload();
  };

  const submitBid = async (id: string) => {
    setErrMsg(null);
    const res = await osApiFetch(`tenders/${id}/submit`, { method: "POST" });
    if (!res.ok) {
      setErrMsg("Bid submission denied (requires government_tenders.bid.submit permission).");
      return;
    }
    await tenderRes.reload();
  };

  const filteredDemo = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DEMO_TENDER_RECORDS.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.code.toLowerCase().includes(q) ||
        t.authority.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q)
      );
    });
  }, [query, statusFilter]);

  const columns: readonly DataTableColumn<DemoTenderRecord>[] = useMemo(
    () => [
      {
        key: "code",
        header: "Bid Ref",
        sortable: true,
        sortValue: (r) => r.code,
        render: (r) => <span className="font-mono text-xs font-semibold text-adx-gold">{r.code}</span>,
      },
      {
        key: "title",
        header: "Tender & Authority",
        sortable: true,
        sortValue: (r) => r.title,
        render: (r) => (
          <div>
            <p className="font-medium text-adx-primary">{r.title}</p>
            <p className="text-[11px] text-adx-secondary">{r.authority}</p>
          </div>
        ),
      },
      {
        key: "compliance",
        header: "Compliance",
        render: (r) => <ProgressIndicator value={r.compliancePct} label="" size="sm" />,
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

  const isLive = !tenderRes.authRequired && tenderRes.data !== null;

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div
          className="absolute inset-y-0 left-0 w-[3px]"
          style={{ backgroundColor: mod.color }}
          aria-hidden="true"
        />
        <ModuleBadge moduleId="government-tenders" />
        <h2 className="mt-1.5 text-lg font-bold tracking-tight text-adx-primary sm:text-xl">
          Government Tenders &amp; Bid Compliance Desk
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          EMD tracking, authority portal deadlines, compliance dossiers, and permission-locked bid submission gate.
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={tenderRes.authRequired}
        error={tenderRes.error}
        loading={tenderRes.loading}
        onReload={() => void tenderRes.reload()}
        moduleLabel="Government Tenders"
      />

      {isLive ? (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <form
            onSubmit={createTender}
            className="space-y-3 border-b border-adx-border bg-adx-bg p-5 lg:col-span-4 lg:border-b-0 lg:border-r"
          >
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
              Register Government Bid
            </p>
            <input
              value={tenderNumber}
              onChange={(e) => setTenderNumber(e.target.value)}
              required
              placeholder="NIT / GeM Reference #"
              className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 font-mono text-xs text-adx-primary"
            />
            <input
              value={authority}
              onChange={(e) => setAuthority(e.target.value)}
              required
              placeholder="Authority / PSU (e.g. WBSEDCL, PWD)"
              className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
            />
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={3}
              placeholder="Tender Scope Title"
              className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min="0"
                value={emd}
                onChange={(e) => setEmd(e.target.value)}
                placeholder="EMD ₹"
                className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 font-mono text-xs text-adx-primary"
              />
              <input
                type="number"
                min="0"
                value={estValue}
                onChange={(e) => setEstValue(e.target.value)}
                placeholder="Est Value ₹"
                className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 font-mono text-xs text-adx-primary"
              />
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 text-xs text-adx-primary"
              />
            </div>
            {errMsg && <p className="text-xs text-[#EF4444]">{errMsg}</p>}
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-[3px] bg-adx-gold px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-black"
            >
              <Plus className="h-3.5 w-3.5" /> Add Tender Dossier
            </button>
          </form>

          <div className="lg:col-span-8">
            <div className="border-b border-adx-border px-5 py-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                Active Tender Register ({(tenderRes.data ?? []).length})
              </p>
            </div>
            <div className="divide-y divide-adx-border">
              {(tenderRes.data ?? []).map((t) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div>
                    <p className="font-mono text-xs font-semibold text-adx-gold">
                      {t.code} · {t.tender_number}
                    </p>
                    <p className="text-sm font-medium text-adx-primary">{t.title}</p>
                    <p className="text-[11px] text-adx-secondary">
                      {t.authority_name} · EMD ₹{t.emd_amount} · Est ₹{t.estimated_value}
                      {t.submission_deadline ? ` · Cutoff ${t.submission_deadline}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={mapTenderStatus(t.status)} label={t.status} />
                    {t.status !== "submitted" && t.status !== "awarded" && (
                      <button
                        type="button"
                        onClick={() => void submitBid(t.id)}
                        className="inline-flex items-center gap-1 rounded-[2px] border border-adx-gold/50 px-2.5 py-1 font-mono text-[10px] uppercase text-adx-gold"
                      >
                        <Lock className="h-3 w-3" /> Lock &amp; Submit Bid
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {(tenderRes.data ?? []).length === 0 && (
                <p className="px-5 py-6 text-xs text-adx-secondary">No tenders registered yet.</p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          <DemoNotice />
          <FilterToolbar
            searchQuery={query}
            onSearchChange={setQuery}
            searchPlaceholder="Filter tender ref, authority, or title..."
            options={[
              { value: "all", label: "All" },
              { value: "in-progress", label: "In Progress" },
              { value: "pending", label: "Pending" },
            ]}
            activeFilter={statusFilter}
            onFilterChange={setStatusFilter}
          />
          <DataTable
            rows={filteredDemo}
            columns={columns}
            getRowId={(r) => r.id}
            selectedRowId={inspectorRecord?.id ?? null}
            onRowClick={(r) => openInspector(toTenderInspector(r))}
            viewState={viewState}
            onRecoverError={() => setViewState("demo")}
          />
        </>
      )}
    </div>
  );
}
