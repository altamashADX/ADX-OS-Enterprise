"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, CalendarClock, ShieldAlert } from "lucide-react";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import {
  DEMO_ACTIVE_PROJECTS,
  DEMO_AGING_BUCKETS,
  DEMO_AUDIT_ACTIVITIES,
  DEMO_EXCEPTIONS_AND_DECISIONS,
  DEMO_PIPELINE_STAGES,
  DEMO_TELEMETRY_BAND,
  DEMO_UPCOMING_DEADLINES,
  type DemoActivityRecord,
  type DemoDeadlineItem,
  type DemoExceptionItem,
  type DemoProjectRecord,
} from "@/lib/demo-data";
import { BRAND_TOKENS, type WorkspaceViewState } from "@/lib/theme";
import {
  useWorkspace,
  type InspectorRecord,
} from "@/components/shell/WorkspaceContext";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { FilterToolbar, type FilterOption } from "@/components/ui/FilterToolbar";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { ModuleIcon } from "@/components/ui/ModuleIcon";
import {
  ProgressIndicator,
  SegmentedProgress,
  TimelineBar,
} from "@/components/ui/ProgressIndicator";
import { DemoNotice, StateView } from "@/components/ui/StateView";
import { StatusBadge } from "@/components/ui/StatusBadge";

const PROJECT_STAGES = [
  "Brief",
  "Design",
  "Fabrication",
  "QA",
  "Handover",
] as const;

const STATE_SWITCH_OPTIONS: readonly {
  id: WorkspaceViewState;
  label: string;
}[] = [
  { id: "demo", label: "Demo" },
  { id: "empty", label: "Empty" },
  { id: "loading", label: "Loading" },
  { id: "error", label: "Error" },
];

const AUDIT_MODULE_OPTIONS: readonly FilterOption[] = [
  { value: "all", label: "All" },
  { value: "government-tenders", label: "Tenders" },
  { value: "procurement", label: "Procurement" },
  { value: "crm", label: "CRM" },
  { value: "commercial", label: "Commercial" },
  { value: "projects", label: "Projects" },
];

function buildProjectInspector(project: DemoProjectRecord): InspectorRecord {
  return {
    id: project.id,
    code: project.code,
    title: project.title,
    subtitle: `${project.client} · ${project.stage} Stage`,
    moduleId: "projects",
    status: project.status,
    isDemo: true,
    targetHref: "/os/projects",
    targetLabel: "Open in Projects",
    sections: [
      {
        heading: "Execution Identity (Demo)",
        fields: [
          { label: "Job Code", value: project.code, mono: true },
          { label: "Account", value: project.client },
          { label: "Current Stage", value: `${project.stage} (${project.stageIndex}/5)` },
          { label: "Completion", value: `${project.progress}%`, mono: true },
          { label: "Target Window", value: project.targetWindow, mono: true },
          { label: "Assigned Unit", value: project.owner },
        ],
      },
    ],
    notes: project.deliverables,
    futureActions: [
      { id: "advance", label: "Advance Stage Gate" },
      { id: "log-qa", label: "Record QA Sign-Off" },
    ],
  };
}

function buildExceptionInspector(item: DemoExceptionItem): InspectorRecord {
  return {
    id: item.id,
    code: item.code,
    title: item.title,
    subtitle: `${item.severityLabel} · ${item.owner}`,
    moduleId: item.moduleId,
    status: item.status,
    isDemo: true,
    targetHref: item.targetHref,
    sections: [
      {
        heading: "Exception & Decision Metadata (Demo)",
        fields: [
          { label: "Reference", value: item.code, mono: true },
          { label: "Severity", value: item.severityLabel },
          { label: "Owner", value: item.owner },
          { label: "Required Decision", value: item.requiredDecision },
        ],
      },
    ],
    notes: [item.summary],
    futureActions: [
      { id: "approve", label: "Approve / Clear" },
      { id: "escalate", label: "Reassign Owner" },
    ],
  };
}

