"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowDown, ArrowUpRight, MessageSquareText } from "lucide-react";
import { DIVISIONS } from "@/content/divisions";
import { WebGLErrorBoundary, isWebGLAvailable } from "@/components/three/WebGLErrorBoundary";
import { trackEvent } from "@/lib/analytics/events";

const AmbientParticlesCanvas = dynamic(
  () => import("@/components/three/AmbientParticlesCanvas"),
  { ssr: false },
);

function subscribeReducedMotion(callback: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}
const getReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const getReducedMotionServer = () => false;

export function HeroSection() {
  const pointerRef = useRef({ x: 0, y: 0 });
  const bgRef = useRef<HTMLDivElement | null>(null);
  const [enableParticles, setEnableParticles] = useState(false);

  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotion,
    getReducedMotionServer,
  );

  useEffect(() => {
    let rafId = 0;
    if (!reducedMotion && isWebGLAvailable()) {
      rafId = window.requestAnimationFrame(() => setEnableParticles(true));
    }

    const onScroll = () => {
      if (reducedMotion || !bgRef.current) return;
      const y = window.scrollY;
      const h = window.innerHeight || 1;
      const ratio = Math.min(Math.max(y / h, 0), 1.2);
      bgRef.current.style.transform = `translate3d(0, ${y * 0.22}px, 0) scale(${1.04 + ratio * 0.08})`;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
    };
  }, [reducedMotion]);

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    if (e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    pointerRef.current.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
  }

  function openAdxBot() {
    trackEvent("adx_bot_open", { cta_location: "hero", source_page: "/" });
    window.dispatchEvent(new CustomEvent("adx-bot:open"));
  }

  return (
    <section
      onPointerMove={handlePointerMove}
      className="relative flex min-h-[100svh] flex-col justify-between overflow-hidden bg-[#070708] pt-24 pb-7"
      aria-label="ADXverse Hero"
    >
      {/* Sharp High-Resolution Architectural Headquarters with Scroll Parallax */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          ref={bgRef}
          className="relative h-full w-full scale-[1.04] will-change-transform"
        >
          <Image
            src="/images/hero-architecture.jpg"
            alt="Sharp high-resolution contemporary obsidian-and-titanium corporate headquarters with architectural skybridges and warm brass lighting"
            fill
            priority
            quality={95}
            sizes="100vw"
            className="object-cover object-[70%_42%]"
          />
        </div>

        {/* Subtle golden floating light motes */}
        {enableParticles && (
          <div className="absolute inset-0">
            <WebGLErrorBoundary fallback={null}>
              <AmbientParticlesCanvas pointerRef={pointerRef} />
            </WebGLErrorBoundary>
          </div>
        )}

        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(7,7,8,0.92) 0%, rgba(7,7,8,0.68) 38%, rgba(7,7,8,0.12) 68%, rgba(7,7,8,0.34) 100%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(7,7,8,0.58) 0%, rgba(7,7,8,0.06) 28%, rgba(7,7,8,0.18) 68%, rgba(7,7,8,0.96) 100%)",
          }}
        />
      </div>

      {/* Quiet Editorial Top Context Line — no robotic monospace */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1600px] items-center justify-between px-6 sm:px-10 lg:px-14">
        <div className="font-serif text-[15px] italic text-[#E7C96D]">
          Building Businesses. Creating Technology. Scaling Innovation.
        </div>
        <span className="hidden text-[13px] font-light text-[#D4D8E0]/80 md:inline">
          Kolkata, India · Serving global clients
        </span>
      </div>

      {/* Center Direct Executive Headline */}
      <div className="relative z-10 mx-auto my-auto flex w-full max-w-[1600px] flex-col justify-center px-6 py-10 sm:px-10 lg:px-14">
        <h1 className="max-w-[15ch] font-display text-[clamp(2.65rem,5.8vw,5.4rem)] font-semibold leading-[1.03] tracking-[-0.03em] text-[#F5F3EE] drop-shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
          Technology, Branding
          <br />
          &amp; Engineering for{" "}
          <span className="font-serif font-normal italic tracking-[-0.01em] text-gold-gradient">
            Modern Businesses.
          </span>
        </h1>

        <p className="mt-6 max-w-2xl text-[15px] font-light leading-[1.7] text-[#E5E7EB] sm:text-[16px]">
          ADXverse is a technology, creativity and engineering group based at
          170/1 AJC Bose Road, Kolkata 700014. Five equal divisions — ADX AI,
          ADX Growth, ADX Digital, ADX Nexus and ADX Studios — deliver AI
          automation, search visibility, custom software, signage and spatial
          interiors. One accountable team serves Indian MSMEs and global clients.
        </p>

        <div className="mt-9 flex flex-wrap items-center gap-5">
          <Link
            href="/contact"
            data-cursor="Start"
            onClick={() =>
              trackEvent("cta_click", {
                cta_location: "hero_primary",
                source_page: "/",
              })
            }
            className="group inline-flex items-center gap-2.5 rounded-full bg-[#F5F3EE] px-7 py-3.5 text-[14px] font-semibold text-[#070708] shadow-[0_16px_42px_rgba(0,0,0,0.45)] transition-all duration-300 hover:bg-[#D4AF37]"
          >
            <span>Discuss your project</span>
            <ArrowUpRight
              className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden
            />
          </Link>

          <a
            href="#configurator"
            className="rounded-full border border-white/30 bg-black/30 px-6 py-3.5 text-[14px] font-normal text-white backdrop-blur-md transition-colors hover:border-[#D4AF37] hover:text-[#F2DA83]"
          >
            Find your service
          </a>

          <button
            type="button"
            onClick={openAdxBot}
            className="link-sweep text-[14px] font-normal text-[#F2EFE9] hover:text-[#E7C96D]"
          >
            <MessageSquareText className="h-4 w-4 text-[#D4AF37]" aria-hidden />
            <span>Ask ADXverse</span>
          </button>
        </div>
      </div>

      {/* Sleek Bottom Division Strip — Human Title Case */}
      <div className="relative z-10 mx-auto w-full max-w-[1600px] px-6 pr-32 sm:px-10 sm:pr-36 lg:px-14 lg:pr-44">
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/20 pt-5">
          <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
            {DIVISIONS.map((d) => (
              <Link
                key={d.slug}
                href={`/businesses/${d.slug}`}
                data-cursor="Enter"
                className="group inline-flex items-baseline gap-2 text-[13.5px] font-normal text-[#E5E7EB] transition-colors hover:text-[#F2DA83]"
              >
                <span className="text-[11px] tabular-nums text-[#D4AF37]/85">
                  {d.index}
                </span>
                <span>{d.name}</span>
              </Link>
            ))}
          </div>

          <a
            href="#divisions"
            className="inline-flex items-center gap-2 text-[13px] font-light text-[#E5E7EB] transition-colors hover:text-[#E7C96D]"
          >
            <span>Explore divisions</span>
            <ArrowDown className="h-3.5 w-3.5 animate-bounce" aria-hidden />
          </a>
        </div>
      </div>
    </section>
  );
}
