"use client";

import { RotateCcw } from "lucide-react";

export function ReplayIntroButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent("adxverse:replay-intro"))}
      className="inline-flex items-center gap-1.5 text-xs font-normal text-[#989EA8] transition-colors hover:text-[#E7C96D]"
    >
      <RotateCcw className="h-3 w-3" aria-hidden />
      <span>Replay intro</span>
    </button>
  );
}