function buildDeadlineInspector(item: DemoDeadlineItem): InspectorRecord {
  return {
    id: item.id,
    code: item.code,
    title: item.title,
    subtitle: `Due Window: ${item.windowLabel}`,
    moduleId: item.moduleId,
    status: item.status,
    isDemo: true,
    targetHref: item.targetHref,
    sections: [
      {
        heading: "Deadline Schedule (Demo)",
        fields: [
          { label: "Reference", value: item.code, mono: true },
          { label: "Window", value: item.windowLabel, mono: true },
        ],
      },
    ],
    notes: [
      "Demonstration deadline entry. Live schedule triggers will bind upon backend integration.",
    ],
    futureActions: [{ id: "reschedule", label: "Update Target Date" }],
  };
}

function buildActivityInspector(item: DemoActivityRecord): InspectorRecord {
  return {
    id: item.id,
    code: item.code,
    title: item.title,
    subtitle: `${item.actor} · ${item.timestamp}`,
    moduleId: item.moduleId,
    status: item.status,
    isDemo: true,
    targetHref: item.targetHref,
    sections: [
      {
        heading: "Audit Entry (Demo)",
        fields: [
          { label: "Reference", value: item.code, mono: true },
          { label: "Timestamp", value: item.timestamp, mono: true },
          { label: "Actor", value: item.actor },
        ],
      },
    ],
    notes: [item.description],
    futureActions: [{ id: "audit-export", label: "Export Audit Trail" }],
  };
}

interface LiveOverview {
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

export function CommandCentreView() {
  const {
    viewState,
    setViewState,
    openInspector,
    inspectorRecord,
  } = useWorkspace();

  const ovRes = useLiveResource<LiveOverview>("command-centre/overview");
  const isLive = !ovRes.authRequired && ovRes.data !== null;
  const projRes = useLiveResource<
    {
      id: string;
      code: string;
      name: string;
      stage: string;
      status: string;
      progress_pct: number;
      target_end_date: string | null;
    }[]
  >("projects");
  const apprRes = useLiveResource<
    {
      id: string;
      code: string;
      approval_type: string;
      title: string;
      status: string;
      amount: string | null;
    }[]
  >("approvals");
  const auditRes = useLiveResource<{
    items: {
      id: string;
      action: string;
      entity_type: string;
      entity_id: string;
      actor_type: string;
      created_at: string;
    }[];
  }>("admin/audit-logs?limit=15");

  const [auditFilter, setAuditFilter] = useState("all");
  const [auditQuery, setAuditQuery] = useState("");

  const filteredAuditRows = useMemo(() => {
    const query = auditQuery.trim().toLowerCase();
    return DEMO_AUDIT_ACTIVITIES.filter((row) => {
      if (auditFilter !== "all" && row.moduleId !== auditFilter) return false;
      if (!query) return true;
      return (
        row.code.toLowerCase().includes(query) ||
        row.title.toLowerCase().includes(query) ||
        row.description.toLowerCase().includes(query) ||
        row.actor.toLowerCase().includes(query)
      );
    });
  }, [auditFilter, auditQuery]);

  const projectColumns: readonly DataTableColumn<DemoProjectRecord>[] = useMemo(
    () => [
      {
        key: "code",
        header: "Job ID",
        sortable: true,
        sortValue: (row) => row.code,
        render: (row) => (
          <span className="font-mono text-xs font-semibold text-adx-gold">
            {row.code}
          </span>
        ),
      },
      {
        key: "title",
        header: "Project & Account",
        sortable: true,
        sortValue: (row) => row.title,
        render: (row) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-adx-primary">{row.title}</p>
            <p className="truncate text-[11px] text-adx-secondary">
              {row.client} · {row.stage}
            </p>
          </div>
        ),
      },
      {
        key: "timeline",
        header: "Stage Gate",
        render: (row) => (
          <div className="w-28">
            <TimelineBar
              stages={PROJECT_STAGES}
              activeStageIndex={row.stageIndex}
              moduleId="projects"
              status={row.status}
            />
            <p className="mt-1 font-mono text-[10px] text-adx-secondary">
              {row.targetWindow}
            </p>
          </div>
        ),
      },
      {
        key: "progress",
        header: "Completion",
        align: "right",
        sortable: true,
        sortValue: (row) => row.progress,
        render: (row) => (
          <span className="font-mono text-xs font-semibold tabular-nums text-adx-primary">
            {row.progress}%
          </span>
        ),
      },
      {
        key: "status",
        header: "Status",
        align: "right",
        render: (row) => <StatusBadge status={row.status} />,
      },
    ],
    [],
  );

