/* ------------------------------------------------------------------ *
 *  backendRenderer — Canvas2D + WebGPU compositor behind one API (#2)  *
 *                                                                      *
 *  Two implementations of the same BackendRenderer interface — a host  *
 *  picks one via createBackendRenderer(canvas, backend) and gets a    *
 *  unified .render(scene) / .dispose() surface. Lets us run the SAME   *
 *  scene through either pipeline, which is what makes "user picks     *
 *  WebGPU vs Canvas 2D" actually meaningful.                           *
 *                                                                      *
 *  WebGPU implementation strategy for v1: render the scene to an       *
 *  off-screen Canvas2D first, then upload that canvas as a GPU         *
 *  texture and present it via a textured-quad fragment shader. This is *
 *  a *GPU compositor*, not a primitives-in-shaders renderer — but it  *
 *  unlocks per-frame fragment-shader post-processing (CMYK soft-proof, *
 *  CVD sims, etc.) without re-implementing every drawing primitive in *
 *  WGSL. The post-processing slot is a documented extension point;    *
 *  the v1 fragment shader is a passthrough sampler matching the       *
 *  existing WEBGPU_QUAD_VERTEX_SHADER / WEBGPU_QUAD_FRAGMENT_SHADER.  *
 *                                                                      *
 *  Browser-only — the WebGPU code paths are gated behind feature      *
 *  detection. Tests inject a mock GPUDevice for assertion coverage.   *
 * ------------------------------------------------------------------ */

import {
  WEBGPU_QUAD_FRAGMENT_SHADER,
  WEBGPU_QUAD_VERTEX_SHADER,
  createWebGpuDevice,
  type RendererBackend,
} from "./gpuRenderer";
import {
  renderScene,
  type Scene,
  type SceneRenderContext,
} from "./sceneRenderer";

/* ---- Public types ------------------------------------------------- */

export interface BackendRenderer {
  /** Which backend this renderer is using. */
  readonly backend: RendererBackend;
  /** Paint a scene to the bound canvas. */
  render(scene: Scene): void | Promise<void>;
  /** Release any GPU resources / textures. Idempotent. */
  dispose(): void;
  /** True iff dispose() has been called. */
  readonly disposed: boolean;
}

export interface CreateBackendRendererOptions {
  /** Inject a pre-detected device (test injection / shared device). */
  device?: unknown;
  /** Override the device factory for tests. */
  deviceFactory?: () => Promise<{ device: unknown; adapter: unknown } | null>;
}

/* ---- Canvas 2D backend ------------------------------------------- */

/**
 * Adapter around the existing pure renderScene. Owns nothing but the
 * acquired 2D context — no GPU resources to clean up.
 */
export class Canvas2dBackendRenderer implements BackendRenderer {
  readonly backend = "canvas2d" as const;
  private ctx: SceneRenderContext | null;
  private _disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas2dBackendRenderer: getContext('2d') returned null");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    this.ctx = ctx as unknown as SceneRenderContext;
  }

  render(scene: Scene): void {
    if (this._disposed || !this.ctx) {
      throw new Error("Canvas2dBackendRenderer disposed");
    }
    renderScene(this.ctx, scene);
  }

  dispose(): void {
    this._disposed = true;
    this.ctx = null;
  }

  get disposed(): boolean { return this._disposed; }
}

/* ---- WebGPU compositor backend ----------------------------------- */

/**
 * Owns the GPUDevice + canvas context configuration + the textured-quad
 * pipeline used to present a Canvas2D-rendered frame onto the GPU canvas.
 *
 * Because every primitive in the scene shape (rect / circle / line /
 * polygon / image) is most cheaply rendered via Canvas 2D today, v1
 * paints to an off-screen Canvas2D and uploads the result as a single
 * RGBA8 texture. Future commits can:
 *   • Add a custom fragment shader for per-frame post-processing
 *     (CMYK soft-proof, color-blind sim).
 *   • Render primitives directly via additional WGSL pipelines and
 *     skip the intermediate Canvas2D pass.
 */
export class WebGpuBackendRenderer implements BackendRenderer {
  readonly backend = "webgpu" as const;
  private canvas: HTMLCanvasElement;
  private device: GPUDevice;
  private context: GPUCanvasContext;
  private format: GPUTextureFormat;
  private pipeline: GPURenderPipeline;
  private sampler: GPUSampler;
  private offscreen: HTMLCanvasElement;
  private offscreenCtx: SceneRenderContext;
  private _disposed = false;

