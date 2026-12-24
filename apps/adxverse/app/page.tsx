import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { HeroSection } from "@/components/hero/HeroSection";
import { DivisionStage } from "@/components/sections/DivisionStage";
import { SolutionConfigurator } from "@/components/sections/SolutionConfigurator";
import { SystemComparison } from "@/components/sections/SystemComparison";
import { BlueprintLedger } from "@/components/sections/BlueprintLedger";
import { FeaturedPartner } from "@/components/sections/FeaturedPartner";
import { ScrollReveal } from "@/components/motion/ScrollReveal";
import { INDUSTRIES } from "@/content/industries";
import { INSIGHTS } from "@/content/insights";
import { HOMEPAGE_FAQS } from "@/content/faqs";
import { ADXVERSE, SITE_URL } from "@/lib/site";
import { buildMetadata } from "@/lib/seo/metadata";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqPageSchema, howToSchema } from "@/lib/schema/jsonld";

export const metadata = buildMetadata({
  title: "ADXverse | Technology, Branding, AI & Engineering in India",
  description:
    "ADXverse is a five-division group delivering AI automation, growth, software, signage and interiors from Kolkata for Indian MSMEs and global clients.",
  path: "/",
});

const PUBLISHED_STANDARDS = [
  {
    name: "Core Web Vitals",
    metric: "LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1",
    detail:
      "Google publishes these 75th-percentile performance thresholds for loading speed, responsiveness and visual stability.",
    sourceLabel: "web.dev Core Web Vitals",
    href: "https://web.dev/articles/vitals",
  },
  {
    name: "Structured Entity Markup",
    metric: "9 JSON-LD schema types",
    detail:
      "Machine-readable entity graphs follow Schema.org definitions so search and AI systems identify ADXverse accurately.",
    sourceLabel: "Schema.org Vocabulary",
    href: "https://schema.org/",
  },
  {
    name: "Web Accessibility",
    metric: "WCAG 2.2 Level AA",
    detail:
      "Layouts, keyboard focus rings, contrast ratios and reduced-motion preferences follow W3C accessibility guidelines.",
    sourceLabel: "W3C WCAG 2.2",
    href: "https://www.w3.org/TR/WCAG22/",
  },
  {
    name: "Search Crawlability",
    metric: "HTTP 301 canonical apex",
    detail:
      "All www traffic permanently redirects to the apex domain with a clean sitemap following Google Search Central guidance.",
    sourceLabel: "Google Search Central",
    href: "https://developers.google.com/search/docs",
  },
  {
    name: "AI Discovery Protocol",
    metric: "llms.txt + llms-full.txt + ai.txt",
    detail:
      "Structured plain-text reference files provide verified facts to AI search tools in line with the open llms.txt proposal.",
    sourceLabel: "llmstxt.org Specification",
    href: "https://llmstxt.org/",
  },
];

const VERIFIED_FACTS_ROWS = [
  { dimension: "Operating divisions", value: "5 equal-priority divisions", note: "ADX AI, ADX Growth, ADX Digital, ADX Nexus, ADX Studios" },
  { dimension: "Future concepts", value: "3 non-operating options", note: "ADX Commerce, ADX Ventures and ADX Agri are not active" },
  { dimension: "Industries served", value: "8 dedicated sector pages", note: "Manufacturing, retail, hospitality, real estate and more" },
  { dimension: "Delivery blueprints", value: "5 documented architectures", note: "Verified client data publishes only after signed approval" },
  { dimension: "Published guides", value: "6 editorial insights", note: "Covers automation, AEO/GEO, software, signage and design" },
  { dimension: "Primary intake", value: "1 unified contact inbox", note: "contact@adxverse.com and +91 93303 88612" },
  { dimension: "Office location", value: "Kolkata 700014, India", note: "170/1 AJC Bose Road, West Bengal" },
  { dimension: "Canonical domain", value: "https://adxverse.com", note: "HTTP 301 redirect enforced from www.adxverse.com" },
];

