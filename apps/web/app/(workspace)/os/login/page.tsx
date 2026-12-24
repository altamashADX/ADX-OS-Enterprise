"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Loader2, Lock } from "lucide-react";
import { osApiFetch } from "@/lib/os-client";
import { BRAND_TOKENS } from "@/lib/theme";
import { AdxOsLogo } from "@/components/brand/AdxOsLogo";

export default function OsLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await osApiFetch("auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      if (!res.ok) {
        throw new Error(data.detail || "Authentication failed.");
      }
      router.push("/os");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to authenticate with ADX OS API.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md border border-adx-border bg-adx-card p-6 sm:p-8">
        <div className="border-b border-adx-border pb-4">
          <div className="mb-3">
            <AdxOsLogo size="md" />
          </div>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-adx-gold">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>INTERNAL AUTHENTICATION</span>
          </div>
          <h1 className="mt-2 text-xl font-bold tracking-tight text-adx-primary">
            Sign in to {BRAND_TOKENS.organisation}
          </h1>
          <p className="mt-1 text-xs text-adx-secondary">
            Cookie-backed JWT + Double-Submit CSRF session for CRM enquiries,
            RBAC governance, and CMS administration.
          </p>
        </div>

        <form onSubmit={handleLogin} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="os-email"
              className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary"
            >
              Work Email
            </label>
            <input
              id="os-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-sm text-adx-primary focus:border-adx-gold focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="os-password"
                className="block font-mono text-[10px] uppercase tracking-wider text-adx-secondary"
              >
                Password
              </label>
              <Link
                href="/os/forgot-password"
                className="font-mono text-[10px] uppercase tracking-wider text-adx-gold hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <input
              id="os-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-sm text-adx-primary focus:border-adx-gold focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[3px] border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-[3px] border border-adx-gold bg-adx-gold px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#090909] transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Authenticating...</span>
              </>
            ) : (
              <span>Sign In to ADX OS</span>
            )}
          </button>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-adx-border pt-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-adx-secondary hover:text-adx-gold"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            <span>Back to Public Website</span>
          </Link>
          <Link
            href="/os/reset-password?mode=invite"
            className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary hover:text-adx-gold"
          >
            Activate Staff Invite →
          </Link>
        </div>
      </div>
    </div>
  );
}
