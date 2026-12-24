"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Plus, RotateCcw, Trash2 } from "lucide-react";

interface Zone {
  id: number;
  label: string;
  width: number;
  height: number;
  qty: number;
}

const SQFT_PER_SQM = 10.7639;
const STD_ACP_SHEET_SQFT = 32; // Standard 8 ft × 4 ft ACP sheet

export function SignageAreaEstimator() {
  const [unit, setUnit] = useState<"ft" | "m">("ft");
  const [wastagePct, setWastagePct] = useState<number>(12);
  const [zones, setZones] = useState<Zone[]>([
    { id: 1, label: "Main Fascia", width: 20, height: 4, qty: 1 },
  ]);

  function addZone() {
    setZones((prev) => [
      ...prev,
      { id: Date.now(), label: `Panel ${prev.length + 1}`, width: 8, height: 4, qty: 1 },
    ]);
  }

  function updateZone(id: number, field: keyof Zone, value: string | number) {
    setZones((prev) =>
      prev.map((z) =>
        z.id === id
          ? {
              ...z,
              [field]:
                field === "label"
                  ? String(value)
                  : Math.max(0, Number(value) || 0),
            }
          : z,
      ),
    );
  }

  function removeZone(id: number) {
    setZones((prev) => (prev.length > 1 ? prev.filter((z) => z.id !== id) : prev));
  }

  function reset() {
    setUnit("ft");
    setWastagePct(12);
    setZones([{ id: 1, label: "Main Fascia", width: 20, height: 4, qty: 1 }]);
  }

  const toFt = (v: number) => (unit === "ft" ? v : v * 3.28084);

  const computed = zones.map((z) => {
    const wFt = toFt(z.width);
    const hFt = toFt(z.height);
    const areaSqFt = wFt * hFt * z.qty;
    const perimeterFt = 2 * (wFt + hFt) * z.qty;
    return { ...z, areaSqFt, perimeterFt };
  });

  const netSqFt = computed.reduce((sum, z) => sum + z.areaSqFt, 0);
  const netSqM = netSqFt / SQFT_PER_SQM;
  const grossSqFt = netSqFt * (1 + wastagePct / 100);
  const sheetsNeeded = Math.ceil(grossSqFt / STD_ACP_SHEET_SQFT);
  const totalPerimeterFt = computed.reduce((sum, z) => sum + z.perimeterFt, 0);

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Inputs */}
      <div className="surface-panel rounded-xl p-6 sm:p-8 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <h2 className="text-lg font-medium text-white">Facade / signage panels</h2>
            <p className="mt-1 text-xs text-[#9A9FA8]">
              Add one or more wall, fascia or board sections to calculate material area.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUnit("ft")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                unit === "ft"
                  ? "bg-[#D4AF37] text-[#070708]"
                  : "border border-white/20 text-[#C5C5C5] hover:border-white/40"
              }`}
            >
              Feet (ft)
            </button>
            <button
              type="button"
              onClick={() => setUnit("m")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                unit === "m"
                  ? "bg-[#D4AF37] text-[#070708]"
                  : "border border-white/20 text-[#C5C5C5] hover:border-white/40"
              }`}
            >
              Meters (m)
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {zones.map((z) => (
            <div
              key={z.id}
              className="grid gap-3 rounded-lg border border-white/10 bg-black/25 p-4 sm:grid-cols-12 sm:items-end"
            >
              <label className="block sm:col-span-4">
                <span className="text-[11px] text-[#9A9FA8]">Section name</span>
                <input
                  type="text"
                  value={z.label}
                  onChange={(e) => updateZone(z.id, "label", e.target.value)}
                  className="mt-1 w-full rounded-md border border-white/15 bg-[#0D0D0F] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[11px] text-[#9A9FA8]">Width ({unit})</span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={z.width}
                  onChange={(e) => updateZone(z.id, "width", e.target.value)}
                  className="mt-1 w-full rounded-md border border-white/15 bg-[#0D0D0F] px-3 py-2 text-sm tabular-nums text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[11px] text-[#9A9FA8]">Height ({unit})</span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={z.height}
                  onChange={(e) => updateZone(z.id, "height", e.target.value)}
                  className="mt-1 w-full rounded-md border border-white/15 bg-[#0D0D0F] px-3 py-2 text-sm tabular-nums text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[11px] text-[#9A9FA8]">Qty</span>
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={z.qty}
                  onChange={(e) => updateZone(z.id, "qty", e.target.value)}
                  className="mt-1 w-full rounded-md border border-white/15 bg-[#0D0D0F] px-3 py-2 text-sm tabular-nums text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </label>
              <div className="flex justify-end sm:col-span-2">
                <button
                  type="button"
                  onClick={() => removeZone(z.id)}
                  disabled={zones.length === 1}
                  aria-label={`Remove ${z.label}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/15 text-[#9A9FA8] transition-colors hover:border-red-400/50 hover:text-red-300 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={addZone}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-4 py-2 text-xs font-medium text-[#F2DA83] hover:bg-[#D4AF37]/20"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              <span>Add section</span>
            </button>
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 text-xs text-[#9A9FA8] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              <span>Reset</span>
            </button>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[#C5C5C5]">
            <span>Cutting wastage allowance:</span>
            <select
              value={wastagePct}
              onChange={(e) => setWastagePct(Number(e.target.value))}
              className="rounded-md border border-white/15 bg-[#0D0D0F] px-2.5 py-1.5 text-xs tabular-nums text-white"
            >
              <option value={8}>8% (straight runs)</option>
              <option value={12}>12% (typical fascia)</option>
              <option value={15}>15% (returns &amp; grooves)</option>
              <option value={20}>20% (complex cuts)</option>
            </select>
          </label>
        </div>
      </div>

      {/* Results */}
      <div className="flex flex-col justify-between rounded-xl border border-[#D4AF37]/30 bg-gradient-to-br from-[#19150B] via-[#111216] to-[#0B0B0D] p-6 sm:p-8 lg:col-span-5">
        <div>
          <p className="font-serif text-base italic text-[#E7C96D]">
            Material planning estimate
          </p>
          <div className="mt-6 space-y-5">
            <div className="border-b border-white/12 pb-4">
              <p className="text-xs text-[#9A9FA8]">Net signage / cladding area</p>
              <p className="mt-1 font-display text-4xl font-semibold tabular-nums text-white">
                {netSqFt.toFixed(1)} <span className="text-lg font-normal text-[#9A9FA8]">sq ft</span>
              </p>
              <p className="mt-1 text-xs tabular-nums text-[#9A9FA8]">
                ({netSqM.toFixed(2)} sq m)
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-white/10 bg-black/30 p-4">
                <p className="text-[11px] text-[#9A9FA8]">Gross area (+{wastagePct}%)</p>
                <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#F2DA83]">
                  {grossSqFt.toFixed(1)} <span className="text-xs font-normal">sq ft</span>
                </p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/30 p-4">
                <p className="text-[11px] text-[#9A9FA8]">8×4 ft ACP sheets</p>
                <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#F2DA83]">
                  {sheetsNeeded} <span className="text-xs font-normal">sheets</span>
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-black/30 p-4">
              <p className="text-[11px] text-[#9A9FA8]">
                Total perimeter (edge trim / silicone / LED profile reference)
              </p>
              <p className="mt-1 font-display text-xl font-semibold tabular-nums text-white">
                {totalPerimeterFt.toFixed(1)} <span className="text-xs font-normal text-[#9A9FA8]">linear ft</span>
              </p>
            </div>
          </div>

          <p className="mt-5 text-[11.5px] leading-[1.6] text-[#9A9FA8]">
            Planning estimate only based on standard 8×4 ft (32 sq ft) ACP
            sheets. Actual sheet count, sub-frame weight, scaffolding, LED load
            and pricing are confirmed after a measured site survey.
          </p>
        </div>

        <Link
          href="/contact?division=adx-nexus"
          className="mt-7 inline-flex items-center justify-center gap-2 rounded-full bg-[#F5F3EE] px-6 py-3.5 text-sm font-semibold text-[#070708] transition-colors hover:bg-[#D4AF37]"
        >
          <span>Request a measured quote from ADX Nexus</span>
          <ArrowUpRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
