/* ------------------------------------------------------------------ *
 *  Design object model — native Canvas 2D engine types                *
 * ------------------------------------------------------------------ */

/** Unique object identifier. */
export type ObjectId = string;

/** Generate a short unique id. */
export function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

/* ---- Gradient fill ---------------------------------------------- */

export interface GradientStop {
  offset: number; // 0-1
  color: string;
}

export interface GradientFill {
  type: "linear" | "radial" | "conic";
  stops: GradientStop[];
  /** Angle in degrees (for linear/conic gradients). */
  angle: number;
}

/* ---- Pattern fill ----------------------------------------------- */

export interface PatternFill {
  type: "pattern";
  pattern: "stripes" | "dots" | "chevron" | "crosshatch" | "diagonal";
  foreground: string;
  background: string;
  scale: number; // 0.5 - 3.0
  rotation: number; // degrees
}

/** A fill can be a solid color string, a gradient, or a pattern. */
export type Fill = string | GradientFill | PatternFill;

/** Type guard for gradient fills. */
export function isGradientFill(fill: Fill): fill is GradientFill {
  if (typeof fill !== "object" || fill === null || !("type" in fill)) return false;
  const t = (fill as { type: string }).type;
  return t === "linear" || t === "radial" || t === "conic";
}

/** Type guard for pattern fills. */
export function isPatternFill(fill: Fill): fill is PatternFill {
  return typeof fill === "object" && fill !== null && "type" in fill && (fill as PatternFill).type === "pattern";
}

/* ---- Base object ------------------------------------------------- */

export interface BaseObject {
  id: ObjectId;
  type: "text" | "image" | "shape";
  /** Centre-x in canvas coordinates. */
  x: number;
  /** Centre-y in canvas coordinates. */
  y: number;
  /** Unscaled width. */
  width: number;
  /** Unscaled height. */
  height: number;
  scaleX: number;
  scaleY: number;
  /** Rotation in radians. */
  rotation: number;
  /** Layer ordering index (higher = on top). */
  zIndex: number;
  /** Whether the object is currently visible. */
  visible: boolean;
  /** Lock object from user interaction. */
  locked: boolean;
  /** F12: Lock individual properties. */
  lockPosition?: boolean;
  lockSize?: boolean;
  lockRotation?: boolean;
  /** Object opacity (0-1). Default 1. */
  opacity: number;
  /** Blend mode for compositing. */
  blendMode?: "normal" | "multiply" | "screen" | "overlay" | "darken" | "lighten"
    | "color-dodge" | "color-burn" | "hard-light" | "soft-light"
    | "difference" | "exclusion" | "hue" | "saturation" | "color" | "luminosity";
  /** Group identifier for grouped objects. */
  groupId?: string;
  /** Layer color tag for visual organization. */
  layerColor?: "red" | "blue" | "green" | "yellow" | "purple" | null;
  /** Custom layer name (user-editable). */
  layerName?: string;
  /** Drop shadow (universal — works on text, image, and shape). */
  dropShadow?: { offsetX: number; offsetY: number; blur: number; color: string; opacity?: number } | null;
  /** Inner shadow effect. */
  innerShadow?: { offsetX: number; offsetY: number; blur: number; color: string } | null;
  /** Outer glow effect (large blur + bright color). */
  glowEffect?: { blur: number; color: string; opacity?: number } | null;
  /** C6: Skew/perspective distortion angles (degrees). */
  skewX?: number;
  skewY?: number;
  /** Item 27: Layer mask data URL (grayscale PNG — white=visible, black=hidden). */
  layerMask?: string;
  /** Item 16: Custom rotation pivot offset from center (canvas px). */
  pivotX?: number;
  pivotY?: number;
  /** Symbol/smart object: master ID for linked instances. */
  symbolId?: string;
  /** Whether this object is the symbol master (true) or an instance (false/undefined). */
  isSymbolMaster?: boolean;
}

/* ---- Text warp types -------------------------------------------- */

export type WarpType = "none" | "arc" | "wave" | "flag" | "inflate" | "bridge" | "valley";

