import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CheckCircle2, Plus } from "lucide-react";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqPageSchema } from "@/lib/schema/jsonld";
import { ADXVERSE, SITE_URL } from "@/lib/site";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "AI Automation for Kolkata MSMEs | ADX AI (ADXverse)",
  description:
    "Practical AI workflow automation, RFQ intake, grounded assistants and CRM integration for Kolkata MSMEs and growing businesses by ADX AI (ADXverse Group).",
  path: "/ai-automation-kolkata",
});

const WORKFLOW_ROWS = [
  {
    bottleneck: "Inbound RFQs scattered across WhatsApp, email & calls",
    deterministic: "Structured web form + D1/SQL storage + automatic reference ID + email alert",
    aiLayer: "Optional parsing of messy enquiry text into division, urgency and follow-up summary",
  },
  {
    bottleneck: "Repeated answers on services, specs & site coverage",
    deterministic: "Approved FAQ routing, hard price/policy guardrails, direct escalation button",
    aiLayer: "Grounded RAG assistant constrained strictly to verified company documents",
  },
  {
    bottleneck: "Manual quotation & invoice document data entry",
    deterministic: "Validation rules for GSTIN format, numeric totals, duplicate reference detection",
    aiLayer: "OCR + structured field extraction with mandatory human review before ledger posting",
  },
  {
    bottleneck: "Missed lead follow-ups in small sales teams",
    deterministic: "Scheduled reminder tasks, SLA status tracking, stage-based CRM updates",
    aiLayer: "Drafting personalised follow-up replies for human sign-off prior to sending",
  },
];

const SECTORS = [
  "Printing, Signage & Fabrication",
  "Manufacturing & B2B Distributors",
  "Multi-Outlet Retail & Showrooms",
  "Clinics, Diagnostics & Healthcare",
  "Real Estate & Builders",
  "Professional Services & CA Firms",
];

const FAQS = [
  {
    question: "Should a small Kolkata MSME use AI agents or standard automation first?",
    answer:
      "Start with deterministic automation (structured forms, database logging, validation rules and automatic notifications) before adding AI models. Deterministic workflows cost less, never hallucinate pricing and are easier to audit. Add an LLM layer only where unstructured text, emails, PDFs or customer questions truly require language understanding.",
  },
  {
    question: "Can ADX AI prevent a chatbot from inventing prices or fake promises?",
    answer:
      "Yes. ADX AI designs grounded assistants with strict knowledge boundaries and deterministic fallback rules. If verified pricing, timelines or certifications are absent from approved documents, the assistant explicitly states so and routes the visitor to a human representative.",
  },
  {
    question: "Do you work with existing tools like Google Workspace, WhatsApp or CRMs?",
    answer:
      "Yes. Workflow architectures connect directly with existing email, cloud databases, REST APIs and webhook targets rather than forcing your team to abandon working daily tools.",
  },
  {
    question: "How is an AI automation project scoped and priced?",
    answer:
      "Every engagement begins by mapping the real manual workflow, monthly volume, error tolerance and integration endpoints. Commercial scope and realistic timelines are agreed only after auditing the actual process.",
  },
];

