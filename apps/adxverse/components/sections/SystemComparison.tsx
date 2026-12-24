"use client";

import { useState } from "react";
import { ArrowLeftRight, Check, X } from "lucide-react";

const FRAGMENTED_POINTS = [
  "4–5 separate agencies with conflicting brand opinions",
  "Websites built separately from SEO, AI and operations",
  "Physical signage drawings that fail on actual site conditions",
  "Owner acts as unpaid project manager across every handoff",
  "No reusable systems or proprietary IP accumulated",
];

const CONNECTED_POINTS = [
  "Five equal divisions aligned under one brand & quality bar",
  "Web, AI automation, growth & data engineered together from day one",
  "Survey-to-installation accountability across digital and physical work",
  "Single coordinated brief, honest scope boundaries and clear milestones",
  "Repeatable frameworks & ADX OS foundations built to scale",
];

export function SystemComparison() {
  const [split, setSplit] = useState(52);

  return (
    <section className="bg-[#0B0B0D] text-[#F2EFE9]">
      <div className="mx-auto max-w-[1600px] border-t border-white/10 px-6 py-24 sm:px-10 lg:px-14 lg:py-32">
        <div className="flex flex-wrap items-end justify-between gap-8 pb-12">
          <div className="max-w-3xl">
            <p className="font-serif text-lg italic text-[#E7C96D]">
              The commercial advantage
            </p>
            <h2 className="mt-3 font-display text-[clamp(2.2rem,4.5vw,4rem)] font-semibold leading-[1.03] tracking-[-0.03em] text-white">
              Why ambitious teams{" "}
              <span className="font-serif font-normal italic text-gold-gradient">
                stop juggling vendors.
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-2 text-[13px] font-light text-[#9A9FA8]">
            <ArrowLeftRight className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden />
            <span>Slide to compare models</span>
          </div>
        </div>

        {/* Interactive Split Comparison Panel */}
        <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#111216]">
          <div className="grid md:grid-cols-2">
            {/* Left — Fragmented */}
            <div
              className="p-8 sm:p-11 transition-opacity duration-300"
              style={{ opacity: split > 20 ? 1 : 0.35 }}
            >
              <p className="font-serif text-sm italic text-[#9A9FA8]">
                Conventional approach
              </p>
              <h3 className="mt-2 font-display text-2xl font-semibold text-[#C5C5C5] sm:text-3xl">
                Fragmented Vendors
              </h3>
              <ul className="mt-7 space-y-4 text-sm text-[#8E939E]">
                {FRAGMENTED_POINTS.map((pt) => (
                  <li key={pt} className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/15 text-[#787E8A]">
                      <X className="h-3 w-3" aria-hidden />
                    </span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Right — Connected ADXverse */}
            <div
              className="border-t border-white/10 bg-gradient-to-br from-[#1B170D] via-[#121316] to-[#0B0B0D] p-8 sm:p-11 md:border-t-0 md:border-l transition-opacity duration-300"
              style={{ opacity: split < 80 ? 1 : 0.55 }}
            >
              <p className="font-serif text-sm italic text-[#E7C96D]">
                The ecosystem model
              </p>
              <h3 className="mt-2 font-display text-2xl font-semibold text-white sm:text-3xl">
                One ADXverse System
              </h3>
              <ul className="mt-7 space-y-4 text-sm text-[#F2EFE9]">
                {CONNECTED_POINTS.map((pt) => (
                  <li key={pt} className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#F2DA83]">
                      <Check className="h-3 w-3" aria-hidden />
                    </span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Interactive Focus Slider */}
          <div className="border-t border-white/10 bg-[#0A0A0C] px-8 py-5 sm:px-11">
            <label htmlFor="comparison-slider" className="sr-only">
              Compare fragmented vendors with one ADXverse system
            </label>
            <div className="flex items-center gap-4">
              <span className="hidden text-xs font-light text-[#9A9FA8] sm:inline">
                Fragmented
              </span>
              <input
                id="comparison-slider"
                type="range"
                min={0}
                max={100}
                value={split}
                onChange={(e) => setSplit(Number(e.target.value))}
                className="h-[2px] flex-1 cursor-ew-resize appearance-none bg-white/20 accent-[#D4AF37]"
              />
              <span className="hidden text-xs font-medium text-[#E7C96D] sm:inline">
                ADXverse
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