/* ---- Text object ------------------------------------------------- */

export interface TextObject extends BaseObject {
  type: "text";
  text: string;
  fontFamily: string;
  fontSize: number;
  fill: string;
  fontWeight: "normal" | "bold";
  fontStyle: "normal" | "italic";
  /** Percentage of fontSize: 0 = normal, positive = wider. */
  letterSpacing: number;
  /** Text shadow. null = none. */
  shadow: { offsetX: number; offsetY: number; blur: number; color: string } | null;
  /** Text outline (stroke). null = none. */
  outline: { width: number; color: string } | null;
  /** Text alignment within bounding box. */
  textAlign: "left" | "center" | "right";
  /** Text decoration (underline / strikethrough). */
  textDecoration?: "none" | "underline" | "strikethrough" | "underline-strikethrough";
  /** Arc radius for curved text. 0 = straight. Positive = curve up, negative = curve down. */
  arcRadius: number;
  /** F5: Text warp effect type. */
  warpType?: WarpType;
  /** F5: Warp intensity 0-100. Default 50. */
  warpIntensity?: number;
  /** F6: Auto-fit mode — scale text to fill bounding box width. */
  autoFit?: boolean;
  /** Line height multiplier (default 1.25). */
  lineHeight?: number;
  /** Text background box. null = none. */
  textBackground?: { color: string; padding: number; borderRadius?: number } | null;
  /** Text transform (visual only — doesn't modify original text). */
  textTransform?: "none" | "uppercase" | "lowercase" | "capitalize";
  /** List type for bullet/numbered lists. */
  listType?: "none" | "bullet" | "numbered";
  /** Text path type for text-on-path rendering. */
  pathType?: "none" | "circle" | "wave" | "custom";
  /** Wave path amplitude (pixels). */
  pathAmplitude?: number;
  /** Wave path frequency (cycles across text width). */
  pathFrequency?: number;
  /** Custom SVG path string for pathType: "custom". */
  customPath?: string;
  /** C7: Variable font settings string (e.g. "'wght' 700, 'wdth' 120"). */
  fontVariationSettings?: string;
  /** Item 11: Drop cap scale multiplier (0=off, 2-4). */
  dropCapScale?: number;
  /** Item 13: Number of text columns (1=normal, 2-3). */
  columns?: number;
  /** Item 13: Gutter width between columns in px. */
  columnGap?: number;
  /** Item 14: Gradient stroke on text (overrides outline color). */
  strokeGradient?: { type: "linear" | "radial"; stops: Array<{ offset: number; color: string }>; angle: number } | null;
  /** Item 6: Paragraph text frame — when set, text wraps within this width. */
  frameWidth?: number;
  /** Item 6: Paragraph text frame height (overflow detection). */
  frameHeight?: number;
  /** Item 6: Is text overflowing the frame? (computed, not stored). */
  isOverflowing?: boolean;
  /** Item 8: Rich text runs — character-level formatting. */
  richTextRuns?: Array<{ start: number; end: number; bold?: boolean; italic?: boolean; color?: string; fontSize?: number }>;
}

/* ---- Image filters ----------------------------------------------- */

export interface ImageFilters {
  brightness: number;  // 0-200, default 100
  contrast: number;    // 0-200, default 100
  saturation: number;  // 0-200, default 100
  blur: number;        // 0-20, default 0
  hueRotate: number;   // 0-360, default 0
  /** Pixelate: block size in px (0=off, 4-32). */
  pixelate: number;
  /** Posterize: number of color levels per channel (0=off, 2-16). */
  posterize: number;
  /** Invert colors (true/false). */
  invert: boolean;
  /** Noise/grain amount (0=off, 1-100). */
  noise: number;
  /** Emboss intensity (0=off, 0.1-2.0). */
  emboss: number;
}

/* ---- Image object ------------------------------------------------ */

