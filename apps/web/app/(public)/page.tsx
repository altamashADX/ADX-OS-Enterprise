import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, MapPin, Phone } from "lucide-react";
import { EnquiryForm } from "@/components/public/EnquiryForm";
import { MotionReveal } from "@/components/public/MotionReveal";
import { ProjectPhotoFrame } from "@/components/public/ProjectPhotoFrame";
import {
  ScrollStage3D,
  StickyDeckCard3D,
} from "@/components/public/ScrollMotion3D";
import {
  ADG_BUSINESS,
  BUSINESS_PILLARS,
  EXECUTION_PROCESS,
  SITE_URL,
  WHY_ADG_DIFFERENTIATORS,
} from "@/lib/adg-data";
import { ADG_GALLERY_PHOTOS } from "@/lib/adg-media";
import { MASTER_FAQS, PORTFOLIO_DOSSIERS } from "@/lib/projects-and-insights";
import {
  buildFaqJsonLd,
  buildLocalBusinessJsonLd,
  buildWebPageJsonLd,
  buildWebsiteJsonLd,
} from "@/lib/seo";

export const metadata: Metadata = {
  title: {
    absolute: "AD Graphics & Company | Signage & Interiors Kolkata",
  },
  description:
    "AD Graphics & Company (ADG) is a Kolkata design-and-build studio for LED & 3D signage, CNC jali, metal fabrication, and commercial interiors.",
  alternates: {
    canonical: `${SITE_URL}/`,
  },
  openGraph: {
    title:
      "AD Graphics & Company (ADG) | Signage, Fabrication & Interiors Kolkata",
    description:
      "Design, architectural signage, precision workshop fabrication, and commercial interior execution from Muzaffar Ahmed Street & Ripon Street, Kolkata.",
    url: `${SITE_URL}/`,
    type: "website",
    locale: "en_IN",
    siteName: ADG_BUSINESS.legalName,
    images: [
      {
        url: "/images/work/manyavar-heritage-led-fascia-kolkata.webp",
        width: 1400,
        height: 788,
        alt: "AD Graphics & Company — Architectural LED Signage Execution in Kolkata",
      },
    ],
  },
};

const HOME_FAQS = MASTER_FAQS.flatMap((group) => group.items).slice(0, 6);

const PILLAR_CARD_THEMES = [
  {
    bg: "bg-[#8C7025] text-[#090909]",
    badge: "border-[#090909]/30 bg-[#090909]/10 text-[#090909]",
    diagramTheme: "light" as const,
    cta: "bg-[#090909] text-[#EFEEE9] hover:bg-[#EFEEE9] hover:text-[#090909]",
    border: "border-[#090909]/20",
  },
  {
    bg: "bg-[#090909] text-[#EFEEE9]",
    badge: "border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#D4AF37]",
    diagramTheme: "dark" as const,
    cta: "bg-[#D4AF37] text-[#090909] hover:bg-[#EFEEE9]",
    border: "border-white/15",
  },
  {
    bg: "bg-[#FFFFFF] text-[#090909]",
    badge: "border-[#090909]/20 bg-[#EFEEE9] text-[#090909]",
    diagramTheme: "light" as const,
    cta: "bg-[#090909] text-[#EFEEE9] hover:bg-[#9B7C2D] hover:text-[#090909]",
    border: "border-[#090909]/15",
  },
] as const;

