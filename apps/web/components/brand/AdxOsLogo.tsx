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
  subtitle = BRAND_TOKENS.fullBrand,
  badge = BRAND_TOKENS.brand,
}: AdxOsLogoProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `adxos-bg-${uid}`;
  const goldId = `adxos-gold-${uid}`;

  return (
    <span className="inline-flex min-w-0 items-center gap-2.5">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={`${SIZE_MAP[size]} shrink-0 drop-shadow-[0_1px_6px_rgba(212,175,55,0.22)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1A1A1E" />
            <stop offset="100%" stopColor="#08080A" />
          </linearGradient>
          <linearGradient id={goldId} x1="16" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F7E7A9" />
            <stop offset="50%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#A57E1C" />
          </linearGradient>
        </defs>
        <path
          d="M16 4H48L60 16V48L48 60H16L4 48V16L16 4Z"
          fill={`url(#${bgId})`}
          stroke="#D4AF37"
          strokeOpacity="0.85"
          strokeWidth="2.4"
        />
        <path
          d="M18.5 8.5H45.5L55.5 18.5V45.5L45.5 55.5H18.5L8.5 45.5V18.5L18.5 8.5Z"
          stroke="#342E20"
          strokeWidth="1.2"
        />
        <path d="M32 13L48 48H40.5L32 28.5L23.5 48H16L32 13Z" fill={`url(#${goldId})`} />
        <path d="M18.5 23H24L45.5 48H40L18.5 23Z" fill={`url(#${goldId})`} fillOpacity="0.94" />
        <path d="M45.5 23H40L18.5 48H24L45.5 23Z" fill={`url(#${goldId})`} fillOpacity="0.94" />
        <polygon
          points="32,30.5 37.5,36 32,41.5 26.5,36"
          fill="#09090B"
          stroke="#F7E7A9"
          strokeWidth="1.8"
        />
        <circle cx="32" cy="36" r="2.1" fill="#F7E7A9" />
      </svg>

      {showWordmark && (
        <span className="min-w-0 text-left">
          <span className="flex items-center gap-1.5">
            <span className="text-sm font-bold tracking-[0.07em] text-adx-primary">
              ADX <span className="text-adx-gold">OS</span>
            </span>
            {badge && (
              <span className="rounded-[2px] border border-adx-gold/35 bg-adx-muted px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest text-adx-gold">
                {badge}
              </span>
            )}
          </span>
          {subtitle && (
            <span className="mt-0.5 block truncate font-mono text-[8px] uppercase tracking-[0.05em] text-adx-secondary">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