export interface ImageObject extends BaseObject {
  type: "image";
  /** The original image source URL or blob URL. */
  src: string;
  /** Pre-decoded bitmap for fast rendering. */
  bitmap: ImageBitmap | null;
  /** HTMLImageElement fallback. */
  imageElement: HTMLImageElement | null;
  /** Original natural dimensions (before any scaling). */
  naturalWidth: number;
  naturalHeight: number;
  /** F8: Image filters (non-destructive). */
  filters?: ImageFilters;
  /** Crop region (relative to natural dimensions, 0-1 range). null = full image. */
  cropRect?: { x: number; y: number; width: number; height: number } | null;
  /** Image border stroke color. Empty string = no stroke. */
  stroke?: string;
  /** Image border stroke width in pixels. */
  strokeWidth?: number;
  /** Clipping mask: ID of a ShapeObject to clip this image to. */
  clipMaskId?: string;
}

/* ---- Shape object ------------------------------------------------ */

export type ShapeType =
  | "rectangle"
  | "circle"
  | "triangle"
  | "star"
  | "line"
  | "arrow"
  | "badge"
  | "diamond"
  | "hexagon"
  | "heart"
  | "pentagon"
  | "octagon"
  | "cross"
  | "crescent"
  | "lightning"
  | "cloud"
  | "speech-bubble"
  | "ribbon"
  | "burst"
  | "spiral"
  | "freehand";

export interface ShapeObject extends BaseObject {
  type: "shape";
  shapeType: ShapeType;
  /** Fill color or gradient. */
  fill: Fill;
  /** Stroke color. Empty string = no stroke. */
  stroke: string;
  /** Stroke width in pixels. */
  strokeWidth: number;
  /** Stroke dash pattern. */
  strokeDash?: "solid" | "dashed" | "dotted";
  /** Corner radius for rectangles. 0 = sharp corners. */
  cornerRadius: number;
  /** Number of points for star shapes. Default 5. */
  points: number;
  /** Arrow head style for arrow/line shapes. */
  arrowHead: "none" | "start" | "end" | "both";
  /** Drop shadow for shapes. null = none. */
  shadow?: { offsetX: number; offsetY: number; blur: number; color: string } | null;
  /** SVG path data (d attribute) for clipart shapes. viewBox 0 0 100 100. */
  svgPath?: string;
  /** Items 1-4: Editable bezier path nodes (when shape is converted to curves). */
  pathNodes?: Array<{
    /** Node position (shape-local coords) */
    x: number; y: number;
    /** Control point 1 (incoming curve handle) */
    cp1x?: number; cp1y?: number;
    /** Control point 2 (outgoing curve handle) */
    cp2x?: number; cp2y?: number;
    /** Node type: smooth (handles linked), cusp (independent), symmetric (equal opposite) */
    nodeType?: "smooth" | "cusp" | "symmetric";
  }>;
  /** Whether the path is closed (last node connects to first). */
  pathClosed?: boolean;
}

/* ---- Union ------------------------------------------------------- */

export type DesignObject = TextObject | ImageObject | ShapeObject;

/* ---- Selection & interaction ------------------------------------- */

/** Which handle of a selected object the pointer is on. */
export type HandleType =
  | "tl" | "tr" | "bl" | "br"   // corner resize
  | "mt" | "mb" | "ml" | "mr"   // edge resize (mid-top, mid-bottom, mid-left, mid-right)
  | "rotate"                     // rotation handle
  | "body"                       // drag the object
  | null;                        // not on any handle

export interface SelectionState {
  objectId: ObjectId | null;
  handle: HandleType;
}

/* ---- Snap guide -------------------------------------------------- */

export interface SnapGuide {
  axis: "x" | "y";
  position: number; // canvas coordinate
  /** Optional: distance label info for equal-spacing guides between objects. */
  distanceLabel?: {
    /** Text to display (e.g. "24px"). */
    text: string;
    /** Midpoint x of the distance marker. */
    x: number;
    /** Midpoint y of the distance marker. */
    y: number;
  };
}

/* ---- Serialisable design state ----------------------------------- */