  constructor(canvas: HTMLCanvasElement, device: GPUDevice) {
    this.canvas = canvas;
    this.device = device;

    const ctx = canvas.getContext("webgpu") as GPUCanvasContext | null;
    if (!ctx) throw new Error("WebGpuBackendRenderer: getContext('webgpu') returned null");
    this.context = ctx;
    const gpu = (navigator as unknown as { gpu: GPU }).gpu;
    this.format = gpu.getPreferredCanvasFormat();
    this.context.configure({ device, format: this.format, alphaMode: "premultiplied" });

    const shaderModule = device.createShaderModule({
      code: `${WEBGPU_QUAD_VERTEX_SHADER}\n${WEBGPU_QUAD_FRAGMENT_SHADER}`,
    });
    this.pipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: { module: shaderModule, entryPoint: "vs_main" },
      fragment: {
        module: shaderModule,
        entryPoint: "fs_main",
        targets: [{ format: this.format }],
      },
      primitive: { topology: "triangle-list" },
    });
    this.sampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });

    // Off-screen Canvas2D where renderScene actually paints.
    this.offscreen = document.createElement("canvas");
    this.offscreen.width = canvas.width;
    this.offscreen.height = canvas.height;
    const offCtx = this.offscreen.getContext("2d");
    if (!offCtx) throw new Error("WebGpuBackendRenderer: offscreen 2D context unavailable");
    offCtx.imageSmoothingEnabled = true;
    offCtx.imageSmoothingQuality = "high";
    this.offscreenCtx = offCtx as unknown as SceneRenderContext;
  }

  render(scene: Scene): void {
    if (this._disposed) throw new Error("WebGpuBackendRenderer disposed");
    // Resize the offscreen if the canvas dimensions changed (host resize).
    if (this.offscreen.width !== this.canvas.width
      || this.offscreen.height !== this.canvas.height) {
      this.offscreen.width = this.canvas.width;
      this.offscreen.height = this.canvas.height;
    }

    // Step 1: paint the scene to the offscreen Canvas2D.
    renderScene(this.offscreenCtx, scene);

    // Step 2: upload the offscreen canvas to a GPU texture.
    const texture = this.device.createTexture({
      size: [this.canvas.width, this.canvas.height, 1],
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING
        | GPUTextureUsage.COPY_DST
        | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    this.device.queue.copyExternalImageToTexture(
      { source: this.offscreen },
      { texture },
      [this.canvas.width, this.canvas.height, 1],
    );

    // Step 3: present via the textured-quad pipeline.
    const bindGroup = this.device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: texture.createView() },
        { binding: 1, resource: this.sampler },
      ],
    });
    const encoder = this.device.createCommandEncoder();
    const view = this.context.getCurrentTexture().createView();
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view,
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: "clear",
        storeOp: "store",
      }],
    });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(6, 1, 0, 0);
    pass.end();
    this.device.queue.submit([encoder.finish()]);

    // Step 4: free the per-frame texture so it doesn't leak GPU memory.
    texture.destroy();
  }

  dispose(): void {
    if (this._disposed) return;
    this._disposed = true;
    // GPUSampler / GPURenderPipeline / GPUDevice cleanup is handled by
    // the device's lifetime — we don't own the device when it was injected,
    // so we never call device.destroy() here. Hosts that own the device
    // are responsible for disposing it.
  }

  get disposed(): boolean { return this._disposed; }
}

/* ---- Factory + WebGPU detection helpers -------------------------- */

/**
 * Build the right BackendRenderer for the chosen backend. Async because
 * WebGPU device acquisition requires an adapter.requestAdapter() promise.
 *
 * Throws when a requested backend cannot be constructed (e.g. the host
 * asked for "webgpu" but the realm doesn't have navigator.gpu). Hosts
 * should pre-resolve via selectRendererBackend so this factory only ever
 * gets a backend they know is available.
 */
export async function createBackendRenderer(
  canvas: HTMLCanvasElement,
  backend: RendererBackend,
  options: CreateBackendRendererOptions = {},
): Promise<BackendRenderer> {
  if (backend === "canvas2d" || backend === "webgl" || backend === "webgl2") {
    // WebGL paths are not implemented in this commit — fall through to
    // Canvas2D so hosts that selected WebGL still get a working renderer.
    // (selectRendererBackend never picks webgl/webgl2 explicitly today; they
    // only appear when detectBestRenderer returns them as the "best".)
    return new Canvas2dBackendRenderer(canvas);
  }
  // WebGPU. Cast to GPUDevice across module boundaries — gpuRenderer.ts and
  // this module each declare their own minimal shim (the browser provides
  // one real type from lib.dom.d.ts; the shims overlap but TS treats them
  // as structurally distinct).
  let device: GPUDevice | null = (options.device as GPUDevice | undefined) ?? null;
  if (!device) {
    const factory = options.deviceFactory ?? createWebGpuDevice;
    const result = await factory();
    if (!result) {
      throw new Error("createBackendRenderer: WebGPU not available in this realm");
    }
    device = result.device as unknown as GPUDevice;
  }
  return new WebGpuBackendRenderer(canvas, device);
}

