import Image from "next/image";
import Link from "next/link";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { DIVISIONS } from "@/content/divisions";
import { ADXVERSE } from "@/lib/site";
import { ReplayIntroButton } from "@/components/motion/ReplayIntroButton";

export function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-white/10 bg-[#070708] text-[#C5C5C5]">
      <div className="mx-auto max-w-[1600px] px-6 pt-20 pb-8 sm:px-10 lg:px-14 lg:pt-24">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Link
              href="/"
              className="inline-flex items-center gap-3 transition-opacity hover:opacity-85"
              aria-label="ADXverse Home"
            >
              <Image
                src="/brand/adx-mark-gold.png"
                alt="ADX emblem"
                width={30}
                height={28}
                className="h-[26px] w-auto"
              />
              <Image
                src="/brand/adxverse-wordmark-ivory.png"
                alt="ADXverse"
                width={150}
                height={13}
                className="h-[12.5px] w-auto"
              />
            </Link>
            <p className="mt-4 font-serif text-lg italic text-[#E7C96D]">
              {ADXVERSE.tagline}
            </p>
            <p className="mt-3 max-w-sm text-sm leading-[1.7] text-[#9A9FA8]">
              A technology, creativity and engineering group solving real
              commercial problems through five independent, connected divisions.
            </p>
            <div className="mt-6 space-y-2.5 text-sm">
              <a
                href={ADXVERSE.contact.address.mapSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2.5 text-[#C5C5C5] transition-colors hover:text-[#E7C96D]"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                <span>{ADXVERSE.contact.address.full}</span>
              </a>
              <a
                href={ADXVERSE.contact.phoneHref}
                className="flex items-center gap-2.5 tabular-nums text-[#C5C5C5] transition-colors hover:text-[#E7C96D]"
              >
                <Phone className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                <span>{ADXVERSE.contact.phoneDisplay}</span>
              </a>
              <a
                href={ADXVERSE.contact.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 tabular-nums text-[#C5C5C5] transition-colors hover:text-[#E7C96D]"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                <span>WhatsApp: {ADXVERSE.contact.phoneDisplay}</span>
              </a>
              <a
                href={ADXVERSE.contact.publicEmailHref}
                className="flex items-center gap-2.5 text-[#C5C5C5] transition-colors hover:text-[#E7C96D]"
              >
                <Mail className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden />
                <span>{ADXVERSE.contact.publicEmail}</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-3">
            <h2 className="font-serif text-base italic text-[#E7C96D]">
              Business divisions
            </h2>
            <ul className="mt-5 space-y-2.5 text-sm">
              {DIVISIONS.map((d) => (
                <li key={d.slug}>
                  <Link
                    href={`/businesses/${d.slug}`}
                    className="inline-flex items-baseline gap-2.5 transition-colors hover:text-white"
                  >
                    <span className="text-[11px] tabular-nums text-[#6C727D]">
                      {d.index}
                    </span>
                    <span>{d.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h2 className="font-serif text-base italic text-[#E7C96D]">
              The group
            </h2>
            <ul className="mt-5 space-y-2.5 text-sm">
              <li>
                <Link href="/about" className="transition-colors hover:text-white">
                  About ADXverse
                </Link>
              </li>
              <li>
                <Link href="/businesses" className="transition-colors hover:text-white">
                  Our Businesses
                </Link>
              </li>
              <li>
                <Link href="/adx-os" className="transition-colors hover:text-[#E7C96D]">
                  ADX OS Platform
                </Link>
              </li>
              <li>
                <Link href="/industries" className="transition-colors hover:text-white">
                  Industries We Serve
                </Link>
              </li>
              <li>
                <Link href="/projects" className="transition-colors hover:text-white">
                  Projects &amp; Blueprints
                </Link>
              </li>
              <li>
                <Link href="/insights" className="transition-colors hover:text-white">
                  Insights &amp; Journal
                </Link>
              </li>
              <li>
                <Link href="/locations/kolkata" className="transition-colors hover:text-white">
                  Kolkata Presence
                </Link>
              </li>
              <li>
                <Link href="/commercial-signage-kolkata" className="transition-colors hover:text-white">
                  Signage &amp; ACP Kolkata
                </Link>
              </li>
              <li>
                <Link href="/ai-automation-kolkata" className="transition-colors hover:text-white">
                  AI Automation Kolkata
                </Link>
              </li>
              <li>
                <Link href="/tools/signage-area-estimator" className="transition-colors hover:text-white">
                  ACP Area Estimator
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h2 className="font-serif text-base italic text-[#E7C96D]">
              Connect
            </h2>
            <ul className="mt-5 space-y-2.5 text-sm">
              <li>
                <Link href="/contact" className="transition-colors hover:text-white">
                  Discuss your project
                </Link>
              </li>
              <li>
                <a
                  href={ADXVERSE.contact.publicEmailHref}
                  className="transition-colors hover:text-white"
                >
                  {ADXVERSE.contact.publicEmail}
                </a>
              </li>
              <li>
                <Link href="/privacy-policy" className="transition-colors hover:text-white">
                  Privacy &amp; AI notice
                </Link>
              </li>
              <li>
                <Link href="/llms.txt" className="transition-colors hover:text-white">
                  llms.txt
                </Link>
              </li>
              <li>
                <Link href="/llms-full.txt" className="transition-colors hover:text-white">
                  llms-full.txt
                </Link>
              </li>
              {ADXVERSE.social.instagram && (
                <li>
                  <a
                    href={ADXVERSE.social.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-white"
                  >
                    Instagram
                  </a>
                </li>
              )}
              {ADXVERSE.social.facebook && (
                <li>
                  <a
                    href={ADXVERSE.social.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-white"
                  >
                    Facebook
                  </a>
                </li>
              )}
              {ADXVERSE.social.linkedin && (
                <li>
                  <a
                    href={ADXVERSE.social.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-white"
                  >
                    LinkedIn
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Monumental Edge-to-Edge Official ADXVERSE Wordmark Watermark */}
        <div
          aria-hidden="true"
          className="mt-16 select-none overflow-hidden border-t border-white/10 pt-10 pb-2"
        >
          <Image
            src="/brand/adxverse-wordmark-gold.png"
            alt=""
            width={1024}
            height={86}
            className="mx-auto h-auto w-full max-w-[1440px] opacity-[0.14]"
          />
        </div>

        <div className="mt-6 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-[#787E8A] sm:flex-row sm:items-center sm:justify-between sm:pr-44">
          <p>
            © {new Date().getFullYear()} {ADXVERSE.name}. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-6">
            <ReplayIntroButton />
            <p>Kolkata, West Bengal · India &amp; Global</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