export default function HomePage() {
  const jsonLd = [
    buildLocalBusinessJsonLd(),
    buildWebsiteJsonLd(),
    buildWebPageJsonLd({
      path: "/",
      title:
        "AD Graphics & Company (ADG) | Design, Signage, Fabrication & Commercial Interiors in Kolkata",
      description:
        "Kolkata multidisciplinary design, signage, fabrication, and commercial interior execution studio.",
    }),
    buildFaqJsonLd(HOME_FAQS),
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* SECTION 01 — IMMERSIVE HERO */}
      <section className="relative overflow-hidden border-b border-white/15 bg-[#8E7223] text-[#090909]">
        <div
          className="pointer-events-none absolute inset-0 pub-grid-light opacity-55"
          aria-hidden="true"
        />

        <div className="relative mx-auto flex min-h-[calc(100vh-4rem)] max-w-[1440px] flex-col justify-between px-4 pt-8 pb-24 sm:px-6 md:pb-8 lg:px-10 lg:py-12">
          {/* Top Studio Coordinates Strip */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#090909]/20 pb-4 pub-mono text-[10px] uppercase tracking-[0.18em]">
            <span>AD GRAPHICS &amp; COMPANY · KOLKATA</span>
            <span>47B MUZAFFAR AHMED ST. · 8A RIPON ST.</span>
          </div>

          {/* Central Editorial Hero Typography */}
          <div className="my-auto py-10 lg:py-14">
            <p className="mx-auto max-w-2xl text-center text-sm font-medium leading-relaxed text-[#090909]/85 sm:text-base">
              We transform ambitious ideas into physical experiences through
              design, signage, precision fabrication and commercial interior
              execution.
            </p>

            <ScrollStage3D maxRotateX={5} maxTranslateY={18}>
              <h1 className="mt-8 text-center pub-display text-[clamp(3.25rem,11vw,9.5rem)] font-bold uppercase leading-[0.88] tracking-[-0.045em] text-[#090909]">
                CRAFTING
                <br />
                FUTURE
                <br />
                VISUALS.
              </h1>
            </ScrollStage3D>

            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <Link
                href="/quote"
                className="inline-flex items-center gap-2.5 border border-[#090909] bg-[#090909] px-7 py-4 pub-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#EFEEE9] transition-colors hover:bg-[#EFEEE9] hover:text-[#090909]"
              >
                <span>Start Your Project</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                href="/capabilities"
                className="inline-flex items-center gap-2.5 border border-[#090909]/50 bg-transparent px-7 py-4 pub-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#090909] transition-colors hover:bg-[#090909] hover:text-[#EFEEE9]"
              >
                <span>Explore Capabilities</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Bottom Architectural Aperture Bar */}
          <div className="flex flex-col items-start justify-between gap-4 border-t border-[#090909]/25 pt-5 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-4 pub-mono text-[11px] uppercase tracking-[0.15em]">
              <span>DESIGN · SIGNAGE · FABRICATION · INTERIORS</span>
            </div>

            <div className="flex items-center gap-6">
              <a
                href="#brand-statement"
                className="pub-mono text-[10px] uppercase tracking-[0.2em] text-[#090909]/80 hover:text-[#090909]"
              >
                ↓ SCROLL TO EXPLORE
              </a>

              <Link
                href="/projects"
                className="inline-flex items-center gap-2 border border-[#090909] px-4 py-2 pub-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#090909] transition-colors hover:bg-[#090909] hover:text-[#EFEEE9]"
              >
                <span>VIEW WORK</span>
                <span aria-hidden="true">▸▸▸</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 02 — BRAND STATEMENT & EDITORIAL SPLIT */}
      <section
        id="brand-statement"
        className="relative bg-[#090909] text-[#EFEEE9]"
      >
        <div className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
          <MotionReveal>
            <div className="flex items-center justify-between border-b border-white/15 pb-4 pub-mono text-[10px] uppercase tracking-[0.2em] text-[#A7A59E]">
              <span>02 · STUDIO THESIS</span>
              <span className="text-[#D4AF37]">DESIGN-AND-BUILD STUDIO</span>
            </div>

            <h2 className="mt-10 pub-display text-[clamp(2.5rem,7.2vw,6.75rem)] font-bold uppercase leading-[0.93] tracking-[-0.04em] text-[#EFEEE9]">
              FROM FIRST SKETCH
              <br />
              TO FINAL FORM.
            </h2>
          </MotionReveal>

          {/* Signature Ochre Chevron Divider Band */}
          <div
            className="my-12 overflow-hidden border-y border-white/10 py-3"
            aria-hidden="true"
          >
            <div className="flex items-center justify-between gap-3">
              {Array.from({ length: 18 }).map((_, idx) => (
                <svg
                  key={idx}
                  width="24"
                  height="14"
                  viewBox="0 0 24 14"
                  fill="none"
                  className="shrink-0 text-[#9B7C2D]"
                >
                  <path d="M0 0H24L12 14L0 0Z" fill="currentColor" />
                </svg>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <p className="pub-display text-2xl font-medium leading-snug tracking-tight text-[#EFEEE9] sm:text-3xl">
                Not a conventional print shop. A multidisciplinary design,
                engineering, and fabrication studio.
              </p>
            </div>

            <div className="lg:col-span-6 lg:col-start-7">
              <p className="text-base leading-relaxed text-[#A7A59E]">
                AD Graphics &amp; Company operates across two integrated
                Kolkata addresses—our design and planning studio at 47B, Muzaffar
                Ahmed Street and our fabrication facility at 8A, Ripon Street.
                By unifying architectural intent, material engineering,
                workshop manufacturing, and on-site installation, we remove the
                disconnect between what is designed on screen and what stands on
                site.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  href="/about"
                  className="inline-flex items-center gap-3 border border-white/30 px-6 py-3.5 pub-mono text-xs uppercase tracking-[0.18em] text-[#EFEEE9] transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#090909]"
                >
                  <span>ABOUT ADG STUDIO</span>
                  <span aria-hidden="true">▸▸▸</span>
                </Link>

                <Link
                  href="/studio"
                  className="pub-mono text-xs uppercase tracking-[0.16em] text-[#D4AF37] hover:underline"
                >
                  Inspect Studio &amp; Factory →
                </Link>
              </div>
            </div>
          </div>

          {/* Architectural Inverted-V Aperture Showcase */}
          <div className="mt-16 border-t border-white/15 pt-10">
            <div className="flex items-center justify-between pub-mono text-[10px] uppercase tracking-[0.2em] text-[#A7A59E]">
              <span>DESIGN · PRECISION</span>
              <span>KOLKATA · WEST BENGAL</span>
            </div>
            <ScrollStage3D
              maxRotateX={6}
              maxTranslateY={16}
              className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3"
            >
              <ProjectPhotoFrame
                src={ADG_GALLERY_PHOTOS[14].src}
                alt={ADG_GALLERY_PHOTOS[14].alt}
                width={ADG_GALLERY_PHOTOS[14].width}
                height={ADG_GALLERY_PHOTOS[14].height}
                code="PLR-01"
                caption="SPACES & INTERIORS · SHOWROOM FIT-OUT"
                theme="dark"
                priority
              />
              <ProjectPhotoFrame
                src={ADG_GALLERY_PHOTOS[0].src}
                alt={ADG_GALLERY_PHOTOS[0].alt}
                width={ADG_GALLERY_PHOTOS[0].width}
                height={ADG_GALLERY_PHOTOS[0].height}
                code="PLR-02"
                caption="SIGNAGE & BRANDING · LED FASCIA"
                theme="dark"
                priority
              />
              <ProjectPhotoFrame
                src={ADG_GALLERY_PHOTOS[18].src}
                alt={ADG_GALLERY_PHOTOS[18].alt}
                width={ADG_GALLERY_PHOTOS[18].width}
                height={ADG_GALLERY_PHOTOS[18].height}
                code="PLR-03"
                caption="FABRICATION & ENGINEERING · CNC JALI"
                theme="dark"
                priority
              />
            </ScrollStage3D>
          </div>
        </div>
      </section>

      {/* SECTION 03 — THREE CAPABILITIES (STACKED ARCHITECTURAL NOTCHED PANELS ON WARM PAPER) */}
      <section className="bg-[#EFEEE9] text-[#090909]">
        <div className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
          <MotionReveal>
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#090909]/15 pb-6">
              <div>
                <p className="pub-mono text-[10px] uppercase tracking-[0.2em] text-[#705717]">
                  03 · THREE STRATEGIC PILLARS
                </p>
                <h2 className="mt-2 pub-display text-[clamp(2.5rem,7vw,6.25rem)] font-bold uppercase leading-[0.9] tracking-[-0.04em]">
                  CAPABILITIES
                </h2>
              </div>

              <p className="max-w-md text-sm leading-relaxed text-[#4A4943]">
                Three integrated execution pillars bridging interior spaces,
                architectural signage systems, and custom workshop fabrication.
              </p>
            </div>
          </MotionReveal>

          <div className="mt-12 space-y-10 pb-8">
            {BUSINESS_PILLARS.map((pillar, idx) => {
              const style = PILLAR_CARD_THEMES[idx % PILLAR_CARD_THEMES.length];
              const pillarPhoto =
                idx === 0
                  ? ADG_GALLERY_PHOTOS[13]
                  : idx === 1
                    ? ADG_GALLERY_PHOTOS[2]
                    : ADG_GALLERY_PHOTOS[19];
              return (
                <StickyDeckCard3D key={pillar.id} index={idx}>
                  <article
                    className={`pub-notch-v border ${style.border} ${style.bg} p-6 pt-10 shadow-[0_24px_60px_rgba(0,0,0,0.22)] sm:p-10 sm:pt-12 lg:p-12 lg:pt-14`}
                  >
                    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
                      <div className="lg:col-span-5">
                        <ProjectPhotoFrame
                          src={pillarPhoto.src}
                          alt={pillarPhoto.alt}
                          width={pillarPhoto.width}
                          height={pillarPhoto.height}
                          code={`PILLAR ${pillar.index}`}
                          caption={pillarPhoto.title}
                          theme={style.diagramTheme}
                        />
                      </div>

                      <div className="lg:col-span-7">
                        <div className="flex flex-wrap items-center gap-3">
                          <span
                            className={`border px-2.5 py-1 pub-mono text-[10px] uppercase tracking-[0.18em] ${style.badge}`}
                          >
                            PILLAR {pillar.index}
                          </span>
                          <span className="pub-mono text-[10px] uppercase tracking-[0.16em] opacity-75">
                            {pillar.tagline}
                          </span>
                        </div>

                        <h3 className="mt-4 pub-display text-3xl font-bold tracking-tight sm:text-5xl">
                          {pillar.title}
                        </h3>

                        <p className="mt-4 text-base leading-relaxed opacity-85">
                          {pillar.description}
                        </p>

                        <ul className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {pillar.capabilities.map((cap) => (
                            <li
                              key={cap}
                              className="flex items-center gap-2 text-sm font-medium"
                            >
                              <Check
                                className="h-4 w-4 shrink-0 opacity-75"
                                aria-hidden="true"
                              />
                              <span>{cap}</span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-8 flex flex-wrap items-center gap-3">
                          <Link
                            href={`/services/${pillar.primaryServiceSlug}`}
                            className={`inline-flex items-center gap-2 px-5 py-3 pub-mono text-xs font-semibold uppercase tracking-[0.16em] transition-colors ${style.cta}`}
                          >
                            <span>Explore {pillar.shortTitle}</span>
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          </Link>

                          <Link
                            href="/capabilities"
                            className="border border-current/25 px-4 py-3 pub-mono text-[11px] uppercase tracking-[0.15em] hover:border-current"
                          >
                            Full Service Matrix
                          </Link>
                        </div>
                      </div>
                    </div>
                  </article>
                </StickyDeckCard3D>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 04 — SELECTED WORK */}
      <section className="border-t border-white/15 bg-[#10100F] text-[#EFEEE9]">
        <div className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
          <div className="flex flex-wrap items-end justify-between gap-6 border-b border-white/15 pb-6">
            <div>
              <p className="pub-mono text-[10px] uppercase tracking-[0.2em] text-[#D4AF37]">
                04 · ARCHITECTURAL DOSSIERS
              </p>
              <h2 className="mt-2 pub-display text-4xl font-bold tracking-tight sm:text-6xl">
                Selected Work &amp; Build Dossiers
              </h2>
            </div>

            <div className="flex flex-col items-start gap-2 sm:items-end">
              <p className="max-w-md text-xs leading-relaxed text-[#A7A59E] sm:text-right">
                Structured engineering dossiers across our three pillars.
                Approved site photography is added via ADX OS as client
                releases are signed off.
              </p>
              <Link
                href="/projects"
                className="inline-flex items-center gap-1.5 pub-mono text-xs uppercase tracking-[0.16em] text-[#D4AF37] hover:underline"
              >
                <span>Open Full Project Archive</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {PORTFOLIO_DOSSIERS.map((project, idx) => {
              const leadImg = project.galleryImages[0];
              return (
                <MotionReveal key={project.slug} delayMs={idx * 90}>
                  <article className="group flex h-full flex-col justify-between border border-white/15 bg-[#090909] p-6 transition-colors hover:border-[#D4AF37]/60">
                  <div>
                    {leadImg && (
                      <ProjectPhotoFrame
                        src={leadImg.src}
                        alt={leadImg.alt}
                        width={1400}
                        height={960}
                        code={project.code}
                        caption={leadImg.caption || project.category}
                        theme="dark"
                      />
                    )}

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                    <span className="pub-mono text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]">
                      {project.category}
                    </span>
                    <span className="pub-mono text-[10px] uppercase tracking-[0.14em] text-[#A7A59E]">
                      {project.location}
                    </span>
                  </div>

                  <h3 className="mt-2.5 pub-display text-2xl font-bold tracking-tight text-[#EFEEE9] group-hover:text-[#D4AF37]">
                    <Link href={`/projects/${project.slug}`}>
                      {project.title}
                    </Link>
                  </h3>

                  <p className="mt-2.5 text-sm leading-relaxed text-[#A7A59E]">
                    {project.brief}
                  </p>
                </div>

                <div className="mt-6 border-t border-white/10 pt-4">
                  <div className="flex flex-wrap gap-1.5">
                    {project.materials.slice(0, 3).map((mat) => (
                      <span
                        key={mat}
                        className="border border-white/15 bg-[#10100F] px-2.5 py-1 pub-mono text-[10px] text-[#EFEEE9]/85"
                      >
                        {mat}
                      </span>
                    ))}
                  </div>

                  <Link
                    href={`/projects/${project.slug}`}
                    className="mt-4 inline-flex items-center gap-2 pub-mono text-[11px] uppercase tracking-[0.16em] text-[#D4AF37] hover:underline"
                  >
                    <span>Inspect Technical Dossier</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
              </MotionReveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 05 — HOW WE WORK (01–06) */}
      <section className="border-t border-[#090909]/10 bg-[#EFEEE9] text-[#090909]">
        <div className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#090909]/15 pb-6">
            <div>
              <p className="pub-mono text-[10px] uppercase tracking-[0.2em] text-[#705717]">
                05 · EXECUTION METHODOLOGY
              </p>
              <h2 className="mt-2 pub-display text-4xl font-bold tracking-tight sm:text-6xl">
                How We Work
              </h2>
            </div>
            <p className="max-w-md text-sm text-[#4A4943]">
              Six disciplined stages connecting site survey, technical shop
              drawings, Ripon Street manufacturing, and site handover.
            </p>
          </div>

          <ol className="mt-10 grid grid-cols-1 gap-px border border-[#090909]/15 bg-[#090909]/15 md:grid-cols-2 lg:grid-cols-3">
            {EXECUTION_PROCESS.map((phase) => (
              <li
                key={phase.step}
                className="flex flex-col justify-between bg-[#EFEEE9] p-7 transition-colors hover:bg-[#FFFFFF]"
              >
                <div>
                  <span className="pub-mono text-xs font-semibold tracking-[0.2em] text-[#705717]">
                    {phase.step}
                  </span>
                  <h3 className="mt-3 pub-display text-2xl font-bold tracking-tight">
                    {phase.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#4A4943]">
                    {phase.summary}
                  </p>
                </div>
                <p className="mt-6 border-t border-[#090909]/10 pt-3 pub-mono text-[10px] uppercase tracking-[0.14em] text-[#090909]/75">
                  Output: {phase.deliverable}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* SECTION 06 — MANUFACTURING & STUDIO CAPABILITY */}
      <section className="border-t border-white/15 bg-[#090909] text-[#EFEEE9]">
        <div className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="pub-mono text-[10px] uppercase tracking-[0.2em] text-[#D4AF37]">
                06 · KOLKATA STUDIO &amp; WORKSHOP
              </p>
              <h2 className="mt-3 pub-display text-4xl font-bold tracking-tight sm:text-5xl">
                Studio Precision Meets Workshop Execution
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[#A7A59E]">
                Many agencies design without fabrication control, while many
                workshops fabricate without architectural planning. ADG unites
                both disciplines in central Kolkata.
              </p>

              <div className="mt-8 space-y-4">
                <div className="border border-white/15 bg-[#10100F] p-5">
                  <div className="flex items-center gap-2 pub-mono text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{ADG_BUSINESS.office.label}</span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#EFEEE9]">
                    {ADG_BUSINESS.office.full}
                  </p>
                  <p className="mt-1 text-xs text-[#A7A59E]">
                    Client consultations, concept &amp; elevation design, BOQ
                    estimation, and project coordination.
                  </p>
                </div>

                <div className="border border-white/15 bg-[#10100F] p-5">
                  <div className="flex items-center gap-2 pub-mono text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{ADG_BUSINESS.factory.label}</span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#EFEEE9]">
                    {ADG_BUSINESS.factory.full}
                  </p>
                  <p className="mt-1 text-xs text-[#A7A59E]">
                    CNC jali cutting, ACP tray grooving, 3D channel letter
                    fabrication, steel sub-frame welding, custom furniture, and
                    pre-dispatch QC.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-7">
              <ProjectPhotoFrame
                src={ADG_GALLERY_PHOTOS[20].src}
                alt={ADG_GALLERY_PHOTOS[20].alt}
                width={ADG_GALLERY_PHOTOS[20].width}
                height={ADG_GALLERY_PHOTOS[20].height}
                code="MFG-8A-01"
                caption="3D LETTER ASSEMBLY · WORKSHOP"
                theme="dark"
              />
              <ProjectPhotoFrame
                src={ADG_GALLERY_PHOTOS[21].src}
                alt={ADG_GALLERY_PHOTOS[21].alt}
                width={ADG_GALLERY_PHOTOS[21].width}
                height={ADG_GALLERY_PHOTOS[21].height}
                code="MFG-8A-02"
                caption="CUSTOM FURNITURE JOINERY · WORKSHOP"
                theme="dark"
              />
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 07 — WHY ADG */}
      <section className="border-t border-white/15 bg-[#10100F] text-[#EFEEE9]">
        <div className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-24">
          <div className="border-b border-white/15 pb-6">
            <p className="pub-mono text-[10px] uppercase tracking-[0.2em] text-[#D4AF37]">
              07 · VERIFIED DIFFERENTIATORS
            </p>
            <h2 className="mt-2 pub-display text-4xl font-bold tracking-tight sm:text-5xl">
              Why Commercial Clients &amp; Architects Choose ADG
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            {WHY_ADG_DIFFERENTIATORS.map((item) => (
              <div
                key={item.index}
                className="border border-white/15 bg-[#090909] p-7"
              >
                <span className="pub-mono text-xs text-[#D4AF37]">
                  {item.index}
                </span>
                <h3 className="mt-2.5 pub-display text-2xl font-bold tracking-tight">
                  {item.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#A7A59E]">
                  {item.detail}
                </p>
                <p className="mt-5 border-t border-white/10 pt-3 pub-mono text-[10px] uppercase tracking-[0.14em] text-[#EFEEE9]/80">
                  Basis: {item.evidence}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-col justify-between gap-6 border border-[#D4AF37]/30 bg-[#090909] p-7 sm:flex-row sm:items-center">
            <div>
              <p className="pub-mono text-[10px] uppercase tracking-[0.2em] text-[#D4AF37]">
                VERIFIED HERITAGE (1986 → 2000 → 2026) · THIRD-PARTY FEATURE
              </p>
              <h3 className="mt-2 pub-display text-2xl font-bold text-[#EFEEE9]">
                {ADG_BUSINESS.pressFeature.recognition}
              </h3>
              <p className="mt-1.5 text-sm text-[#A7A59E]">
                Featured in{" "}
                <strong className="text-[#EFEEE9]">
                  {ADG_BUSINESS.pressFeature.publication}
                </strong>{" "}
                ({ADG_BUSINESS.pressFeature.issue}) — tracing ADG&apos;s journey
                from Kolkata large-format display roots in 1986 and Asgar
                Printing (1992) to {ADG_BUSINESS.legalName} (est. 2000), led by{" "}
                {ADG_BUSINESS.proprietor}.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <a
                href={ADG_BUSINESS.pressFeature.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 border border-[#D4AF37] bg-[#D4AF37] px-5 py-3 pub-mono text-xs font-semibold uppercase tracking-[0.15em] text-[#090909] hover:bg-[#EFEEE9]"
              >
                <span>Read SiliconIndia Feature</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 08 — FAQs */}
      <section className="border-t border-[#090909]/10 bg-[#EFEEE9] text-[#090909]">
        <div className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-24">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="pub-mono text-[10px] uppercase tracking-[0.2em] text-[#705717]">
                08 · BUYER QUESTIONS
              </p>
              <h2 className="mt-2 pub-display text-4xl font-bold tracking-tight">
                Frequently Asked Questions
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#4A4943]">
                Clear, technical answers on quotations, substrates, site
                surveys, and execution across Kolkata.
              </p>
              <Link
                href="/faqs"
                className="mt-6 inline-flex items-center gap-2 border border-[#090909] px-5 py-3 pub-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#090909] hover:bg-[#090909] hover:text-[#EFEEE9]"
              >
                <span>View All FAQs</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="space-y-3 lg:col-span-8">
              {HOME_FAQS.map((faq) => (
                <details
                  key={faq.question}
                  className="group border border-[#090909]/15 bg-[#FFFFFF] p-5"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 pub-display text-lg font-semibold text-[#090909]">
                    <span>{faq.question}</span>
                    <span
                      aria-hidden="true"
                      className="pub-mono text-sm text-[#705717] transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 border-t border-[#090909]/10 pt-3 text-sm leading-relaxed text-[#4A4943]">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 09 — CONVERSION SECTION */}
      <section className="border-t border-white/15 bg-[#090909] text-[#EFEEE9]">
        <div className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <p className="pub-mono text-[10px] uppercase tracking-[0.2em] text-[#D4AF37]">
                09 · START A PROJECT
              </p>
              <h2 className="mt-3 pub-display text-[clamp(2.4rem,5vw,4.75rem)] font-bold uppercase leading-[0.94] tracking-[-0.04em]">
                LET&apos;S MAKE SOMETHING REMARKABLE.
              </h2>
              <p className="mt-5 text-base leading-relaxed text-[#A7A59E]">
                Share your storefront width, interior floor area, or
                fabrication drawings. Our Kolkata team will review feasibility
                and schedule a site measurement.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/quote"
                  className="inline-flex items-center gap-2 border border-[#D4AF37] bg-[#D4AF37] px-6 py-3.5 pub-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#090909] hover:bg-[#EFEEE9] hover:border-[#EFEEE9]"
                >
                  <span>START YOUR PROJECT</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <a
                  href={ADG_BUSINESS.phoneHref}
                  className="inline-flex items-center gap-2 border border-white/25 px-5 py-3.5 pub-mono text-xs uppercase tracking-[0.16em] text-[#EFEEE9] hover:border-[#D4AF37]"
                >
                  <Phone className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                  <span>{ADG_BUSINESS.phoneDisplay}</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <EnquiryForm
                compact
                heading="Quick Project Enquiry"
                subheading="Send your site details directly to ADG's Kolkata estimation desk."
              />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
