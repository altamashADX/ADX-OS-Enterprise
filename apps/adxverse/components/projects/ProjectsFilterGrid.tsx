"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { CapabilityBlueprint } from "@/content/projects";
import { DIVISIONS } from "@/content/divisions";

export function ProjectsFilterGrid({
  blueprints,
}: {
  blueprints: CapabilityBlueprint[];
}) {
  const [selected, setSelected] = useState<string>("all");

  const filtered =
    selected === "all"
      ? blueprints
      : blueprints.filter((bp) => bp.division === selected);

  return (
    <div>
      {/* Division Filter Bar */}
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Filter delivery blueprints by division"
      >
        <button
          type="button"
          onClick={() => setSelected("all")}
          aria-pressed={selected === "all"}
          className={`rounded-full px-4 py-2 text-xs font-medium transition-colors ${
            selected === "all"
              ? "bg-[#0D0D0D] text-white"
              : "border border-[#141518]/15 bg-white text-[#4B5059] hover:border-[#8A6B13] hover:text-[#141518]"
          }`}
        >
          All Divisions ({blueprints.length})
        </button>
        {DIVISIONS.map((d) => {
          const active = selected === d.slug;
          return (
            <button
              key={d.slug}
              type="button"
              onClick={() => setSelected(d.slug)}
              aria-pressed={active}
              className={`rounded-full px-4 py-2 text-xs font-medium transition-colors ${
                active
                  ? "bg-[#0D0D0D] text-white"
                  : "border border-[#141518]/15 bg-white text-[#4B5059] hover:border-[#8A6B13] hover:text-[#141518]"
              }`}
            >
              {d.name}
            </button>
          );
        })}
      </div>

      {/* Filtered Grid */}
      <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((bp) => (
          <Link
            key={bp.id}
            href={`/projects/${bp.slug}`}
            className="surface-light group flex flex-col justify-between overflow-hidden rounded-xl"
          >
            <div>
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0D0D0D]">
                <Image
                  src={bp.image}
                  alt={`${bp.title} concept visual study`}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                <span className="absolute bottom-3 left-4 font-serif text-sm italic text-[#F2DA83]">
                  {bp.divisionLabel}
                </span>
              </div>
              <div className="p-6 sm:p-7">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#7D6110]">{bp.industryLabel}</span>
                <span className="text-[#666A73]">Concept visual</span>
              </div>
              <h2 className="mt-3 text-xl font-medium text-[#141518] group-hover:text-[#8A6B13]">
                {bp.title}
              </h2>
              <p className="mt-3 text-sm leading-[1.68] text-[#4B5059]">
                {bp.summary}
              </p>

              <ul className="mt-5 space-y-1.5 border-t border-[#141518]/8 pt-4 text-xs text-[#4B5059]">
                {bp.scopeOutline.map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <span className="h-1 w-1 shrink-0 rounded-full bg-[#8A6B13]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              </div>
            </div>

            <div className="mx-6 mb-6 flex items-center justify-between border-t border-[#141518]/8 pt-4 text-xs sm:mx-7 sm:mb-7">
              <span className="text-[#666C77]">Approval pending</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#141518] group-hover:text-[#8A6B13]">
                <span>Inspect Blueprint</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
