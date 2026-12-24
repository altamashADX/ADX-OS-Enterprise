"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { DIVISIONS } from "@/content/divisions";
import { DivisionIcon } from "@/components/divisions/DivisionIcon";
import { WebGLErrorBoundary, isWebGLAvailable } from "@/components/three/WebGLErrorBoundary";
import { trackEvent } from "@/lib/analytics/events";

gsap.registerPlugin(ScrollTrigger);

const EcosystemScene = dynamic(
  () => import("@/components/three/EcosystemScene"),
  {
    ssr: false,
    loading: () => <ArchitecturalFallbackDiagram activeIndex={0} onSelect={() => {}} />,
  },
);

function subscribeReducedMotion(callback: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}
const getReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const getReducedMotionServer = () => false;

function ArchitecturalFallbackDiagram({
  activeIndex,
  onSelect,
}: {
  activeIndex: number;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="relative flex h-full w-full items-center justify-center p-6">
      <svg
        viewBox="0 0 420 420"
        className="max-h-[380px] w-full max-w-[380px]"
        role="img"
        aria-label="Architectural diagram showing ADXverse core connected equally to all five divisions"
      >
        <circle
          cx="210"
          cy="210"
          r="150"
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
        />
        <circle
          cx="210"
          cy="210"
          r="112"
          fill="none"
          stroke="rgba(212,175,55,0.28)"
          strokeDasharray="4 6"
          strokeWidth="1"
        />
        {DIVISIONS.map((div, i) => {
          const angle = (i / 5) * Math.PI * 2 - Math.PI / 2;
          const x = 210 + Math.cos(angle) * 148;
          const y = 210 + Math.sin(angle) * 148;
          const isActive = i === activeIndex;
          return (
            <g
              key={div.slug}
              onClick={() => onSelect(i)}
              className="cursor-pointer"
            >
              <line
                x1="210"
                y1="210"
                x2={x}
                y2={y}
                stroke={isActive ? "#E7C96D" : "rgba(255,255,255,0.2)"}
                strokeWidth={isActive ? 2 : 1}
              />
              <circle
                cx={x}
                cy={y}
                r={isActive ? 30 : 23}
                fill={isActive ? "#1F1A0D" : "#15161A"}
                stroke={isActive ? "#E7C96D" : "rgba(255,255,255,0.28)"}
                strokeWidth={isActive ? 2 : 1}
              />
              <text
                x={x}
                y={y + 4}
                textAnchor="middle"
                fill={isActive ? "#E7C96D" : "#C5C5C5"}
                fontSize="11"
                fontFamily="monospace"
              >
                {div.index}
              </text>
            </g>
          );
        })}
        <circle
          cx="210"
          cy="210"
          r="46"
          fill="#111215"
          stroke="#D4AF37"
          strokeWidth="1.5"
        />
        <text
          x="210"
          y="214"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="11"
          letterSpacing="2"
        >
          ADXverse
        </text>
      </svg>
    </div>
  );
}

