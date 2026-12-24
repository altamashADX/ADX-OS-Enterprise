"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { ArrowUpRight, ChevronDown, Menu, X } from "lucide-react";
import { DIVISIONS } from "@/content/divisions";
import { ADXVERSE } from "@/lib/site";
import { trackEvent } from "@/lib/analytics/events";

const NAV_LINKS = [
  { href: "/about", label: "About" },
  { href: "/adx-os", label: "ADX OS" },
  { href: "/industries", label: "Industries" },
  { href: "/projects", label: "Projects" },
  { href: "/insights", label: "Insights" },
];

export function Header() {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [bizOpen, setBizOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  function openMenu() {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    setBizOpen(true);
  }
  function scheduleClose() {
    closeTimerRef.current = window.setTimeout(() => setBizOpen(false), 160);
  }

  const isHome = pathname === "/";
  const bizActive = pathname.startsWith("/businesses");

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header
        className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${
          scrolled || !isHome
            ? "border-b border-white/10 bg-[#08080A]/90 backdrop-blur-xl"
            : "bg-gradient-to-b from-[#08080A]/78 via-[#08080A]/32 to-transparent"
        }`}
      >
        <div className="mx-auto flex h-[76px] max-w-[1600px] items-center justify-between px-6 sm:px-10 lg:px-14">
          {/* Official ADX Logo Mark & ADXVERSE Wordmark */}
          <Link
            href="/"
            className="flex items-center gap-3 transition-opacity hover:opacity-85"
            aria-label="ADXverse Home"
          >
            <Image
              src="/brand/adx-mark-gold.png"
              alt="ADX emblem"
              width={28}
              height={26}
              priority
              className="h-[24px] w-auto shrink-0"
            />
            <Image
              src="/brand/adxverse-wordmark-ivory.png"
              alt="ADXverse"
              width={142}
              height={12}
              priority
              className="h-[11.5px] w-auto shrink-0 sm:h-[12.5px]"
            />
          </Link>

          {/* Clean, Human Title-Case Editorial Navigation */}
          <nav
            aria-label="Primary"
            className="hidden items-center gap-8 lg:flex xl:gap-10"
          >
            <Link
              href="/about"
              className={`link-sweep text-[14px] font-normal tracking-[0.01em] transition-colors ${
                pathname.startsWith("/about")
                  ? "text-[#E7C96D]"
                  : "text-[#E5E7EB]/90 hover:text-white"
              }`}
            >
              About
            </Link>

            {/* Interactive Businesses Mega-Dropdown */}
            <div
              className="relative"
              onMouseEnter={openMenu}
              onMouseLeave={scheduleClose}
            >
              <Link
                href="/businesses"
                aria-expanded={bizOpen}
                className={`inline-flex items-center gap-1.5 text-[14px] font-normal tracking-[0.01em] transition-colors ${
                  bizActive
                    ? "text-[#E7C96D]"
                    : "text-[#E5E7EB]/90 hover:text-white"
                }`}
              >
                <span>Businesses</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    bizOpen ? "rotate-180 text-[#E7C96D]" : "opacity-65"
                  }`}
                  aria-hidden
                />
              </Link>

              {bizOpen && (
                <div
                  onMouseEnter={openMenu}
                  onMouseLeave={scheduleClose}
                  className="absolute top-full left-1/2 mt-5 w-[520px] -translate-x-1/2 rounded-xl border border-white/12 bg-[#0B0B0D]/97 p-3 shadow-[0_30px_80px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
                >
                  <div className="mb-2 flex items-center justify-between border-b border-white/10 px-3 pb-2.5 pt-1">
                    <span className="font-serif text-sm italic text-[#E7C96D]">
                      Five connected divisions
                    </span>
                    <Link
                      href="/businesses"
                      onClick={() => setBizOpen(false)}
                      className="text-xs text-[#C5C5C5] hover:text-white"
                    >
                      Overview →
                    </Link>
                  </div>
                  <div className="grid gap-1">
                    {DIVISIONS.map((d) => (
                      <Link
                        key={d.slug}
                        href={`/businesses/${d.slug}`}
                        onClick={() => setBizOpen(false)}
                        className="group flex items-center justify-between rounded-lg px-3 py-2.5 transition-colors hover:bg-white/[0.05]"
                      >
                        <div className="flex items-baseline gap-3">
                          <span className="text-[11px] font-medium tabular-nums text-[#D4AF37]">
                            {d.index}
                          </span>
                          <div>
                            <p className="text-[14px] font-medium text-white group-hover:text-[#F2DA83]">
                              {d.name}
                            </p>
                            <p className="text-[12px] text-[#9A9FA8]">
                              {d.shortTagline}
                            </p>
                          </div>
                        </div>
                        <ArrowUpRight
                          className="h-4 w-4 text-[#6C727D] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#E7C96D]"
                          aria-hidden
                        />
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {NAV_LINKS.slice(1).map((link) => {
              const active = pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`link-sweep text-[14px] font-normal tracking-[0.01em] transition-colors ${
                    active
                      ? "text-[#E7C96D]"
                      : "text-[#E5E7EB]/90 hover:text-white"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3.5">
            <Link
              href="/contact"
              onClick={() =>
                trackEvent("cta_click", {
                  cta_location: "header",
                  source_page: pathname,
                })
              }
              className="hidden items-center gap-2 rounded-full border border-[#D4AF37]/55 bg-[#D4AF37]/10 px-5 py-2 text-[13.5px] font-medium text-[#F5F3EE] transition-all duration-300 hover:border-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#070708] sm:inline-flex"
            >
              <span>Let’s talk</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/[0.04] text-white transition-colors hover:border-[#D4AF37]/70 hover:text-[#E7C96D] lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.6} aria-hidden />
            </button>
          </div>
        </div>
      </header>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/72 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="ADXverse Site Navigation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-white/12 bg-[#09090B] p-7 sm:p-9">
            <div>
              <div className="flex items-center justify-between border-b border-white/10 pb-5">
                <div className="flex items-center gap-2.5">
                  <Image
                    src="/brand/adx-mark-gold.png"
                    alt="ADX emblem"
                    width={24}
                    height={22}
                    className="h-[20px] w-auto"
                  />
                  <Image
                    src="/brand/adxverse-wordmark-ivory.png"
                    alt="ADXverse"
                    width={120}
                    height={10}
                    className="h-[10px] w-auto"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-[#C5C5C5] transition-colors hover:border-white/40 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>

              <div className="mt-7 space-y-1">
                <p className="mb-3 font-serif text-sm italic text-[#E7C96D]">
                  Explore
                </p>
                {[
                  { href: "/about", label: "About" },
                  { href: "/businesses", label: "Businesses" },
                  { href: "/adx-os", label: "ADX OS" },
                  { href: "/industries", label: "Industries" },
                  { href: "/projects", label: "Projects" },
                  { href: "/insights", label: "Insights" },
                  { href: "/locations/kolkata", label: "Kolkata Presence" },
                ].map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center justify-between rounded-lg px-2 py-2.5 text-lg font-light text-[#E4E7EC] transition-colors hover:bg-white/[0.04] hover:text-[#E7C96D]"
                  >
                    <span>{link.label}</span>
                    <ArrowUpRight className="h-4 w-4 text-[#6C727D]" aria-hidden />
                  </Link>
                ))}
                <Link
                  href="/contact"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center justify-between rounded-lg px-2 py-2.5 text-lg font-light text-[#E7C96D] transition-colors hover:bg-[#D4AF37]/10"
                >
                  <span>Let’s talk</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden />
                </Link>
              </div>

              <div className="mt-8 border-t border-white/10 pt-6">
                <p className="mb-3 font-serif text-sm italic text-[#E7C96D]">
                  Five divisions
                </p>
                <div className="space-y-1.5">
                  {DIVISIONS.map((division) => (
                    <Link
                      key={division.slug}
                      href={`/businesses/${division.slug}`}
                      onClick={() => setDrawerOpen(false)}
                      className="flex items-baseline justify-between rounded-md px-2 py-2 text-sm text-[#C5C5C5] transition-colors hover:bg-white/[0.04] hover:text-white"
                    >
                      <span className="shrink-0">
                        <span className="mr-2 text-xs tabular-nums text-[#D4AF37]">
                          {division.index}
                        </span>
                        {division.name}
                      </span>
                      <span className="truncate pl-3 text-xs text-[#6C727D]">
                        {division.shortTagline}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-8 border-t border-white/10 pt-5 text-xs text-[#989EA8]">
              <p className="text-[#D4D8E0]">{ADXVERSE.contact.address.full}</p>
              <div className="mt-2 flex flex-wrap gap-4">
                <a
                  href={ADXVERSE.contact.phoneHref}
                  className="transition-colors hover:text-[#E7C96D]"
                >
                  {ADXVERSE.contact.phoneDisplay}
                </a>
                <a
                  href={ADXVERSE.contact.publicEmailHref}
                  className="transition-colors hover:text-[#E7C96D]"
                >
                  {ADXVERSE.contact.publicEmail}
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
