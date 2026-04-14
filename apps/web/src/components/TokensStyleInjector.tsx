/**
 * TokensStyleInjector — mounts a `<style>` tag with the CSS-variable
 * block built from tokens.ts. Render this ONCE at the app root.
 *
 * Why a runtime injection instead of a build-time codegen
 * -------------------------------------------------------
 * A Vite plugin that emits CSS from tokens.ts at build time would
 * also work, but adds build-tooling complexity for a single small
 * benefit (skipping ~3 KB of inline CSS). Runtime injection:
 *   - Plays nicely with HMR (token edits hot-reload without a
 *     rebuild config).
 *   - Lets future theming work (light/dark, white-label) just swap
 *     the tokens object and re-render this component once.
 *   - Costs ~3 KB of inline CSS at boot, no DOM mutation after.
 *
 * The block is rendered AFTER base.css in document order (because
 * components mount after their stylesheets are loaded), so it wins
 * the cascade for any var that base.css also declares — making
 * tokens.ts the authoritative source the moment this component
 * mounts. base.css's duplicate :root block is now belt-and-suspenders
 * and can be removed in a future PR.
 */

import { useMemo } from "react";
import { buildCssVarsBlock } from "../styles/tokens";

export function TokensStyleInjector() {
  /* Memoised once per page load — the tokens object is static so
     buildCssVarsBlock() returns the same string on every call. */
  const css = useMemo(() => buildCssVarsBlock(), []);
  return <style data-tokens-injected="true">{css}</style>;
}