  const auditColumns: readonly DataTableColumn<DemoActivityRecord>[] = useMemo(
    () => [
      {
        key: "timestamp",
        header: "Time",
        sortable: true,
        sortValue: (row) => row.timestamp,
        render: (row) => (
          <span className="whitespace-nowrap font-mono text-[11px] text-adx-secondary">
            {row.timestamp}
          </span>
        ),
      },
      {
        key: "module",
        header: "Module",
        render: (row) => <ModuleBadge moduleId={row.moduleId} minimal />,
      },
      {
        key: "event",
        header: "Event & Reference",
        render: (row) => (
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-medium text-adx-gold">
                {row.code}
              </span>
              <span className="font-medium text-adx-primary">{row.title}</span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-adx-secondary">
              {row.description}
            </p>
          </div>
        ),
      },
      {
        key: "actor",
        header: "Operator",
        render: (row) => (
          <span className="whitespace-nowrap font-mono text-[11px] text-adx-secondary">
            {row.actor}
          </span>
        ),
      },
      {
        key: "status",
        header: "Status",
        align: "right",
        render: (row) => <StatusBadge status={row.status} />,
      },
    ],
    [],
  );

  const isEmpty = viewState === "empty";
  const isLoading = viewState === "loading";
  const isError = viewState === "error";

  return (
    <div className="w-full">
      {/* Executive Control Header */}
      <section
        aria-labelledby="cockpit-heading"
        className="relative border-b border-adx-border bg-adx-card px-4 py-4 sm:px-6"
      >
        <div
          className="absolute inset-y-0 left-0 w-[3px] bg-adx-gold"
          aria-hidden="true"
        />

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em]">
              <span className="font-semibold text-adx-gold">
                {BRAND_TOKENS.brand} Executive Cockpit
              </span>
              <span className="text-adx-border" aria-hidden="true">
                /
              </span>
              <span className="text-adx-secondary">
                {BRAND_TOKENS.organisation}
              </span>
            </div>
            <h2
              id="cockpit-heading"
              className="mt-1 text-xl font-bold tracking-[-0.02em] text-adx-primary sm:text-2xl"
            >
              Operational Command Centre
            </h2>
          </div>

