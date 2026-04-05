/**
 * Bundle Generation Pipeline (Fix 2)
 *
 * Orchestrates the "one source in → full bundle out" workflow.
 *
 * Architecture:
 * - Workers creates and tracks generation jobs (DB + status)
 * - Client-side (browser) performs actual image derivation via Canvas 2D
 * - Client uploads derived assets back, linked to the job
 * - Job completes when all required assets are stored
 *
 * This is the proper boundary: Workers manages state, browser does pixels.
 */

import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { draftAssetKey } from "./bundle-storage";

type Variables = {
  user: { id: string; role: "buyer" | "seller" | "admin" };
};

export const bundleGenRouter = new Hono<{ Variables: Variables }>();

/* ------------------------------------------------------------------ */
/*  POST /admin/templates/:id/bundle/generate                          */
/*  Create a generation job for a view                                 */
/* ------------------------------------------------------------------ */
bundleGenRouter.post("/admin/templates/:id/bundle/generate", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const user = getUserContext(context);
  const templateId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{ viewName: string }>();
  if (!body.viewName) return context.json({ error: "viewName is required." }, 400);

  // Verify source asset exists for this view
  const sourceAsset = await database
    .prepare("SELECT id, r2_key FROM bundle_assets WHERE template_id = ?1 AND view_name = ?2 AND asset_type = 'source' AND variant_scope = 'base'")
    .bind(templateId, body.viewName)
    .first<Record<string, unknown>>();

  if (!sourceAsset) {
    return context.json({ error: `No source image found for ${body.viewName} view. Upload a source first.` }, 400);
  }

  const jobId = crypto.randomUUID();
  await database
    .prepare(
      `INSERT INTO bundle_generation_jobs (id, template_id, view_name, source_r2_key, status, created_by, created_at)
       VALUES (?1, ?2, ?3, ?4, 'pending', ?5, datetime('now'))`
    )
    .bind(jobId, templateId, body.viewName, String(sourceAsset.r2_key), user.id)
    .run();

  return context.json({
    ok: true,
    jobId,
    viewName: body.viewName,
    sourceR2Key: String(sourceAsset.r2_key),
    message: "Generation job created. Client should now derive layers and upload results.",
    requiredOutputs: ["alpha_mask", "print_mask", "shadow", "highlight"],
    optionalOutputs: ["displacement"],
  }, 201);
});

