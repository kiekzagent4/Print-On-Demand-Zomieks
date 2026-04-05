/**
 * POD Mockup Bundle System — TypeScript Types
 *
 * These types define the data model for versioned product templates,
 * structured mockup bundles with technical layers, seller design surfaces,
 * and immutable order snapshots.
 */

/* ------------------------------------------------------------------ */
/*  Enums / Literals                                                   */
/* ------------------------------------------------------------------ */

export type ProductCategory = "tshirt" | "hoodie" | "mug" | "cap" | "totebag";

export type TemplateStatus = "draft" | "published" | "archived";

export type SurfaceKey = "front" | "back" | "left_sleeve" | "right_sleeve" | "hood" | "pocket";

export type BundleAssetType =
  | "source"
  | "alpha_mask"
  | "print_mask"
  | "shadow"
  | "highlight"
  | "displacement"
  | "metadata_json"
  | "preview";

export type ExportStatus = "pending" | "processing" | "completed" | "failed";

/* ------------------------------------------------------------------ */
/*  Geometry primitives                                                */
/* ------------------------------------------------------------------ */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Anchor {
  x: number;
  y: number;
  label?: string;
}

export interface GarmentBounds {
  /** Bounding box of the visible garment on the canvas */
  bounds: Rect;
  /** Margins from canvas edges */
  margins?: { top: number; right: number; bottom: number; left: number };
}

export interface ExportConfig {
  /** Target DPI for print export */
  dpi: number;
  /** Target pixel dimensions for print area */
  printWidth: number;
  printHeight: number;
  /** Format preferences */
  format?: "png" | "tiff";
}

/* ------------------------------------------------------------------ */
/*  Product Templates (extended)                                       */
/* ------------------------------------------------------------------ */

export interface ProductTemplate {
  id: string;
  name: string;
  slug?: string;
  category: ProductCategory;
  description?: string;
  status: TemplateStatus;
  base_price_zar?: number;
  canvas_width: number;
  canvas_height: number;
  current_version: number;
  published_at?: string;
  created_at: string;
  updated_at?: string;
}

/* ------------------------------------------------------------------ */
/*  Template Versions (immutable)                                      */
/* ------------------------------------------------------------------ */

export interface TemplateVersion {
  id: string;
  template_id: string;
  version: number;
  status: "published" | "archived";
  snapshot_json: string;
  notes?: string;
  created_by?: string;
  created_at: string;
  published_at: string;
}

/** The parsed contents of snapshot_json */
export interface TemplateVersionSnapshot {
  template: {
    id: string;
    name: string;
    category: ProductCategory;
    canvas_width: number;
    canvas_height: number;
  };
  surfaces: ProductSurface[];
  colors: Array<{ id: string; color_name: string; hex_code: string }>;
  sizes: Array<{ id: string; size_code: string; display_name: string; sort_order: number }>;
  bundles: BundleAsset[];
  /** Timestamp when this snapshot was created */
  snapshotted_at: string;
}

/* ------------------------------------------------------------------ */
/*  Product Surfaces                                                   */
/* ------------------------------------------------------------------ */

export interface ProductSurface {
  id: string;
  template_id: string;
  template_version_id?: string;
  surface_key: SurfaceKey;
  display_name: string;
  canvas_width: number;
  canvas_height: number;
  garment_bounds?: GarmentBounds;
  print_area?: Rect;
  safezone?: Rect;
  anchors?: Anchor[];
  export_config?: ExportConfig;
  created_at: string;
}

/* ------------------------------------------------------------------ */
/*  Bundle Assets                                                      */
/* ------------------------------------------------------------------ */