/** True when navigator.gpu is present (cheap synchronous check). */
export function isWebGpuRealmAvailable(): boolean {
  return typeof navigator !== "undefined"
    && typeof (navigator as unknown as { gpu?: unknown }).gpu !== "undefined";
}

/* ------------------------------------------------------------------ *
 *  Minimal WebGPU type shims                                          *
 *                                                                      *
 *  The base tsconfig pins `"types": []`, so @webgpu/types isn't        *
 *  picked up automatically. We declare only the surface this module   *
 *  actually touches — matches the file-scoped shim pattern already   *
 *  used in gpuRenderer.ts. Real browsers use the lib.dom.d.ts WebGPU *
 *  types; tests inject mocks shaped against these interfaces.         *
 * ------------------------------------------------------------------ */

interface GPU {
  getPreferredCanvasFormat(): GPUTextureFormat;
  requestAdapter(options?: { powerPreference?: "high-performance" | "low-power" }): Promise<GPUAdapter | null>;
}
interface GPUAdapter { requestDevice(): Promise<GPUDevice> }
interface GPUDevice {
  queue: GPUQueue;
  createShaderModule(descriptor: { code: string }): GPUShaderModule;
  createRenderPipeline(descriptor: GPURenderPipelineDescriptor): GPURenderPipeline;
  createSampler(descriptor?: GPUSamplerDescriptor): GPUSampler;
  createTexture(descriptor: GPUTextureDescriptor): GPUTexture;
  createBindGroup(descriptor: GPUBindGroupDescriptor): GPUBindGroup;
  createCommandEncoder(): GPUCommandEncoder;
}
interface GPUQueue {
  copyExternalImageToTexture(
    source: { source: HTMLCanvasElement | ImageBitmap | ImageData },
    destination: { texture: GPUTexture },
    copySize: [number, number, number],
  ): void;
  submit(buffers: GPUCommandBuffer[]): void;
}
interface GPUShaderModule { __brand?: "GPUShaderModule" }
interface GPURenderPipelineDescriptor {
  layout: "auto" | unknown;
  vertex: { module: GPUShaderModule; entryPoint: string };
  fragment?: { module: GPUShaderModule; entryPoint: string; targets: Array<{ format: GPUTextureFormat }> };
  primitive?: { topology: "triangle-list" | "triangle-strip" };
}
interface GPURenderPipeline {
  getBindGroupLayout(index: number): GPUBindGroupLayout;
}
interface GPUBindGroupLayout { __brand?: "GPUBindGroupLayout" }
interface GPUSamplerDescriptor { magFilter?: "linear" | "nearest"; minFilter?: "linear" | "nearest" }
interface GPUSampler { __brand?: "GPUSampler" }
interface GPUTextureDescriptor {
  size: [number, number, number];
  format: GPUTextureFormat;
  usage: number;
}
interface GPUTexture {
  createView(): GPUTextureView;
  destroy(): void;
}
interface GPUTextureView { __brand?: "GPUTextureView" }
interface GPUBindGroupDescriptor {
  layout: GPUBindGroupLayout;
  entries: Array<{ binding: number; resource: GPUTextureView | GPUSampler }>;
}
interface GPUBindGroup { __brand?: "GPUBindGroup" }
interface GPUCommandEncoder {
  beginRenderPass(descriptor: {
    colorAttachments: Array<{
      view: GPUTextureView;
      clearValue: { r: number; g: number; b: number; a: number };
      loadOp: "clear" | "load";
      storeOp: "store" | "discard";
    }>;
  }): GPURenderPassEncoder;
  finish(): GPUCommandBuffer;
}
interface GPURenderPassEncoder {
  setPipeline(pipeline: GPURenderPipeline): void;
  setBindGroup(index: number, group: GPUBindGroup): void;
  draw(vertexCount: number, instanceCount?: number, firstVertex?: number, firstInstance?: number): void;
  end(): void;
}
interface GPUCommandBuffer { __brand?: "GPUCommandBuffer" }
interface GPUCanvasContext {
  configure(descriptor: { device: GPUDevice; format: GPUTextureFormat; alphaMode?: "opaque" | "premultiplied" }): void;
  getCurrentTexture(): GPUTexture;
}
type GPUTextureFormat = "rgba8unorm" | "bgra8unorm" | string;

declare const GPUTextureUsage: {
  TEXTURE_BINDING: number;
  COPY_DST: number;
  RENDER_ATTACHMENT: number;
};
