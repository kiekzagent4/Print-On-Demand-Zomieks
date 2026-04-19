import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { hashPassword, createJWT, createRefreshToken } from "../security";
import { setAuthCookies } from "../cookies";
import { zarToCents } from "../money";

type SandboxEnv = {
  JWT_SECRET?: string;
  DB?: D1Database;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const sandboxRouter = new Hono<{ Bindings: SandboxEnv; Variables: Variables }>();

/* ------------------------------------------------------------------ */
/*  POST /admin/sandbox — Create a sandbox seller account              */
/* ------------------------------------------------------------------ */
sandboxRouter.post("/admin/sandbox", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    name: string;
    email: string;
    password: string;
    storeSlug: string;
    product?: { name: string; price: number };
    scenario?: "week1" | "month1" | "established";
  }>();

  if (!body.name || !body.email || !body.password || !body.storeSlug) {
    return context.json({ error: "name, email, password, and storeSlug are required." }, 400);
  }

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(body.password);
  const now = new Date().toISOString();

  try {
    // Create seller with is_sandbox = true
    // kyc_status CHECK constraint only allows: pending, approved, rejected
    await database
      .prepare(
        `INSERT INTO sellers (id, email, name, store_slug, password_hash, role, is_sandbox, kyc_status, is_email_verified, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 'seller', TRUE, 'approved', TRUE, ?6)`
      )
      .bind(id, body.email.toLowerCase().trim(), body.name, body.storeSlug.toLowerCase().trim(), passwordHash, now)
      .run();

    // Create subscription (Pro plan for demo)
    await database
      .prepare(
        `INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit, current_period_end)
         VALUES (?1, 'pro', 'active', 'monthly', 299, 500, datetime('now', '+1 year'))`
      )
      .bind(id)
      .run();

    // Create balance
    await database
      .prepare(
        `INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount)
         VALUES (?1, 0, 0)`
      )
      .bind(id)
      .run();

    // Create storefront settings with proper defaults
    const defaultMenu = JSON.stringify({ items: [{ label: "Home", url: "/" }, { label: "Products", url: "/products" }, { label: "Track Order", url: "/track" }] });
    const defaultBanner = JSON.stringify({ headline: body.name, subheadline: "Welcome to our store" });
    const defaultProducts = JSON.stringify({ title: "Our Products", columns: 3 });
    const defaultFooter = JSON.stringify({ text: `\u00A9 ${new Date().getFullYear()} ${body.name}` });
    await database
      .prepare(
        `INSERT OR IGNORE INTO storefront_settings (seller_id, menu_json, banner_json, products_json, footer_json)
         VALUES (?1, ?2, ?3, ?4, ?5)`
      )
      .bind(id, defaultMenu, defaultBanner, defaultProducts, defaultFooter)
      .run();

    // Create hero product if provided
    const productId = crypto.randomUUID();
    const productName = body.product?.name || "Custom T-Shirt";
    const productPrice = body.product?.price || 350;
    const productMarkup = Math.round(productPrice - 231); // base cost ~231 ZAR
    if (body.product?.name) {
      await database
        .prepare(
          `INSERT INTO products (id, seller_id, name, base_price, markup, status, created_at)
           VALUES (?1, ?2, ?3, 231, ?4, 'published', ?5)`
        )
        .bind(productId, id, productName, productMarkup, now)
        .run();
    }

    // Create sandbox overrides with default fake data matching /seller/analytics response
    const defaultAnalytics = {
      totalRevenue: 18650,
      totalEarnings: 8715,
      totalOrders: 47,
      totalProducts: 12,
      averageOrderValue: 396.81,
      conversionRate: 2.4,
      topProducts: [
        { name: productName, sales: 18, revenue: 5580 },
        { name: "Summer Collection Tee", sales: 12, revenue: 4440 },
        { name: "Sunset Vibes", sales: 9, revenue: 2790 },
      ],
      revenueOverTime: [
        { date: "2026-03-28", revenue: 1240, orders: 4 },
        { date: "2026-03-29", revenue: 2100, orders: 6 },
        { date: "2026-03-30", revenue: 1860, orders: 5 },
        { date: "2026-03-31", revenue: 3200, orders: 9 },
        { date: "2026-04-01", revenue: 2450, orders: 7 },
        { date: "2026-04-02", revenue: 4100, orders: 10 },
        { date: "2026-04-03", revenue: 3700, orders: 6 },
      ],
      ordersByStatus: [
        { status: "paid", count: 12 },
        { status: "processing", count: 8 },
        { status: "shipped", count: 15 },
        { status: "delivered", count: 10 },
        { status: "cancelled", count: 2 },
      ],
    };

    const defaultFinances = {
      availableBalance: 4250,
      pendingBalance: 1380,
      totalWithdrawn: 3085,
      lifetimeEarnings: 8715,
    };

    await database
      .prepare(
        `INSERT OR IGNORE INTO sandbox_overrides (seller_id, analytics_json, finances_json)
         VALUES (?1, ?2, ?3)`
      )
      .bind(id, JSON.stringify(defaultAnalytics), JSON.stringify(defaultFinances))
      .run();

    return context.json({
      ok: true,
      seller: { id, name: body.name, email: body.email, storeSlug: body.storeSlug },
      product: body.product ? { id: productId, name: productName, price: productPrice } : null,
    }, 201);
  } catch (err: unknown) {
    if (err instanceof Error && err.message?.includes("UNIQUE constraint")) {
      return context.json({ error: "Email or store slug already exists." }, 409);
    }
    console.error("Failed to create sandbox seller:", err);
    return context.json({ error: "Failed to create sandbox seller." }, 500);
  }
});

