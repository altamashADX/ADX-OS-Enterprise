"use client";

import { useState, type FormEvent } from "react";
import { Check, Plus, X } from "lucide-react";
import { getModuleById } from "@/lib/modules";
import { osApiFetch } from "@/lib/os-client";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { DemoNotice } from "@/components/ui/StateView";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { OperationalStatus } from "@/lib/statuses";

interface LiveTask {
  id: string;
  code: string;
  title: string;
  description: string | null;
  module_code: string;
  priority: string;
  status: string;
  due_date: string | null;
  comments: { author: string; text: string }[];
}

interface LiveApproval {
  id: string;
  code: string;
  approval_type: string;
  entity_type: string;
  entity_id: string;
  title: string;
  summary: string | null;
  amount: string | null;
  status: string;
  decision_notes: string | null;
}

interface LiveNotification {
  id: string;
  category: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

function mapTaskStatus(s: string): OperationalStatus {
  if (s === "done") return "approved";
  if (s === "blocked") return "overdue";
  if (s === "in_progress" || s === "review") return "in-progress";
  return "pending";
}

function mapApprovalStatus(s: string): OperationalStatus {
  if (s === "approved") return "approved";
  if (s === "rejected") return "rejected";
  return "pending";
}

export function TasksApprovalsWorkspace() {
  const mod = getModuleById("tasks");
  const tasksRes = useLiveResource<LiveTask[]>("tasks");
  const approvalsRes = useLiveResource<LiveApproval[]>("approvals");
  const notesRes = useLiveResource<LiveNotification[]>("notifications");

  const [title, setTitle] = useState("");
  const [moduleCode, setModuleCode] = useState("projects");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "critical">("medium");
  const [dueDate, setDueDate] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const createTask = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const res = await osApiFetch("tasks", {
      method: "POST",
      body: JSON.stringify({
        title,
        module_code: moduleCode,
        priority,
        due_date: dueDate || null,
      }),
    });
    if (!res.ok) {
      setErrMsg("Unable to create task (requires projects.job.create permission).");
      return;
    }
    setTitle("");
    await tasksRes.reload();
  };

