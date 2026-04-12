// @vitest-environment jsdom
/**
 * Tests for engine/offscreenRenderClient.ts (#1).
 *
 * Covers:
 *   • The main-thread fallback path (init / render / dispatch coalescing /
 *     terminate / status transitions). Uses a recording 2D context via
 *     OffscreenCanvas-shim getContext.
 *   • Worker source build — verifies the renderer is statically referenced
 *     by name and the init handshake + error reporting are present.
 *   • The worker-backed path with an injected mock Worker (jsdom doesn't
 *     ship Worker by default; the injection lets us exercise the message
 *     correlation + coalescing logic without a real worker).
 *
 * Worker source parity test (renderer behaviour identical between worker
 * and main-thread paths) is covered by sceneRenderer.test.ts which runs
 * the renderer the worker stringifies.
 */
import { describe, it, expect, beforeEach, beforeAll, vi } from "vitest";
import {
  buildWorkerSource,
  createOffscreenRenderer,
  isOffscreenSupported,
  type OffscreenRendererClient,
} from "../engine/offscreenRenderClient";
import type { Scene } from "../engine/sceneRenderer";

/* ---- jsdom shims ------------------------------------------------- */
//
// jsdom doesn't implement a 2D canvas backend, so HTMLCanvasElement.getContext
// returns null. URL.createObjectURL also can't create real blob URLs without
// a worker runtime. Both are stubbed here so the client constructors don't
// trip over realm gaps that have no bearing on what we're testing.

interface RecordedCall { m: string; args?: unknown[]; }

function makeContextStub(): { calls: RecordedCall[]; ctx: unknown } {
  const calls: RecordedCall[] = [];
  const handler = {
    get(_t: object, prop: string) {
      // Accessor properties (state setters) just no-op when written below.
      if (prop === "imageSmoothingEnabled" || prop === "imageSmoothingQuality"
        || prop === "fillStyle" || prop === "strokeStyle"
        || prop === "lineWidth" || prop === "globalAlpha") {
        return undefined;
      }
      // Treat every method access as a recording function.
      return (...args: unknown[]) => calls.push({ m: prop, args });
    },
    set() { return true; },
  };
  return { calls, ctx: new Proxy({}, handler) };
}

let lastContextCalls: RecordedCall[] = [];

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function () {
    const stub = makeContextStub();
    lastContextCalls = stub.calls;
    return stub.ctx as CanvasRenderingContext2D;
  } as typeof HTMLCanvasElement.prototype.getContext;

  // jsdom doesn't ship Worker / OffscreenCanvas. Stub minimal globals so
  // isOffscreenSupported() returns true and the WorkerRenderer constructor
  // can run without real worker threads (tests inject a mock via workerFactory).
  if (typeof (globalThis as Record<string, unknown>).Worker === "undefined") {
    (globalThis as Record<string, unknown>).Worker = class { terminate() {} } as unknown;
  }
  if (typeof (globalThis as Record<string, unknown>).OffscreenCanvas === "undefined") {
    (globalThis as Record<string, unknown>).OffscreenCanvas = class {} as unknown;
  }

  URL.createObjectURL = (() => "blob:stub-url") as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;

  HTMLCanvasElement.prototype.transferControlToOffscreen = function () {
    return {} as OffscreenCanvas;
  };
});

/* ---- Test fixtures ----------------------------------------------- */

const FLAT_SCENE: Scene = {
  width: 100, height: 100,
  objects: [{ type: "rect", x: 0, y: 0, width: 50, height: 50, fill: "#000" }],
};

function makeMainThreadClient(): OffscreenRendererClient {
  return createOffscreenRenderer({ forceMainThread: true });
}

function makeFakeCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 100; c.height = 100;
  return c;
}

/* ---- buildWorkerSource ------------------------------------------- */

