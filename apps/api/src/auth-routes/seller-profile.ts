import { getUserContext, requireRole } from "../auth";
import { requireDatabase } from "../db";
import {
  hashPassword,
  verifyPassword,
  checkRateLimit,
  sanitizeText,
} from "../security";
import { createRouter } from "./types";

export const sellerProfileRouter = createRouter();

/* ------------------------------------------------------------------ */
/* Seller: Product templates (public catalog for design tool)          */
/* ------------------------------------------------------------------ */
sellerProfileRouter.get("/seller/templates", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const templates = (await database
    .prepare(`SELECT id, name, description, base_price_zar FROM product_templates ORDER BY name ASC`)
    .all()).results || [];

  const views = (await database
    .prepare(`SELECT id, template_id, view_name, mockup_url, safezone_json FROM product_views ORDER BY created_at ASC`)
    .all()).results || [];

  const colors = (await database
    .prepare(`SELECT id, template_id, color_name, hex_code FROM fabric_palettes ORDER BY created_at ASC`)
    .all()).results || [];

  const sizes = (await database
    .prepare(`SELECT id, template_id, size_code, display_name, sort_order FROM template_sizes ORDER BY sort_order ASC`)
    .all()).results || [];

  const mockups = (await database
    .prepare(`SELECT id, template_id, view_name, color_id, mockup_url FROM template_mockups ORDER BY created_at ASC`)
    .all()).results || [];

  const result = (templates as Record<string, unknown>[]).map((t) => ({
    id: String(t.id),
    name: String(t.name),
    description: t.description ? String(t.description) : null,
    basePriceZar: t.base_price_zar ? Number(t.base_price_zar) : null,
    views: (views as Record<string, unknown>[])
      .filter((v) => v.template_id === t.id)
      .map((v) => ({
        id: String(v.id),
        viewName: String(v.view_name),
        mockupUrl: String(v.mockup_url),
        safezoneJson: v.safezone_json ? String(v.safezone_json) : null,
      })),
    colors: (colors as Record<string, unknown>[])
      .filter((c) => c.template_id === t.id)
      .map((c) => ({
        id: String(c.id),
        colorName: String(c.color_name),
        hexCode: String(c.hex_code),
      })),
    sizes: (sizes as Record<string, unknown>[])
      .filter((s) => s.template_id === t.id)
      .map((s) => ({
        id: String(s.id),
        sizeCode: String(s.size_code),
        displayName: String(s.display_name),
      })),
    mockups: (mockups as Record<string, unknown>[])
      .filter((m) => m.template_id === t.id)
      .map((m) => ({
        id: String(m.id),
        viewName: String(m.view_name),
        colorId: String(m.color_id),
        mockupUrl: String(m.mockup_url),
      })),
  }));

  return context.json({ templates: result });
});

/* ------------------------------------------------------------------ */
/* Seller profile endpoints                                            */
/* ------------------------------------------------------------------ */
sellerProfileRouter.get("/seller/profile", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const seller = await database
    .prepare("SELECT name, email, store_slug, kyc_status, created_at FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first();

  if (!seller) return context.json({ error: "Seller not found" }, 404);
  return context.json({ profile: seller });
});

sellerProfileRouter.put("/seller/profile", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const body = await context.req.json<{ name?: string }>();
  if (body.name) {
    const sanitized = sanitizeText(body.name).slice(0, 100);
    await database.prepare("UPDATE sellers SET name = ?1 WHERE id = ?2").bind(sanitized, user.id).run();
  }
  return context.json({ ok: true });
});

sellerProfileRouter.put("/seller/change-password", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`change-pw:${ip}`, 5))) {
    return context.json({ error: "Too many attempts. Try again later." }, 429);
  }

  const body = await context.req.json<{ currentPassword: string; newPassword: string }>();
  if (!body.currentPassword || !body.newPassword) {
    return context.json({ error: "Both current and new passwords required." }, 400);
  }
  if (body.newPassword.length < 8) {
    return context.json({ error: "New password must be at least 8 characters." }, 400);
  }

  const seller = await database.prepare("SELECT password_hash FROM sellers WHERE id = ?1").bind(user.id).first<Record<string, unknown>>();
  if (!seller?.password_hash) return context.json({ error: "Account not found." }, 404);

  const valid = await verifyPassword(body.currentPassword, String(seller.password_hash));
  if (!valid) return context.json({ error: "Current password is incorrect." }, 403);

  const newHash = await hashPassword(body.newPassword);
  await database.prepare("UPDATE sellers SET password_hash = ?1 WHERE id = ?2").bind(newHash, user.id).run();
  return context.json({ ok: true });
});

// Seller transaction history (from ledger)
sellerProfileRouter.get("/seller/transactions", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const limit = Math.min(Number(context.req.query("limit") || 50), 100);
  const cursor = context.req.query("cursor");
  const typeFilter = context.req.query("type");

  let query = `SELECT id, type, amount, balance_after, reference_type, reference_id, description, created_at
               FROM ledger_entries WHERE seller_id = ?1`;
  const binds: unknown[] = [user.id];
  let bindIdx = 2;

  if (typeFilter) {
    query += ` AND type = ?${bindIdx}`;
    binds.push(typeFilter);
    bindIdx++;
  }

  if (cursor) {
    query += ` AND created_at < ?${bindIdx}`;
    binds.push(cursor);
    bindIdx++;
  }
  query += ` ORDER BY created_at DESC LIMIT ?${bindIdx}`;
  binds.push(limit + 1);

  const result = await database.prepare(query).bind(...binds).all();
  const rows = result.results || [];
  const hasMore = rows.length > limit;
  const transactions = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? String((transactions[transactions.length - 1] as Record<string, unknown>).created_at) : null;

  return context.json({ transactions, nextCursor });
});

