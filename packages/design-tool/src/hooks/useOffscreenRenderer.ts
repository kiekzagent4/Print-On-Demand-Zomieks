/* ------------------------------------------------------------------ *
 *  useOffscreenRenderer — React lifecycle for the offscreen client (#1) *
 *                                                                      *
 *  Owns a single OffscreenRendererClient across the component's       *
 *  lifetime. Auto-terminates on unmount. Mirrors client status into   *
 *  React state at low frequency (~10 Hz max) so badges + diagnostics  *
 *  re-render without thrashing during 60-fps drag dispatch loops.     *
 *                                                                      *
 *  The hook intentionally does NOT take ownership of the canvas — the *
 *  caller calls attach(canvas) once after mount (e.g. in a layout-    *
 *  effect with the canvas ref) so it can re-attach when the host swap *
 *  the canvas (e.g. fullscreen toggle, route change).                 *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createOffscreenRenderer,
  isOffscreenSupported,
  type OffscreenRendererClient,
  type CreateOffscreenRendererOptions,
  type RendererStatus,
} from "../engine/offscreenRenderClient";
import type { Scene } from "../engine/sceneRenderer";

export interface UseOffscreenRendererOptions extends CreateOffscreenRendererOptions {
  /**
   * How often the hook re-checks the underlying client status to push
   * into React state. Defaults to 200ms (~5 Hz) — good for status badges
   * without forcing renders during the drag loop. Set 0 to disable polling.
   */
  statusPollMs?: number;
}

export interface UseOffscreenRendererApi {
  /** Attach to a canvas. Resolves once the worker (or main thread) is ready. */
  attach: (canvas: HTMLCanvasElement) => Promise<void>;
  /** Render a scene + resolve when paint completes. */
  render: (scene: Scene) => Promise<void>;
  /** Drag-friendly fire-and-forget — coalesces repeated calls. */
  dispatch: (scene: Scene) => void;
  /** Last-known client status (refreshes on poll + after every action). */
  status: RendererStatus;
  /** True when the active client is worker-backed (vs main-thread fallback). */
  isWorker: boolean;
  /** Last error string surfaced from the client. */
  lastError: string | null;
  /** Cheap getter for whether OffscreenCanvas is available in this realm. */
  supported: boolean;
  /** Imperative kill switch — also fires on unmount. */
  terminate: () => void;
}

export function useOffscreenRenderer(
  options: UseOffscreenRendererOptions = {},
): UseOffscreenRendererApi {
  const { statusPollMs = 200, ...factoryOptions } = options;

  // Stable client instance for the component lifetime. We don't recreate it
  // when factoryOptions change — that would orphan an in-flight worker. The
  // first render decides; consumers wanting to swap should remount.
  const clientRef = useRef<OffscreenRendererClient | null>(null);
  if (clientRef.current === null) {
    clientRef.current = createOffscreenRenderer(factoryOptions);
  }

  const [status, setStatus] = useState<RendererStatus>(() => clientRef.current?.status ?? "uninitialised");
  const [lastError, setLastError] = useState<string | null>(null);
  const isWorker = clientRef.current?.isWorker ?? false;

  // Sync status from the client into React state when it changes. Pulled
  // from a poll so the status badge stays live without forcing a render
  // on every dispatch (which we explicitly want to be cheap).
  useEffect(() => {
    if (statusPollMs <= 0) return;
    const id = setInterval(() => {
      const c = clientRef.current;
      if (!c) return;
      setStatus((prev) => (prev === c.status ? prev : c.status));
      setLastError((prev) => (prev === c.lastError ? prev : c.lastError));
    }, statusPollMs);
    return () => clearInterval(id);
  }, [statusPollMs]);

  const refreshStatus = useCallback(() => {
    const c = clientRef.current;
    if (!c) return;
    setStatus(c.status);
    setLastError(c.lastError);
  }, []);

  const attach = useCallback((canvas: HTMLCanvasElement) => {
    const c = clientRef.current;
    if (!c) return Promise.reject(new Error("No renderer client"));
    return c.init(canvas)
      .then(refreshStatus)
      .catch((err) => { refreshStatus(); throw err; });
  }, [refreshStatus]);

  const render = useCallback((scene: Scene) => {
    const c = clientRef.current;
    if (!c) return Promise.reject(new Error("No renderer client"));
    return c.render(scene)
      .then(refreshStatus)
      .catch((err) => { refreshStatus(); throw err; });
  }, [refreshStatus]);

  const dispatch = useCallback((scene: Scene) => {
    clientRef.current?.dispatch(scene);
    // Don't refreshStatus here — dispatch is hot-path. Polling covers it.
  }, []);

  const terminate = useCallback(() => {
    clientRef.current?.terminate();
    refreshStatus();
  }, [refreshStatus]);

  // Auto-terminate on unmount. We deliberately don't recreate the client
  // across remounts — useRef + null guard above handles first-mount only.
  useEffect(() => () => { clientRef.current?.terminate(); }, []);

  return {
    attach,
    render,
    dispatch,
    status,
    isWorker,
    lastError,
    supported: isOffscreenSupported(),
    terminate,
  };
}
