"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, CheckCircle2 } from "lucide-react";

interface GoalOption {
  id: string;
  label: string;
  shortLabel: string;
  divisionSlug: "adx-ai" | "adx-growth" | "adx-digital" | "adx-nexus" | "adx-studios";
  divisionName: string;
  pairedWith: string;
  serviceParam: string;
  image: string;
  headline: string;
  description: string;
  deliverables: string[];
  ctaLabel: string;
}

const GOALS: GoalOption[] = [
  {
    id: "automate",
    label: "Automate repetitive operations & enquiries",
    shortLabel: "Automate Operations",
    divisionSlug: "adx-ai",
    divisionName: "ADX AI",
    pairedWith: "ADX Digital",
    serviceParam: "Business Process Automation",
    image: "/images/division-ai.jpg",
    headline: "Turn manual bottlenecks into grounded, reliable systems.",
    description:
      "We map what should stay deterministic and where AI genuinely saves hours—deploying grounded assistants, enquiry routing and CRM bridges with human review intact.",
    deliverables: [
      "Operational bottleneck & automation audit",
      "Grounded assistant built on approved docs",
      "CRM, email & workflow API integration",
    ],
    ctaLabel: "Scope an AI Workflow",
  },
  {
    id: "acquire",
    label: "Grow visibility, brand authority & leads",
    shortLabel: "Acquire Customers",
    divisionSlug: "adx-growth",
    divisionName: "ADX Growth",
    pairedWith: "ADX Digital",
    serviceParam: "AEO & GEO Strategy",
    image: "/images/division-growth.jpg",
    headline: "Turn search and brand trust into qualified enquiries.",
    description:
      "We align positioning, technical SEO, AEO/GEO answer architecture and conversion pathways so buyers discover you clearly across Google Search and AI assistants.",
    deliverables: [
      "Brand positioning & messaging hierarchy",
      "Intent-mapped SEO, AEO & GEO architecture",
      "Conversion tracking & enquiry attribution",
    ],
    ctaLabel: "Plan a Growth System",
  },
  {
    id: "build",
    label: "Build an extraordinary website or custom software",
    shortLabel: "Build Web / Software",
    divisionSlug: "adx-digital",
    divisionName: "ADX Digital",
    pairedWith: "ADX AI",
    serviceParam: "Website Development",
    image: "/images/division-digital.jpg",
    headline: "Ship digital products that make competitors look outdated.",
    description:
      "From flagship websites crafted to acquire high-value clients to custom internal portals and API infrastructure—engineered for speed, security and long-term scale.",
    deliverables: [
      "Bespoke Next.js / TypeScript flagship or app",
      "Progressive 3D & high-craft motion design",
      "Validated APIs, security headers & analytics",
    ],
    ctaLabel: "Build a Digital Platform",
  },
  {
    id: "physical",
    label: "Brand a building, storefront or physical site",
    shortLabel: "Signage & Fabrication",
    divisionSlug: "adx-nexus",
    divisionName: "ADX Nexus",
    pairedWith: "ADX Studios",
    serviceParam: "Corporate Signage & LED Branding",
    image: "/images/division-nexus.jpg",
    headline: "Engineer your brand into durable physical architecture.",
    description:
      "Site survey through fabrication and installation: ACP cladding, illuminated LED signage, precision CNC cutting and cohesive wayfinding systems built to weather reality.",
    deliverables: [
      "Measured site survey & shop drawings",
      "ACP, acrylic, metal & LED specifications",
      "Controlled fabrication & coordinated install",
    ],
    ctaLabel: "Discuss Signage Scope",
  },
  {
    id: "spaces",
    label: "Design a flagship interior or visual direction",
    shortLabel: "Interiors & Visuals",
    divisionSlug: "adx-studios",
    divisionName: "ADX Studios",
    pairedWith: "ADX Nexus",
    serviceParam: "Commercial & Corporate Interiors",
    image: "/images/division-studios.jpg",
    headline: "Design spaces and visuals people remember immediately.",
    description:
      "Commercial offices, showrooms, hospitality venues and visual identity—aligning circulation, lighting, physical finish boards and turnkey execution seamlessly.",
    deliverables: [
      "2D space planning & zoning architecture",
      "3D architectural & material visualisation",
      "Lighting direction & execution coordination",
    ],
    ctaLabel: "Plan a Spatial Project",
  },
];

