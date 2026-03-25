import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { checkRateLimit } from "./security";

// Cloudflare Workers extends CacheStorage with a `default` property
declare const caches: CacheStorage & { default: Cache };

type Env = {
  DB?: D1Database;
  ASSETS?: R2Bucket;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const assetsRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

function sanitizeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 120) || "upload";
}

function bufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i += 8192) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 8192)));
  }
  return btoa(binary);
}

assetsRouter.post("/seller/assets", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  // S17: Rate limit uploads — 10 per minute per user
  const user = getUserContext(context);
  if (!(await checkRateLimit(`asset-upload:${user.id}`, 10))) {
    return context.json({ error: "Too many uploads. Please wait a moment." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const bucket = context.env.ASSETS;

  const formData = await context.req.formData();
  const fileValue = formData.get("file");

  if (!(fileValue instanceof File)) {
    return context.json({ error: "Upload requires a file field named 'file'." }, 400);
  }

  const maxSize = 10 * 1024 * 1024;
  if (fileValue.size > maxSize) {
    return context.json({ error: "File exceeds 10MB limit." }, 400);
  }

  const contentType = fileValue.type || "application/octet-stream";
  if (!contentType.startsWith("image/")) {
    return context.json({ error: "Only image uploads are supported." }, 400);
  }

  // Verify magic bytes match declared MIME type to prevent spoofed uploads
  const headerBytes = new Uint8Array(await fileValue.slice(0, 12).arrayBuffer());
  const isMagicValid =
    // PNG: 89 50 4E 47
    (contentType === "image/png" && headerBytes[0] === 0x89 && headerBytes[1] === 0x50 && headerBytes[2] === 0x4e && headerBytes[3] === 0x47) ||
    // JPEG: FF D8 FF
    (contentType === "image/jpeg" && headerBytes[0] === 0xff && headerBytes[1] === 0xd8 && headerBytes[2] === 0xff) ||
    // GIF: 47 49 46 38
    (contentType === "image/gif" && headerBytes[0] === 0x47 && headerBytes[1] === 0x49 && headerBytes[2] === 0x46 && headerBytes[3] === 0x38) ||
    // WebP: RIFF....WEBP
    (contentType === "image/webp" && headerBytes[0] === 0x52 && headerBytes[1] === 0x49 && headerBytes[2] === 0x46 && headerBytes[3] === 0x46 && headerBytes[8] === 0x57 && headerBytes[9] === 0x45 && headerBytes[10] === 0x42 && headerBytes[11] === 0x50) ||
    // SVG: allow text-based (check for < in first bytes)
    (contentType === "image/svg+xml" && (headerBytes[0] === 0x3c || headerBytes[0] === 0xef));
  if (!isMagicValid) {
    return context.json({ error: "File content does not match declared image type." }, 400);
  }

  // S15: Per-seller storage quota (500MB default) — admins are exempt
  if (user.role !== "admin") {
    const MAX_STORAGE_BYTES = 500 * 1024 * 1024;
    const storageUsed = await database
      .prepare(`SELECT COALESCE(SUM(size_bytes), 0) AS total FROM seller_assets WHERE seller_id = ?1`)
      .bind(user.id)
      .first<{ total: number }>();

    if ((storageUsed?.total || 0) + fileValue.size > MAX_STORAGE_BYTES) {
      return context.json({ error: `Storage quota exceeded. You have used ${Math.round((storageUsed?.total || 0) / 1024 / 1024)}MB of ${MAX_STORAGE_BYTES / 1024 / 1024}MB.` }, 400);
    }
  }

  const assetId = crypto.randomUUID();
  const safeName = sanitizeFileName(fileValue.name || "image");
  const r2Key = `${user.id}/${assetId}-${safeName}`;
  const fileBytes = await fileValue.arrayBuffer();

  // Store in R2 if available; otherwise store base64 in DB (dev fallback)
  let storedInR2 = false;
  if (bucket) {
    await bucket.put(r2Key, fileBytes, { httpMetadata: { contentType } });
    storedInR2 = true;
  }

  await database
    .prepare(
      `
      INSERT OR IGNORE INTO sellers (id, email, role)
      VALUES (?1, ?2, 'seller')
      `
    )
    .bind(user.id, `${user.id}@zomieks.local`)
    .run();

  // Convert to base64 for DB-only storage
  const base64Data = storedInR2 ? null : bufferToBase64(fileBytes);

  await database
    .prepare(
      `
      INSERT INTO seller_assets (id, seller_id, r2_key, file_name, content_type, size_bytes, data_base64)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
      `
    )
    .bind(assetId, user.id, r2Key, safeName, contentType, fileValue.size, base64Data)
    .run();

  return context.json(
    {
      assetId,
      assetUrl: `/assets/${assetId}`,
      fileName: safeName,
      contentType,
      sizeBytes: fileValue.size
    },
    201
  );
});

assetsRouter.get("/seller/assets", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const results = await database
    .prepare(
      `
      SELECT id, file_name, content_type, size_bytes, created_at
      FROM seller_assets
      WHERE seller_id = ?1
      ORDER BY created_at DESC
      `
    )
    .bind(user.id)
    .all();

  const assets = (results.results || []).map((row) => {
    const value = row as Record<string, unknown>;
    return {
      id: String(value.id),
      fileName: String(value.file_name),
      contentType: String(value.content_type),
      sizeBytes: Number(value.size_bytes),
      createdAt: String(value.created_at),
      assetUrl: `/assets/${String(value.id)}`
    };
  });

  return context.json({ assets });
});

assetsRouter.delete("/seller/assets/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const bucket = context.env.ASSETS;

  const user = getUserContext(context);
  const id = context.req.param("id");

  const asset = await database
    .prepare(
      `
      SELECT r2_key
      FROM seller_assets
      WHERE id = ?1 AND seller_id = ?2
      `
    )
    .bind(id, user.id)
    .first<Record<string, unknown>>();

  if (!asset) {
    return context.json({ error: "Asset not found." }, 404);
  }

  if (bucket) {
    try { await bucket.delete(String(asset.r2_key)); } catch (err) { console.error("[assets:r2-delete] failed:", (err as Error)?.message || err); }
  }

  await database
    .prepare(
      `
      DELETE FROM seller_assets
      WHERE id = ?1 AND seller_id = ?2
      `
    )
    .bind(id, user.id)
    .run();

  return context.json({ ok: true });
});

