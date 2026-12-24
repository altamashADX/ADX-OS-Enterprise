"use client";

import { useEffect, useRef, useState } from "react";

export function CustomCursor() {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const coreRef = useRef<HTMLDivElement | null>(null);
  const [label, setLabel] = useState<string>("");
  const [interactive, setInteractive] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (
      !window.matchMedia("(pointer: fine)").matches ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let mx = -120;
    let my = -120;
    let ox = -120;
    let oy = -120;
    let rafId = 0;

    const inspect = (el: Element | null) => {
      const tagged = el?.closest<HTMLElement>("[data-cursor]");
      if (tagged && tagged.dataset.cursor) {
        setLabel(tagged.dataset.cursor);
        setInteractive(true);
      } else if (el?.closest("a, button, summary, input, select, textarea")) {
        setLabel("");
        setInteractive(true);
      } else {
        setLabel("");
        setInteractive(false);
      }
    };

    const onMove = (e: MouseEvent) => {
      mx = e.clientX;
      my = e.clientY;
      setVisible(true);
      if (coreRef.current) {
        coreRef.current.style.transform = `translate3d(${mx}px, ${my}px, 0) translate(-50%, -50%) rotate(45deg)`;
      }
      inspect(e.target as Element | null);
    };

    const onScroll = () => {
      if (mx < 0 || my < 0) return;
      inspect(document.elementFromPoint(mx, my));
    };

    const onLeave = () => {
      setVisible(false);
      setLabel("");
      setInteractive(false);
    };

    const loop = () => {
      ox += (mx - ox) * 0.16;
      oy += (my - oy) * 0.16;
      if (outerRef.current) {
        outerRef.current.style.transform = `translate3d(${ox}px, ${oy}px, 0) translate(-50%, -50%)`;
      }
      rafId = requestAnimationFrame(loop);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    rafId = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("mouseleave", onLeave);
      cancelAnimationFrame(rafId);
    };
  }, []);

  const hasWord = label.length > 0;

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-[75] hidden lg:block transition-opacity duration-250 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
      aria-hidden="true"
    >
      {/* Unique Architectural Drafting Crosshair / Targeting Bracket Reticle */}
      <div
        ref={outerRef}
        className="fixed top-0 left-0 flex items-center justify-center"
      >
        {hasWord ? (
          /* Sharp Chamfered Obsidian-Gold Action Tag */
          <div className="relative flex items-center gap-2 border border-[#D4AF37] bg-[#070708]/92 px-3.5 py-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.45)] backdrop-blur-md">
            <span className="h-1.5 w-1.5 rotate-45 bg-[#E7C96D]" />
            <span className="font-serif text-[13px] italic tracking-[0.04em] text-[#F5F3EE]">
              {label}
            </span>
          </div>
        ) : (
          /* Architectural Diamond & Corner Tick Reticle */
          <div
            className={`relative transition-all duration-250 ease-out ${
              interactive ? "h-10 w-10 rotate-45" : "h-7 w-7 rotate-0"
            }`}
          >
            {/* 4 crisp L-bracket corners */}
            <span className={`absolute top-0 left-0 h-2 w-2 border-t border-l ${interactive ? "border-[#E7C96D]" : "border-[#D4AF37]/75"}`} />
            <span className={`absolute top-0 right-0 h-2 w-2 border-t border-r ${interactive ? "border-[#E7C96D]" : "border-[#D4AF37]/75"}`} />
            <span className={`absolute bottom-0 left-0 h-2 w-2 border-b border-l ${interactive ? "border-[#E7C96D]" : "border-[#D4AF37]/75"}`} />
            <span className={`absolute bottom-0 right-0 h-2 w-2 border-b border-r ${interactive ? "border-[#E7C96D]" : "border-[#D4AF37]/75"}`} />
            {/* Subtle hairline cross ticks */}
            {!interactive && (
              <>
                <span className="absolute top-1/2 -left-2 h-[1px] w-1.5 -translate-y-1/2 bg-[#D4AF37]/50" />
                <span className="absolute top-1/2 -right-2 h-[1px] w-1.5 -translate-y-1/2 bg-[#D4AF37]/50" />
                <span className="absolute -top-2 left-1/2 h-1.5 w-[1px] -translate-x-1/2 bg-[#D4AF37]/50" />
                <span className="absolute -bottom-2 left-1/2 h-1.5 w-[1px] -translate-x-1/2 bg-[#D4AF37]/50" />
              </>
            )}
          </div>
        )}
      </div>

      {/* Crisp rotated diamond core */}
      <div
        ref={coreRef}
        className={`fixed top-0 left-0 h-1.5 w-1.5 bg-[#E7C96D] transition-opacity duration-150 ${
          hasWord ? "opacity-0" : "opacity-100"
        }`}
      />
    </div>
  );
}
