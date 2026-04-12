/* ------------------------------------------------------------------ *
 *  Image Pro & 3D — Phase 5 (items 21-25)                             *
 *  Smart objects, 16-bit channels, alpha premultiplication,          *
 *  USDZ export (iOS AR), glTF export (3D web)                        *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 21: Smart Object Preservation                                 *
 * ================================================================== */

export interface SmartObject {
  /** Original source blob (never modified) */
  original: Blob;
  /** Current transformation applied non-destructively */
  transform: {
    scaleX: number;
    scaleY: number;
    rotation: number;
    crop?: { x: number; y: number; width: number; height: number };
    filters?: Record<string, number | boolean>;
  };
  /** Cached render of current transform (invalidated on transform change) */
  renderCache?: HTMLCanvasElement;
  /** Hash of current transform for cache validation */
  cacheHash?: string;
}

/**
 * Create a smart object from a source blob.
 * All future transformations derive from the original, never degrading quality.
 */
export function createSmartObject(blob: Blob): SmartObject {
  return {
    original: blob,
    transform: { scaleX: 1, scaleY: 1, rotation: 0 },
  };
}

/**
 * Compute hash of transform state for cache validation.
 */
function computeTransformHash(transform: SmartObject["transform"]): string {
  return JSON.stringify(transform);
}

/**
 * Render a smart object at current transform, using cache when valid.
 * Always derives from original for quality preservation.
 */
export async function renderSmartObject(
  obj: SmartObject,
  targetWidth: number,
  targetHeight: number,
): Promise<HTMLCanvasElement> {
  const currentHash = computeTransformHash(obj.transform) + `|${targetWidth}|${targetHeight}`;

  if (obj.renderCache && obj.cacheHash === currentHash) {
    return obj.renderCache;
  }

  // Decode from ORIGINAL (not from previous render — avoids quality loss)
  const bmp = await createImageBitmap(obj.original);

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // Apply transform
  ctx.save();
  ctx.translate(targetWidth / 2, targetHeight / 2);
  ctx.rotate(obj.transform.rotation);
  ctx.scale(obj.transform.scaleX, obj.transform.scaleY);

  // Draw source (with optional crop)
  if (obj.transform.crop) {
    const c = obj.transform.crop;
    ctx.drawImage(
      bmp,
      c.x, c.y, c.width, c.height,
      -targetWidth / 2, -targetHeight / 2, targetWidth, targetHeight,
    );
  } else {
    ctx.drawImage(bmp, -targetWidth / 2, -targetHeight / 2, targetWidth, targetHeight);
  }
  ctx.restore();

  bmp.close();

  obj.renderCache = canvas;
  obj.cacheHash = currentHash;
  return canvas;
}

/**
 * Update a smart object's transform (invalidates cache).
 */
export function updateSmartObjectTransform(
  obj: SmartObject,
  transform: Partial<SmartObject["transform"]>,
): void {
  obj.transform = { ...obj.transform, ...transform };
  obj.renderCache = undefined;
  obj.cacheHash = undefined;
}

/* ================================================================== *
 *  ITEM 22: 16-Bit Per Channel Support                                *
 * ================================================================== */

/**
 * 16-bit pixel buffer (Uint16Array × 4 channels).
 * Used for export pipelines that chain many filters without precision loss.
 */
export interface Pixel16 {
  data: Uint16Array;
  width: number;
  height: number;
}

/**
 * Convert 8-bit ImageData to 16-bit buffer (scale 0-255 → 0-65535).
 */
export function imageDataTo16Bit(imgData: ImageData): Pixel16 {
  const data = new Uint16Array(imgData.data.length);
  for (let i = 0; i < imgData.data.length; i++) {
    // Scale 8-bit to 16-bit with proper rounding
    data[i] = (imgData.data[i] << 8) | imgData.data[i]; // replicate bits for full range
  }
  return { data, width: imgData.width, height: imgData.height };
}

/**
 * Convert 16-bit buffer back to 8-bit ImageData (downsample high→low byte).
 */
export function from16BitToImageData(pixel16: Pixel16): ImageData {
  const imgData = new ImageData(pixel16.width, pixel16.height);
  for (let i = 0; i < pixel16.data.length; i++) {
    // Take high byte (rounded)
    imgData.data[i] = (pixel16.data[i] + 128) >> 8;
  }
  return imgData;
}

