import type { AccentColor, ThemeMode } from "../types";

export interface AccentPalette {
  id: AccentColor;
  label: string;
  accent: string;
  onAccent: string;
  accentMuted: string;
  onAccentMuted: string;
  accentBorder: string;
}

export const ACCENT_PALETTES: Record<AccentColor, AccentPalette> = {
  lime: {
    id: "lime",
    label: "Electric Lime",
    accent: "#C0F500",
    onAccent: "#161F00",
    accentMuted: "#273500",
    onAccentMuted: "#D9FF75",
    accentBorder: "#D4FF38",
  },
  coral: {
    id: "coral",
    label: "Vibrant Coral",
    accent: "#FF6B57",
    onAccent: "#2A0702",
    accentMuted: "#3E1510",
    onAccentMuted: "#FFB1A6",
    accentBorder: "#FF8978",
  },
  cyan: {
    id: "cyan",
    label: "Electric Cyan",
    accent: "#22D3EE",
    onAccent: "#032329",
    accentMuted: "#0B2E36",
    onAccentMuted: "#A5F3FC",
    accentBorder: "#67E8F9",
  },
  violet: {
    id: "violet",
    label: "Soft Violet",
    accent: "#A78BFA",
    onAccent: "#1C103D",
    accentMuted: "#2A1D4E",
    onAccentMuted: "#DDD6FE",
    accentBorder: "#C4B5FD",
  },
};

export function applyAppTheme(accent: AccentColor = "lime", theme: ThemeMode = "dark") {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const p = ACCENT_PALETTES[accent] || ACCENT_PALETTES.lime;

  root.style.setProperty("--color-accent", p.accent);
  root.style.setProperty("--color-on-accent", p.onAccent);
  root.style.setProperty("--color-accent-muted", p.accentMuted);
  root.style.setProperty("--color-on-accent-muted", p.onAccentMuted);
  root.style.setProperty("--accent-hex", p.accent);
  root.style.setProperty("--accent-border-hex", p.accentBorder);

  if (theme === "light") {
    root.dataset.theme = "light";
    root.style.setProperty("--color-surface", "#F4F5F8");
    root.style.setProperty("--color-surface-lowest", "#E6E8EE");
    root.style.setProperty("--color-surface-low", "#FFFFFF");
    root.style.setProperty("--color-surface-card", "#FFFFFF");
    root.style.setProperty("--color-surface-high", "#EBEDF2");
    root.style.setProperty("--color-surface-highest", "#DFE2EA");
    root.style.setProperty("--color-on-surface", "#13151B");
    root.style.setProperty("--color-on-surface-muted", "#5A5E6A");
    root.style.setProperty("--color-outline", "#B7BCC8");
    root.style.setProperty("--color-outline-subtle", "#DCE0E8");
    root.style.colorScheme = "light";
  } else {
    root.dataset.theme = "dark";
    root.style.setProperty("--color-surface", "#111318");
    root.style.setProperty("--color-surface-lowest", "#0C0E13");
    root.style.setProperty("--color-surface-low", "#1A1B21");
    root.style.setProperty("--color-surface-card", "#1E2025");
    root.style.setProperty("--color-surface-high", "#282A2F");
    root.style.setProperty("--color-surface-highest", "#33353A");
    root.style.setProperty("--color-on-surface", "#F0F0F7");
    root.style.setProperty("--color-on-surface-muted", "#AAABB2");
    root.style.setProperty("--color-outline", "#5D5E64");
    root.style.setProperty("--color-outline-subtle", "#2E3036");
    root.style.colorScheme = "dark";
  }
}
