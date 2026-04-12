/* ------------------------------------------------------------------ *
 *  useRendererBackend — preference + capability state for #2           *
 *                                                                      *
 *  Owns the user preference + the detectBestRenderer result + the     *
 *  resolved backend. Exposes attach(canvas) which builds the right    *
 *  BackendRenderer for the current resolution and resolves with it.   *
 *                                                                      *
 *  The selector + factory are pure / async — this hook only adds the  *
 *  React state mirror, the one-shot capability detection, and the     *
 *  active-renderer lifecycle (auto-dispose on unmount or on a swap).  *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createBackendRenderer,
  type BackendRenderer,
  type CreateBackendRendererOptions,
} from "../engine/backendRenderer";
import {
  detectBestRenderer,
  type RendererBackend,
  type RendererCapabilities,
} from "../engine/gpuRenderer";
import {
  selectRendererBackend,
  type RendererPreference,
  type SelectionResult,
} from "../engine/rendererBackendSelector";

export interface UseRendererBackendOptions {
  /** Initial preference. Default "auto". */
  initialPreference?: RendererPreference;
  /**
   * Inject pre-detected capabilities (test fixture / SSR). When omitted the
   * hook runs detectBestRenderer on mount.
   */
  capabilities?: RendererCapabilities;
  /**
   * Override the capability detector. Useful when the host wants to spy on
   * the call or short-circuit it for tests.
   */
  detect?: () => Promise<RendererCapabilities>;
  /** Forwarded to createBackendRenderer (test injection of the GPUDevice). */
  rendererFactoryOptions?: CreateBackendRendererOptions;
  /** Fired after every successful attach, with the new backend. */
  onAttach?: (renderer: BackendRenderer) => void;
}

export interface UseRendererBackendApi {
  /** True while the initial capability detection is in flight. */
  detecting: boolean;
  /** Detected capabilities (null until detection completes). */
  capabilities: RendererCapabilities | null;
  /** User-facing preference. */
  preference: RendererPreference;
  /** Active selection result derived from preference + capabilities (null until detected). */
  selection: SelectionResult | null;
  /** Currently-attached renderer instance (null until attach() resolves). */
  renderer: BackendRenderer | null;
  /** Switch user preference. Detaches the current renderer. */
  setPreference: (next: RendererPreference) => void;
  /** Build + bind a new renderer to the given canvas. Resolves with the renderer. */
  attach: (canvas: HTMLCanvasElement) => Promise<BackendRenderer>;
  /** Tear down the current renderer (idempotent). */
  detach: () => void;
}

export function useRendererBackend(
  options: UseRendererBackendOptions = {},
): UseRendererBackendApi {
  const {
    initialPreference = "auto",
    capabilities: injectedCaps,
    detect = detectBestRenderer,
    rendererFactoryOptions,
    onAttach,
  } = options;

  const [capabilities, setCapabilities] = useState<RendererCapabilities | null>(
    injectedCaps ?? null,
  );
  const [detecting, setDetecting] = useState(injectedCaps ? false : true);
  const [preference, setPreferenceState] = useState<RendererPreference>(initialPreference);
  const [renderer, setRenderer] = useState<BackendRenderer | null>(null);
  const rendererRef = useRef<BackendRenderer | null>(null);

  // One-shot capability detection on mount (skipped when injected).
  useEffect(() => {
    if (injectedCaps) return;
    let cancelled = false;
    detect()
      .then((caps) => { if (!cancelled) { setCapabilities(caps); setDetecting(false); } })
      .catch(() => {
        if (!cancelled) {
          // Fallback to a conservative canvas2d capability so the rest of the
          // pipeline keeps working.
          setCapabilities({
            backend: "canvas2d" as RendererBackend,
            maxTextureSize: 4096,
            supportsFloatTextures: false,
            supportsCompressedTextures: false,
            deviceName: "Canvas 2D (detection failed)",
          });
          setDetecting(false);
        }
      });
    return () => { cancelled = true; };
  }, [detect, injectedCaps]);

  const selection = capabilities
    ? selectRendererBackend(capabilities, preference)
    : null;

  const detach = useCallback(() => {
    const cur = rendererRef.current;
    if (!cur) return;
    cur.dispose();
    rendererRef.current = null;
    setRenderer(null);
  }, []);

  const attach = useCallback(async (canvas: HTMLCanvasElement) => {
    detach();
    if (!capabilities) {
      throw new Error("useRendererBackend.attach: capability detection not yet complete");
    }
    const resolved = selectRendererBackend(capabilities, preference);
    const next = await createBackendRenderer(canvas, resolved.backend, rendererFactoryOptions);
    rendererRef.current = next;
    setRenderer(next);
    onAttach?.(next);
    return next;
  }, [capabilities, preference, rendererFactoryOptions, onAttach, detach]);

  const setPreference = useCallback((next: RendererPreference) => {
    setPreferenceState((cur) => {
      if (cur === next) return cur;
      // Switching the preference invalidates the live renderer — host has
      // to call attach() again with the canvas to get a new instance.
      detach();
      return next;
    });
  }, [detach]);

  // Auto-detach on unmount.
  useEffect(() => () => { rendererRef.current?.dispose(); rendererRef.current = null; }, []);

  return {
    detecting,
    capabilities,
    preference,
    selection,
    renderer,
    setPreference,
    attach,
    detach,
  };
}
