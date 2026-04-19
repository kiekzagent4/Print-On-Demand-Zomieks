/**
 * AI Mockup Wizard — admin-only API surface.
 *
 * Owns the lifecycle of `garment_generation_jobs` + `garment_generation_tiles`
 * rows introduced by migration 0066. Each endpoint is guarded by
 * requireRole(["admin"]) + a per-admin rate limit; seller roles never reach
 * these paths.
 *
 * Actual OpenAI calls happen asynchronously via `ctx.waitUntil` so the HTTP
 * response returns in <100ms and the wizard polls (or subscribes via SSE in
 * M4) for progress. Each tile is processed in its own async iteration so
 * one bad prompt doesn't block the rest of the batch.
 */

import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { checkRateLimit } from "../security";
import {
  buildPrompt,
  estimateJobCostUsd,
  type GarmentType,
  type GarmentView,
  type PromptInput,
} from "./garment-prompts";
import { generateOpenAIImage } from "./openai-image";

type Env = {
  DB?: D1Database;
  ASSETS?: R2Bucket;
  OPENAI_API_KEY?: string;
  CONFIG_CACHE?: KVNamespace;
};

type Variables = {
  user: { id: string; role: "buyer" | "seller" | "admin" };
};

export const aiMockupsRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type JobConfig = {
  garmentType: GarmentType;
  fabric?: string;
  colours: string[];                // "#RRGGBB"
  views: GarmentView[];
  referenceImageUrls?: string[];    // R2 URLs of admin uploads (optional, unused by gpt-image-1 v1 — kept for future img-to-img providers)
  notes?: string;
};

