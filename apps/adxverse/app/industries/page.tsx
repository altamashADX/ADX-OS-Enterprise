import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { INDUSTRIES } from "@/content/industries";
import { getDivisionBySlug } from "@/content/divisions";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Industries We Serve | ADXverse",
  description:
    "Explore how ADXverse supports manufacturing, retail, hospitality, real estate, healthcare, education, corporate spaces and MSMEs across Kolkata, Eastern India and India.",
  path: "/industries",
});

export default function IndustriesPage() {
  return (
    <div className="pt-20">
      <section className="relative overflow-hidden bg-[#0D0D0D] text-white">
        <div className="pointer-events-none absolute inset-0">
          <Image
            src="/images/division-nexus.jpg"
            alt="Contemporary commercial architecture representing industries served"
            fill
            priority
            sizes="100vw"
            className="object-cover opacity-34"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070708] via-[#070708]/86 to-[#070708]/52" />
        </div>
        <div className="relative mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
          <Breadcrumbs
            items={[
              { name: "Home", path: "/" },
              { name: "Industries", path: "/industries" },
            ]}
          />
          <p className="mt-8 font-display text-xs uppercase tracking-[0.24em] text-[#E7C96D]">
            Industries &amp; Buyer Sectors
          </p>
          <h1 className="text-hero-gradient mt-4 max-w-3xl text-4xl font-light leading-[1.08] tracking-[-0.02em] sm:text-5xl">
            Multi-division capability mapped to real industry requirements.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-[1.72] text-[#C5C5C5]">
            Every sector faces a distinct mix of operational, visibility,
            software and physical-environment challenges. Explore how ADXverse
            combines relevant divisions for eight core sectors.
          </p>
        </div>
      </section>

      <section className="bg-[#F4F3EF] text-[#141518]">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <div className="grid gap-6 md:grid-cols-2">
            {INDUSTRIES.map((industry, idx) => (
              <Link
                key={industry.slug}
                href={`/industries/${industry.slug}`}
                className="surface-light group flex flex-col justify-between rounded-xl p-7 sm:p-8"
              >
                <div>
                  <div className="flex items-center justify-between font-display text-xs tracking-[0.2em]">
                    <span className="text-[#8A6B13]">0{idx + 1}</span>
                    <span className="text-[#666C77]">{industry.shortName}</span>
                  </div>
                  <h2 className="mt-4 text-2xl font-light text-[#141518] group-hover:text-[#8A6B13]">
                    {industry.name}
                  </h2>
                  <p className="mt-3 text-sm leading-[1.7] text-[#4B5059]">
                    {industry.summary}
                  </p>

                  <div className="mt-5 flex flex-wrap gap-1.5">
                    {industry.relevantDivisions.map((slug) => {
                      const d = getDivisionBySlug(slug);
                      return (
                        <span
                          key={slug}
                          className="rounded-full border border-[#141518]/12 bg-[#F4F3EF] px-2.5 py-1 text-[11px] font-medium text-[#2E3239]"
                        >
                          {d?.name ?? slug}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#141518]/8 pt-4 text-xs font-semibold text-[#141518] group-hover:text-[#8A6B13]">
                  <span>Explore {industry.shortName} approach</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
                </div>
              </Link>
            ))}
          </div>

          <div className="mt-16 flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-[#0D0D0D] p-8 text-white sm:p-10">
            <div className="max-w-xl">
              <h2 className="text-2xl font-light">
                Operating in a specialised or cross-sector vertical?
              </h2>
              <p className="mt-2 text-sm text-[#B8BEC9]">
                Share your operational brief and we will confirm which ADXverse
                divisions can contribute credibly.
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