export default function AiAutomationKolkataPage() {
  const serviceLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${SITE_URL}/ai-automation-kolkata#service`,
    name: "AI Automation & Workflow Systems for Kolkata MSMEs",
    serviceType: "AI Consulting, Workflow Automation & Grounded Assistants",
    url: `${SITE_URL}/ai-automation-kolkata`,
    provider: { "@id": ADXVERSE.organizationId },
    areaServed: [
      { "@type": "City", name: "Kolkata" },
      { "@type": "AdministrativeArea", name: "West Bengal" },
      { "@type": "Country", name: "India" },
    ],
    description:
      "Deterministic workflow automation, grounded AI assistants, document extraction and CRM/API integration engineered for Kolkata MSMEs and growing enterprises by ADX AI (ADXverse Group).",
  };

  return (
    <div className="bg-[#0B0B0D] pt-24 pb-24 text-[#F2EFE9] sm:pt-28">
      <JsonLd data={[serviceLd, faqPageSchema(FAQS, "/ai-automation-kolkata")]} />
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Kolkata", path: "/locations/kolkata" },
            { name: "AI Automation Kolkata", path: "/ai-automation-kolkata" },
          ]}
        />

        {/* Hero */}
        <section className="mt-10 grid gap-10 border-b border-white/10 pb-14 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <p className="font-serif text-lg italic text-[#E7C96D]">
              ADX AI · ADXverse Kolkata
            </p>
            <h1 className="text-hero-gradient mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-[-0.025em] sm:text-5xl">
              Practical AI Automation &amp; Workflow Systems for Kolkata MSMEs
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-[1.74] text-[#C8CCD4]">
              ADX AI (part of ADXverse Group, Kolkata) builds grounded automation
              systems for real operational bottlenecks — RFQ capture, quote
              follow-ups, document extraction and internal assistants. We
              separate reliable deterministic software rules from AI models so
              your team gains measurable clarity without risking invented quotes
              or broken workflows.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/contact?division=adx-ai"
                className="inline-flex items-center gap-2 rounded-full bg-[#F5F3EE] px-6 py-3.5 text-sm font-semibold text-[#070708] transition-colors hover:bg-[#D4AF37]"
              >
                <span>Scope an automation workflow</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link
                href="/businesses/adx-ai"
                className="link-sweep text-sm text-[#E5E7EB] hover:text-[#F2DA83]"
              >
                <span>Full ADX AI division</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-white/12">
              <Image
                src="/images/blueprint-ai-assistant.jpg"
                alt="Grounded enterprise AI knowledge assistant concept visual study"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 42vw"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
              <p className="absolute bottom-4 left-5 font-serif text-sm italic text-[#F2DA83]">
                Deterministic rules first · AI where language matters
              </p>
            </div>
          </div>
        </section>

        {/* Workflow Teardown Table */}
        <section className="border-b border-white/10 py-16">
          <div className="max-w-3xl">
            <p className="font-serif text-base italic text-[#E7C96D]">
              Workflow teardown
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-white">
              Where deterministic code stops and AI begins
            </h2>
            <p className="mt-3 text-sm leading-[1.7] text-[#A2A7B2]">
              Most Indian MSMEs do not need an unconstrained autonomous agent.
              They need dependable intake, structured storage and selective AI
              assistance with human approval intact.
            </p>
          </div>
          <div className="mt-8 overflow-x-auto rounded-xl border border-white/12">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-white/[0.04] text-xs text-[#E7C96D]">
                <tr>
                  <th scope="col" className="px-5 py-3.5 font-medium">Operational Bottleneck</th>
                  <th scope="col" className="px-5 py-3.5 font-medium">Deterministic Layer (Always Reliable)</th>
                  <th scope="col" className="px-5 py-3.5 font-medium">AI Layer (With Human Review)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-[#C8CCD4]">
                {WORKFLOW_ROWS.map((row) => (
                  <tr key={row.bottleneck}>
                    <th scope="row" className="px-5 py-4 font-medium text-white">
                      {row.bottleneck}
                    </th>
                    <td className="px-5 py-4">{row.deterministic}</td>
                    <td className="px-5 py-4 text-[#9A9FA8]">{row.aiLayer}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Live Example & Sectors */}
        <section className="grid gap-10 border-b border-white/10 py-16 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="font-serif text-base italic text-[#E7C96D]">
              What you can test right now on this site
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-white">
              Zero-hype proof: ADX Bot running live
            </h2>
            <p className="mt-4 text-sm leading-[1.72] text-[#A2A7B2]">
              The assistant in the bottom-right corner of adxverse.com is built
              on this exact architecture: approved company knowledge, strict
              no-fabrication guardrails, rate limiting, Cloudflare D1 enquiry
              persistence and instant human handoff.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-[#D4D8E0]">
              {[
                "Approved knowledge grounding with zero invented pricing",
                "Structured enquiry capture stored directly in SQL (D1)",
                "Server-side secret isolation and per-client rate limiting",
                "Seamless handoff to contact@adxverse.com and WhatsApp",
              ].map((pt) => (
                <li key={pt} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6">
            <h2 className="font-display text-2xl font-semibold text-white">
              Kolkata &amp; Eastern India MSME sectors
            </h2>
            <p className="mt-3 text-sm leading-[1.7] text-[#A2A7B2]">
              High-fit industries where practical automation saves hours of
              repetitive manual coordination:
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {SECTORS.map((s) => (
                <div
                  key={s}
                  className="rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-[#E5E7EB]"
                >
                  {s}
                </div>
              ))}
            </div>
            <p className="mt-6 text-xs text-[#9A9FA8]">
              Need the custom web app or API layer alongside automation? Pair
              with{" "}
              <Link href="/businesses/adx-digital" className="text-[#E7C96D] underline underline-offset-2">
                ADX Digital
              </Link>{" "}
              or reach us at{" "}
              <a href={ADXVERSE.contact.publicEmailHref} className="text-white">
                {ADXVERSE.contact.publicEmail}
              </a>
              .
            </p>
          </div>
        </section>

        {/* FAQs */}
        <section className="py-16">
          <h2 className="font-display text-2xl font-semibold text-white">
            Frequently asked questions
          </h2>
          <div className="mt-5 max-w-4xl border-t border-white/15">
            {FAQS.map((faq) => (
              <details key={faq.question} className="group border-b border-white/15 py-5">
                <summary className="flex cursor-pointer items-center justify-between gap-4 font-display text-base text-white">
                  <span>{faq.question}</span>
                  <Plus className="faq-plus h-4 w-4 shrink-0 text-[#D4AF37] transition-transform" aria-hidden />
                </summary>
                <p className="mt-3 text-sm leading-[1.7] text-[#A2A7B2]">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
