/* ------------------------------------------------------------------ *
 *  GPU Rendering Stack — Phase 1 (items 1-5)                          *
 *  WebGPU foundation, Render-to-texture cache, CSS filter accel,     *
 *  Texture LOD streaming, Multi-resolution image pyramid             *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 1: WebGPU Renderer Foundation                                  *
 * ================================================================== */

export type RendererBackend = "webgpu" | "webgl2" | "webgl" | "canvas2d";

export interface RendererCapabilities {
  backend: RendererBackend;
  maxTextureSize: number;
  supportsFloatTextures: boolean;
  supportsCompressedTextures: boolean;
  deviceName: string;
}

/**
 * Detect the best available rendering backend.
 * Tries WebGPU → WebGL2 → WebGL → Canvas 2D in order.
 */
export async function detectBestRenderer(): Promise<RendererCapabilities> {
  // Try WebGPU first (newest, best performance)
  try {
    const gpu = (navigator as unknown as { gpu?: GPU }).gpu;
    if (gpu) {
      const adapter = await gpu.requestAdapter();
      if (adapter) {
        const device = await adapter.requestDevice();
        return {
          backend: "webgpu",
          maxTextureSize: device.limits.maxTextureDimension2D,
          supportsFloatTextures: true,
          supportsCompressedTextures: true,
          deviceName: adapter.info?.device || "WebGPU Device",
        };
      }
    }
  } catch { /* fall through */ }

  // Try WebGL2
  try {
    const canvas = document.createElement("canvas");
    const gl2 = canvas.getContext("webgl2");
    if (gl2) {
      const maxSize = gl2.getParameter(gl2.MAX_TEXTURE_SIZE) as number;
      const extensions = gl2.getSupportedExtensions() || [];
      return {
        backend: "webgl2",
        maxTextureSize: maxSize,
        supportsFloatTextures: extensions.includes("EXT_color_buffer_float"),
        supportsCompressedTextures: extensions.includes("WEBGL_compressed_texture_s3tc"),
        deviceName: (gl2.getParameter(gl2.RENDERER) as string) || "WebGL2 Device",
      };
    }
  } catch { /* fall through */ }

  // Try WebGL 1
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl");
    if (gl) {
      const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      const extensions = gl.getSupportedExtensions() || [];
      return {
        backend: "webgl",
        maxTextureSize: maxSize,
        supportsFloatTextures: extensions.includes("OES_texture_float"),
        supportsCompressedTextures: extensions.includes("WEBGL_compressed_texture_s3tc"),
        deviceName: (gl.getParameter(gl.RENDERER) as string) || "WebGL Device",
      };
    }
  } catch { /* fall through */ }

  // Fallback
  return {
    backend: "canvas2d",
    maxTextureSize: 4096,
    supportsFloatTextures: false,
    supportsCompressedTextures: false,
    deviceName: "Canvas 2D",
  };
}

/**
 * Create a WebGPU device for advanced rendering.
 * Returns null if WebGPU isn't available.
 */
export async function createWebGpuDevice(): Promise<{
  device: GPUDevice;
  adapter: GPUAdapter;
} | null> {
  try {
    const gpu = (navigator as unknown as { gpu?: GPU }).gpu;
    if (!gpu) return null;
    const adapter = await gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    return { device, adapter };
  } catch {
    return null;
  }
}

/**
 * WebGPU basic render pipeline — textured quad shader.
 * Used for fast canvas compositing of pre-rendered textures.
 */
export const WEBGPU_QUAD_VERTEX_SHADER = `
@vertex
fn vs_main(@builtin(vertex_index) idx: u32) -> @builtin(position) vec4f {
  var positions = array<vec2f, 6>(
    vec2f(-1.0, -1.0), vec2f( 1.0, -1.0), vec2f(-1.0,  1.0),
    vec2f(-1.0,  1.0), vec2f( 1.0, -1.0), vec2f( 1.0,  1.0)
  );
  return vec4f(positions[idx], 0.0, 1.0);
}`;

export const WEBGPU_QUAD_FRAGMENT_SHADER = `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var samp: sampler;

@fragment
fn fs_main(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let uv = pos.xy / vec2f(f32(textureDimensions(tex).x), f32(textureDimensions(tex).y));
  return textureSample(tex, samp, uv);
}`;

/* ================================================================== *
 *  ITEM 2: Render-to-Texture Effect Cache                             *
 * ================================================================== */

export interface EffectCacheEntry {
  /** Content hash (effect params + source hash) */
  hash: string;
  /** Rendered output canvas */
  canvas: HTMLCanvasElement;
  /** Last used timestamp for LRU */
  lastUsed: number;
  /** Memory footprint in bytes (estimated) */
  bytes: number;
}