          <div
            role="group"
            aria-label="Command Centre state preview"
            className="inline-flex self-start rounded-[3px] border border-adx-border bg-adx-bg p-0.5"
          >
            {STATE_SWITCH_OPTIONS.map((option) => {
              const active = viewState === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setViewState(option.id)}
                  aria-pressed={active}
                  className={`rounded-[2px] px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-wider transition-colors ${
                    active
                      ? "border border-adx-gold/40 bg-adx-muted text-adx-gold"
                      : "border border-transparent text-adx-secondary hover:text-adx-primary"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3">
          <LiveConnectionBanner
            authRequired={ovRes.authRequired}
            error={ovRes.error}
            loading={ovRes.loading}
            onReload={() => {
              void ovRes.reload();
              void projRes.reload();
              void apprRes.reload();
              void auditRes.reload();
            }}
            moduleLabel="Executive Command Centre"
          />
          {!isLive && (
            <DemoNotice
              compact
              message="Previewing Command Centre layout with DEMO figures while signed out. Sign in at /os/login to load live ADG KPIs, active projects, approvals, and audit trails."
            />
          )}
        </div>
      </section>

      {isLive && ovRes.data && (
        <section aria-label="Live executive operational metrics" className="border-b border-adx-border bg-adx-bg">
          <div className="grid grid-cols-2 gap-px bg-adx-border sm:grid-cols-3 lg:grid-cols-6">
            <div className="bg-adx-card px-4 py-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-gold">Total Billed</p>
              <p className="mt-1 font-mono text-lg font-bold text-adx-primary">₹{ovRes.data.kpis.total_billed}</p>
              <p className="font-mono text-[10px] text-adx-secondary">Month: ₹{ovRes.data.kpis.monthly_billed}</p>
            </div>
            <div className="bg-adx-card px-4 py-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">Collected / Recv.</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#10B981]">₹{ovRes.data.kpis.total_collected}</p>
              <p className="font-mono text-[10px] text-adx-secondary">Due: ₹{ovRes.data.kpis.outstanding_receivables}</p>
            </div>
            <div className="bg-adx-card px-4 py-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">Quote Pipeline</p>
              <p className="mt-1 font-mono text-lg font-bold text-adx-primary">₹{ovRes.data.kpis.quote_pipeline_value}</p>
              <p className="font-mono text-[10px] text-adx-secondary">{ovRes.data.kpis.new_enquiries} new enquiries</p>
            </div>
            <div className="bg-adx-card px-4 py-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">Execution Jobs</p>
              <p className="mt-1 font-mono text-lg font-bold text-adx-primary">{ovRes.data.kpis.active_projects} active</p>
              <p className="font-mono text-[10px] text-[#EF4444]">{ovRes.data.kpis.delayed_projects} delayed</p>
            </div>
            <div className="bg-adx-card px-4 py-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-gold">Approvals Queue</p>
              <p className="mt-1 font-mono text-lg font-bold text-adx-gold">{ovRes.data.kpis.pending_approvals}</p>
              <Link href="/os/tasks" className="font-mono text-[10px] text-adx-secondary underline">Review inbox →</Link>
            </div>
            <div className="bg-adx-card px-4 py-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">Store &amp; Tasks</p>
              <p className="mt-1 font-mono text-lg font-bold text-adx-primary">{ovRes.data.kpis.open_tasks} tasks</p>
              <p className="font-mono text-[10px] text-[#F59E0B]">{ovRes.data.kpis.low_stock_alerts} low stock alerts</p>
            </div>
          </div>
        </section>
      )}

      {/* Band 1: Executive Health & Cash Telemetry Strip */}
      <section aria-label="Executive health and exposure telemetry">
        {isError ? (
          <div className="border-b border-adx-border p-4 sm:p-6">
            <StateView
              variant="error"
              onRetry={() => setViewState("demo")}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-px border-b border-adx-border bg-adx-border sm:grid-cols-2 xl:grid-cols-4">
            {DEMO_TELEMETRY_BAND.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between bg-adx-card px-4 py-4 sm:px-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ModuleIcon
                      moduleId={item.moduleId}
                      size="sm"
                      variant="plain"
                    />
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-adx-secondary">
                      {item.label}
                    </span>
                  </div>
                  {!isLoading && !isEmpty && (
                    <StatusBadge status={item.status} />
                  )}
                </div>

                {isLoading ? (
                  <div className="mt-3 space-y-2">
                    <div className="h-6 w-28 rounded-[2px] bg-adx-muted" />
                    <div className="h-1.5 w-full rounded-[1px] bg-adx-muted" />
                  </div>
                ) : isEmpty ? (
                  <div className="mt-3">
                    <p className="font-mono text-xl font-semibold tabular-nums text-adx-secondary">
                      —
                    </p>
                    <p className="mt-1 text-[11px] text-adx-secondary">
                      No live telemetry connected.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3">
                    <p className="font-mono text-2xl font-bold tracking-tight tabular-nums text-adx-primary">
                      {item.headline}
                    </p>
                    <p className="mt-1 text-[11px] text-adx-secondary">
                      {item.subline}
                    </p>

                    {item.segments ? (
                      <div className="mt-3">
                        <SegmentedProgress
                          ariaLabel={item.label}
                          segments={item.segments.map((seg) => ({
                            id: seg.label,
                            label: seg.label,
                            percentage: seg.pct,
                            color: seg.colorVar,
                          }))}
                        />
                      </div>
                    ) : typeof item.ratioPct === "number" ? (
                      <div className="mt-3">
                        <ProgressIndicator
                          value={item.ratioPct}
                          moduleId={item.moduleId}
                        />
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Band 2: Asymmetrical Operational Workspace (65% / 35% Split) */}
      <section
        aria-label="Execution, pipeline, and exception workspace"
        className="grid grid-cols-1 gap-px border-b border-adx-border bg-adx-border lg:grid-cols-12"
      >
        {/* Left 65% (7/12): Active Execution Register + Commercial/AR Analytical Split */}
        <div className="flex flex-col bg-adx-card lg:col-span-7 xl:col-span-8">
          {/* Active Execution Register */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-adx-border bg-adx-sidebar px-4 py-3 sm:px-5">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-adx-secondary">
                {isLive ? "Active Execution · Projects (Live)" : "Active Execution · Projects (Demo)"}
              </p>
              <h3 className="mt-0.5 text-sm font-bold tracking-tight text-adx-primary">
                Production &amp; Delivery Register
              </h3>
            </div>
            <Link
              href="/os/projects?from=/os"
              className="inline-flex items-center gap-1 font-mono text-[10px] font-medium uppercase tracking-wider text-adx-gold hover:underline"
            >
              <span>Open Projects Workspace</span>
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {isLive && projRes.data ? (
            <div className="divide-y divide-adx-border">
              {projRes.data.slice(0, 6).map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                  <div>
                    <span className="font-mono text-xs font-semibold text-adx-gold">{p.code}</span>
                    <span className="ml-2 text-xs font-medium text-adx-primary">{p.name}</span>
                    <p className="font-mono text-[10px] uppercase text-adx-secondary">
                      Stage: {p.stage} · Target: {p.target_end_date ?? "TBD"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-adx-primary">{p.progress_pct}%</span>
                    <StatusBadge
                      status={p.status === "completed" ? "approved" : p.status === "delayed" ? "overdue" : "in-progress"}
                      label={p.status}
                    />
                  </div>
                </div>
              ))}
              {projRes.data.length === 0 && (
                <p className="px-5 py-6 text-xs text-adx-secondary">
                  No live projects recorded yet. Create one in Projects or Initialize Starter Catalogs in Administration.
                </p>
              )}
            </div>
          ) : (
            <DataTable
              rows={DEMO_ACTIVE_PROJECTS}
              columns={projectColumns}
              getRowId={(row) => row.id}
              caption="Active execution projects demonstration register"
              selectedRowId={inspectorRecord?.id ?? null}
              onRowClick={(row) => openInspector(buildProjectInspector(row))}
              viewState={viewState}
              onRecoverError={() => setViewState("demo")}
              maxHeightClassName="max-h-[340px]"
              renderExpandedRow={(row) => (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-adx-secondary">
                      Stage Deliverables (Demo)
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {row.deliverables.map((del) => (
                        <li key={del} className="text-xs text-adx-primary">
                          · {del}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() => openInspector(buildProjectInspector(row))}
                    className="inline-flex h-7 shrink-0 items-center gap-1 self-start rounded-[3px] border border-adx-gold/40 bg-adx-muted px-2.5 font-mono text-[10px] uppercase tracking-wider text-adx-gold hover:bg-adx-hover"
                  >
                    <span>Inspect Record</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              )}
            />
          )}

          {/* Commercial Pipeline & Receivables Aging Split */}
          <div className="grid grid-cols-1 gap-px border-t border-adx-border bg-adx-border md:grid-cols-2">
            {/* Commercial Pipeline Funnel */}
            <div className="bg-adx-card p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-adx-secondary">
                    Commercial Pipeline (Demo)
                  </p>
                  <h4 className="text-xs font-bold text-adx-primary">
                    Stage Conversion Profile
                  </h4>
                </div>
                <Link
                  href="/os/commercial?from=/os"
                  className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-adx-gold hover:underline"
                >
                  <span>Pipeline</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>

              {isLoading ? (
                <StateView variant="loading" rows={2} />
              ) : isEmpty ? (
                <StateView
                  variant="empty"
                  title="No Pipeline Data"
                  description="Commercial quotation stages will render once connected."
                />
              ) : (
                <div className="space-y-2.5">
                  {DEMO_PIPELINE_STAGES.map((stage) => (
                    <div key={stage.id}>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="text-adx-primary">{stage.stage}</span>
                        <span className="font-mono text-[10px] text-adx-secondary">
                          {stage.countLabel} · {stage.sharePct}%
                        </span>
                      </div>
                      <ProgressIndicator
                        value={stage.sharePct}
                        status={stage.status}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Receivables Aging Exposure */}
            <div className="bg-adx-card p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-adx-secondary">
                    Cash &amp; Receivables (Demo)
                  </p>
                  <h4 className="text-xs font-bold text-adx-primary">
                    Aging Bucket Exposure
                  </h4>
                </div>
                <Link
                  href="/os/finance?from=/os"
                  className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-adx-gold hover:underline"
                >
                  <span>Ledger</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>

              {isLoading ? (
                <StateView variant="loading" rows={2} />
              ) : isEmpty ? (
                <StateView
                  variant="empty"
                  title="No Receivables Data"
                  description="Invoice aging buckets will render once Finance is connected."
                />
              ) : (
                <div className="space-y-2.5">
                  {DEMO_AGING_BUCKETS.map((bucket) => (
                    <div key={bucket.id}>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="text-adx-primary">{bucket.bucket}</span>
                        <span className="font-mono text-[10px] tabular-nums text-adx-secondary">
                          {bucket.amountLabel} · {bucket.sharePct}%
                        </span>
                      </div>
                      <ProgressIndicator
                        value={bucket.sharePct}
                        status={bucket.status}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 35% (5/12): Pending Decisions, Operational Exceptions & Deadlines */}
        <div className="flex flex-col divide-y divide-adx-border bg-adx-card lg:col-span-5 xl:col-span-4">
          {/* Pending Decisions & Operational Exceptions */}
          <div>
            <div className="flex items-center justify-between gap-2 border-b border-adx-border bg-adx-sidebar px-4 py-3 sm:px-5">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-adx-secondary">
                  {isLive ? "Live Approvals Queue" : "Exceptions & Decisions (Demo)"}
                </p>
                <h3 className="mt-0.5 text-sm font-bold tracking-tight text-adx-primary">
                  Priority Action Queue
                </h3>
              </div>
              <ShieldAlert
                className="h-4 w-4 text-adx-gold"
                aria-hidden="true"
              />
            </div>

            {isLive && apprRes.data ? (
              <ul className="divide-y divide-adx-border">
                {apprRes.data.slice(0, 6).map((ap) => (
                  <li key={ap.id} className="px-4 py-3 sm:px-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-adx-gold">{ap.code}</span>
                      <StatusBadge
                        status={ap.status === "approved" ? "approved" : ap.status === "rejected" ? "rejected" : "pending"}
                        label={ap.status}
                      />
                    </div>
                    <p className="mt-1 text-xs font-medium text-adx-primary">{ap.title}</p>
                  </li>
                ))}
                {apprRes.data.length === 0 && (
                  <li className="px-4 py-5 text-xs text-adx-secondary">No pending or recent approval items.</li>
                )}
              </ul>
            ) : isLoading ? (
              <StateView variant="loading" rows={3} />
            ) : isError ? (
              <div className="p-4">
                <StateView
                  variant="error"
                  onRetry={() => setViewState("demo")}
                />
              </div>
            ) : isEmpty ? (
              <div className="p-4">
                <StateView
                  variant="empty"
                  title="No Pending Exceptions"
                  description="Operational escalations and pending approvals will surface here once live modules connect."
                />
              </div>
            ) : (
              <ul className="divide-y divide-adx-border">
                {DEMO_EXCEPTIONS_AND_DECISIONS.map((item) => {
                  const selected = inspectorRecord?.id === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => openInspector(buildExceptionInspector(item))}
                        className={`flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-adx-muted/60 sm:px-5 ${
                          selected
                            ? "bg-adx-muted/80 shadow-[inset_2px_0_0_0_var(--adx-gold)]"
                            : ""
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-semibold text-adx-gold">
                              {item.code}
                            </span>
                            <ModuleBadge moduleId={item.moduleId} minimal />
                          </div>
                          <StatusBadge status={item.status} />
                        </div>
                        <p className="text-xs font-semibold text-adx-primary">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-adx-secondary">
                          {item.requiredDecision}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Upcoming Deadlines */}
          <div className="flex-1">
            <div className="flex items-center justify-between gap-2 border-b border-adx-border bg-adx-sidebar px-4 py-3 sm:px-5">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-adx-secondary">
                  Schedule Horizon (Demo)
                </p>
                <h3 className="mt-0.5 text-sm font-bold tracking-tight text-adx-primary">
                  Upcoming Deadlines
                </h3>
              </div>
              <CalendarClock
                className="h-4 w-4 text-adx-secondary"
                aria-hidden="true"
              />
            </div>

            {isLoading ? (
              <StateView variant="loading" rows={3} />
            ) : isEmpty ? (
              <div className="p-4">
                <StateView
                  variant="empty"
                  title="No Scheduled Deadlines"
                  description="Tender cutoffs, project milestones, and invoice due dates will appear here."
                />
              </div>
            ) : (
              <ul className="divide-y divide-adx-border">
                {DEMO_UPCOMING_DEADLINES.map((dl) => (
                  <li key={dl.id}>
                    <button
                      type="button"
                      onClick={() => openInspector(buildDeadlineInspector(dl))}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-adx-muted/60 sm:px-5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-adx-gold">
                            {dl.windowLabel}
                          </span>
                          <span className="font-mono text-[10px] text-adx-secondary">
                            {dl.code}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs font-medium text-adx-primary">
                          {dl.title}
                        </p>
                      </div>
                      <StatusBadge status={dl.status} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Band 3: System Activity & Audit Log */}
      <section aria-labelledby="audit-log-heading" className="bg-adx-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-adx-border bg-adx-sidebar px-4 py-3 sm:px-6">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-adx-secondary">
              {isLive ? "Cross-Module Audit Stream (Live)" : "Cross-Module Audit Stream (Demo)"}
            </p>
            <h3
              id="audit-log-heading"
              className="mt-0.5 text-sm font-bold tracking-tight text-adx-primary"
            >
              Recent Operational Activity
            </h3>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
            {isLive ? "Immutable PostgreSQL Ledger" : "Click any row to inspect"}
          </span>
        </div>

        {isLive && auditRes.data?.items ? (
          <div className="divide-y divide-adx-border">
            {auditRes.data.items.map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs sm:px-6">
                <span className="font-mono text-adx-gold">{ev.action}</span>
                <span className="font-mono text-[10px] text-adx-secondary">
                  {ev.entity_type} ({ev.actor_type}) · {ev.created_at.slice(0, 19)}
                </span>
              </div>
            ))}
            {auditRes.data.items.length === 0 && (
              <p className="px-6 py-4 text-xs text-adx-secondary">No recent audit events recorded.</p>
            )}
          </div>
        ) : (
          <>
            <FilterToolbar
              searchQuery={auditQuery}
              onSearchChange={setAuditQuery}
              searchPlaceholder="Filter activity log..."
              filterLabel="Filter by module"
              options={AUDIT_MODULE_OPTIONS}
              activeFilter={auditFilter}
              onFilterChange={setAuditFilter}
              totalCount={DEMO_AUDIT_ACTIVITIES.length}
              filteredCount={filteredAuditRows.length}
              onReset={() => {
                setAuditFilter("all");
                setAuditQuery("");
              }}
            />

            <DataTable
              rows={filteredAuditRows}
              columns={auditColumns}
              getRowId={(row) => row.id}
              caption="Recent cross-module activity log"
              selectedRowId={inspectorRecord?.id ?? null}
              onRowClick={(row) => openInspector(buildActivityInspector(row))}
              viewState={viewState}
              onRecoverError={() => setViewState("demo")}
              onResetFilters={() => {
                setAuditFilter("all");
                setAuditQuery("");
              }}
              maxHeightClassName="max-h-[320px]"
            />
          </>
        )}
      </section>
    </div>
  );
}
