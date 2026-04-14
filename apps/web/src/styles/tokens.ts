/**
 * tokens.ts — Single source of truth for design tokens (light theme).
 *
 * Why this file exists
 * --------------------
 * Zomieks ships with a complete light-theme token set in CSS already
 * (`apps/web/src/styles/base.css → :root { --color-primary: #7b2cbf … }`).
 * Components that style themselves via class names + `var(--…)` are fine.
 *
 * The problem is that ~80 % of the React components in this codebase use
 * INLINE styles and currently hardcode the hex values:
 *
 *     style={{ background: "linear-gradient(135deg, #7c3aed, #a855f7)" }}
 *     style={{ color: "#16a34a" }}
 *
 * That's how a one-shade drift sneaks in across surfaces — same intent,
 * three different purples. This file is the JS-side mirror of the CSS
 * variables so inline-style code can read from one place:
 *
 *     import { tokens } from "../../styles/tokens";
 *     style={{ background: tokens.colors.primary }}
 *
 * Migration is INCREMENTAL. Existing hardcoded hex values keep working;
 * new code (and surfaces we touch) should pull from `tokens`. When values
 * change, update both this file and the CSS in lockstep — there's no
 * runtime injection because Vite would re-render every component on every
 * change, which is the wrong tradeoff for a static palette.
 *
 * Theme: light. The dark-theme variant lives behind a future `darkTokens`
 * export that will be selected by a top-level provider — not in this PR.
 */

/** Brand + semantic colours. Matches base.css `--color-*`. */
const colors = {
  /* ── Brand ─────────────────────────────────────────────────────── */
  primary: "#7b2cbf",
  primaryHover: "#5a189a",
  /** Soft brand wash for hover backgrounds, badge tints, etc. */
  primarySoft: "rgba(123, 44, 191, 0.08)",
  primary50: "#f5edff",
  primary100: "#e9d5ff",
  primary600: "#7b2cbf",
  primary700: "#5a189a",

  /* Secondary brand purples used in gradients (kept for the existing
     7c3aed / a855f7 button gradient that's everywhere). */
  primaryGradientFrom: "#7c3aed",
  primaryGradientTo: "#a855f7",

  /* ── Semantic ──────────────────────────────────────────────────── */
  success: "#16a34a",
  successLight: "rgba(22, 163, 74, 0.1)",
  successGradientFrom: "#16a34a",
  successGradientTo: "#22c55e",

  warning: "#f59e0b",
  warningLight: "rgba(245, 158, 11, 0.1)",

  danger: "#ef4444",
  dangerLight: "rgba(239, 68, 68, 0.1)",

  /* ── Surfaces (light theme) ────────────────────────────────────── */
  background: "#f0f2f5",
  surface: "#ffffff",
  surfaceHover: "#f1f3f5",
  border: "#e2e5ea",
  borderLight: "#f1f3f5",

  /* ── Text ──────────────────────────────────────────────────────── */
  textPrimary: "#0e1318",
  textSecondary: "#3b434c",
  textMuted: "#6b7581",
  textInverse: "#ffffff",

  /* ── Glass surfaces (used by the design tool's floating panels) ── */
  glassBg: "rgba(255, 255, 255, 0.55)",
  glassBgStrong: "rgba(255, 255, 255, 0.82)",
  glassBorder: "rgba(255, 255, 255, 0.35)",

  /* ── Accent ramp used by chart series + KPI tiles ──────────────── */
  coral: "#f97066",
  teal: "#14b8a6",
  amber: "#f59e0b",
  indigo: "#6366f1",
} as const;

/** Border-radius scale. Matches base.css `--radius-*`. */
const radius = {
  sm: "8px",
  md: "12px",
  lg: "16px",
  xl: "24px",
  full: "9999px",
} as const;

/**
 * Spacing scale (rem-based). Matches base.css `--space-*` 1-rem ramp.
 *
 * The names follow the CSS variables (`space1` → `0.25rem`, etc.) rather
 * than the t-shirt names in the user-supplied tokens spec. This keeps
 * inline-style usage one-to-one with what's already in the CSS, so a
 * future migration to t-shirt names is a single rename pass.
 */
const spacing = {
  space1: "0.25rem",
  space2: "0.5rem",
  space3: "0.75rem",
  space4: "1rem",
  space5: "1.25rem",
  space6: "1.5rem",
  space8: "2rem",
  space10: "2.5rem",
  space12: "3rem",
  space16: "4rem",
  space20: "5rem",
} as const;

/** Box-shadow scale. Matches base.css `--shadow-*` plus a brand glow. */
const shadow = {
  xs: "0 1px 2px rgba(0, 0, 0, 0.03)",
  sm: "0 2px 8px rgba(0, 0, 0, 0.04)",
  md: "0 4px 16px rgba(0, 0, 0, 0.06)",
  lg: "0 12px 32px rgba(0, 0, 0, 0.08)",
  /** Soft brand-purple glow for primary CTA hover states. */
  glow: "0 0 24px rgba(123, 44, 191, 0.15)",
  /** Stronger glow for the design-tool Publish CTA + active sidebar tab. */
  brand: "0 8px 22px rgba(124, 58, 237, 0.32)",
} as const;

