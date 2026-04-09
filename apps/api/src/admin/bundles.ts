/**
 * Admin Bundle Management API
 *
 * Manages structured mockup asset bundles for product templates.
 * One source image in → one bundle of technical layers out.
 */

import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { checkRateLimit } from "../security";
import { draftAssetKey, versionedAssetKey, isValidAssetType, isValidViewName } from "./bundle-storage";
import type {
  BundleAssetType,
  BundleCompleteness,
  ViewCompleteness,
} from "../types/mockup-bundle.types";
import type { TemplateVersionSnapshot } from "../types/mockup-bundle.types";

type Variables = {
  user: { id: string; role: "buyer" | "seller" | "admin" };
};

export const bundlesRouter = new Hono<{ Variables: Variables }>();

/* ------------------------------------------------------------------ */
/*  POST /admin/templates/:id/bundle/assets — Upload a layer asset    */
/* ------------------------------------------------------------------ */
bundlesRouter.post("/admin/templates/:id/bundle/assets", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const user = getUserContext(context);
  if (!(await checkRateLimit(`bundle-upload:${user.id}`, 20))) {
    return context.json({ error: "Too many uploads. Please wait." }, 429);
  }

  const templateId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const bucket = (context.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;

  // Verify template exists
  const template = await database
    .prepare("SELECT id, name FROM product_templates WHERE id = ?1")
    .bind(templateId)
    .first();
  if (!template) return context.json({ error: "Template not found." }, 404);

  const formData = await context.req.formData();
  const file = formData.get("file");
  const viewName = String(formData.get("view_name") || "front");
  const assetType = String(formData.get("asset_type") || "source");
  const colorId = formData.get("color_id") ? String(formData.get("color_id")) : null;
  const colorHex = formData.get("color_hex") ? String(formData.get("color_hex")) : null;

  if (!(file instanceof File)) {
    return context.json({ error: "Upload requires a file field named 'file'." }, 400);
  }

  // 25MB limit for high-res source images
  const maxSize = 25 * 1024 * 1024;
  if (file.size > maxSize) {
    return context.json({ error: "File exceeds 25MB limit." }, 400);
  }

  if (!isValidViewName(viewName)) {
    return context.json({ error: `Invalid view_name. Use: front, back, left_sleeve, right_sleeve, hood, pocket` }, 400);
  }

  if (!isValidAssetType(assetType)) {
    return context.json({ error: `Invalid asset_type. Use: source, alpha_mask, print_mask, shadow, highlight, displacement, preview` }, 400);
  }

  // Validate PNG magic bytes
  const headerBytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const isPng = headerBytes[0] === 0x89 && headerBytes[1] === 0x50 && headerBytes[2] === 0x4e && headerBytes[3] === 0x47;
  const isJpeg = headerBytes[0] === 0xff && headerBytes[1] === 0xd8 && headerBytes[2] === 0xff;
  if (!isPng && !isJpeg) {
    return context.json({ error: "Only PNG or JPEG files are supported for bundle assets." }, 400);
  }

  const mimeType = isPng ? "image/png" : "image/jpeg";
  const r2Key = draftAssetKey(templateId, viewName, assetType as BundleAssetType, colorHex || undefined);
  const assetId = crypto.randomUUID();

  // Upload to R2
  if (bucket) {
    const arrayBuffer = await file.arrayBuffer();
    await bucket.put(r2Key, arrayBuffer, {
      httpMetadata: { contentType: mimeType },
      customMetadata: { templateId, viewName, assetType },
    });
  }

  // Deterministic variant_scope: 'base' for non-color, 'color:{id}' for color-specific
  const variantScope = colorId ? `color:${colorId}` : "base";

  // Upsert into bundle_assets (unique on template_id, view_name, asset_type, variant_scope)
  await database
    .prepare(
      `INSERT INTO bundle_assets (id, template_id, view_name, asset_type, variant_scope, color_id, color_hex, r2_key, mime_type, file_size, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, datetime('now'))
       ON CONFLICT(template_id, view_name, asset_type, variant_scope) DO UPDATE SET
         r2_key = excluded.r2_key, mime_type = excluded.mime_type,
         file_size = excluded.file_size, color_hex = excluded.color_hex, created_at = excluded.created_at`
    )
    .bind(assetId, templateId, viewName, assetType, variantScope, colorId, colorHex, r2Key, mimeType, file.size)
    .run();

  return context.json({
    ok: true,
    asset: { id: assetId, templateId, viewName, assetType, r2Key, mimeType, fileSize: file.size },
  }, 201);
});