/* ------------------------------------------------------------------ */
/*  POST /admin/templates/:id/bundle/generate/:jobId/upload-derived    */
/*  Upload a derived layer from client-side processing                 */
/* ------------------------------------------------------------------ */
bundleGenRouter.post("/admin/templates/:id/bundle/generate/:jobId/upload-derived", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const templateId = context.req.param("id");
  const jobId = context.req.param("jobId");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const bucket = (context.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;

  // Verify job exists and is active
  const job = await database
    .prepare("SELECT id, view_name, status FROM bundle_generation_jobs WHERE id = ?1 AND template_id = ?2")
    .bind(jobId, templateId)
    .first<Record<string, unknown>>();

  if (!job) return context.json({ error: "Generation job not found." }, 404);
  if (job.status === "completed" || job.status === "cancelled") {
    return context.json({ error: "Job is already completed/cancelled." }, 400);
  }

  const formData = await context.req.formData();
  const file = formData.get("file");
  const assetType = String(formData.get("asset_type") || "");

  if (!(file instanceof File)) return context.json({ error: "file is required." }, 400);

  const validTypes = ["alpha_mask", "print_mask", "shadow", "highlight", "displacement"];
  if (!validTypes.includes(assetType)) {
    return context.json({ error: `asset_type must be one of: ${validTypes.join(", ")}` }, 400);
  }

  const viewName = String(job.view_name);
  const r2Key = draftAssetKey(templateId, viewName, assetType as any);
  const assetId = crypto.randomUUID();

  // Upload to R2
  if (bucket) {
    const arrayBuffer = await file.arrayBuffer();
    await bucket.put(r2Key, arrayBuffer, {
      httpMetadata: { contentType: "image/png" },
      customMetadata: { templateId, viewName, assetType, generationJobId: jobId },
    });
  }

  // Upsert into bundle_assets
  await database
    .prepare(
      `INSERT INTO bundle_assets (id, template_id, view_name, asset_type, variant_scope, r2_key, mime_type, file_size, generation_job_id, created_at)
       VALUES (?1, ?2, ?3, ?4, 'base', ?5, 'image/png', ?6, ?7, datetime('now'))
       ON CONFLICT(template_id, view_name, asset_type, variant_scope) DO UPDATE SET
         r2_key = excluded.r2_key, file_size = excluded.file_size, generation_job_id = excluded.generation_job_id, created_at = excluded.created_at`
    )
    .bind(assetId, templateId, viewName, assetType, r2Key, file.size, jobId)
    .run();

  // Update job progress
  const existingDerived = await database
    .prepare("SELECT COUNT(*) as cnt FROM bundle_assets WHERE template_id = ?1 AND view_name = ?2 AND variant_scope = 'base' AND asset_type != 'source' AND generation_job_id = ?3")
    .bind(templateId, viewName, jobId)
    .first<Record<string, number>>();

  const derivedCount = Number(existingDerived?.cnt || 0);
  const progress = Math.min(100, Math.round((derivedCount / 4) * 100)); // 4 required outputs

  await database
    .prepare("UPDATE bundle_generation_jobs SET status = 'processing', progress = ?1 WHERE id = ?2")
    .bind(progress, jobId)
    .run();

  return context.json({ ok: true, assetType, r2Key, progress });
});

/* ------------------------------------------------------------------ */
/*  POST /admin/templates/:id/bundle/generate/:jobId/complete          */
/*  Mark generation job as completed                                   */
/* ------------------------------------------------------------------ */
bundleGenRouter.post("/admin/templates/:id/bundle/generate/:jobId/complete", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const templateId = context.req.param("id");
  const jobId = context.req.param("jobId");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const job = await database
    .prepare("SELECT id, view_name FROM bundle_generation_jobs WHERE id = ?1 AND template_id = ?2")
    .bind(jobId, templateId)
    .first<Record<string, unknown>>();

  if (!job) return context.json({ error: "Job not found." }, 404);

  // Get all derived assets for this job
  const derived = await database
    .prepare("SELECT asset_type, r2_key FROM bundle_assets WHERE template_id = ?1 AND view_name = ?2 AND variant_scope = 'base' AND generation_job_id = ?3")
    .bind(templateId, String(job.view_name), jobId)
    .all();

  const derivedMap: Record<string, string> = {};
  for (const row of (derived.results || []) as Array<Record<string, unknown>>) {
    derivedMap[String(row.asset_type)] = String(row.r2_key);
  }

  await database
    .prepare("UPDATE bundle_generation_jobs SET status = 'completed', progress = 100, derived_assets_json = ?1, completed_at = datetime('now') WHERE id = ?2")
    .bind(JSON.stringify(derivedMap), jobId)
    .run();

  return context.json({ ok: true, derivedAssets: derivedMap });
});

/* ------------------------------------------------------------------ */
/*  GET /admin/templates/:id/bundle/generate/status                    */
/*  Get status of all generation jobs for this template                */
/* ------------------------------------------------------------------ */
bundleGenRouter.get("/admin/templates/:id/bundle/generate/status", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const templateId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const jobs = await database
    .prepare("SELECT id, view_name, status, progress, error_message, created_at, completed_at FROM bundle_generation_jobs WHERE template_id = ?1 ORDER BY created_at DESC LIMIT 20")
    .bind(templateId)
    .all();

  return context.json({ jobs: jobs.results || [] });
});
