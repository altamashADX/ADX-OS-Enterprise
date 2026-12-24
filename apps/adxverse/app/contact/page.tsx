import Image from "next/image";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { EnquiryForm } from "@/components/forms/EnquiryForm";
import { contactPageSchema } from "@/lib/schema/jsonld";
import { ADXVERSE } from "@/lib/site";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Contact ADXverse | Discuss a Project",
  description:
    "Contact ADXverse at 170/1 AJC Bose Road, Kolkata 700014, call or WhatsApp +91 93303 88612, or email contact@adxverse.com to discuss your project.",
  path: "/contact",
});

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ division?: string }>;
}) {
  const params = await searchParams;
  const defaultDivision = params.division || "multi-division";

  return (
    <div className="bg-[#0D0D0D] pt-24 pb-24 sm:pt-28">
      <JsonLd data={contactPageSchema()} />
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Contact", path: "/contact" },
          ]}
        />

        <div className="mt-10 max-w-3xl">
          <p className="font-display text-xs uppercase tracking-[0.24em] text-[#E7C96D]">
            Start a Conversation
          </p>
          <h1 className="text-hero-gradient mt-4 text-4xl font-light leading-[1.08] tracking-[-0.02em] sm:text-5xl">
            Contact ADXverse
          </h1>
          <p className="mt-5 text-base leading-relaxed text-[#C8CCD4]">
            Tell us about your business, technology, creative or engineering
            requirement. Reach our team directly by phone, WhatsApp, email, or
            through the enquiry form below.
          </p>
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="relative aspect-[16/9] overflow-hidden rounded-xl border border-white/10">
              <Image
                src="/images/division-studios.jpg"
                alt="ADXverse studio architectural visual direction"
                fill
                sizes="(max-width: 1024px) 100vw, 40vw"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D0D]/80 via-transparent to-transparent" />
              <p className="absolute bottom-4 left-5 font-serif text-base italic text-[#F2DA83]">
                170/1 AJC Bose Road · Kolkata
              </p>
            </div>
            <div className="surface-panel rounded-xl p-6 sm:p-7">
              <h2 className="font-display text-xs uppercase tracking-[0.2em] text-[#E7C96D]">
                Official Office Address
              </h2>
              <a
                href={ADXVERSE.contact.address.mapSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex items-start gap-3 text-sm leading-relaxed text-white transition-colors hover:text-[#E7C96D]"
              >
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#D4AF37]" aria-hidden />
                <span>{ADXVERSE.contact.address.full}</span>
              </a>
            </div>

            <div className="surface-panel rounded-xl p-6 sm:p-7">
              <h2 className="font-display text-xs uppercase tracking-[0.2em] text-[#E7C96D]">
                Phone &amp; WhatsApp
              </h2>
              <div className="mt-4 space-y-3 text-sm">
                <a
                  href={ADXVERSE.contact.phoneHref}
                  className="flex items-center gap-3 text-white transition-colors hover:text-[#E7C96D]"
                >
                  <Phone className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                  <span>{ADXVERSE.contact.phoneDisplay}</span>
                </a>
                <a
                  href={ADXVERSE.contact.whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 text-white transition-colors hover:text-[#E7C96D]"
                >
                  <MessageCircle className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                  <span>Chat on WhatsApp ({ADXVERSE.contact.phoneDisplay})</span>
                </a>
              </div>
            </div>

            <div className="surface-panel rounded-xl p-6 sm:p-7">
              <h2 className="font-display text-xs uppercase tracking-[0.2em] text-[#E7C96D]">
                Email
              </h2>
              <div className="mt-4 space-y-3 text-sm">
                <a
                  href={ADXVERSE.contact.publicEmailHref}
                  className="flex items-center gap-3 text-white transition-colors hover:text-[#E7C96D]"
                >
                  <Mail className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                  <span>{ADXVERSE.contact.publicEmail}</span>
                </a>
                <p className="text-xs leading-relaxed text-[#989EA8]">
                  Primary intake inbox for all five ADXverse divisions.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <EnquiryForm defaultDivision={defaultDivision} sourcePage="/contact" />
          </div>
        </div>
      </div>
    </div>
  );
}
