import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { INSIGHTS, getInsightBySlug } from "@/content/insights";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { articleSchema } from "@/lib/schema/jsonld";
import { buildMetadata } from "@/lib/seo/metadata";

export function generateStaticParams() {
  return INSIGHTS.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = getInsightBySlug(slug);
  if (!article) return {};
  return buildMetadata({
    title: `${article.title} | ADXverse Insights`,
    description: article.directAnswer,
    path: `/insights/${article.slug}`,
    type: "article",
  });
}

export default async function InsightArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = getInsightBySlug(slug);
  if (!article) notFound();

  const related = INSIGHTS.filter((a) => a.slug !== article.slug).slice(0, 3);

  return (
    <div className="pt-20">
      <JsonLd data={articleSchema(article)} />

      <article>
        <section className="relative bg-[#0D0D0D] text-white">
          <div className="arch-grid-dark pointer-events-none absolute inset-0 opacity-50" />
          <div className="relative mx-auto max-w-4xl px-5 py-16 sm:px-8 lg:py-22">
            <Breadcrumbs
              items={[
                { name: "Home", path: "/" },
                { name: "Insights", path: "/insights" },
                { name: article.category, path: `/insights/${article.slug}` },
              ]}
            />
            <div className="mt-8 flex flex-wrap items-center gap-3 font-display text-xs uppercase tracking-[0.18em]">
              <span className="text-[#E7C96D]">{article.divisionLabel}</span>
              <span className="text-[#6C727D]">·</span>
              <span className="text-[#C5C5C5]">{article.category}</span>
              <span className="text-[#6C727D]">·</span>
              <span className="text-[#989EA8]">{article.readTime}</span>
            </div>
            <h1 className="text-hero-gradient mt-5 text-3xl font-light leading-[1.12] tracking-[-0.02em] sm:text-5xl">
              {article.title}
            </h1>
            <p className="mt-5 text-xs text-[#989EA8]">
              By {article.author} · Published {article.datePublished} · Reviewed{" "}
              {article.dateReviewed}
            </p>
          </div>
        </section>

        <section className="bg-white text-[#141518]">
          <div className="mx-auto max-w-4xl px-5 py-16 sm:px-8 lg:py-20">
            {/* Answer-first callout for readers & answer engines */}
            <div className="rounded-xl border-l-4 border-[#D4AF37] bg-[#F4F3EF] p-6 sm:p-7">
              <p className="font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8A6B13]">
                Direct Answer
              </p>
              <p className="mt-2.5 text-base leading-[1.75] text-[#141518]">
                {article.directAnswer}
              </p>
            </div>

            {/* Body sections */}
            <div className="mt-10 space-y-10">
              {article.bodySections.map((section) => (
                <section key={section.heading}>
                  <h2 className="text-2xl font-light text-[#141518]">
                    {section.heading}
                  </h2>
                  <div className="mt-4 space-y-4 text-[15.5px] leading-[1.8] text-[#353942]">
                    {section.paragraphs.map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                  </div>
                </section>
              ))}
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-2">
              <div className="rounded-xl border border-[#141518]/10 bg-[#F4F3EF] p-6">
                <h3 className="text-base font-medium text-[#141518]">
                  Key Takeaways
                </h3>
                <ul className="mt-4 space-y-2.5 text-sm text-[#2E3239]">
                  {article.keyPoints.map((kp) => (
                    <li key={kp} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#8A6B13]" />
                      <span>{kp}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-[#141518]/10 bg-[#ECEEF1] p-6">
                <h3 className="text-base font-medium text-[#141518]">
                  Important Considerations
                </h3>
                <ul className="mt-4 space-y-2.5 text-sm text-[#2E3239]">
                  {article.considerations.map((c) => (
                    <li key={c} className="flex items-start gap-2.5">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8A6B13]" />
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {article.division !== "group" && (
              <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[#0D0D0D] p-7 text-white">
                <div>
                  <p className="font-display text-[11px] uppercase tracking-[0.2em] text-[#E7C96D]">
                    Related Division
                  </p>
                  <p className="mt-1 text-lg font-light">
                    Explore capabilities within {article.divisionLabel}
                  </p>
                </div>
                <Link
                  href={`/businesses/${article.division}`}
                  className="inline-flex items-center gap-2 rounded-[4px] bg-white px-5 py-2.5 text-xs font-semibold text-[#0D0D0D] hover:bg-[#E7C96D]"
                >
                  <span>Visit {article.divisionLabel}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>
            )}
          </div>
        </section>
      </article>

      <section className="border-t border-[#141518]/10 bg-[#F4F3EF] text-[#141518]">
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12">
          <h2 className="text-2xl font-light text-[#141518]">More Insights</h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {related.map((item) => (
              <Link
                key={item.slug}
                href={`/insights/${item.slug}`}
                className="surface-light group flex flex-col justify-between rounded-xl p-6"
              >
                <div>
                  <p className="font-display text-[10.5px] uppercase tracking-[0.18em] text-[#8A6B13]">
                    {item.divisionLabel}
                  </p>
                  <h3 className="mt-2.5 text-base font-medium text-[#141518] group-hover:text-[#8A6B13]">
                    {item.title}
                  </h3>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#141518] group-hover:text-[#8A6B13]">
                  <span>Read</span>
                  <ArrowRight className="h-3 w-3" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