  const advanceTask = async (id: string, status: string) => {
    setErrMsg(null);
    const res = await osApiFetch(`tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      setErrMsg("Failed to update task state.");
      return;
    }
    await tasksRes.reload();
  };

  const decideApproval = async (id: string, decision: "approved" | "rejected") => {
    setErrMsg(null);
    const res = await osApiFetch(`approvals/${id}/decide`, {
      method: "POST",
      body: JSON.stringify({ decision, decision_notes: decisionNote || undefined }),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => null)) as { detail?: string } | null;
      setErrMsg(d?.detail || "Approval decision failed (requires commercial/procurement approve permission).");
      return;
    }
    setDecisionNote("");
    await Promise.all([approvalsRes.reload(), notesRes.reload()]);
  };

  const markRead = async (id: string) => {
    await osApiFetch(`notifications/${id}/read`, { method: "POST" });
    await notesRes.reload();
  };

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: mod.color }} />
        <ModuleBadge moduleId="tasks" />
        <h2 className="mt-1.5 text-lg font-bold text-adx-primary">
          Tasks, Cross-Module Approvals &amp; Alerts
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          Central approval inbox for quotations, POs and governed exceptions, paired with departmental execution tasks and system notifications.
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={tasksRes.authRequired}
        error={tasksRes.error || approvalsRes.error}
        loading={tasksRes.loading || approvalsRes.loading}
        onReload={() => {
          void tasksRes.reload();
          void approvalsRes.reload();
          void notesRes.reload();
        }}
        moduleLabel="Tasks & Approvals"
      />

      {tasksRes.authRequired ? (
        <div className="p-4 sm:p-6">
          <DemoNotice message="Previewing Tasks & Approvals Inbox with DEMO workflow items while signed out. Sign in at /os/login to approve quotations and purchase orders." />
          <div className="mt-3 divide-y divide-adx-border border border-adx-border">
            {[
              { code: "DEMO-APR-01", type: "quotation", title: "Approve Quotation QT-0041 (Rev 1) — INR 6,84,200.00", status: "pending" as const },
              { code: "DEMO-TSK-09", type: "projects", title: "Verify boom-lift rigging permit for Sector V facade handover", status: "in-progress" as const },
              { code: "DEMO-APR-02", type: "purchase_order", title: "Approve PO-0019 (Aludecor 4mm Fire-Retardant ACP)", status: "approved" as const },
            ].map((item) => (
              <div key={item.code} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <div>
                  <span className="font-mono text-adx-gold">{item.code}</span>{" "}
                  <span className="font-mono text-[10px] uppercase text-adx-secondary">[{item.type}]</span>
                  <p className="mt-0.5 text-adx-primary">{item.title}</p>
                </div>
                <StatusBadge status={item.status} />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left column: Task creation + Approvals Decision Inbox */}
          <div className="divide-y divide-adx-border border-b border-adx-border bg-adx-bg lg:col-span-5 lg:border-b-0 lg:border-r">
            <form onSubmit={createTask} className="space-y-3 p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
                Assign Cross-Module Task
              </p>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={2}
                placeholder="Task title (e.g. Confirm facade ACP thickness)"
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary focus:border-adx-gold focus:outline-none"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={moduleCode}
                  onChange={(e) => setModuleCode(e.target.value)}
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 text-xs text-adx-primary"
                >
                  <option value="projects">Projects</option>
                  <option value="sales">Sales / CRM</option>
                  <option value="estimation">Estimation</option>
                  <option value="procurement">Procurement</option>
                  <option value="production">Production</option>
                  <option value="finance">Finance</option>
                </select>
                <select
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as "low" | "medium" | "high" | "critical")
                  }
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 text-xs text-adx-primary"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 text-xs text-adx-primary"
                />
              </div>
              {errMsg && <p className="text-xs text-[#EF4444]">{errMsg}</p>}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-[3px] bg-adx-gold px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-black"
              >
                <Plus className="h-3.5 w-3.5" /> Create Task
              </button>
            </form>

            <div className="p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                Approval Queue ({(approvalsRes.data ?? []).filter((a) => a.status === "pending").length} pending)
              </p>
              <input
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Optional decision note before approve/reject..."
                className="mt-2 w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-1.5 text-xs text-adx-primary"
              />
              <div className="mt-3 divide-y divide-adx-border border border-adx-border bg-adx-card">
                {(approvalsRes.data ?? []).map((req) => (
                  <div key={req.id} className="space-y-1.5 px-3.5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-adx-gold">
                        {req.code} · {req.approval_type}
                      </span>
                      <StatusBadge status={mapApprovalStatus(req.status)} label={req.status} />
                    </div>
                    <p className="text-xs font-medium text-adx-primary">{req.title}</p>
                    {req.summary && <p className="text-[11px] text-adx-secondary">{req.summary}</p>}
                    {req.amount && (
                      <p className="font-mono text-[11px] text-adx-primary">Amount: ₹{req.amount}</p>
                    )}
                    {req.status === "pending" && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void decideApproval(req.id, "approved")}
                          className="inline-flex items-center gap-1 rounded-[2px] border border-[#16A34A]/50 bg-[#16A34A]/15 px-2.5 py-1 font-mono text-[10px] uppercase text-[#4ADE80]"
                        >
                          <Check className="h-3 w-3" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void decideApproval(req.id, "rejected")}
                          className="inline-flex items-center gap-1 rounded-[2px] border border-[#EF4444]/50 bg-[#EF4444]/15 px-2.5 py-1 font-mono text-[10px] uppercase text-[#FCA5A5]"
                        >
                          <X className="h-3 w-3" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {(approvalsRes.data ?? []).length === 0 && (
                  <p className="px-3.5 py-4 text-xs text-adx-secondary">No approval requests queued.</p>
                )}
              </div>
            </div>
          </div>

          {/* Right column: Operational Tasks + Notifications */}
          <div className="divide-y divide-adx-border lg:col-span-7">
            <div>
              <div className="border-b border-adx-border px-5 py-3">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                  Active Workspace Tasks ({(tasksRes.data ?? []).length})
                </p>
              </div>
              <div className="divide-y divide-adx-border">
                {(tasksRes.data ?? []).map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <div>
                      <p className="font-mono text-[11px] font-semibold text-adx-gold">
                        {t.code} · {t.module_code.toUpperCase()} · {t.priority}
                      </p>
                      <p className="text-xs font-medium text-adx-primary">{t.title}</p>
                      {t.due_date && (
                        <p className="font-mono text-[10px] text-adx-secondary">Due {t.due_date}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={mapTaskStatus(t.status)} label={t.status} />
                      {t.status !== "done" && (
                        <select
                          aria-label={`Change status for ${t.code}`}
                          value={t.status}
                          onChange={(e) => void advanceTask(t.id, e.target.value)}
                          className="rounded-[2px] border border-adx-border bg-adx-muted px-2 py-1 font-mono text-[10px] uppercase text-adx-primary"
                        >
                          <option value="todo">Todo</option>
                          <option value="in_progress">In Progress</option>
                          <option value="blocked">Blocked</option>
                          <option value="review">Review</option>
                          <option value="done">Done</option>
                        </select>
                      )}
                    </div>
                  </div>
                ))}
                {(tasksRes.data ?? []).length === 0 && (
                  <p className="px-5 py-5 text-xs text-adx-secondary">No active tasks created yet.</p>
                )}
              </div>
            </div>

            <div className="p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                System Notifications ({(notesRes.data ?? []).filter((n) => !n.is_read).length} unread)
              </p>
              <div className="mt-2 divide-y divide-adx-border border border-adx-border bg-adx-bg">
                {(notesRes.data ?? []).slice(0, 12).map((n) => (
                  <div key={n.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div>
                      <p className="text-xs font-medium text-adx-primary">
                        {!n.is_read && (
                          <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-adx-gold" />
                        )}
                        {n.title}
                      </p>
                      <p className="text-[11px] text-adx-secondary">{n.message}</p>
                    </div>
                    {!n.is_read ? (
                      <button
                        type="button"
                        onClick={() => void markRead(n.id)}
                        className="shrink-0 rounded-[2px] border border-adx-border px-2 py-1 font-mono text-[10px] uppercase text-adx-gold hover:border-adx-gold"
                      >
                        Mark Read
                      </button>
                    ) : (
                      <span className="font-mono text-[10px] text-adx-secondary">Read</span>
                    )}
                  </div>
                ))}
                {(notesRes.data ?? []).length === 0 && (
                  <p className="px-4 py-4 text-xs text-adx-secondary">No notifications recorded.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
