"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import type { InsightArticle } from "@/content/insights";
import { DIVISIONS } from "@/content/divisions";

const INSIGHT_THUMBNAILS: Record<string, string> = {
  "adx-ai": "/images/blueprint-ai-assistant.jpg",
  "adx-growth": "/images/blueprint-seo-foundation.jpg",
  "adx-digital": "/images/blueprint-ssr-platform.jpg",
  "adx-nexus": "/images/blueprint-signage-exec.jpg",
  "adx-studios": "/images/blueprint-spatial-design.jpg",
  group: "/images/hero-architecture.jpg",
};

export function InsightsFilterGrid({ articles }: { articles: InsightArticle[] }) {
  const [divisionFilter, setDivisionFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      if (divisionFilter !== "all" && a.division !== divisionFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.directAnswer.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.divisionLabel.toLowerCase().includes(q)
      );
    });
  }, [articles, divisionFilter, query]);

  return (
    <div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Filter insights by division"
        >
          <button
            type="button"
            onClick={() => setDivisionFilter("all")}
            aria-pressed={divisionFilter === "all"}
            className={`rounded-full px-4 py-2 text-xs font-medium transition-colors ${
              divisionFilter === "all"
                ? "bg-[#0D0D0D] text-white"
                : "border border-[#141518]/15 bg-white text-[#4B5059] hover:border-[#8A6B13]"
            }`}
          >
            All ({articles.length})
          </button>
          {DIVISIONS.map((d) => {
            const active = divisionFilter === d.slug;
            return (
              <button
                key={d.slug}
                type="button"
                onClick={() => setDivisionFilter(d.slug)}
                aria-pressed={active}
                className={`rounded-full px-4 py-2 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#0D0D0D] text-white"
                    : "border border-[#141518]/15 bg-white text-[#4B5059] hover:border-[#8A6B13]"
                }`}
              >
                {d.name}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#666C77]"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search insights…"
            aria-label="Search insights"
            className="w-full rounded-full border border-[#141518]/15 bg-white py-2 pr-4 pl-10 text-sm text-[#141518] placeholder-[#666C77] focus:border-[#8A6B13] focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-10 rounded-xl border border-[#141518]/10 bg-white p-10 text-center text-sm text-[#4B5059]">
          No articles match your current filter. Clear your search to explore all
          guides across the five divisions.
        </div>
      ) : (
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((article) => (
            <Link
              key={article.slug}
              href={`/insights/${article.slug}`}
              className="surface-light group flex flex-col justify-between overflow-hidden rounded-xl"
            >
              <div>
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0D0D0D]">
                  <Image
                    src={INSIGHT_THUMBNAILS[article.division] ?? "/images/blueprint-ai-assistant.jpg"}
                    alt={`${article.divisionLabel} editorial study`}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                  <span className="absolute bottom-3 left-4 font-serif text-sm italic text-[#F2DA83]">
                    {article.divisionLabel}
                  </span>
                </div>
                <div className="p-6 sm:p-7">
                  <div className="flex items-center justify-between text-xs text-[#666A73]">
                    <span className="font-medium text-[#7D6110]">{article.category}</span>
                    <span>{article.readTime}</span>
                  </div>
                  <h2 className="mt-3 text-xl font-medium text-[#141518] group-hover:text-[#8A6B13]">
                    {article.title}
                  </h2>
                  <p className="mt-3 text-sm leading-[1.68] text-[#4B5059]">
                    {article.directAnswer}
                  </p>
                </div>
              </div>
              <div className="mx-6 mb-6 flex items-center justify-between border-t border-[#141518]/8 pt-4 text-xs sm:mx-7 sm:mb-7">
                <span className="text-[#666C77]">Reviewed {article.dateReviewed}</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#141518] group-hover:text-[#8A6B13]">
                  <span>Read</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
