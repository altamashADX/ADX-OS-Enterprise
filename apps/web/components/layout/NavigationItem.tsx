import Link from "next/link";
import type { CSSProperties } from "react";
import type { ModuleDefinition } from "@/lib/modules";
import { ModuleIcon } from "@/components/ui/ModuleIcon";

interface NavigationItemProps {
  module: ModuleDefinition;
  isActive: boolean;
  compact?: boolean;
  onNavigate?: () => void;
}

export function NavigationItem({
  module,
  isActive,
  compact = false,
  onNavigate,
}: NavigationItemProps) {
  const style = { "--module-color": module.color } as CSSProperties;

  return (
    <Link
      href={module.route}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      title={compact ? `${module.navLabel} (${module.group})` : undefined}
      style={style}
      className={`group relative flex items-center gap-3 rounded-[3px] border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-adx-gold ${
        compact ? "justify-center px-2 py-2.5" : "px-3 py-2"
      } ${
        isActive
          ? "border-adx-gold/35 bg-adx-muted font-medium text-adx-primary"
          : "border-transparent text-adx-secondary hover:border-adx-border hover:bg-adx-hover/60 hover:text-adx-primary"
      }`}
    >
      {isActive && (
        <span
          className="absolute inset-y-1 left-0 w-[2px] bg-adx-gold"
          aria-hidden="true"
        />
      )}

      <ModuleIcon
        moduleId={module.id}
        size="sm"
        variant="plain"
        className={
          isActive
            ? "opacity-100"
            : "opacity-80 transition-opacity group-hover:opacity-100"
        }
      />

      {!compact && (
        <span className="truncate text-[13px] font-medium leading-snug tracking-[-0.01em]">
          {module.navLabel}
        </span>
      )}

      {!compact && (
        <span
          className={`adx-module-indicator ml-auto h-1.5 w-1.5 shrink-0 rounded-[1px] transition-opacity ${
            isActive ? "opacity-100" : "opacity-25 group-hover:opacity-75"
          }`}
          aria-hidden="true"
        />
      )}
    </Link>
  );
}
