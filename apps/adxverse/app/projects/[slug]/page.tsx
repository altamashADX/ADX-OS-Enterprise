import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, CheckCircle2, ImageIcon } from "lucide-react";
import { CAPABILITY_BLUEPRINTS, getBlueprintBySlug } from "@/content/projects";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { buildMetadata } from "@/lib/seo/metadata";

export function generateStaticParams() {
  return CAPABILITY_BLUEPRINTS.map((bp) => ({ slug: bp.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const bp = getBlueprintBySlug(slug);
  if (!bp) return {};
  return buildMetadata({
    title: `${bp.title} | ${bp.divisionLabel} Delivery Blueprint`,
    description: bp.summary,
    path: `/projects/${bp.slug}`,
  });
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const bp = getBlueprintBySlug(slug);
  if (!bp) notFound();

  return (
    <div className="pt-20">
      <section className="relative overflow-hidden bg-[#0D0D0D] text-white">
        <div className="pointer-events-none absolute inset-0">
          <Image
            src={bp.image}
            alt={`${bp.title} concept direction`}
            fill
            priority
            sizes="100vw"
            className="object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070708] via-[#070708]/88 to-[#070708]/55" />
        </div>
        <div className="relative mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
          <Breadcrumbs
            items={[
              { name: "Home", path: "/" },
              { name: "Projects", path: "/projects" },
              { name: bp.title, path: `/projects/${bp.slug}` },
            ]}
          />
          <div className="mt-8 flex flex-wrap items-center gap-3 font-display text-xs uppercase tracking-[0.2em]">
            <Link
              href={`/businesses/${bp.division}`}
              className="text-[#E7C96D] hover:underline"
            >
              {bp.divisionLabel}
            </Link>
            <span className="text-[#6C727D]">·</span>
            <Link
              href={`/industries/${bp.industrySlug}`}
              className="text-[#C5C5C5] hover:text-white"
            >
              {bp.industryLabel}
            </Link>
            <span className="rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-0.5 text-[10px] text-[#E7C96D]">
              Delivery Blueprint
            </span>
          </div>

          <h1 className="text-hero-gradient mt-5 max-w-4xl text-4xl font-light leading-[1.08] tracking-[-0.02em] sm:text-5xl">
            {bp.title}
          </h1>
          <p className="mt-5 max-w-3xl text-base leading-[1.72] text-[#C8CCD4] sm:text-lg">
            {bp.summary}
          </p>
        </div>
      </section>

      <section className="bg-white text-[#141518]">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          {/* High-Impact Blueprint Concept Visual Plate */}
          <div className="relative mb-12 aspect-[21/9] overflow-hidden rounded-2xl border border-[#141518]/10 bg-[#0D0D0D] shadow-[0_28px_70px_-32px_rgba(10,10,12,0.35)]">
            <Image
              src={bp.image}
              alt={`${bp.title} architectural concept study`}
              fill
              sizes="(max-width: 1440px) 100vw, 1344px"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
            <div className="absolute inset-x-6 bottom-5 flex flex-wrap items-center justify-between gap-2 text-xs text-white/90">
              <span className="font-serif text-base italic text-[#F2DA83]">
                {bp.divisionLabel} · Concept visual study
              </span>
              <span>Client photography published strictly with formal permission</span>
            </div>
          </div>

          <div className="grid gap-8 lg:grid-cols-2">
            <div className="rounded-xl border border-[#141518]/10 bg-[#F4F3EF] p-7 sm:p-8">
              <p className="font-display text-xs uppercase tracking-[0.2em] text-[#8A6B13]">
                The Challenge
              </p>
              <p className="mt-4 text-[15px] leading-[1.75] text-[#2E3239]">
                {bp.challenge}
              </p>
            </div>
            <div className="rounded-xl border border-[#141518]/10 bg-[#0D0D0D] p-7 text-white sm:p-8">
              <p className="font-display text-xs uppercase tracking-[0.2em] text-[#E7C96D]">
                Architectural Solution
              </p>
              <p className="mt-4 text-[15px] leading-[1.75] text-[#C8CCD4]">
                {bp.solution}
              </p>
            </div>
          </div>

          <div className="mt-16">
            <p className="font-display text-xs uppercase tracking-[0.22em] text-[#8A6B13]">
              Execution Plan
            </p>
            <h2 className="mt-3 text-3xl font-light text-[#141518]">
              Four-phase delivery structure
            </h2>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {bp.executionPhases.map((step) => (
                <div
                  key={step.phase}
                  className="rounded-xl border border-[#141518]/10 bg-[#F4F3EF] p-6"
                >
                  <p className="font-display text-xs font-medium tracking-[0.12em] text-[#8A6B13]">
                    {step.phase}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-[#4B5059]">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-16 grid gap-8 lg:grid-cols-12">
            <div className="rounded-xl border border-[#141518]/10 bg-white p-7 lg:col-span-6">
              <h2 className="text-xl font-medium text-[#141518]">
                Standard Deliverables
              </h2>
              <ul className="mt-5 space-y-3 text-sm text-[#2E3239]">
                {bp.deliverables.map((d) => (
                  <li key={d} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#8A6B13]" />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-dashed border-[#141518]/25 bg-[#ECEEF1] p-7 lg:col-span-6">
              <h2 className="text-xl font-medium text-[#141518]">
                Approved Media Slots (CMS Ready)
              </h2>
              <p className="mt-2 text-xs text-[#4B5059]">
                Status: {bp.evidenceStatus}. Real project photographs replace
                these structured slots once signed approval is on record.
              </p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {bp.mediaSlots.map((slot) => (
                  <div
                    key={slot.label}
                    className="flex flex-col items-center justify-center rounded-lg border border-[#141518]/12 bg-white/80 p-5 text-center"
                  >
                    <ImageIcon className="h-6 w-6 text-[#8A6B13]" aria-hidden />
                    <p className="mt-2 text-xs font-semibold text-[#141518]">
                      {slot.label}
                    </p>
                    <p className="mt-1 text-[11px] text-[#666C77]">
                      {slot.spec}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-16 flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-[#0D0D0D] p-8 text-white sm:p-10">
            <div>
              <h2 className="text-2xl font-light">
                Want to apply this blueprint to your business?
              </h2>
              <p className="mt-2 text-sm text-[#B8BEC9]">
                Connect with {bp.divisionLabel} to scope requirements honestly.
              </p>
            </div>
            <Link
              href={`/contact?division=${bp.division}`}
              className="inline-flex items-center gap-2 rounded-[4px] bg-white px-6 py-3 text-sm font-semibold text-[#0D0D0D] hover:bg-[#E7C96D]"
            >
              <span>Discuss This Scope</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