export interface SerializedTextObject {
  type: "text";
  id: string;
  x: number; y: number;
  width: number; height: number;
  scaleX: number; scaleY: number;
  rotation: number; zIndex: number;
  opacity?: number;
  text: string;
  fontFamily: string; fontSize: number;
  fill: string;
  fontWeight: "normal" | "bold";
  fontStyle: "normal" | "italic";
  letterSpacing: number;
  textAlign: "left" | "center" | "right";
  textDecoration?: "none" | "underline" | "strikethrough" | "underline-strikethrough";
  shadow: TextObject["shadow"];
  outline: TextObject["outline"];
  arcRadius: number;
  warpType?: WarpType;
  warpIntensity?: number;
  autoFit?: boolean;
  lineHeight?: number;
  textBackground?: TextObject["textBackground"];
  textTransform?: TextObject["textTransform"];
  pathType?: TextObject["pathType"];
  pathAmplitude?: number;
  pathFrequency?: number;
  customPath?: string;
  groupId?: string;
  visible?: boolean;
  locked?: boolean;
  layerColor?: BaseObject["layerColor"];
  layerName?: string;
  dropShadow?: BaseObject["dropShadow"];
  symbolId?: string;
  isSymbolMaster?: boolean;
}

export interface SerializedImageObject {
  type: "image";
  id: string;
  x: number; y: number;
  width: number; height: number;
  scaleX: number; scaleY: number;
  rotation: number; zIndex: number;
  opacity?: number;
  src: string;
  naturalWidth: number; naturalHeight: number;
  filters?: ImageFilters;
  cropRect?: ImageObject["cropRect"];
  groupId?: string;
  visible?: boolean;
  locked?: boolean;
  layerColor?: BaseObject["layerColor"];
  layerName?: string;
  dropShadow?: BaseObject["dropShadow"];
  symbolId?: string;
  isSymbolMaster?: boolean;
}

export interface SerializedShapeObject {
  type: "shape";
  id: string;
  x: number; y: number;
  width: number; height: number;
  scaleX: number; scaleY: number;
  rotation: number; zIndex: number;
  opacity?: number;
  blendMode?: BaseObject["blendMode"];
  shapeType: ShapeType;
  fill: Fill;
  stroke: string;
  strokeWidth: number;
  strokeDash?: "solid" | "dashed" | "dotted";
  cornerRadius: number;
  points: number;
  arrowHead: "none" | "start" | "end" | "both";
  shadow?: { offsetX: number; offsetY: number; blur: number; color: string } | null;
  svgPath?: string;
  groupId?: string;
  visible?: boolean;
  locked?: boolean;
  layerColor?: BaseObject["layerColor"];
  layerName?: string;
  dropShadow?: BaseObject["dropShadow"];
  symbolId?: string;
  isSymbolMaster?: boolean;
}

export type SerializedObject = SerializedTextObject | SerializedImageObject | SerializedShapeObject;

export interface DesignComment {
  id: string;
  x: number;
  y: number;
  text: string;
  author: string;
  timestamp: string;
  resolved: boolean;
}

export interface RulerGuide {
  axis: "x" | "y";
  position: number;
}

export interface DesignState {
  objects: SerializedObject[];
  objects_back?: SerializedObject[];
  tshirtColor: string;
  sellableColors: string[];
  previewColor: string;
  comments?: DesignComment[];
  guides?: RulerGuide[];
}

/** Full export payload with front/back print areas and HD mockup previews. */
export interface DesignExportPayload {
  /** Front print area (A4 300 DPI, only safezone content). */
  frontPrintArea: Blob;
  /** Back print area (A4 300 DPI, only safezone content). Null if back has no objects. */
  backPrintArea: Blob | null;
  /** HD mockup of front (full t-shirt with design, no safezone overlay). */
  frontMockup: Blob;
  /** HD mockup of back (full t-shirt with design, no safezone overlay). Null if back has no objects. */
  backMockup: Blob | null;
  /** The full design state for persistence. */
  state: DesignState;
}

/* ---- Legacy compat re-exports ------------------------------------ */

export type DesignElement = { type: "text" | "image" | "shape"; id: string };
export type TextElement = DesignElement & { type: "text" };
export type ImageElement = DesignElement & { type: "image" };
