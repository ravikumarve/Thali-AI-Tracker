/**
 * Thali AI design tokens.
 *
 * Colour, shadow and radius values themselves live in `src/index.css` so they
 * can switch between the light and dark clay palettes. This file is the typed
 * handle for values that JavaScript needs (charts, inline styles, motion).
 */

export const clayTokens = {
  radius: {
    sm: "0.875rem",
    md: "1.25rem",
    lg: "1.75rem",
    xl: "2.25rem",
    pill: "999px",
  },
  motion: {
    ease: [0.2, 0.8, 0.2, 1] as const,
    fast: 0.18,
    base: 0.4,
    reveal: 0.6,
  },
  colors: {
    primary: "var(--primary)",
    foreground: "var(--foreground)",
    muted: "var(--muted-foreground)",
    inset: "var(--clay-inset-bg)",
    mint: "var(--clay-mint)",
    butter: "var(--clay-butter)",
    peach: "var(--clay-peach)",
    saffron: "var(--clay-saffron)",
    lavender: "var(--clay-lavender)",
    rose: "var(--clay-rose)",
    sky: "var(--clay-sky)",
    leaf: "var(--clay-leaf)",
    cocoa: "var(--clay-cocoa)",
  },
} as const;

/** Macro palette shared by the landing preview, dashboard and charts. */
export const MACRO_META = [
  { key: "protein", label: "Protein", color: "var(--chart-2)" },
  { key: "carbs", label: "Carbs", color: "var(--chart-4)" },
  { key: "fat", label: "Fat", color: "var(--chart-3)" },
] as const;

// Free-scan limits live in `src/lib/quota.ts` (single source of truth for the
// action and the app).