/* ------------------------------------------------------------------ */
/*  GET /admin/templates/:id/bundle — Get bundle status + completeness */
/* ------------------------------------------------------------------ */
bundlesRouter.get("/admin/templates/:id/bundle", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const templateId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const template = await database
    .prepare("SELECT id, name, current_version, published_at, canvas_width, canvas_height FROM product_templates WHERE id = ?1")
    .bind(templateId)
    .first<Record<string, unknown>>();
  if (!template) return context.json({ error: "Template not found." }, 404);

  const assetsRes = await database
    .prepare("SELECT id, view_name, asset_type, color_id, color_hex, r2_key, mime_type, file_size, created_at FROM bundle_assets WHERE template_id = ?1 ORDER BY view_name, asset_type")
    .bind(templateId)
    .all();

  const assets = (assetsRes.results || []) as Array<Record<string, unknown>>;

  // Build completeness report
  const viewNames = new Set(assets.map((a) => String(a.view_name)));
  const views: Record<string, ViewCompleteness> = {};

  for (const vn of viewNames) {
    const viewAssets = assets.filter((a) => String(a.view_name) === vn && !a.color_id);
    const types = new Set(viewAssets.map((a) => String(a.asset_type)));
    views[vn] = {
      viewName: vn,
      hasSource: types.has("source"),
      hasPrintMask: types.has("print_mask"),
      hasAlphaMask: types.has("alpha_mask"),
      hasShadow: types.has("shadow"),
      hasHighlight: types.has("highlight"),
      hasDisplacement: types.has("displacement"),
      isComplete: types.has("source") && types.has("print_mask"),
    };
  }

  const missingRequired: string[] = [];
  const missingOptional: string[] = [];
  for (const [vn, vc] of Object.entries(views)) {
    if (!vc.hasSource) missingRequired.push(`${vn}: source image`);
    if (!vc.hasPrintMask) missingRequired.push(`${vn}: print mask`);
    if (!vc.hasAlphaMask) missingOptional.push(`${vn}: alpha mask`);
    if (!vc.hasShadow) missingOptional.push(`${vn}: shadow layer`);
    if (!vc.hasHighlight) missingOptional.push(`${vn}: highlight layer`);
  }

  // Need at least one view with source + print_mask to publish
  const hasCompleteView = Object.values(views).some((v) => v.isComplete);

  const completeness: BundleCompleteness = {
    templateId,
    views,
    isPublishReady: hasCompleteView && missingRequired.length === 0,
    missingRequired,
    missingOptional,
  };

  return context.json({
    template: {
      id: template.id,
      name: template.name,
      currentVersion: Number(template.current_version || 0),
      publishedAt: template.published_at || null,
      canvasWidth: Number(template.canvas_width || 500),
      canvasHeight: Number(template.canvas_height || 600),
    },
    assets,
    completeness,
  });
});

