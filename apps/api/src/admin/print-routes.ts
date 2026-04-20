/**
 * Admin Print File Routes
 *
 * Features: download, regenerate, status dashboard, partner delivery
 */

import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import {
  getPrintJobManifest,
  updatePrintJobFiles,
  logPrintEvent,
  printFileR2Key,
  generatePlacementSpec,
  deliverPrintFilesToPartner,
  type PrintFileManifest,
} from "../print-export";

type Variables = {
  user: { id: string; role: "buyer" | "seller" | "admin" };
};

export const printRoutes = new Hono<{ Variables: Variables }>();

/* ------------------------------------------------------------------ */
/*  GET /admin/orders/:id/print-manifest — Get print file status       */
/* ------------------------------------------------------------------ */
printRoutes.get("/admin/orders/:id/print-manifest", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const orderId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const apiBase = String((context.env as Record<string, unknown>).API_BASE_URL || "");
  const manifest = await getPrintJobManifest(orderId, database, apiBase);

  if (!manifest) {
    return context.json({ error: "Order not found." }, 404);
  }

  return context.json(manifest);
});

/* ------------------------------------------------------------------ */
/*  POST /admin/orders/:id/print-files/upload — Upload generated file  */
/*  (Called by browser after client-side rendering)                     */
/* ------------------------------------------------------------------ */
printRoutes.post("/admin/orders/:id/print-files/upload", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const orderId = context.req.param("id");
  const user = getUserContext(context);
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const bucket = (context.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;

  const formData = await context.req.formData();
  const file = formData.get("file");
  const filename = String(formData.get("filename") || "");

  if (!(file instanceof File) || !filename) {
    return context.json({ error: "file and filename are required." }, 400);
  }

  // Max 50MB per file
  if (file.size > 50 * 1024 * 1024) {
    return context.json({ error: "File exceeds 50MB limit." }, 400);
  }

  const r2Key = printFileR2Key(orderId, filename);

  // Upload to R2
  if (bucket) {
    const arrayBuffer = await file.arrayBuffer();
    await bucket.put(r2Key, arrayBuffer, {
      httpMetadata: { contentType: file.type || "application/octet-stream" },
      customMetadata: { orderId, filename, uploadedBy: user.id },
    });
  }

  // Update print job with file reference
  await updatePrintJobFiles(orderId, { [filename]: r2Key }, "processing", database);

  // Log event
  await logPrintEvent(orderId, "print_files_generating", user.id, { filename, size: file.size }, database);

  return context.json({ ok: true, r2Key, filename });
});

/* ------------------------------------------------------------------ */
/*  POST /admin/orders/:id/print-files/complete — Mark generation done */
/* ------------------------------------------------------------------ */
printRoutes.post("/admin/orders/:id/print-files/complete", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const orderId = context.req.param("id");
  const user = getUserContext(context);
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  await updatePrintJobFiles(orderId, {}, "completed", database);
  await logPrintEvent(orderId, "print_files_generated", user.id, null, database);

  // Check if we should deliver to partner
  const partnerWebhookUrl = String((context.env as Record<string, unknown>).PRINT_WEBHOOK_URL || "");
  if (partnerWebhookUrl) {
    const apiBase = String((context.env as Record<string, unknown>).API_BASE_URL || "");
    const manifest = await getPrintJobManifest(orderId, database, apiBase);
    if (manifest) {
      const webhookSecret = String((context.env as Record<string, unknown>).PRINT_WEBHOOK_SECRET || "");
      context.executionCtx.waitUntil(
        deliverPrintFilesToPartner(orderId, partnerWebhookUrl, manifest, webhookSecret)
          .then((result) => {
            if (result.ok) {
              logPrintEvent(orderId, "print_files_sent_to_partner", null, { webhookUrl: partnerWebhookUrl }, database);
            }
          })
      );
    }
  }

  return context.json({ ok: true, status: "completed" });
});

/* ------------------------------------------------------------------ */
/*  POST /admin/orders/:id/regenerate-print — Re-generate print files  */
/* ------------------------------------------------------------------ */
printRoutes.post("/admin/orders/:id/regenerate-print", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const orderId = context.req.param("id");
  const user = getUserContext(context);
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const bucket = (context.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;

  // Get existing file refs and delete from R2
  const snapshot = await database
    .prepare("SELECT asset_refs_json FROM order_template_snapshots WHERE order_id = ?1")
    .bind(orderId)
    .first<Record<string, unknown>>();

  if (snapshot?.asset_refs_json) {
    try {
      const refs = JSON.parse(String(snapshot.asset_refs_json));
      if (bucket) {
        for (const r2Key of Object.values(refs)) {
          try { await bucket.delete(String(r2Key)); } catch { /* ignore */ }
        }
      }
    } catch { /* ignore */ }
  }

  // Reset status
  await database
    .prepare("UPDATE order_template_snapshots SET export_status = 'pending', asset_refs_json = '{}' WHERE order_id = ?1")
    .bind(orderId)
    .run();

  await logPrintEvent(orderId, "print_files_regenerated", user.id, null, database);

  return context.json({ ok: true, message: "Print files cleared. Ready for re-generation." });
});