/* ------------------------------------------------------------------ */
/*  GET /admin/sandbox — List all sandbox sellers                      */
/* ------------------------------------------------------------------ */
sandboxRouter.get("/admin/sandbox", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const result = await database
    .prepare(
      `SELECT s.id, s.name, s.email, s.store_slug, s.kyc_status, s.created_at,
              so.analytics_json, so.finances_json
       FROM sellers s
       LEFT JOIN sandbox_overrides so ON so.seller_id = s.id
       WHERE s.is_sandbox = TRUE
       ORDER BY s.created_at DESC`
    )
    .all();

  return context.json({ sellers: result.results || [] });
});

/* ------------------------------------------------------------------ */
/*  GET /admin/sandbox/:sellerId — Get sandbox overrides               */
/* ------------------------------------------------------------------ */
sandboxRouter.get("/admin/sandbox/:sellerId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");

  // Gate on is_sandbox so this endpoint never surfaces real-seller data
  // (and sandbox_overrides) just because an admin hit the route. The PUT
  // sibling already enforces this; keep them symmetric.
  const seller = await database
    .prepare("SELECT id, name, email, store_slug, is_sandbox FROM sellers WHERE id = ?1 AND is_sandbox = 1")
    .bind(sellerId)
    .first();
  if (!seller) return context.json({ error: "Sandbox seller not found." }, 404);

  const overrides = await database
    .prepare("SELECT analytics_json, finances_json FROM sandbox_overrides WHERE seller_id = ?1")
    .bind(sellerId)
    .first<Record<string, unknown>>();

  let analytics = {};
  let finances = {};
  try {
    if (overrides?.analytics_json) analytics = JSON.parse(String(overrides.analytics_json));
    if (overrides?.finances_json) finances = JSON.parse(String(overrides.finances_json));
  } catch { /* ignore parse errors */ }

  return context.json({ seller, analytics, finances });
});

/* ------------------------------------------------------------------ */
/*  PUT /admin/sandbox/:sellerId — Update sandbox overrides            */
/* ------------------------------------------------------------------ */
sandboxRouter.put("/admin/sandbox/:sellerId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const body = await context.req.json<{
    analytics?: Record<string, unknown>;
    finances?: Record<string, unknown>;
  }>();

  // Verify seller is sandbox
  const seller = await database
    .prepare("SELECT id, is_sandbox FROM sellers WHERE id = ?1")
    .bind(sellerId)
    .first<Record<string, unknown>>();
  if (!seller) return context.json({ error: "Seller not found." }, 404);
  if (!seller.is_sandbox) return context.json({ error: "Seller is not a sandbox account." }, 400);

  // Update sandbox overrides
  await database
    .prepare(
      `INSERT INTO sandbox_overrides (seller_id, analytics_json, finances_json, updated_at)
       VALUES (?1, ?2, ?3, CURRENT_TIMESTAMP)
       ON CONFLICT(seller_id) DO UPDATE SET
         analytics_json = ?2,
         finances_json = ?3,
         updated_at = CURRENT_TIMESTAMP`
    )
    .bind(sellerId, JSON.stringify(body.analytics || {}), JSON.stringify(body.finances || {}))
    .run();

  // Also update seller_balances to match finance overrides
  if (body.finances) {
    const f = body.finances as Record<string, number>;
    if (f.availableBalance !== undefined || f.pendingBalance !== undefined) {
      await database
        .prepare(
          `UPDATE seller_balances SET
            available_amount = COALESCE(?2, available_amount),
            pending_amount = COALESCE(?3, pending_amount),
            updated_at = CURRENT_TIMESTAMP
          WHERE seller_id = ?1`
        )
        .bind(
          sellerId,
          f.availableBalance !== undefined ? zarToCents(f.availableBalance) : null,
          f.pendingBalance !== undefined ? zarToCents(f.pendingBalance) : null,
        )
        .run();
    }
  }

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  PUT /admin/sandbox/:sellerId/toggle — Enable/disable sandbox mode  */
/* ------------------------------------------------------------------ */
sandboxRouter.put("/admin/sandbox/:sellerId/toggle", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const body = await context.req.json<{ enabled: boolean }>();

  await database
    .prepare("UPDATE sellers SET is_sandbox = ?1 WHERE id = ?2")
    .bind(body.enabled ? 1 : 0, sellerId)
    .run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  POST /admin/sandbox/:sellerId/impersonate — Quick login as seller  */
/* ------------------------------------------------------------------ */
sandboxRouter.post("/admin/sandbox/:sellerId/impersonate", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const seller = await database
    .prepare("SELECT id, email, name, store_slug, is_sandbox FROM sellers WHERE id = ?1")
    .bind(sellerId)
    .first<Record<string, unknown>>();

  if (!seller) return context.json({ error: "Seller not found." }, 404);
  if (!seller.is_sandbox) return context.json({ error: "Can only impersonate sandbox sellers." }, 403);

  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);

  const token = await createJWT(
    { sub: String(seller.id), role: "seller", email: String(seller.email), name: String(seller.name || ""), storeSlug: String(seller.store_slug || "") },
    jwtSecret,
  );
  const refreshToken = await createRefreshToken({ sub: String(seller.id), role: "seller" }, jwtSecret);

  // Set auth cookies so the seller dashboard auto-authenticates
  setAuthCookies(context, token, refreshToken);

  return context.json({
    token,
    refreshToken,
    user: {
      id: String(seller.id),
      email: String(seller.email),
      role: "seller",
      name: String(seller.name || ""),
      storeSlug: String(seller.store_slug || ""),
      isEmailVerified: true,
      isSandbox: true,
    },
  });
});

