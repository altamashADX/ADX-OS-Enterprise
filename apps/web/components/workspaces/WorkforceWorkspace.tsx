"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Download, Plus } from "lucide-react";
import {
  DEMO_WORKFORCE_RECORDS,
  type DemoWorkforceRecord,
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
import { ProgressIndicator } from "@/components/ui/ProgressIndicator";
import { DemoNotice } from "@/components/ui/StateView";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface LiveEmployee {
  id: string;
  membership_id: string | null;
  employee_code: string;
  full_name: string;
  designation: string;
  employment_type: string;
  phone_masked: string | null;
  skills: string[];
  shift_name: string;
  leave_balance_days: number;
  onboarding_status?: string;
  is_active: boolean;
}

interface LiveAttendance {
  id: string;
  employee_id: string;
  log_date: string;
  check_in_status: string;
  hours_worked: string;
  overtime_hours: string;
  leave_status: string;
}

function toWorkforceInspector(unit: DemoWorkforceRecord): InspectorRecord {
  return {
    id: unit.id,
    code: unit.code,
    title: unit.unitName,
    subtitle: `${unit.lead} · ${unit.activeShift}`,
    moduleId: "workforce",
    status: unit.status,
    isDemo: true,
    sections: [
      {
        heading: "Unit Allocation (Demo)",
        fields: [
          { label: "Unit Code", value: unit.code, mono: true },
          { label: "Supervisor", value: unit.lead },
          { label: "Shift Window", value: unit.activeShift, mono: true },
          { label: "Capacity Util.", value: `${unit.allocationPct}%`, mono: true },
          { label: "Headcount Slot", value: unit.headcountDisplay, mono: true },
        ],
      },
    ],
  };
}

export function WorkforceWorkspace() {
  const mod = getModuleById("workforce");
  const { viewState, setViewState, openInspector, inspectorRecord } = useWorkspace();

  const empRes = useLiveResource<LiveEmployee[]>("workforce/employees");
  const attRes = useLiveResource<LiveAttendance[]>("workforce/attendance");
  const myProfRes = useLiveResource<LiveEmployee | null>("workforce/my-profile");

  const [myPhone, setMyPhone] = useState<string | null>(null);
  const [mySkillsText, setMySkillsText] = useState<string | null>(null);
  const [mySaveMsg, setMySaveMsg] = useState<string | null>(null);
  const [leaveDate, setLeaveDate] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [bulkText, setBulkText] = useState("");

  const [fullName, setFullName] = useState("");
  const [designation, setDesignation] = useState("Site Fabrication Supervisor");
  const [empType, setEmpType] = useState<"full_time" | "contract" | "site_crew">("full_time");
  const [shiftName, setShiftName] = useState("General Shift (09:30-18:30)");

  const [attEmpId, setAttEmpId] = useState("");
  const [attStatus, setAttStatus] = useState<"present" | "site_duty" | "half_day" | "on_leave" | "absent">("present");
  const [attHours, setAttHours] = useState("8.00");
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const createEmployee = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const res = await osApiFetch("workforce/employees", {
      method: "POST",
      body: JSON.stringify({
        full_name: fullName,
        designation,
        employment_type: empType,
        shift_name: shiftName,
      }),
    });
    if (!res.ok) {
      setErrMsg("Unable to add employee (requires workforce.roster.manage).");
      return;
    }
    setFullName("");
    await empRes.reload();
  };

  const saveMyProfile = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setMySaveMsg(null);
    const curProf = myProfRes.data;
    if (!curProf) return;
    const nextPhone = myPhone !== null ? myPhone : (curProf.phone_masked ?? "");
    const nextSkillsRaw =
      mySkillsText !== null ? mySkillsText : curProf.skills.join(", ");
    const nextSkills = nextSkillsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await osApiFetch("workforce/my-profile", {
      method: "PATCH",
      body: JSON.stringify({
        phone_masked: nextPhone.trim() || null,
        skills: nextSkills,
      }),
    });
    if (!res.ok) {
      setErrMsg("Unable to update personal workforce profile.");
      return;
    }
    setMySaveMsg("Self-onboarding profile saved.");
    await Promise.all([myProfRes.reload(), empRes.reload()]);
  };

  const submitLeave = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setMySaveMsg(null);
    const res = await osApiFetch("workforce/leave-requests", {
      method: "POST",
      body: JSON.stringify({
        log_date: leaveDate,
        hours_requested: 8,
        reason: leaveReason,
      }),
    });
    if (!res.ok) {
      setErrMsg("Leave submission failed.");
      return;
    }
    setLeaveDate("");
    setLeaveReason("");
    setMySaveMsg("Leave request submitted to Approvals queue.");
    await attRes.reload();
  };

  const approveOnboarding = async (empId: string) => {
    setErrMsg(null);
    const res = await osApiFetch(`workforce/employees/${empId}/approve-onboarding`, {
      method: "POST",
    });
    if (!res.ok) {
      setErrMsg("Onboarding approval denied (requires workforce.roster.manage).");
      return;
    }
    await empRes.reload();
  };

  const runBulkImport = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const rows = bulkText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, desig, typ] = line.split(",").map((s) => s.trim());
        return {
          full_name: name || "",
          designation: desig || "Technician",
          employment_type:
            typ === "contract" || typ === "site_crew" ? typ : "full_time",
        };
      })
      .filter((r) => r.full_name.length >= 2);
    if (rows.length === 0) {
      setErrMsg("Enter one 'Full Name, Designation, full_time|contract|site_crew' per line.");
      return;
    }
    const res = await osApiFetch("workforce/bulk-import", {
      method: "POST",
      body: JSON.stringify({ employees: rows }),
    });
    if (!res.ok) {
      setErrMsg("Bulk import failed (requires workforce.roster.manage).");
      return;
    }
    setBulkText("");
    await empRes.reload();
  };

  const logAttendance = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const targetId = attEmpId || empRes.data?.[0]?.id;
    if (!targetId) {
      setErrMsg("Register an employee profile first.");
      return;
    }
    const res = await osApiFetch("workforce/attendance", {
      method: "POST",
      body: JSON.stringify({
        employee_id: targetId,
        log_date: new Date().toISOString().slice(0, 10),
        check_in_status: attStatus,
        hours_worked: Number(attHours || 8),
      }),
    });
    if (!res.ok) {
      setErrMsg("Unable to record attendance.");
      return;
    }
    await attRes.reload();
  };

  const filteredDemo = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DEMO_WORKFORCE_RECORDS;
    return DEMO_WORKFORCE_RECORDS.filter(
      (u) =>
        u.code.toLowerCase().includes(q) ||
        u.unitName.toLowerCase().includes(q) ||
        u.lead.toLowerCase().includes(q),
    );
  }, [query]);

  const columns: readonly DataTableColumn<DemoWorkforceRecord>[] = useMemo(
    () => [
      {
        key: "code",
        header: "Unit",
        sortable: true,
        sortValue: (r) => r.code,
        render: (r) => <span className="font-mono text-xs font-semibold text-adx-gold">{r.code}</span>,
      },
      {
        key: "name",
        header: "Department & Lead",
        sortable: true,
        sortValue: (r) => r.unitName,
        render: (r) => (
          <div>
            <p className="font-medium text-adx-primary">{r.unitName}</p>
            <p className="text-[11px] text-adx-secondary">{r.lead}</p>
          </div>
        ),
      },
      {
        key: "shift",
        header: "Active Shift",
        render: (r) => <span className="font-mono text-[11px] text-adx-secondary">{r.activeShift}</span>,
      },
      {
        key: "allocation",
        header: "Utilization",
        render: (r) => <ProgressIndicator value={r.allocationPct} label="" size="sm" />,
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

  const isLive = !empRes.authRequired && empRes.data !== null;

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div
          className="absolute inset-y-0 left-0 w-[3px]"
          style={{ backgroundColor: mod.color }}
          aria-hidden="true"
        />
        <ModuleBadge moduleId="workforce" />
        <h2 className="mt-1.5 text-lg font-bold tracking-tight text-adx-primary sm:text-xl">
          Workforce Directory, Shifts &amp; Attendance
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          Employee roster, workshop &amp; site crew shift allocation, leave balances, and daily attendance tracking.
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={empRes.authRequired}
        error={empRes.error || attRes.error}
        loading={empRes.loading || attRes.loading}
        onReload={() => {
          void empRes.reload();
          void attRes.reload();
        }}
        moduleLabel="Workforce & HR"
      />

      {isLive ? (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="divide-y divide-adx-border border-b border-adx-border bg-adx-bg lg:col-span-4 lg:border-b-0 lg:border-r">
            <form onSubmit={createEmployee} className="space-y-2.5 p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
                Add Employee / Crew Profile
              </p>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                minLength={2}
                placeholder="Full Name"
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
              />
              <input
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                required
                placeholder="Designation"
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={empType}
                  onChange={(e) =>
                    setEmpType(e.target.value as "full_time" | "contract" | "site_crew")
                  }
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 text-xs text-adx-primary"
                >
                  <option value="full_time">Full Time</option>
                  <option value="contract">Contract</option>
                  <option value="site_crew">Site Crew</option>
                </select>
                <input
                  value={shiftName}
                  onChange={(e) => setShiftName(e.target.value)}
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 text-xs text-adx-primary"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-[3px] bg-adx-gold px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-black"
              >
                <Plus className="h-3.5 w-3.5" /> Add Staff Member
              </button>
            </form>

            <form onSubmit={logAttendance} className="space-y-2.5 p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                Log Today&apos;s Attendance
              </p>
              <select
                value={attEmpId}
                onChange={(e) => setAttEmpId(e.target.value)}
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-2 text-xs text-adx-primary"
              >
                {(empRes.data ?? []).map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employee_code} · {emp.full_name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={attStatus}
                  onChange={(e) =>
                    setAttStatus(
                      e.target.value as "present" | "site_duty" | "half_day" | "on_leave" | "absent",
                    )
                  }
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 text-xs text-adx-primary"
                >
                  <option value="present">Present (Workshop/HQ)</option>
                  <option value="site_duty">Site Duty</option>
                  <option value="half_day">Half Day</option>
                  <option value="on_leave">On Leave</option>
                  <option value="absent">Absent</option>
                </select>
                <input
                  type="number"
                  min="0"
                  max="24"
                  step="0.5"
                  value={attHours}
                  onChange={(e) => setAttHours(e.target.value)}
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 font-mono text-xs text-adx-primary"
                />
              </div>
              {errMsg && <p className="text-xs text-[#EF4444]">{errMsg}</p>}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-[3px] border border-adx-gold/50 px-3 py-1.5 font-mono text-[10px] uppercase text-adx-gold"
              >
                Record Attendance
              </button>
            </form>
          </div>

          <div className="divide-y divide-adx-border lg:col-span-8">
            {myProfRes.data && (
              <form onSubmit={saveMyProfile} className="space-y-2.5 bg-adx-muted/30 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
                    My Linked Workforce Profile · {myProfRes.data.employee_code}
                  </p>
                  <StatusBadge status="approved" label={myProfRes.data.designation} />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    value={myPhone ?? myProfRes.data.phone_masked ?? ""}
                    onChange={(e) => setMyPhone(e.target.value)}
                    placeholder="Contact / Emergency Phone"
                    className="rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-1.5 text-xs text-adx-primary"
                  />
                  <input
                    value={mySkillsText ?? myProfRes.data.skills.join(", ")}
                    onChange={(e) => setMySkillsText(e.target.value)}
                    placeholder="Skills (comma-separated)"
                    className="rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-1.5 text-xs text-adx-primary"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    className="rounded-[3px] border border-adx-gold/60 bg-adx-gold/15 px-3 py-1 font-mono text-[10px] uppercase text-adx-gold hover:bg-adx-gold/25"
                  >
                    Update My Profile
                  </button>
                  {mySaveMsg && (
                    <span className="font-mono text-[10px] text-emerald-300">{mySaveMsg}</span>
                  )}
                </div>
              </form>
            )}

            {myProfRes.data && (
              <form onSubmit={submitLeave} className="flex flex-wrap items-center gap-2 bg-adx-bg/50 px-5 py-3">
                <span className="font-mono text-[10px] uppercase text-adx-secondary">
                  Request Leave (Bal: {myProfRes.data.leave_balance_days}d)
                </span>
                <input
                  type="date"
                  required
                  value={leaveDate}
                  onChange={(e) => setLeaveDate(e.target.value)}
                  className="rounded border border-adx-border bg-adx-card px-2 py-1 font-mono text-xs text-adx-primary"
                />
                <input
                  required
                  minLength={3}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Leave reason..."
                  className="min-w-[180px] flex-1 rounded border border-adx-border bg-adx-card px-2.5 py-1 text-xs text-adx-primary"
                />
                <button
                  type="submit"
                  className="rounded border border-adx-border px-2.5 py-1 font-mono text-[10px] uppercase text-adx-gold hover:border-adx-gold"
                >
                  Submit Leave
                </button>
              </form>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-adx-border px-5 py-3">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                  Staff Roster &amp; Onboarding Queue ({(empRes.data ?? []).length})
                </p>
                <a
                  href="/api/os/workforce/payroll-export?format=csv"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded border border-adx-gold/50 bg-adx-gold/10 px-2.5 py-1 font-mono text-[10px] uppercase text-adx-gold hover:bg-adx-gold/20"
                >
                  <Download className="h-3 w-3" /> Payroll CSV
                </a>
              </div>
              <div className="divide-y divide-adx-border">
                {(empRes.data ?? []).map((emp) => (
                  <div key={emp.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div>
                      <p className="font-mono text-xs font-semibold text-adx-gold">
                        {emp.employee_code} · {emp.full_name}
                        {emp.membership_id && (
                          <span className="ml-2 rounded border border-emerald-500/40 bg-emerald-950/30 px-1.5 py-0.5 text-[9px] text-emerald-300">
                            OS ACCOUNT LINKED
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-adx-secondary">
                        {emp.designation} · {emp.shift_name}
                        {emp.phone_masked ? ` · ${emp.phone_masked}` : ""}
                      </p>
                      {emp.skills.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {emp.skills.map((skill) => (
                            <span
                              key={skill}
                              className="rounded border border-adx-border bg-adx-bg px-1.5 py-0.5 font-mono text-[9px] text-adx-secondary"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="space-y-1 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {emp.onboarding_status && emp.onboarding_status !== "approved" && (
                          <button
                            type="button"
                            onClick={() => void approveOnboarding(emp.id)}
                            className="rounded border border-adx-gold/60 bg-adx-gold/15 px-2 py-0.5 font-mono text-[10px] uppercase text-adx-gold"
                          >
                            Approve ({emp.onboarding_status})
                          </button>
                        )}
                        <StatusBadge status={emp.is_active ? "approved" : "on-hold"} label={emp.employment_type} />
                      </div>
                      <p className="font-mono text-[10px] text-adx-secondary">
                        Leave bal: {emp.leave_balance_days}d
                      </p>
                    </div>
                  </div>
                ))}
                {(empRes.data ?? []).length === 0 && (
                  <p className="px-5 py-6 text-xs text-adx-secondary">No employee profiles created yet.</p>
                )}
              </div>

              <form onSubmit={runBulkImport} className="space-y-2 border-t border-adx-border bg-adx-bg/50 p-4">
                <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                  Bulk Roster Import (Name, Designation, full_time|contract|site_crew per line)
                </p>
                <textarea
                  rows={2}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder="Rohan Das, LED Technician, site_crew"
                  className="w-full rounded border border-adx-border bg-adx-card px-2.5 py-1.5 font-mono text-xs text-adx-primary"
                />
                <button
                  type="submit"
                  className="rounded border border-adx-border px-3 py-1 font-mono text-[10px] uppercase text-adx-gold hover:border-adx-gold"
                >
                  Import Roster Rows
                </button>
              </form>
            </div>

            <div className="p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                Recent Attendance Logs ({(attRes.data ?? []).length})
              </p>
              <div className="mt-2 divide-y divide-adx-border border border-adx-border bg-adx-bg">
                {(attRes.data ?? []).slice(0, 10).map((log) => (
                  <div key={log.id} className="flex items-center justify-between px-4 py-2 text-xs">
                    <span className="font-mono text-adx-primary">{log.log_date}</span>
                    <span className="font-mono uppercase text-adx-gold">{log.check_in_status}</span>
                    <span className="font-mono text-adx-secondary">{log.hours_worked} hrs</span>
                  </div>
                ))}
                {(attRes.data ?? []).length === 0 && (
                  <p className="px-4 py-3 text-xs text-adx-secondary">No attendance entries logged yet.</p>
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
            searchPlaceholder="Filter unit, supervisor, or code..."
          />
          <DataTable
            rows={filteredDemo}
            columns={columns}
            getRowId={(r) => r.id}
            selectedRowId={inspectorRecord?.id ?? null}
            onRowClick={(r) => openInspector(toWorkforceInspector(r))}
            viewState={viewState}
            onRecoverError={() => setViewState("demo")}
          />
        </>
      )}
    </div>
  );
}
