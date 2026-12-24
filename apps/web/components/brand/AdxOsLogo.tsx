"use client";

import { useId } from "react";
import { BRAND_TOKENS } from "@/lib/theme";

interface AdxOsLogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  subtitle?: string;
  badge?: string;
}

const SIZE_MAP = {
  sm: "h-8 w-8",
  md: "h-9 w-9",
  lg: "h-11 w-11",
} as const;

export function AdxOsLogo({
  size = "sm",
  showWordmark = true,
  subtitle = BRAND_TOKENS.brand,
  badge,
}: AdxOsLogoProps) {
  const uid = useId().replace(/:/g, "");
  const goldId = `adxos-gold-${uid}`;

  return (
    <span className="inline-flex min-w-0 items-center gap-2.5">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={`${SIZE_MAP[size]} shrink-0 drop-shadow-[0_2px_8px_rgba(181,163,74,0.2)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={goldId} x1="22" y1="16" x2="50" y2="49" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E5D27B" />
            <stop offset="55%" stopColor="#B5A34A" />
            <stop offset="100%" stopColor="#8C7A2D" />
          </linearGradient>
        </defs>
        <rect
          x="2.5"
          y="2.5"
          width="59"
          height="59"
          rx="14"
          className="fill-adx-bg stroke-[#B5A34A]"
          strokeOpacity="0.82"
          strokeWidth="2.2"
        />
        <path d="M22.5 49L42.8 16.5H50.2L30 49H22.5Z" fill={`url(#${goldId})`} />
        <path
          d="M12.2 49L25.4 20.6C27.4 16.4 33.4 16.4 35.4 20.6L49.2 49H40.4L30.4 27.6L20.8 49H12.2Z"
          className="fill-[var(--adx-text-primary)]"
        />
      </svg>

      {showWordmark && (
        <span className="min-w-0 text-left">
          <span className="flex items-center gap-1.5">
            <span className="font-display text-[15px] font-semibold leading-none tracking-[0.06em] text-adx-primary">
              ADX <span className="text-adx-gold">OS</span>
            </span>
            {badge && (
              <span className="rounded-[4px] border border-adx-gold/35 bg-adx-muted px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest text-adx-gold">
                {badge}
              </span>
            )}
          </span>
          {subtitle && (
            <span className="mt-1 block truncate text-[11px] font-normal tracking-[0.14em] text-adx-secondary">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