export function EcosystemExplorer() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [canRender3D, setCanRender3D] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const scrollProgressRef = useRef(0);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotion,
    getReducedMotionServer,
  );

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setCanRender3D(isWebGLAvailable() && !reducedMotion);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);

    let ctx: gsap.Context | undefined;
    if (!reducedMotion) {
      ctx = gsap.context(() => {
        ScrollTrigger.create({
          trigger: el,
          start: "top bottom",
          end: "bottom top",
          scrub: true,
          onUpdate: (self) => {
            scrollProgressRef.current = self.progress;
          },
        });
      }, el);
    }

    return () => {
      io.disconnect();
      ctx?.revert();
    };
  }, [reducedMotion]);

  const active = DIVISIONS[activeIndex] ?? DIVISIONS[0];

  function handleSelect(index: number) {
    setActiveIndex(index);
    const d = DIVISIONS[index];
    if (d) {
      trackEvent("division_view", {
        division: d.slug,
        cta_location: "ecosystem_3d_explorer",
        source_page: "/",
      });
    }
  }

  return (
    <section
      ref={sectionRef}
      id="ecosystem-3d"
      className="relative overflow-hidden border-y border-white/10 bg-[#111113] text-white"
    >
      <div className="arch-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div className="relative mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="font-display text-xs font-medium uppercase tracking-[0.24em] text-[#E7C96D]">
              Interactive Architecture
            </p>
            <h2 className="text-hero-gradient mt-4 text-3xl font-light leading-[1.1] tracking-[-0.02em] sm:text-4xl lg:text-[2.95rem]">
              One core. Five equal divisions. Shared infrastructure.
            </h2>
          </div>
          <div className="lg:col-span-5">
            <p className="text-sm leading-[1.72] text-[#B8BEC9] sm:text-[15px]">
              Select any module in the architectural model below to inspect how
              each ADXverse division operates independently while connecting
              through shared systems, standards and commercial discipline.
            </p>
          </div>
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-12 lg:items-center">
          {/* Interactive 3D Viewport */}
          <div className="relative h-[380px] overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-[#17181C] via-[#101114] to-[#0B0C0E] sm:h-[460px] lg:col-span-7 lg:h-[520px]">
            <div className="pointer-events-none absolute top-4 left-5 z-10 flex items-center gap-2 font-display text-[10.5px] uppercase tracking-[0.2em] text-[#989EA8]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37]" />
              <span>
                {canRender3D
                  ? "Interactive 3D Model · Click a monolith"
                  : "Architectural Schematic · Click a node"}
              </span>
            </div>

            <WebGLErrorBoundary
              fallback={
                <ArchitecturalFallbackDiagram
                  activeIndex={activeIndex}
                  onSelect={handleSelect}
                />
              }
            >
              {canRender3D ? (
                <EcosystemScene
                  activeIndex={activeIndex}
                  onSelect={handleSelect}
                  scrollProgressRef={scrollProgressRef}
                />
              ) : (
                <ArchitecturalFallbackDiagram
                  activeIndex={activeIndex}
                  onSelect={handleSelect}
                />
              )}
            </WebGLErrorBoundary>

            <div className="pointer-events-none absolute inset-x-5 bottom-4 z-10 flex items-center justify-between font-display text-[10.5px] uppercase tracking-[0.18em] text-[#7F8694]">
              <span>Module {active.index} / 05</span>
              <span className="text-[#E7C96D]">{active.name}</span>
            </div>
          </div>

          {/* Synchronised Editorial Selector Panel */}
          <div className="flex flex-col gap-5 lg:col-span-5">
            <div
              role="tablist"
              aria-label="ADXverse Divisions"
              className="grid grid-cols-5 gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-1.5"
            >
              {DIVISIONS.map((div, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={div.slug}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    onClick={() => handleSelect(idx)}
                    className={`rounded-lg py-2.5 text-center font-display text-xs tracking-[0.12em] transition-all ${
                      isActive
                        ? "bg-[#D4AF37] font-semibold text-[#0D0D0D]"
                        : "text-[#B8BEC9] hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    {div.index}
                  </button>
                );
              })}
            </div>

            <div
              role="tabpanel"
              className="surface-panel rounded-2xl p-6 sm:p-8"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10">
                  <DivisionIcon
                    iconKey={active.iconKey}
                    className="h-5 w-5 text-[#E7C96D]"
                  />
                </span>
                <span className="font-display text-xs uppercase tracking-[0.2em] text-[#989EA8]">
                  Division {active.index}
                </span>
              </div>

              <h3 className="mt-5 text-2xl font-light text-white sm:text-3xl">
                {active.name}
              </h3>
              <p className="mt-1.5 text-xs font-medium uppercase tracking-[0.16em] text-[#E7C96D]">
                {active.shortTagline}
              </p>

              <p className="mt-4 text-sm leading-[1.7] text-[#C5C5C5]">
                {active.directAnswer}
              </p>

              <div className="mt-5 border-t border-white/10 pt-5">
                <p className="font-display text-[10.5px] uppercase tracking-[0.2em] text-[#989EA8]">
                  Primary Focus Areas
                </p>
                <ul className="mt-3 grid gap-2 text-xs text-[#D4D8E0] sm:grid-cols-2">
                  {active.subservices.map((sub) => (
                    <li key={sub.slug} className="flex items-center gap-2">
                      <span className="h-1 w-1 shrink-0 rounded-full bg-[#D4AF37]" />
                      <span>{sub.title}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-4">
                <Link
                  href={`/businesses/${active.slug}`}
                  className="inline-flex items-center gap-2 rounded-[4px] bg-white px-5 py-2.5 text-xs font-semibold text-[#0D0D0D] transition-colors hover:bg-[#E7C96D]"
                >
                  <span>Explore {active.name}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
                <Link
                  href={`/contact?division=${active.slug}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E7C96D] hover:text-white"
                >
                  <span>Discuss scope</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