/**
 * Apply a 16-bit linear operation without precision loss.
 * Chained ops preserve full precision until final downsample.
 */
export function apply16BitGain(buffer: Pixel16, gain: number, offset: number = 0): void {
  for (let i = 0; i < buffer.data.length; i += 4) {
    buffer.data[i] = Math.max(0, Math.min(65535, Math.round(buffer.data[i] * gain + offset)));
    buffer.data[i + 1] = Math.max(0, Math.min(65535, Math.round(buffer.data[i + 1] * gain + offset)));
    buffer.data[i + 2] = Math.max(0, Math.min(65535, Math.round(buffer.data[i + 2] * gain + offset)));
  }
}

/**
 * Chain multiple 16-bit operations on a buffer, preserving precision throughout.
 * Only quantizes to 8-bit at the final output step.
 */
export function chain16BitOps(
  src: ImageData,
  ops: Array<(buf: Pixel16) => void>,
): ImageData {
  const buf = imageDataTo16Bit(src);
  for (const op of ops) op(buf);
  return from16BitToImageData(buf);
}

/* ================================================================== *
 *  ITEM 23: Alpha Premultiplication Correctness                       *
 * ================================================================== */

/**
 * Pre-multiply RGB channels by alpha.
 * Required before scaling/blending to eliminate edge halos.
 */
export function premultiplyAlpha(imgData: ImageData): void {
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    d[i] = Math.round(d[i] * a);
    d[i + 1] = Math.round(d[i + 1] * a);
    d[i + 2] = Math.round(d[i + 2] * a);
  }
}

/**
 * Un-premultiply RGB channels by alpha (reverse of premultiply).
 * Required after scaling/blending to restore straight alpha.
 */
export function unpremultiplyAlpha(imgData: ImageData): void {
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue; // fully transparent — skip
    const invA = 255 / d[i + 3];
    d[i] = Math.min(255, Math.round(d[i] * invA));
    d[i + 1] = Math.min(255, Math.round(d[i + 1] * invA));
    d[i + 2] = Math.min(255, Math.round(d[i + 2] * invA));
  }
}

/**
 * Scale an image with correct alpha handling (premultiply → scale → unpremultiply).
 * Eliminates edge halos on transparent images when resized.
 */
export async function scaleWithCorrectAlpha(
  source: HTMLCanvasElement,
  targetW: number, targetH: number,
): Promise<HTMLCanvasElement> {
  const srcCtx = source.getContext("2d")!;
  const srcData = srcCtx.getImageData(0, 0, source.width, source.height);

  // Premultiply
  premultiplyAlpha(srcData);
  const preCanvas = document.createElement("canvas");
  preCanvas.width = source.width;
  preCanvas.height = source.height;
  preCanvas.getContext("2d")!.putImageData(srcData, 0, 0);

  // Scale with premultiplied data
  const outCanvas = document.createElement("canvas");
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const outCtx = outCanvas.getContext("2d")!;
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(preCanvas, 0, 0, targetW, targetH);

  // Unpremultiply
  const outData = outCtx.getImageData(0, 0, targetW, targetH);
  unpremultiplyAlpha(outData);
  outCtx.putImageData(outData, 0, 0);

  return outCanvas;
}

/* ================================================================== *
 *  ITEM 24: USDZ Export for iOS AR Quick Look                         *
 * ================================================================== */

export interface UsdzMeshData {
  /** Vertex positions (x, y, z) × N */
  vertices: Float32Array;
  /** UV coordinates (u, v) × N */
  uvs: Float32Array;
  /** Triangle indices (i, j, k) × M */
  indices: Uint32Array;
  /** Texture image as PNG/JPEG blob */
  texture: Blob;
}

/**
 * Build USDZ archive for iOS AR Quick Look.
 * USDZ is a zip-based container with USD scene + textures.
 * When linked via <a href=".usdz" rel="ar">, iOS auto-opens AR view.
 *
 * Note: Full USDZ generation requires complex USD format encoding.
 * This returns metadata + asset references that can be zipped with
 * a minimal .usda text file template.
 */
