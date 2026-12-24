import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { localBusinessSchema } from "@/lib/schema/jsonld";
import { DIVISIONS } from "@/content/divisions";
import { ADXVERSE } from "@/lib/site";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "ADXverse Kolkata | Technology, Creativity & Engineering",
  description:
    "Connect with ADXverse in Kolkata at 170/1 AJC Bose Road, Kolkata 700014 for AI automation, digital growth, software, signage fabrication and interior design.",
  path: "/locations/kolkata",
});

export default function KolkataLocationPage() {
  return (
    <div className="bg-[#0D0D0D] pt-24 pb-24 sm:pt-28">
      <JsonLd data={localBusinessSchema()} />
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Locations", path: "/locations/kolkata" },
            { name: "Kolkata", path: "/locations/kolkata" },
          ]}
        />

        <div className="mt-10 grid gap-10 border-b border-white/10 pb-14 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <p className="font-serif text-lg italic text-[#E7C96D]">
              Kolkata &amp; Eastern India hub
            </p>
            <h1 className="text-hero-gradient mt-3 text-4xl font-semibold leading-[1.08] tracking-[-0.02em] sm:text-5xl">
              ADXverse in Kolkata, West Bengal
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-[1.72] text-[#C8CCD4]">
              Our initial geographic base serves businesses, corporate teams,
              institutions and MSMEs across Kolkata and Eastern India—with
              digital and advisory capability extending across India and
              international markets. Confirm exact site-delivery and
              installation coverage for each enquiry.
            </p>
            <div className="mt-7">
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 rounded-full bg-[#F5F6F8] px-6 py-3.5 text-sm font-semibold text-[#08090B] hover:bg-[#D4AF37]"
              >
                <span>Discuss a Kolkata project</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-white/10">
              <Image
                src="/images/blueprint-spatial-design.jpg"
                alt="ADXverse Kolkata boardroom & studio visual direction"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 42vw"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
              <p className="absolute bottom-4 left-5 font-serif text-sm italic text-[#F2DA83]">
                170/1 AJC Bose Road · Kolkata 700014
              </p>
            </div>
          </div>
        </div>

        <section className="grid gap-8 py-14 lg:grid-cols-12">
          <div className="surface-panel rounded-xl p-7 lg:col-span-5">
            <h2 className="text-xl font-medium text-white">Verified contact details</h2>
            <div className="mt-6 space-y-4 text-sm text-[#C8CCD4]">
              <a
                href={ADXVERSE.contact.address.mapSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-3 hover:text-[#E7C96D]"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                <span>{ADXVERSE.contact.address.full}</span>
              </a>
              <a
                href={ADXVERSE.contact.phoneHref}
                className="flex items-center gap-3 hover:text-[#E7C96D]"
              >
                <Phone className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                <span>{ADXVERSE.contact.phoneDisplay}</span>
              </a>
              <a
                href={ADXVERSE.contact.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 hover:text-[#E7C96D]"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                <span>WhatsApp: {ADXVERSE.contact.phoneDisplay}</span>
              </a>
              <a
                href={ADXVERSE.contact.publicEmailHref}
                className="flex items-center gap-3 hover:text-[#E7C96D]"
              >
                <Mail className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                <span>{ADXVERSE.contact.publicEmail}</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-7">
            <h2 className="text-2xl font-light text-white">
              Available divisions
            </h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {DIVISIONS.map((d) => (
                <Link
                  key={d.slug}
                  href={`/businesses/${d.slug}`}
                  className="surface-panel group flex items-center justify-between rounded-lg p-5 transition-colors hover:border-[#D4AF37]/50"
                >
                  <div>
                    <h3 className="text-base font-medium text-white">{d.name}</h3>
                    <p className="mt-1 text-xs text-[#939AA6]">{d.shortTagline}</p>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 text-[#646B78] transition-transform group-hover:translate-x-1 group-hover:text-[#E7C96D]"
                    aria-hidden
                  />
                </Link>
              ))}
            </div>

            <div className="mt-8 border-t border-white/10 pt-6">
              <h2 className="text-lg font-medium text-white">
                Focused Kolkata capability guides &amp; tools
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Link
                  href="/commercial-signage-kolkata"
                  className="surface-panel rounded-lg p-4 transition-colors hover:border-[#D4AF37]/50"
                >
                  <p className="text-sm font-medium text-white">Signage &amp; ACP Kolkata</p>
                  <p className="mt-1 text-xs text-[#939AA6]">Materials, KMC checklist &amp; survey</p>
                </Link>
                <Link
                  href="/ai-automation-kolkata"
                  className="surface-panel rounded-lg p-4 transition-colors hover:border-[#D4AF37]/50"
                >
                  <p className="text-sm font-medium text-white">AI Automation Kolkata</p>
                  <p className="mt-1 text-xs text-[#939AA6]">MSME workflow &amp; RFQ teardown</p>
                </Link>
                <Link
                  href="/tools/signage-area-estimator"
                  className="surface-panel rounded-lg p-4 transition-colors hover:border-[#D4AF37]/50"
                >
                  <p className="text-sm font-medium text-[#E7C96D]">ACP Area Estimator</p>
                  <p className="mt-1 text-xs text-[#939AA6]">Free sq ft &amp; 8×4 sheet tool</p>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
