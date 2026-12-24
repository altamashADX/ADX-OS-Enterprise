"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Bot, Play, Power, Sparkles } from "lucide-react";
import {
  DEMO_AUTOMATION_RECORDS,
  type DemoAutomationRecord,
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

interface LiveAutomationRule {
  id: string;
  code: string;
  name: string;
  trigger_event: string;
  action_summary: string;
  schedule_cron: string | null;
  is_enabled: boolean;
  last_status: string | null;
}

interface AiAssistResult {
  mode: string;
  provider_mode: string;
  human_approval_required: boolean;
  governance_notice: string;
  narrative: string;
  findings: { domain: string; title: string; detail: string; severity: string }[];
  recommendations: { action: string; module: string; human_approval_required: boolean }[];
}

function toAutomationInspector(rule: DemoAutomationRecord): InspectorRecord {
  return {
    id: rule.id,
    code: rule.code,
    title: rule.triggerName,
    subtitle: `${rule.cadence} · ${rule.lastRunLabel}`,
    moduleId: "ai-automations",
    status: rule.status,
    isDemo: true,
    sections: [
      {
        heading: "Automation Blueprint (Demo)",
        fields: [
          { label: "Rule ID", value: rule.code, mono: true },
          { label: "Trigger Cadence", value: rule.cadence },
          { label: "Execution State", value: rule.lastRunLabel, mono: true },
        ],
      },
    ],
    notes: [rule.ruleSummary],
  };
}

export function AiAutomationsWorkspace() {
  const mod = getModuleById("ai-automations");
  const { viewState, setViewState, openInspector, inspectorRecord } = useWorkspace();

  const rulesRes = useLiveResource<LiveAutomationRule[]>("automations");

  const [mode, setMode] = useState<
    | "executive_summary"
    | "sales_insights"
    | "project_risk"
    | "procurement_inventory_advice"
    | "quotation_costing_check"
    | "natural_language_query"
  >("executive_summary");
  const [prompt, setPrompt] = useState("");
  const [runningAi, setRunningAi] = useState(false);
  const [aiResult, setAiResult] = useState<AiAssistResult | null>(null);
  const [cycleSummary, setCycleSummary] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const runAssist = async (e: FormEvent) => {
    e.preventDefault();
    setRunningAi(true);
    setErrMsg(null);
    const res = await osApiFetch("ai/assist", {
      method: "POST",
      body: JSON.stringify({ mode, prompt: prompt || undefined }),
    });
    setRunningAi(false);
    if (!res.ok) {
      setErrMsg("AI Assistant request denied or failed.");
      return;
    }
    const payload = (await res.json()) as AiAssistResult;
    setAiResult(payload);
  };

  const toggleRule = async (id: string) => {
    setErrMsg(null);
    const res = await osApiFetch(`automations/${id}/toggle`, { method: "PATCH" });
    if (!res.ok) {
      setErrMsg("Rule toggle denied (requires ai_automations.rule.manage).");
      return;
    }
    await rulesRes.reload();
  };

  const runWorkerNow = async () => {
    setErrMsg(null);
    setCycleSummary(null);
    const res = await osApiFetch("automations/run-now", { method: "POST" });
    if (!res.ok) {
      setErrMsg("Automation cycle failed (requires ai_automations.rule.manage).");
      return;
    }
    const stats = (await res.json()) as Record<string, number>;
    setCycleSummary(
      `Cycle executed: ${stats.rules_evaluated ?? 0} rules, ${stats.invoices_marked_overdue ?? 0} overdue flagged, ${stats.low_stock_alerts ?? 0} stock alerts, ${stats.approval_escalations ?? 0} escalations, ${stats.outbox_delivered ?? 0} outbox delivered.`,
    );
    await rulesRes.reload();
  };

  const filteredDemo = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DEMO_AUTOMATION_RECORDS;
    return DEMO_AUTOMATION_RECORDS.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.triggerName.toLowerCase().includes(q) ||
        r.ruleSummary.toLowerCase().includes(q),
    );
  }, [query]);

  const columns: readonly DataTableColumn<DemoAutomationRecord>[] = useMemo(
    () => [
      {
        key: "code",
        header: "Rule ID",
        sortable: true,
        sortValue: (r) => r.code,
        render: (r) => <span className="font-mono text-xs font-semibold text-adx-gold">{r.code}</span>,
      },
      {
        key: "trigger",
        header: "Workflow Trigger",
        render: (r) => (
          <div>
            <p className="font-medium text-adx-primary">{r.triggerName}</p>
            <p className="text-[11px] text-adx-secondary">{r.ruleSummary}</p>
          </div>
        ),
      },
      {
        key: "source",
        header: "Target Module",
        render: (r) => <ModuleBadge moduleId={r.sourceModule} minimal />,
      },
      {
        key: "cadence",
        header: "Schedule",
        render: (r) => <span className="font-mono text-[11px] text-adx-secondary">{r.cadence}</span>,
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

  const isLive = !rulesRes.authRequired && rulesRes.data !== null;

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div
          className="absolute inset-y-0 left-0 w-[3px]"
          style={{ backgroundColor: mod.color }}
          aria-hidden="true"
        />
        <ModuleBadge moduleId="ai-automations" />
        <h2 className="mt-1.5 text-lg font-bold tracking-tight text-adx-primary sm:text-xl">
          AI Executive Advisory &amp; Event Automations
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          Permission-scoped operational intelligence (deterministic DB grounded + optional Gemini) and rule triggers requiring human approval for critical actions.
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={rulesRes.authRequired}
        error={rulesRes.error}
        loading={rulesRes.loading}
        onReload={() => void rulesRes.reload()}
        moduleLabel="AI & Automations"
      />

      {isLive ? (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="space-y-4 border-b border-adx-border bg-adx-bg p-5 lg:col-span-5 lg:border-b-0 lg:border-r">
            <form onSubmit={runAssist} className="space-y-3">
              <div className="flex items-center gap-2 text-adx-gold">
                <Bot className="h-4 w-4" />
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest">
                  ADX OS AI Operational Advisor
                </p>
              </div>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as typeof mode)}
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-2 text-xs text-adx-primary"
              >
                <option value="executive_summary">Executive Risk &amp; Cashflow Briefing</option>
                <option value="sales_insights">Sales Funnel &amp; Follow-up Focus</option>
                <option value="project_risk">Project Delay &amp; Milestone Risk</option>
                <option value="procurement_inventory_advice">Inventory Reorder &amp; Procurement Check</option>
                <option value="quotation_costing_check">Quotation Margin &amp; Discount Sanity</option>
                <option value="natural_language_query">Natural Language Tenant Query</option>
              </select>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask about overdue invoices, low-stock SKUs, delayed fabrication jobs, or quote bottlenecks..."
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
              />
              {errMsg && <p className="text-xs text-[#EF4444]">{errMsg}</p>}
              <button
                type="submit"
                disabled={runningAi}
                className="inline-flex items-center gap-1.5 rounded-[3px] bg-adx-gold px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-black disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" /> {runningAi ? "Analyzing Live DB..." : "Generate Advisory"}
              </button>
            </form>

            {aiResult && (
              <div className="space-y-2 border border-adx-border bg-adx-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-adx-gold">
                    Provider: {aiResult.provider_mode}
                  </span>
                  {aiResult.human_approval_required && (
                    <span className="font-mono text-[10px] uppercase text-[#F59E0B]">
                      Human Approval Required
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-adx-primary">{aiResult.narrative}</p>
                {aiResult.findings.length > 0 && (
                  <div className="space-y-1 border-t border-adx-border pt-2">
                    {aiResult.findings.map((f, i) => (
                      <p key={i} className="text-[11px] text-adx-secondary">
                        <strong className="text-adx-primary">{f.title}:</strong> {f.detail}
                      </p>
                    ))}
                  </div>
                )}
                {aiResult.recommendations.length > 0 && (
                  <ul className="list-disc space-y-1 pl-4 text-[11px] text-adx-secondary">
                    {aiResult.recommendations.map((rec, i) => (
                      <li key={i}>
                        [{rec.module}] {rec.action}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="font-mono text-[10px] text-adx-secondary">{aiResult.governance_notice}</p>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-adx-border px-5 py-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                Configured Automation Rules ({(rulesRes.data ?? []).length})
              </p>
              <button
                type="button"
                onClick={() => void runWorkerNow()}
                className="inline-flex items-center gap-1 rounded-[2px] border border-adx-gold/50 bg-adx-gold/10 px-2.5 py-1 font-mono text-[10px] uppercase text-adx-gold hover:bg-adx-gold/20"
              >
                <Play className="h-3 w-3" /> Run Cycle Now
              </button>
            </div>
            {cycleSummary && (
              <div className="border-b border-adx-border bg-emerald-950/20 px-5 py-2 font-mono text-[11px] text-emerald-300">
                {cycleSummary}
              </div>
            )}
            <div className="divide-y divide-adx-border">
              {(rulesRes.data ?? []).map((rule) => (
                <div key={rule.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div>
                    <p className="font-mono text-xs font-semibold text-adx-gold">
                      {rule.code} · {rule.trigger_event}
                    </p>
                    <p className="text-sm font-medium text-adx-primary">{rule.name}</p>
                    <p className="text-[11px] text-adx-secondary">{rule.action_summary}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      status={rule.is_enabled ? "approved" : "on-hold"}
                      label={rule.is_enabled ? "enabled" : "paused"}
                    />
                    <button
                      type="button"
                      onClick={() => void toggleRule(rule.id)}
                      className="inline-flex items-center gap-1 rounded-[2px] border border-adx-border px-2.5 py-1 font-mono text-[10px] uppercase text-adx-primary hover:border-adx-gold"
                    >
                      <Power className="h-3 w-3" /> {rule.is_enabled ? "Pause" : "Enable"}
                    </button>
                  </div>
                </div>
              ))}
              {(rulesRes.data ?? []).length === 0 && (
                <p className="px-5 py-6 text-xs text-adx-secondary">
                  No automation rules seeded yet — initialize starter workspace from Administration.
                </p>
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
            searchPlaceholder="Filter rule ID or trigger..."
          />
          <DataTable
            rows={filteredDemo}
            columns={columns}
            getRowId={(r) => r.id}
            selectedRowId={inspectorRecord?.id ?? null}
            onRowClick={(r) => openInspector(toAutomationInspector(r))}
            viewState={viewState}
            onRecoverError={() => setViewState("demo")}
          />
        </>
      )}
    </div>
  );
}
