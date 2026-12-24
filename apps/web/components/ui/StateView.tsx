"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Info, RotateCcw } from "lucide-react";

interface StateViewProps {
  variant: "loading" | "empty" | "error";
  title?: string;
  description?: string;
  action?: ReactNode;
  onRetry?: () => void;
  rows?: number;
  className?: string;
}

export function StateView({
  variant,
  title,
  description,
  action,
  onRetry,
  rows = 4,
  className = "",
}: StateViewProps) {
  if (variant === "loading") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={title ?? "Loading workspace data"}
        className={`divide-y divide-adx-border border-y border-adx-border bg-adx-card ${className}`}
      >
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-4 px-5 py-3.5"
          >
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <div className="h-3 w-16 shrink-0 rounded-[2px] bg-adx-muted" />
              <div className="h-3 w-48 max-w-full rounded-[2px] bg-adx-muted" />
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <div className="h-3 w-20 rounded-[2px] bg-adx-muted" />
              <div className="h-4 w-14 rounded-[2px] bg-adx-muted" />
            </div>
          </div>
        ))}
        <span className="sr-only">Loading...</span>
      </div>
    );
  }

  if (variant === "error") {
    return (
      <div
        role="alert"
        className={`flex flex-col items-start justify-between gap-4 border border-[#EF4444]/35 bg-[#EF4444]/[0.05] px-5 py-5 sm:flex-row sm:items-center ${className}`}
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]"
            aria-hidden="true"
          />
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-adx-primary">
              {title ?? "Module Data Feed Unavailable"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-adx-secondary">
              {description ??
                "Workspace feed unavailable. Verify network connectivity or backend API health and retry."}
            </p>
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[3px] border border-adx-border bg-adx-muted px-3 font-mono text-[11px] font-medium uppercase tracking-wider text-adx-primary transition-colors hover:border-adx-gold/50 hover:text-adx-gold"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Recover View</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center border border-dashed border-adx-border bg-adx-muted/40 px-6 py-10 text-center ${className}`}
    >
      <Inbox className="mb-2.5 h-5 w-5 text-adx-secondary" aria-hidden="true" />
      <p className="text-sm font-semibold text-adx-primary">
        {title ?? "No Records Connected"}
      </p>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-adx-secondary">
        {description ??
          "No live records or matching items are present in the current view."}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

interface DemoNoticeProps {
  message?: string;
  compact?: boolean;
}

export function DemoNotice({
  message = "Demonstration dataset active. Figures and entries are structural samples until backend services are connected.",
  compact = false,
}: DemoNoticeProps) {
  return (
    <div
      className={`flex items-center gap-2 border border-adx-border bg-adx-muted/70 ${
        compact ? "px-3 py-1.5" : "px-4 py-2"
      }`}
    >
      <Info className="h-3.5 w-3.5 shrink-0 text-adx-gold" aria-hidden="true" />
      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-adx-gold">
        DEMO
      </span>
      <span className="text-xs text-adx-secondary">{message}</span>
    </div>
  );
}
