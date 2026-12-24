import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CheckCircle2, Plus } from "lucide-react";

const DIVISION_PHOTOS: Record<Division["slug"], string> = {
  "adx-ai": "/images/division-ai.jpg",
  "adx-growth": "/images/division-growth.jpg",
  "adx-digital": "/images/division-digital.jpg",
  "adx-nexus": "/images/division-nexus.jpg",
  "adx-studios": "/images/division-studios.jpg",
};
import { getDivisionBySlug, type Division } from "@/content/divisions";
import { INDUSTRIES } from "@/content/industries";
import { CAPABILITY_BLUEPRINTS } from "@/content/projects";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { serviceSchema } from "@/lib/schema/jsonld";
import { DivisionIcon } from "@/components/divisions/DivisionIcon";
import {
  DivisionHeroVisual,
  DivisionSpecialtyMatrix,
} from "@/components/divisions/DivisionVisuals";

const DIVISION_THEMES: Record<
  Division["slug"],
  {
    heroDark: boolean;
    heroBg: string;
    heroGrid: string;
    label: string;
    matrixHeading: string;
    matrixEyebrow: string;
    matrixBg: string;
  }
> = {
  "adx-ai": {
    heroDark: true,
    heroBg: "bg-[#0D0D0D] text-white",
    heroGrid: "arch-grid-dark",
    label: "Neural Systems Lab",
    matrixEyebrow: "Architecture Matrix",
    matrixHeading: "How automation, grounded AI and agents differ in scope",
    matrixBg: "bg-[#0D0D0D] text-white",
  },
  "adx-growth": {
    heroDark: false,
    heroBg: "bg-white text-[#141518]",
    heroGrid: "arch-grid-light",
    label: "Editorial Strategy Monograph",
    matrixEyebrow: "Growth Disciplines",
    matrixHeading: "Connecting SEO, AEO, GEO and conversion into one system",
    matrixBg: "bg-[#ECEEF1] text-[#141518]",
  },
  "adx-digital": {
    heroDark: true,
    heroBg: "bg-[#0F1216] text-white",
    heroGrid: "arch-grid-dark",
    label: "Engineering Blueprint",
    matrixEyebrow: "Solution Comparison",
    matrixHeading: "Choosing the right digital architecture for your workflow",
    matrixBg: "bg-[#F4F3EF] text-[#141518]",
  },
  "adx-nexus": {
    heroDark: true,
    heroBg: "bg-[#151310] text-white",
    heroGrid: "arch-grid-dark",
    label: "Fabrication & Material Studio",
    matrixEyebrow: "Material Specification",
    matrixHeading: "Common substrates and engineered signage systems",
    matrixBg: "bg-[#F4F3EF] text-[#141518]",
  },
  "adx-studios": {
    heroDark: false,
    heroBg: "bg-[#F4F3EF] text-[#141518]",
    heroGrid: "arch-grid-light",
    label: "Spatial Gallery Exhibition",
    matrixEyebrow: "Studio Discipline",
    matrixHeading: "Balancing spatial proportion, visual craft and execution",
    matrixBg: "bg-[#ECEEF1] text-[#141518]",
  },
};