type TileRow = {
  id: string;
  job_id: string;
  color_hex: string;
  view: string;
  provider: string;
  prompt: string;
  image_url: string | null;
  status: string;
  cost_usd: number;
  error_message: string | null;
  retry_of: string | null;
  created_at: string;
  completed_at: string | null;
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const ALLOWED_GARMENTS: GarmentType[] = ["tshirt", "tank", "hoodie", "sweatshirt"];
const ALLOWED_VIEWS: GarmentView[] = ["front", "back", "flatlay", "sleeve", "detail", "model"];
const HEX = /^#[0-9A-Fa-f]{6}$/;

/** Normalise + validate a job config the admin submitted. Returns the
 *  sanitised object or an Error with a user-facing message. */
function parseJobConfig(raw: unknown): JobConfig | Error {
  if (!raw || typeof raw !== "object") return new Error("Missing config.");
  const r = raw as Record<string, unknown>;

  const garmentType = r.garmentType;
  if (typeof garmentType !== "string" || !ALLOWED_GARMENTS.includes(garmentType as GarmentType)) {
    return new Error(`garmentType must be one of: ${ALLOWED_GARMENTS.join(", ")}`);
  }

  const colours = Array.isArray(r.colours) ? r.colours.filter((c): c is string => typeof c === "string") : [];
  if (colours.length === 0 || colours.length > 12) return new Error("Pick 1–12 colours.");
  for (const c of colours) if (!HEX.test(c)) return new Error(`Invalid colour hex: ${c}`);

  const views = Array.isArray(r.views) ? r.views.filter((v): v is GarmentView => typeof v === "string" && ALLOWED_VIEWS.includes(v as GarmentView)) : [];
  if (views.length === 0 || views.length > ALLOWED_VIEWS.length) return new Error("Pick at least one view.");

  const fabric = typeof r.fabric === "string" && r.fabric.trim().length > 0 ? r.fabric.trim().slice(0, 200) : undefined;
  const notes = typeof r.notes === "string" && r.notes.trim().length > 0 ? r.notes.trim().slice(0, 500) : undefined;

  // Optional reference images — v1 of the gpt-image-1 integration doesn't pass them through
  // to the model, but we record them on the job so img-to-img providers can pick them up later.
  const referenceImageUrls = Array.isArray(r.referenceImageUrls)
    ? r.referenceImageUrls.filter((u): u is string => typeof u === "string").slice(0, 5)
    : undefined;

  return { garmentType: garmentType as GarmentType, fabric, colours, views, referenceImageUrls, notes };
}

/** Fetch daily cap + per-image cost from platform_settings with safe fallbacks. */
async function loadCostKnobs(db: D1Database): Promise<{ dailyCapUsd: number; perImageUsd: number }> {
  try {
    const rows = await db
      .prepare("SELECT key, value FROM platform_settings WHERE key IN ('ai_mockup_daily_cap_usd', 'openai_image_cost_usd')")
      .all();
    const map: Record<string, string> = {};
    for (const row of (rows.results ?? []) as Array<{ key: string; value: string }>) map[row.key] = row.value;
    return {
      dailyCapUsd: Number(map.ai_mockup_daily_cap_usd ?? "20") || 20,
      perImageUsd: Number(map.openai_image_cost_usd ?? "0.19") || 0.19,
    };
  } catch {
    return { dailyCapUsd: 20, perImageUsd: 0.19 };
  }
}

/** Total USD spent on AI mockup jobs in the last 24h. */
async function recentSpendUsd(db: D1Database): Promise<number> {
  try {
    const row = await db
      .prepare(`SELECT COALESCE(SUM(total_cost_usd), 0) AS total
                FROM garment_generation_jobs
                WHERE created_at > datetime('now', '-1 day')`)
      .first<{ total: number }>();
    return Number(row?.total ?? 0);
  } catch {
    return 0;
  }
}

/** Build the seed tile rows for a new job (no retries yet). */
function makeInitialTiles(jobId: string, config: JobConfig): Array<{ id: string; tile: Omit<TileRow, "created_at" | "completed_at"> }> {
  const tiles: Array<{ id: string; tile: Omit<TileRow, "created_at" | "completed_at"> }> = [];
  for (const color of config.colours) {
    for (const view of config.views) {
      const id = crypto.randomUUID();
      const promptInput: PromptInput = {
        garmentType: config.garmentType,
        colorHex: color,
        view,
        fabric: config.fabric,
        notes: config.notes,
      };
      tiles.push({
        id,
        tile: {
          id,
          job_id: jobId,
          color_hex: color,
          view,
          provider: "openai-gpt-image-1",
          prompt: buildPrompt(promptInput),
          image_url: null,
          status: "pending",
          cost_usd: 0,
          error_message: null,
          retry_of: null,
        },
      });
    }
  }
  return tiles;
}

/** Upload a PNG byte array to R2 under ai-mockups/ and return the public URL path. */
async function uploadTileToR2(bucket: R2Bucket, jobId: string, tileId: string, bytes: Uint8Array): Promise<string> {
  const key = `ai-mockups/${jobId}/${tileId}.png`;
  await bucket.put(key, bytes, {
    httpMetadata: { contentType: "image/png", cacheControl: "public, max-age=31536000, immutable" },
  });
  // Same URL pattern as existing /assets serving — handlers already route /assets/<key> through the Worker.
  return `/assets/${key}`;
}

/* ------------------------------------------------------------------ */
/* Endpoints                                                           */
/* ------------------------------------------------------------------ */

/**
 * POST /admin/ai-mockups/jobs
 * Body: { templateId, config }
 * Returns: { jobId, totalTiles, estimatedCostUsd }
 */
aiMockupsRouter.post("/admin/ai-mockups/jobs", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const user = getUserContext(context);

  // 10 job creations per minute per admin is generous — a real batch takes
  // minutes to run so hitting this means automation or mistakes.
  if (!(await checkRateLimit(`ai-mockup:${user.id}`, 10))) {
    return context.json({ error: "Too many wizard runs. Please wait a moment." }, 429);
  }

  const db = requireDatabase(context);
  if (!db) return context.json({ error: "DB not configured." }, 503);
  const bucket = context.env.ASSETS as R2Bucket | undefined;
  if (!bucket) return context.json({ error: "Asset storage not configured." }, 503);
  if (!context.env.OPENAI_API_KEY) return context.json({ error: "OPENAI_API_KEY is not set." }, 503);

  const body = await context.req.json().catch(() => null) as { templateId?: unknown; config?: unknown } | null;
  if (!body) return context.json({ error: "Invalid JSON body." }, 400);
  const templateId = typeof body.templateId === "string" ? body.templateId : "";
  if (!templateId) return context.json({ error: "templateId required." }, 400);

  const parsed = parseJobConfig(body.config);
  if (parsed instanceof Error) return context.json({ error: parsed.message }, 400);
  const config = parsed;

  // Verify the template exists (avoid orphan FK and early abort on typos).
  const tpl = await db.prepare("SELECT id FROM product_templates WHERE id = ?1").bind(templateId).first();
  if (!tpl) return context.json({ error: "Template not found." }, 404);

  // Cost enforcement: per-job cap + daily cap.
  const { dailyCapUsd, perImageUsd } = await loadCostKnobs(db);
  const totalTiles = config.colours.length * config.views.length;
  const estimatedCostUsd = estimateJobCostUsd(totalTiles, perImageUsd);
  if (estimatedCostUsd > 5) {
    return context.json({
      error: `Job would cost $${estimatedCostUsd.toFixed(2)}; per-job cap is $5. Reduce colours or views.`,
    }, 400);
  }
  const recent = await recentSpendUsd(db);
  if (recent + estimatedCostUsd > dailyCapUsd) {
    return context.json({
      error: `Daily AI mockup spend cap hit ($${recent.toFixed(2)} of $${dailyCapUsd.toFixed(2)} already today). Try again tomorrow or raise the cap in Admin Settings.`,
    }, 429);
  }

  const jobId = crypto.randomUUID();
  const tiles = makeInitialTiles(jobId, config);

  // Insert job + tiles atomically so a mid-batch failure doesn't leave orphan rows.
  try {
    const statements = [
      db.prepare(
        `INSERT INTO garment_generation_jobs (id, template_id, created_by, status, config_json, total_tiles)
         VALUES (?1, ?2, ?3, 'pending', ?4, ?5)`,
      ).bind(jobId, templateId, user.id, JSON.stringify(config), totalTiles),
      ...tiles.map(({ tile }) => db.prepare(
        `INSERT INTO garment_generation_tiles (id, job_id, color_hex, view, provider, prompt, status)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'pending')`,
      ).bind(tile.id, tile.job_id, tile.color_hex, tile.view, tile.provider, tile.prompt)),
    ];
    await db.batch(statements);
  } catch (err) {
    return context.json({ error: `Failed to create job: ${(err as Error).message}` }, 500);
  }

  // Fire-and-forget worker so the HTTP response returns immediately. Each
  // tile is processed independently and updates its own row on success /
  // failure. If the Worker dies mid-batch, the incomplete tiles stay in
  // 'pending' or 'running' and the admin can re-run failed ones via retry.
  context.executionCtx.waitUntil(processJob(db, bucket, context.env.OPENAI_API_KEY, jobId, tiles, perImageUsd));

  return context.json({ jobId, totalTiles, estimatedCostUsd });
});

