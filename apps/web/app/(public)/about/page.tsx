import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { PageHero } from "@/components/public/PageHero";
import {
  ADG_BUSINESS,
  BUSINESS_PILLARS,
  SITE_URL,
  WHY_ADG_DIFFERENTIATORS,
} from "@/lib/adg-data";
import {
  buildLeadershipJsonLd,
  buildLocalBusinessJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo";

export const metadata: Metadata = {
  title: "About AD Graphics & Company",
  description:
    "Learn how AD Graphics & Company operates as a multidisciplinary design, signage, fabrication, and commercial interior studio in Kolkata.",
  alternates: { canonical: `${SITE_URL}/about` },
  openGraph: {
    title: "About AD Graphics & Company | ADG Kolkata",
    description:
      "Multidisciplinary design, signage, precision fabrication, and commercial interior execution studio in Kolkata.",
    url: `${SITE_URL}/about`,
  },
};

export default function AboutPage() {
  const jsonLd = [
    buildLocalBusinessJsonLd(),
    ...buildLeadershipJsonLd(),
    buildWebPageJsonLd({
      path: "/about",
      title: "About AD Graphics & Company",
      description:
        "Multidisciplinary design, architectural signage, fabrication, and commercial interior execution company in Kolkata.",
    }),
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <PageHero
        eyebrow="ABOUT ADG · KOLKATA"
        title="A DESIGN-AND-BUILD STUDIO ENGINEERED FOR PHYSICAL EXECUTION."
        description="AD Graphics & Company is not a conventional printing shop or signage broker. We bridge creative planning, technical engineering, workshop fabrication, and site installation."
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "About ADG", path: "/about" },
        ]}
      />

      <section className="bg-[#EFEEE9] text-[#090909]">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="pub-mono text-[10px] uppercase tracking-[0.2em] text-[#705717]">
                IDENTITY &amp; POSITIONING
              </p>
              <h2 className="mt-3 pub-display text-3xl font-bold tracking-tight sm:text-4xl">
                Why Design, Fabrication, and Interiors Belong Under One Roof
              </h2>
            </div>

            <div className="space-y-5 text-base leading-relaxed text-[#4A4943] lg:col-span-7">
              <p>
                Commercial environments often fracture across disconnected
                parties: an interior designer draws features that a local site
                carpenter struggles to detail, while an external signage vendor
                bolts illuminated boards onto finished facades without checking
                sub-frames or driver access.
              </p>
              <p>
                <strong className="text-[#090909]">
                  {ADG_BUSINESS.legalName}
                </strong>{" "}
                was structured to eliminate that handoff gap. From our design
                and commercial office at{" "}
                <strong className="text-[#090909]">
                  {ADG_BUSINESS.office.full}
                </strong>{" "}
                and our fabrication workshop at{" "}
                <strong className="text-[#090909]">
                  {ADG_BUSINESS.factory.full}
                </strong>
                , we oversee every phase from site survey and shop drawings to
                CNC routing, metalwork, interior execution, and final commissioning.
              </p>
              <div className="border-l-2 border-[#9B7C2D] bg-[#FFFFFF] p-5 text-sm text-[#090909]">
                <p className="pub-mono text-[10px] uppercase tracking-[0.18em] text-[#705717]">
                  OWNERSHIP, LINEAGE &amp; RECOGNITION (E-E-A-T)
                </p>
                <p className="mt-2 leading-relaxed text-[#4A4943]">
                  Tracing hands-on display roots back to{" "}
                  <strong className="text-[#090909]">1986</strong> (film
                  promotional artwork in Kolkata),{" "}
                  <strong className="text-[#090909]">1992</strong> (Asgar
                  Printing), and establishing the{" "}
                  <strong className="text-[#090909]">
                    {ADG_BUSINESS.legalName}
                  </strong>{" "}
                  identity in <strong className="text-[#090909]">2000</strong>{" "}
                  (expanded across signage &amp; brand environments in{" "}
                  <strong className="text-[#090909]">2003–2004</strong>), the
                  studio is led by Founder &amp; Proprietor{" "}
                  <strong className="text-[#090909]">
                    {ADG_BUSINESS.proprietor}
                  </strong>
                  . Recognized in{" "}
                  <a
                    href={ADG_BUSINESS.pressFeature.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#090909] underline decoration-[#9B7C2D] underline-offset-4 hover:text-[#705717]"
                  >
                    {ADG_BUSINESS.pressFeature.publication} (
                    {ADG_BUSINESS.pressFeature.issue})
                  </a>{" "}
                  among the{" "}
                  <strong className="text-[#090909]">
                    {ADG_BUSINESS.pressFeature.recognition}
                  </strong>
                  .
                </p>
              </div>
            </div>
          </div>

          <div className="mt-16 grid grid-cols-1 gap-6 md:grid-cols-3">
            {BUSINESS_PILLARS.map((pillar) => (
              <div
                key={pillar.id}
                className="border border-[#090909]/15 bg-[#FFFFFF] p-7"
              >
                <span className="pub-mono text-xs text-[#705717]">
                  PILLAR {pillar.index}
                </span>
                <h3 className="mt-2 pub-display text-2xl font-bold">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm text-[#4A4943]">{pillar.tagline}</p>
                <ul className="mt-5 space-y-2 border-t border-[#090909]/10 pt-4">
                  {pillar.capabilities.map((cap) => (
                    <li key={cap} className="flex items-center gap-2 text-xs font-medium">
                      <Check className="h-3.5 w-3.5 text-[#705717]" aria-hidden="true" />
                      <span>{cap}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-white/15 bg-[#090909] text-[#EFEEE9]">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
          <h2 className="pub-display text-3xl font-bold tracking-tight sm:text-4xl">
            Operating Principles
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {WHY_ADG_DIFFERENTIATORS.map((item) => (
              <div
                key={item.index}
                className="border border-white/15 bg-[#10100F] p-6"
              >
                <span className="pub-mono text-xs text-[#D4AF37]">
                  {item.index}
                </span>
                <h3 className="mt-2 pub-display text-xl font-bold">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#A7A59E]">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-12 flex flex-wrap gap-4">
            <Link
              href="/studio"
              className="inline-flex items-center gap-2 border border-[#D4AF37] bg-[#D4AF37] px-6 py-3.5 pub-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#090909]"
            >
              <span>Explore Our Studio &amp; Factory</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/quote"
              className="inline-flex items-center gap-2 border border-white/25 px-6 py-3.5 pub-mono text-xs uppercase tracking-[0.16em] text-[#EFEEE9] hover:border-[#D4AF37]"
            >
              <span>Request a Quotation</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