export class RenderToTextureCache {
  private cache = new Map<string, EffectCacheEntry>();
  private maxBytes: number;
  private currentBytes: number = 0;

  constructor(maxMemoryMB: number = 128) {
    this.maxBytes = maxMemoryMB * 1024 * 1024;
  }

  /**
   * Get cached render if hash matches, or compute and cache.
   */
  getOrRender(
    hash: string,
    renderFn: () => HTMLCanvasElement,
  ): HTMLCanvasElement {
    const cached = this.cache.get(hash);
    if (cached) {
      cached.lastUsed = Date.now();
      return cached.canvas;
    }

    const canvas = renderFn();
    const bytes = canvas.width * canvas.height * 4;
    this.evictIfNeeded(bytes);

    this.cache.set(hash, {
      hash,
      canvas,
      lastUsed: Date.now(),
      bytes,
    });
    this.currentBytes += bytes;
    return canvas;
  }

  /**
   * Evict LRU entries until there's room for new allocation.
   */
  private evictIfNeeded(needBytes: number): void {
    while (this.currentBytes + needBytes > this.maxBytes && this.cache.size > 0) {
      // Find LRU entry
      let oldestKey: string | null = null;
      let oldestTime = Infinity;
      for (const [key, entry] of this.cache) {
        if (entry.lastUsed < oldestTime) {
          oldestTime = entry.lastUsed;
          oldestKey = key;
        }
      }
      if (oldestKey) {
        const entry = this.cache.get(oldestKey)!;
        this.currentBytes -= entry.bytes;
        this.cache.delete(oldestKey);
      } else {
        break;
      }
    }
  }

  /** Invalidate all entries matching a prefix (e.g., after object edit). */
  invalidateByPrefix(prefix: string): void {
    for (const [key, entry] of this.cache) {
      if (key.startsWith(prefix)) {
        this.currentBytes -= entry.bytes;
        this.cache.delete(key);
      }
    }
  }

  clear(): void {
    this.cache.clear();
    this.currentBytes = 0;
  }

  /** Compute hash for a set of effect parameters. */
  static computeHash(objectId: string, effects: unknown[]): string {
    return `${objectId}:${JSON.stringify(effects)}`;
  }

  getStats(): { entries: number; usedMB: number; maxMB: number } {
    return {
      entries: this.cache.size,
      usedMB: this.currentBytes / (1024 * 1024),
      maxMB: this.maxBytes / (1024 * 1024),
    };
  }
}

/* ================================================================== *
 *  ITEM 3: CSS Filter Chain Acceleration                              *
 * ================================================================== */

export interface CssFilterSpec {
  brightness?: number; // 0-200, 100=normal
  contrast?: number; // 0-200
  saturation?: number; // 0-200
  hueRotate?: number; // 0-360 deg
  blur?: number; // 0-20 px
  sepia?: number; // 0-100
  grayscale?: number; // 0-100
  invert?: number; // 0-100
  dropShadow?: { x: number; y: number; blur: number; color: string };
}

/**
 * Build a CSS filter string from specs — hardware-accelerated by browser.
 * Use for interactive preview; bake to pixels only for export.
 */
export function buildCssFilterString(spec: CssFilterSpec): string {
  const parts: string[] = [];
  if (spec.brightness !== undefined && spec.brightness !== 100) parts.push(`brightness(${spec.brightness}%)`);
  if (spec.contrast !== undefined && spec.contrast !== 100) parts.push(`contrast(${spec.contrast}%)`);
  if (spec.saturation !== undefined && spec.saturation !== 100) parts.push(`saturate(${spec.saturation}%)`);
  if (spec.hueRotate) parts.push(`hue-rotate(${spec.hueRotate}deg)`);
  if (spec.blur) parts.push(`blur(${spec.blur}px)`);
  if (spec.sepia) parts.push(`sepia(${spec.sepia}%)`);
  if (spec.grayscale) parts.push(`grayscale(${spec.grayscale}%)`);
  if (spec.invert) parts.push(`invert(${spec.invert}%)`);
  if (spec.dropShadow) {
    const s = spec.dropShadow;
    parts.push(`drop-shadow(${s.x}px ${s.y}px ${s.blur}px ${s.color})`);
  }
  return parts.length > 0 ? parts.join(" ") : "none";
}

/**
 * Apply CSS filter to a canvas context (GPU-accelerated in modern browsers).
 * Returns a new canvas with filter applied.
 * Prefer this for interactive preview over pixel-level filter loops.
 */