describe("buildWorkerSource", () => {
  it("inlines renderScene and sets up an init/render message handler", () => {
    const src = buildWorkerSource();
    expect(src).toContain("function renderScene");
    expect(src).toContain("self.onmessage");
    expect(src).toContain("'init'");
    expect(src).toContain("'render'");
    expect(src).toContain("'terminate'");
    // Error reporting tagged with requestId for the client to correlate.
    expect(src).toContain("'error'");
    expect(src).toContain("requestId");
  });
});

/* ---- isOffscreenSupported ---------------------------------------- */

describe("isOffscreenSupported", () => {
  it("returns true when the global has OffscreenCanvas + Worker + URL.createObjectURL", () => {
    const orig = (globalThis as Record<string, unknown>).OffscreenCanvas;
    (globalThis as Record<string, unknown>).OffscreenCanvas = function () {};
    try {
      // jsdom ships Worker + URL stubs, plus our shim above for OffscreenCanvas.
      expect(isOffscreenSupported()).toBe(true);
    } finally {
      (globalThis as Record<string, unknown>).OffscreenCanvas = orig;
    }
  });

  it("returns false when OffscreenCanvas is missing", () => {
    const orig = (globalThis as Record<string, unknown>).OffscreenCanvas;
    delete (globalThis as Record<string, unknown>).OffscreenCanvas;
    try {
      expect(isOffscreenSupported()).toBe(false);
    } finally {
      (globalThis as Record<string, unknown>).OffscreenCanvas = orig;
    }
  });
});

/* ---- Main-thread fallback ---------------------------------------- */

describe("MainThreadRenderer (forceMainThread)", () => {
  let client: OffscreenRendererClient;
  let canvas: HTMLCanvasElement;

  beforeEach(() => {
    client = makeMainThreadClient();
    canvas = makeFakeCanvas();
    canvas.width = 100;
    canvas.height = 100;
  });

  it("starts uninitialised", () => {
    expect(client.isWorker).toBe(false);
    expect(client.status).toBe("uninitialised");
  });

  it("init() flips to ready", async () => {
    await client.init(canvas);
    expect(client.status).toBe("ready");
  });

  it("render() before init rejects", async () => {
    await expect(client.render(FLAT_SCENE)).rejects.toThrow(/not initialised/i);
  });

  it("render() resolves and returns to ready", async () => {
    await client.init(canvas);
    await client.render(FLAT_SCENE);
    expect(client.status).toBe("ready");
  });

  it("dispatch() while idle kicks off a render and queues the next one", async () => {
    await client.init(canvas);
    client.dispatch(FLAT_SCENE);
    expect(client.status).toBe("rendering");
    // Drain to completion.
    await new Promise((r) => setTimeout(r, 0));
    expect(client.status).toBe("ready");
  });

  it("dispatch() coalesces — multiple calls during in-flight render only keep the latest", async () => {
    await client.init(canvas);
    // The stubbed getContext records every method into lastContextCalls. The
    // header sequence (setTransform + clearRect) runs once per render, so
    // counting clearRect calls = number of renders that actually ran.
    const baseline = lastContextCalls.filter((c) => c.m === "clearRect").length;
    client.dispatch(FLAT_SCENE);
    client.dispatch(FLAT_SCENE);
    client.dispatch(FLAT_SCENE);
    client.dispatch(FLAT_SCENE);
    for (let i = 0; i < 10; i++) await Promise.resolve();
    await new Promise((r) => setTimeout(r, 5));
    const ran = lastContextCalls.filter((c) => c.m === "clearRect").length - baseline;
    // First dispatch ran immediately, then the latest pending coalesced into
    // one follow-up render. Intermediate dispatches drop.
    expect(ran).toBe(2);
  });

  it("terminate() flips to terminated and rejects future renders", async () => {
    await client.init(canvas);
    client.terminate();
    expect(client.status).toBe("terminated");
    await expect(client.render(FLAT_SCENE)).rejects.toThrow(/terminated/i);
  });

  it("dispatch is a no-op after terminate", async () => {
    await client.init(canvas);
    client.terminate();
    expect(() => client.dispatch(FLAT_SCENE)).not.toThrow();
    expect(client.status).toBe("terminated");
  });
});

