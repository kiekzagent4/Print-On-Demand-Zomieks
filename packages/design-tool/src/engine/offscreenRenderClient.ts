/* ------------------------------------------------------------------ *
 *  offscreenRenderClient — typed wrapper + main-thread fallback (#1)   *
 *                                                                      *
 *  The existing createOffscreenRenderWorker in performanceTools.ts is  *
 *  fire-and-forget with no request/response correlation, no abort, no  *
 *  init handshake, no fallback path, and a hard-coded scene shape.    *
 *  This module ships the missing client layer:                        *
 *                                                                      *
 *    • Promise-wrapped init / render with request-id correlation.     *
 *    • Coalescing dispatch — drag-friendly: only the latest queued    *
 *      scene is rendered when the previous frame finishes.            *
 *    • Identical main-thread fallback (Safari < 17 / unsupported      *
 *      bundlers) using the SAME renderScene module — no API drift.    *
 *    • Status state machine surfaced for UI badges + tests.           *
 *                                                                      *
 *  The worker source is built from getRenderSceneSource() so the      *
 *  worker + main-thread paths share one renderer. A parity test       *
 *  assembles the worker source string at runtime and verifies the     *
 *  renderer is statically referenced by name.                          *
 * ------------------------------------------------------------------ */

import {
  getRenderSceneSource,
  renderScene,
  type Scene,
  type SceneRenderContext,
} from "./sceneRenderer";

/* ---- Public types ------------------------------------------------- */

export type RendererStatus =
  | "uninitialised"
  | "initialising"
  | "ready"
  | "rendering"
  | "error"
  | "terminated";

export interface OffscreenRendererClient {
  init(canvas: HTMLCanvasElement): Promise<void>;
  /** Render a scene and resolve when paint completes. */
  render(scene: Scene): Promise<void>;
  /**
   * Fire a render but coalesce repeated calls — when the worker is busy
   * only the most-recent dispatched scene runs after the in-flight one
   * finishes. Drops intermediate frames the way 60-fps drag UX expects.
   */
  dispatch(scene: Scene): void;
  terminate(): void;
  readonly isWorker: boolean;
  readonly status: RendererStatus;
  /** Last error, if status === "error". */
  readonly lastError: string | null;
}

export interface CreateOffscreenRendererOptions {
  /** Force the main-thread fallback even when OffscreenCanvas is supported. Useful for tests + diagnostics. */
  forceMainThread?: boolean;
  /** Override the worker constructor (test injection). */
  workerFactory?: (sourceUrl: string) => Worker;
}

/** Factory — picks the worker path when supported, falls back to main thread otherwise. */
export function createOffscreenRenderer(
  options: CreateOffscreenRendererOptions = {},
): OffscreenRendererClient {
  if (options.forceMainThread || !isOffscreenSupported()) {
    return new MainThreadRenderer();
  }
  try {
    return new WorkerRenderer(options.workerFactory);
  } catch {
    return new MainThreadRenderer();
  }
}

/** True when OffscreenCanvas + Worker are usable in this realm. */
export function isOffscreenSupported(): boolean {
  return typeof OffscreenCanvas !== "undefined"
    && typeof Worker !== "undefined"
    && typeof URL !== "undefined"
    && typeof URL.createObjectURL === "function";
}

/* ---- Worker source builder ---------------------------------------- */

/**
 * Build the inline worker source string. Exported (rather than inlined
 * into WorkerRenderer's constructor) so tests can verify the source
 * statically references `renderScene` and includes an `init` handshake.
 */
