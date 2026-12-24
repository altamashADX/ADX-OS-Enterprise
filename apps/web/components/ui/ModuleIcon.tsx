import type { CSSProperties } from "react";
import {
  BarChart3,
  Boxes,
  Briefcase,
  CheckSquare,
  Factory,
  FileBadge2,
  Files,
  FolderKanban,
  HardHat,
  Landmark,
  LayoutDashboard,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  getModuleById,
  type ModuleIconName,
  type ModuleId,
} from "@/lib/modules";

const ICON_MAP: Record<ModuleIconName, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  users: Users,
  briefcase: Briefcase,
  "folder-kanban": FolderKanban,
  "shopping-cart": ShoppingCart,
  boxes: Boxes,
  factory: Factory,
  "hard-hat": HardHat,
  "user-check": UserCheck,
  landmark: Landmark,
  "check-square": CheckSquare,
  "file-badge": FileBadge2,
  files: Files,
  "bar-chart-3": BarChart3,
  sparkles: Sparkles,
  shield: Shield,
  settings: Settings,
};

interface ModuleIconProps {
  moduleId: ModuleId;
  size?: "sm" | "md" | "lg";
  variant?: "plain" | "tinted";
  className?: string;
}

const ICON_SIZE_CLASSES = {
  sm: "h-4 w-4",
  md: "h-4 w-4",
  lg: "h-5 w-5",
} as const;

const FRAME_SIZE_CLASSES = {
  sm: "h-7 w-7",
  md: "h-8 w-8",
  lg: "h-9 w-9",
} as const;

export function ModuleIcon({
  moduleId,
  size = "md",
  variant = "plain",
  className = "",
}: ModuleIconProps) {
  const mod = getModuleById(moduleId);
  const Icon = ICON_MAP[mod.icon];
  const style = { "--module-color": mod.color } as CSSProperties;

  if (variant === "tinted") {
    return (
      <span
        style={style}
        className={`inline-flex shrink-0 items-center justify-center rounded-[3px] border border-adx-border bg-adx-muted ${FRAME_SIZE_CLASSES[size]} ${className}`}
        aria-hidden="true"
      >
        <Icon className={`adx-module-text stroke-[1.75] ${ICON_SIZE_CLASSES[size]}`} />
      </span>
    );
  }

  return (
    <Icon
      style={style}
      className={`adx-module-text shrink-0 stroke-[1.75] ${ICON_SIZE_CLASSES[size]} ${className}`}
      aria-hidden="true"
    />
  );
}
