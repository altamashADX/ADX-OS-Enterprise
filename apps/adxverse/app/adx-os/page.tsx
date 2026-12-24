import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Cpu,
  Database,
  FileSpreadsheet,
  Layers,
  Lock,
  ShieldCheck,
  Workflow,
} from "lucide-react";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildMetadata } from "@/lib/seo/metadata";
import { SITE_URL } from "@/lib/site";

export const metadata = buildMetadata({
  title: "ADX OS — Proprietary Enterprise Operating System | ADXverse",
  description:
    "ADX OS is ADXverse's proprietary multi-tenant enterprise operating system uniting BOQ estimation, CRM, procurement, CNC production, site DPRs, billing, Tally XML handoff, and PostgreSQL RLS security.",
  path: "/adx-os",
});

const ADX_OS_URL =
  process.env.NEXT_PUBLIC_ADX_OS_URL || "http://localhost:3002/os";

const ARCHITECTURE_PILLARS = [
  {
    icon: Lock,
    label: "Database-Enforced Isolation",
    title: "PostgreSQL FORCE ROW LEVEL SECURITY",
    detail:
      "Every tenant record carries composite (organisation_id, id) foreign keys and strict transaction-local app.organisation_id RLS policies so pooled connections never leak cross-tenant state.",
  },
  {
    icon: FileSpreadsheet,
    label: "Indian Commercial Engine",
    title: "Decimal BOQ Costing & CGST/SGST/IGST",
    detail:
      "Supports length × width area formulas, overheads, contingency, margin targets, intra-state CGST/SGST vs inter-state IGST splits, tax-inclusive calculation, immutable revisions, and PDF/Tally XML exports.",
  },
  {
    icon: ShieldCheck,
    label: "Zero-Bypass Governance",
    title: "Live RBAC, Argon2id & Audit Immutability",
    detail:
      "46 granular permissions resolved live per request, rotating refresh families with CSRF protection, one-time staff invite & reset links, and database triggers blocking UPDATE/DELETE on audit and stock ledgers.",
  },
  {
    icon: Workflow,
    label: "Event-Driven Execution",
    title: "Approval Gates, Store Control & Outbox Webhooks",
    detail:
      "Locks GRNs against over-receipt, prevents duplicate payment allocations, enforces human approval sign-off, and dispatches HMAC-SHA256 signed domain outbox events with exponential backoff.",
  },
];

const MODULE_GROUPS = [
  {
    group: "Commercial & Execution Core",
    modules: [
      {
        code: "01",
        name: "Executive Command Centre",
        summary: "Real-time cashflow, quote pipeline, delayed jobs, and priority exception inbox.",
      },
      {
        code: "02",
        name: "CRM & Enquiry Conversion",
        summary: "Website enquiry intake, duplicate-safe account capture, contacts, and activity trail.",
      },
      {
        code: "03",
        name: "Estimation & BOQ Quotations",
        summary: "Rate cards, multi-line BOQ costing, CGST/SGST/IGST computation, Rev N+1, PDF export.",
      },
      {
        code: "04",
        name: "Projects & Stage Gates",
        summary: "Brief-to-handover tracking, 5-gate milestone templates, budget vs actual telemetry.",
      },
      {
        code: "05",
        name: "Procurement & GRN Control",
        summary: "Suppliers, requisitions, human PO approval gate, and over-receipt-locked GRN intake.",
      },
      {
        code: "06",
        name: "Inventory & Traceable Ledger",
        summary: "Batch/warehouse balances, reservations, reorder alerts, and immutable stock ledger.",
      },
      {
        code: "07",
        name: "CNC & Fabrication Floor",
        summary: "Machine bay job cards for CNC routing, MS fabrication, LED signage, and UV printing.",
      },
      {
        code: "08",
        name: "Site Operations & DPRs",
        summary: "Mobile-friendly daily crew reports, safety checklists, snag notes, and completion sync.",
      },
    ],
  },
  {
    group: "Finance, Governance & Intelligence",
    modules: [
      {
        code: "09",
        name: "Operational Billing & Tally XML",
        summary: "Invoices, proformas, ageing buckets, idempotent payment settlement, Tally Prime XML.",
      },
      {
        code: "10",
        name: "Government Tenders",
        summary: "EMD tracking, eligibility checklists, and permission-gated final bid submission.",
      },
      {
        code: "11",
        name: "Workforce & Site Roster",
        summary: "Employee profiles, trade skills, shift logs, and project-linked overtime tracking.",
      },
      {
        code: "12",
        name: "Controlled Documents",
        summary: "Magic-byte verified CAD/PDF/OpenXML vault with SHA-256 hashes and sign-off status.",
      },
      {
        code: "13",
        name: "Tasks & Approval Engine",
        summary: "Cross-module action items paired with non-duplicable human sign-off queues.",
      },
      {
        code: "14",
        name: "BI & CSV Telemetry",
        summary: "Sales win rates, quotation conversion, stock valuation, and executive CSV exports.",
      },
      {
        code: "15",
        name: "AI & Outbox Automations",
        summary: "Deterministic operational rules paired with HMAC-signed outbound webhooks and DLQ.",
      },
      {
        code: "16",
        name: "RBAC, Invites & Audit Trail",
        summary: "Custom role management, staff onboarding invites, CMS controls, and immutable logs.",
      },
      {
        code: "17",
        name: "Workspace & Credential Controls",
        summary: "Session switching across organisations, adapter readiness, and password rotation.",
      },
    ],
  },
];

