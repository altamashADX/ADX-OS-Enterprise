export type ThemeMode = "dark" | "light";

export type WorkspaceViewState = "demo" | "empty" | "loading" | "error";

export const DEFAULT_THEME: ThemeMode = "dark";
export const THEME_STORAGE_KEY = "adx-os-theme";
export const SIDEBAR_STORAGE_KEY = "adx-os-sidebar-collapsed";

export interface ThemePalette {
  background: string;
  sidebar: string;
  card: string;
  elevated: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  brandAccent: string;
}

export const THEME_PALETTES: Record<ThemeMode, ThemePalette> = {
  dark: {
    background: "#0D0D0D",
    sidebar: "#141414",
    card: "#141414",
    elevated: "#1B1B1B",
    textPrimary: "#F5F5F5",
    textSecondary: "#929292",
    border: "#292929",
    brandAccent: "#D4AF37",
  },
  light: {
    background: "#F7F7F6",
    sidebar: "#EFEFED",
    card: "#FFFFFF",
    elevated: "#F2F2F0",
    textPrimary: "#141414",
    textSecondary: "#5E5E5E",
    border: "#DCDCD8",
    brandAccent: "#B38E22",
  },
};

export const BRAND_TOKENS = {
  brand: "ADXverse",
  fullBrand: "ENTERPRISE OPERATING SYSTEM",
  name: "ADX OS",
  version: "0.1.0",
  organisation: "AD Graphics & Company",
  obsidian: "#0D0D0D",
  graphite: "#141414",
  elevated: "#1B1B1B",
  gold: "#D4AF37",
  textPrimary: "#F5F5F5",
  textSecondary: "#929292",
  border: "#292929",
} as const;

export const KEYBOARD_SHORTCUTS = {
  commandPalette: "Ctrl+K",
  toggleSidebar: "[",
  closeOverlay: "Esc",
} as const;