/**
 * GET /admin/ai-mockups/jobs/:id
 * Returns job + tiles for polling.
 */
aiMockupsRouter.get("/admin/ai-mockups/jobs/:id", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const db = requireDatabase(context);
  if (!db) return context.json({ error: "DB not configured." }, 503);

  const jobId = context.req.param("id");
  const job = await db
    .prepare(`SELECT id, template_id, status, total_tiles, completed_tiles, failed_tiles,
                     total_cost_usd, error_message, created_at, completed_at
              FROM garment_generation_jobs WHERE id = ?1`)
    .bind(jobId)
    .first();
  if (!job) return context.json({ error: "Job not found." }, 404);

  const tiles = await db
    .prepare(`SELECT id, color_hex, view, status, image_url, cost_usd, error_message, retry_of, created_at, completed_at
              FROM garment_generation_tiles WHERE job_id = ?1 ORDER BY created_at ASC`)
    .bind(jobId)
    .all();

  return context.json({ job, tiles: tiles.results ?? [] });
});

/**
 * POST /admin/ai-mockups/jobs/:id/publish
 * Body: { tileIds: string[] } — explicit list of tile IDs to promote.
 * Returns: { promoted, skippedUnsupportedView, createdPalettes }
 *
 * Promotion flow for each accepted tile:
 *   1. Ensure a fabric_palette row exists for (template_id, color_hex).
 *      If missing, insert one with color_name defaulted to the hex. Admins
 *      can rename it later from the existing palette CRUD.
 *   2. If the tile's view is "front" or "back" (the only views the
 *      template_mockups schema models today), upsert template_mockups
 *      at (template_id, view_name, color_id) with the tile's R2 URL.
 *   3. Mark the tile status = 'accepted' so it's visible in the audit
 *      log but excluded from future retry suggestions.
 *
 * Tiles with unsupported views (flatlay / sleeve / detail / model) are
 * still marked 'accepted' in the tile row — the generated R2 asset stays
 * available for future gallery variants — but they don't land in
 * template_mockups because there's no slot for them yet.
 */
