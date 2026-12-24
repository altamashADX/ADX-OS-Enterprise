import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { DIVISIONS } from "@/content/divisions";
import { ADXVERSE } from "@/lib/site";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "About ADXverse | Technology, Creativity & Engineering Group",
  description:
    "Understand ADXverse's philosophy, multi-division operating model, long-term technology vision and honest approach to solving real commercial problems.",
  path: "/about",
});

export default function AboutPage() {
  return (
    <div className="pt-20">
      {/* Dark Hero with Crisp Architectural Visual Backdrop */}
      <section className="relative overflow-hidden bg-[#0D0D0D] text-white">
        <div className="pointer-events-none absolute inset-0">
          <Image
            src="/images/hero-architecture.jpg"
            alt="ADXverse headquarters architectural direction"
            fill
            priority
            sizes="100vw"
            className="object-cover object-center opacity-28"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070708] via-[#070708]/88 to-[#070708]/55" />
        </div>
        <div className="relative mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
          <Breadcrumbs
            items={[
              { name: "Home", path: "/" },
              { name: "About", path: "/about" },
            ]}
          />
          <p className="mt-8 font-display text-xs uppercase tracking-[0.24em] text-[#E7C96D]">
            About {ADXVERSE.name}
          </p>
          <h1 className="text-hero-gradient mt-4 max-w-4xl text-4xl font-light leading-[1.08] tracking-[-0.02em] sm:text-5xl lg:text-[3.6rem]">
            {ADXVERSE.tagline}
          </h1>
          <p className="mt-6 max-w-3xl text-base leading-[1.75] text-[#C8CCD4] sm:text-lg">
            ADXverse is a technology, creativity and engineering group built to
            solve real commercial problems, develop proprietary technology and
            create scalable business systems. Rather than operating as an
            isolated single-service agency, it connects five accountable
            divisions around shared engineering standards.
          </p>
        </div>
      </section>

      {/* Architectural White — Why ADXverse Exists & Operating Model */}
      <section className="bg-white text-[#141518]">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="font-display text-xs uppercase tracking-[0.22em] text-[#8A6B13]">
                Why ADXverse Exists
              </p>
              <h2 className="mt-4 text-3xl font-light leading-[1.15] text-[#141518]">
                Bridging strategy, software and physical execution.
              </h2>
            </div>
            <div className="space-y-5 text-[15.5px] leading-[1.78] text-[#4B5059] lg:col-span-7">
              <p>
                Businesses—especially Indian MSMEs starting from Kolkata and
                Eastern India—routinely face a costly coordination gap. One
                vendor handles branding, another builds a website, a third
                attempts automation, and separate fabricators execute physical
                signage or interiors. None shares context or accountability.
              </p>
              <p>
                ADXverse addresses that gap with a deliberate progression model:
                services deliver immediate commercial value and real operational
                insight; recurring bottlenecks reveal repeatable solutions;
                validated solutions evolve into proprietary software initiatives
                such as ADX OS; and proven products create the foundation for
                scalable industry platforms over time.
              </p>
            </div>
          </div>

          <div className="editorial-rule-light my-14" />

          {/* Mission & Vision */}
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-[#141518]/10 bg-[#F4F3EF] p-8">
              <p className="font-display text-xs uppercase tracking-[0.2em] text-[#8A6B13]">
                Mission
              </p>
              <p className="mt-4 text-lg font-light leading-relaxed text-[#141518]">
                Solve real operational, brand, software and spatial problems with
                technical precision, commercial honesty and dependable execution
                across five connected divisions.
              </p>
            </div>
            <div className="rounded-xl border border-[#141518]/10 bg-[#0D0D0D] p-8 text-white">
              <p className="font-display text-xs uppercase tracking-[0.2em] text-[#E7C96D]">
                Long-Term Vision
              </p>
              <p className="mt-4 text-lg font-light leading-relaxed text-[#F0F2F5]">
                Build a credible, professionally managed technology and
                engineering group rooted in Eastern India—scaling validated
                solutions into products and platforms serving wider Indian and
                international markets.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Core Philosophy Grid */}
      <section className="bg-[#111113] text-white">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <p className="font-display text-xs uppercase tracking-[0.22em] text-[#E7C96D]">
            Operating Principles
          </p>
          <h2 className="mt-3 text-3xl font-light text-white">
            The philosophy guiding every division
          </h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ADXVERSE.philosophy.map((p, idx) => (
              <div key={p.title} className="surface-panel rounded-xl p-6">
                <span className="font-display text-xs tracking-[0.2em] text-[#D4AF37]">
                  0{idx + 1}
                </span>
                <h3 className="mt-4 text-base font-medium text-white">
                  {p.title}
                </h3>
                <p className="mt-2 text-xs leading-[1.68] text-[#989EA8]">
                  {p.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Divisions & Future Strategic Opportunities */}
      <section className="bg-[#F4F3EF] text-[#141518]">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <p className="font-display text-xs uppercase tracking-[0.22em] text-[#8A6B13]">
            Current Structure
          </p>
          <h2 className="mt-3 text-3xl font-light text-[#141518]">
            Five currently operating, equal-priority divisions
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {DIVISIONS.map((div) => (
              <Link
                key={div.slug}
                href={`/businesses/${div.slug}`}
                className="surface-light group flex flex-col justify-between rounded-xl p-5"
              >
                <div>
                  <span className="font-display text-xs tracking-[0.2em] text-[#8A6B13]">
                    {div.index}
                  </span>
                  <h3 className="mt-3 text-base font-medium text-[#141518] group-hover:text-[#8A6B13]">
                    {div.name}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4B5059]">
                    {div.shortTagline}
                  </p>
                </div>
                <ArrowRight className="mt-4 h-4 w-4 text-[#8A6B13]" />
              </Link>
            ))}
          </div>

          <div className="mt-14 rounded-xl border border-[#141518]/12 bg-white p-7 sm:p-8">
            <p className="font-display text-xs uppercase tracking-[0.2em] text-[#666C77]">
              Long-Term Exploratory Options
            </p>
            <h3 className="mt-2 text-xl font-medium text-[#141518]">
              Future opportunities (not currently operating divisions)
            </h3>
            <p className="mt-2 max-w-3xl text-sm text-[#4B5059]">
              Our group architecture preserves room to expand into adjacent
              domains once operational demand and verified capabilities justify
              it. The following names represent exploratory future concepts only:
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              {ADXVERSE.futureOpportunities.map((item) => (
                <div
                  key={item.name}
                  className="rounded-lg border border-dashed border-[#141518]/20 bg-[#F4F3EF] p-4"
                >
                  <p className="text-sm font-medium text-[#141518]">{item.name}</p>
                  <p className="mt-1 text-xs text-[#666C77]">{item.note}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-14 flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-[#0D0D0D] p-8 text-white sm:p-10">
            <div>
              <h2 className="text-2xl font-light">
                Want to explore working with ADXverse?
              </h2>
              <p className="mt-2 text-sm text-[#B8BEC9]">
                Based at {ADXVERSE.contact.address.full} · {ADXVERSE.contact.phoneDisplay}
              </p>
            </div>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 rounded-[4px] bg-white px-6 py-3 text-sm font-semibold text-[#0D0D0D] hover:bg-[#E7C96D]"
            >
              <span>Start a Conversation</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