export function buildWorkerSource(): string {
  const renderSceneSource = getRenderSceneSource();
  return `
    'use strict';
    ${renderSceneSource}
    let _ctx = null;
    let _canvas = null;
    self.onmessage = function (e) {
      const msg = e.data;
      try {
        if (msg.kind === 'init') {
          _canvas = msg.canvas;
          _ctx = _canvas.getContext('2d');
          if (!_ctx) {
            self.postMessage({ kind: 'error', requestId: msg.requestId, error: 'Failed to acquire 2D context' });
            return;
          }
          _ctx.imageSmoothingEnabled = true;
          _ctx.imageSmoothingQuality = 'high';
          self.postMessage({ kind: 'ready', requestId: msg.requestId });
        } else if (msg.kind === 'render') {
          if (!_ctx) {
            self.postMessage({ kind: 'error', requestId: msg.requestId, error: 'Worker not initialised' });
            return;
          }
          renderScene(_ctx, msg.scene);
          self.postMessage({ kind: 'render-done', requestId: msg.requestId });
        } else if (msg.kind === 'terminate') {
          self.close();
        }
      } catch (err) {
        self.postMessage({
          kind: 'error',
          requestId: msg.requestId,
          error: err && err.message ? err.message : String(err),
        });
      }
    };
  `;
}

/* ---- Worker-backed implementation -------------------------------- */

interface PendingRequest {
  requestId: number;
  resolve: () => void;
  reject: (err: Error) => void;
}

class WorkerRenderer implements OffscreenRendererClient {
  readonly isWorker = true;
  status: RendererStatus = "uninitialised";
  lastError: string | null = null;

  private worker: Worker;
  private sourceUrl: string | null = null;
  private nextRequestId = 1;
  private pending = new Map<number, PendingRequest>();
  private pendingDispatch: Scene | null = null;
  private inflightRender = false;

  constructor(workerFactory?: (url: string) => Worker) {
    const source = buildWorkerSource();
    const blob = new Blob([source], { type: "application/javascript" });
    this.sourceUrl = URL.createObjectURL(blob);
    this.worker = workerFactory ? workerFactory(this.sourceUrl) : new Worker(this.sourceUrl);
    this.worker.onmessage = (e: MessageEvent<WorkerOutbound>) => this.handleMessage(e.data);
    this.worker.onerror = (e: ErrorEvent) => {
      this.status = "error";
      this.lastError = e.message ?? "Worker error";
      // Reject every pending request — caller has to recover.
      for (const req of this.pending.values()) req.reject(new Error(this.lastError));
      this.pending.clear();
      // Revoke the blob URL now — callers may never invoke terminate() on an
      // errored renderer, which previously leaked the object URL indefinitely.
      if (this.sourceUrl) {
        URL.revokeObjectURL(this.sourceUrl);
        this.sourceUrl = null;
      }
    };
  }

  init(canvas: HTMLCanvasElement): Promise<void> {
    if (this.status === "terminated") {
      return Promise.reject(new Error("Renderer terminated"));
    }
    this.status = "initialising";
    const offscreen = canvas.transferControlToOffscreen();
    return this.send<{ kind: "init"; canvas: OffscreenCanvas }>(
      { kind: "init", canvas: offscreen },
      [offscreen as unknown as Transferable],
    ).then(() => { this.status = "ready"; });
  }

  render(scene: Scene): Promise<void> {
    if (this.status === "terminated") {
      return Promise.reject(new Error("Renderer terminated"));
    }
    if (this.status === "uninitialised" || this.status === "initialising") {
      return Promise.reject(new Error("Renderer not initialised — call init(canvas) first"));
    }
    this.status = "rendering";
    this.inflightRender = true;
    return this.send<{ kind: "render"; scene: Scene }>({ kind: "render", scene })
      .then(() => {
        this.inflightRender = false;
        // If a coalesced dispatch came in while we were rendering, kick it now.
        if (this.pendingDispatch) {
          const next = this.pendingDispatch;
          this.pendingDispatch = null;
          this.dispatch(next);
        } else {
          this.status = "ready";
        }
      })
      .catch((err) => {
        this.inflightRender = false;
        this.status = "error";
        this.lastError = err instanceof Error ? err.message : String(err);
        throw err;
      });
  }

  dispatch(scene: Scene): void {
    if (this.status === "terminated" || this.status === "error") return;
    if (this.inflightRender) {
      // Replace any earlier pending — only the latest matters.
      this.pendingDispatch = scene;
      return;
    }
    // Fire and forget — failures bubble into status/lastError but don't crash callers.
    this.render(scene).catch(() => { /* swallow — exposed via status */ });
  }