assetsRouter.get("/assets/:id", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const bucket = context.env.ASSETS;

  // Check Cloudflare edge cache first
  const cache = caches.default;
  const cacheKey = new Request(context.req.url, { method: "GET" });
  const cachedResponse = await cache.match(cacheKey);
  if (cachedResponse) {
    // Set on context.res so Hono middleware chain (security headers) still applies
    context.res = new Response(cachedResponse.body, cachedResponse);
    return context.res;
  }

  const id = context.req.param("id");
  const asset = await database
    .prepare(
      `
      SELECT r2_key, content_type, data_base64
      FROM seller_assets
      WHERE id = ?1
      `
    )
    .bind(id)
    .first<Record<string, unknown>>();

  if (!asset) {
    return context.json({ error: "Asset not found." }, 404);
  }

  const contentType = String(asset.content_type || "application/octet-stream");
  const cacheHeaders = {
    "content-type": contentType,
    "cache-control": "public, max-age=31536000, immutable",
    "access-control-allow-origin": "*",
    "etag": `"${id}"`,
  };

  // Support conditional requests (304 Not Modified)
  const ifNoneMatch = context.req.header("If-None-Match");
  if (ifNoneMatch === `"${id}"`) {
    return new Response(null, { status: 304, headers: cacheHeaders });
  }

  // Try R2 first
  if (bucket) {
    const object = await bucket.get(String(asset.r2_key));
    if (object?.body) {
      const response = new Response(object.body, { headers: cacheHeaders });
      // Store in edge cache (non-blocking)
      context.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    }
  }

  // Fallback: serve from base64 in DB (dev mode)
  const base64 = asset.data_base64 ? String(asset.data_base64) : null;
  if (base64) {
    const binary = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const response = new Response(binary, { headers: cacheHeaders });
    context.executionCtx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  }

  return context.json({ error: "Asset content not found." }, 404);
});
