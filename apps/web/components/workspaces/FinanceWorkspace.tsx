"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { FileCode2, FileDown, Plus } from "lucide-react";
import {
  DEMO_INVOICES,
  type DemoInvoiceRecord,
} from "@/lib/demo-data";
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
import { DemoNotice } from "@/components/ui/StateView";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { OperationalStatus } from "@/lib/statuses";

interface LiveFinanceRecord {
  id: string;
  code: string;
  record_type: string;
  tally_voucher_ref: string | null;
  issue_date: string;
  due_date: string | null;
  total_amount: string;
  paid_amount: string;
  status: string;
  milestone_label: string | null;
}

interface LiveAgeing {
  accounting_authority_notice: string;
  receivables_ageing: Record<string, string>;
  payables_ageing: Record<string, string>;
}

function mapFinStatus(s: string): OperationalStatus {
  if (s === "paid") return "approved";
  if (s === "partial" || s === "issued") return "in-progress";
  if (s === "overdue") return "overdue";
  if (s === "void") return "rejected";
  return "draft";
}

function toInvoiceInspector(inv: DemoInvoiceRecord): InspectorRecord {
  return {
    id: inv.id,
    code: inv.code,
    title: `${inv.account} · Invoice Slot`,
    subtitle: `Project Ref: ${inv.projectRef} · Aging: ${inv.agingBucket}`,
    moduleId: "finance",
    status: inv.status,
    isDemo: true,
    targetHref: "/os/projects",
    targetLabel: `Inspect ${inv.projectRef}`,
    sections: [
      {
        heading: "Ledger Record (Demo)",
        fields: [
          { label: "Invoice #", value: inv.code, mono: true },
          { label: "Account", value: inv.account },
          { label: "Project Ref", value: inv.projectRef, mono: true },
          { label: "Issue Date", value: inv.issueDate, mono: true },
          { label: "Due Date", value: inv.dueDate, mono: true },
          { label: "Aging Bucket", value: inv.agingBucket, mono: true },
          { label: "Billed Slot", value: inv.amountDisplay, mono: true },
          { label: "Balance Slot", value: inv.balanceDisplay, mono: true },
        ],
      },
    ],
    notes: inv.scheduleBreakdown.map(
      (s) => `${s.milestone}: ${s.allocation} (${s.due})`,
    ),
  };
}

