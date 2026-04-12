/* ------------------------------------------------------------------ *
 *  rendererBackendSelector — preference + capability resolution (#2)   *
 *                                                                      *
 *  gpuRenderer.ts already exposes detectBestRenderer() which returns   *
 *  the highest-priority backend the realm supports. This module adds  *
 *  the missing user-preference layer: hosts let the user pick "auto"  *
 *  / "webgpu" / "canvas2d" and we resolve that against the detected   *
 *  capabilities — falling back gracefully and surfacing a `degraded`  *
 *  flag so the UI can warn when the chosen preference can't be met.   *
 *                                                                      *
 *  Pure module — no DOM, no async detection, no React. Pin every      *
 *  decision via unit tests.                                            *
 * ------------------------------------------------------------------ */

import type {
  RendererBackend,
  RendererCapabilities,
} from "./gpuRenderer";

/* ---- Public types ------------------------------------------------- */

/** What the user picked (vs what we ended up using — see SelectionResult). */
export type RendererPreference = "auto" | "webgpu" | "canvas2d";

export interface SelectionResult {
  /** What we actually use for rendering. */
  backend: RendererBackend;
  /** What the user asked for. */
  preference: RendererPreference;
  /**
   * True iff the host couldn't honour the preference (e.g. user picked
   * "webgpu" but the realm doesn't support it). Hosts surface a warning.
   */
  degraded: boolean;
  /** Human-readable explanation when degraded — e.g. "WebGPU not supported in this browser." */
  reason?: string;
}

/**
 * Backend priority — higher is better. Used by "auto" mode + by hosts that
 * want to compare two backends programmatically.
 */
export const BACKEND_PRIORITY: Readonly<Record<RendererBackend, number>> = {
  webgpu: 4,
  webgl2: 3,
  webgl: 2,
  canvas2d: 1,
};

/* ---- Pure resolvers --------------------------------------------- */

/**
 * Combine the user's preference with the detected capabilities to pick a
 * backend. Rules:
 *   • "auto" → use whatever detectBestRenderer chose (no degradation)
 *   • "webgpu" + webgpu detected → use webgpu (no degradation)
 *   • "webgpu" + webgpu NOT detected → fall back to detected backend; mark degraded
 *   • "canvas2d" → always use canvas2d, never degraded (it's a deliberate downgrade)
 */
export function selectRendererBackend(
  capabilities: RendererCapabilities,
  preference: RendererPreference,
): SelectionResult {
  if (preference === "auto") {
    return { backend: capabilities.backend, preference, degraded: false };
  }
  if (preference === "canvas2d") {
    return { backend: "canvas2d", preference, degraded: false };
  }
  // preference === "webgpu"
  if (capabilities.backend === "webgpu") {
    return { backend: "webgpu", preference, degraded: false };
  }
  return {
    backend: capabilities.backend,
    preference,
    degraded: true,
    reason: `WebGPU not supported in this browser — falling back to ${formatRendererLabel(capabilities.backend)}.`,
  };
}

/** Higher → better. Returns negative when `a` is worse than `b`. */
export function compareBackends(a: RendererBackend, b: RendererBackend): number {
  return BACKEND_PRIORITY[a] - BACKEND_PRIORITY[b];
}

/** Pretty label for UI surfaces. */
export function formatRendererLabel(backend: RendererBackend): string {
  switch (backend) {
    case "webgpu": return "WebGPU";
    case "webgl2": return "WebGL 2";
    case "webgl": return "WebGL";
    case "canvas2d": return "Canvas 2D";
  }
}

/** Tooltip-friendly description for each backend. */
export function describeBackend(backend: RendererBackend): string {
  switch (backend) {
    case "webgpu": return "Modern GPU pipeline — best for heavy compositing + post-processing.";
    case "webgl2": return "Legacy GPU path — broad browser support.";
    case "webgl": return "Oldest GPU path — fallback for older browsers.";
    case "canvas2d": return "CPU-only — universal compatibility, slower with effects.";
  }
}

/**
 * Best backend the realm actually supports. Mirrors detectBestRenderer's
 * priority order without needing the async detection cost — useful when
 * hosts already have the capabilities object cached.
 */
export function highestSupportedBackend(
  capabilities: RendererCapabilities,
): RendererBackend {
  return capabilities.backend;
}

/**
 * True iff `target` is at least as capable as `minimum`. Lets hosts gate
 * features ("only show CMYK soft-proof in a fragment shader on webgpu").
 */
export function backendAtLeast(
  target: RendererBackend,
  minimum: RendererBackend,
): boolean {
  return BACKEND_PRIORITY[target] >= BACKEND_PRIORITY[minimum];
}
