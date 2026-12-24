"use client";

import { useState, type FormEvent } from "react";
import { Building2, KeyRound, Moon, PlugZap, Sun } from "lucide-react";
import { MODULE_REGISTRY } from "@/lib/modules";
import { osApiFetch } from "@/lib/os-client";
import { STATUS_REGISTRY, type OperationalStatus } from "@/lib/statuses";
import { BRAND_TOKENS, THEME_PALETTES } from "@/lib/theme";
import { LiveConnectionBanner, useLiveResource } from "@/lib/use-live-resource";
import { useTheme } from "@/components/theme/ThemeProvider";
import { ModuleBadge } from "@/components/ui/ModuleBadge";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface IntegrationAdapter {
  key: string;
  name: string;
  category: string;
  status: string;
  connected: boolean;
  summary: string;
  missing_requirements: string[];
  documentation_ref: string;
}

interface MembershipChoice {
  membership_id: string;
  status: string;
  organisation: {
    id: string;
    code: string;
    name: string;
  };
  department: {
    name: string;
  } | null;
}

const STATUS_KEYS = Object.keys(STATUS_REGISTRY) as OperationalStatus[];

export function SettingsView() {
  const { theme, setTheme, mounted } = useTheme();
  const activePalette = THEME_PALETTES[theme];
  const intRes = useLiveResource<{ adapters: IntegrationAdapter[] }>("integrations/status");
  const membRes = useLiveResource<MembershipChoice[]>("auth/memberships");
  const [switchStatus, setSwitchStatus] = useState<string | null>(null);
  const [smtpTarget, setSmtpTarget] = useState("");
  const [smtpResult, setSmtpResult] = useState<{ sent: boolean; detail: string } | null>(null);
  const [smtpTesting, setSmtpTesting] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);
    if (newPw.length < 12) {
      setPwErr("New password must be at least 12 characters long.");
      return;
    }
    if (newPw !== confirmPw) {
      setPwErr("Password confirmation does not match.");
      return;
    }
    const res = await osApiFetch("auth/change-password", {
      method: "POST",
      body: JSON.stringify({
        current_password: curPw,
        new_password: newPw,
      }),
    });
    const d = (await res.json().catch(() => ({}))) as { detail?: string };
    if (!res.ok) {
      setPwErr(d.detail || "Password update failed.");
      return;
    }
    setCurPw("");
    setNewPw("");
    setConfirmPw("");
    setPwMsg(d.detail || "Password updated. Sign in again with your new password.");
  };

  const selectOrg = async (organisationId: string) => {
    setSwitchStatus(null);
    const res = await osApiFetch("auth/select-organisation", {
      method: "POST",
      body: JSON.stringify({ organisation_id: organisationId }),
    });
    if (!res.ok) {
      setSwitchStatus("Failed to switch organisation context.");
      return;
    }
    setSwitchStatus("Organisation session updated. Reloading workspace context...");
    window.location.reload();
  };

  const runSmtpTest = async (e: FormEvent) => {
    e.preventDefault();
    setSmtpTesting(true);
    setSmtpResult(null);
    try {
      const res = await osApiFetch("integrations/test-smtp", {
        method: "POST",
        body: JSON.stringify({
          recipient_email: smtpTarget.trim() || null,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        sent?: boolean;
        detail?: string;
      };
      if (!res.ok) {
        setSmtpResult({
          sent: false,
          detail: d.detail || "SMTP check denied or failed.",
        });
      } else {
        setSmtpResult({
          sent: Boolean(d.sent),
          detail: d.detail || "SMTP diagnostic completed.",
        });
      }
    } finally {
      setSmtpTesting(false);
    }
  };

  return (
    <div className="w-full divide-y divide-adx-border">
      {/* Appearance & Theme Preferences */}
      <section
        aria-labelledby="appearance-heading"
        className="bg-adx-card"
      >
        <div className="relative border-b border-adx-border px-4 py-4 sm:px-6">
          <div
            className="absolute inset-y-0 left-0 w-[3px] bg-adx-gold"
            aria-hidden="true"
          />
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-adx-gold">
            {BRAND_TOKENS.brand} System Configuration
          </p>
          <h2
            id="appearance-heading"
            className="mt-1 text-lg font-bold tracking-[-0.015em] text-adx-primary sm:text-xl"
          >
            Appearance &amp; Theme Preference
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-adx-secondary">
            Theme selection persists locally in your browser and restores before
            first paint to prevent visual flash.
          </p>
        </div>

        <div className="p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-px overflow-hidden border border-adx-border bg-adx-border sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setTheme("dark")}
              aria-pressed={mounted ? theme === "dark" : true}
              className={`flex items-start justify-between gap-3 p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-adx-gold ${
                theme === "dark"
                  ? "bg-adx-muted shadow-[inset_2px_0_0_0_var(--adx-gold)]"
                  : "bg-adx-card hover:bg-adx-hover/50"
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-adx-border bg-adx-bg">
                  <Moon className="h-4 w-4 text-adx-gold" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-adx-primary">
                    Dark Mode (Default)
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-adx-secondary">
                    Obsidian {THEME_PALETTES.dark.background} · Graphite{" "}
                    {THEME_PALETTES.dark.card} · Gold{" "}
                    {THEME_PALETTES.dark.brandAccent}
                  </p>
                </div>
              </div>
              {mounted && theme === "dark" && (
                <StatusBadge status="approved" label="Active" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setTheme("light")}
              aria-pressed={mounted ? theme === "light" : false}
              className={`flex items-start justify-between gap-3 p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-adx-gold ${
                theme === "light"
                  ? "bg-adx-muted shadow-[inset_2px_0_0_0_var(--adx-gold)]"
                  : "bg-adx-card hover:bg-adx-hover/50"
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-adx-border bg-adx-bg">
                  <Sun className="h-4 w-4 text-adx-gold" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-adx-primary">
                    Light Mode
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-adx-secondary">
                    Surface {THEME_PALETTES.light.background} · Panel{" "}
                    {THEME_PALETTES.light.card} · Ink{" "}
                    {THEME_PALETTES.light.textPrimary}
                  </p>
                </div>
              </div>
              {mounted && theme === "light" && (
                <StatusBadge status="approved" label="Active" />
              )}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden border border-adx-border bg-adx-border sm:grid-cols-4">
            <div className="bg-adx-muted/60 px-3.5 py-2.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                Platform
              </p>
              <p className="mt-0.5 font-mono text-xs font-semibold text-adx-primary">
                {BRAND_TOKENS.name} v{BRAND_TOKENS.version}
              </p>
            </div>
            <div className="bg-adx-muted/60 px-3.5 py-2.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                Background
              </p>
              <p className="mt-0.5 font-mono text-xs font-semibold text-adx-primary">
                {activePalette.background}
              </p>
            </div>
            <div className="bg-adx-muted/60 px-3.5 py-2.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                Surface / Card
              </p>
              <p className="mt-0.5 font-mono text-xs font-semibold text-adx-primary">
                {activePalette.card}
              </p>
            </div>
            <div className="bg-adx-muted/60 px-3.5 py-2.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-adx-secondary">
                Elevated / Border
              </p>
              <p className="mt-0.5 font-mono text-xs font-semibold text-adx-primary">
                {activePalette.elevated} · {activePalette.border}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Centralised Module Colour Registry */}
      <section aria-labelledby="module-tokens-heading" className="bg-adx-card">
        <div className="border-b border-adx-border px-4 py-3.5 sm:px-6">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-adx-secondary">
            Centralised Registry
          </p>
          <h2
            id="module-tokens-heading"
            className="mt-0.5 text-base font-bold tracking-tight text-adx-primary"
          >
            Module Colour System
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-px bg-adx-border sm:grid-cols-2 lg:grid-cols-3">
          {MODULE_REGISTRY.map((mod) => (
            <div
              key={mod.id}
              className="flex items-center justify-between gap-3 bg-adx-card px-4 py-3 sm:px-6"
            >
              <ModuleBadge moduleId={mod.id} />
              <span className="font-mono text-[11px] text-adx-secondary">
                {mod.color}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Operational Status Registry */}
      <section aria-labelledby="status-tokens-heading" className="bg-adx-card">
        <div className="border-b border-adx-border px-4 py-3.5 sm:px-6">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-adx-secondary">
            Centralised Registry
          </p>
          <h2
            id="status-tokens-heading"
            className="mt-0.5 text-base font-bold tracking-tight text-adx-primary"
          >
            Operational Status Registry
          </h2>
        </div>

        <div className="flex flex-wrap gap-3 p-4 sm:p-6">
          {STATUS_KEYS.map((statusKey) => (
            <div
              key={statusKey}
              className="flex items-center gap-2.5 rounded-[3px] border border-adx-border bg-adx-muted/60 px-3 py-2"
            >
              <StatusBadge status={statusKey} size="md" />
              <span className="font-mono text-[11px] text-adx-secondary">
                {STATUS_REGISTRY[statusKey].color}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Active Organisation Context & External Integrations */}
      <section aria-labelledby="integrations-heading" className="bg-adx-card">
        <div className="border-b border-adx-border px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2 text-adx-gold">
            <PlugZap className="h-4 w-4" />
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em]">
              Connected Services &amp; External Adapters
            </p>
          </div>
          <h2 id="integrations-heading" className="mt-0.5 text-base font-bold tracking-tight text-adx-primary">
            External Integrations &amp; Tenant Session Switcher
          </h2>
        </div>

        <LiveConnectionBanner
          authRequired={intRes.authRequired}
          error={intRes.error}
          loading={intRes.loading}
          onReload={() => {
            void intRes.reload();
            void membRes.reload();
          }}
          moduleLabel="Integrations & Tenant Context"
        />

        {switchStatus && (
          <div className="border-b border-adx-border bg-adx-gold/10 px-6 py-2 font-mono text-xs text-adx-gold">
            {switchStatus}
          </div>
        )}

        {!membRes.authRequired && membRes.data && (
          <div className="border-b border-adx-border px-4 py-4 sm:px-6">
            <div className="flex items-center gap-2 text-adx-secondary">
              <Building2 className="h-3.5 w-3.5" />
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider">
                Organisation Memberships ({membRes.data.length})
              </p>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {membRes.data.map((m) => (
                <button
                  key={m.membership_id}
                  type="button"
                  onClick={() => void selectOrg(m.organisation.id)}
                  className="rounded-[3px] border border-adx-border bg-adx-bg px-3 py-1.5 text-left text-xs hover:border-adx-gold"
                >
                  <span className="font-mono font-semibold text-adx-gold">{m.organisation.code}</span>{" "}
                  <span className="text-adx-primary">{m.organisation.name}</span>
                  {m.department?.name && (
                    <span className="ml-1.5 text-[10px] text-adx-secondary">({m.department.name})</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {!intRes.authRequired && intRes.data && (
          <>
            <div className="grid grid-cols-1 gap-px bg-adx-border md:grid-cols-2 lg:grid-cols-3">
              {intRes.data.adapters.map((a) => (
                <div key={a.key} className="space-y-1.5 bg-adx-card p-4 sm:px-6">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-adx-primary">{a.name}</span>
                    <StatusBadge
                      status={a.connected ? "approved" : a.status === "configured" ? "in-progress" : "pending"}
                      label={a.status}
                    />
                  </div>
                  <p className="text-[11px] leading-relaxed text-adx-secondary">{a.summary}</p>
                  {a.missing_requirements.length > 0 && (
                    <p className="font-mono text-[10px] text-adx-secondary">
                      Needs: {a.missing_requirements.join(", ")}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={runSmtpTest}
              className="flex flex-wrap items-center gap-2 border-t border-adx-border bg-adx-bg/60 px-4 py-3 sm:px-6"
            >
              <span className="font-mono text-[10px] uppercase tracking-wider text-adx-gold">
                SMTP Email Delivery Check
              </span>
              <input
                type="email"
                value={smtpTarget}
                onChange={(e) => setSmtpTarget(e.target.value)}
                placeholder="Recipient email (defaults to signed-in user)"
                className="min-w-[240px] flex-1 rounded-[3px] border border-adx-border bg-adx-card px-2.5 py-1.5 text-xs text-adx-primary focus:border-adx-gold focus:outline-none"
              />
              <button
                type="submit"
                disabled={smtpTesting}
                className="rounded-[3px] border border-adx-gold/60 bg-adx-gold/15 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-adx-gold hover:bg-adx-gold/25 disabled:opacity-60"
              >
                {smtpTesting ? "Testing SMTP..." : "Send Test Email"}
              </button>
              {smtpResult && (
                <span
                  className={`w-full font-mono text-[11px] ${
                    smtpResult.sent ? "text-emerald-300" : "text-amber-300"
                  }`}
                >
                  {smtpResult.detail}
                </span>
              )}
            </form>
          </>
        )}
      </section>

      {/* Account Password & Session Security */}
      {!intRes.authRequired && (
        <section aria-labelledby="security-password-heading" className="bg-adx-card">
          <div className="border-b border-adx-border px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-2 text-adx-gold">
              <KeyRound className="h-4 w-4" />
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em]">
                Credential &amp; Session Rotation
              </p>
            </div>
            <h2 id="security-password-heading" className="mt-0.5 text-base font-bold tracking-tight text-adx-primary">
              Change Account Password
            </h2>
          </div>
          <form onSubmit={handleChangePassword} className="grid max-w-2xl grid-cols-1 gap-3 p-4 sm:grid-cols-3 sm:p-6">
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder="Current Password *"
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              className="rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary focus:border-adx-gold focus:outline-none"
            />
            <input
              type="password"
              required
              minLength={12}
              autoComplete="new-password"
              placeholder="New Password (12+ chars) *"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary focus:border-adx-gold focus:outline-none"
            />
            <input
              type="password"
              required
              minLength={12}
              autoComplete="new-password"
              placeholder="Confirm New Password *"
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="rounded-[3px] border border-adx-border bg-adx-bg px-3 py-2 text-xs text-adx-primary focus:border-adx-gold focus:outline-none"
            />
            {pwErr && (
              <p className="sm:col-span-3 font-mono text-xs text-[#FCA5A5]">{pwErr}</p>
            )}
            {pwMsg && (
              <p className="sm:col-span-3 font-mono text-xs text-[#4ADE80]">{pwMsg}</p>
            )}
            <div className="sm:col-span-3">
              <button
                type="submit"
                className="rounded-[3px] border border-adx-gold bg-adx-gold px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D0D0D]"
              >
                Rotate Password &amp; Revoke Active Sessions
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
