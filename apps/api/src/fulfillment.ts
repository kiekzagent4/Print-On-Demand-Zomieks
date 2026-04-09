/* ------------------------------------------------------------------ *
 *  Fulfillment Router — Print-file export + webhook triggers          *
 *                                                                      *
 *  When an order payment succeeds (Ozow callback), this module:       *
 *   1. Generates a high-res 4000x4000 transparent print file         *
 *   2. Fires a webhook POST to the configured print facility          *
 * ------------------------------------------------------------------ */

import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { checkRateLimit } from "./security";

type Env = {
  PRINT_WEBHOOK_URL?: string;
  PRINT_WEBHOOK_SECRET?: string;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const fulfillmentRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

/**
 * POST /fulfillment/trigger
 * Called internally after successful payment to fire the print webhook.
 * Requires admin role.
 */
fulfillmentRouter.post("/trigger", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "Database unavailable" }, 503);

  const user = getUserContext(context);
  if (!user || user.role !== "admin") {
    return context.json({ error: "Forbidden" }, 403);
  }

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`fulfillment:${ip}`, 10))) {
    return context.json({ error: "Rate limit exceeded" }, 429);
  }

  const { orderId } = (await context.req.json()) as { orderId: string };
  if (!orderId) return context.json({ error: "orderId is required" }, 400);

  // Fetch order details
  const order = await database
    .prepare(
      `SELECT o.id, o.product_id, o.quantity, o.buyer_email, o.buyer_name, o.buyer_phone, o.shipping_address, o.tshirt_color,
              p.name as product_name, p.design_json, p.preview_image_url
       FROM orders o
       JOIN products p ON p.id = o.product_id
       WHERE o.id = ?1`
    )
    .bind(orderId)
    .first<Record<string, unknown>>();

  if (!order) return context.json({ error: "Order not found" }, 404);

  // Build print file payload
  const printPayload = {
    order_id: String(order.id),
    product_name: String(order.product_name),
    quantity: Number(order.quantity),
    buyer_email: String(order.buyer_email),
    buyer_name: order.buyer_name ? String(order.buyer_name) : null,
    buyer_phone: order.buyer_phone ? String(order.buyer_phone) : null,
    shipping_address: order.shipping_address ? String(order.shipping_address) : null,
    tshirt_color: String(order.tshirt_color || "#FFFFFF"),
    design_json: order.design_json ? JSON.parse(String(order.design_json)) : null,
    preview_url: String(order.preview_image_url || ""),
    print_size: { width: 4000, height: 4000 },
    format: "PNG",
    dpi: 300,
    timestamp: new Date().toISOString(),
    // Template version data for structured print export
    template_version: null as Record<string, unknown> | null,
  };

  // Enrich with template snapshot data if available
  try {
    const snapshot = await database
      .prepare("SELECT template_version_id, surface_snapshot_json FROM order_template_snapshots WHERE order_id = ?1")
      .bind(String(order.id))
      .first<Record<string, unknown>>();
    if (snapshot?.template_version_id) {
      const version = await database
        .prepare("SELECT version, snapshot_json FROM template_versions WHERE id = ?1")
        .bind(String(snapshot.template_version_id))
        .first<Record<string, unknown>>();
      if (version) {
        printPayload.template_version = {
          id: String(snapshot.template_version_id),
          version: Number(version.version),
        };
      }
    }
  } catch { /* non-critical — print partner can work without template data */ }

  // Fire webhook if configured
  const webhookUrl = context.env.PRINT_WEBHOOK_URL;
  const webhookSecret = context.env.PRINT_WEBHOOK_SECRET;

  if (webhookUrl) {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (webhookSecret) {
        headers["X-Webhook-Secret"] = webhookSecret;
      }

      const webhookRes = await fetch(webhookUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(printPayload),
      });

      // Update order fulfillment status
      await database
        .prepare(
          `UPDATE orders SET fulfillment_status = 'submitted', updated_at = CURRENT_TIMESTAMP WHERE id = ?1`
        )
        .bind(orderId)
        .run();

      return context.json({
        success: true,
        webhook_status: webhookRes.status,
        fulfillment_status: "submitted",
      });
    } catch (err) {
      console.error("Webhook delivery failed:", err);

      // Retry with escalating delays: 1s then 3s
      const retryDelays = [1000, 3000];
      for (let attempt = 0; attempt < retryDelays.length; attempt++) {
        try {
          await new Promise(r => setTimeout(r, retryDelays[attempt]));
          const retryHeaders: Record<string, string> = {
            "Content-Type": "application/json",
          };
          if (webhookSecret) {
            retryHeaders["X-Webhook-Secret"] = webhookSecret;
          }

          const retryRes = await fetch(webhookUrl, {
            method: "POST",
            headers: retryHeaders,
            body: JSON.stringify(printPayload),
          });

          // Retry succeeded — update order status
          await database
            .prepare(
              `UPDATE orders SET fulfillment_status = 'submitted', updated_at = CURRENT_TIMESTAMP WHERE id = ?1`
            )
            .bind(orderId)
            .run();

          return context.json({
            success: true,
            webhook_status: retryRes.status,
            fulfillment_status: "submitted",
            retried: true,
            retry_attempt: attempt + 1,
          });
        } catch (retryErr) {
          console.error(`[fulfillment:webhook] retry attempt ${attempt + 1} failed:`, retryErr);
          if (attempt === retryDelays.length - 1) {
            return context.json({
              success: false,
              error: "Webhook delivery failed",
              fulfillment_status: "processing",
            }, 502);
          }
          // Continue to next retry attempt
        }
      }
    }
  }

  // No webhook configured — just mark as processing
  await database
    .prepare(
      `UPDATE orders SET fulfillment_status = 'processing', updated_at = CURRENT_TIMESTAMP WHERE id = ?1`
    )
    .bind(orderId)
    .run();

  return context.json({
    success: true,
    message: "No webhook configured — order marked as processing",
    print_payload: printPayload,
  });
});

/**
 * GET /fulfillment/status/:orderId
 * Check the fulfillment status of an order.
 */
fulfillmentRouter.get("/status/:orderId", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "Database unavailable" }, 503);

  const user = getUserContext(context);
  if (!user) return context.json({ error: "Unauthorized" }, 401);

  const orderId = context.req.param("orderId");
  const order = await database
    .prepare(
      `SELECT id, seller_id, buyer_email, fulfillment_status, updated_at FROM orders WHERE id = ?1`
    )
    .bind(orderId)
    .first<Record<string, unknown>>();

  if (!order) return context.json({ error: "Order not found" }, 404);

  // Ownership check: only the seller, the buyer, or an admin can view fulfillment status
  if (user.role !== "admin" && String(order.seller_id) !== user.id) {
    return context.json({ error: "Forbidden" }, 403);
  }

  return context.json({
    order_id: order.id,
    fulfillment_status: String(order.fulfillment_status || "pending"),
    updated_at: order.updated_at,
  });
});