  terminate(): void {
    this.status = "terminated";
    this.worker.terminate();
    if (this.sourceUrl) {
      URL.revokeObjectURL(this.sourceUrl);
      this.sourceUrl = null;
    }
    for (const req of this.pending.values()) req.reject(new Error("Renderer terminated"));
    this.pending.clear();
    this.pendingDispatch = null;
  }

  /* ---- Internals ---- */

  private send<T extends { kind: string }>(
    payload: T,
    transfer?: Transferable[],
  ): Promise<void> {
    const requestId = this.nextRequestId++;
    return new Promise<void>((resolve, reject) => {
      this.pending.set(requestId, { requestId, resolve, reject });
      const message = { ...payload, requestId } as unknown as WorkerInbound;
      if (transfer && transfer.length > 0) {
        this.worker.postMessage(message, transfer);
      } else {
        this.worker.postMessage(message);
      }
    });
  }

  private handleMessage(msg: WorkerOutbound): void {
    const req = this.pending.get(msg.requestId);
    if (!req) return; // stray response — discard
    this.pending.delete(msg.requestId);
    if (msg.kind === "error") {
      req.reject(new Error(msg.error));
    } else {
      req.resolve();
    }
  }
}

/* ---- Main-thread fallback ---------------------------------------- */

class MainThreadRenderer implements OffscreenRendererClient {
  readonly isWorker = false;
  status: RendererStatus = "uninitialised";
  lastError: string | null = null;
  private ctx: SceneRenderContext | null = null;
  private inflight: Promise<void> | null = null;
  private pendingDispatch: Scene | null = null;

  init(canvas: HTMLCanvasElement): Promise<void> {
    if (this.status === "terminated") {
      return Promise.reject(new Error("Renderer terminated"));
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      this.status = "error";
      this.lastError = "Failed to acquire 2D context";
      return Promise.reject(new Error(this.lastError));
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    this.ctx = ctx as unknown as SceneRenderContext;
    this.status = "ready";
    return Promise.resolve();
  }

  render(scene: Scene): Promise<void> {
    if (this.status === "terminated") {
      return Promise.reject(new Error("Renderer terminated"));
    }
    if (!this.ctx) {
      return Promise.reject(new Error("Renderer not initialised — call init(canvas) first"));
    }
    this.status = "rendering";
    // Two-stage promise so the inflight flag clears in the first .then's
    // finally BEFORE the coalesced-dispatch check runs in the second .then.
    // Otherwise the recursive dispatch sees inflight truthy and re-queues
    // instead of starting a fresh render.
    const paintTask = Promise.resolve().then(() => {
      try {
        renderScene(this.ctx as SceneRenderContext, scene);
      } catch (err) {
        this.status = "error";
        this.lastError = err instanceof Error ? err.message : String(err);
        throw err;
      } finally {
        this.inflight = null;
      }
    });
    this.inflight = paintTask.then(() => {
      if (this.pendingDispatch) {
        const next = this.pendingDispatch;
        this.pendingDispatch = null;
        this.dispatch(next);
      } else {
        this.status = "ready";
      }
    });
    return this.inflight;
  }

  dispatch(scene: Scene): void {
    if (this.status === "terminated" || this.status === "error") return;
    if (this.inflight) {
      this.pendingDispatch = scene;
      return;
    }
    this.render(scene).catch(() => { /* swallow — exposed via status */ });
  }

  terminate(): void {
    this.status = "terminated";
    this.ctx = null;
    this.pendingDispatch = null;
  }
}

/* ---- Wire-protocol types (worker boundary) ----------------------- */

type WorkerInbound =
  | { kind: "init"; requestId: number; canvas: OffscreenCanvas }
  | { kind: "render"; requestId: number; scene: Scene }
  | { kind: "terminate"; requestId: number };

type WorkerOutbound =
  | { kind: "ready"; requestId: number }
  | { kind: "render-done"; requestId: number }
  | { kind: "error"; requestId: number; error: string };