/* ───────────────────────────── Public API ─────────────────────────── */

export const tokens = {
  colors,
  radius,
  spacing,
  shadow,
} as const;

export type Tokens = typeof tokens;

/* ─────────────────── Convenience helpers ─────────────────────────── */

/**
 * Brand purple gradient — the primary CTA / active-tab look used on the
 * landing hero, dashboard primaries, and design-tool icon strip.
 *
 * Centralised here so a brand refresh is a one-line change instead of
 * 200 string-search edits across inline styles.
 */
export const brandGradient = `linear-gradient(135deg, ${colors.primaryGradientFrom}, ${colors.primaryGradientTo})`;

/**
 * Success-action gradient — used by the design tool's Publish button and
 * the "your store is live" success states.
 */
export const successGradient = `linear-gradient(135deg, ${colors.successGradientFrom}, ${colors.successGradientTo})`;

/* ------------------------------------------------------------------ */
/*  CSS-variable bridge                                               */
/* ------------------------------------------------------------------ */
/*
 * Single source of truth, both layers
 * -----------------------------------
 * The CSS var names below MATCH what `apps/web/src/styles/base.css`
 * already declares (--color-primary, --space-4, --radius-md, etc.) so
 * every existing `var(--…)` consumer keeps working unchanged.
 *
 * `<TokensStyleInjector />` (mounted once at app boot in App.tsx)
 * renders a `<style>` tag with the output of `buildCssVarsBlock()`.
 * That block sits AFTER base.css in the cascade, so when we eventually
 * delete the duplicated `:root` block from base.css this becomes the
 * authoritative source — until then both layers have the same values
 * and updating tokens.ts updates the live CSS automatically on reload.
 *
 * Keep this map in sync when you ADD a token. The compiler will tell
 * you if you remove one that downstream code uses (the `colors.foo`
 * key access in mapEntries below will fail to resolve).
 */

/** Pairs JS token paths with the CSS variable name they should emit. */
const cssVariableMap = {
  /* Brand + semantic colours */
  "--color-primary":          colors.primary,
  "--color-primary-hover":    colors.primaryHover,
  "--color-primary-light":    colors.primarySoft,
  "--color-primary-50":       colors.primary50,
  "--color-primary-100":      colors.primary100,
  "--color-primary-600":      colors.primary600,
  "--color-primary-700":      colors.primary700,
  "--color-success":          colors.success,
  "--color-success-light":    colors.successLight,
  "--color-warning":          colors.warning,
  "--color-warning-light":    colors.warningLight,
  "--color-danger":           colors.danger,
  "--color-danger-light":     colors.dangerLight,

  /* Surfaces */
  "--color-bg":               colors.background,
  "--color-bg-white":         colors.surface,
  "--color-surface":          colors.surface,
  "--color-surface-hover":    colors.surfaceHover,
  "--color-border":           colors.border,
  "--color-border-light":     colors.borderLight,

  /* Text */
  "--color-text":             colors.textPrimary,
  "--color-text-secondary":   colors.textSecondary,
  "--color-text-muted":       colors.textMuted,
  "--color-text-inverse":     colors.textInverse,

  /* Glass */
  "--glass-bg":               colors.glassBg,
  "--glass-bg-strong":        colors.glassBgStrong,
  "--glass-border":           colors.glassBorder,

  /* Accent ramp */
  "--color-coral":            colors.coral,
  "--color-teal":             colors.teal,
  "--color-amber":            colors.amber,
  "--color-indigo":           colors.indigo,

  /* Gradients */
  "--gradient-primary":       brandGradient,

  /* Spacing */
  "--space-1":                spacing.space1,
  "--space-2":                spacing.space2,
  "--space-3":                spacing.space3,
  "--space-4":                spacing.space4,
  "--space-5":                spacing.space5,
  "--space-6":                spacing.space6,
  "--space-8":                spacing.space8,
  "--space-10":               spacing.space10,
  "--space-12":               spacing.space12,
  "--space-16":               spacing.space16,
  "--space-20":               spacing.space20,

  /* Radii */
  "--radius-sm":              radius.sm,
  "--radius-md":              radius.md,
  "--radius-lg":              radius.lg,
  "--radius-xl":              radius.xl,
  "--radius-full":            radius.full,

  /* Shadows */
  "--shadow-xs":              shadow.xs,
  "--shadow-sm":              shadow.sm,
  "--shadow-md":              shadow.md,
  "--shadow-lg":              shadow.lg,
  "--shadow-glow":            shadow.glow,
} as const;

/**
 * Build the `:root { --foo: bar; … }` block as a string. Pure function;
 * called once at app boot by TokensStyleInjector.
 */
export function buildCssVarsBlock(): string {
  const declarations = Object.entries(cssVariableMap)
    .map(([name, value]) => `  ${name}: ${value};`)
    .join("\n");
  return `:root {\n${declarations}\n}`;
}