/* ---- Worker-backed path with injected mock Worker ---------------- */

class MockWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  posted: unknown[] = [];

  postMessage(msg: { kind: string; requestId: number }) {
    this.posted.push(msg);
    // Simulate the worker handling the message and replying on the next tick.
    queueMicrotask(() => {
      if (!this.onmessage) return;
      if (msg.kind === "init") {
        this.onmessage({ data: { kind: "ready", requestId: msg.requestId } } as MessageEvent);
      } else if (msg.kind === "render") {
        this.onmessage({ data: { kind: "render-done", requestId: msg.requestId } } as MessageEvent);
      }
    });
  }
  terminate() { /* no-op for the mock */ }
}

describe("WorkerRenderer (injected mock Worker)", () => {
  beforeEach(() => {
    // Stub OffscreenCanvas + canvas.transferControlToOffscreen so the factory
    // picks the worker path. jsdom's HTMLCanvasElement doesn't implement
    // transferControlToOffscreen — patch a stub.
    (globalThis as Record<string, unknown>).OffscreenCanvas = function () {};
    HTMLCanvasElement.prototype.transferControlToOffscreen = function () {
      return {} as OffscreenCanvas;
    };
  });

  it("init() sends init then resolves on ready, leaving status=ready", async () => {
    const mock = new MockWorker();
    const client = createOffscreenRenderer({ workerFactory: () => mock as unknown as Worker });
    expect(client.isWorker).toBe(true);
    const canvas = makeFakeCanvas();
    await client.init(canvas);
    expect(client.status).toBe("ready");
    expect(mock.posted[0]).toMatchObject({ kind: "init", requestId: 1 });
  });

  it("render() correlates request/response by requestId", async () => {
    const mock = new MockWorker();
    const client = createOffscreenRenderer({ workerFactory: () => mock as unknown as Worker });
    await client.init(makeFakeCanvas());
    await client.render(FLAT_SCENE);
    const renderMsg = mock.posted[1] as { kind: string; requestId: number };
    expect(renderMsg.kind).toBe("render");
    expect(renderMsg.requestId).toBe(2);
    expect(client.status).toBe("ready");
  });

  it("dispatch coalesces in-flight renders (only latest queued runs after current)", async () => {
    const mock = new MockWorker();
    const client = createOffscreenRenderer({ workerFactory: () => mock as unknown as Worker });
    await client.init(makeFakeCanvas());
    client.dispatch(FLAT_SCENE);
    client.dispatch(FLAT_SCENE);
    client.dispatch(FLAT_SCENE);
    // Wait for everything to settle.
    for (let i = 0; i < 10; i++) await Promise.resolve();
    const renders = mock.posted.filter((m) => (m as { kind: string }).kind === "render");
    // 1 init + first render + one coalesced follow-up = 2 renders total.
    expect(renders.length).toBe(2);
  });

  it("worker error rejects pending requests + flips to error", async () => {
    const mock = new MockWorker();
    const client = createOffscreenRenderer({ workerFactory: () => mock as unknown as Worker });
    const canvas = makeFakeCanvas();
    const initPromise = client.init(canvas);
    // Fire onerror before the init reply lands.
    mock.onerror?.({ message: "boom" } as ErrorEvent);
    await expect(initPromise).rejects.toThrow(/boom/);
    expect(client.status).toBe("error");
    expect(client.lastError).toContain("boom");
  });

  it("terminate sets status terminated and rejects future render()", async () => {
    const mock = new MockWorker();
    const terminateSpy = vi.spyOn(mock, "terminate");
    const client = createOffscreenRenderer({ workerFactory: () => mock as unknown as Worker });
    await client.init(makeFakeCanvas());
    client.terminate();
    expect(client.status).toBe("terminated");
    expect(terminateSpy).toHaveBeenCalled();
    await expect(client.render(FLAT_SCENE)).rejects.toThrow(/terminated/i);
  });
});