aiMockupsRouter.post("/admin/ai-mockups/jobs/:id/publish", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const db = requireDatabase(context);
  if (!db) return context.json({ error: "DB not configured." }, 503);

  const jobId = context.req.param("id");
  const body = await context.req.json().catch(() => null) as { tileIds?: unknown } | null;
  const tileIds = Array.isArray(body?.tileIds)
    ? (body!.tileIds as unknown[]).filter((t): t is string => typeof t === "string").slice(0, 200)
    : [];
  if (tileIds.length === 0) return context.json({ error: "tileIds[] required." }, 400);

  // Resolve the template from the job row — we don't trust the client to pick one.
  const job = await db
    .prepare("SELECT id, template_id FROM garment_generation_jobs WHERE id = ?1")
    .bind(jobId)
    .first<{ id: string; template_id: string }>();
  if (!job) return context.json({ error: "Job not found." }, 404);

  // Load only the tiles the admin actually asked to promote AND that completed
  // successfully. Anything else (pending / running / failed / already accepted)
  // is silently skipped so the endpoint is idempotent.
  const placeholders = tileIds.map((_, i) => `?${i + 2}`).join(",");
  const tilesRes = await db
    .prepare(`SELECT id, color_hex, view, image_url
              FROM garment_generation_tiles
              WHERE job_id = ?1 AND id IN (${placeholders}) AND status = 'completed' AND image_url IS NOT NULL`)
    .bind(jobId, ...tileIds)
    .all();
  const tiles = (tilesRes.results ?? []) as Array<{ id: string; color_hex: string; view: string; image_url: string }>;
  if (tiles.length === 0) {
    return context.json({ error: "No publishable tiles in this selection." }, 400);
  }

  // Load existing palette entries so we can dedupe lookups without one SELECT
  // per tile. fabric_palettes is usually <20 rows per template so this is cheap.
  const paletteRes = await db
    .prepare("SELECT id, hex_code FROM fabric_palettes WHERE template_id = ?1")
    .bind(job.template_id)
    .all();
  const paletteByHex = new Map<string, string>();
  for (const row of (paletteRes.results ?? []) as Array<{ id: string; hex_code: string }>) {
    paletteByHex.set(row.hex_code.toUpperCase(), row.id);
  }

  // Insert any missing palette entries first so the subsequent mockup upserts
  // can reference them. Uses a batch so a single FK violation doesn't leave
  // partial rows.
  const paletteInserts: D1PreparedStatement[] = [];
  const hexesNeeded = new Set(tiles.map((t) => t.color_hex.toUpperCase()));
  let createdPalettes = 0;
  for (const hex of hexesNeeded) {
    if (paletteByHex.has(hex)) continue;
    const id = crypto.randomUUID();
    paletteByHex.set(hex, id);
    paletteInserts.push(
      db.prepare(
        "INSERT INTO fabric_palettes (id, template_id, color_name, hex_code) VALUES (?1, ?2, ?3, ?4)",
      ).bind(id, job.template_id, hex, hex),
    );
    createdPalettes++;
  }
  if (paletteInserts.length > 0) await db.batch(paletteInserts);

  // Now the main promotion batch: per-tile, per-view. Upsert template_mockups
  // for the front/back view; update the tile's own status regardless.
  const supportedViews = new Set(["front", "back"]);
  const promoteStmts: D1PreparedStatement[] = [];
  let promoted = 0;
  let skippedUnsupportedView = 0;
  for (const tile of tiles) {
    promoteStmts.push(
      db.prepare(
        "UPDATE garment_generation_tiles SET status = 'accepted' WHERE id = ?1",
      ).bind(tile.id),
    );
    if (!supportedViews.has(tile.view)) {
      skippedUnsupportedView++;
      continue;
    }
    const hex = tile.color_hex.toUpperCase();
    const colorId = paletteByHex.get(hex);
    if (!colorId) continue; // shouldn't happen — we just inserted
    const mockupId = crypto.randomUUID();
    promoteStmts.push(
      db.prepare(
        `INSERT INTO template_mockups (id, template_id, view_name, color_id, mockup_url)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(template_id, view_name, color_id)
         DO UPDATE SET mockup_url = excluded.mockup_url, id = excluded.id`,
      ).bind(mockupId, job.template_id, tile.view, colorId, tile.image_url),
    );
    promoted++;
  }
  if (promoteStmts.length > 0) await db.batch(promoteStmts);

  return context.json({
    promoted,
    skippedUnsupportedView,
    createdPalettes,
    templateId: job.template_id,
  });
});

