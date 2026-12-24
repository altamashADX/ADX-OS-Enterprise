"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowLeft, ArrowUpRight, X } from "lucide-react";
import { getModuleById } from "@/lib/modules";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useWorkspace } from "./WorkspaceContext";

export function InspectorDrawer() {
  const {
    inspectorRecord,
    closeInspector,
    backContext,
    navigateWithRecord,
  } = useWorkspace();

  if (!inspectorRecord) return null;

  const mod = getModuleById(inspectorRecord.moduleId);
  const style = { "--module-color": mod.color } as CSSProperties;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspector-title"
      className="fixed inset-0 z-40 flex justify-end"
    >
      <div
        className="fixed inset-0 bg-[var(--adx-scrim)]"
        onClick={closeInspector}
        aria-hidden="true"
      />

      <aside
        style={style}
        className="relative z-10 flex h-full w-full flex-col border-l border-adx-border bg-adx-sidebar sm:w-[440px]"
      >
        <div
          className="adx-module-indicator h-[2px] w-full shrink-0"
          aria-hidden="true"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-adx-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-adx-gold">
                {inspectorRecord.code}
              </span>
              <ModuleBadge moduleId={inspectorRecord.moduleId} />
              {inspectorRecord.isDemo !== false && (
                <span className="rounded-[2px] border border-adx-border bg-adx-muted px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-widest text-adx-secondary">
                  DEMO
                </span>
              )}
            </div>
            <h2
              id="inspector-title"
              className="mt-2 text-base font-bold tracking-tight text-adx-primary"
            >
              {inspectorRecord.title}
            </h2>
            {inspectorRecord.subtitle && (
              <p className="mt-0.5 text-xs text-adx-secondary">
                {inspectorRecord.subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={closeInspector}
            aria-label="Close contextual inspector"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] border border-adx-border bg-adx-muted text-adx-secondary transition-colors hover:border-adx-gold/50 hover:text-adx-primary focus-visible:outline-2 focus-visible:outline-adx-gold"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Status & Navigation Context */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-adx-border bg-adx-card px-5 py-2.5">
          <StatusBadge status={inspectorRecord.status} size="md" />

          <div className="flex items-center gap-2">
            {backContext && (
              <Link
                href={backContext.href}
                onClick={closeInspector}
                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-adx-secondary hover:text-adx-gold"
              >
                <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                <span>{backContext.label}</span>
              </Link>
            )}

            {inspectorRecord.targetHref && (
              <button
                type="button"
                onClick={() => navigateWithRecord(inspectorRecord)}
                className="inline-flex items-center gap-1 rounded-[3px] border border-adx-gold/40 bg-adx-muted px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-wider text-adx-gold transition-colors hover:bg-adx-hover"
              >
                <span>
                  {inspectorRecord.targetLabel ?? `Open in ${mod.name}`}
                </span>
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {inspectorRecord.sections.map((section) => (
            <section key={section.heading}>
              <h3 className="mb-2 border-b border-adx-border pb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-adx-secondary">
                {section.heading}
              </h3>
              <dl className="divide-y divide-adx-border/60 border border-adx-border bg-adx-card">
                {section.fields.map((field) => (
                  <div
                    key={field.label}
                    className="flex items-baseline justify-between gap-4 px-3 py-2 text-xs"
                  >
                    <dt className="text-adx-secondary">{field.label}</dt>
                    <dd
                      className={`text-right font-medium text-adx-primary ${
                        field.mono ? "font-mono tabular-nums" : ""
                      }`}
                    >
                      {field.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}

          {inspectorRecord.notes && inspectorRecord.notes.length > 0 && (
            <section>
              <h3 className="mb-2 border-b border-adx-border pb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-adx-secondary">
                Operational Context (Demo)
              </h3>
              <ul className="space-y-2">
                {inspectorRecord.notes.map((note, idx) => (
                  <li
                    key={idx}
                    className="border-l-2 border-adx-border pl-3 text-xs leading-relaxed text-adx-secondary"
                  >
                    {note}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Contextual Actions & Deep Links */}
        <div className="border-t border-adx-border bg-adx-card px-5 py-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-adx-secondary">
              Workspace Actions
            </span>
            <span className="font-mono text-[9px] uppercase tracking-wider text-adx-gold">
              Module Routed
            </span>
          </div>

          <p className="text-[11px] leading-relaxed text-adx-secondary">
            {inspectorRecord.targetHref
              ? "Inspect details above or open the dedicated module workspace below to execute persisted create, approval, and export operations."
              : "Inspect details above across this operational record."}
          </p>
        </div>
      </aside>
    </div>
  );
}
