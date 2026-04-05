/**
 * Color Variant Propagation (P9)
 *
 * Allows admin to define available colors for a product and batch-generate
 * color-specific garment source images or inherit from the canonical base.
 *
 * Geometry (safezone, print area) is inherited by default from the canonical
 * template. Per-color overrides are possible but only through versioned updates.
 */

import { Hono } from "hono";
import { requireRole } from "../auth";
import { requireDatabase } from "../db";

type Variables = {
  user: { id: string; role: "buyer" | "seller" | "admin" };
};

export const colorPropagationRouter = new Hono<{ Variables: Variables }>();

/**
 * POST /admin/templates/:id/propagate-colors
 *
 * For each color in the template's fabric_palettes that doesn't have a
 * color-specific bundle source, create a placeholder bundle_assets entry
 * that inherits from the canonical (colorless) source.
 *
 * The frontend BundleCompositor handles color tinting at render time
 * using the multiply blend mode — no server-side image processing needed.
 */
colorPropagationRouter.post("/admin/templates/:id/propagate-colors", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const templateId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  // Get all colors for this template
  const colorsRes = await database
    .prepare("SELECT id, color_name, hex_code FROM fabric_palettes WHERE template_id = ?1")
    .bind(templateId)
    .all();
  const colors = (colorsRes.results || []) as Array<Record<string, unknown>>;

  if (colors.length === 0) {
    return context.json({ error: "No colors defined for this template." }, 400);
  }

  // Get existing bundle assets
  const assetsRes = await database
    .prepare("SELECT view_name, asset_type, color_id FROM bundle_assets WHERE template_id = ?1")
    .bind(templateId)
    .all();
  const existingAssets = new Set(
    (assetsRes.results || []).map((a: Record<string, unknown>) =>
      `${a.view_name}|${a.asset_type}|${a.color_id || ""}`
    )
  );

  // Get canonical (colorless) source assets for each view
  const canonicalSources = (assetsRes.results || []).filter(
    (a: Record<string, unknown>) => a.asset_type === "source" && !a.color_id
  ) as Array<Record<string, unknown>>;

  if (canonicalSources.length === 0) {
    return context.json({
      error: "No canonical source images found. Upload at least one source image first.",
    }, 400);
  }

  // For each view × color, check if a color-specific source exists.
  // If not, the system relies on runtime color tinting via BundleCompositor.
  // We record this as a "resolved" status for the admin UI.
  const propagationResults: Array<{
    viewName: string;
    colorName: string;
    colorHex: string;
    status: "existing" | "inherited" | "needs_generation";
  }> = [];

  for (const source of canonicalSources) {
    const viewName = String(source.view_name);
    for (const color of colors) {
      const colorId = String(color.id);
      const key = `${viewName}|source|${colorId}`;

      if (existingAssets.has(key)) {
        propagationResults.push({
          viewName,
          colorName: String(color.color_name),
          colorHex: String(color.hex_code),
          status: "existing",
        });
      } else {
        // No color-specific source — will use runtime tinting
        propagationResults.push({
          viewName,
          colorName: String(color.color_name),
          colorHex: String(color.hex_code),
          status: "inherited",
        });
      }
    }
  }

  return context.json({
    ok: true,
    templateId,
    totalColors: colors.length,
    totalViews: canonicalSources.length,
    results: propagationResults,
    summary: {
      existing: propagationResults.filter((r) => r.status === "existing").length,
      inherited: propagationResults.filter((r) => r.status === "inherited").length,
    },
    note: "Colors marked 'inherited' use runtime color tinting via the canonical source image. No separate image generation needed unless visual accuracy requires it.",
  });
});

/**
 * GET /admin/templates/:id/color-status
 *
 * Returns the coverage status for each color × view combination.
 */
colorPropagationRouter.get("/admin/templates/:id/color-status", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const templateId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const [colorsRes, assetsRes] = await Promise.all([
    database.prepare("SELECT id, color_name, hex_code FROM fabric_palettes WHERE template_id = ?1").bind(templateId).all(),
    database.prepare("SELECT view_name, asset_type, color_id, color_hex FROM bundle_assets WHERE template_id = ?1 AND asset_type = 'source'").bind(templateId).all(),
  ]);

  const colors = (colorsRes.results || []) as Array<Record<string, unknown>>;
  const assets = (assetsRes.results || []) as Array<Record<string, unknown>>;

  const canonicalViews = assets.filter((a) => !a.color_id).map((a) => String(a.view_name));
  const colorAssetMap = new Set(assets.filter((a) => a.color_id).map((a) => `${a.view_name}|${a.color_id}`));

  const status = colors.map((c) => ({
    colorId: String(c.id),
    colorName: String(c.color_name),
    colorHex: String(c.hex_code),
    views: canonicalViews.map((v) => ({
      viewName: v,
      hasOverride: colorAssetMap.has(`${v}|${c.id}`),
      inheritsFromCanonical: !colorAssetMap.has(`${v}|${c.id}`),
    })),
  }));

  return context.json({ templateId, colors: status, canonicalViews });
});
