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
});
