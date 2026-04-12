/* ------------------------------------------------------------------ *
 *  useAdaptiveQuality — interaction-aware render-quality hook (#4)     *
 *                                                                      *
 *  Pairs AdaptiveQualityController + qualityScaler with React state    *
 *  + interaction lifecycle. The hook is intentionally pull-based for   *
 *  the profile (returned each render) and push-based for interaction   *
 *  events (begin/end), so render loops integrate without a subscribe   *
 *  ceremony.                                                           *
 *                                                                      *
 *  Two integration shapes are supported:                               *
 *    1. Caller owns the render loop: call recordFrame(ms) once per     *
 *       frame and read profile on the next render.                     *
 *    2. Caller wants the hook to RAF-poll: omit recordFrame and the    *
 *       hook installs its own RAF loop while mounted.                  *
 *                                                                      *
 *  endInteraction is debounced via idleResumeMs so a stream of close-  *
 *  together drags doesn't bounce between idle/drag/idle.               *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
// useMemo is used for scalerOptions only; profile is recomputed each render.
import { AdaptiveQualityController } from "../engine/performanceTools";
import {
  qualityProfileFor,
  type InteractionMode,
  type QualityProfile,
  type QualityScalerOptions,
} from "../engine/qualityScaler";

export interface UseAdaptiveQualityOptions extends QualityScalerOptions {
  /**
   * Grace period between endInteraction() and the actual return to idle.
   * Prevents flicker between consecutive gestures. Default 200ms.
   */
  idleResumeMs?: number;
  /**
   * Inject your own controller when the host already owns one (e.g. so
   * frame timing collected outside React is shared). When omitted the
   * hook owns a fresh controller for the lifetime of the component.
   */
  controller?: AdaptiveQualityController;
  /**
   * Auto-install a RAF loop that calls controller.recordFrame() on every
   * frame. Default true. Set false when the host already drives the loop
   * and will call recordFrame manually.
   */
  autoRecordFrames?: boolean;
}

export interface UseAdaptiveQualityApi {
  /** Live render-quality profile derived from FPS + interaction mode. */
  profile: QualityProfile;
  /** Current interaction mode. */
  mode: InteractionMode;
  /** Tell the hook the user just started an interaction. */
  beginInteraction: (mode: Exclude<InteractionMode, "idle">) => void;
  /** Tell the hook the interaction ended. Debounced by idleResumeMs. */
  endInteraction: () => void;
  /** Manually record a frame time (when autoRecordFrames is false). */
  recordFrame: (frameMs: number) => void;
  /** Toggle adaptive on/off without unmounting. */
  setAdaptive: (next: boolean) => void;
  /** Currently adaptive? Mirrors options.adaptive but live-toggleable. */
  isAdaptive: boolean;
  /** Reset the controller's frame buffer + restore full quality. */
  reset: () => void;
}

export function useAdaptiveQuality(
  options: UseAdaptiveQualityOptions = {},
): UseAdaptiveQualityApi {
  const {
    idleResumeMs = 200,
    autoRecordFrames = true,
    controller: injected,
    ...scalerOptionsRaw
  } = options;

  // Memoise the controller across renders.
  const controllerRef = useRef<AdaptiveQualityController | null>(null);
  if (controllerRef.current === null) {
    controllerRef.current = injected ?? new AdaptiveQualityController();
  }
  // Swap in a freshly-injected controller if the caller starts passing one.
  useEffect(() => {
    if (injected && controllerRef.current !== injected) {
      controllerRef.current = injected;
    }
  }, [injected]);

  const [mode, setMode] = useState<InteractionMode>("idle");
  const [adaptive, setAdaptiveState] = useState<boolean>(scalerOptionsRaw.adaptive !== false);
  // Tick state forces a re-read of controller.getRenderScale() between
  // renders without us caching the scale ourselves.
  const [, forceRender] = useState(0);
  const tick = useCallback(() => forceRender((n) => (n + 1) & 0xffff), []);

  // Stable scaler options (without `adaptive` — that flows from React state).
  const scalerOptions = useMemo<QualityScalerOptions>(() => ({
    targetFps: scalerOptionsRaw.targetFps,
    minScale: scalerOptionsRaw.minScale,
    interactionGates: scalerOptionsRaw.interactionGates,
    adaptive,
  }), [scalerOptionsRaw.targetFps, scalerOptionsRaw.minScale, scalerOptionsRaw.interactionGates, adaptive]);

  /* ---- Interaction lifecycle ---- */

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearIdleTimer = useCallback(() => {
    if (idleTimerRef.current !== null) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  const beginInteraction = useCallback((next: Exclude<InteractionMode, "idle">) => {
    clearIdleTimer();
    setMode((current) => (current === next ? current : next));
  }, [clearIdleTimer]);

  const endInteraction = useCallback(() => {
    clearIdleTimer();
    if (idleResumeMs <= 0) {
      setMode("idle");
      return;
    }
    idleTimerRef.current = setTimeout(() => {
      setMode("idle");
      idleTimerRef.current = null;
    }, idleResumeMs);
  }, [clearIdleTimer, idleResumeMs]);

  // Cleanup pending timer on unmount.
  useEffect(() => () => clearIdleTimer(), [clearIdleTimer]);

  /* ---- Manual recordFrame for non-RAF hosts ---- */

  const recordFrame = useCallback((frameMs: number) => {
    controllerRef.current?.recordFrame(frameMs);
    tick();
  }, [tick]);

  /* ---- RAF auto-record (browser-only) ---- */

  useEffect(() => {
    if (!autoRecordFrames) return;
    if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") return;
    let rafId: number;
    let last = performance.now();
    let cancelled = false;
    const loop = (now: number) => {
      if (cancelled) return;
      const dt = now - last;
      last = now;
      controllerRef.current?.recordFrame(dt);
      // Don't tick every frame — that would re-render the host on every
      // RAF. Tick at most ~5 Hz (every ~200 ms) to surface scale changes.
      if (dt > 0 && Math.floor(now / 200) !== Math.floor((now - dt) / 200)) tick();
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [autoRecordFrames, tick]);

  /* ---- Adaptive toggle ---- */

  const setAdaptive = useCallback((next: boolean) => {
    setAdaptiveState(next);
    if (!next) controllerRef.current?.reset();
  }, []);

  const reset = useCallback(() => {
    controllerRef.current?.reset();
    setMode("idle");
    clearIdleTimer();
    tick();
  }, [clearIdleTimer, tick]);

  /* ---- Profile assembly (re-derived every render) ---- */

  // Computed on every render — cheap (a handful of comparisons + a small
  // object). useMemo is wrong here: the controller scale isn't in React
  // state, so a memo would never invalidate when recordFrame runs.
  const scale = controllerRef.current?.getRenderScale() ?? 1;
  const profile: QualityProfile = qualityProfileFor(scale, mode, scalerOptions);

  return {
    profile,
    mode,
    beginInteraction,
    endInteraction,
    recordFrame,
    setAdaptive,
    isAdaptive: adaptive,
    reset,
  };
}