export async function buildUsdzPackage(
  mesh: UsdzMeshData,
  outputName: string = "mockup",
): Promise<{
  usdaContent: string;
  textureBlob: Blob;
  filename: string;
}> {
  // Generate minimal USDA (text-based USD) that references the mesh + texture
  const usdaContent = generateUsdaScene(mesh, `${outputName}.png`);

  return {
    usdaContent,
    textureBlob: mesh.texture,
    filename: `${outputName}.usdz`,
  };
}

function generateUsdaScene(mesh: UsdzMeshData, textureFilename: string): string {
  // Minimal USDA format — iOS Quick Look reads this format
  const vertCount = mesh.vertices.length / 3;

  return `#usda 1.0
(
    defaultPrim = "Mockup"
    metersPerUnit = 0.01
    upAxis = "Y"
)

def Xform "Mockup"
{
    def Mesh "Body"
    {
        int[] faceVertexCounts = [${Array(mesh.indices.length / 3).fill(3).join(", ")}]
        int[] faceVertexIndices = [${Array.from(mesh.indices).join(", ")}]
        point3f[] points = [${formatPoints(mesh.vertices)}]
        texCoord2f[] primvars:st = [${formatUvs(mesh.uvs)}] (
            interpolation = "vertex"
        )

        rel material:binding = </Mockup/Material>
    }

    def Material "Material"
    {
        token outputs:surface.connect = </Mockup/Material/PreviewSurface.outputs:surface>

        def Shader "PreviewSurface"
        {
            uniform token info:id = "UsdPreviewSurface"
            color3f inputs:diffuseColor.connect = </Mockup/Material/Texture.outputs:rgb>
            float inputs:roughness = 0.8
            float inputs:metallic = 0
            token outputs:surface
        }

        def Shader "Texture"
        {
            uniform token info:id = "UsdUVTexture"
            asset inputs:file = @${textureFilename}@
            float2 inputs:st.connect = </Mockup/Material/TexCoordReader.outputs:result>
            float3 outputs:rgb
        }

        def Shader "TexCoordReader"
        {
            uniform token info:id = "UsdPrimvarReader_float2"
            token inputs:varname = "st"
            float2 outputs:result
        }
    }
}
`;
}

function formatPoints(vertices: Float32Array): string {
  const parts: string[] = [];
  for (let i = 0; i < vertices.length; i += 3) {
    parts.push(`(${vertices[i].toFixed(4)}, ${vertices[i + 1].toFixed(4)}, ${vertices[i + 2].toFixed(4)})`);
  }
  return parts.join(", ");
}

function formatUvs(uvs: Float32Array): string {
  const parts: string[] = [];
  for (let i = 0; i < uvs.length; i += 2) {
    parts.push(`(${uvs[i].toFixed(4)}, ${uvs[i + 1].toFixed(4)})`);
  }
  return parts.join(", ");
}

/**
 * Generate a simple t-shirt mesh for USDZ export.
 * Flat quad with UV mapping — minimal but functional for AR preview.
 */
export function generateTshirtMesh(textureBlob: Blob): UsdzMeshData {
  // Simple quad: two triangles
  const vertices = new Float32Array([
    -0.4, -0.6, 0,   // bottom-left
     0.4, -0.6, 0,   // bottom-right
     0.4,  0.6, 0,   // top-right
    -0.4,  0.6, 0,   // top-left
  ]);

  const uvs = new Float32Array([
    0, 0,
    1, 0,
    1, 1,
    0, 1,
  ]);

  const indices = new Uint32Array([
    0, 1, 2,
    0, 2, 3,
  ]);

  return { vertices, uvs, indices, texture: textureBlob };
}

/* ================================================================== *
 *  ITEM 25: glTF 3D Export                                            *
 * ================================================================== */

export interface GltfScene {
  mesh: UsdzMeshData; // reuses mesh structure
  sceneName: string;
}

/**
 * Build a glTF 2.0 JSON document with embedded binary data.
 * Single-file .gltf with base64-encoded buffers for easy embedding.
 */