export function applyCssFilterToCanvas(
  source: HTMLCanvasElement,
  spec: CssFilterSpec,
): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext("2d")!;
  ctx.filter = buildCssFilterString(spec);
  ctx.drawImage(source, 0, 0);
  ctx.filter = "none";
  return out;
}

/**
 * Check if the browser supports a given CSS filter (feature detection).
 */
export function supportsCssFilter(filterValue: string): boolean {
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    const original = ctx.filter;
    ctx.filter = filterValue;
    const supported = ctx.filter !== original && ctx.filter !== "none";
    ctx.filter = "none";
    return supported;
  } catch {
    return false;
  }
}

/* ================================================================== *
 *  ITEM 4: Texture LOD Streaming                                       *
 * ================================================================== */

export interface TextureLod {
  /** Full resolution canvas/image */
  level0: HTMLCanvasElement | ImageBitmap;
  /** 1/2 resolution */
  level1: HTMLCanvasElement;
  /** 1/4 resolution */
  level2: HTMLCanvasElement;
  /** 1/8 resolution */
  level3: HTMLCanvasElement;
  sourceWidth: number;
  sourceHeight: number;
}

/**
 * Generate a mipmap pyramid (LOD levels) for a texture.
 * Each level is 1/2 the resolution of the previous.
 * Used to render at the appropriate detail level for current zoom.
 */
export function generateTextureLod(
  source: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
): TextureLod {
  const w = "naturalWidth" in source ? source.naturalWidth : source.width;
  const h = "naturalHeight" in source ? source.naturalHeight : source.height;

  const level0 = toCanvas(source, w, h);
  const level1 = downscale(level0, Math.ceil(w / 2), Math.ceil(h / 2));
  const level2 = downscale(level1, Math.ceil(w / 4), Math.ceil(h / 4));
  const level3 = downscale(level2, Math.ceil(w / 8), Math.ceil(h / 8));

  return { level0, level1, level2, level3, sourceWidth: w, sourceHeight: h };
}

function toCanvas(
  source: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  w: number, h: number,
): HTMLCanvasElement {
  if (source instanceof HTMLCanvasElement) return source;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source as CanvasImageSource, 0, 0, w, h);
  return canvas;
}

function downscale(
  source: HTMLCanvasElement,
  w: number, h: number,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, w, h);
  return canvas;
}

/**
 * Select the appropriate LOD level based on current display scale.
 * @param displayScale - Ratio of display size to source size (e.g., 0.25 = showing at quarter resolution)
 */
export function selectLodLevel(lod: TextureLod, displayScale: number): HTMLCanvasElement | ImageBitmap {
  if (displayScale >= 0.5) return lod.level0;
  if (displayScale >= 0.25) return lod.level1;
  if (displayScale >= 0.125) return lod.level2;
  return lod.level3;
}

/**
 * Estimate memory savings from LOD usage.
 * Example: 4096×4096 image at thumbnail shows 256×256 → saves 99%.
 */
export function estimateLodSavings(lod: TextureLod, displayScale: number): {
  fullBytes: number;
  lodBytes: number;
  savingsPercent: number;
} {
  const fullBytes = lod.sourceWidth * lod.sourceHeight * 4;
  let lodBytes = fullBytes;
  if (displayScale < 0.5) lodBytes = fullBytes / 4;
  if (displayScale < 0.25) lodBytes = fullBytes / 16;
  if (displayScale < 0.125) lodBytes = fullBytes / 64;
  return {
    fullBytes,
    lodBytes,
    savingsPercent: ((fullBytes - lodBytes) / fullBytes) * 100,
  };
}

/* ================================================================== *
 *  ITEM 5: Multi-Resolution Image Pyramid (Storage Tiers)             *
 * ================================================================== */

export interface ImagePyramid {
  /** Thumbnail for card/grid views (200px max) */
  thumbnail: Blob;
  /** Small card view (400px max) */
  card: Blob;
  /** Full PDP preview (1200px max) */
  preview: Blob;
  /** Original full-resolution upload */
  full: Blob;
  /** Resolution metadata */
  dimensions: {
    thumbnail: { w: number; h: number };
    card: { w: number; h: number };
    preview: { w: number; h: number };
    full: { w: number; h: number };
  };
}

/**
 * Build a 4-tier image pyramid for storage.
 * Each tier is generated at server-friendly dimensions for different view contexts.
 */
