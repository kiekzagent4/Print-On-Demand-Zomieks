/**
 * Bundle Validation & Production Hardening (P15)
 *
 * Validation checks, status models, and observability for:
 * - Bundle asset completeness
 * - Template publish readiness
 * - Geometry integrity
 * - Export correctness
 */

/* ------------------------------------------------------------------ */
/*  Validation checks                                                  */
/* ------------------------------------------------------------------ */

export interface ValidationIssue {
  severity: "error" | "warning" | "info";
  code: string;
  message: string;
  field?: string;
}

/**
 * Validate a template for publish readiness.
 * Returns a list of issues that block or warn about publishing.
 */
export function validateTemplateForPublish(
  template: { id: string; name: string; canvas_width?: number; canvas_height?: number },
  assets: Array<{ view_name: string; asset_type: string; color_id?: string | null; file_size?: number }>,
  surfaces: Array<{ surface_key: string; safezone_json?: string | null; print_area_json?: string | null }>,
  colors: Array<{ id: string; color_name: string }>,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  // Template basics
  if (!template.name?.trim()) {
    issues.push({ severity: "error", code: "MISSING_NAME", message: "Template name is required.", field: "name" });
  }

  // Canvas dimensions
  const cw = template.canvas_width || 500;
  const ch = template.canvas_height || 600;
  if (cw < 100 || ch < 100) {
    issues.push({ severity: "error", code: "INVALID_CANVAS", message: `Canvas dimensions too small (${cw}×${ch}).`, field: "canvas" });
  }

  // Check for at least one view with a source
  const viewsWithSource = new Set(
    assets.filter((a) => a.asset_type === "source" && !a.color_id).map((a) => a.view_name)
  );
  if (viewsWithSource.size === 0) {
    issues.push({ severity: "error", code: "NO_SOURCE", message: "At least one view must have a source garment image." });
  }

  // Check each view
  for (const viewName of viewsWithSource) {
    const viewAssets = assets.filter((a) => a.view_name === viewName && !a.color_id);
    const types = new Set(viewAssets.map((a) => a.asset_type));

    if (!types.has("print_mask")) {
      issues.push({ severity: "warning", code: "MISSING_PRINT_MASK", message: `${viewName}: No print mask — design placement may be less accurate.`, field: viewName });
    }

    if (!types.has("alpha_mask")) {
      issues.push({ severity: "info", code: "MISSING_ALPHA_MASK", message: `${viewName}: No alpha mask — background removal in previews will use fallback.`, field: viewName });
    }

    // Check file sizes
    const sourceAsset = viewAssets.find((a) => a.asset_type === "source");
    if (sourceAsset && sourceAsset.file_size && sourceAsset.file_size < 10000) {
      issues.push({ severity: "warning", code: "SMALL_SOURCE", message: `${viewName}: Source image is very small (${Math.round((sourceAsset.file_size || 0) / 1024)}KB). Quality may be poor.` });
    }
  }

  // Check geometry
  for (const surface of surfaces) {
    if (surface.safezone_json) {
      try {
        const sz = JSON.parse(surface.safezone_json);
        if (typeof sz.x !== "number" || typeof sz.y !== "number" || typeof sz.width !== "number" || typeof sz.height !== "number") {
          issues.push({ severity: "error", code: "INVALID_SAFEZONE", message: `${surface.surface_key}: Safezone geometry is malformed.` });
        } else if (sz.width <= 0 || sz.height <= 0) {
          issues.push({ severity: "error", code: "ZERO_SAFEZONE", message: `${surface.surface_key}: Safezone has zero or negative dimensions.` });
        } else if (sz.x < 0 || sz.y < 0 || sz.x + sz.width > cw || sz.y + sz.height > ch) {
          issues.push({ severity: "warning", code: "SAFEZONE_OOB", message: `${surface.surface_key}: Safezone extends outside canvas bounds.` });
        }
      } catch {
        issues.push({ severity: "error", code: "SAFEZONE_PARSE", message: `${surface.surface_key}: Cannot parse safezone JSON.` });
      }
    }
  }

  // Check colors
  if (colors.length === 0) {
    issues.push({ severity: "warning", code: "NO_COLORS", message: "No colors defined. Sellers won't see color options." });
  }

  return issues;
}

/* ------------------------------------------------------------------ */
/*  Status model                                                       */
/* ------------------------------------------------------------------ */

export type GenerationJobStatus = "pending" | "generating" | "validating" | "completed" | "failed" | "rejected";

export interface GenerationJobState {
  jobId: string;
  status: GenerationJobStatus;
  progress?: number; // 0-100
  error?: string;
  createdAt: string;
  completedAt?: string;
}

/* ------------------------------------------------------------------ */
/*  Observability helpers                                              */
/* ------------------------------------------------------------------ */

export interface BundleHealthReport {
  templateId: string;
  templateName: string;
  currentVersion: number;
  publishReady: boolean;
  issues: ValidationIssue[];
  errorCount: number;
  warningCount: number;
  infoCount: number;
  viewCoverage: Record<string, {
    hasSource: boolean;
    hasPrintMask: boolean;
    hasAlphaMask: boolean;
    hasShadow: boolean;
    hasHighlight: boolean;
    hasDisplacement: boolean;
    layerCount: number;
  }>;
  colorCount: number;
  lastPublishedAt?: string;
}

/**
 * Build a health report for a template's bundle system.
 */
export function buildBundleHealthReport(
  template: { id: string; name: string; current_version?: number; published_at?: string; canvas_width?: number; canvas_height?: number },
  assets: Array<{ view_name: string; asset_type: string; color_id?: string | null; file_size?: number }>,
  surfaces: Array<{ surface_key: string; safezone_json?: string | null; print_area_json?: string | null }>,
  colors: Array<{ id: string; color_name: string }>,
): BundleHealthReport {
  const issues = validateTemplateForPublish(template, assets, surfaces, colors);

  // View coverage
  const viewNames = new Set(assets.filter((a) => !a.color_id).map((a) => a.view_name));
  const viewCoverage: BundleHealthReport["viewCoverage"] = {};

  for (const vn of viewNames) {
    const types = new Set(assets.filter((a) => a.view_name === vn && !a.color_id).map((a) => a.asset_type));
    viewCoverage[vn] = {
      hasSource: types.has("source"),
      hasPrintMask: types.has("print_mask"),
      hasAlphaMask: types.has("alpha_mask"),
      hasShadow: types.has("shadow"),
      hasHighlight: types.has("highlight"),
      hasDisplacement: types.has("displacement"),
      layerCount: types.size,
    };
  }

  return {
    templateId: template.id,
    templateName: template.name,
    currentVersion: Number(template.current_version || 0),
    publishReady: issues.filter((i) => i.severity === "error").length === 0 && viewNames.size > 0,
    issues,
    errorCount: issues.filter((i) => i.severity === "error").length,
    warningCount: issues.filter((i) => i.severity === "warning").length,
    infoCount: issues.filter((i) => i.severity === "info").length,
    viewCoverage,
    colorCount: colors.length,
    lastPublishedAt: template.published_at || undefined,
  };
}
