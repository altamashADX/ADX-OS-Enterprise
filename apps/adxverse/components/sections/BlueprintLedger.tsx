import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { CAPABILITY_BLUEPRINTS } from "@/content/projects";

export function BlueprintLedger() {
  return (
    <section className="bg-[#0B0B0D] text-[#F2EFE9]">
      <div className="mx-auto max-w-[1600px] px-6 py-24 sm:px-10 lg:px-14 lg:py-32">
        <div className="flex flex-wrap items-end justify-between gap-8 pb-12">
          <div className="max-w-3xl">
            <p className="font-serif text-lg italic text-[#E7C96D]">
              Execution ledger
            </p>
            <h2 className="mt-3 font-display text-[clamp(2.2rem,4.6vw,4.1rem)] font-semibold leading-[1.03] tracking-[-0.03em] text-white">
              Delivery{" "}
              <span className="font-serif font-normal italic text-gold-gradient">
                blueprints.
              </span>
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-[1.7] text-[#A2A7B2]">
              Client names, photography and measured outcomes are published only
              after signed verification. Inspect the active engineering and
              creative architectures across every division.
            </p>
          </div>

          <Link
            href="/projects"
            data-cursor="Archive"
            className="link-sweep text-[13.5px] font-medium text-[#F2EFE9] hover:text-[#E7C96D]"
          >
            <span>Open full archive</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>

        {/* Pure Swiss Editorial Ledger Rows */}
        <div className="border-t border-white/15">
          {CAPABILITY_BLUEPRINTS.map((bp, idx) => (
            <Link
              key={bp.slug}
              href={`/projects/${bp.slug}`}
              data-cursor="View"
              className="group grid gap-4 border-b border-white/15 py-7 transition-colors hover:bg-white/[0.025] sm:py-8 lg:grid-cols-12 lg:items-center lg:gap-6"
            >
              <span className="text-xs font-medium tabular-nums text-[#787E8A] transition-colors group-hover:text-[#E7C96D] lg:col-span-1">
                0{idx + 1}
              </span>

              <div className="lg:col-span-5">
                <h3 className="font-display text-xl font-medium tracking-[-0.02em] text-white transition-transform duration-300 group-hover:translate-x-1.5 sm:text-2xl">
                  {bp.title}
                </h3>
              </div>

              <p className="text-sm leading-relaxed text-[#9A9FA8] lg:col-span-3">
                {bp.divisionLabel} · {bp.industryLabel}
              </p>

              <div className="flex items-center justify-between gap-4 lg:col-span-3 lg:justify-end">
                <div className="relative hidden aspect-[16/10] w-28 overflow-hidden rounded-md border border-white/12 sm:block">
                  <Image
                    src={bp.image}
                    alt={`${bp.title} thumbnail`}
                    fill
                    sizes="112px"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <span className="text-xs font-light text-[#8E939E] lg:hidden">
                  Blueprint · Ready
                </span>
                <ArrowUpRight
                  className="h-5 w-5 text-[#9A9FA8] transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#E7C96D]"
                  aria-hidden
                />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
