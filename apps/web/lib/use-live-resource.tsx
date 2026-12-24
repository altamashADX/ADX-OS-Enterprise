"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Lock, RefreshCw } from "lucide-react";
import { osApiFetch } from "@/lib/os-client";

export interface LiveResourceState<T> {
  data: T | null;
  loading: boolean;
  authRequired: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * Reusable live-API data hook for ADX OS workspaces.
 * Never fabricates data: surfaces `authRequired` cleanly when unauthenticated so
 * components can show an explicit DEMO banner or prompt sign-in.
 */
export function useLiveResource<T>(endpoint: string): LiveResourceState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await osApiFetch(endpoint);
      if (res.status === 401 || res.status === 403) {
        setAuthRequired(true);
        setData(null);
        return;
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { detail?: string };
        setAuthRequired(false);
        setError(body.detail || `API returned status ${res.status}.`);
        return;
      }
      const parsed = (await res.json()) as T;
      setAuthRequired(false);
      setData(parsed);
    } catch (err) {
      setAuthRequired(false);
      setError(
        err instanceof Error ? err.message : "ADX OS backend API unreachable.",
      );
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await load();
    })();
    return () => {
      active = false;
    };
  }, [load]);

  return { data, loading, authRequired, error, reload: load };
}

export function LiveConnectionBanner({
  authRequired,
  error,
  loading,
  onReload,
  moduleLabel,
}: {
  authRequired: boolean;
  error: string | null;
  loading: boolean;
  onReload: () => void;
  moduleLabel: string;
}) {
  if (authRequired) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-adx-gold/30 bg-adx-gold/[0.06] px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-2 text-xs text-adx-primary">
          <Lock className="h-3.5 w-3.5 text-adx-gold" aria-hidden="true" />
          <span>
            <strong>LIVE API AUTH REQUIRED:</strong> Displaying explicitly
            labelled <strong>DEMO</strong> {moduleLabel} records. Sign in to
            access live PostgreSQL workflows.
          </span>
        </div>
        <Link
          href="/os/login"
          className="inline-flex h-7 items-center rounded-[3px] border border-adx-gold/60 bg-adx-gold px-3 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0D0D0D] hover:brightness-110"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EF4444]/35 bg-[#EF4444]/[0.07] px-4 py-2 text-xs text-[#EF4444] sm:px-6">
        <span>{error}</span>
        <button
          type="button"
          onClick={onReload}
          className="inline-flex items-center gap-1 rounded-[3px] border border-adx-border bg-adx-card px-2 py-1 font-mono text-[10px] text-adx-primary"
        >
          <RefreshCw className="h-3 w-3" /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-adx-border bg-adx-muted/50 px-4 py-1.5 sm:px-6">
      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#10B981]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
        <span>LIVE POSTGRESQL CONNECTED · {moduleLabel}</span>
      </div>
      <button
        type="button"
        onClick={onReload}
        disabled={loading}
        className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-adx-secondary hover:text-adx-gold disabled:opacity-50"
      >
        <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
        Sync
      </button>
    </div>
  );
}