/* ------------------------------------------------------------------ */
/*  GET /admin/orders/:id/placement-spec — Design placement spec       */
/* ------------------------------------------------------------------ */
printRoutes.get("/admin/orders/:id/placement-spec", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const orderId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const order = await database
    .prepare("SELECT tshirt_color, tshirt_size, product_id FROM orders WHERE id = ?1")
    .bind(orderId)
    .first<Record<string, unknown>>();
  if (!order) return context.json({ error: "Order not found." }, 404);

  const product = await database
    .prepare("SELECT template_id FROM products WHERE id = ?1")
    .bind(String(order.product_id))
    .first<Record<string, unknown>>();

  // Get safezone and product type from template or default
  let safezone = { x: 170, y: 110, width: 160, height: 226 };
  let productType = "tshirt";
  if (product?.template_id) {
    const [view, template] = await Promise.all([
      database
        .prepare("SELECT safezone_json FROM product_views WHERE template_id = ?1 AND view_name = 'front'")
        .bind(String(product.template_id))
        .first<Record<string, unknown>>(),
      database
        .prepare("SELECT category FROM product_templates WHERE id = ?1")
        .bind(String(product.template_id))
        .first<Record<string, unknown>>(),
    ]);
    if (view?.safezone_json) {
      try { safezone = JSON.parse(String(view.safezone_json)); } catch { /* ignore */ }
    }
    if (template?.category) {
      productType = String(template.category);
    }
  }

  const spec = generatePlacementSpec(
    productType,
    String(order.tshirt_color || "#FFFFFF"),
    String(order.tshirt_size || "M"),
    safezone,
  );

  return context.json(spec);
});

/* ------------------------------------------------------------------ */
/*  GET /admin/print-dashboard — Print file status overview            */
/* ------------------------------------------------------------------ */
printRoutes.get("/admin/print-dashboard", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const [pending, completed, failed, total] = await Promise.all([
    database.prepare("SELECT COUNT(*) as count FROM order_template_snapshots WHERE export_status = 'pending'").first<Record<string, number>>(),
    database.prepare("SELECT COUNT(*) as count FROM order_template_snapshots WHERE export_status = 'completed'").first<Record<string, number>>(),
    database.prepare("SELECT COUNT(*) as count FROM order_template_snapshots WHERE export_status = 'failed'").first<Record<string, number>>(),
    database.prepare("SELECT COUNT(*) as count FROM order_template_snapshots").first<Record<string, number>>(),
  ]);

  // Recent orders needing print files
  const recentPending = await database
    .prepare(`
      SELECT ots.order_id, o.order_ref, o.tshirt_color, o.tshirt_size, o.created_at, ots.export_status
      FROM order_template_snapshots ots
      JOIN orders o ON o.id = ots.order_id
      WHERE ots.export_status IN ('pending', 'processing')
      ORDER BY o.created_at DESC LIMIT 20
    `)
    .all();

  return context.json({
    counts: {
      pending: Number(pending?.count || 0),
      completed: Number(completed?.count || 0),
      failed: Number(failed?.count || 0),
      total: Number(total?.count || 0),
    },
    recentPending: recentPending.results || [],
  });
});

/* ------------------------------------------------------------------ */
/*  GET /print-files/:orderId/:filename — Serve print files from R2    */
/* ------------------------------------------------------------------ */
printRoutes.get("/print-files/:orderId/:filename", async (context) => {
  // Admin or partner auth required
  const user = getUserContext(context);
  if (!user?.id || user.id === "guest-user") {
    return context.json({ error: "Authentication required." }, 401);
  }

  const orderId = context.req.param("orderId");
  const filename = context.req.param("filename");
  const r2Key = printFileR2Key(orderId, filename);

  const bucket = (context.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;
  if (!bucket) return context.json({ error: "Storage not configured." }, 503);

  const object = await bucket.get(r2Key);
  if (!object) return new Response("File not found", { status: 404 });

  const headers = new Headers();
  headers.set("Content-Type", object.httpMetadata?.contentType || "application/octet-stream");
  headers.set("Content-Disposition", `attachment; filename="${filename}"`);
  headers.set("Cache-Control", "private, max-age=3600");

  // Log download event
  const database = requireDatabase(context);
  if (database) {
    logPrintEvent(orderId, "print_files_downloaded", user.id, { filename }, database)
      .catch((err) => console.warn("[print:event-log] failed:", orderId, String(err)));
  }

  return new Response(object.body, { headers });
});
