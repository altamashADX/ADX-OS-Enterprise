"use client";

import Link from "next/link";
import { ArrowUpRight, Lock, MapPin, MessageSquare, Phone } from "lucide-react";
import { AdgLogo } from "@/components/public/AdgLogo";
import { ADG_BUSINESS } from "@/lib/adg-data";
import { PRIORITY_SERVICES } from "@/lib/services-catalog";
import { trackAdgEvent } from "@/lib/analytics";

export function PublicFooter() {
  return (
    <footer className="border-t border-white/15 bg-[#090909] text-[#EFEEE9]">
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-10 lg:py-20">
        {/* Top Monolith Identity */}
        <div className="grid grid-cols-1 gap-10 border-b border-white/15 pb-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="flex items-center gap-3">
              <AdgLogo className="h-9 w-auto" />
              <span className="pub-mono text-[11px] uppercase tracking-[0.22em] text-[#D4AF37]">
                AD GRAPHICS &amp; COMPANY
              </span>
            </div>

            <p className="mt-5 max-w-md text-sm leading-relaxed text-[#A7A59E]">
              A multidisciplinary design, signage, precision fabrication, and
              commercial interior execution studio operating in Kolkata, West
              Bengal.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href={ADG_BUSINESS.phoneHref}
                onClick={() =>
                  trackAdgEvent("click_call", { location: "footer" })
                }
                className="inline-flex items-center gap-2 border border-white/20 bg-[#10100F] px-4 py-2.5 pub-mono text-xs text-[#EFEEE9] transition-colors hover:border-[#D4AF37] hover:text-[#D4AF37]"
              >
                <Phone className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                <span>{ADG_BUSINESS.phoneDisplay}</span>
              </a>

              <a
                href={ADG_BUSINESS.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackAdgEvent("click_whatsapp", { location: "footer" })
                }
                className="inline-flex items-center gap-2 border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-4 py-2.5 pub-mono text-xs text-[#D4AF37] transition-colors hover:bg-[#D4AF37] hover:text-[#090909]"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>WhatsApp Desk</span>
              </a>
            </div>
          </div>

          {/* Locations */}
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:col-span-4">
            <div>
              <p className="pub-mono text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]">
                Studio &amp; Office
              </p>
              <address className="mt-3 not-italic text-sm leading-relaxed text-[#EFEEE9]/90">
                {ADG_BUSINESS.office.street}
                <br />
                {ADG_BUSINESS.office.city} – {ADG_BUSINESS.office.postalCode}
                <br />
                {ADG_BUSINESS.office.region}, {ADG_BUSINESS.office.country}
              </address>
            </div>

            <div>
              <p className="pub-mono text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]">
                Fabrication Factory
              </p>
              <address className="mt-3 not-italic text-sm leading-relaxed text-[#EFEEE9]/90">
                {ADG_BUSINESS.factory.street}
                <br />
                {ADG_BUSINESS.factory.city} – {ADG_BUSINESS.factory.postalCode}
                <br />
                {ADG_BUSINESS.factory.region}, {ADG_BUSINESS.factory.country}
              </address>
            </div>

            {ADG_BUSINESS.contactEmail && (
              <div className="sm:col-span-2">
                <p className="pub-mono text-[10px] uppercase tracking-[0.18em] text-[#A7A59E]">
                  Verified Email
                </p>
                <a
                  href={`mailto:${ADG_BUSINESS.contactEmail}`}
                  className="mt-1 inline-block pub-mono text-xs text-[#EFEEE9] hover:text-[#D4AF37]"
                >
                  {ADG_BUSINESS.contactEmail}
                </a>
              </div>
            )}

            <div className="sm:col-span-2">
              <p className="pub-mono text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]">
                Google Maps &amp; Profiles
              </p>
              <div className="mt-2 flex flex-wrap gap-2.5 pub-mono text-[11px]">
                <a
                  href={ADG_BUSINESS.office.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackAdgEvent("click_maps", { location: "footer_office" })
                  }
                  className="inline-flex items-center gap-1 border border-white/15 bg-[#10100F] px-2.5 py-1 text-[#EFEEE9] hover:border-[#D4AF37] hover:text-[#D4AF37]"
                >
                  <MapPin className="h-3 w-3 text-[#D4AF37]" aria-hidden="true" />
                  <span>Office Map</span>
                </a>
                <a
                  href={ADG_BUSINESS.factory.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackAdgEvent("click_maps", { location: "footer_factory" })
                  }
                  className="inline-flex items-center gap-1 border border-white/15 bg-[#10100F] px-2.5 py-1 text-[#EFEEE9] hover:border-[#D4AF37] hover:text-[#D4AF37]"
                >
                  <MapPin className="h-3 w-3 text-[#D4AF37]" aria-hidden="true" />
                  <span>Factory Map</span>
                </a>
                <a
                  href={ADG_BUSINESS.gbpUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackAdgEvent("click_maps", { location: "footer_gbp" })
                  }
                  className="inline-flex items-center gap-1 border border-white/15 bg-[#10100F] px-2.5 py-1 text-[#EFEEE9] hover:border-[#D4AF37] hover:text-[#D4AF37]"
                >
                  <span>Google Profile</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </a>
                <a
                  href={ADG_BUSINESS.pressFeature.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 border border-white/15 bg-[#10100F] px-2.5 py-1 text-[#EFEEE9] hover:border-[#D4AF37] hover:text-[#D4AF37]"
                >
                  <span>SiliconIndia (2026)</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </a>
                {ADG_BUSINESS.social.instagram && (
                  <a
                    href={ADG_BUSINESS.social.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackAdgEvent("click_social", { network: "instagram", location: "footer" })
                    }
                    className="inline-flex items-center gap-1 border border-white/15 bg-[#10100F] px-2.5 py-1 text-[#EFEEE9] hover:border-[#D4AF37] hover:text-[#D4AF37]"
                  >
                    <span>Instagram</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
                {ADG_BUSINESS.social.linkedin && (
                  <a
                    href={ADG_BUSINESS.social.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackAdgEvent("click_social", { network: "linkedin", location: "footer" })
                    }
                    className="inline-flex items-center gap-1 border border-white/15 bg-[#10100F] px-2.5 py-1 text-[#EFEEE9] hover:border-[#D4AF37] hover:text-[#D4AF37]"
                  >
                    <span>LinkedIn</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
                {ADG_BUSINESS.social.facebook && (
                  <a
                    href={ADG_BUSINESS.social.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackAdgEvent("click_social", { network: "facebook", location: "footer" })
                    }
                    className="inline-flex items-center gap-1 border border-white/15 bg-[#10100F] px-2.5 py-1 text-[#EFEEE9] hover:border-[#D4AF37] hover:text-[#D4AF37]"
                  >
                    <span>Facebook</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Primary Navigation */}
          <div className="lg:col-span-3">
            <p className="pub-mono text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]">
              Platform
            </p>
            <ul className="mt-3 grid grid-cols-2 gap-y-2 gap-x-4 text-sm text-[#A7A59E]">
              <li>
                <Link href="/about" className="hover:text-[#EFEEE9]">
                  About ADG
                </Link>
              </li>
              <li>
                <Link href="/studio" className="hover:text-[#EFEEE9]">
                  Our Studio
                </Link>
              </li>
              <li>
                <Link href="/capabilities" className="hover:text-[#EFEEE9]">
                  Capabilities
                </Link>
              </li>
              <li>
                <Link href="/projects" className="hover:text-[#EFEEE9]">
                  Selected Work
                </Link>
              </li>
              <li>
                <Link href="/gallery" className="hover:text-[#EFEEE9]">
                  Gallery
                </Link>
              </li>
              <li>
                <Link href="/insights" className="hover:text-[#EFEEE9]">
                  Insights
                </Link>
              </li>
              <li>
                <Link href="/faqs" className="hover:text-[#EFEEE9]">
                  FAQs
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-[#EFEEE9]">
                  Contact
                </Link>
              </li>
              <li className="col-span-2 pt-1">
                <Link
                  href="/quote"
                  className="inline-flex items-center gap-1.5 pub-mono text-xs uppercase tracking-[0.16em] text-[#D4AF37] hover:underline"
                >
                  <span>Request a Quotation</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Priority Services Directory */}
        <div className="border-b border-white/15 py-8">
          <p className="pub-mono text-[10px] uppercase tracking-[0.18em] text-[#A7A59E]">
            Priority Services — Kolkata &amp; West Bengal
          </p>
          <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {PRIORITY_SERVICES.map((srv) => (
              <li key={srv.slug}>
                <Link
                  href={`/services/${srv.slug}`}
                  className="block text-xs text-[#A7A59E] transition-colors hover:text-[#D4AF37]"
                >
                  {srv.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Legal & System Bar */}
        <div className="flex flex-col items-start justify-between gap-4 pt-8 sm:flex-row sm:items-center">
          <div className="flex flex-col gap-1.5 pub-mono text-[11px] text-[#A7A59E]">
            <p>© 2026 {ADG_BUSINESS.legalName}. Kolkata, India.</p>
            <p className="text-[#A7A59E]/85">
              Engineered by{" "}
              <a
                href="https://adxverse.com/"
                target="_blank"
                rel="noopener"
                className="text-[#EFEEE9] underline decoration-[#D4AF37]/50 underline-offset-2 transition-colors hover:text-[#D4AF37]"
              >
                ADXverse
              </a>{" "}
              · Powered by{" "}
              <a
                href="https://adxverse.com/businesses/adx-digital"
                target="_blank"
                rel="noopener"
                className="text-[#EFEEE9]/90 transition-colors hover:text-[#D4AF37]"
              >
                ADX Digital
              </a>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 pub-mono text-[11px] text-[#A7A59E]">
            <Link href="/privacy-policy" className="hover:text-[#EFEEE9]">
              Privacy Policy
            </Link>
            <Link href="/terms-and-conditions" className="hover:text-[#EFEEE9]">
              Terms &amp; Conditions
            </Link>
            <Link href="/llms.txt" className="hover:text-[#EFEEE9]">
              llms.txt
            </Link>
            <Link
              href="/os/login"
              className="inline-flex items-center gap-1 text-[#A7A59E]/80 hover:text-[#D4AF37]"
            >
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>ADX OS</span>
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
