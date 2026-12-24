"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Bell, LogOut, Menu, PanelLeft, Search } from "lucide-react";
import { getModuleByRoute } from "@/lib/modules";
import { osApiFetch } from "@/lib/os-client";
import {
  BRAND_TOKENS,
  KEYBOARD_SHORTCUTS,
  type WorkspaceViewState,
} from "@/lib/theme";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";
import { useWorkspace } from "./WorkspaceContext";

const VIEW_STATE_OPTIONS: readonly {
  id: WorkspaceViewState;
  label: string;
}[] = [
  { id: "demo", label: "Demo" },
  { id: "empty", label: "Empty" },
  { id: "loading", label: "Load" },
  { id: "error", label: "Error" },
];

export function CommandBar() {
  const pathname = usePathname();
  const router = useRouter();
  const activeModule = getModuleByRoute(pathname);
  const style = { "--module-color": activeModule.color } as CSSProperties;
  const [authUser, setAuthUser] = useState<{
    fullName: string;
    orgCode: string;
    orgName: string;
  } | null>(null);
  const [unreadNotes, setUnreadNotes] = useState(0);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await osApiFetch("auth/context");
        if (!active) return;
        if (!res.ok) {
          setAuthUser(null);
          return;
        }
        const data = (await res.json()) as {
          user?: { full_name?: string };
          organisation?: { code?: string; name?: string };
        };
        if (!active) return;
        setAuthUser({
          fullName: data.user?.full_name || "Operator",
          orgCode: data.organisation?.code || "ADG",
          orgName: data.organisation?.name || BRAND_TOKENS.organisation,
        });
        const nRes = await osApiFetch("notifications");
        if (active && nRes.ok) {
          const notes = (await nRes.json()) as { is_read: boolean }[];
          setUnreadNotes(notes.filter((n) => !n.is_read).length);
        }
      } catch {
        if (active) setAuthUser(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [pathname]);

  const handleLogout = async () => {
    await osApiFetch("auth/logout", { method: "POST" }).catch(() => null);
    setAuthUser(null);
    router.push("/os/login");
  };

  const {
    viewState,
    setViewState,
    openCommandPalette,
    toggleSidebarCollapsed,
    setMobileNavOpen,
    inspectorRecord,
    backContext,
  } = useWorkspace();

  return (
    <header className="sticky top-0 z-30 flex h-15 shrink-0 items-center justify-between gap-3 border-b border-adx-border bg-adx-sidebar px-3.5 sm:px-6">
      {/* Left: Navigation toggle, Back context, Module breadcrumb */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open navigation menu"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-adx-border bg-adx-muted text-adx-primary transition-colors hover:border-adx-gold/50 md:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          aria-label="Toggle module rail"
          title={`Toggle navigation rail (${KEYBOARD_SHORTCUTS.toggleSidebar})`}
          className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-adx-border bg-adx-muted text-adx-secondary transition-colors hover:border-adx-gold/50 hover:text-adx-primary md:inline-flex"
        >
          <PanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {backContext && (
          <Link
            href={backContext.href}
            className="hidden items-center gap-1 rounded-[3px] border border-adx-border bg-adx-muted px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-adx-secondary transition-colors hover:border-adx-gold/40 hover:text-adx-gold sm:inline-flex"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            <span>{backContext.label}</span>
          </Link>
        )}

        <span
          style={style}
          className="adx-module-indicator hidden h-6 w-[3px] shrink-0 rounded-[1px] sm:block"
          aria-hidden="true"
        />

        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-adx-secondary">
            <li className="hidden sm:inline">
              <Link
                href="/os"
                className="text-adx-gold transition-opacity hover:opacity-80"
              >
                {BRAND_TOKENS.brand}
              </Link>
            </li>
            <li className="hidden sm:inline" aria-hidden="true">
              /
            </li>
            <li className="hidden md:inline">{activeModule.group}</li>
            <li className="hidden md:inline" aria-hidden="true">
              /
            </li>
            <li className="truncate font-sans text-base font-bold normal-case tracking-[-0.015em] text-adx-primary">
              {activeModule.name}
            </li>
            {inspectorRecord && (
              <>
                <li aria-hidden="true">/</li>
                <li className="hidden truncate text-adx-gold lg:inline">
                  {inspectorRecord.code}
                </li>
              </>
            )}
          </ol>
        </nav>
      </div>

      {/* Right: Command Palette trigger, State Inspector, Theme Switcher, Org Marker */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={openCommandPalette}
          aria-label="Open command palette"
          className="inline-flex h-8 items-center gap-2 rounded-[3px] border border-adx-border bg-adx-bg px-2.5 text-xs text-adx-secondary transition-colors hover:border-adx-gold/50 hover:text-adx-primary focus-visible:outline-2 focus-visible:outline-adx-gold"
        >
          <Search className="h-3.5 w-3.5 text-adx-gold" aria-hidden="true" />
          <span className="hidden lg:inline">Command...</span>
          <kbd className="hidden rounded-[2px] border border-adx-border bg-adx-muted px-1.5 py-0.5 font-mono text-[9px] text-adx-secondary sm:inline">
            {KEYBOARD_SHORTCUTS.commandPalette}
          </kbd>
        </button>

        {/* System UI State Inspector */}
        <div
          role="group"
          aria-label="Inspect system UI state"
          className="hidden items-center rounded-[3px] border border-adx-border bg-adx-bg p-0.5 xl:inline-flex"
        >
          {VIEW_STATE_OPTIONS.map((option) => {
            const active = viewState === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setViewState(option.id)}
                aria-pressed={active}
                className={`rounded-[2px] px-2 py-1 font-mono text-[9px] font-medium uppercase tracking-wider transition-colors ${
                  active
                    ? "bg-adx-muted text-adx-gold"
                    : "text-adx-secondary hover:text-adx-primary"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <ThemeSwitcher compact />

        {authUser ? (
          <div className="flex items-center gap-2 border-l border-adx-border pl-2.5">
            <Link
              href="/os/tasks"
              aria-label={`Notifications (${unreadNotes} unread)`}
              className="relative inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-adx-border bg-adx-bg text-adx-secondary hover:border-adx-gold/50 hover:text-adx-gold"
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              {unreadNotes > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-adx-gold px-1 font-mono text-[9px] font-bold text-[#0D0D0D]">
                  {unreadNotes}
                </span>
              )}
            </Link>
            <div
              className="hidden items-center gap-2 sm:inline-flex"
              title={`${authUser.fullName} · ${authUser.orgName}`}
            >
              <span className="flex h-6 items-center justify-center rounded-[2px] border border-adx-gold/40 bg-adx-muted px-1.5 font-mono text-[10px] font-bold tracking-wider text-adx-gold">
                {authUser.orgCode}
              </span>
              <span className="hidden text-[11px] font-medium text-adx-primary md:inline">
                {authUser.fullName}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-adx-border bg-adx-bg text-adx-secondary hover:border-[#EF4444]/50 hover:text-[#EF4444]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <Link
            href="/os/login"
            className="inline-flex h-8 items-center rounded-[3px] border border-adx-gold/50 bg-adx-muted px-2.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-adx-gold hover:bg-adx-gold hover:text-[#0D0D0D]"
          >
            Sign In
          </Link>
        )}
      </div>
    </header>
  );
}
