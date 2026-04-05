/**
 * Admin Garment Source Generation API (P8)
 *
 * Allows admin to generate blank garment source images via AI,
 * validate them, and feed approved results into the mockup bundle pipeline.
 */

import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { checkRateLimit } from "../security";
import {
  buildGarmentPrompt,
  buildNegativePrompt,
  buildGenerationMetadata,
  getProvider,
  type GarmentGenerationInput,
  type GarmentType,
  type GarmentView,
  type GarmentFit,
} from "./garment-prompts";
import { draftAssetKey } from "./bundle-storage";

type Variables = {
  user: { id: string; role: "buyer" | "seller" | "admin" };
};

export const garmentGenRouter = new Hono<{ Variables: Variables }>();

/* ------------------------------------------------------------------ */
/*  POST /admin/templates/:id/generate-source — Generate garment image */
/* ------------------------------------------------------------------ */
garmentGenRouter.post("/admin/templates/:id/generate-source", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const user = getUserContext(context);
  if (!(await checkRateLimit(`garment-gen:${user.id}`, 5, 60_000))) {
    return context.json({ error: "Too many generation requests. Please wait." }, 429);
  }

  const templateId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  // Verify template exists
  const template = await database
    .prepare("SELECT id, name, category FROM product_templates WHERE id = ?1")
    .bind(templateId)
    .first();
  if (!template) return context.json({ error: "Template not found." }, 404);

  const body = await context.req.json<{
    view: GarmentView;
    colorName: string;
    colorHex: string;
    productType?: GarmentType;
    fit?: GarmentFit;
    fabricNotes?: string;
  }>();

  if (!body.view || !body.colorName || !body.colorHex) {
    return context.json({ error: "view, colorName, and colorHex are required." }, 400);
  }

  const input: GarmentGenerationInput = {
    productType: body.productType || (String(template.category || "tshirt") as GarmentType),
    view: body.view,
    colorName: body.colorName,
    colorHex: body.colorHex,
    fit: body.fit,
    fabricNotes: body.fabricNotes,
  };

  // Get AI provider
  const env = context.env as Record<string, unknown>;
  const providerConfig = getProvider(env);
  if (!providerConfig) {
    return context.json({ error: "No AI image generation provider configured. Set OPENAI_API_KEY." }, 503);
  }

  const { provider, apiKey } = providerConfig;
  const prompt = buildGarmentPrompt(input);
  const negativePrompt = buildNegativePrompt();

  console.log(`[garment-gen] Generating ${input.view} ${input.colorName} ${input.productType} via ${provider.name}`);

  // Generate image
  const result = await provider.generate(prompt, negativePrompt, {
    width: 1024,
    height: 1024,
    quality: "hd",
    style: "natural",
    apiKey,
  });

  if (result.error || (!result.imageUrl && !result.imageData)) {
    return context.json({
      error: result.error || "Image generation failed.",
      prompt,
      provider: provider.name,
    }, 500);
  }

  // Download the generated image and store in R2
  const bucket = env.ASSETS as R2Bucket | undefined;
  let r2Key = "";
  let publicUrl = "";
  const jobId = crypto.randomUUID();

  // Store the generated image in R2 (handle both URL and base64 responses)
  try {
    let imageBuffer: ArrayBuffer | null = null;

    if (result.imageData) {
      // gpt-image-1 returns base64-decoded ArrayBuffer directly
      imageBuffer = result.imageData;
    } else if (result.imageUrl) {
      // DALL-E 3 returns a temporary URL — download it
      const imgRes = await fetch(result.imageUrl);
      if (!imgRes.ok) {
        return context.json({ error: "Failed to download generated image." }, 500);
      }
      imageBuffer = await imgRes.arrayBuffer();
    }

    if (imageBuffer && bucket) {
      r2Key = `garment-gen/${templateId}/${jobId}.png`;
      await bucket.put(r2Key, imageBuffer, {
        httpMetadata: { contentType: "image/png" },
        customMetadata: {
          templateId,
          view: input.view,
          colorName: input.colorName,
          provider: provider.name,
          model: result.model,
        },
      });
      publicUrl = `/bundle-assets/${r2Key}`;
    }
  } catch (err) {
    console.error("[garment-gen] Failed to store image:", err);
    return context.json({ error: "Failed to store generated image." }, 500);
  }

  // Record generation in DB
  const metadata = buildGenerationMetadata(input, provider.name, result.model);

  try {
    await database
      .prepare(
        `INSERT INTO ai_generation_log (id, seller_id, model, provider, prompt, credits_used, cost_usd, cost_zar, status, model_id, model_label, format, image_url, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 0, 0, 0, 'completed', ?6, ?7, 'png', ?8, datetime('now'))`
      )
      .bind(
        jobId, user.id, result.model, provider.name, prompt,
        result.model, `${provider.name}/${result.model}`,
        publicUrl || result.imageUrl || "",
      )
      .run();
  } catch { /* non-critical logging */ }

  return context.json({
    ok: true,
    jobId,
    imageUrl: publicUrl || result.imageUrl,
    r2Key: r2Key || null,
    provider: provider.name,
    model: result.model,
    prompt,
    revisedPrompt: result.revisedPrompt || null,
    metadata,
  }, 201);
});

/* ------------------------------------------------------------------ */
/*  POST /admin/templates/:id/accept-source — Accept and use as bundle */
/* ------------------------------------------------------------------ */
garmentGenRouter.post("/admin/templates/:id/accept-source", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const templateId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const bucket = (context.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;

  const body = await context.req.json<{
    sourceR2Key: string;
    viewName: string;
    colorId?: string;
    colorHex?: string;
  }>();

  if (!body.sourceR2Key || !body.viewName) {
    return context.json({ error: "sourceR2Key and viewName are required." }, 400);
  }

  // Copy from generation path to bundle draft path
  const draftKey = draftAssetKey(templateId, body.viewName, "source", body.colorHex || undefined);
  const assetId = crypto.randomUUID();

  if (bucket) {
    try {
      const obj = await bucket.get(body.sourceR2Key);
      if (!obj) {
        return context.json({ error: "Source image not found in storage." }, 404);
      }
      await bucket.put(draftKey, obj.body, {
        httpMetadata: obj.httpMetadata,
        customMetadata: { ...obj.customMetadata, accepted: "true" },
      });
    } catch (err) {
      return context.json({ error: "Failed to copy source image to bundle." }, 500);
    }
  }

  // Upsert into bundle_assets with proper variant_scope
  const variantScope = body.colorId ? `color:${body.colorId}` : "base";
  await database
    .prepare(
      `INSERT INTO bundle_assets (id, template_id, view_name, asset_type, variant_scope, color_id, color_hex, r2_key, mime_type, created_at)
       VALUES (?1, ?2, ?3, 'source', ?4, ?5, ?6, ?7, 'image/png', datetime('now'))
       ON CONFLICT(template_id, view_name, asset_type, variant_scope) DO UPDATE SET
         r2_key = excluded.r2_key, color_hex = excluded.color_hex, created_at = excluded.created_at`
    )
    .bind(assetId, templateId, body.viewName, variantScope, body.colorId || null, body.colorHex || null, draftKey)
    .run();

  return context.json({
    ok: true,
    assetId,
    r2Key: draftKey,
    message: `Source image accepted for ${body.viewName} view.`,
  });
});
