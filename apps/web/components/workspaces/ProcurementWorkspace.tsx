"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { FileDown, Plus } from "lucide-react";
import {
  DEMO_PROCUREMENT_RECORDS,
  type DemoProcurementRecord,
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

interface LiveSupplier {
  id: string;
  code: string;
  name: string;
  category: string;
  gstin: string | null;
  city: string | null;
}

interface LivePurchaseOrder {
  id: string;
  code: string;
  order_type: string;
  supplier_id: string | null;
  status: string;
  expected_delivery_date: string | null;
  subtotal: string;
  gst_amount: string;
  total_amount: string;
  items_json: { sku?: string; item_name: string; unit: string; qty_ordered: number; qty_received?: number; unit_price: number }[];
}

function mapPoStatus(s: string): OperationalStatus {
  if (s === "received") return "approved";
  if (s === "approved" || s === "issued") return "in-progress";
  if (s === "cancelled") return "rejected";
  if (s === "draft") return "draft";
  return "pending";
}

function toProcurementInspector(po: DemoProcurementRecord): InspectorRecord {
  return {
    id: po.id,
    code: po.code,
    title: po.category,
    subtitle: `${po.vendor} · Project ${po.projectRef}`,
    moduleId: "procurement",
    status: po.status,
    isDemo: true,
    targetHref: "/os/projects",
    targetLabel: `Inspect ${po.projectRef}`,
    sections: [
      {
        heading: "Requisition & PO Details (Demo)",
        fields: [
          { label: "PO Code", value: po.code, mono: true },
          { label: "Vendor", value: po.vendor },
          { label: "Material Spec", value: po.category },
          { label: "Linked Job", value: po.projectRef, mono: true },
          { label: "Lead Time", value: po.leadTime, mono: true },
          { label: "Amount Slot", value: po.amountDisplay, mono: true },
        ],
      },
    ],
  };
}

export function ProcurementWorkspace() {
  const mod = getModuleById("procurement");
  const {
    viewState,
    setViewState,
    openInspector,
    inspectorRecord,
    inspectParam,
  } = useWorkspace();

  const supRes = useLiveResource<LiveSupplier[]>("procurement/suppliers");
  const poRes = useLiveResource<LivePurchaseOrder[]>("procurement/orders");

  const [supName, setSupName] = useState("");
  const [supCategory, setSupCategory] = useState("ACP / Acrylic / LED");
  const [supGstin, setSupGstin] = useState("");

  const [poSupplierId, setPoSupplierId] = useState("");
  const [poItemName, setPoItemName] = useState("");
  const [poSku, setPoSku] = useState("");
  const [poQty, setPoQty] = useState("10");
  const [poPrice, setPoPrice] = useState("2500");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    if (!inspectParam) return;
    const match = DEMO_PROCUREMENT_RECORDS.find((p) => p.code === inspectParam);
    if (match) openInspector(toProcurementInspector(match));
  }, [inspectParam, openInspector]);

  const createSupplier = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const res = await osApiFetch("procurement/suppliers", {
      method: "POST",
      body: JSON.stringify({
        name: supName,
        category: supCategory,
        gstin: supGstin || null,
      }),
    });
    if (!res.ok) {
      setErrMsg("Unable to add supplier (requires procurement.requisition.create).");
      return;
    }
    setSupName("");
    setSupGstin("");
    await supRes.reload();
  };

  const createPo = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const res = await osApiFetch("procurement/orders", {
      method: "POST",
      body: JSON.stringify({
        order_type: "purchase_order",
        supplier_id: poSupplierId || supRes.data?.[0]?.id || null,
        items: [
          {
            sku: poSku || null,
            item_name: poItemName,
            unit: "nos",
            qty_ordered: Number(poQty || 1),
            unit_price: Number(poPrice || 0),
          },
        ],
      }),
    });
    if (!res.ok) {
      setErrMsg("Unable to create PO.");
      return;
    }
    setPoItemName("");
    setPoSku("");
    await poRes.reload();
  };

  const runPoAction = async (po: LivePurchaseOrder, action: "submit-approval" | "approve" | "receive-grn") => {
    setErrMsg(null);
    const body =
      action === "receive-grn"
        ? JSON.stringify({
            received_qtys: Object.fromEntries(
              po.items_json.map((it) => [it.sku || it.item_name, Math.max(0, Number(it.qty_ordered) - Number(it.qty_received || 0))]),
            ),
            notes: "Full GRN verification completed via Procurement Desk",
          })
        : undefined;
    const res = await osApiFetch(`procurement/orders/${po.id}/${action}`, {
      method: "POST",
      body,
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => null)) as { detail?: string } | null;
      setErrMsg(d?.detail || `PO action (${action}) failed.`);
      return;
    }
    await poRes.reload();
  };

  const filteredDemo = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DEMO_PROCUREMENT_RECORDS.filter((po) => {
      if (statusFilter !== "all" && po.status !== statusFilter) return false;
      if (!q) return true;
      return (
        po.code.toLowerCase().includes(q) ||
        po.vendor.toLowerCase().includes(q) ||
        po.category.toLowerCase().includes(q)
      );
    });
  }, [query, statusFilter]);

  const columns: readonly DataTableColumn<DemoProcurementRecord>[] = useMemo(
    () => [
      {
        key: "code",
        header: "PO #",
        sortable: true,
        sortValue: (r) => r.code,
        render: (r) => (
          <span className="font-mono text-xs font-semibold text-adx-gold">
            {r.code}
          </span>
        ),
      },
      {
        key: "material",
        header: "Material & Vendor",
        sortable: true,
        sortValue: (r) => r.category,
        render: (r) => (
          <div>
            <p className="font-medium text-adx-primary">{r.category}</p>
            <p className="text-[11px] text-adx-secondary">{r.vendor}</p>
          </div>
        ),
      },
      {
        key: "projectRef",
        header: "Linked Job",
        render: (r) => (
          <span className="font-mono text-xs text-adx-primary">
            {r.projectRef}
          </span>
        ),
      },
      {
        key: "leadTime",
        header: "Lead Time",
        render: (r) => (
          <span className="font-mono text-xs text-adx-secondary">
            {r.leadTime}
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

  const isLive = !poRes.authRequired && poRes.data !== null;

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div
          className="absolute inset-y-0 left-0 w-[3px]"
          style={{ backgroundColor: mod.color }}
          aria-hidden="true"
        />
        <ModuleBadge moduleId="procurement" />
        <h2 className="mt-1.5 text-lg font-bold tracking-tight text-adx-primary sm:text-xl">
          Material Requisitions, Suppliers &amp; Purchase Orders
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          Supplier directory, requisition-to-PO approval workflow, and GRN stock intake synced directly with Warehouse Inventory.
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={poRes.authRequired}
        error={poRes.error || supRes.error}
        loading={poRes.loading || supRes.loading}
        onReload={() => {
          void poRes.reload();
          void supRes.reload();
        }}
        moduleLabel="Procurement & GRN"
      />

      {isLive ? (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="divide-y divide-adx-border border-b border-adx-border bg-adx-bg lg:col-span-4 lg:border-b-0 lg:border-r">
            <form onSubmit={createSupplier} className="space-y-2.5 p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
                Register Vendor / Supplier
              </p>
              <input
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                required
                minLength={2}
                placeholder="Supplier Name (e.g. Bengal ACP Traders)"
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={supCategory}
                  onChange={(e) => setSupCategory(e.target.value)}
                  required
                  placeholder="Category"
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-2 text-xs text-adx-primary"
                />
                <input
                  value={supGstin}
                  onChange={(e) => setSupGstin(e.target.value)}
                  placeholder="GSTIN (Optional)"
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-2 font-mono text-xs uppercase text-adx-primary"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-[3px] border border-adx-border bg-adx-muted px-3 py-1.5 font-mono text-[10px] uppercase text-adx-primary hover:border-adx-gold"
              >
                <Plus className="h-3 w-3" /> Add Supplier ({(supRes.data ?? []).length})
              </button>
            </form>

            <form onSubmit={createPo} className="space-y-2.5 p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
                Raise Purchase Order
              </p>
              <select
                value={poSupplierId}
                onChange={(e) => setPoSupplierId(e.target.value)}
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-2 text-xs text-adx-primary"
              >
                <option value="">Default / Unassigned Supplier</option>
                {(supRes.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
              <input
                value={poItemName}
                onChange={(e) => setPoItemName(e.target.value)}
                required
                minLength={2}
                placeholder="Material / BOQ Item description"
                className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={poSku}
                  onChange={(e) => setPoSku(e.target.value)}
                  placeholder="Inventory SKU"
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 font-mono text-xs text-adx-primary"
                />
                <input
                  type="number"
                  min="1"
                  value={poQty}
                  onChange={(e) => setPoQty(e.target.value)}
                  placeholder="Qty"
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 font-mono text-xs text-adx-primary"
                />
                <input
                  type="number"
                  min="0"
                  value={poPrice}
                  onChange={(e) => setPoPrice(e.target.value)}
                  placeholder="Unit ₹"
                  className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-2 font-mono text-xs text-adx-primary"
                />
              </div>
              {errMsg && <p className="text-xs text-[#EF4444]">{errMsg}</p>}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-[3px] bg-adx-gold px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-black"
              >
                <Plus className="h-3.5 w-3.5" /> Issue Draft PO
              </button>
            </form>
          </div>

          <div className="lg:col-span-8">
            <div className="border-b border-adx-border px-5 py-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-secondary">
                Purchase Order Register ({(poRes.data ?? []).length})
              </p>
            </div>
            <div className="divide-y divide-adx-border">
              {(poRes.data ?? []).map((po) => (
                <div key={po.id} className="space-y-2 px-5 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-semibold text-adx-gold">
                        {po.code} · ₹{po.total_amount}
                      </p>
                      <p className="text-xs text-adx-primary">
                        {po.items_json.map((i) => `${i.item_name} (${i.qty_ordered} ${i.unit})`).join(", ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={mapPoStatus(po.status)} label={po.status} />
                      {po.status === "draft" && (
                        <button
                          type="button"
                          onClick={() => void runPoAction(po, "submit-approval")}
                          className="rounded-[2px] border border-adx-gold/50 px-2 py-1 font-mono text-[10px] uppercase text-adx-gold"
                        >
                          Submit Approval
                        </button>
                      )}
                      {(po.status === "draft" || po.status === "pending_approval") && (
                        <button
                          type="button"
                          onClick={() => void runPoAction(po, "approve")}
                          className="rounded-[2px] border border-[#16A34A]/50 px-2 py-1 font-mono text-[10px] uppercase text-[#4ADE80]"
                        >
                          Approve
                        </button>
                      )}
                      {po.status === "approved" && (
                        <button
                          type="button"
                          onClick={() => void runPoAction(po, "receive-grn")}
                          className="rounded-[2px] border border-[#3B82F6]/50 px-2 py-1 font-mono text-[10px] uppercase text-[#60A5FA]"
                        >
                          Receive Full GRN
                        </button>
                      )}
                      <a
                        href={`/api/os/procurement/orders/${po.id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-[2px] border border-adx-border px-2 py-1 font-mono text-[10px] uppercase text-adx-secondary hover:border-adx-gold hover:text-adx-gold"
                      >
                        <FileDown className="h-3 w-3" /> PO PDF
                      </a>
                    </div>
                  </div>
                </div>
              ))}
              {(poRes.data ?? []).length === 0 && (
                <p className="px-5 py-6 text-xs text-adx-secondary">No purchase orders recorded yet.</p>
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
            searchPlaceholder="Filter PO code, vendor, or material..."
            options={[
              { value: "all", label: "All" },
              { value: "pending", label: "Pending" },
              { value: "in-progress", label: "In Transit" },
              { value: "approved", label: "Approved" },
            ]}
            activeFilter={statusFilter}
            onFilterChange={setStatusFilter}
          />
          <DataTable
            rows={filteredDemo}
            columns={columns}
            getRowId={(r) => r.id}
            selectedRowId={inspectorRecord?.id ?? null}
            onRowClick={(r) => openInspector(toProcurementInspector(r))}
            viewState={viewState}
            onRecoverError={() => setViewState("demo")}
          />
        </>
      )}
    </div>
  );
}