/**
 * POST /admin/ai-mockups/jobs/:id/tiles/:tileId/retry
 * Regenerate a failed or rejected tile with a tweaked prompt.
 * Body: { notes? } — admin can layer additional constraints on the retry.
 * Returns: { tileId } of the new tile (retry_of points at the old one).
 */
aiMockupsRouter.post("/admin/ai-mockups/jobs/:id/tiles/:tileId/retry", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const db = requireDatabase(context);
  if (!db) return context.json({ error: "DB not configured." }, 503);
  const bucket = context.env.ASSETS as R2Bucket | undefined;
  if (!bucket) return context.json({ error: "Asset storage not configured." }, 503);
  if (!context.env.OPENAI_API_KEY) return context.json({ error: "OPENAI_API_KEY is not set." }, 503);

  const jobId = context.req.param("id");
  const tileId = context.req.param("tileId");
  const body = await context.req.json().catch(() => ({})) as { notes?: string };

  const job = await db.prepare(
    `SELECT id, template_id, config_json FROM garment_generation_jobs WHERE id = ?1`,
  ).bind(jobId).first<{ id: string; template_id: string; config_json: string }>();
  if (!job) return context.json({ error: "Job not found." }, 404);

  const original = await db.prepare(
    `SELECT id, color_hex, view, provider FROM garment_generation_tiles WHERE id = ?1 AND job_id = ?2`,
  ).bind(tileId, jobId).first<{ id: string; color_hex: string; view: string; provider: string }>();
  if (!original) return context.json({ error: "Tile not found." }, 404);

  const parsed = parseJobConfig(JSON.parse(job.config_json));
  if (parsed instanceof Error) return context.json({ error: `Malformed job config: ${parsed.message}` }, 500);
  const mergedNotes = [parsed.notes, body.notes].filter((n): n is string => typeof n === "string" && n.trim().length > 0).join(" ");

  const newTileId = crypto.randomUUID();
  const prompt = buildPrompt({
    garmentType: parsed.garmentType,
    colorHex: original.color_hex,
    view: original.view as GarmentView,
    fabric: parsed.fabric,
    notes: mergedNotes || undefined,
  });

  const { perImageUsd } = await loadCostKnobs(db);

  await db.batch([
    db.prepare(
      `INSERT INTO garment_generation_tiles (id, job_id, color_hex, view, provider, prompt, retry_of, status)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'pending')`,
    ).bind(newTileId, jobId, original.color_hex, original.view, original.provider, prompt, original.id),
    db.prepare(
      `UPDATE garment_generation_jobs SET total_tiles = total_tiles + 1 WHERE id = ?1`,
    ).bind(jobId),
  ]);

  context.executionCtx.waitUntil(processSingleTile(
    db, bucket, context.env.OPENAI_API_KEY, jobId,
    { id: newTileId, color_hex: original.color_hex, view: original.view, prompt },
    perImageUsd,
  ));

  return context.json({ tileId: newTileId });
});