/* ------------------------------------------------------------------ */
/*  DELETE /admin/sandbox/:sellerId — Delete sandbox seller            */
/* ------------------------------------------------------------------ */
sandboxRouter.delete("/admin/sandbox/:sellerId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const seller = await database.prepare("SELECT is_sandbox FROM sellers WHERE id = ?1").bind(sellerId).first<Record<string, unknown>>();
  if (!seller?.is_sandbox) return context.json({ error: "Can only delete sandbox sellers." }, 403);

  await database.batch([
    database.prepare("DELETE FROM sandbox_overrides WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM seller_subscriptions WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM seller_balances WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM storefront_settings WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM products WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM sellers WHERE id = ?1").bind(sellerId),
  ]);

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  POST /admin/sandbox/:sellerId/duplicate — Clone sandbox seller     */
/* ------------------------------------------------------------------ */
sandboxRouter.post("/admin/sandbox/:sellerId/duplicate", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const seller = await database.prepare("SELECT name, email, store_slug, password_hash FROM sellers WHERE id = ?1 AND is_sandbox = 1").bind(sellerId).first<Record<string, unknown>>();
  if (!seller) return context.json({ error: "Can only duplicate sandbox sellers." }, 403);

  const newId = crypto.randomUUID();
  const suffix = Date.now().toString(36).slice(-4);
  const newSlug = `${String(seller.store_slug)}-${suffix}`;
  const newEmail = String(seller.email).replace("@", `+${suffix}@`);

  const defaultMenu = JSON.stringify({ items: [{ label: "Home", url: "/" }, { label: "Products", url: "/products" }, { label: "Track Order", url: "/track" }] });
  const defaultBanner = JSON.stringify({ headline: String(seller.name), subheadline: "Welcome to our store" });
  const defaultProducts = JSON.stringify({ title: "Our Products", columns: 3 });
  const defaultFooter = JSON.stringify({ text: `\u00A9 ${new Date().getFullYear()} ${String(seller.name)}` });

  // Copy overrides
  const overrides = await database.prepare("SELECT analytics_json, finances_json FROM sandbox_overrides WHERE seller_id = ?1").bind(sellerId).first<Record<string, unknown>>();

  await database.batch([
    database.prepare(
      `INSERT INTO sellers (id, email, name, store_slug, password_hash, role, is_sandbox, kyc_status, is_email_verified, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, 'seller', TRUE, 'approved', TRUE, datetime('now'))`
    ).bind(newId, newEmail, String(seller.name), newSlug, String(seller.password_hash)),
    database.prepare(
      `INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit, current_period_end)
       VALUES (?1, 'pro', 'active', 'monthly', 299, 500, datetime('now', '+1 year'))`
    ).bind(newId),
    database.prepare("INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, 0, 0)").bind(newId),
    database.prepare("INSERT OR IGNORE INTO storefront_settings (seller_id, menu_json, banner_json, products_json, footer_json) VALUES (?1, ?2, ?3, ?4, ?5)")
      .bind(newId, defaultMenu, defaultBanner, defaultProducts, defaultFooter),
    database.prepare("INSERT OR IGNORE INTO sandbox_overrides (seller_id, analytics_json, finances_json) VALUES (?1, ?2, ?3)")
      .bind(newId, overrides?.analytics_json ? String(overrides.analytics_json) : "{}", overrides?.finances_json ? String(overrides.finances_json) : "{}"),
  ]);

  return context.json({ ok: true, seller: { id: newId, name: String(seller.name), email: newEmail, storeSlug: newSlug } }, 201);
});

