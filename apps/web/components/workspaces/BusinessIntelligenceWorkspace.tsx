"use client";

import { Download } from "lucide-react";
import { getModuleById } from "@/lib/modules";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import { DemoNotice } from "@/components/ui/StateView";
import { ModuleBadge } from "@/components/ui/ModuleBadge";

interface BiAnalytics {
  sales_conversion_pct: number;
  quotation_conversion_pct: number;
  inventory_valuation: string;
  production_completion_pct: number;
  procurement_orders_fulfilled: number;
  opportunities_total: number;
  quotations_total: number;
}

interface OverviewPayload {
  kpis: {
    total_billed: string;
    monthly_billed: string;
    total_collected: string;
    outstanding_receivables: string;
    outstanding_payables: string;
    net_cashflow_position: string;
    quote_pipeline_value: string;
    active_projects: number;
    delayed_projects: number;
    pending_approvals: number;
    low_stock_alerts: number;
    open_tasks: number;
    new_enquiries: number;
  };
}

interface AgeingPayload {
  accounting_authority_notice: string;
  receivables_ageing: Record<string, string>;
  payables_ageing: Record<string, string>;
}

interface JobCostingRow {
  project_id: string;
  code: string;
  name: string;
  stage: string;
  progress_pct: number;
  quoted_amount: string;
  budget_amount: string;
  po_committed: string;
  total_committed_cost: string;
  budget_variance: string;
  invoiced_amount: string;
  collected_amount: string;
  projected_margin_pct: number;
}

