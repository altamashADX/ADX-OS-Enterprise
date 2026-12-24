import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Globe2, MapPin } from "lucide-react";

const DELIVERABLES = [
  "Edge-rendered corporate flagship running on Cloudflare Workers (vinext)",
  "Priority Kolkata service architecture (LED, 3D letters, ACP, CNC, interiors)",
  "Cloudflare D1 enquiry database, GA4 & Microsoft Clarity telemetry",
  "Machine-readable llms.txt & structured local SEO entity graph",
  "Integrated ADX OS private internal workspace (/os/login)",
];

export function FeaturedPartner({ compact = false }: { compact?: boolean }) {
  return (
    <section
      aria-labelledby="featured-partner-heading"
      className={
        compact
          ? "border-t border-white/10 bg-[#08080A] text-[#F2EFE9]"
          : "border-b border-[#0A0A0C]/12 bg-white text-[#141518]"
      }
    >
      <div
        className={`mx-auto max-w-[1600px] px-6 sm:px-10 lg:px-14 ${
          compact ? "py-20 lg:py-24" : "py-16 lg:py-20"
        }`}
      >
        <div
          className={`grid gap-10 rounded-2xl border p-8 sm:p-11 lg:grid-cols-12 lg:items-center ${
            compact
              ? "border-[#D4AF37]/25 bg-gradient-to-br from-[#16130B] via-[#0E0F12] to-[#08080A]"
              : "border-[#0A0A0C]/12 bg-[#FAF9F6]"
          }`}
        >
          <div className="lg:col-span-6">
            <p
              className={`font-serif text-base italic ${
                compact ? "text-[#E7C96D]" : "text-[#7D6110]"
              }`}
            >
              Verified live deployment · Selected partner
            </p>
            <h2
              id="featured-partner-heading"
              className={`mt-2 font-display text-3xl font-semibold tracking-[-0.025em] sm:text-4xl ${
                compact ? "text-white" : "text-[#0A0A0C]"
              }`}
            >
              AD Graphics &amp; Company
            </h2>
            <p
              className={`mt-3 flex flex-wrap items-center gap-4 text-xs ${
                compact ? "text-[#A2A7B2]" : "text-[#666A73]"
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden />
                <span>Kolkata 700016, West Bengal</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Globe2 className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden />
                <span>adgraphicscompany.com</span>
              </span>
            </p>
            <p
              className={`mt-5 max-w-xl text-sm leading-[1.72] ${
                compact ? "text-[#C8CCD4]" : "text-[#464A52]"
              }`}
            >
              A Kolkata signage, ACP fabrication, CNC jali cutting and
              commercial interiors studio running its public web flagship, local
              service pages and internal ADX OS workspace engineered by
              ADXverse. Client quotes and project metrics publish only after
              signed written approval.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <a
                href="https://www.adgraphicscompany.com/"
                target="_blank"
                rel="noopener"
                className={`inline-flex items-center gap-2 rounded-full px-5 py-3 text-xs font-semibold transition-colors ${
                  compact
                    ? "bg-[#F5F3EE] text-[#070708] hover:bg-[#D4AF37]"
                    : "bg-[#0A0A0C] text-white hover:bg-[#7D6110]"
                }`}
              >
                <span>Visit adgraphicscompany.com</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </a>
              <a
                href="https://www.adgraphicscompany.com/services"
                target="_blank"
                rel="noopener"
                className={`link-sweep text-xs font-medium ${
                  compact
                    ? "text-[#E7C96D] hover:text-white"
                    : "text-[#0A0A0C] hover:text-[#7D6110]"
                }`}
              >
                <span>View their services</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </a>
              {compact && (
                <Link
                  href="/projects"
                  className="link-sweep text-xs text-[#A2A7B2] hover:text-white"
                >
                  <span>All projects &amp; blueprints</span>
                </Link>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div
              className={`rounded-xl border p-6 ${
                compact
                  ? "border-white/10 bg-black/35"
                  : "border-[#0A0A0C]/10 bg-white"
              }`}
            >
              <p
                className={`text-xs font-medium ${
                  compact ? "text-[#E7C96D]" : "text-[#7D6110]"
                }`}
              >
                Verified engineering scope (ADX Digital · ADX Growth)
              </p>
              <ul
                className={`mt-4 space-y-3 text-sm ${
                  compact ? "text-[#D4D8E0]" : "text-[#353942]"
                }`}
              >
                {DELIVERABLES.map((item) => (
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
          </div>
        </div>
      </div>
    </section>
  );
}