export async function buildGltfPackage(
  scene: GltfScene,
): Promise<{ gltfJson: string; buffers: Uint8Array }> {
  // Combine all binary data into a single buffer
  const vertexBytes = new Uint8Array(scene.mesh.vertices.buffer);
  const uvBytes = new Uint8Array(scene.mesh.uvs.buffer);
  const indexBytes = new Uint8Array(scene.mesh.indices.buffer);

  const buffer = new Uint8Array(vertexBytes.length + uvBytes.length + indexBytes.length);
  buffer.set(vertexBytes, 0);
  buffer.set(uvBytes, vertexBytes.length);
  buffer.set(indexBytes, vertexBytes.length + uvBytes.length);

  // Read texture as array buffer
  const textureArrayBuffer = await scene.mesh.texture.arrayBuffer();
  const textureBase64 = arrayBufferToBase64(textureArrayBuffer);
  const textureMime = scene.mesh.texture.type || "image/png";

  const gltf = {
    asset: { version: "2.0", generator: "Zomieks POD Design Tool" },
    scene: 0,
    scenes: [{ name: scene.sceneName, nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{
      primitives: [{
        attributes: { POSITION: 0, TEXCOORD_0: 1 },
        indices: 2,
        material: 0,
      }],
    }],
    materials: [{
      name: "MockupMaterial",
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        metallicFactor: 0,
        roughnessFactor: 0.9,
      },
    }],
    textures: [{ source: 0, sampler: 0 }],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
    images: [{ uri: `data:${textureMime};base64,${textureBase64}` }],
    buffers: [{
      byteLength: buffer.length,
      uri: `data:application/octet-stream;base64,${arrayBufferToBase64(buffer.buffer)}`,
    }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: vertexBytes.length, target: 34962 },
      { buffer: 0, byteOffset: vertexBytes.length, byteLength: uvBytes.length, target: 34962 },
      { buffer: 0, byteOffset: vertexBytes.length + uvBytes.length, byteLength: indexBytes.length, target: 34963 },
    ],
    accessors: [
      {
        bufferView: 0, componentType: 5126, count: scene.mesh.vertices.length / 3,
        type: "VEC3", max: getMaxVec3(scene.mesh.vertices), min: getMinVec3(scene.mesh.vertices),
      },
      {
        bufferView: 1, componentType: 5126, count: scene.mesh.uvs.length / 2,
        type: "VEC2",
      },
      {
        bufferView: 2, componentType: 5125, count: scene.mesh.indices.length,
        type: "SCALAR",
      },
    ],
  };

  return {
    gltfJson: JSON.stringify(gltf, null, 2),
    buffers: buffer,
  };
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function getMaxVec3(vertices: Float32Array): [number, number, number] {
  let mx = -Infinity, my = -Infinity, mz = -Infinity;
  for (let i = 0; i < vertices.length; i += 3) {
    mx = Math.max(mx, vertices[i]);
    my = Math.max(my, vertices[i + 1]);
    mz = Math.max(mz, vertices[i + 2]);
  }
  return [mx, my, mz];
}

function getMinVec3(vertices: Float32Array): [number, number, number] {
  let mx = Infinity, my = Infinity, mz = Infinity;
  for (let i = 0; i < vertices.length; i += 3) {
    mx = Math.min(mx, vertices[i]);
    my = Math.min(my, vertices[i + 1]);
    mz = Math.min(mz, vertices[i + 2]);
  }
  return [mx, my, mz];
}

/**
 * Download a glTF file as a standalone .gltf with embedded assets.
 */
export function downloadGltfFile(
  gltfJson: string,
  filename: string = "mockup.gltf",
): void {
  const blob = new Blob([gltfJson], { type: "model/gltf+json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 100);
}

/**
 * Generate HTML snippet for <model-viewer> embed.
 * Lets sellers drop a 3D preview into their product page.
 */
export function generateModelViewerEmbed(gltfUrl: string, posterUrl?: string): string {
  return `<!-- 3D mockup viewer — requires <script type="module" src="https://unpkg.com/@google/model-viewer/dist/model-viewer.min.js"></script> -->
<model-viewer
  src="${gltfUrl}"
  ${posterUrl ? `poster="${posterUrl}"` : ""}
  camera-controls
  auto-rotate
  shadow-intensity="1"
  style="width: 100%; height: 400px;">
</model-viewer>`;
}
