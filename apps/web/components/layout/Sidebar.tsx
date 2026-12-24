"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  NAVIGATION_GROUPS,
  getModuleByRoute,
  getModulesByGroup,
} from "@/lib/modules";
import { BRAND_TOKENS, KEYBOARD_SHORTCUTS } from "@/lib/theme";
import { AdxOsLogo } from "@/components/brand/AdxOsLogo";
import { useWorkspace } from "@/components/shell/WorkspaceContext";
import { NavigationItem } from "./NavigationItem";

export function Sidebar() {
  const pathname = usePathname();
  const activeModule = getModuleByRoute(pathname);
  const {
    sidebarCollapsed,
    toggleSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
  } = useWorkspace();

  const closeMobile = () => setMobileNavOpen(false);

  const renderBrandHeader = (compact: boolean, showCloseButton: boolean) => (
    <div
      className={`flex h-14 shrink-0 items-center border-b border-adx-border bg-adx-sidebar ${
        compact ? "justify-center px-2" : "justify-between px-3.5"
      }`}
    >
      <Link
        href="/os"
        onClick={closeMobile}
        className="flex min-w-0 items-center rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-adx-gold"
      >
        <AdxOsLogo size="sm" showWordmark={!compact} />
      </Link>

      {showCloseButton && (
        <button
          type="button"
          onClick={closeMobile}
          aria-label="Close navigation menu"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] border border-adx-border bg-adx-muted text-adx-secondary transition-colors hover:border-adx-gold/40 hover:text-adx-primary md:hidden"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );

  const renderNavGroups = (compact: boolean, onNavigate?: () => void) => (
    <nav
      aria-label="Primary module navigation"
      className="flex-1 overflow-y-auto px-2.5 py-3.5"
    >
      <div className="space-y-4">
        {NAVIGATION_GROUPS.map((group) => {
          const items = getModulesByGroup(group.id);
          return (
            <div key={group.id}>
              {!compact ? (
                <div className="mb-1.5 flex items-center justify-between border-b border-adx-border/70 px-2 pb-1">
                  <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-adx-secondary">
                    {group.label}
                  </p>
                  <span className="font-mono text-[9px] tabular-nums text-adx-secondary/60">
                    {String(items.length).padStart(2, "0")}
                  </span>
                </div>
              ) : (
                <div
                  className="mx-auto mb-1.5 h-px w-5 bg-adx-border"
                  aria-hidden="true"
                />
              )}
              <ul className="space-y-0.5">
                {items.map((mod) => (
                  <li key={mod.id}>
                    <NavigationItem
                      module={mod}
                      isActive={activeModule.id === mod.id}
                      compact={compact}
                      onNavigate={onNavigate}
                    />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </nav>
  );

  const renderSystemFooter = (compact: boolean, showToggle: boolean) => (
    <div className="shrink-0 border-t border-adx-border bg-adx-sidebar p-2.5">
      {!compact && (
        <div className="mb-2 px-1">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-adx-primary">
              {BRAND_TOKENS.brand} Shell
            </span>
            <span className="font-mono text-[9px] text-adx-gold">
              v{BRAND_TOKENS.version}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[10px] text-adx-secondary">
            {BRAND_TOKENS.organisation}
          </p>
          <div className="mt-2 flex items-center gap-2 border-t border-adx-border/60 pt-2 font-mono text-[9px] uppercase tracking-wider">
            <Link href="/" className="text-adx-gold hover:underline">
              Public Site ↗
            </Link>
            <span className="text-adx-border">|</span>
            <Link href="/os/login" className="text-adx-secondary hover:text-adx-primary">
              Sign In
            </Link>
          </div>
        </div>
      )}

      {showToggle && (
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          aria-label={compact ? "Expand module rail" : "Collapse module rail"}
          title={`Toggle rail (${KEYBOARD_SHORTCUTS.toggleSidebar})`}
          className="flex h-7 w-full items-center justify-between gap-2 rounded-[3px] border border-adx-border bg-adx-muted px-2 font-mono text-[10px] uppercase tracking-wider text-adx-secondary transition-colors hover:border-adx-gold/40 hover:text-adx-primary"
        >
          {compact ? (
            <ChevronRight className="mx-auto h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5">
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Collapse Rail</span>
              </span>
              <kbd className="rounded-[2px] border border-adx-border bg-adx-bg px-1 text-[9px]">
                {KEYBOARD_SHORTCUTS.toggleSidebar}
              </kbd>
            </>
          )}
        </button>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop & Tablet sticky module rail (md+) */}
      <aside
        aria-label="ADXverse Module Rail"
        className={`hidden md:sticky md:top-0 md:flex md:h-screen md:shrink-0 md:flex-col md:border-r md:border-adx-border md:bg-adx-sidebar transition-[width] duration-150 ${
          sidebarCollapsed ? "md:w-[64px]" : "md:w-[236px]"
        }`}
      >
        {renderBrandHeader(sidebarCollapsed, false)}
        {renderNavGroups(sidebarCollapsed)}
        {renderSystemFooter(sidebarCollapsed, true)}
      </aside>

      {/* Mobile collapsible drawer (< md) */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-[var(--adx-scrim)]"
            onClick={closeMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-adx-border bg-adx-sidebar">
            {renderBrandHeader(false, true)}
            {renderNavGroups(false, closeMobile)}
            {renderSystemFooter(false, false)}
          </aside>
        </div>
      )}
    </>
  );
}