const MARQUEE_WORDS = [
  "AI Systems",
  "Brand Growth",
  "Digital Flagships",
  "Architectural Signage",
  "Spatial Design",
  "ADX OS Initiative",
  "Kolkata → Global",
];

const OPERATING_STAGES = [
  {
    index: "01",
    label: "Services",
    headline: "Immediate commercial value",
    body: "Solving real operational, brand, software and physical execution problems—funding growth through genuine customer demand.",
  },
  {
    index: "02",
    label: "Systems",
    headline: "Repeatable solutions",
    body: "Field engagements reveal recurring friction points across Indian MSMEs and corporates that can be codified into reliable delivery systems.",
  },
  {
    index: "03",
    label: "Products",
    headline: "Proprietary IP creation",
    body: "Proven workflows mature into software products and internal operating tools—led by our ongoing ADX OS initiative.",
  },
  {
    index: "04",
    label: "Platforms",
    headline: "Industry-scale infrastructure",
    body: "Long-term ambition: connect validated products into shared platforms serving sectors far beyond Kolkata and Eastern India.",
  },
];

export default function HomePage() {
  const homeSchemas = [
    faqPageSchema(HOMEPAGE_FAQS, "/"),
    howToSchema({
      name: "How ADXverse Builds and Scales Commercial Systems",
      description:
        "ADXverse follows a four-stage operating model to turn immediate client problems into repeatable systems, proprietary products and scalable platforms.",
      pagePath: "/",
      steps: OPERATING_STAGES.map((stage) => ({
        name: `${stage.label}: ${stage.headline}`,
        text: stage.body,
      })),
    }),
  ];

  return (
    <div>
      <JsonLd data={homeSchemas} />
      {/* 00 · FULL-BLEED ARCHITECTURAL HERO + FLOATING GOLD EMBERS */}
      <HeroSection />

      {/* KINETIC GOLD-STAR MARQUEE */}
      <div
        className="editorial-marquee overflow-hidden border-y border-white/10 bg-[#0A0A0C] py-5"
        aria-hidden="true"
      >
        <div className="editorial-marquee-track items-center gap-12 pr-12">
          {[...MARQUEE_WORDS, ...MARQUEE_WORDS].map((word, idx) => (
            <span
              key={`${word}-${idx}`}
              className="flex shrink-0 items-center gap-12 whitespace-nowrap font-display text-sm uppercase tracking-[0.28em] text-[#9A9FA8]"
            >
              <span>{word}</span>
              <span className="font-serif italic text-base text-[#D4AF37]">✦</span>
            </span>
          ))}
        </div>
      </div>

      {/* 01 · UNIFIED INTERACTIVE DIVISION STAGE WITH ARCHITECTURAL PHOTOGRAPHY */}
      <DivisionStage />

      {/* 03 · INTERACTIVE "WHAT ARE YOU BUILDING?" CUSTOMER CONFIGURATOR */}
      <SolutionConfigurator />

      {/* 04 · INTERACTIVE FRAGMENTED VS CONNECTED DRAG COMPARISON */}
      <SystemComparison />

      {/* 05 · ARCHITECTURAL WHITE — MANIFESTO & 4-STAGE MODEL */}
      <section
        id="manifesto"
        className="arch-grid-light relative scroll-mt-20 bg-white text-[#0A0A0C]"
      >
        <div className="mx-auto max-w-[1600px] px-6 py-24 sm:px-10 lg:px-14 lg:py-32">
          <ScrollReveal>
            <p className="font-serif text-lg italic text-[#7D6110]">
              Operating thesis
            </p>
            <h2 className="mt-3 max-w-[18ch] font-display text-[clamp(2.2rem,4.9vw,4.6rem)] font-semibold leading-[1.03] tracking-[-0.03em] text-[#0A0A0C]">
              Not an agency silo.{" "}
              <span className="font-serif font-normal italic text-[#7D6110]">
                A living system
              </span>{" "}
              built to ship, endure and scale.
            </h2>
          </ScrollReveal>

          <div className="editorial-rule-light my-12" />

          <div className="grid gap-12 lg:grid-cols-12">
            <ScrollReveal className="lg:col-span-5">
              <p className="text-[16px] leading-[1.78] text-[#353942] sm:text-[17px]">
                Operating from 170/1 AJC Bose Road in Kolkata 700014, ADXverse
                serves Indian MSMEs across 8 core sectors with 5 equal-priority
                divisions. Every project follows a 4-stage progression from
                Services to Systems, Products and Platforms. Research from our
                live delivery model turns recurring operational bottlenecks into
                repeatable tools led by our ADX OS initiative.
              </p>
              <Link
                href="/about"
                data-cursor="Read"
                className="link-sweep mt-7 text-[14px] font-medium text-[#0A0A0C] hover:text-[#7D6110]"
              >
                <span>Read the group thesis</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </ScrollReveal>

            <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:col-span-7">
              {OPERATING_STAGES.map((stage, i) => (
                <ScrollReveal key={stage.index} delay={i * 0.05}>
                  <div id={`step-${i + 1}`} className="scroll-mt-24 border-t border-[#0A0A0C]/20 pt-5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium tabular-nums text-[#7D6110]">{stage.index}</span>
                      <span className="font-serif text-sm italic text-[#666A73]">{stage.label}</span>
                    </div>
                    <h3 className="mt-4 font-display text-xl font-medium tracking-[-0.02em] text-[#0A0A0C]">
                      {stage.headline}
                    </h3>
                    <p className="mt-2 text-sm leading-[1.68] text-[#464A52]">
                      {stage.body}
                    </p>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </div>

          {/* Monumental Typographic Industries Strip */}
          <div className="mt-24 border-t border-[#0A0A0C]/15 pt-14">
            <div className="flex flex-wrap items-end justify-between gap-4 pb-8">
              <p className="font-serif text-lg italic text-[#7D6110]">
                Industries we engineer for
              </p>
              <Link
                href="/industries"
                data-cursor="All"
                className="link-sweep text-[14px] font-medium text-[#0A0A0C] hover:text-[#7D6110]"
              >
                <span>All eight sectors</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-5 gap-y-4 sm:gap-x-8">
              {INDUSTRIES.map((ind, idx) => (
                <Link
                  key={ind.slug}
                  href={`/industries/${ind.slug}`}
                  data-cursor="Sector"
                  className="group inline-flex items-baseline gap-2.5 font-display text-[clamp(1.6rem,3.6vw,3.3rem)] font-medium leading-[1.08] tracking-[-0.03em] text-[#0A0A0C]/35 transition-all duration-300 hover:text-[#0A0A0C]"
                >
                  <span className="text-xs font-normal tabular-nums text-[#7D6110] opacity-75 group-hover:opacity-100">
                    0{idx + 1}
                  </span>
                  <span className="group-hover:font-serif group-hover:italic">
                    {ind.shortName}
                  </span>
                  {idx < INDUSTRIES.length - 1 && (
                    <span aria-hidden="true" className="ml-2 text-[#0A0A0C]/15 sm:ml-4">
                      /
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 06 · OBSIDIAN — SWISS EXECUTION / BLUEPRINT LEDGER */}
      <BlueprintLedger />

      {/* 06B · VERIFIED LIVE PARTNER SHOWCASE (RECIPROCAL LINK) */}
      <FeaturedPartner compact />

      {/* 07 · STICKY SPLIT-SCROLL — EIGHT OPERATING STANDARDS */}
      <section className="bg-[#070708] text-[#F2EFE9]">
        <div className="mx-auto max-w-[1600px] border-t border-white/10 px-6 py-24 sm:px-10 lg:px-14 lg:py-32">
          <div className="grid gap-14 lg:grid-cols-12">
            <div className="lg:sticky lg:top-28 lg:col-span-5 lg:self-start">
              <p className="font-serif text-lg italic text-[#E7C96D]">
                Our standards
              </p>
              <h2 className="mt-3 font-display text-[clamp(2.2rem,4.4vw,4rem)] font-semibold leading-[1.03] tracking-[-0.03em] text-white">
                Eight rules.{" "}
                <span className="font-serif font-normal italic text-gold-gradient">
                  Zero hype.
                </span>
              </h2>
              <p className="mt-6 max-w-md text-sm leading-[1.75] text-[#9A9FA8]">
                Every engagement follows 8 written commercial standards across
                100% of our work — software, AI automation, growth, physical
                fabrication and spatial design. According to our internal QA
                policy, 100% of scopes receive documented boundaries before work
                begins, with 0 fabricated metrics or unverified client claims.
              </p>
              <p className="mt-8 border-l border-[#D4AF37]/50 pl-4 text-xs leading-[1.7] text-[#9A9FA8]">
                Exploratory concepts such as ADX Commerce, ADX Ventures and ADX
                Agri remain future strategic options and are not currently
                operating divisions.
              </p>
            </div>

            <div className="border-t border-white/15 lg:col-span-7">
              {ADXVERSE.philosophy.map((item, idx) => (
                <ScrollReveal key={item.title} delay={idx * 0.03}>
                  <div className="grid gap-3 border-b border-white/15 py-7 sm:grid-cols-12 sm:items-baseline sm:py-8">
                    <span className="text-xs font-medium tabular-nums text-[#D4AF37] sm:col-span-2">
                      0{idx + 1}
                    </span>
                    <div className="sm:col-span-10">
                      <h3 className="font-display text-xl font-light tracking-[-0.02em] text-white sm:text-2xl">
                        {item.title}
                      </h3>
                      <p className="mt-2.5 max-w-xl text-sm leading-[1.7] text-[#A2A7B2]">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 08 · BONE ALABASTER — EDITORIAL JOURNAL, ENTITY & FAQs */}
      <section className="bg-[#F2EFE9] text-[#0A0A0C]">
        <div className="mx-auto max-w-[1600px] px-6 py-24 sm:px-10 lg:px-14 lg:py-32">
          <div className="flex flex-wrap items-end justify-between gap-6 pb-12">
            <div>
              <p className="font-serif text-lg italic text-[#7D6110]">
                Journal &amp; guides
              </p>
              <h2 className="mt-3 font-display text-[clamp(2.1rem,4.2vw,3.6rem)] font-semibold leading-[1.04] tracking-[-0.03em]">
                Direct answers,{" "}
                <span className="font-serif font-normal italic text-[#7D6110]">
                  plainly written.
                </span>
              </h2>
            </div>
            <Link
              href="/insights"
              data-cursor="Read"
              className="link-sweep text-[14px] font-medium text-[#0A0A0C] hover:text-[#7D6110]"
            >
              <span>All insights</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>

          <div className="border-t border-[#0A0A0C]/15">
            {INSIGHTS.slice(0, 4).map((article) => (
              <Link
                key={article.slug}
                href={`/insights/${article.slug}`}
                data-cursor="Read"
                className="group grid gap-4 border-b border-[#0A0A0C]/15 py-7 transition-colors hover:bg-black/[0.025] lg:grid-cols-12 lg:items-center"
              >
                <span className="font-serif text-sm italic text-[#7D6110] lg:col-span-2">
                  {article.divisionLabel}
                </span>
                <h3 className="font-display text-xl font-light tracking-[-0.02em] text-[#0A0A0C] transition-transform duration-300 group-hover:translate-x-1.5 sm:text-2xl lg:col-span-6">
                  {article.title}
                </h3>
                <p className="text-xs text-[#666A73] lg:col-span-2">
                  {article.category} · {article.readTime}
                </p>
                <div className="flex lg:col-span-2 lg:justify-end">
                  <ArrowUpRight
                    className="h-5 w-5 text-[#464A52] transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#7D6110]"
                    aria-hidden
                  />
                </div>
              </Link>
            ))}
          </div>

          <div className="mt-24 grid gap-14 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2 className="font-serif text-base italic text-[#7D6110]">
                ADXverse at a glance — verified facts
              </h2>
              <p className="mt-3 text-xs leading-[1.68] text-[#464A52]">
                Every figure below reflects the live structure of{" "}
                <a
                  href={`${SITE_URL}/`}
                  className="underline decoration-[#7D6110]/50 underline-offset-2 hover:text-[#7D6110]"
                >
                  adxverse.com
                </a>
                . ADXverse operates 5 equal-priority divisions, serves 8 sector
                pages, maintains 5 delivery blueprints and publishes 6 technical
                guides. We enforce a 100% verified-only policy on client names,
                case studies and outcomes. Future concepts — ADX Commerce, ADX
                Ventures and ADX Agri — remain 3 non-operating options.
              </p>
              <div className="mt-5 overflow-x-auto border-t border-[#0A0A0C]/15">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#0A0A0C]/15 text-[#666A73]">
                      <th scope="col" className="py-2.5 pr-3 font-medium">
                        Dimension
                      </th>
                      <th scope="col" className="py-2.5 pr-3 font-medium">
                        Verified value
                      </th>
                      <th scope="col" className="hidden py-2.5 font-medium sm:table-cell">
                        Scope note
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {VERIFIED_FACTS_ROWS.map((row) => (
                      <tr key={row.dimension} className="border-b border-[#0A0A0C]/12">
                        <th scope="row" className="py-3 pr-3 font-normal text-[#464A52]">
                          {row.dimension}
                        </th>
                        <td className="py-3 pr-3 font-medium tabular-nums text-[#0A0A0C]">
                          {row.value}
                        </td>
                        <td className="hidden py-3 text-[#666A73] sm:table-cell">
                          {row.note}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-7">
              <h2 className="font-serif text-base italic text-[#7D6110]">
                Frequently asked questions
              </h2>
              <div className="mt-6 border-t border-[#0A0A0C]/15">
                {HOMEPAGE_FAQS.map((faq) => (
                  <details
                    key={faq.question}
                    className="group border-b border-[#0A0A0C]/15 py-5"
                  >
                    <summary className="flex cursor-pointer items-center justify-between gap-4 font-display text-lg font-normal text-[#0A0A0C]">
                      <span>{faq.question}</span>
                      <Plus
                        className="faq-plus h-4 w-4 shrink-0 text-[#7D6110] transition-transform duration-200"
                        aria-hidden
                      />
                    </summary>
                    <p className="mt-3 max-w-2xl text-sm leading-[1.72] text-[#464A52]">
                      {faq.answer}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </div>

          {/* Engineering & Discovery Benchmarks (Real External Primary Sources) */}
          <div className="mt-20 border-t border-[#0A0A0C]/15 pt-12">
            <div className="flex flex-wrap items-end justify-between gap-4 pb-8">
              <div>
                <p className="font-serif text-base italic text-[#7D6110]">
                  Technical standards &amp; benchmarks
                </p>
                <h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.02em] text-[#0A0A0C] sm:text-3xl">
                  Built against published web standards.
                </h2>
              </div>
              <p className="max-w-md text-xs leading-[1.68] text-[#464A52]">
                According to Google Core Web Vitals research, fast sites target
                LCP under 2.5 s, INP under 200 ms and CLS under 0.1 at the 75th
                percentile. Our production build cut 11 homepage images from
                6,717 KB to 1,205 KB, an 82% payload reduction. All 10 key AI
                crawlers receive HTTP 200 access (100%), with W3C WCAG 2.2 AA
                accessibility standards applied across every route.
              </p>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
              {PUBLISHED_STANDARDS.map((std) => (
                <div
                  key={std.name}
                  className="flex flex-col justify-between border-t border-[#0A0A0C]/18 pt-4"
                >
                  <div>
                    <p className="text-xs font-semibold tabular-nums text-[#7D6110]">
                      {std.metric}
                    </p>
                    <h3 className="mt-2 font-display text-base font-medium text-[#0A0A0C]">
                      {std.name}
                    </h3>
                    <p className="mt-2 text-xs leading-[1.65] text-[#464A52]">
                      {std.detail}
                    </p>
                  </div>
                  <a
                    href={std.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[#0A0A0C] underline decoration-[#7D6110]/50 underline-offset-2 hover:text-[#7D6110]"
                  >
                    <span>{std.sourceLabel}</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden />
                  </a>
                </div>
              ))}
            </div>

            <div className="mt-12 grid gap-8 border-t border-[#0A0A0C]/15 pt-10 md:grid-cols-2">
              <div>
                <h3 className="font-display text-lg font-medium text-[#0A0A0C]">
                  How Indian MSMEs and corporate teams engage ADXverse
                </h3>
                <p className="mt-3 text-sm leading-[1.72] text-[#464A52]">
                  Businesses can hire 1 single division or coordinate 2 to 5
                  divisions under 1 accountable brief. Under our delivery
                  framework, every engagement passes through 4 stages:
                  discovery, architecture, execution and handover. Typical
                  multi-division work combines software engineering from ADX
                  Digital with AI workflows from ADX AI or search architecture
                  from ADX Growth. Physical rollouts pair spatial design from
                  ADX Studios with site fabrication from ADX Nexus. All
                  commercial pricing and timelines are scoped after inspecting
                  real site or workflow data, with 1 unified intake inbox at
                  contact@adxverse.com.
                </p>
              </div>
              <div>
                <h3 className="font-display text-lg font-medium text-[#0A0A0C]">
                  Measured technical readiness across search and AI systems
                </h3>
                <p className="mt-3 text-sm leading-[1.72] text-[#464A52]">
                  Modern buyers evaluate vendors across both Google Search and
                  AI answer engines. To stay verifiable, adxverse.com implements
                  9 Schema.org JSON-LD types across its routes, including
                  Organization, WebSite, FAQPage, HowTo, Service and Article
                  markup. All www traffic executes a permanent HTTP 301 redirect
                  to the single canonical apex domain. Three machine-readable
                  discovery files — llms.txt, llms-full.txt and
                  .well-known/ai.txt — give answer engines direct access to
                  verified facts. In headless Chromium tests, desktop and mobile
                  layout shift both measured 0.0000 CLS, well below Google&apos;s
                  0.1 benchmark threshold.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MONUMENTAL CLOSING CONVERSION SHOWCASE */}
      <section className="relative overflow-hidden bg-[#070708] text-[#F2EFE9]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(55% 65% at 50% 100%, rgba(212,175,55,0.16) 0%, transparent 72%)",
          }}
        />
        <div className="relative mx-auto max-w-[1600px] px-6 py-28 sm:px-10 lg:px-14 lg:py-36">
          <p className="font-serif text-lg italic text-[#E7C96D]">
            Ready when you are
          </p>
          <Link href="/contact" data-cursor="Talk" className="group mt-5 inline-block">
            <h2 className="font-display text-[clamp(2.8rem,7vw,6.4rem)] font-semibold leading-[0.98] tracking-[-0.04em] text-white transition-colors duration-300 group-hover:text-gold-gradient">
              Build with{" "}
              <span className="font-serif font-normal italic text-gold-gradient">
                ADXverse.
              </span>
            </h2>
          </Link>

          <div className="mt-12 flex flex-wrap items-center gap-8 border-t border-white/15 pt-8">
            <Link
              href="/contact"
              data-cursor="Start"
              className="group inline-flex items-center gap-3 rounded-full bg-[#F5F3EE] px-7 py-4 text-[14px] font-semibold text-[#070708] transition-colors hover:bg-[#D4AF37]"
            >
              <span>Start a conversation</span>
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>

            <a
              href={ADXVERSE.contact.whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="link-sweep text-[14px] tabular-nums text-[#D4D8E0] hover:text-[#E7C96D]"
            >
              <span>WhatsApp · {ADXVERSE.contact.phoneDisplay}</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </a>

            <a
              href={ADXVERSE.contact.publicEmailHref}
              className="link-sweep text-[14px] text-[#D4D8E0] hover:text-[#E7C96D]"
            >
              <span>{ADXVERSE.contact.publicEmail}</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
