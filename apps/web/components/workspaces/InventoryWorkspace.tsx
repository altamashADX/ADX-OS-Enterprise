"use client";

import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { getModuleById } from "@/lib/modules";
import { osApiFetch } from "@/lib/os-client";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { DemoNotice } from "@/components/ui/StateView";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface LiveInventoryItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  warehouse_location: string;
  quantity_on_hand: string;
  quantity_reserved: string;
  reorder_level: string;
  avg_unit_cost: string;
}

interface LiveMovement {
  id: string;
  item_id: string;
  movement_type: string;
  quantity_delta: string;
  balance_after: string;
  reference_code: string | null;
  notes: string | null;
  created_at: string;
}

export function InventoryWorkspace() {
  const mod = getModuleById("inventory");
  const invRes = useLiveResource<LiveInventoryItem[]>("inventory/items");
  const movRes = useLiveResource<LiveMovement[]>("inventory/movements");

  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("acp");
  const [qty, setQty] = useState("25");
  const [reorder, setReorder] = useState("10");
  const [cost, setCost] = useState("3200");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const createSku = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const res = await osApiFetch("inventory/items", {
      method: "POST",
      body: JSON.stringify({
        sku,
        name,
        category,
        quantity_on_hand: Number(qty || 0),
        reorder_level: Number(reorder || 0),
        avg_unit_cost: Number(cost || 0),
      }),
    });
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { detail?: string };
      setErrMsg(b.detail || "Failed to add inventory SKU.");
      return;
    }
    setSku("");
    setName("");
    await invRes.reload();
    await movRes.reload();
  };

  const adjustStock = async (itemId: string, movementType: "issue" | "return" | "reserve") => {
    const rawQty = window.prompt(`Enter ${movementType} quantity:`, "2");
    if (!rawQty) return;
    const res = await osApiFetch(`inventory/items/${itemId}/movements`, {
      method: "POST",
      body: JSON.stringify({
        movement_type: movementType,
        quantity: Number(rawQty),
        reference_code: "STORE-OP",
      }),
    });
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { detail?: string };
      setErrMsg(b.detail || "Stock movement rejected.");
      return;
    }
    await invRes.reload();
    await movRes.reload();
  };

  return (
    <div className="w-full divide-y divide-adx-border bg-adx-card">
      <section className="relative px-4 py-4 sm:px-6">
        <div className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: mod.color }} />
        <ModuleBadge moduleId="inventory" />
        <h2 className="mt-1.5 text-lg font-bold text-adx-primary">
          Inventory Catalogue &amp; Traceable Stock Ledger
        </h2>
        <p className="mt-0.5 text-xs text-adx-secondary">
          SKUs, Kolkata warehouse balances, stock reservations, issues/returns, reorder alerts, and movement history.
        </p>
      </section>

      <LiveConnectionBanner
        authRequired={invRes.authRequired}
        error={invRes.error}
        loading={invRes.loading}
        onReload={() => {
          void invRes.reload();
          void movRes.reload();
        }}
        moduleLabel="Inventory & Store"
      />

      {invRes.authRequired ? (
        <div className="p-4 sm:p-6">
          <DemoNotice message="Previewing Store & Inventory Ledger with DEMO figures while signed out. Sign in at /os/login to manage live ADG stock movements." />
          <div className="mt-3 overflow-x-auto border border-adx-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-adx-border bg-adx-muted font-mono text-[10px] uppercase text-adx-secondary">
                <tr>
                  <th className="px-4 py-2.5">SKU (DEMO)</th>
                  <th className="px-4 py-2.5">Material</th>
                  <th className="px-4 py-2.5 text-right">On Hand</th>
                  <th className="px-4 py-2.5 text-right">Reserved</th>
                  <th className="px-4 py-2.5">Stock Health</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-adx-border">
                {[
                  { sku: "DEMO-ACP-04", name: "4mm Brushed Gold ACP Sheet (8x4)", qty: "42 sheets", res: "12", low: false },
                  { sku: "DEMO-LED-67", name: "IP67 Samsung Warm-White LED Modules", qty: "180 pcs", res: "160", low: true },
                  { sku: "DEMO-SS-304", name: "SS 304 Mirror Gauge Coil (18G)", qty: "310 kg", res: "45", low: false },
                ].map((d) => (
                  <tr key={d.sku}>
                    <td className="px-4 py-2.5 font-mono text-adx-gold">{d.sku}</td>
                    <td className="px-4 py-2.5 text-adx-primary">{d.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{d.qty}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{d.res}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={d.low ? "overdue" : "approved"} label={d.low ? "Reorder" : "Healthy"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <form onSubmit={createSku} className="space-y-3 border-b border-adx-border bg-adx-bg p-5 lg:col-span-4 lg:border-b-0 lg:border-r">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-adx-gold">
              + Register Inventory SKU
            </p>
            {errMsg && <p className="text-xs text-[#EF4444]">{errMsg}</p>}
            <input required placeholder="SKU Code (e.g. INV-ACP-4MM)" value={sku} onChange={(e) => setSku(e.target.value)} className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 font-mono text-xs text-adx-primary" />
            <input required placeholder="Material Name *" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-[3px] border border-adx-border bg-adx-card px-3 py-2 text-xs text-adx-primary">
              {["acp", "acrylic", "led_module", "power_supply", "ms_steel", "aluminium", "vinyl_media", "plywood_laminate", "hardware"].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input type="number" step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Opening" className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-1.5 font-mono text-xs text-adx-primary" />
              <input type="number" step="0.01" value={reorder} onChange={(e) => setReorder(e.target.value)} placeholder="Reorder" className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-1.5 font-mono text-xs text-adx-primary" />
              <input type="number" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="Unit INR" className="rounded-[3px] border border-adx-border bg-adx-card px-2 py-1.5 font-mono text-xs text-adx-primary" />
            </div>
            <button type="submit" className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-[3px] bg-adx-gold font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D0D0D]">
              <Plus className="h-3.5 w-3.5" /> Add SKU
            </button>
          </form>

          <div className="lg:col-span-8">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-adx-border bg-adx-muted font-mono text-[10px] uppercase text-adx-secondary">
                  <tr>
                    <th className="px-4 py-2.5">SKU</th>
                    <th className="px-4 py-2.5">Material</th>
                    <th className="px-4 py-2.5 text-right">On Hand</th>
                    <th className="px-4 py-2.5 text-right">Reserved</th>
                    <th className="px-4 py-2.5">Alert</th>
                    <th className="px-4 py-2.5 text-right">Movements</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-adx-border">
                  {(invRes.data || []).map((it) => {
                    const free = Number(it.quantity_on_hand) - Number(it.quantity_reserved);
                    const low = free <= Number(it.reorder_level);
                    return (
                      <tr key={it.id}>
                        <td className="px-4 py-2.5 font-mono text-adx-gold">{it.sku}</td>
                        <td className="px-4 py-2.5 text-adx-primary">{it.name}</td>
                        <td className="px-4 py-2.5 text-right font-mono">{it.quantity_on_hand} {it.unit}</td>
                        <td className="px-4 py-2.5 text-right font-mono">{it.quantity_reserved}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={low ? "overdue" : "approved"} label={low ? "Reorder" : "Healthy"} />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex gap-1">
                            <button type="button" onClick={() => void adjustStock(it.id, "issue")} className="rounded-[2px] border border-adx-border px-2 py-0.5 font-mono text-[10px] hover:border-adx-gold">Issue</button>
                            <button type="button" onClick={() => void adjustStock(it.id, "return")} className="rounded-[2px] border border-adx-border px-2 py-0.5 font-mono text-[10px] hover:border-adx-gold">Return</button>
                            <button type="button" onClick={() => void adjustStock(it.id, "reserve")} className="rounded-[2px] border border-adx-border px-2 py-0.5 font-mono text-[10px] hover:border-adx-gold">Reserve</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {movRes.data && movRes.data.length > 0 && (
              <div className="border-t border-adx-border p-4">
                <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                  Recent Traceable Stock Movements ({movRes.data.length})
                </p>
                <div className="space-y-1 text-xs">
                  {movRes.data.slice(0, 8).map((m) => (
                    <div key={m.id} className="flex justify-between border-b border-adx-border/50 pb-1 font-mono text-[11px]">
                      <span className="text-adx-gold">{m.movement_type.toUpperCase()} {m.reference_code ? `(${m.reference_code})` : ""}</span>
                      <span className="text-adx-primary">Δ {m.quantity_delta} · Bal {m.balance_after}</span>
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
