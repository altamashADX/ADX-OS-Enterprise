import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { INDUSTRIES, getIndustryBySlug } from "@/content/industries";
import { getDivisionBySlug } from "@/content/divisions";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { DivisionIcon } from "@/components/divisions/DivisionIcon";
import { buildMetadata } from "@/lib/seo/metadata";

export function generateStaticParams() {
  return INDUSTRIES.map((ind) => ({ slug: ind.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const industry = getIndustryBySlug(slug);
  if (!industry) return {};
  return buildMetadata({
    title: industry.metaTitle,
    description: industry.metaDescription,
    path: `/industries/${industry.slug}`,
  });
}

export default async function IndustryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const industry = getIndustryBySlug(slug);
  if (!industry) notFound();

  const divisions = industry.relevantDivisions
    .map((s) => getDivisionBySlug(s))
    .filter((d) => d !== undefined);

  return (
    <div className="pt-20">
      <section className="relative bg-[#0D0D0D] text-white">
        <div className="arch-grid-dark pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12 lg:py-22">
          <Breadcrumbs
            items={[
              { name: "Home", path: "/" },
              { name: "Industries", path: "/industries" },
              { name: industry.shortName, path: `/industries/${industry.slug}` },
            ]}
          />
          <p className="mt-8 font-display text-xs uppercase tracking-[0.24em] text-[#E7C96D]">
            Sector Focus · {industry.shortName}
          </p>
          <h1 className="text-hero-gradient mt-4 max-w-4xl text-4xl font-light leading-[1.08] tracking-[-0.02em] sm:text-5xl">
            {industry.name}
          </h1>
          <p className="mt-5 max-w-3xl text-base leading-[1.74] text-[#C8CCD4] sm:text-lg">
            {industry.overview}
          </p>
          <div className="mt-8">
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 rounded-[4px] bg-white px-6 py-3.5 text-sm font-semibold text-[#0D0D0D] hover:bg-[#E7C96D]"
            >
              <span>Discuss a {industry.shortName} Project</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-white text-[#141518]">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="rounded-xl border border-[#141518]/10 bg-[#F4F3EF] p-7 sm:p-8">
              <p className="font-display text-xs uppercase tracking-[0.2em] text-[#8A6B13]">
                Common Challenges
              </p>
              <h2 className="mt-3 text-2xl font-light text-[#141518]">
                Friction points we address
              </h2>
              <ul className="mt-6 space-y-3.5 text-sm leading-relaxed text-[#2E3239]">
                {industry.challenges.map((c) => (
                  <li key={c} className="flex items-start gap-2.5">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8A6B13]" />
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-[#141518]/10 bg-[#0D0D0D] p-7 text-white sm:p-8">
              <p className="font-display text-xs uppercase tracking-[0.2em] text-[#E7C96D]">
                How ADXverse Responds
              </p>
              <h2 className="mt-3 text-2xl font-light text-white">
                Coordinated multi-division execution
              </h2>
              <ul className="mt-6 space-y-3.5 text-sm leading-relaxed text-[#C8CCD4]">
                {industry.howAdxverseHelps.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-10 rounded-xl border border-[#141518]/10 bg-[#ECEEF1] p-6 sm:p-7">
            <h3 className="font-display text-xs font-medium uppercase tracking-[0.18em] text-[#8A6B13]">
              Execution &amp; Scope Note
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#2E3239]">
              {industry.executionNotes}
            </p>
          </div>
        </div>
      </section>

      <section className="bg-[#111113] text-white">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <p className="font-display text-xs uppercase tracking-[0.22em] text-[#E7C96D]">
            Relevant Divisions
          </p>
          <h2 className="mt-3 text-3xl font-light text-white">
            Divisions serving {industry.shortName}
          </h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {divisions.map((div) => (
              <Link
                key={div.slug}
                href={`/businesses/${div.slug}`}
                className="surface-panel group flex items-center justify-between rounded-xl p-6 transition-colors hover:border-[#D4AF37]/50"
              >
                <div className="flex items-center gap-4">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03]">
                    <DivisionIcon iconKey={div.iconKey} className="h-5 w-5 text-[#E7C96D]" />
                  </span>
                  <div>
                    <h3 className="text-lg font-medium text-white">{div.name}</h3>
                    <p className="text-xs text-[#989EA8]">{div.shortTagline}</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#989EA8] transition-transform group-hover:translate-x-1 group-hover:text-[#E7C96D]" />
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