export async function buildImagePyramid(
  sourceBlob: Blob,
  quality: number = 0.88,
): Promise<ImagePyramid> {
  const bmp = await createImageBitmap(sourceBlob);
  const srcW = bmp.width;
  const srcH = bmp.height;

  const tiers = [
    { name: "thumbnail", maxDim: 200 },
    { name: "card", maxDim: 400 },
    { name: "preview", maxDim: 1200 },
  ];

  const result: Partial<ImagePyramid> = {
    full: sourceBlob,
    dimensions: {
      full: { w: srcW, h: srcH },
      thumbnail: { w: 0, h: 0 },
      card: { w: 0, h: 0 },
      preview: { w: 0, h: 0 },
    },
  };

  for (const tier of tiers) {
    const scale = tier.maxDim / Math.max(srcW, srcH);
    if (scale >= 1) {
      // Source is already smaller than target — copy as-is
      (result as Record<string, unknown>)[tier.name] = sourceBlob;
      result.dimensions![tier.name as "thumbnail" | "card" | "preview"] = { w: srcW, h: srcH };
      continue;
    }

    const targetW = Math.round(srcW * scale);
    const targetH = Math.round(srcH * scale);

    // Multi-step downscale for quality
    let current: HTMLCanvasElement | ImageBitmap = bmp;
    let curW = srcW, curH = srcH;
    while (curW / 2 > targetW && curH / 2 > targetH) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(curW / 2);
      canvas.height = Math.ceil(curH / 2);
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(current as CanvasImageSource, 0, 0, canvas.width, canvas.height);
      current = canvas;
      curW = canvas.width;
      curH = canvas.height;
    }

    // Final step to exact size
    const final = document.createElement("canvas");
    final.width = targetW;
    final.height = targetH;
    const fctx = final.getContext("2d")!;
    fctx.imageSmoothingEnabled = true;
    fctx.imageSmoothingQuality = "high";
    fctx.drawImage(current as CanvasImageSource, 0, 0, targetW, targetH);

    // Convert to blob (try WebP first, fall back to JPEG)
    const blob = await new Promise<Blob>((resolve, reject) => {
      final.toBlob(
        (b) => b ? resolve(b) : reject(new Error("toBlob failed")),
        "image/webp",
        quality,
      );
    }).catch(() => {
      return new Promise<Blob>((resolve, reject) => {
        final.toBlob(
          (b) => b ? resolve(b) : reject(new Error("toBlob failed")),
          "image/jpeg",
          quality,
        );
      });
    });

    (result as Record<string, unknown>)[tier.name] = blob;
    result.dimensions![tier.name as "thumbnail" | "card" | "preview"] = { w: targetW, h: targetH };
  }

  bmp.close();
  return result as ImagePyramid;
}

/**
 * Select the best pyramid tier for a given display size.
 * Uses 2x device pixel ratio for retina support.
 */
export function selectPyramidTier(
  pyramid: ImagePyramid,
  displayPx: number,
  dpr: number = window.devicePixelRatio || 1,
): { blob: Blob; tier: keyof ImagePyramid["dimensions"] } {
  const needed = displayPx * dpr;

  if (needed <= pyramid.dimensions.thumbnail.w) {
    return { blob: pyramid.thumbnail, tier: "thumbnail" };
  }
  if (needed <= pyramid.dimensions.card.w) {
    return { blob: pyramid.card, tier: "card" };
  }
  if (needed <= pyramid.dimensions.preview.w) {
    return { blob: pyramid.preview, tier: "preview" };
  }
  return { blob: pyramid.full, tier: "full" };
}

/**
 * Estimate total storage used by pyramid (all tiers combined).
 */
export function estimatePyramidSize(pyramid: ImagePyramid): {
  thumbnailKB: number;
  cardKB: number;
  previewKB: number;
  fullKB: number;
  totalKB: number;
} {
  const thumbnailKB = pyramid.thumbnail.size / 1024;
  const cardKB = pyramid.card.size / 1024;
  const previewKB = pyramid.preview.size / 1024;
  const fullKB = pyramid.full.size / 1024;
  return {
    thumbnailKB,
    cardKB,
    previewKB,
    fullKB,
    totalKB: thumbnailKB + cardKB + previewKB + fullKB,
  };
}

/* ================================================================== *
 *  TYPE DECLARATIONS                                                   *
 *  WebGPU types are not universally in lib.dom.d.ts yet                *
 * ================================================================== */

// Minimal WebGPU type stubs for TypeScript (for older TS versions without dom updates)
interface GPU {
  requestAdapter(options?: { powerPreference?: "high-performance" | "low-power" }): Promise<GPUAdapter | null>;
}

interface GPUAdapter {
  requestDevice(): Promise<GPUDevice>;
  info?: { device?: string };
}

interface GPUDevice {
  limits: { maxTextureDimension2D: number };
}
