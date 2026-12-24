"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { DIVISIONS } from "@/content/divisions";
import { trackEvent } from "@/lib/analytics/events";

const DIVISION_IMAGES: Record<string, string> = {
  "adx-ai": "/images/division-ai.jpg",
  "adx-growth": "/images/division-growth.jpg",
  "adx-digital": "/images/division-digital.jpg",
  "adx-nexus": "/images/division-nexus.jpg",
  "adx-studios": "/images/division-studios.jpg",
};

export function DivisionStage() {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [hovered, setHovered] = useState(false);
  const plateRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef({ tx: 0, ty: 0, cx: 0, cy: 0, lastX: 0 });
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const animate = () => {
      const p = posRef.current;
      p.cx += (p.tx - p.cx) * 0.12;
      p.cy += (p.ty - p.cy) * 0.12;
      const vx = Math.max(Math.min((p.tx - p.cx) * 0.045, 7), -7);
      if (plateRef.current) {
        plateRef.current.style.transform = `translate3d(${p.cx}px, ${p.cy}px, 0) translate(-50%, -50%) rotate(${vx}deg)`;
      }
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, []);

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    posRef.current.tx = e.clientX - rect.left;
    posRef.current.ty = e.clientY - rect.top;
  }

  function handleActivate(idx: number) {
    setActiveIndex(idx);
    const d = DIVISIONS[idx];
    if (d) {
      trackEvent("division_view", {
        division: d.slug,
        cta_location: "division_stage",
        source_page: "/",
      });
    }
  }

  const active = DIVISIONS[activeIndex] ?? DIVISIONS[0];
  const activeImg = DIVISION_IMAGES[active.slug] ?? "/images/division-ai.jpg";

  return (
    <section
      id="divisions"
      className="relative overflow-hidden bg-[#070708] text-[#F2EFE9]"
    >
      {/* Subtle full-bleed atmospheric blurred backdrop mirroring hovered division */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.16] transition-opacity duration-700"
      >
        <Image
          key={activeImg}
          src={activeImg}
          alt=""
          fill
          sizes="100vw"
          className="scale-110 object-cover blur-2xl"
        />
        <div className="absolute inset-0 bg-[#070708]/68" />
      </div>

      <div className="relative z-10 mx-auto max-w-[1600px] px-6 py-24 sm:px-10 lg:px-14 lg:py-32">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-8 pb-14">
          <div className="max-w-3xl">
            <p className="font-serif text-lg italic text-[#E7C96D]">
              Five equal divisions
            </p>
            <h2 className="mt-3 font-display text-[clamp(2.3rem,4.9vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-white">
              Move across the{" "}
              <span className="font-serif font-normal italic text-gold-gradient">
                ecosystem.
              </span>
            </h2>
          </div>

          <div className="max-w-xs text-[13.5px] font-light leading-[1.7] text-[#9A9FA8]">
            Hover any division to preview its world. Each division operates with
            equal strategic authority.
          </div>
        </div>

        {/* Interactive Hover-Plate Container */}
        <div
          ref={stageRef}
          onMouseMove={handleMouseMove}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className="relative border-t border-white/18"
        >
          {/* Floating Cursor-Tracking High-Resolution Visual Plate (Desktop) */}
          <div
            ref={plateRef}
            aria-hidden="true"
            className={`pointer-events-none absolute top-0 left-0 z-20 hidden aspect-[16/10] w-[360px] overflow-hidden rounded-lg border border-[#D4AF37]/45 bg-[#111216] shadow-[0_32px_80px_rgba(0,0,0,0.75)] transition-opacity duration-300 lg:block ${
              hovered ? "opacity-100" : "opacity-0"
            }`}
          >
            <Image
              key={activeImg}
              src={activeImg}
              alt=""
              fill
              sizes="360px"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
            <span className="absolute bottom-3 left-4 font-serif text-sm italic text-[#F2DA83]">
              {active.index} · {active.name}
            </span>
          </div>

          {DIVISIONS.map((division, idx) => {
            const isActive = idx === activeIndex;
            const img = DIVISION_IMAGES[division.slug] ?? "/images/division-ai.jpg";
            return (
              <div
                key={division.slug}
                data-active={isActive ? "true" : "false"}
                onMouseEnter={() => handleActivate(idx)}
                onFocus={() => handleActivate(idx)}
                className="division-row-line border-b border-white/18"
              >
                <Link
                  href={`/businesses/${division.slug}`}
                  data-cursor="ENTER"
                  className="group relative z-10 grid gap-4 py-8 sm:py-10 lg:grid-cols-12 lg:items-center lg:gap-8"
                >
                  {/* Inline architectural preview thumbnail (visible across mobile & desktop) */}
                  <div className="relative aspect-[16/10] w-full overflow-hidden rounded-md border border-white/12 lg:col-span-2">
                    <Image
                      src={img}
                      alt={`${division.name} architectural visual concept`}
                      fill
                      sizes="(max-width: 1024px) 100vw, 220px"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>

                  <div className="lg:col-span-4">
                    <span
                      className={`text-xs font-medium tabular-nums transition-colors ${
                        isActive ? "text-[#E7C96D]" : "text-[#787E8A]"
                      }`}
                    >
                      {division.index}
                    </span>
                    <h3
                      className={`mt-1.5 font-display text-[clamp(1.9rem,3.6vw,3.3rem)] font-semibold leading-none tracking-[-0.03em] transition-all duration-300 ${
                        isActive
                          ? "translate-x-1.5 text-white"
                          : "text-[#B8BEC9]/80 group-hover:translate-x-1.5 group-hover:text-white"
                      }`}
                    >
                      {division.name}
                    </h3>
                  </div>

                  <div className="lg:col-span-5">
                    <p
                      className={`font-serif text-[15px] italic ${
                        isActive ? "text-[#E7C96D]" : "text-[#9A9FA8]"
                      }`}
                    >
                      {division.shortTagline}
                    </p>
                    <p className="mt-2 text-sm leading-[1.6] text-[#C5C5C5]">
                      {division.cardDescription}
                    </p>
                  </div>

                  <div className="hidden justify-end lg:col-span-1 lg:flex">
                    <span
                      className={`inline-flex h-12 w-12 items-center justify-center rounded-full border transition-all duration-300 ${
                        isActive
                          ? "scale-105 border-[#D4AF37] bg-[#D4AF37] text-[#070708]"
                          : "border-white/25 text-white/75 group-hover:border-[#D4AF37] group-hover:text-[#E7C96D]"
                      }`}
                    >
                      <ArrowUpRight className="h-5 w-5" aria-hidden />
                    </span>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-light text-[#9A9FA8]">
            <span className="font-serif italic text-[#E7C96D]">{active.name} focuses on:</span>
            {active.subservices.map((sub) => (
              <span key={sub.slug} className="text-[#E5E7EB]">
                {sub.title}
              </span>
            ))}
          </div>
          <Link
            href="/businesses"
            data-cursor="Compare"
            className="link-sweep text-[13.5px] font-medium text-white hover:text-[#E7C96D]"
          >
            <span>Compare all five divisions</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
