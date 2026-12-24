"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { CommandBar } from "@/components/shell/CommandBar";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { InspectorDrawer } from "@/components/shell/InspectorDrawer";
import { WorkspaceProvider } from "@/components/shell/WorkspaceContext";
import { Sidebar } from "./Sidebar";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const isUnauthenticatedAuthRoute = pathname === "/os/login";

  if (isUnauthenticatedAuthRoute) {
    return (
      <div className="adx-os-shell min-h-screen w-full bg-adx-bg text-adx-primary">
        {children}
      </div>
    );
  }

  return (
    <WorkspaceProvider>
      <div className="adx-os-shell flex min-h-screen w-full bg-adx-bg text-adx-primary">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[3px] focus:border focus:border-adx-gold focus:bg-adx-card focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-adx-primary"
        >
          Skip to main content
        </a>

        <Sidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <CommandBar />
          <main id="main-content" className="min-w-0 flex-1">
            {children}
          </main>
        </div>

        <CommandPalette />
        <InspectorDrawer />
      </div>
    </WorkspaceProvider>
  );
}
