import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { DIVISIONS } from "@/content/divisions";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { DivisionIcon } from "@/components/divisions/DivisionIcon";
import { EcosystemExplorer } from "@/components/sections/EcosystemExplorer";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Our Businesses — Five Core Divisions | ADXverse",
  description:
    "Explore the five equal-priority divisions of ADXverse: ADX AI, ADX Growth, ADX Digital, ADX Nexus and ADX Studios.",
  path: "/businesses",
});

export default function BusinessesPage() {
  return (
    <div className="pt-20">
      <section className="relative overflow-hidden bg-[#0D0D0D] text-white">
        <div className="pointer-events-none absolute inset-0">
          <Image
            src="/images/blueprint-ssr-platform.jpg"
            alt="ADXverse five-division digital and engineering ecosystem"
            fill
            priority
            sizes="100vw"
            className="object-cover opacity-32"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070708] via-[#070708]/86 to-[#070708]/55" />
        </div>
        <div className="relative mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
          <Breadcrumbs
            items={[
              { name: "Home", path: "/" },
              { name: "Businesses", path: "/businesses" },
            ]}
          />
          <p className="mt-8 font-display text-xs uppercase tracking-[0.24em] text-[#E7C96D]">
            The ADXverse Ecosystem
          </p>
          <h1 className="text-hero-gradient mt-4 max-w-3xl text-4xl font-light leading-[1.08] tracking-[-0.02em] sm:text-5xl">
            Five equal divisions. One coherent system.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-[1.72] text-[#C5C5C5]">
            Engage a single specialist division to solve an immediate problem,
            or coordinate multiple capabilities under unified accountability.
          </p>
        </div>
      </section>

      {/* Interactive 3D Architectural Explorer */}
      <EcosystemExplorer />

      {/* Crisp Comparison Guide on Alabaster */}
      <section className="bg-[#F4F3EF] text-[#141518]">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <p className="font-display text-xs uppercase tracking-[0.22em] text-[#8A6B13]">
            Division Directory
          </p>
          <h2 className="mt-3 text-3xl font-light text-[#141518]">
            Find the division that fits your objective
          </h2>

          <div className="mt-10 space-y-5">
            {DIVISIONS.map((division) => (
              <article
                key={division.slug}
                className="surface-light grid gap-6 rounded-xl p-7 lg:grid-cols-12 lg:items-center sm:p-8"
              >
                <div className="lg:col-span-5">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#141518]/10 bg-[#F4F3EF]">
                      <DivisionIcon
                        iconKey={division.iconKey}
                        className="h-5 w-5 text-[#8A6B13]"
                      />
                    </span>
                    <div>
                      <p className="font-display text-[11px] uppercase tracking-[0.2em] text-[#8A6B13]">
                        Division {division.index}
                      </p>
                      <h3 className="text-2xl font-light text-[#141518]">
                        {division.name}
                      </h3>
                    </div>
                  </div>
                  <p className="mt-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#666C77]">
                    {division.shortTagline}
                  </p>
                  <p className="mt-3 text-sm leading-[1.7] text-[#4B5059]">
                    {division.directAnswer}
                  </p>
                </div>

                <div className="lg:col-span-5">
                  <p className="font-display text-[10.5px] uppercase tracking-[0.2em] text-[#666C77]">
                    Core Capabilities
                  </p>
                  <ul className="mt-3 grid gap-2 text-sm text-[#2E3239] sm:grid-cols-2">
                    {division.subservices.map((sub) => (
                      <li key={sub.slug} className="flex items-start gap-2">
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#8A6B13]" />
                        <span>{sub.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-3 lg:col-span-2 lg:items-end">
                  <Link
                    href={`/businesses/${division.slug}`}
                    className="inline-flex w-fit items-center gap-2 rounded-[4px] bg-[#0D0D0D] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#8A6B13]"
                  >
                    <span>Explore</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href={`/contact?division=${division.slug}`}
                    className="inline-flex w-fit items-center gap-1 text-xs font-medium text-[#8A6B13] hover:text-[#141518]"
                  >
                    <span>Enquire</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <div className="mt-12 flex flex-col justify-between gap-6 rounded-xl border border-[#8A6B13]/30 bg-[#0D0D0D] p-7 text-white sm:flex-row sm:items-center sm:p-8">
            <div>
              <p className="font-display text-[11px] uppercase tracking-[0.22em] text-[#E7C96D]">
                Proprietary Group Infrastructure
              </p>
              <h3 className="mt-2 text-2xl font-light text-white">
                ADX OS — Enterprise Operating System
              </h3>
              <p className="mt-1.5 max-w-2xl text-sm text-[#B8BCC6]">
                Explore the 17-module operational platform uniting CRM, BOQ estimation, fabrication, procurement, site reporting, and Tally XML billing across ADXverse.
              </p>
            </div>
            <Link
              href="/adx-os"
              className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-[#D4AF37] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#070708] hover:bg-[#E7C96D]"
            >
              <span>Explore ADX OS</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
