"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { osApiFetch } from "@/lib/os-client";
import { AdxOsLogo } from "@/components/brand/AdxOsLogo";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") ?? "";
  const mode = searchParams.get("mode") === "invite" ? "invite" : "reset";

  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [skillsInput, setSkillsInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 12) {
      setError("Password must be at least 12 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Password confirmation does not match.");
      return;
    }
    setLoading(true);
    try {
      const parsedSkills =
        mode === "invite" && skillsInput.trim()
          ? skillsInput
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined;
      const res = await osApiFetch("auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          token: token.trim(),
          new_password: newPassword,
          ...(mode === "invite" && phone.trim() ? { phone: phone.trim() } : {}),
          ...(parsedSkills && parsedSkills.length > 0 ? { skills: parsedSkills } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      if (!res.ok) {
        throw new Error(data.detail || "Unable to complete password setup.");
      }
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Password update failed.");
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
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {mode === "invite" ? "STAFF ACCOUNT ACTIVATION" : "CREDENTIAL RESET"}
            </span>
          </div>
          <h1 className="mt-2 text-xl font-bold tracking-tight text-adx-primary">
            {mode === "invite"
              ? "Activate Staff Access"
              : "Set New Work Password"}
          </h1>
          <p className="mt-1 text-xs text-adx-secondary">
            Choose a strong password (minimum 12 characters with uppercase,
            lowercase, number, and symbol). All prior sessions will be revoked.
          </p>
        </div>

        {done ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-2 rounded-[3px] border border-emerald-500/40 bg-emerald-950/25 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                Your password has been updated and active sessions have been
                refreshed. Sign in to enter ADX OS.
              </span>
            </div>
            <Link
              href="/os/login"
              className="inline-flex w-full items-center justify-center rounded-[3px] border border-adx-gold bg-adx-gold px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#090909]"
            >
              Proceed to Sign In →
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="reset-token"
                className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary"
              >
                One-Time Token
              </label>
              <input
                id="reset-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste invitation or reset token"
                className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 font-mono text-xs text-adx-primary focus:border-adx-gold focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reset-new-password"
                className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary"
              >
                New Password (12+ chars)
              </label>
              <input
                id="reset-new-password"
                type="password"
                required
                minLength={12}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-sm text-adx-primary focus:border-adx-gold focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary"
              >
                Confirm New Password
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                required
                minLength={12}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-sm text-adx-primary focus:border-adx-gold focus:outline-none"
              />
            </div>

            {mode === "invite" && (
              <div className="space-y-3 border-t border-adx-border pt-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-adx-gold">
                  Staff Self-Onboarding Profile (Optional)
                </p>
                <div>
                  <label
                    htmlFor="invite-phone"
                    className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary"
                  >
                    Work / Emergency Contact Phone
                  </label>
                  <input
                    id="invite-phone"
                    type="tel"
                    maxLength={40}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXX XXXXX"
                    className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary focus:border-adx-gold focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="invite-skills"
                    className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-adx-secondary"
                  >
                    Core Skills / Trades (comma-separated)
                  </label>
                  <input
                    id="invite-skills"
                    type="text"
                    value={skillsInput}
                    onChange={(e) => setSkillsInput(e.target.value)}
                    placeholder="ACP Cladding, LED Signage, AutoCAD, Site Rigging"
                    className="w-full rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary focus:border-adx-gold focus:outline-none"
                  />
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[3px] border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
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
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Updating Credentials...</span>
                </>
              ) : (
                <span>
                  {mode === "invite" ? "Activate Account & Save Password" : "Confirm Password Reset"}
                </span>
              )}
            </button>
          </form>
        )}

        <div className="mt-5 border-t border-adx-border pt-4">
          <Link
            href="/os/login"
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-adx-secondary hover:text-adx-gold"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function OsResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center font-mono text-xs text-adx-secondary">
          Loading secure recovery terminal...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