/* ------------------------------------------------------------------ */
/*  PUT /admin/sandbox/:sellerId/settings — Update seller properties   */
/* ------------------------------------------------------------------ */
sandboxRouter.put("/admin/sandbox/:sellerId/settings", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const body = await context.req.json<{
    plan?: string; emailVerified?: boolean; kycStatus?: string;
  }>();

  // Update subscription plan
  if (body.plan) {
    const plans: Record<string, { limit: number; amount: number }> = {
      free: { limit: 1, amount: 0 },
      starter: { limit: 5, amount: 99 },
      pro: { limit: 500, amount: 299 },
    };
    const p = plans[body.plan] || plans.pro;
    await database.prepare(
      `UPDATE seller_subscriptions SET plan_code = ?1, listing_limit = ?2, amount_zar = ?3, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?4`
    ).bind(body.plan, p.limit, p.amount, sellerId).run();
  }

  // (AI credit seeding removed — AI generation feature retired.)

  // Update email verified + KYC
  const updates: string[] = [];
  const vals: (string | number)[] = [];
  let idx = 1;
  if (body.emailVerified !== undefined) {
    updates.push(`is_email_verified = ?${idx}`); vals.push(body.emailVerified ? 1 : 0); idx++;
  }
  if (body.kycStatus) {
    updates.push(`kyc_status = ?${idx}`); vals.push(body.kycStatus); idx++;
  }
  if (updates.length > 0) {
    vals.push(sellerId);
    await database.prepare(`UPDATE sellers SET ${updates.join(", ")} WHERE id = ?${idx}`).bind(...vals).run();
  }

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  POST /admin/sandbox/:sellerId/seed — Seed fake products, orders,   */
/*  notifications for the sandbox seller                               */
/* ------------------------------------------------------------------ */
sandboxRouter.post("/admin/sandbox/:sellerId/seed", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const seller = await database.prepare("SELECT id, name, store_slug, is_sandbox FROM sellers WHERE id = ?1").bind(sellerId).first<Record<string, unknown>>();
  if (!seller?.is_sandbox) return context.json({ error: "Can only seed sandbox sellers." }, 403);

  const results: string[] = [];
  const now = new Date();

  // Seed 6 fake products
  const productNames = [
    { name: "Badass Bikers Tee", color: "#1A1A1A", markup: 80 },
    { name: "Forex Robot Tee", color: "#FFFFFF", markup: 100 },
    { name: "Sunset Vibes", color: "#F59E0B", markup: 60 },
    { name: "Street Art Collection", color: "#2563EB", markup: 90 },
    { name: "Minimalist Logo Hoodie", color: "#1A1A1A", markup: 120 },
    { name: "Summer Chill Tee", color: "#FFFFFF", markup: 70 },
  ];

  const productIds: string[] = [];
  for (const p of productNames) {
    const pid = crypto.randomUUID();
    productIds.push(pid);
    try {
      await database.prepare(
        `INSERT INTO products (id, seller_id, name, base_price, markup, design_text, status, tshirt_color, created_at, updated_at)
         VALUES (?1, ?2, ?3, 231, ?4, '{}', 'published', ?5, ?6, ?7)`
      ).bind(pid, sellerId, p.name, p.markup, p.color, new Date(now.getTime() - Math.random() * 30 * 86400000).toISOString(), now.toISOString()).run();
    } catch { /* ignore duplicates */ }
  }
  results.push(`${productNames.length} products seeded`);

  // Seed 18 fake orders across various statuses
  const statuses = [
    { status: "paid", fulfillment: "processing", count: 4 },
    { status: "completed", fulfillment: "delivered", count: 5 },
    { status: "shipped", fulfillment: "shipped", count: 4 },
    { status: "delivered", fulfillment: "delivered", count: 3 },
    { status: "cancelled", fulfillment: "cancelled", count: 2 },
  ];
  const sizes = ["S", "M", "L", "XL", "2XL"];
  const colors = ["#FFFFFF", "#1A1A1A", "#2563EB", "#DC2626"];
  const firstNames = ["Thabo", "Lerato", "Sipho", "Naledi", "Kagiso", "Zanele", "Mpho", "Lindiwe"];
  const lastNames = ["Molefe", "Nkosi", "Dlamini", "Mahlangu", "Botha", "Van Wyk", "Pretorius", "Sithole"];
  const cities = ["Cape Town", "Johannesburg", "Durban", "Pretoria", "Port Elizabeth", "Bloemfontein"];

  let orderIdx = 0;
  for (const s of statuses) {
    for (let i = 0; i < s.count; i++) {
      const oid = crypto.randomUUID();
      const prodIdx = orderIdx % productIds.length;
      // Sandbox money flows in cents to match the rebuilt schema.
      const basePrice = zarToCents(231);
      const markup = zarToCents(productNames[prodIdx].markup);
      const unitPrice = basePrice + markup;
      const qty = Math.random() > 0.7 ? 2 : 1;
      const subtotal = unitPrice * qty;
      const platformFee = Math.round(markup * qty * 0.15);
      const sellerAmount = markup * qty - platformFee;
      const daysAgo = Math.floor(Math.random() * 30);
      const d = new Date(now.getTime() - daysAgo * 86400000);
      const fName = firstNames[orderIdx % firstNames.length];
      const lName = lastNames[orderIdx % lastNames.length];
      const city = cities[orderIdx % cities.length];

      try {
        await database.prepare(
          `INSERT INTO orders (id, order_ref, product_id, seller_id, buyer_email, buyer_name, buyer_phone, shipping_address,
           quantity, unit_price, subtotal, platform_fee, seller_amount, currency, tshirt_color, tshirt_size,
           shipping_amount, actual_shipping_cost, shipping_markup, vat_amount,
           status, fulfillment_status, tracking_number, courier, created_at, updated_at)
           VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,'ZAR',?14,?15,100,65,35,?16,?17,?18,?19,?20,?21,?22)`
        ).bind(
          oid, `ZOM-SB${Date.now().toString(36).toUpperCase().slice(-5)}${orderIdx}`,
          productIds[prodIdx], sellerId,
          `${fName.toLowerCase()}@example.com`, `${fName} ${lName}`, `+2712345${String(orderIdx).padStart(4, "0")}`,
          `${100 + orderIdx} ${lName} Street, ${city}, ${7000 + orderIdx}`,
          qty, unitPrice, subtotal, platformFee, sellerAmount,
          colors[orderIdx % colors.length], sizes[orderIdx % sizes.length],
          // VAT component of (subtotal + R1.00 shipping surcharge), all in cents.
          Math.round(((subtotal + zarToCents(100)) * 15) / 115),
          s.status, s.fulfillment,
          s.status === "shipped" || s.status === "delivered" ? `TCG${Date.now().toString(36).toUpperCase().slice(-6)}${orderIdx}` : null,
          s.status === "shipped" || s.status === "delivered" ? "The Courier Guy" : null,
          d.toISOString(), now.toISOString(),
        ).run();
      } catch { /* ignore */ }
      orderIdx++;
    }
  }
  results.push(`${orderIdx} orders seeded`);

  // Update seller balance from delivered/completed orders
  try {
    const earned = await database.prepare(
      `SELECT COALESCE(SUM(seller_amount), 0) AS total FROM orders WHERE seller_id = ?1 AND status IN ('completed','delivered')`
    ).bind(sellerId).first<{ total: number }>();
    const pending = await database.prepare(
      `SELECT COALESCE(SUM(seller_amount), 0) AS total FROM orders WHERE seller_id = ?1 AND status IN ('paid','shipped')`
    ).bind(sellerId).first<{ total: number }>();
    await database.prepare(
      `UPDATE seller_balances SET available_amount = ?1, pending_amount = ?2, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?3`
    ).bind(earned?.total || 0, pending?.total || 0, sellerId).run();
  } catch { /* ignore */ }

  // Seed 8 fake notifications
  const notifTypes = [
    { type: "order", title: "New Order Received!", body: "Order ZOM-SB001 for Badass Bikers Tee has been placed." },
    { type: "payment", title: "Payment Confirmed", body: "R311.00 received for order ZOM-SB002." },
    { type: "product", title: "Product Published", body: "Your product 'Street Art Collection' is now live!" },
    { type: "order", title: "Order Shipped", body: "Order ZOM-SB003 has been shipped via The Courier Guy." },
    { type: "payment", title: "Withdrawal Processed", body: "R1,500.00 has been sent to your bank account." },
    { type: "product", title: "Design Sold!", body: "Someone purchased your 'Forex Robot' design on the marketplace." },
    { type: "system", title: "Welcome to Zomieks!", body: "Your store is live. Start designing and selling!" },
    { type: "order", title: "5-Star Review", body: "A customer left a 5-star review on Badass Bikers Tee." },
  ];
  for (const n of notifTypes) {
    try {
      await database.prepare(
        `INSERT INTO notifications (id, seller_id, type, title, body, read, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)`
      ).bind(crypto.randomUUID(), sellerId, n.type, n.title, n.body,
        new Date(now.getTime() - Math.random() * 7 * 86400000).toISOString()
      ).run();
    } catch { /* ignore */ }
  }
  results.push("8 notifications seeded");

  // Seed enhanced storefront settings (website builder)
  try {
    await database.prepare(
      `UPDATE storefront_settings SET
        menu_json = ?1, banner_json = ?2, products_json = ?3, footer_json = ?4, updated_at = CURRENT_TIMESTAMP
       WHERE seller_id = ?5`
    ).bind(
      JSON.stringify({ items: [{ label: "Home", url: "/" }, { label: "Products", url: "/products" }, { label: "About", url: "/about" }, { label: "Track Order", url: "/track" }] }),
      JSON.stringify({ headline: String(seller.name), subheadline: "Premium custom streetwear — designed in South Africa 🇿🇦", imageUrl: "", ctaText: "Shop Now", ctaUrl: "/products" }),
      JSON.stringify({ title: "Our Collection", columns: 3, showPrices: true, showBadges: true }),
      JSON.stringify({ text: `© ${new Date().getFullYear()} ${String(seller.name)}. All rights reserved.`, showSocial: true, instagram: "@" + String(seller.store_slug), tiktok: "@" + String(seller.store_slug) }),
      sellerId,
    ).run();
    // Update seller branding
    await database.prepare(
      `UPDATE sellers SET
        primary_color = '#6366f1', secondary_color = '#8b5cf6',
        hero_subtitle = 'Premium custom streetwear — designed in South Africa 🇿🇦',
        hero_cta_text = 'Shop Now', products_title = 'Our Collection',
        gradient_enabled = 1, card_style = 'rounded', card_shadow = 'medium'
       WHERE id = ?1`
    ).bind(sellerId).run();
    results.push("Storefront branding configured");
  } catch { results.push("Storefront branding: skipped (columns may not exist)"); }

  // Seed competition entry
  try {
    const comp = await database.prepare("SELECT id FROM competitions WHERE status = 'active' LIMIT 1").first<{id: string}>();
    if (comp) {
      await database.prepare(
        `INSERT OR IGNORE INTO competition_entries (id, competition_id, seller_id, task_signup, task_design, task_website, task_list_product, is_qualified, entered_at)
         VALUES (?1, ?2, ?3, 1, 1, 1, 1, 1, ?4)`
      ).bind(crypto.randomUUID(), comp.id, sellerId, now.toISOString()).run();
      results.push("Competition entry seeded");
    }
  } catch { /* no active competition */ }

  // Seed ledger entries for financial history
  try {
    const ledgerEntries = [
      { type: "sale", amount: 680, desc: "Sale — ZOM-SB001 Badass Bikers Tee", daysAgo: 2 },
      { type: "sale", amount: 510, desc: "Sale — ZOM-SB002 Forex Robot Tee", daysAgo: 5 },
      { type: "sale", amount: 340, desc: "Sale — ZOM-SB003 Sunset Vibes", daysAgo: 8 },
      { type: "platform_fee", amount: -102, desc: "Platform fee (15%) — ZOM-SB001", daysAgo: 2 },
      { type: "platform_fee", amount: -76.5, desc: "Platform fee (15%) — ZOM-SB002", daysAgo: 5 },
      { type: "withdrawal", amount: -1500, desc: "Withdrawal to Capitec ****7890", daysAgo: 10 },
      { type: "sale", amount: 920, desc: "Sale — ZOM-SB004 Street Art Collection ×2", daysAgo: 12 },
      { type: "withdrawal", amount: -1585, desc: "Withdrawal to Capitec ****7890", daysAgo: 20 },
    ];
    for (const entry of ledgerEntries) {
      const d = new Date(now.getTime() - entry.daysAgo * 86400000);
      await database.prepare(
        `INSERT INTO ledger_entries (id, seller_id, type, amount, description, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
      ).bind(crypto.randomUUID(), sellerId, entry.type, entry.amount, entry.desc, d.toISOString()).run();
    }
    results.push("8 ledger entries seeded");
  } catch { /* ignore */ }

  // Seed a trackable demo order with full fulfillment timeline
  try {
    const trackOrderId = crypto.randomUUID();
    const trackRef = `ZOM-DEMO${Date.now().toString(36).toUpperCase().slice(-5)}`;
    const trackDate = new Date(now.getTime() - 4 * 86400000);
    await database.prepare(
      `INSERT INTO orders (id, order_ref, product_id, seller_id, buyer_email, buyer_name, shipping_address,
       quantity, unit_price, subtotal, platform_fee, seller_amount, currency, tshirt_color, tshirt_size,
       shipping_amount, actual_shipping_cost, shipping_markup, vat_amount,
       status, fulfillment_status, tracking_number, courier, created_at, updated_at)
       VALUES (?1,?2,?3,?4,'demo@zomieks.com','Demo Buyer','42 Demo Street, Cape Town, 8001',
       1,311,311,12,69,'ZAR','#FFFFFF','M',100,65,35,54.52,
       'shipped','shipped','TCG7890DEMO','The Courier Guy',?5,?6)`
    ).bind(trackOrderId, trackRef, productIds[0], sellerId, trackDate.toISOString(), now.toISOString()).run();

    // Add fulfillment timeline events
    const events = [
      { type: "order_created", offset: 0 },
      { type: "payment_received", offset: 300000 },
      { type: "production_started", offset: 86400000 },
      { type: "printing_complete", offset: 2 * 86400000 },
      { type: "shipped", offset: 3 * 86400000 },
    ];
    for (const ev of events) {
      await database.prepare(
        `INSERT INTO fulfillment_events (id, order_id, provider, event_type, created_at)
         VALUES (?1, ?2, 'system', ?3, ?4)`
      ).bind(crypto.randomUUID(), trackOrderId, ev.type, new Date(trackDate.getTime() + ev.offset).toISOString()).run();
    }
    results.push(`Track order demo: ${trackRef} (shipped with timeline)`);
  } catch { /* ignore */ }

  // Seed a withdrawal request for finances page
  try {
    await database.prepare(
      `INSERT INTO withdrawal_requests (id, seller_id, amount, bank_account_masked, status, created_at, updated_at)
       VALUES (?1, ?2, 1500, '****7890', 'completed', ?3, ?4)`
    ).bind(crypto.randomUUID(), sellerId, new Date(now.getTime() - 10 * 86400000).toISOString(), now.toISOString()).run();
    await database.prepare(
      `INSERT INTO withdrawal_requests (id, seller_id, amount, bank_account_masked, status, created_at, updated_at)
       VALUES (?1, ?2, 1585, '****7890', 'completed', ?3, ?4)`
    ).bind(crypto.randomUUID(), sellerId, new Date(now.getTime() - 20 * 86400000).toISOString(), now.toISOString()).run();
    results.push("2 withdrawal history entries seeded");
  } catch { /* ignore */ }

  return context.json({ ok: true, results });
});

/* ------------------------------------------------------------------ */
/*  POST /admin/sandbox/:sellerId/reset — Reset all sandbox data       */
/* ------------------------------------------------------------------ */
sandboxRouter.post("/admin/sandbox/:sellerId/reset", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const seller = await database.prepare("SELECT id, is_sandbox FROM sellers WHERE id = ?1").bind(sellerId).first<Record<string, unknown>>();
  if (!seller?.is_sandbox) return context.json({ error: "Can only reset sandbox sellers." }, 403);

  // Delete all seeded data (cascade-safe order)
  try { await database.prepare("DELETE FROM fulfillment_events WHERE order_id IN (SELECT id FROM orders WHERE seller_id = ?1)").bind(sellerId).run(); } catch { /* ignore */ }
  try { await database.prepare("DELETE FROM order_events WHERE order_id IN (SELECT id FROM orders WHERE seller_id = ?1)").bind(sellerId).run(); } catch { /* ignore */ }
  try { await database.prepare("DELETE FROM order_notes WHERE order_id IN (SELECT id FROM orders WHERE seller_id = ?1)").bind(sellerId).run(); } catch { /* ignore */ }
  await database.batch([
    database.prepare("DELETE FROM orders WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM products WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM notifications WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM ledger_entries WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM withdrawal_requests WHERE seller_id = ?1").bind(sellerId),
    database.prepare("UPDATE seller_balances SET available_amount = 0, pending_amount = 0, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?1").bind(sellerId),
  ]);

  // Reset overrides to defaults
  const defaultAnalytics = {
    totalRevenue: 18650, totalEarnings: 8715, totalOrders: 47, totalProducts: 12,
    averageOrderValue: 396.81, conversionRate: 2.4,
    topProducts: [
      { name: "Badass Bikers Tee", sales: 18, revenue: 5580 },
      { name: "Forex Robot Tee", sales: 12, revenue: 4440 },
      { name: "Sunset Vibes", sales: 9, revenue: 2790 },
    ],
    revenueOverTime: [
      { date: "2026-03-28", revenue: 1240, orders: 4 }, { date: "2026-03-29", revenue: 2100, orders: 6 },
      { date: "2026-03-30", revenue: 1860, orders: 5 }, { date: "2026-03-31", revenue: 3200, orders: 9 },
      { date: "2026-04-01", revenue: 2450, orders: 7 }, { date: "2026-04-02", revenue: 4100, orders: 10 },
      { date: "2026-04-03", revenue: 3700, orders: 6 },
    ],
    ordersByStatus: [
      { status: "paid", count: 12 }, { status: "processing", count: 8 },
      { status: "shipped", count: 15 }, { status: "delivered", count: 10 }, { status: "cancelled", count: 2 },
    ],
  };
  const defaultFinances = { availableBalance: 4250, pendingBalance: 1380, totalWithdrawn: 3085, lifetimeEarnings: 8715 };

  await database.prepare(
    `UPDATE sandbox_overrides SET analytics_json = ?1, finances_json = ?2, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?3`
  ).bind(JSON.stringify(defaultAnalytics), JSON.stringify(defaultFinances), sellerId).run();

  return context.json({ ok: true, message: "Sandbox data reset to defaults." });
});

/* ------------------------------------------------------------------ */
/*  POST /admin/sandbox/:sellerId/generate-story — Realistic timeline  */
/* ------------------------------------------------------------------ */
sandboxRouter.post("/admin/sandbox/:sellerId/generate-story", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const body = await context.req.json<{ scenario?: string }>();
  const scenario = body.scenario || "month1";

  // Define scenario parameters
  const scenarios: Record<string, {
    days: number; totalSales: number; avgPrice: number; markup: number;
    growthPattern: "linear" | "hockey" | "steady";
    description: string;
  }> = {
    week1: {
      days: 7, totalSales: 3, avgPrice: 311, markup: 80,
      growthPattern: "linear",
      description: "Brand new seller — just got first sales",
    },
    month1: {
      days: 30, totalSales: 25, avgPrice: 330, markup: 85,
      growthPattern: "hockey",
      description: "First month with growing momentum",
    },
    established: {
      days: 90, totalSales: 150, avgPrice: 345, markup: 95,
      growthPattern: "steady",
      description: "Established store with consistent sales",
    },
  };

  const sc = scenarios[scenario] || scenarios.month1;
  const now = new Date();

  // Generate daily data with realistic growth curve
  const dataPoints = Math.min(sc.days, 30); // max 30 for chart
  const step = Math.max(1, Math.floor(sc.days / dataPoints));
  const revenueOverTime: Array<{ date: string; revenue: number; orders: number }> = [];

  let totalOrders = 0;
  let totalRevenue = 0;

  for (let i = 0; i < dataPoints; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() - (dataPoints - 1 - i) * step);
    const progress = i / dataPoints; // 0 to 1

    let dailyOrders: number;
    if (sc.growthPattern === "linear") {
      // Slow linear growth: 0, 0, 1, 0, 1, 1
      dailyOrders = Math.random() < (0.2 + progress * 0.5) ? 1 : 0;
    } else if (sc.growthPattern === "hockey") {
      // Hockey stick: slow start, then acceleration
      if (progress < 0.3) {
        dailyOrders = Math.random() < 0.15 ? 1 : 0; // 15% chance first 30%
      } else if (progress < 0.6) {
        dailyOrders = Math.floor(Math.random() * 2) + (Math.random() > 0.4 ? 1 : 0);
      } else {
        dailyOrders = Math.floor(Math.random() * 3) + 1 + (Math.random() > 0.5 ? 1 : 0);
      }
    } else {
      // Steady: consistent with variation
      const base = sc.totalSales / dataPoints;
      dailyOrders = Math.max(0, Math.round(base * (0.5 + Math.random())));
    }

    const dailyRevenue = dailyOrders * sc.avgPrice * (0.85 + Math.random() * 0.3);
    totalOrders += dailyOrders;
    totalRevenue += dailyRevenue;

    revenueOverTime.push({
      date: d.toISOString().slice(0, 10),
      revenue: Math.round(dailyRevenue),
      orders: dailyOrders,
    });
  }

  // Scale to match target total sales
  if (totalOrders > 0 && totalOrders !== sc.totalSales) {
    const scale = sc.totalSales / totalOrders;
    totalOrders = 0;
    totalRevenue = 0;
    for (const d of revenueOverTime) {
      d.orders = Math.max(0, Math.round(d.orders * scale));
      d.revenue = Math.round(d.orders * sc.avgPrice * (0.9 + Math.random() * 0.2));
      totalOrders += d.orders;
      totalRevenue += d.revenue;
    }
  }

  const fee = sc.markup * 0.15;
  const profitPerSale = sc.markup - fee;
  const totalEarnings = Math.round(totalOrders * profitPerSale);
  const totalViews = Math.round(totalOrders * 40 + Math.random() * 200);
  const convRate = totalViews > 0 ? Math.round((totalOrders / totalViews) * 10000) / 100 : 2.4;

  // Use real product names if the seller has any, otherwise use defaults
  const sellerProducts = await database
    .prepare("SELECT name FROM products WHERE seller_id = ?1 ORDER BY created_at DESC LIMIT 3")
    .bind(sellerId)
    .all();
  const productNames = (sellerProducts.results || []).map((r: Record<string, unknown>) => String(r.name));
  const tp1 = productNames[0] || "Custom T-Shirt";
  const tp2 = productNames[1] || "Street Art Collection";
  const tp3 = productNames[2] || "Sunset Vibes";

  const analytics = {
    totalRevenue: Math.round(totalRevenue),
    totalEarnings,
    totalOrders,
    totalProducts: Math.max(productNames.length, scenario === "week1" ? 1 : scenario === "month1" ? 3 : 6),
    totalViews,
    averageOrderValue: totalOrders > 0 ? Math.round((totalRevenue / totalOrders) * 100) / 100 : sc.avgPrice,
    conversionRate: convRate,
    topProducts: [
      { name: tp1, sales: Math.round(totalOrders * 0.35), revenue: Math.round(totalRevenue * 0.35) },
      { name: tp2, sales: Math.round(totalOrders * 0.25), revenue: Math.round(totalRevenue * 0.25) },
      { name: tp3, sales: Math.round(totalOrders * 0.2), revenue: Math.round(totalRevenue * 0.2) },
    ],
    revenueOverTime,
    ordersByStatus: [
      { status: "delivered", count: Math.round(totalOrders * 0.45) },
      { status: "shipped", count: Math.round(totalOrders * 0.2) },
      { status: "paid", count: Math.round(totalOrders * 0.15) },
      { status: "processing", count: Math.round(totalOrders * 0.15) },
      { status: "cancelled", count: Math.max(0, Math.round(totalOrders * 0.05)) },
    ],
  };

  const withdrawn = scenario === "week1" ? 0 : Math.round(totalEarnings * 0.35);
  const finances = {
    availableBalance: Math.round(totalEarnings * 0.45),
    pendingBalance: Math.round(totalEarnings * 0.2),
    totalWithdrawn: withdrawn,
    lifetimeEarnings: totalEarnings,
  };

  // Build unified data blob
  const topProducts = analytics.topProducts;
  const daily = {
    views: revenueOverTime.map((d) => ({ day: d.date, views: Math.round(d.orders * 35 + Math.random() * 20) })),
    orders: revenueOverTime.map((d) => ({ day: d.date, orders: d.orders, revenue: d.revenue, earnings: Math.round(d.revenue * 0.47) })),
    checkouts: [
      ...revenueOverTime.map((d) => ({ day: d.date, event_type: "add_to_cart", cnt: Math.round(d.orders * 2.5) })),
      ...revenueOverTime.map((d) => ({ day: d.date, event_type: "checkout_start", cnt: Math.round(d.orders * 1.3) })),
      ...revenueOverTime.map((d) => ({ day: d.date, event_type: "purchase", cnt: d.orders })),
    ],
  };

  // Build monthly financial summary
  const monthMap: Record<string, { orders: number; revenue: number }> = {};
  for (const d of revenueOverTime) {
    const month = d.date.slice(0, 7);
    if (!monthMap[month]) monthMap[month] = { orders: 0, revenue: 0 };
    monthMap[month].orders += d.orders;
    monthMap[month].revenue += d.revenue;
  }
  const financialSummary = Object.entries(monthMap)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, d]) => ({
      month, order_count: d.orders,
      total_revenue: Math.round(d.revenue * 100) / 100,
      total_fees: Math.round(d.revenue * 0.15 * 100) / 100,
      total_earnings: Math.round(d.revenue * 0.47 * 100) / 100,
    }));

  const unifiedData = {
    summary: {
      views_30d: totalViews, orders_30d: totalOrders, revenue_30d: Math.round(totalRevenue),
      earnings_30d: totalEarnings, total_orders: totalOrders, total_earnings: totalEarnings,
      product_count: analytics.totalProducts,
    },
    analytics,
    daily,
    finances,
    financialSummary,
    withdrawalHistory: withdrawn > 0 ? [
      { id: "wd-story-1", amount: Math.round(withdrawn * 0.6), status: "paid", bank_account_masked: "FNB ****4521", created_at: new Date(Date.now() - 14 * 86400000).toISOString(), payment_reference: "PAY-" + crypto.randomUUID().slice(0, 8).toUpperCase() },
      { id: "wd-story-2", amount: Math.round(withdrawn * 0.4), status: "paid", bank_account_masked: "FNB ****4521", created_at: new Date(Date.now() - 5 * 86400000).toISOString(), payment_reference: "PAY-" + crypto.randomUUID().slice(0, 8).toUpperCase() },
    ] : [],
    productOverrides: Object.fromEntries(topProducts.map((p, i) => [`story-prod-${i}`, { orderCount: p.sales, revenue: p.revenue, avgRating: 4.2 + Math.random() * 0.7, reviewCount: Math.max(1, Math.round(p.sales * 0.3)) }])),
    advanced: {
      hourlyOrders: Array.from({ length: 24 }, (_, h) => ({
        hour: h, orders: h >= 8 && h <= 22 ? Math.max(0, Math.round(totalOrders * 0.05 * (1 + Math.sin(h / 3)))) : 0, revenue: 0,
      })),
      topPages: [{ path: "/products", views: Math.round(totalViews * 0.4) }, { path: "/", views: Math.round(totalViews * 0.3) }, { path: "/about", views: Math.round(totalViews * 0.1) }],
      referrers: [{ source: "Direct", views: Math.round(totalViews * 0.4) }, { source: "Instagram", views: Math.round(totalViews * 0.3) }, { source: "TikTok", views: Math.round(totalViews * 0.2) }, { source: "Google", views: Math.round(totalViews * 0.1) }],
      customers: { unique: Math.round(totalOrders * 0.85), repeat: Math.round(totalOrders * 0.15), newCustomers: Math.round(totalOrders * 0.7), repeatRate: 15 },
      periodComparison: {
        current: { revenue: Math.round(totalRevenue), orders: totalOrders, views: totalViews },
        previous: { revenue: Math.round(totalRevenue * 0.7), orders: Math.round(totalOrders * 0.7), views: Math.round(totalViews * 0.7) },
      },
    },
    growthTools: {
      platformSettings: { basePrice: 231, shippingFlat: 100, platformFeePercent: 15 },
      sellerProducts: topProducts.map((p, i) => ({ id: `sandbox-${i}`, name: p.name, basePrice: 231, markup: sc.markup })),
      tips: totalOrders < 10
        ? ["Share your store link on social media to get your first sales!", "Add more products — stores with 5+ designs get 3x more views."]
        : totalOrders < 50
        ? ["Your store is growing! Consider running an Instagram ad campaign.", "Add lifestyle mockup photos to boost conversions."]
        : ["Your store is performing well! Consider raising prices slightly.", "Top sellers promote daily on social media."],
      topProducts: topProducts.map((p) => ({ name: p.name, orderCount: p.sales })),
    },
  };

  // Save unified blob + legacy fields
  await database.prepare(
    `INSERT INTO sandbox_overrides (seller_id, analytics_json, finances_json, data_json, updated_at)
     VALUES (?1, ?2, ?3, ?4, CURRENT_TIMESTAMP)
     ON CONFLICT(seller_id) DO UPDATE SET analytics_json = ?2, finances_json = ?3, data_json = ?4, updated_at = CURRENT_TIMESTAMP`
  ).bind(sellerId, JSON.stringify(analytics), JSON.stringify(finances), JSON.stringify(unifiedData)).run();

  // Sync seller_balances
  await database.prepare(
    `UPDATE seller_balances SET available_amount = ?1, pending_amount = ?2, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?3`
  ).bind(finances.availableBalance, finances.pendingBalance, sellerId).run();

  return context.json({
    ok: true,
    scenario,
    description: sc.description,
    data: unifiedData,
  });
});
