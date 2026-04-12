/* ------------------------------------------------------------------ *
 *  qualityScaler — interaction-aware render-quality profile (#4)       *
 *                                                                      *
 *  AdaptiveQualityController in performanceTools.ts already turns      *
 *  recent frame times into a render scale (0.4-1.0). What's missing is *
 *  the *actionable* layer: a profile object that tells the render loop *
 *  which expensive passes (soft-proof, unsharp, drop shadows, hi-Q     *
 *  resampling) to skip while the user is interacting.                  *
 *                                                                      *
 *  This module ships that profile as a pure function of                *
 *  (controllerScale, interactionMode, options). Hosts wire it via the  *
 *  useAdaptiveQuality hook, but the function is exported directly so   *
 *  it can be unit-tested without React, RAF, or a DOM.                 *
 *                                                                      *
 *  Design intent: the controller alone over-corrects. A user dragging  *
 *  a 4K image at 30 FPS doesn't need soft-proof; the controller would  *
 *  only drop the *scale*. Combining the two halves the over-correction *
 *  by giving us a coarser knob during interaction.                     *
 * ------------------------------------------------------------------ */

import { AdaptiveQualityController } from "./performanceTools";

/* ---- Public types ------------------------------------------------- */

/**
 * What the user is actively doing. Hosts call beginInteraction(mode) at
 * pointer-down / wheel-start and endInteraction() shortly after the gesture
 * stops (a small grace period prevents flicker between consecutive drags).
 */
export type InteractionMode = "idle" | "drag" | "zoom" | "scroll" | "resize";

export interface QualityScalerOptions {
  /** Target FPS used to derive timing budgets. Default 60. */
  targetFps?: number;
  /** Hard floor on render scale, ignored when adaptive is off. Default 0.4. */
  minScale?: number;
  /**
   * When true (default), the host respects the adaptive scaler. Setting it
   * to false locks the profile at full quality regardless of FPS / mode.
   */
  adaptive?: boolean;
  /**
   * Override which passes get gated during interaction. Defaults are
   * sensible for screen-print designs (soft-proof + unsharp + shadows
   * disabled while dragging/zooming).
   */
  interactionGates?: Partial<InteractionGates>;
}

/**
 * The render-loop instructions. Each boolean asks: "should this pass run
 * right now?" — true means run normally, false means skip / stub.
 */
export interface QualityProfile {
  renderScale: number;
  enableSoftProof: boolean;
  enableUnsharp: boolean;
  enableShadows: boolean;
  enableHighQualityResampling: boolean;
  /** True iff the profile is currently making any reduction at all. */
  isReduced: boolean;
  /** Echoed for debugging / UI ("Reduced for drag" badges, etc.). */
  mode: InteractionMode;
}

/**
 * What gets disabled per interaction mode. Defaults err on the side of
 * skipping more during zoom (the heaviest gesture) than during scroll.
 */
export interface InteractionGates {
  drag: PassFlags;
  zoom: PassFlags;
  scroll: PassFlags;
  resize: PassFlags;
  idle: PassFlags;
}

interface PassFlags {
  softProof: boolean;
  unsharp: boolean;
  shadows: boolean;
  highQualityResampling: boolean;
}

/* ---- Defaults ----------------------------------------------------- */

const ALL_ON: PassFlags = {
  softProof: true, unsharp: true, shadows: true, highQualityResampling: true,
};

/** During drag we keep shadows but kill the per-pixel passes. */
const DRAG_GATES: PassFlags = {
  softProof: false, unsharp: false, shadows: true, highQualityResampling: false,
};

/** Zoom is heaviest — kill everything expensive. */
const ZOOM_GATES: PassFlags = {
  softProof: false, unsharp: false, shadows: false, highQualityResampling: false,
};

/** Scroll is light — only kill the per-pixel passes. */
const SCROLL_GATES: PassFlags = {
  softProof: false, unsharp: false, shadows: true, highQualityResampling: true,
};

/** Resize fires repeatedly — match zoom severity. */
const RESIZE_GATES: PassFlags = {
  softProof: false, unsharp: false, shadows: false, highQualityResampling: false,
};

export const DEFAULT_INTERACTION_GATES: InteractionGates = {
  idle: ALL_ON,
  drag: DRAG_GATES,
  zoom: ZOOM_GATES,
  scroll: SCROLL_GATES,
  resize: RESIZE_GATES,
};

/* ---- The pure profile builder ------------------------------------- */

/**
 * Combine a controller-derived render scale with the active interaction
 * mode to produce a render-loop profile. Pure — no I/O, no clock reads,
 * no DOM. Hosts feed in the scale they read from
 * AdaptiveQualityController.getRenderScale(); tests feed any number.
 */
export function qualityProfileFor(
  controllerScale: number,
  mode: InteractionMode,
  options: QualityScalerOptions = {},
): QualityProfile {
  const adaptive = options.adaptive !== false;

  // Adaptive disabled → lock everything on at full scale.
  if (!adaptive) {
    return {
      renderScale: 1,
      enableSoftProof: true,
      enableUnsharp: true,
      enableShadows: true,
      enableHighQualityResampling: true,
      isReduced: false,
      mode,
    };
  }

  const minScale = clamp(options.minScale ?? 0.4, 0.1, 1);
  const gates = mergeGates(options.interactionGates);
  const flags = gates[mode];
  const scale = clamp(controllerScale, minScale, 1);

  const profile: QualityProfile = {
    renderScale: scale,
    enableSoftProof: flags.softProof,
    enableUnsharp: flags.unsharp,
    enableShadows: flags.shadows,
    enableHighQualityResampling: flags.highQualityResampling,
    isReduced: false,
    mode,
  };
  profile.isReduced = profile.renderScale < 1
    || !profile.enableSoftProof
    || !profile.enableUnsharp
    || !profile.enableShadows
    || !profile.enableHighQualityResampling;
  return profile;
}

/**
 * Convenience: read the controller's current scale and produce a profile
 * in one call. Lives here rather than on the controller itself because
 * AdaptiveQualityController is intentionally minimal (no React/UI deps).
 */
export function profileFromController(
  controller: AdaptiveQualityController,
  mode: InteractionMode,
  options: QualityScalerOptions = {},
): QualityProfile {
  return qualityProfileFor(controller.getRenderScale(), mode, options);
}

/* ---- Helpers ------------------------------------------------------ */

function mergeGates(overrides?: Partial<InteractionGates>): InteractionGates {
  if (!overrides) return DEFAULT_INTERACTION_GATES;
  return {
    idle: { ...DEFAULT_INTERACTION_GATES.idle, ...overrides.idle },
    drag: { ...DEFAULT_INTERACTION_GATES.drag, ...overrides.drag },
    zoom: { ...DEFAULT_INTERACTION_GATES.zoom, ...overrides.zoom },
    scroll: { ...DEFAULT_INTERACTION_GATES.scroll, ...overrides.scroll },
    resize: { ...DEFAULT_INTERACTION_GATES.resize, ...overrides.resize },
  };
}

function clamp(n: number, lo: number, hi: number): number {
  if (!Number.isFinite(n)) return lo;
  if (n < lo) return lo;
  if (n > hi) return hi;
  return n;
}
