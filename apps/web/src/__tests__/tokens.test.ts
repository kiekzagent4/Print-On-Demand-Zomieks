/* @vitest-environment node */
import { describe, it, expect } from "vitest";
import { tokens, brandGradient, buildCssVarsBlock } from "../styles/tokens";

describe("buildCssVarsBlock", () => {
  it("emits a :root block with the existing CSS variable names", () => {
    const css = buildCssVarsBlock();
    /* Sanity: the output should be a single :root rule. */
    expect(css.startsWith(":root {")).toBe(true);
    expect(css.endsWith("}")).toBe(true);
    /* It should declare the variable names base.css already uses, so
       every existing `var(--color-primary)` consumer keeps working
       when the JS-injected block lands in the cascade. */
    expect(css).toContain(`--color-primary: ${tokens.colors.primary};`);
    expect(css).toContain(`--space-4: ${tokens.spacing.space4};`);
    expect(css).toContain(`--radius-md: ${tokens.radius.md};`);
    expect(css).toContain(`--shadow-sm: ${tokens.shadow.sm};`);
  });

  it("includes the brand gradient under --gradient-primary", () => {
    const css = buildCssVarsBlock();
    expect(css).toContain(`--gradient-primary: ${brandGradient};`);
  });

  it("emits the same string on every call (idempotent)", () => {
    /* TokensStyleInjector memos the result; the underlying function
       must be deterministic so re-renders never produce a different
       block (which would leak as a hydration mismatch in SSR setups
       and an unnecessary <style> swap in CSR). */
    expect(buildCssVarsBlock()).toBe(buildCssVarsBlock());
  });

  it("declares every spacing scale step that base.css consumes", () => {
    const css = buildCssVarsBlock();
    for (const key of ["1", "2", "3", "4", "5", "6", "8", "10", "12", "16", "20"]) {
      expect(css).toContain(`--space-${key}:`);
    }
  });

  it("declares every radius scale step", () => {
    const css = buildCssVarsBlock();
    for (const key of ["sm", "md", "lg", "xl", "full"]) {
      expect(css).toContain(`--radius-${key}:`);
    }
  });

  /* Regression guard for the cleanup that deleted the duplicate
     :root from base.css. The injected block must declare every
     variable that any consumer (CSS file or JS inline style) reads
     via `var(--…)`. If a future PR removes a token from
     cssVariableMap without first updating callers, this test pins
     the exact set of names that downstream CSS expects. */
  it("declares the canonical set of design-token CSS variables", () => {
    const css = buildCssVarsBlock();
    const expected = [
      /* Brand + semantic */
      "--color-primary", "--color-primary-hover", "--color-primary-light",
      "--color-success", "--color-success-light",
      "--color-warning", "--color-warning-light",
      "--color-danger",  "--color-danger-light",
      /* Surfaces */
      "--color-bg", "--color-bg-white", "--color-surface",
      "--color-surface-hover", "--color-border", "--color-border-light",
      /* Text */
      "--color-text", "--color-text-secondary", "--color-text-muted",
      "--color-text-inverse",
      /* Glass colours (filter strength --glass-blur stays in base.css) */
      "--glass-bg", "--glass-bg-strong", "--glass-border",
      /* Accent ramp */
      "--color-coral", "--color-teal", "--color-amber", "--color-indigo",
      /* Brand gradient */
      "--gradient-primary",
      /* Shadows */
      "--shadow-xs", "--shadow-sm", "--shadow-md", "--shadow-lg", "--shadow-glow",
    ];
    for (const name of expected) {
      expect(css).toContain(`${name}:`);
    }
  });
});