export default function AdxOsPage() {
  const softwareSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "ADX OS",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: `${SITE_URL}/adx-os`,
    creator: {
      "@type": "Organization",
      name: "ADXverse",
      url: SITE_URL,
    },
    description:
      "Multi-tenant enterprise operating system built by ADXverse for signage manufacturing, architectural fabrication, estimation, project delivery, and billing.",
  };

  return (
    <div className="pt-20">
      <JsonLd data={softwareSchema} />

      {/* Dark Editorial Hero */}
      <section className="relative overflow-hidden bg-[#0D0D0D] text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              "radial-gradient(circle at 82% 22%, rgba(212,175,55,0.22), transparent 46%), linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)",
            backgroundSize: "100% 100%, 48px 48px, 48px 48px",
          }}
        />
        <div className="relative mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
          <Breadcrumbs
            items={[
              { name: "Home", path: "/" },
              { name: "ADX OS", path: "/adx-os" },
            ]}
          />

          <div className="mt-8 grid gap-12 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8">
              <div className="mb-5 inline-flex items-center gap-3 rounded-lg border border-[#D4AF37]/30 bg-[#141416]/85 px-3.5 py-2">
                <svg viewBox="0 0 64 64" fill="none" className="h-9 w-9 shrink-0" aria-hidden>
                  <path d="M16 4H48L60 16V48L48 60H16L4 48V16L16 4Z" fill="#0B0B0D" stroke="#D4AF37" strokeOpacity="0.85" strokeWidth="2.4" />
                  <path d="M18.5 8.5H45.5L55.5 18.5V45.5L45.5 55.5H18.5L8.5 45.5V18.5L18.5 8.5Z" stroke="#342E20" strokeWidth="1.2" />
                  <path d="M32 13L48 48H40.5L32 28.5L23.5 48H16L32 13Z" fill="#D4AF37" />
                  <path d="M18.5 23H24L45.5 48H40L18.5 23Z" fill="#F2DC88" fillOpacity="0.92" />
                  <path d="M45.5 23H40L18.5 48H24L45.5 23Z" fill="#F2DC88" fillOpacity="0.92" />
                  <polygon points="32,30.5 37.5,36 32,41.5 26.5,36" fill="#09090B" stroke="#F7E7A9" strokeWidth="1.8" />
                  <circle cx="32" cy="36" r="2.1" fill="#F7E7A9" />
                </svg>
                <div>
                  <p className="font-display text-xs uppercase tracking-[0.22em] text-[#E7C96D]">
                    Proprietary ADXverse Platform · 17 Integrated Modules
                  </p>
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A9FA8]">
                    ADX OS Enterprise Operating System
                  </p>
                </div>
              </div>
              <h1 className="text-hero-gradient mt-2 text-4xl font-light leading-[1.06] tracking-[-0.02em] sm:text-5xl lg:text-6xl">
                ADX OS — Engineered to run physical &amp; commercial operations.
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-[1.75] text-[#C5C5C5]">
                Originally engineered inside ADXverse to power{" "}
                <strong className="font-medium text-white">
                  AD Graphics &amp; Company
                </strong>
                , ADX OS replaces fragmented spreadsheets with one auditable,
                permission-governed operating instrument spanning enquiry intake,
                BOQ estimation, fabrication, procurement, site DPRs, and Tally
                accounting handoff.
              </p>

              <div className="mt-8 flex flex-wrap gap-4">
                <a
                  href={ADX_OS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-[#D4AF37] px-6 py-3 text-sm font-semibold text-[#070708] transition-colors hover:bg-[#E7C96D]"
                >
                  <span>Open ADX OS Workspace</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden />
                </a>
                <Link
                  href="/contact?division=adx-ai&topic=adx-os"
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.04] px-6 py-3 text-sm font-medium text-white transition-colors hover:border-[#D4AF37]/70 hover:text-[#E7C96D]"
                >
                  <span>Request Deployment Briefing</span>
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="rounded-xl border border-[#D4AF37]/30 bg-[#141416]/90 p-6 backdrop-blur">
                <p className="font-display text-[11px] uppercase tracking-[0.2em] text-[#E7C96D]">
                  Production Stack Telemetry
                </p>
                <dl className="mt-4 divide-y divide-white/10 text-sm">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#9A9FA8]">Runtime Core</dt>
                    <dd className="font-mono text-xs text-white">
                      FastAPI + Next.js 16
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#9A9FA8]">Tenant Security</dt>
                    <dd className="font-mono text-xs text-[#E7C96D]">
                      PostgreSQL 16 FORCE RLS
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#9A9FA8]">Statutory Ledger</dt>
                    <dd className="font-mono text-xs text-white">
                      Tally Prime XML Ready
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#9A9FA8]">Access Control</dt>
                    <dd className="font-mono text-xs text-white">
                      46 Live RBAC Permissions
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Architectural Guarantees on Alabaster */}
      <section className="bg-[#F4F3EF] text-[#141518]">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <div className="max-w-2xl">
            <p className="font-display text-xs uppercase tracking-[0.22em] text-[#8A6B13]">
              Systems Engineering
            </p>
            <h2 className="mt-3 text-3xl font-light tracking-[-0.015em] text-[#141518] sm:text-4xl">
              Built like industrial infrastructure, not a generic SaaS wrapper.
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {ARCHITECTURE_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <article
                  key={pillar.title}
                  className="surface-light rounded-xl p-7 sm:p-8"
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#141518]/10 bg-white">
                      <Icon className="h-5 w-5 text-[#8A6B13]" aria-hidden />
                    </span>
                    <p className="font-display text-[11px] uppercase tracking-[0.2em] text-[#8A6B13]">
                      {pillar.label}
                    </p>
                  </div>
                  <h3 className="mt-4 text-xl font-normal text-[#141518]">
                    {pillar.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-[1.7] text-[#4B5059]">
                    {pillar.detail}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Complete 17-Module Matrix */}
      <section className="bg-[#0B0B0D] text-white">
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12">
          <div className="flex flex-wrap items-end justify-between gap-6 border-b border-white/10 pb-8">
            <div>
              <p className="font-display text-xs uppercase tracking-[0.22em] text-[#E7C96D]">
                Operational Scope
              </p>
              <h2 className="mt-3 text-3xl font-light sm:text-4xl">
                Seventeen unified workspaces in one ledger.
              </h2>
            </div>
            <div className="flex items-center gap-5 text-xs text-[#9A9FA8]">
              <span className="inline-flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden />
                Single PostgreSQL Source of Truth
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden />
                HMAC Outbox Integrations
              </span>
            </div>
          </div>

          <div className="mt-12 space-y-12">
            {MODULE_GROUPS.map((grp) => (
              <div key={grp.group}>
                <h3 className="font-serif text-lg italic text-[#E7C96D]">
                  {grp.group}
                </h3>
                <div className="mt-5 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
                  {grp.modules.map((mod) => (
                    <div
                      key={mod.code}
                      className="flex flex-col justify-between bg-[#111114] p-6"
                    >
                      <div>
                        <span className="font-mono text-xs text-[#D4AF37]">
                          {mod.code}
                        </span>
                        <h4 className="mt-2 text-base font-medium text-white">
                          {mod.name}
                        </h4>
                        <p className="mt-2 text-xs leading-[1.65] text-[#9A9FA8]">
                          {mod.summary}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Deployment CTA */}
      <section className="bg-[#F4F3EF] text-[#141518]">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-8 px-5 py-16 sm:px-8 lg:flex-row lg:items-center lg:px-12">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 font-display text-xs uppercase tracking-[0.2em] text-[#8A6B13]">
              <Building2 className="h-4 w-4" aria-hidden />
              <span>Multi-Organisation Ready</span>
            </div>
            <h2 className="mt-3 text-3xl font-light text-[#141518]">
              Deploy ADX OS for your manufacturing, signage or turnkey contracting
              business.
            </h2>
            <p className="mt-3 text-sm leading-[1.7] text-[#4B5059]">
              Delivered through our ADX AI &amp; Automation engineering division
              with isolated backups, encrypted restores, custom workflow rules,
              and Tally Prime XML alignment.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/businesses/adx-ai"
              className="inline-flex items-center gap-2 rounded-full border border-[#141518]/20 px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#141518] hover:border-[#8A6B13] hover:text-[#8A6B13]"
            >
              <Layers className="h-4 w-4" aria-hidden />
              <span>Explore ADX AI Division</span>
            </Link>
            <Link
              href="/contact?division=adx-ai&topic=adx-os"
              className="inline-flex items-center gap-2 rounded-full bg-[#0D0D0D] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#8A6B13]"
            >
              <span>Schedule Architecture Demo</span>
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