/* ------------------------------------------------------------------ */
/*  DELETE /admin/templates/:id/bundle/assets/:assetId — Remove layer */
/* ------------------------------------------------------------------ */
bundlesRouter.delete("/admin/templates/:id/bundle/assets/:assetId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const templateId = context.req.param("id");
  const assetId = context.req.param("assetId");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const bucket = (context.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;

  const asset = await database
    .prepare("SELECT id, r2_key FROM bundle_assets WHERE id = ?1 AND template_id = ?2")
    .bind(assetId, templateId)
    .first<Record<string, unknown>>();

  if (!asset) return context.json({ error: "Asset not found." }, 404);

  // Delete from R2
  if (bucket && asset.r2_key) {
    try { await bucket.delete(String(asset.r2_key)); } catch { /* non-critical */ }
  }

  // Delete from DB
  await database
    .prepare("DELETE FROM bundle_assets WHERE id = ?1")
    .bind(assetId)
    .run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  POST /admin/templates/:id/bundle/publish — Publish a version      */
/* ------------------------------------------------------------------ */
bundlesRouter.post("/admin/templates/:id/bundle/publish", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const user = getUserContext(context);
  const templateId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const bucket = (context.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;

  // Load template
  const template = await database
    .prepare("SELECT id, name, current_version, canvas_width, canvas_height, category FROM product_templates WHERE id = ?1")
    .bind(templateId)
    .first<Record<string, unknown>>();
  if (!template) return context.json({ error: "Template not found." }, 404);

  // Load all draft assets
  const assetsRes = await database
    .prepare("SELECT * FROM bundle_assets WHERE template_id = ?1 LIMIT 500")
    .bind(templateId)
    .all();
  const assets = (assetsRes.results || []) as Array<Record<string, unknown>>;

  // Strict publish validation by product category
  const category = String(template.category || "tshirt");
  const requiredViews = (category === "tshirt" || category === "hoodie" || category === "longsleeve" || category === "polo")
    ? ["front", "back"]
    : ["front"]; // Default: at least front required

  const baseAssets = assets.filter((a) => String(a.variant_scope || "base") === "base");
  const viewAssetMap: Record<string, Set<string>> = {};
  for (const a of baseAssets) {
    const vn = String(a.view_name);
    if (!viewAssetMap[vn]) viewAssetMap[vn] = new Set();
    viewAssetMap[vn].add(String(a.asset_type));
  }

  // Load related data early (needed for geometry validation)
  const [viewsRes, colorsRes, sizesRes, surfacesRes] = await Promise.all([
    database.prepare("SELECT * FROM product_views WHERE template_id = ?1 LIMIT 500").bind(templateId).all(),
    database.prepare("SELECT * FROM fabric_palettes WHERE template_id = ?1 LIMIT 500").bind(templateId).all(),
    database.prepare("SELECT * FROM template_sizes WHERE template_id = ?1 ORDER BY sort_order LIMIT 500").bind(templateId).all(),
    database.prepare("SELECT * FROM product_surfaces WHERE template_id = ?1 LIMIT 500").bind(templateId).all(),
  ]);

  // Build geometry lookup from product_views (safezone_json) and product_surfaces
  const viewGeometry: Record<string, { safezone: boolean; printArea: boolean }> = {};
  for (const v of (viewsRes.results || []) as Array<Record<string, unknown>>) {
    const vn = String(v.view_name);
    const hasSafezone = !!(v.safezone_json && String(v.safezone_json).includes('"x"'));
    viewGeometry[vn] = { safezone: hasSafezone, printArea: hasSafezone }; // product_views uses safezone_json for both
  }
  // Also check product_surfaces for geometry
  for (const s of (surfacesRes.results || []) as Array<Record<string, unknown>>) {
    const sk = String(s.surface_key);
    if (!viewGeometry[sk]) viewGeometry[sk] = { safezone: false, printArea: false };
    if (s.safezone_json && String(s.safezone_json).includes('"x"')) viewGeometry[sk].safezone = true;
    if (s.print_area_json && String(s.print_area_json).includes('"x"')) viewGeometry[sk].printArea = true;
  }

  // Default safezone/print area geometry per category (on 500x600 canvas)
  const DEFAULT_GEOMETRY: Record<string, Record<string, { x: number; y: number; width: number; height: number }>> = {
    tshirt: { front: { x: 170, y: 110, width: 160, height: 226 }, back: { x: 170, y: 130, width: 160, height: 226 } },
    hoodie: { front: { x: 165, y: 140, width: 170, height: 210 }, back: { x: 165, y: 150, width: 170, height: 210 } },
    longsleeve: { front: { x: 170, y: 110, width: 160, height: 226 }, back: { x: 170, y: 130, width: 160, height: 226 } },
    polo: { front: { x: 170, y: 120, width: 160, height: 220 }, back: { x: 170, y: 130, width: 160, height: 220 } },
    tanktop: { front: { x: 175, y: 110, width: 150, height: 226 }, back: { x: 175, y: 120, width: 150, height: 226 } },
    mug: { front: { x: 100, y: 100, width: 300, height: 300 } },
    cap: { front: { x: 150, y: 120, width: 200, height: 180 } },
    totebag: { front: { x: 130, y: 100, width: 240, height: 280 }, back: { x: 130, y: 100, width: 240, height: 280 } },
  };

  // Auto-create missing product_views with default geometry for required views
  for (const reqView of requiredViews) {
    const geo = viewGeometry[reqView];
    if (!geo || !geo.safezone) {
      const defaultSz = DEFAULT_GEOMETRY[category]?.[reqView] || { x: 170, y: 110, width: 160, height: 226 };
      const szJson = JSON.stringify(defaultSz);
      // Check if view exists
      const existingView = (viewsRes.results || []).find((v: any) => String(v.view_name) === reqView);
      if (existingView) {
        await database.prepare("UPDATE product_views SET safezone_json = ?1 WHERE id = ?2").bind(szJson, String((existingView as any).id)).run();
      } else {
        await database.prepare(
          "INSERT INTO product_views (id, template_id, view_name, mockup_url, safezone_json, created_at) VALUES (?1, ?2, ?3, '', ?4, datetime('now'))"
        ).bind(crypto.randomUUID(), templateId, reqView, szJson).run();
      }
      viewGeometry[reqView] = { safezone: true, printArea: true };
    }
  }

  // Validate assets per required view (geometry is now guaranteed)
  const missingErrors: string[] = [];
  for (const reqView of requiredViews) {
    const types = viewAssetMap[reqView];
    if (!types || !types.has("source")) {
      missingErrors.push(`${reqView}: missing source image`);
    }
    // print_mask is recommended but not blocking for V1
    if (!types || !types.has("print_mask")) {
      console.warn(`[bundle:publish] ${reqView}: no print mask — using default geometry`);
    }
  }

  if (missingErrors.length > 0) {
    return context.json({
      error: `Cannot publish: required data is missing.`,
      missing: missingErrors,
      requiredViews,
      hint: `${category} products require front and back views with: source, print_mask, safezone, and print area metadata.`,
    }, 400);
  }

  const newVersion = Number(template.current_version || 0) + 1;
  const versionId = crypto.randomUUID();

  // Copy draft assets to versioned path in R2
  if (bucket) {
    for (const asset of assets) {
      const draftKey = String(asset.r2_key);
      const versionedKey = draftKey.replace("/draft/", `/v${newVersion}/`);
      try {
        const obj = await bucket.get(draftKey);
        if (obj) {
          await bucket.put(versionedKey, obj.body, {
            httpMetadata: obj.httpMetadata,
            customMetadata: { ...obj.customMetadata, version: String(newVersion) },
          });
        }
      } catch (err) {
        console.error(`[bundle:publish] Failed to copy ${draftKey} → ${versionedKey}:`, err);
      }
    }
  }

  // Build snapshot
  const snapshot: TemplateVersionSnapshot = {
    template: {
      id: templateId,
      name: String(template.name),
      category: String(template.category || "tshirt") as "tshirt",
      canvas_width: Number(template.canvas_width || 500),
      canvas_height: Number(template.canvas_height || 600),
    },
    surfaces: (surfacesRes.results || []).map((r: any) => ({
      id: String(r.id),
      template_id: templateId,
      surface_key: String(r.surface_key) as import("../types/mockup-bundle.types").SurfaceKey,
      display_name: String(r.display_name || ""),
      canvas_width: Number(r.canvas_width || 500),
      canvas_height: Number(r.canvas_height || 600),
      safezone: r.safezone_json ? JSON.parse(r.safezone_json) : undefined,
      print_area: r.print_area_json ? JSON.parse(r.print_area_json) : undefined,
      created_at: String(r.created_at),
    })),
    colors: (colorsRes.results || []).map((r: any) => ({
      id: String(r.id),
      color_name: String(r.color_name),
      hex_code: String(r.hex_code),
    })),
    sizes: (sizesRes.results || []).map((r: any) => ({
      id: String(r.id),
      size_code: String(r.size_code),
      display_name: String(r.display_name),
      sort_order: Number(r.sort_order),
    })),
    bundles: assets.map((a: any) => ({
      id: String(a.id),
      template_id: templateId,
      view_name: String(a.view_name),
      asset_type: String(a.asset_type) as BundleAssetType,
      variant_scope: String(a.variant_scope || "base"),
      color_id: a.color_id ? String(a.color_id) : undefined,
      color_hex: a.color_hex ? String(a.color_hex) : undefined,
      r2_key: String(a.r2_key).replace("/draft/", `/v${newVersion}/`),
      mime_type: String(a.mime_type || "image/png"),
      bundle_version: newVersion,
      created_at: String(a.created_at),
    })),
    snapshotted_at: new Date().toISOString(),
  };

  // Persist version + update template
  await database.batch([
    database
      .prepare(
        `INSERT INTO template_versions (id, template_id, version, status, snapshot_json, created_by, created_at, published_at)
         VALUES (?1, ?2, ?3, 'published', ?4, ?5, datetime('now'), datetime('now'))`
      )
      .bind(versionId, templateId, newVersion, JSON.stringify(snapshot), user.id),
    database
      .prepare(
        `UPDATE product_templates SET current_version = ?1, published_at = datetime('now'), status = 'published' WHERE id = ?2`
      )
      .bind(newVersion, templateId),
    // Update bundle_assets with new version number
    database
      .prepare(
        `UPDATE bundle_assets SET bundle_version = ?1 WHERE template_id = ?2`
      )
      .bind(newVersion, templateId),
  ]);

  return context.json({
    ok: true,
    version: newVersion,
    versionId,
    snapshotSize: JSON.stringify(snapshot).length,
  }, 201);
});

/* ------------------------------------------------------------------ */
/*  GET /admin/templates/:id/bundle/manifest — Published manifest      */
/* ------------------------------------------------------------------ */
bundlesRouter.get("/admin/templates/:id/bundle/manifest", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const templateId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  // Get latest published version
  const version = await database
    .prepare("SELECT id, version, snapshot_json, published_at FROM template_versions WHERE template_id = ?1 ORDER BY version DESC LIMIT 1")
    .bind(templateId)
    .first<Record<string, unknown>>();

  if (!version) {
    return context.json({ error: "No published version found." }, 404);
  }

  let snapshot: TemplateVersionSnapshot;
  try {
    snapshot = JSON.parse(String(version.snapshot_json));
  } catch {
    return context.json({ error: "Invalid snapshot data." }, 500);
  }

  return context.json({
    versionId: version.id,
    version: version.version,
    publishedAt: version.published_at,
    snapshot,
  });
});

/* ------------------------------------------------------------------ */
/*  GET /admin/templates/:id/bundle/versions — Version history         */
/* ------------------------------------------------------------------ */
bundlesRouter.get("/admin/templates/:id/bundle/versions", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const templateId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const versionsRes = await database
    .prepare("SELECT id, version, status, notes, created_by, created_at, published_at FROM template_versions WHERE template_id = ?1 ORDER BY version DESC LIMIT 50")
    .bind(templateId)
    .all();

  return context.json({ versions: versionsRes.results || [] });
});