export function BusinessIntelligenceWorkspace() {
  const mod = getModuleById("analytics");
  const biRes = useLiveResource<BiAnalytics>("bi/analytics");
  const ovRes = useLiveResource<OverviewPayload>("command-centre/overview");
  const ageRes = useLiveResource<AgeingPayload>("finance/ageing");
  const jobCostRes = useLiveResource<JobCostingRow[]>("bi/job-costing");

  const bi = biRes.data;
  const kpi = ovRes.data?.kpis;
  const age = ageRes.data;

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <div className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: mod.color }} />
        <div>
          <ModuleBadge moduleId="analytics" />
          <h2 className="mt-1.5 text-lg font-bold text-adx-primary">
            Enterprise Business Intelligence &amp; Telemetry
          </h2>
          <p className="mt-0.5 text-xs text-adx-secondary">
            Live funnel conversion, workshop throughput, inventory valuation, project health, and Tally-aligned operational ageing.
          </p>
        </div>
        {!biRes.authRequired && (
          <a
            href="/api/os/bi/export-csv"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[3px] border border-adx-gold/50 bg-adx-gold/10 px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-adx-gold hover:bg-adx-gold/20"
          >
            <Download className="h-3.5 w-3.5" /> Export Projects CSV
          </a>
        )}
      </section>

      <LiveConnectionBanner
        authRequired={biRes.authRequired}
        error={biRes.error || ovRes.error}
        loading={biRes.loading || ovRes.loading}
        onReload={() => {
          void biRes.reload();
          void ovRes.reload();
          void ageRes.reload();
          void jobCostRes.reload();
        }}
        moduleLabel="BI & Analytics"
      />

      {biRes.authRequired ? (
        <div className="p-4 sm:p-6">
          <DemoNotice message="Previewing Enterprise BI & Telemetry with DEMO metrics while signed out. Sign in at /os/login for live PostgreSQL analytics and CSV exports." />
          <div className="mt-3 grid grid-cols-2 gap-px border border-adx-border bg-adx-border sm:grid-cols-4">
            <div className="bg-adx-card p-5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">Sales Win Rate (DEMO)</p>
              <p className="mt-1 font-mono text-2xl font-bold text-adx-gold">34.8%</p>
            </div>
            <div className="bg-adx-card p-5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">Quote Conversion (DEMO)</p>
              <p className="mt-1 font-mono text-2xl font-bold text-adx-primary">41.2%</p>
            </div>
            <div className="bg-adx-card p-5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">Inventory Valuation (DEMO)</p>
              <p className="mt-1 font-mono text-2xl font-bold text-adx-primary">₹18,45,000</p>
            </div>
            <div className="bg-adx-card p-5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">Workshop Yield (DEMO)</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#10B981]">92.5%</p>
            </div>
          </div>
        </div>
      ) : bi && kpi && (
        <div className="divide-y divide-adx-border">
          <div className="grid grid-cols-2 gap-px bg-adx-border sm:grid-cols-4">
            <div className="bg-adx-card p-5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                Sales Win Rate
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-adx-gold">
                {bi.sales_conversion_pct}%
              </p>
              <p className="mt-0.5 text-[11px] text-adx-secondary">
                Across {bi.opportunities_total} opportunities
              </p>
            </div>
            <div className="bg-adx-card p-5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                Quotation Acceptance
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-adx-primary">
                {bi.quotation_conversion_pct}%
              </p>
              <p className="mt-0.5 text-[11px] text-adx-secondary">
                {bi.quotations_total} commercial quotes
              </p>
            </div>
            <div className="bg-adx-card p-5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                Inventory Valuation
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-adx-primary">
                ₹{bi.inventory_valuation}
              </p>
              <p className="mt-0.5 text-[11px] text-adx-secondary">
                {kpi.low_stock_alerts} SKUs at reorder alert
              </p>
            </div>
            <div className="bg-adx-card p-5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                Work Order Completion
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#10B981]">
                {bi.production_completion_pct}%
              </p>
              <p className="mt-0.5 text-[11px] text-adx-secondary">
                {bi.procurement_orders_fulfilled} POs fulfilled
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-px bg-adx-border lg:grid-cols-2">
            <div className="bg-adx-card p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
                Commercial &amp; Cashflow Position
              </p>
              <dl className="mt-3 divide-y divide-adx-border border border-adx-border">
                <div className="flex justify-between px-4 py-2.5 text-xs">
                  <dt className="text-adx-secondary">Quote Pipeline Value</dt>
                  <dd className="font-mono font-semibold text-adx-primary">₹{kpi.quote_pipeline_value}</dd>
                </div>
                <div className="flex justify-between px-4 py-2.5 text-xs">
                  <dt className="text-adx-secondary">Total Billed (All-Time)</dt>
                  <dd className="font-mono font-semibold text-adx-primary">₹{kpi.total_billed}</dd>
                </div>
                <div className="flex justify-between px-4 py-2.5 text-xs">
                  <dt className="text-adx-secondary">Total Collected</dt>
                  <dd className="font-mono font-semibold text-[#10B981]">₹{kpi.total_collected}</dd>
                </div>
                <div className="flex justify-between px-4 py-2.5 text-xs">
                  <dt className="text-adx-secondary">Net Operational Cash Position</dt>
                  <dd className="font-mono font-semibold text-adx-gold">₹{kpi.net_cashflow_position}</dd>
                </div>
              </dl>
            </div>

            <div className="bg-adx-card p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                Receivables vs Payables Ageing Buckets
              </p>
              {age && (
                <>
                  <p className="mt-1 text-[11px] text-adx-secondary">{age.accounting_authority_notice}</p>
                  <div className="mt-3 grid grid-cols-2 gap-px border border-adx-border bg-adx-border">
                    <div className="bg-adx-bg p-3.5">
                      <p className="font-mono text-[10px] uppercase text-adx-gold">Receivables</p>
                      {Object.entries(age.receivables_ageing).map(([bucket, val]) => (
                        <div key={bucket} className="mt-1.5 flex justify-between text-xs">
                          <span className="font-mono text-adx-secondary">{bucket}d</span>
                          <span className="font-mono text-adx-primary">₹{val}</span>
                        </div>
                      ))}
                    </div>
                    <div className="bg-adx-bg p-3.5">
                      <p className="font-mono text-[10px] uppercase text-adx-secondary">Payables</p>
                      {Object.entries(age.payables_ageing).map(([bucket, val]) => (
                        <div key={bucket} className="mt-1.5 flex justify-between text-xs">
                          <span className="font-mono text-adx-secondary">{bucket}d</span>
                          <span className="font-mono text-adx-primary">₹{val}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="bg-adx-card p-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
              Job Costing vs. Budget Variance ({(jobCostRes.data ?? []).length} Projects)
            </p>
            <div className="mt-3 overflow-x-auto border border-adx-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-adx-border bg-adx-muted font-mono text-[10px] uppercase text-adx-secondary">
                  <tr>
                    <th className="px-4 py-2">Project</th>
                    <th className="px-4 py-2 text-right">Quoted / Budget</th>
                    <th className="px-4 py-2 text-right">PO + Cost</th>
                    <th className="px-4 py-2 text-right">Variance</th>
                    <th className="px-4 py-2 text-right">Billed / Collected</th>
                    <th className="px-4 py-2 text-right">Margin %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-adx-border">
                  {(jobCostRes.data ?? []).map((jc) => (
                    <tr key={jc.project_id}>
                      <td className="px-4 py-2">
                        <span className="font-mono text-adx-gold">{jc.code}</span> · {jc.name}
                      </td>
                      <td className="px-4 py-2 text-right font-mono">
                        ₹{jc.quoted_amount} / ₹{jc.budget_amount}
                      </td>
                      <td className="px-4 py-2 text-right font-mono">
                        ₹{jc.total_committed_cost}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-mono ${
                          Number(jc.budget_variance) >= 0 ? "text-emerald-300" : "text-red-300"
                        }`}
                      >
                        ₹{jc.budget_variance}
                      </td>
                      <td className="px-4 py-2 text-right font-mono">
                        ₹{jc.invoiced_amount} / ₹{jc.collected_amount}
                      </td>
                      <td className="px-4 py-2 text-right font-mono font-semibold text-adx-gold">
                        {jc.projected_margin_pct}%
                      </td>
                    </tr>
                  ))}
                  {(jobCostRes.data ?? []).length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-4 text-center text-adx-secondary">
                        No live projects recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