export function SolutionConfigurator() {
  const [selectedId, setSelectedId] = useState(GOALS[2].id); // Default to Build Web / Software — matches user intent
  const active = GOALS.find((g) => g.id === selectedId) ?? GOALS[0];

  return (
    <section
      id="configurator"
      className="relative overflow-hidden bg-[#F2EFE9] text-[#0A0A0C]"
    >
      <div className="mx-auto max-w-[1600px] px-6 py-24 sm:px-10 lg:px-14 lg:py-32">
        <div className="max-w-3xl">
          <p className="font-serif text-lg italic text-[#7D6110]">
            Scope Finder
          </p>
          <h2 className="mt-3 font-display text-[clamp(2.2rem,4.6vw,4.1rem)] font-semibold leading-[1.02] tracking-[-0.03em]">
            What are you{" "}
            <span className="font-serif font-normal italic text-[#7D6110]">
              building next?
            </span>
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-[1.7] text-[#464A52]">
            Select your primary business goal to immediately see the recommended
            division, paired capability, typical deliverables, and a pre-filled
            project brief.
          </p>
        </div>

        {/* Selector pills */}
        <div
          role="tablist"
          aria-label="Select business goal"
          className="mt-10 flex flex-wrap gap-2.5"
        >
          {GOALS.map((goal) => {
            const isActive = goal.id === active.id;
            return (
              <button
                key={goal.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setSelectedId(goal.id)}
                data-cursor="Select"
                className={`rounded-full px-5 py-2.5 text-[13.5px] font-medium whitespace-nowrap transition-all duration-300 ${
                  isActive
                    ? "bg-[#0A0A0C] text-[#F2EFE9] shadow-lg"
                    : "border border-[#0A0A0C]/18 bg-white/75 text-[#353942] hover:border-[#7D6110] hover:text-[#0A0A0C]"
                }`}
              >
                {goal.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Active Result Showcase — Cinematic Split */}
        <div
          role="tabpanel"
          className="mt-10 grid overflow-hidden rounded-2xl border border-[#0A0A0C]/12 bg-[#0B0B0D] text-[#F2EFE9] shadow-[0_32px_90px_-32px_rgba(10,10,12,0.45)] lg:grid-cols-12"
        >
          {/* Visual Plate */}
          <div className="relative min-h-[300px] overflow-hidden sm:min-h-[380px] lg:col-span-6 lg:min-h-[470px]">
            <Image
              key={active.image}
              src={active.image}
              alt={`${active.divisionName} concept architectural visual`}
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover transition-transform duration-700 ease-out hover:scale-105"
            />
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(7,7,8,0.12) 0%, rgba(7,7,8,0.72) 100%)",
              }}
            />
            <div className="absolute inset-x-6 bottom-5 flex items-center justify-between text-xs text-[#E5E7EB]">
              <span className="font-serif text-sm italic text-[#F2DA83]">
                Recommended · {active.divisionName}
              </span>
              <span className="opacity-80">Concept direction</span>
            </div>
          </div>

          {/* Actionable Commercial Brief */}
          <div className="flex flex-col justify-between p-8 sm:p-11 lg:col-span-6">
            <div>
              <div className="flex flex-wrap items-center gap-3 text-[13px]">
                <span className="rounded-full border border-[#D4AF37]/50 bg-[#D4AF37]/12 px-3.5 py-1 font-medium text-[#F2DA83]">
                  Lead: {active.divisionName}
                </span>
                <span className="text-[#9A9FA8]">
                  Pairs with {active.pairedWith}
                </span>
              </div>

              <h3 className="mt-6 font-display text-2xl font-semibold leading-[1.15] tracking-[-0.02em] text-white sm:text-[2rem]">
                {active.headline}
              </h3>

              <p className="mt-4 text-sm leading-[1.74] text-[#C5C5C5] sm:text-[15px]">
                {active.description}
              </p>

              <ul className="mt-7 space-y-3 border-t border-white/12 pt-6 text-sm text-[#E5E7EB]">
                {active.deliverables.map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]"
                      aria-hidden
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-9 flex flex-wrap items-center gap-5">
              <Link
                href={`/contact?division=${active.divisionSlug}`}
                data-cursor="Start"
                className="group inline-flex items-center gap-2.5 rounded-full bg-[#F5F3EE] px-6 py-3.5 text-[13.5px] font-semibold text-[#070708] transition-colors hover:bg-[#D4AF37]"
              >
                <span>{active.ctaLabel}</span>
                <ArrowUpRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden
                />
              </Link>

              <Link
                href={`/businesses/${active.divisionSlug}`}
                className="link-sweep text-[13.5px] font-normal text-[#D4D8E0] hover:text-[#F2DA83]"
              >
                <span>Explore {active.divisionName}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