export interface BundleAsset {
  id: string;
  template_id: string;
  surface_id?: string;
  view_name: string;
  asset_type: BundleAssetType;
  /** 'base' for non-color-specific assets, 'color:{colorId}' for color overrides */
  variant_scope: string;
  color_id?: string;
  color_hex?: string;
  r2_key: string;
  public_url?: string;
  mime_type: string;
  width?: number;
  height?: number;
  file_size?: number;
  bundle_version: number;
  generation_job_id?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

/* ------------------------------------------------------------------ */
/*  Bundle Generation Jobs                                             */
/* ------------------------------------------------------------------ */

export type GenerationJobStatus = "pending" | "processing" | "completed" | "failed" | "cancelled";

export interface BundleGenerationJob {
  id: string;
  template_id: string;
  view_name: string;
  source_r2_key: string;
  status: GenerationJobStatus;
  progress: number;
  derived_assets?: Record<string, string>; // asset_type → r2_key
  error_message?: string;
  created_by?: string;
  created_at: string;
  completed_at?: string;
}

/* ------------------------------------------------------------------ */
/*  Bundle Manifest (runtime consumption)                              */
/* ------------------------------------------------------------------ */

/** Served to clients for rendering — describes all available layers */
export interface BundleManifest {
  templateId: string;
  version: number;
  canvasWidth: number;
  canvasHeight: number;
  views: Record<string, ViewLayers>;
  colors: Array<{ id: string; hex: string; name: string }>;
  safezones: Record<string, Rect>;
  printAreas: Record<string, Rect>;
}

/** Layer URLs for a single view (front/back) */
export interface ViewLayers {
  source: string;
  printMask?: string;
  alphaMask?: string;
  shadow?: string;
  highlight?: string;
  displacement?: string;
  /** Per-color source overrides */
  colorVariants?: Record<string, { source: string }>;
}

/* ------------------------------------------------------------------ */
/*  Bundle Completeness                                                */
/* ------------------------------------------------------------------ */

export interface BundleCompleteness {
  templateId: string;
  views: Record<string, ViewCompleteness>;
  isPublishReady: boolean;
  missingRequired: string[];
  missingOptional: string[];
}

export interface ViewCompleteness {
  viewName: string;
  hasSource: boolean;
  hasPrintMask: boolean;
  hasAlphaMask: boolean;
  hasShadow: boolean;
  hasHighlight: boolean;
  hasDisplacement: boolean;
  isComplete: boolean;
}

/* ------------------------------------------------------------------ */
/*  Seller Designs                                                     */
/* ------------------------------------------------------------------ */

export interface SellerDesign {
  id: string;
  seller_id: string;
  product_id?: string;
  template_id?: string;
  template_version_id?: string;
  design_json?: string;
  preview_front_url?: string;
  preview_back_url?: string;
  status: "draft" | "published" | "archived";
  created_at: string;
  updated_at: string;
}

export interface SellerDesignSurface {
  id: string;
  seller_design_id: string;
  surface_id?: string;
  surface_key: SurfaceKey;
  design_surface_json?: string;
  export_snapshot_json?: string;
  created_at: string;
  updated_at: string;
}

/* ------------------------------------------------------------------ */
/*  Order Template Snapshots (immutable)                               */
/* ------------------------------------------------------------------ */

export interface OrderTemplateSnapshot {
  id: string;
  order_id: string;
  seller_design_id?: string;
  template_id?: string;
  template_version_id?: string;
  variant_color?: string;
  variant_size?: string;
  surface_snapshot_json?: string;
  geometry_snapshot_json?: string;
  asset_refs_json?: string;
  preview_refs_json?: string;
  print_file_front_r2_key?: string;
  print_file_back_r2_key?: string;
  print_export_zip_url?: string;
  export_status: ExportStatus;
  created_at: string;
}

/* ------------------------------------------------------------------ */
/*  Helper: parse/serialize geometry fields                            */
/* ------------------------------------------------------------------ */

export function parseRect(json: string | null | undefined): Rect | undefined {
  if (!json) return undefined;
  try {
    const parsed = JSON.parse(json);
    if (typeof parsed.x === "number" && typeof parsed.y === "number" &&
        typeof parsed.width === "number" && typeof parsed.height === "number") {
      return parsed as Rect;
    }
  } catch { /* ignore */ }
  return undefined;
}

export function serializeRect(rect: Rect): string {
  return JSON.stringify({ x: rect.x, y: rect.y, width: rect.width, height: rect.height });
}

export function parseGarmentBounds(json: string | null | undefined): GarmentBounds | undefined {
  if (!json) return undefined;
  try { return JSON.parse(json) as GarmentBounds; } catch { return undefined; }
}

export function parseExportConfig(json: string | null | undefined): ExportConfig | undefined {
  if (!json) return undefined;
  try { return JSON.parse(json) as ExportConfig; } catch { return undefined; }
}

export function parseAnchors(json: string | null | undefined): Anchor[] | undefined {
  if (!json) return undefined;
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed as Anchor[] : undefined;
  } catch { return undefined; }
}

/**
 * Parse a DB row into a ProductSurface with typed geometry fields.
 */
export function parseProductSurfaceRow(row: Record<string, unknown>): ProductSurface {
  return {
    id: String(row.id),
    template_id: String(row.template_id),
    template_version_id: row.template_version_id ? String(row.template_version_id) : undefined,
    surface_key: String(row.surface_key) as SurfaceKey,
    display_name: String(row.display_name || ""),
    canvas_width: Number(row.canvas_width || 500),
    canvas_height: Number(row.canvas_height || 600),
    garment_bounds: parseGarmentBounds(row.garment_bounds_json as string),
    print_area: parseRect(row.print_area_json as string),
    safezone: parseRect(row.safezone_json as string),
    anchors: parseAnchors(row.anchor_json as string),
    export_config: parseExportConfig(row.export_config_json as string),
    created_at: String(row.created_at),
  };
}

/**
 * Build a BundleManifest from template data + bundle assets.
 * Used by admin publish and by runtime manifest endpoints.
 */
export function buildBundleManifest(
  template: Pick<ProductTemplate, "id" | "canvas_width" | "canvas_height" | "current_version">,
  surfaces: ProductSurface[],
  assets: BundleAsset[],
  colors: Array<{ id: string; hex_code: string; color_name: string }>,
  baseUrl: string,
): BundleManifest {
  const views: Record<string, ViewLayers> = {};
  const safezones: Record<string, Rect> = {};
  const printAreas: Record<string, Rect> = {};

  for (const surface of surfaces) {
    const viewAssets = assets.filter((a) => a.view_name === surface.surface_key);
    const findUrl = (type: BundleAssetType, colorId?: string) => {
      const asset = viewAssets.find((a) => a.asset_type === type && (colorId ? a.color_id === colorId : !a.color_id));
      return asset ? `${baseUrl}/${asset.r2_key}` : undefined;
    };

    const sourceUrl = findUrl("source");
    if (sourceUrl) {
      views[surface.surface_key] = {
        source: sourceUrl,
        printMask: findUrl("print_mask"),
        alphaMask: findUrl("alpha_mask"),
        shadow: findUrl("shadow"),
        highlight: findUrl("highlight"),
        displacement: findUrl("displacement"),
      };
    }

    if (surface.safezone) safezones[surface.surface_key] = surface.safezone;
    if (surface.print_area) printAreas[surface.surface_key] = surface.print_area;
  }

  return {
    templateId: template.id,
    version: template.current_version,
    canvasWidth: template.canvas_width,
    canvasHeight: template.canvas_height,
    views,
    colors: colors.map((c) => ({ id: c.id, hex: c.hex_code, name: c.color_name })),
    safezones,
    printAreas,
  };
}
