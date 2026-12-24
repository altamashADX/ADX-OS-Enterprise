"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";

const FRAMES = [0, 1, 2, 3, 4, 5];

export function CinemaPreloader() {
  const [phase, setPhase] = useState<"hidden" | "active" | "warp">("hidden");
  const [progress, setProgress] = useState(0);

  const runSequence = useCallback(() => {
    setPhase("active");
    setProgress(0);
    const start = performance.now();
    const duration = 1550;
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      // Smooth accelerate-then-settle curve
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setProgress(Math.round(eased * 100));

      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setPhase("warp");
        window.setTimeout(() => {
          setPhase("hidden");
        }, 680);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cancel: (() => void) | undefined;

    // Opt-in replay only — never block initial paint or mobile LCP on first visit.
    const handleReplay = () => {
      if (cancel) cancel();
      cancel = runSequence();
    };
    window.addEventListener("adxverse:replay-intro", handleReplay);

    return () => {
      if (cancel) cancel();
      window.removeEventListener("adxverse:replay-intro", handleReplay);
    };
  }, [runSequence]);

  if (phase === "hidden") return null;

  const scaleDrive = 0.65 + (progress / 100) * 1.15;
  const stageWord =
    progress < 32
      ? "Entering the ecosystem"
      : progress < 72
        ? "Versing into"
        : "Welcome to";

  return (
    <div
      aria-live="polite"
      aria-label="Entering ADXverse"
      className={`fixed inset-0 z-[95] flex flex-col items-center justify-between overflow-hidden bg-[#060607] px-8 py-9 text-[#F2EFE9] transition-all duration-700 ease-[cubic-bezier(0.76,0,0.24,1)] ${
        phase === "warp" ? "scale-[1.22] opacity-0 pointer-events-none" : "scale-100 opacity-100"
      }`}
    >
      {/* Dimensional Vanishing-Point Axis Lines */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
      >
        <line x1="0" y1="0" x2="500" y2="500" stroke="#D4AF37" strokeWidth="0.7" />
        <line x1="1000" y1="0" x2="500" y2="500" stroke="#D4AF37" strokeWidth="0.7" />
        <line x1="0" y1="1000" x2="500" y2="500" stroke="#D4AF37" strokeWidth="0.7" />
        <line x1="1000" y1="1000" x2="500" y2="500" stroke="#D4AF37" strokeWidth="0.7" />
        <line x1="500" y1="0" x2="500" y2="1000" stroke="rgba(255,255,255,0.18)" strokeWidth="0.5" />
        <line x1="0" y1="500" x2="1000" y2="500" stroke="rgba(255,255,255,0.18)" strokeWidth="0.5" />
      </svg>

      {/* Expanding Concentric Diamond Tunnel Pulling You Into ADXverse */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        {FRAMES.map((i) => {
          const depth = ((i / FRAMES.length) + progress / 100) % 1;
          const size = 90 + depth * 920;
          const opacity = Math.sin(depth * Math.PI) * (i % 2 === 0 ? 0.52 : 0.28);
          return (
            <div
              key={i}
              style={{
                width: `${size}px`,
                height: `${size}px`,
                opacity,
                transform: `rotate(${45 + depth * 12}deg) scale(${phase === "warp" ? 2.4 : 1})`,
                borderColor: i % 2 === 0 ? "#D4AF37" : "rgba(255,255,255,0.5)",
              }}
              className="absolute border transition-transform duration-500 ease-out"
            />
          );
        })}
      </div>

      {/* Top Coordinates */}
      <div className="relative z-10 flex w-full max-w-[1600px] items-center justify-between text-[12px] font-light tracking-[0.04em] text-[#9A9FA8]">
        <span className="tabular-nums">22.5726° N · 88.3639° E</span>
        <span>Five divisions · One core</span>
      </div>

      {/* Center Kinetic Typography */}
      <div
        className="relative z-10 flex flex-col items-center text-center"
        style={{
          transform: `scale(${phase === "warp" ? 1.45 : Math.min(scaleDrive * 0.72 + 0.32, 1.06)})`,
          transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        <Image
          src="/brand/adx-mark-gold.png"
          alt="ADX emblem"
          width={68}
          height={64}
          priority
          className="mb-5 h-14 w-auto drop-shadow-[0_0_24px_rgba(212,175,55,0.4)] sm:h-16"
        />

        <p className="font-serif text-lg italic tracking-[0.02em] text-[#E7C96D] sm:text-xl">
          {stageWord}
        </p>

        <div className="mt-5 flex items-center gap-5">
          <span className="hidden h-[1px] w-10 bg-[#D4AF37]/60 sm:block" />
          <Image
            src="/brand/adxverse-wordmark-ivory.png"
            alt="ADXverse"
            width={340}
            height={29}
            priority
            className="h-[22px] w-auto sm:h-[28px] lg:h-[32px]"
          />
          <span className="hidden h-[1px] w-10 bg-[#D4AF37]/60 sm:block" />
        </div>

        <p className="mt-5 text-[13.5px] font-light tracking-[0.04em] text-[#B8BEC9]">
          Technology · Creativity · Engineering
        </p>
      </div>

      {/* Bottom Calibrated Rail */}
      <div className="relative z-10 w-full max-w-[1600px]">
        <div className="flex items-center justify-between text-[12px] font-light">
          <span className="text-[#9A9FA8]">Preparing your experience</span>
          <span className="tabular-nums text-[#F2DA83]">{String(progress).padStart(3, "0")}%</span>
        </div>
        <div className="mt-3 h-[1px] w-full overflow-hidden bg-white/15">
          <div
            className="h-full bg-gradient-to-r from-[#D4AF37]/40 via-[#F2DA83] to-[#D4AF37]"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}