// Seller financial summary
sellerProfileRouter.get("/seller/financial-summary", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  // Sandbox: return fake financial summary
  try {
    const sbSeller = await database.prepare("SELECT is_sandbox FROM sellers WHERE id = ?1").bind(user.id).first<Record<string, unknown>>();
    if (sbSeller?.is_sandbox) {
      const sbOverrides = await database.prepare("SELECT analytics_json, finances_json FROM sandbox_overrides WHERE seller_id = ?1").bind(user.id).first<Record<string, unknown>>();
      if (sbOverrides?.analytics_json) {
        const a = JSON.parse(String(sbOverrides.analytics_json)) as Record<string, unknown>;
        const f = sbOverrides.finances_json ? JSON.parse(String(sbOverrides.finances_json)) as Record<string, number> : {};
        const rot = Array.isArray(a.revenueOverTime) ? a.revenueOverTime as Array<Record<string, unknown>> : [];
        // Group revenueOverTime by month
        const monthMap: Record<string, { orders: number; revenue: number; fees: number; earnings: number }> = {};
        for (const d of rot) {
          const month = String(d.date || "").slice(0, 7);
          if (!month) continue;
          if (!monthMap[month]) monthMap[month] = { orders: 0, revenue: 0, fees: 0, earnings: 0 };
          const rev = Number(d.revenue || 0);
          monthMap[month].orders += Number(d.orders || 0);
          monthMap[month].revenue += rev;
          monthMap[month].fees += Math.round(rev * 0.15 * 100) / 100;
          monthMap[month].earnings += Math.round(rev * 0.85 * 100) / 100;
        }
        const summary = Object.entries(monthMap)
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([month, d]) => ({
            month, order_count: d.orders,
            total_revenue: Math.round(d.revenue * 100) / 100,
            total_fees: Math.round(d.fees * 100) / 100,
            total_earnings: Math.round(d.earnings * 100) / 100,
          }));
        return context.json({
          summary,
          marketplace: { totalSales: 0, totalEarned: 0, totalFees: 0, totalRevenue: 0 },
        });
      }
    }
  } catch { /* fall through to real data */ }

  const [result, marketplaceResult] = await Promise.all([
    database.prepare(
      `SELECT strftime('%Y-%m', created_at) AS month,
              COUNT(*) AS order_count,
              SUM(subtotal) AS total_revenue,
              SUM(platform_fee) AS total_fees,
              SUM(seller_amount) AS total_earnings
       FROM orders
       WHERE seller_id = ?1 AND status IN ('paid', 'completed', 'shipped', 'delivered')
       GROUP BY strftime('%Y-%m', created_at)
       ORDER BY month DESC
       LIMIT 12`
    ).bind(user.id).all(),

    // Design Hub marketplace earnings (no hold period — digital goods)
    database.prepare(
      `SELECT
         COUNT(*) AS total_sales,
         COALESCE(SUM(seller_earned), 0) AS total_earned_cents,
         COALESCE(SUM(platform_fee), 0) AS total_fees_cents,
         COALESCE(SUM(price_paid), 0) AS total_revenue_cents
       FROM design_marketplace_purchases
       WHERE seller_id = ?1`
    ).bind(user.id).first<Record<string, number>>(),
  ]);

  return context.json({
    summary: result.results || [],
    marketplace: {
      totalSales: Number(marketplaceResult?.total_sales || 0),
      totalEarned: Number(marketplaceResult?.total_earned_cents || 0) / 100,
      totalFees: Number(marketplaceResult?.total_fees_cents || 0) / 100,
      totalRevenue: Number(marketplaceResult?.total_revenue_cents || 0) / 100,
    },
  });
});

// CSV export (from ledger)
sellerProfileRouter.get("/seller/transactions/export", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const result = await database.prepare(
    `SELECT type, description, amount, balance_after, reference_type, reference_id, created_at
     FROM ledger_entries WHERE seller_id = ?1
     ORDER BY created_at DESC`
  ).bind(user.id).all();

  const rows = result.results || [];
  const csvEscape = (val: unknown) => {
    let s = String(val ?? "");
    // Prevent CSV formula injection: prefix dangerous first-chars with a single quote
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    if (s.includes('"') || s.includes(",") || s.includes("\n") || s.includes("'")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  let csv = "Date,Type,Description,Amount,Balance After,Reference Type,Reference ID\n";
  for (const r of rows as Record<string, unknown>[]) {
    csv += [r.created_at, r.type, r.description, r.amount, r.balance_after || "", r.reference_type || "", r.reference_id || ""].map(csvEscape).join(",") + "\n";
  }

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="zomieks-ledger-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
});