export function FinanceWorkspace() {
  const mod = getModuleById("finance");
  const {
    viewState,
    setViewState,
    openInspector,
    inspectorRecord,
    inspectParam,
  } = useWorkspace();

  const recRes = useLiveResource<LiveFinanceRecord[]>("finance/records");
  const ageRes = useLiveResource<LiveAgeing>("finance/ageing");

  const [recordType, setRecordType] = useState<"invoice" | "proforma" | "advance" | "payable_bill" | "expense">("invoice");
  const [totalAmount, setTotalAmount] = useState("50000");
  const [milestoneLabel, setMilestoneLabel] = useState("50% Advance / Fabrication Billing");
  const [tallyRef, setTallyRef] = useState("");
  const [settleRef, setSettleRef] = useState("NEFT-ADV");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [agingFilter, setAgingFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!inspectParam) return;
    const match = DEMO_INVOICES.find((inv) => inv.code === inspectParam);
    if (match) openInspector(toInvoiceInspector(match));
  }, [inspectParam, openInspector]);

  const createRecord = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const todayIso = new Date().toISOString().slice(0, 10);
    const res = await osApiFetch("finance/records", {
      method: "POST",
      body: JSON.stringify({
        record_type: recordType,
        issue_date: todayIso,
        due_date: todayIso,
        total_amount: Number(totalAmount || 0),
        milestone_label: milestoneLabel,
        tally_voucher_ref: tallyRef || null,
      }),
    });
    if (!res.ok) {
      setErrMsg("Unable to create finance entry (requires finance.invoice.create).");
      return;
    }
    setTallyRef("");
    await Promise.all([recRes.reload(), ageRes.reload()]);
  };

  const issueRecord = async (id: string) => {
    setErrMsg(null);
    const res = await osApiFetch(`finance/records/${id}/issue`, { method: "POST" });
    if (!res.ok) {
      setErrMsg("Issue failed (requires finance.invoice.issue).");
      return;
    }
    await Promise.all([recRes.reload(), ageRes.reload()]);
  };

  const recordPayment = async (rec: LiveFinanceRecord) => {
    setErrMsg(null);
    const remaining = Math.max(0, Number(rec.total_amount) - Number(rec.paid_amount));
    if (remaining <= 0) return;
    const res = await osApiFetch(`finance/records/${rec.id}/record-payment`, {
      method: "POST",
      body: JSON.stringify({
        amount: remaining,
        reference: settleRef || "NEFT-SETTLE",
        mode: "NEFT/RTGS",
      }),
    });
    if (!res.ok) {
      setErrMsg("Settlement failed (requires finance.receivables.reconcile).");
      return;
    }
    await Promise.all([recRes.reload(), ageRes.reload()]);
  };

  const filteredDemo = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DEMO_INVOICES.filter((inv) => {
      if (agingFilter !== "all" && inv.agingBucket !== agingFilter) return false;
      if (!q) return true;
      return (
        inv.code.toLowerCase().includes(q) ||
        inv.account.toLowerCase().includes(q) ||
        inv.projectRef.toLowerCase().includes(q)
      );
    });
  }, [agingFilter, query]);

  const demoColumns: readonly DataTableColumn<DemoInvoiceRecord>[] = useMemo(
    () => [
      {
        key: "code",
        header: "Invoice #",
        sortable: true,
        sortValue: (r) => r.code,
        render: (r) => (
          <span className="font-mono text-xs font-semibold text-adx-gold">
            {r.code}
          </span>
        ),
      },
      {
        key: "account",
        header: "Account & Job Ref",
        sortable: true,
        sortValue: (r) => r.account,
        render: (r) => (
          <div>
            <p className="font-medium text-adx-primary">{r.account}</p>
            <p className="font-mono text-[10px] text-adx-secondary">
              {r.projectRef}
            </p>
          </div>
        ),
      },
      {
        key: "dates",
        header: "Due Window",
        render: (r) => (
          <span className="font-mono text-xs text-adx-secondary">
            {r.dueDate}
          </span>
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

  const isLive = !recRes.authRequired && recRes.data !== null;

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div
          className="absolute inset-y-0 left-0 w-[3px]"
          style={{ backgroundColor: mod.color }}
          aria-hidden="true"
        />
        <ModuleBadge moduleId="finance" />
        <h2 className="mt-1.5 text-lg font-bold tracking-tight text-adx-primary sm:text-xl">
          Operational Billing, Settlements &amp; Tally Prime Handoff
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          Track proforma, GST tax invoices, milestone receivables, supplier bills, ageing buckets, and export Tally Prime XML vouchers.
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={recRes.authRequired}
        error={recRes.error || ageRes.error}
        loading={recRes.loading || ageRes.loading}
        onReload={() => {
          void recRes.reload();
          void ageRes.reload();
        }}
        moduleLabel="Operational Finance"
      />

      {isLive ? (
        <div className="divide-y divide-adx-border">
          {ageRes.data && (
            <div className="grid grid-cols-1 gap-px bg-adx-border md:grid-cols-2">
              <div className="bg-adx-muted/40 px-5 py-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-adx-gold">
                  Receivables Ageing · {ageRes.data.accounting_authority_notice}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-4 font-mono text-xs text-adx-primary">
                  {Object.entries(ageRes.data.receivables_ageing).map(([b, v]) => (
                    <span key={b}>
                      {b}d: <strong>₹{v}</strong>
                    </span>
                  ))}
                </div>
              </div>
              <div className="bg-adx-muted/40 px-5 py-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                  Payables &amp; Vendor Bills Ageing
                </p>
                <div className="mt-1.5 flex flex-wrap gap-4 font-mono text-xs text-adx-primary">
                  {Object.entries(ageRes.data.payables_ageing).map(([b, v]) => (
                    <span key={b}>
                      {b}d: <strong>₹{v}</strong>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12">
            <form
              onSubmit={createRecord}
              className="space-y-3 border-b border-adx-border bg-adx-bg p-5 lg:col-span-4 lg:border-b-0 lg:border-r"
            >
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
                Create Operational Financial Entry
              </p>
              <select
                value={recordType}
                onChange={(e) =>
                  setRecordType(
                    e.target.value as "invoice" | "proforma" | "advance" | "payable_bill" | "expense",
                  )
                }
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-2 text-xs text-adx-primary"
              >
                <option value="invoice">Tax Invoice (Receivable)</option>
                <option value="proforma">Proforma Invoice</option>
                <option value="advance">Advance Receipt</option>
                <option value="payable_bill">Vendor Bill (Payable)</option>
                <option value="expense">Site / Workshop Expense</option>
              </select>
              <input
                type="number"
                min="1"
                step="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                required
                placeholder="Amount INR"
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 font-mono text-xs text-adx-primary"
              />
              <input
                value={milestoneLabel}
                onChange={(e) => setMilestoneLabel(e.target.value)}
                placeholder="Milestone / Narration"
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
              />
              <input
                value={tallyRef}
                onChange={(e) => setTallyRef(e.target.value)}
                placeholder="Tally Voucher Ref (Optional)"
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 font-mono text-xs text-adx-primary"
              />
              {errMsg && <p className="text-xs text-[#EF4444]">{errMsg}</p>}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-[3px] bg-adx-gold px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-black"
              >
                <Plus className="h-3.5 w-3.5" /> Record Draft Entry
              </button>
              <div className="pt-2">
                <label className="block font-mono text-[10px] uppercase text-adx-secondary">
                  Quick Settlement Reference
                </label>
                <input
                  value={settleRef}
                  onChange={(e) => setSettleRef(e.target.value)}
                  className="mt-1 w-full rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-1.5 font-mono text-xs text-adx-primary"
                />
              </div>
            </form>

            <div className="lg:col-span-8">
              <div className="border-b border-adx-border px-5 py-3">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                  Operational Ledger Register ({(recRes.data ?? []).length})
                </p>
              </div>
              <div className="divide-y divide-adx-border">
                {(recRes.data ?? []).map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                  >
                    <div>
                      <p className="font-mono text-xs font-semibold text-adx-gold">
                        {rec.code} · {rec.record_type.toUpperCase()}
                      </p>
                      <p className="text-xs text-adx-primary">
                        Total ₹{rec.total_amount} · Paid ₹{rec.paid_amount}
                        {rec.milestone_label ? ` · ${rec.milestone_label}` : ""}
                      </p>
                      <p className="font-mono text-[10px] text-adx-secondary">
                        Issued {rec.issue_date} {rec.tally_voucher_ref ? `· Tally: ${rec.tally_voucher_ref}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={mapFinStatus(rec.status)} label={rec.status} />
                      {rec.status === "draft" && (
                        <button
                          type="button"
                          onClick={() => void issueRecord(rec.id)}
                          className="rounded-[2px] border border-adx-gold/50 px-2 py-1 font-mono text-[10px] uppercase text-adx-gold"
                        >
                          Issue
                        </button>
                      )}
                      {rec.status !== "paid" && rec.status !== "void" && (
                        <button
                          type="button"
                          onClick={() => void recordPayment(rec)}
                          className="rounded-[2px] border border-[#16A34A]/50 px-2 py-1 font-mono text-[10px] uppercase text-[#4ADE80]"
                        >
                          Settle Full
                        </button>
                      )}
                      <a
                        href={`/api/os/finance/records/${rec.id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-[2px] border border-adx-gold/50 bg-adx-gold/10 px-2 py-1 font-mono text-[10px] uppercase text-adx-gold hover:bg-adx-gold/20"
                      >
                        <FileDown className="h-3 w-3" /> PDF
                      </a>
                      <a
                        href={`/api/os/finance/records/${rec.id}/tally-xml`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-[2px] border border-adx-border px-2 py-1 font-mono text-[10px] uppercase text-adx-secondary hover:border-adx-gold hover:text-adx-gold"
                      >
                        <FileCode2 className="h-3 w-3" /> Tally XML
                      </a>
                    </div>
                  </div>
                ))}
                {(recRes.data ?? []).length === 0 && (
                  <p className="px-5 py-6 text-xs text-adx-secondary">
                    No billing or payable entries recorded yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <DemoNotice />
          <FilterToolbar
            searchQuery={query}
            onSearchChange={setQuery}
            searchPlaceholder="Filter invoice #, account, or project..."
            options={[
              { value: "all", label: "All Buckets" },
              { value: "Current", label: "Current" },
              { value: "1-30d", label: "1-30d" },
              { value: "31-60d", label: "31-60d" },
              { value: "60d+", label: "60d+" },
            ]}
            activeFilter={agingFilter}
            onFilterChange={setAgingFilter}
          />
          <DataTable
            rows={filteredDemo}
            columns={demoColumns}
            getRowId={(r) => r.id}
            selectedRowId={inspectorRecord?.id ?? null}
            onRowClick={(r) => openInspector(toInvoiceInspector(r))}
            viewState={viewState}
            onRecoverError={() => setViewState("demo")}
          />
        </>
      )}
    </div>
  );
}
