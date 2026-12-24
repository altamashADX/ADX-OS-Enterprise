"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { osApiFetch } from "@/lib/os-client";
import { AdxOsLogo } from "@/components/brand/AdxOsLogo";

export default function OsForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [devRecoveryPath, setDevRecoveryPath] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmittedMessage(null);
    setDevRecoveryPath(null);
    setLoading(true);
    try {
      const res = await osApiFetch("auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        detail?: string;
        recovery_path?: string | null;
      };
      if (!res.ok) {
        throw new Error(data.detail || "Unable to initiate password recovery.");
      }
      setSubmittedMessage(
        data.detail ||
          "If an active account matches that email, a one-time recovery link has been issued.",
      );
      if (data.recovery_path) {
        setDevRecoveryPath(data.recovery_path);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recovery request failed.");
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
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ACCOUNT RECOVERY</span>
          </div>
          <h1 className="mt-2 text-xl font-bold tracking-tight text-adx-primary">
            Reset Work Account Password
          </h1>
          <p className="mt-1 text-xs text-adx-secondary">
            Enter your registered ADX OS email. A time-limited single-use reset
            token will be emailed via SMTP (or handed off in local mode).
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="recovery-email"
              className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary"
            >
              Work Email
            </label>
            <input
              id="recovery-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@adxverse.com"
              className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-sm text-adx-primary focus:border-adx-gold focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[3px] border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {submittedMessage && (
            <div
              role="status"
              className="space-y-2 rounded-[3px] border border-emerald-500/40 bg-emerald-950/25 p-3 text-xs text-emerald-200"
            >
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>{submittedMessage}</span>
              </div>
              {devRecoveryPath && (
                <div className="border-t border-emerald-500/30 pt-2">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-adx-gold">
                    Local Dev One-Time Link Ready
                  </p>
                  <Link
                    href={devRecoveryPath}
                    className="mt-1 inline-block font-mono text-[11px] font-semibold text-adx-gold underline"
                  >
                    Open Reset Form →
                  </Link>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-[3px] border border-adx-gold bg-adx-gold px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#090909] transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Issuing Recovery Link...</span>
              </>
            ) : (
              <span>Send Recovery Instructions</span>
            )}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between border-t border-adx-border pt-4">
          <Link
            href="/os/login"
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-adx-secondary hover:text-adx-gold"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Back to Sign In</span>
          </Link>
          <Link
            href="/os/reset-password"
            className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary hover:text-adx-gold"
          >
            Have a token? →
          </Link>
        </div>
      </div>
    </div>
  );
}