/**
 * DELETE /admin/ai-mockups/jobs/:id
 * Cancel a running job or delete a completed one. CASCADE removes tiles.
 * R2 objects are left to Cloudflare lifecycle rules (not worth a per-key
 * delete round-trip here).
 */
aiMockupsRouter.delete("/admin/ai-mockups/jobs/:id", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const db = requireDatabase(context);
  if (!db) return context.json({ error: "DB not configured." }, 503);

  const jobId = context.req.param("id");
  const result = await db.prepare("DELETE FROM garment_generation_jobs WHERE id = ?1").bind(jobId).run();
  if (!result.meta.changes) return context.json({ error: "Job not found." }, 404);
  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Background job runner                                               */
/* ------------------------------------------------------------------ */

/**
 * Run every tile in a job sequentially (OpenAI rate-limits + Cloudflare
 * Worker CPU caps make parallel calls risky inside a single request).
 * Updates each tile row independently so polling picks up progress.
 */
async function processJob(
  db: D1Database,
  bucket: R2Bucket,
  apiKey: string,
  jobId: string,
  tiles: Array<{ id: string; tile: { id: string; color_hex: string; view: string; prompt: string } }>,
  perImageUsd: number,
): Promise<void> {
  await db.prepare("UPDATE garment_generation_jobs SET status = 'running' WHERE id = ?1").bind(jobId).run();
  for (const { tile } of tiles) {
    await processSingleTile(db, bucket, apiKey, jobId, tile, perImageUsd);
  }
  // Mark the job completed if no tiles are still in flight.
  await db.prepare(
    `UPDATE garment_generation_jobs
     SET status = CASE
           WHEN failed_tiles = total_tiles THEN 'failed'
           WHEN completed_tiles + failed_tiles >= total_tiles THEN 'completed'
           ELSE status
         END,
         completed_at = CASE
           WHEN completed_tiles + failed_tiles >= total_tiles THEN datetime('now')
           ELSE completed_at
         END
     WHERE id = ?1`,
  ).bind(jobId).run();
}

/** Generate one tile, upload, update its row + the parent job counters. */
async function processSingleTile(
  db: D1Database,
  bucket: R2Bucket,
  apiKey: string,
  jobId: string,
  tile: { id: string; color_hex: string; view: string; prompt: string },
  perImageUsd: number,
): Promise<void> {
  await db.prepare(
    "UPDATE garment_generation_tiles SET status = 'running' WHERE id = ?1",
  ).bind(tile.id).run();

  try {
    // Portrait 1024×1536 matches our downstream A4 crop aspect closer than square.
    const result = await generateOpenAIImage(apiKey, {
      prompt: tile.prompt,
      size: "1024x1536",
      quality: "high",
    });
    const imageUrl = await uploadTileToR2(bucket, jobId, tile.id, result.imageBytes);

    await db.batch([
      db.prepare(
        `UPDATE garment_generation_tiles
         SET status = 'completed', image_url = ?2, cost_usd = ?3, completed_at = datetime('now')
         WHERE id = ?1`,
      ).bind(tile.id, imageUrl, perImageUsd),
      db.prepare(
        `UPDATE garment_generation_jobs
         SET completed_tiles = completed_tiles + 1,
             total_cost_usd = total_cost_usd + ?2
         WHERE id = ?1`,
      ).bind(jobId, perImageUsd),
    ]);
  } catch (err) {
    const msg = (err as Error).message?.slice(0, 500) ?? "Unknown error";
    await db.batch([
      db.prepare(
        `UPDATE garment_generation_tiles
         SET status = 'failed', error_message = ?2, completed_at = datetime('now')
         WHERE id = ?1`,
      ).bind(tile.id, msg),
      db.prepare(
        `UPDATE garment_generation_jobs
         SET failed_tiles = failed_tiles + 1
         WHERE id = ?1`,
      ).bind(jobId),
    ]);
  }
}
