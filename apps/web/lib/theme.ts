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
    sidebar: "#11120F",
    card: "#151612",
    elevated: "#1D1F19",
    textPrimary: "#F7F6EF",
    textSecondary: "#B9B7AA",
    border: "#2B2D24",
    brandAccent: "#CBB759",
  },
  light: {
    background: "#F7F6EF",
    sidebar: "#EFECE1",
    card: "#FFFFFF",
    elevated: "#E6E3D5",
    textPrimary: "#0D0D0D",
    textSecondary: "#48473F",
    border: "#D5D1C0",
    brandAccent: "#9E8A31",
  },
};

export const BRAND_TOKENS = {
  brand: "Business Buddy",
  fullBrand: "Business Buddy",
  tagline: "Plan. Track. Execute. Grow.",
  name: "ADX OS",
  version: "0.1.0",
  organisation: "AD Graphics & Company",
  obsidian: "#0D0D0D",
  graphite: "#151612",
  elevated: "#1D1F19",
  olive: "#556B2F",
  gold: "#B5A34A",
  beige: "#E6E3D5",
  ivory: "#F7F6EF",
  textPrimary: "#F7F6EF",
  textSecondary: "#B9B7AA",
  border: "#2B2D24",
} as const;

export const KEYBOARD_SHORTCUTS = {
  commandPalette: "Ctrl+K",
  toggleSidebar: "[",
  closeOverlay: "Esc",
} as const;