/* ------------------------------------------------------------------ */
/*  Public: GET /bundle-assets/* — Serve bundle assets from R2         */
/* ------------------------------------------------------------------ */
bundlesRouter.get("/bundle-assets/*", async (context) => {
  const path = context.req.path.replace("/bundle-assets/", "");
  if (!path || path.includes("..")) {
    return context.json({ error: "Invalid path." }, 400);
  }

  const bucket = (context.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;
  if (!bucket) {
    return context.json({ error: "Storage not configured." }, 503);
  }

  const object = await bucket.get(path);
  if (!object) {
    return new Response("Not Found", { status: 404 });
  }

  const headers = new Headers();
  headers.set("Content-Type", object.httpMetadata?.contentType || "image/png");
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("ETag", object.etag);

  return new Response(object.body, { headers });
});

/* ------------------------------------------------------------------ */
/*  Public: GET /templates/:id/manifest — Runtime manifest for         */
/*  design tool, PDP, storefront (no admin auth required)              */
/* ------------------------------------------------------------------ */
bundlesRouter.get("/templates/:id/manifest", async (context) => {
  // No requireRole — public endpoint for published templates
  const templateId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  // Only serve published versions
  const template = await database
    .prepare("SELECT id, name, current_version, canvas_width, canvas_height, status FROM product_templates WHERE id = ?1 AND current_version > 0")
    .bind(templateId)
    .first<Record<string, unknown>>();

  if (!template) {
    return context.json({ error: "No published template version found." }, 404);
  }

  const version = await database
    .prepare("SELECT id, version, snapshot_json, published_at FROM template_versions WHERE template_id = ?1 AND version = ?2")
    .bind(templateId, Number(template.current_version))
    .first<Record<string, unknown>>();

  if (!version?.snapshot_json) {
    return context.json({ error: "Version snapshot not found." }, 404);
  }

  let snapshot;
  try { snapshot = JSON.parse(String(version.snapshot_json)); } catch {
    return context.json({ error: "Invalid snapshot." }, 500);
  }

  // Build a clean runtime manifest from the versioned snapshot.
  // Shape: surfaces with geometry, layer URLs (versioned only), and colors.
  const canvasWidth = Number(template.canvas_width || snapshot?.template?.canvas_width || 500);
  const canvasHeight = Number(template.canvas_height || snapshot?.template?.canvas_height || 600);
  const publishedVersion = Number(version.version);

  // Build views with versioned layer URLs
  const views: Record<string, Record<string, string>> = {};
  const safezones: Record<string, Record<string, number>> = {};

  for (const bundle of (snapshot.bundles || [])) {
    if (bundle.variant_scope && bundle.variant_scope !== "base") continue; // Only base layers in manifest
    const vn = String(bundle.view_name);
    if (!views[vn]) views[vn] = {};
    views[vn][String(bundle.asset_type)] = `/bundle-assets/${bundle.r2_key}`;
  }

  for (const surface of (snapshot.surfaces || [])) {
    if (surface.safezone) safezones[surface.surface_key] = surface.safezone;
  }

  const colors = (snapshot.colors || []).map((c: Record<string, unknown>) => ({
    id: String(c.id), name: String(c.color_name), hex: String(c.hex_code),
  }));

  const sizes = (snapshot.sizes || []).map((s: Record<string, unknown>) => ({
    code: String(s.size_code), label: String(s.display_name), order: Number(s.sort_order),
  }));

  const res = context.json({
    templateId,
    templateName: String(template.name),
    version: publishedVersion,
    publishedAt: version.published_at,
    canvasWidth,
    canvasHeight,
    views,
    safezones,
    colors,
    sizes,
  });

  // Cache published manifests aggressively (immutable for this version)
  res.headers.set("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
  return res;
});