export function DivisionPageTemplate({ division }: { division: Division }) {
  const theme = DIVISION_THEMES[division.slug];
  const related = division.relatedSlugs
    .map((slug) => getDivisionBySlug(slug))
    .filter((d): d is Division => Boolean(d));
  const relevantIndustries = INDUSTRIES.filter((ind) =>
    ind.relevantDivisions.includes(division.slug),
  ).slice(0, 4);
  const divisionBlueprints = CAPABILITY_BLUEPRINTS.filter(
    (bp) => bp.division === division.slug,
  );

  const isHeroDark = theme.heroDark;

  return (
    <div className="pt-20">
      <JsonLd data={serviceSchema(division)} />

      {/* Distinct Division Hero */}
      <section className={`relative overflow-hidden ${theme.heroBg}`}>
        <div className={`${theme.heroGrid} pointer-events-none absolute inset-0 opacity-60`} />
        <div className="relative mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-12 lg:py-20">
          {isHeroDark ? (
            <Breadcrumbs
              items={[
                { name: "Home", path: "/" },
                { name: "Businesses", path: "/businesses" },
                { name: division.name, path: `/businesses/${division.slug}` },
              ]}
            />
          ) : (
            <nav aria-label="Breadcrumb" className="text-xs text-[#666C77]">
              <ol className="flex flex-wrap items-center gap-2">
                <li>
                  <Link href="/" className="hover:text-[#141518]">
                    Home
                  </Link>
                </li>
                <li aria-hidden>/</li>
                <li>
                  <Link href="/businesses" className="hover:text-[#141518]">
                    Businesses
                  </Link>
                </li>
                <li aria-hidden>/</li>
                <li className="font-medium text-[#8A6B13]">{division.name}</li>
              </ol>
            </nav>
          )}

          <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border ${
                    isHeroDark
                      ? "border-[#D4AF37]/40 bg-[#D4AF37]/10"
                      : "border-[#8A6B13]/30 bg-[#8A6B13]/8"
                  }`}
                >
                  <DivisionIcon
                    iconKey={division.iconKey}
                    className={`h-5 w-5 ${isHeroDark ? "text-[#E7C96D]" : "text-[#8A6B13]"}`}
                  />
                </span>
                <span
                  className={`font-display text-xs font-medium uppercase tracking-[0.22em] ${
                    isHeroDark ? "text-[#E7C96D]" : "text-[#8A6B13]"
                  }`}
                >
                  {division.eyebrow}
                </span>
                <span
                  className={`rounded-full border px-3 py-0.5 font-display text-[10px] uppercase tracking-[0.16em] ${
                    isHeroDark
                      ? "border-white/15 text-[#B8BEC9]"
                      : "border-[#141518]/15 text-[#4B5059]"
                  }`}
                >
                  {theme.label}
                </span>
              </div>

              <h1
                className={`mt-6 text-4xl font-light leading-[1.07] tracking-[-0.025em] sm:text-5xl lg:text-[3.6rem] ${
                  isHeroDark ? "text-hero-gradient" : "text-[#141518]"
                }`}
              >
                {division.h1}
              </h1>

              <p
                className={`mt-6 max-w-2xl text-base leading-[1.74] sm:text-lg ${
                  isHeroDark ? "text-[#C8CCD4]" : "text-[#4B5059]"
                }`}
              >
                {division.directAnswer}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  href={`/contact?division=${division.slug}`}
                  className={`inline-flex items-center gap-2 rounded-[4px] px-6 py-3.5 text-sm font-semibold transition-colors ${
                    isHeroDark
                      ? "bg-white text-[#0D0D0D] hover:bg-[#E7C96D]"
                      : "bg-[#0D0D0D] text-white hover:bg-[#8A6B13]"
                  }`}
                >
                  <span>{division.ctaLabel}</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden />
                </Link>
                <a
                  href="#capabilities"
                  className={`text-sm font-medium underline underline-offset-4 ${
                    isHeroDark
                      ? "text-[#E7C96D] hover:text-white"
                      : "text-[#141518] hover:text-[#8A6B13]"
                  }`}
                >
                  View core capabilities
                </a>
              </div>
            </div>

            <div className="space-y-5 lg:col-span-5">
              <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-black/10 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.45)]">
                <Image
                  src={DIVISION_PHOTOS[division.slug]}
                  alt={`${division.name} architectural concept photography`}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
              </div>
              <DivisionHeroVisual slug={division.slug} />
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid — contrasting surface */}
      <section
        id="capabilities"
        className={isHeroDark ? "bg-white text-[#141518]" : "bg-[#0D0D0D] text-white"}
      >
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <p
            className={`font-display text-xs uppercase tracking-[0.22em] ${
              isHeroDark ? "text-[#8A6B13]" : "text-[#E7C96D]"
            }`}
          >
            What {division.name} Covers
          </p>
          <h2 className="mt-3 text-3xl font-light tracking-[-0.02em]">
            Core service capabilities
          </h2>

          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {division.subservices.map((sub, idx) => (
              <article
                key={sub.slug}
                className={`rounded-xl p-6 sm:p-8 ${
                  isHeroDark ? "surface-light" : "surface-panel"
                }`}
              >
                <span
                  className={`font-display text-xs tracking-[0.2em] ${
                    isHeroDark ? "text-[#8A6B13]" : "text-[#D4AF37]"
                  }`}
                >
                  0{idx + 1}
                </span>
                <h3 className="mt-3 text-xl font-medium">{sub.title}</h3>
                <p
                  className={`mt-2.5 text-sm leading-relaxed ${
                    isHeroDark ? "text-[#2E3239]" : "text-[#D4D8E0]"
                  }`}
                >
                  {sub.summary}
                </p>
                <p
                  className={`mt-3 text-sm leading-relaxed ${
                    isHeroDark ? "text-[#4B5059]" : "text-[#989EA8]"
                  }`}
                >
                  {sub.details}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Division-Specific Domain Matrix */}
      <section className={theme.matrixBg}>
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <div className="max-w-2xl">
            <p
              className={`font-display text-xs uppercase tracking-[0.22em] ${
                theme.matrixBg.includes("0D0D0D") ? "text-[#E7C96D]" : "text-[#8A6B13]"
              }`}
            >
              {theme.matrixEyebrow}
            </p>
            <h2 className="mt-3 text-3xl font-light tracking-[-0.02em]">
              {theme.matrixHeading}
            </h2>
          </div>

          <div className="mt-8">
            <DivisionSpecialtyMatrix slug={division.slug} />
          </div>
        </div>
      </section>

      {/* Who it helps, problems solved, process */}
      <section className="bg-[#111113] text-white">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="surface-panel rounded-xl p-7 sm:p-8">
              <h2 className="text-xl font-medium text-white">
                Who should engage {division.name}?
              </h2>
              <ul className="mt-5 space-y-3 text-sm leading-relaxed text-[#C8CCD4]">
                {division.whoItHelps.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]"
                      aria-hidden
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="surface-panel rounded-xl p-7 sm:p-8">
              <h2 className="text-xl font-medium text-white">
                Commercial problems solved
              </h2>
              <ul className="mt-5 space-y-3 text-sm leading-relaxed text-[#C8CCD4]">
                {division.problemsSolved.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D4AF37]"
                      aria-hidden
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-16">
            <p className="font-display text-xs uppercase tracking-[0.22em] text-[#E7C96D]">
              Delivery Process
            </p>
            <h2 className="mt-3 text-3xl font-light text-white">
              How work moves from brief to handover
            </h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {division.process.map((phase) => (
                <div key={phase.step} className="surface-panel rounded-xl p-6">
                  <span className="font-display text-xs tracking-[0.22em] text-[#E7C96D]">
                    {phase.step}
                  </span>
                  <h3 className="mt-3 text-base font-medium text-white">
                    {phase.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#989EA8]">
                    {phase.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Cost Factors, Blueprints, Industries & FAQs on crisp white */}
      <section className="bg-white text-[#141518]">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-[#141518]/10 bg-[#F4F3EF] p-7 sm:p-8 lg:col-span-7">
              <h2 className="text-xl font-medium text-[#141518]">
                What affects project cost?
              </h2>
              <p className="mt-2 text-sm text-[#4B5059]">
                Commercial proposals are prepared only after reviewing confirmed
                requirements. Primary factors include:
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-[#2E3239]">
                {division.costFactors.map((factor) => (
                  <li key={factor} className="flex items-start gap-2.5">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8A6B13]"
                      aria-hidden
                    />
                    <span>{factor}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-[#141518]/10 bg-[#0D0D0D] p-7 text-white sm:p-8 lg:col-span-5">
              <h2 className="text-xl font-medium text-white">
                Scope &amp; verification note
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#C5C5C5]">
                {division.limitationsNote}
              </p>
              {divisionBlueprints.map((bp) => (
                <Link
                  key={bp.slug}
                  href={`/projects/${bp.slug}`}
                  className="mt-6 flex items-center justify-between rounded-lg border border-white/15 bg-white/[0.04] px-4 py-3 text-xs font-medium text-[#E7C96D] hover:border-[#D4AF37]"
                >
                  <span>Inspect Blueprint: {bp.title}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
                </Link>
              ))}
            </div>
          </div>

          {/* Relevant Industries */}
          <div className="mt-16">
            <p className="font-display text-xs uppercase tracking-[0.22em] text-[#8A6B13]">
              Relevant Sectors
            </p>
            <h2 className="mt-3 text-2xl font-light text-[#141518]">
              Industries frequently engaging {division.name}
            </h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {relevantIndustries.map((ind) => (
                <Link
                  key={ind.slug}
                  href={`/industries/${ind.slug}`}
                  className="surface-light rounded-xl p-5"
                >
                  <h3 className="text-sm font-medium text-[#141518]">
                    {ind.shortName}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4B5059]">
                    {ind.tagline}
                  </p>
                </Link>
              ))}
            </div>
          </div>

          {/* FAQs */}
          <div className="mt-16">
            <p className="font-display text-xs uppercase tracking-[0.22em] text-[#8A6B13]">
              Frequently Asked Questions
            </p>
            <h2 className="mt-3 text-2xl font-light text-[#141518] sm:text-3xl">
              Common questions about {division.name}
            </h2>
            <div className="mt-6 divide-y divide-[#141518]/10 rounded-xl border border-[#141518]/10 bg-white">
              {division.faqs.map((faq) => (
                <details key={faq.question} className="group p-5 sm:p-6">
                  <summary className="flex cursor-pointer items-center justify-between gap-4 text-base font-medium text-[#141518]">
                    <span>{faq.question}</span>
                    <Plus
                      className="faq-plus h-4 w-4 shrink-0 text-[#8A6B13] transition-transform duration-200"
                      aria-hidden
                    />
                  </summary>
                  <p className="mt-3 text-sm leading-[1.7] text-[#4B5059]">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Related Divisions + CTA */}
      <section className="bg-[#0D0D0D] text-white">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-display text-xs uppercase tracking-[0.22em] text-[#989EA8]">
                Connected Capabilities
              </p>
              <h2 className="mt-2 text-2xl font-light text-white">
                Divisions often paired with {division.name}
              </h2>
            </div>
            <Link
              href="/businesses"
              className="text-sm text-[#E7C96D] hover:text-white"
            >
              View all five divisions →
            </Link>
          </div>

          <div className="mt-7 grid gap-4 md:grid-cols-2">
            {related.map((rel) => (
              <Link
                key={rel.slug}
                href={`/businesses/${rel.slug}`}
                className="surface-panel group flex items-center justify-between rounded-xl p-6 transition-colors hover:border-[#D4AF37]/50"
              >
                <div className="flex items-center gap-4">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03]">
                    <DivisionIcon
                      iconKey={rel.iconKey}
                      className="h-5 w-5 text-[#E7C96D]"
                    />
                  </span>
                  <div>
                    <h3 className="text-lg font-medium text-white">{rel.name}</h3>
                    <p className="text-sm text-[#989EA8]">{rel.shortTagline}</p>
                  </div>
                </div>
                <ArrowRight
                  className="h-5 w-5 text-[#989EA8] transition-transform group-hover:translate-x-1 group-hover:text-[#E7C96D]"
                  aria-hidden
                />
              </Link>
            ))}
          </div>

          <div className="mt-14 flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-r from-[#18150D] via-[#131417] to-[#0E0F12] p-8 sm:p-10">
            <div>
              <h3 className="text-2xl font-light text-white">
                Ready to discuss a {division.name} requirement?
              </h3>
              <p className="mt-2 text-sm text-[#B8BEC9]">
                Share your objective and constraints for an honest scope review.
              </p>
            </div>
            <Link
              href={`/contact?division=${division.slug}`}
              className="inline-flex items-center gap-2 rounded-[4px] bg-white px-6 py-3 text-sm font-semibold text-[#0D0D0D] hover:bg-[#E7C96D]"
            >
              <span>{division.ctaLabel}</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
