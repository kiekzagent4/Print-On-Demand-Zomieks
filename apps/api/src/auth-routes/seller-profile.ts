import { getUserContext, requireRole } from "../auth";
import { requireDatabase } from "../db";
import {
  hashPassword,
  verifyPassword,
  checkRateLimit,
  sanitizeText,
} from "../security";
import { centsToZar } from "../money";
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
  const rows = (result.results || []) as Record<string, unknown>[];
  const hasMore = rows.length > limit;
  const transactionsRaw = hasMore ? rows.slice(0, limit) : rows;
  // ledger_entries are integer cents — convert for display but retain cents too.
  const transactions = transactionsRaw.map((r) => ({
    ...r,
    amount: centsToZar(Number(r.amount || 0)),
    balance_after: r.balance_after !== null && r.balance_after !== undefined
      ? centsToZar(Number(r.balance_after))
      : null,
    amount_cents: Number(r.amount || 0),
    balance_after_cents: r.balance_after !== null && r.balance_after !== undefined
      ? Number(r.balance_after)
      : null,
  }));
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

  // Sandbox: return financial summary from unified blob
  try {
    const { getSandboxData } = await import("../sandbox-helpers");
    const sandbox = await getSandboxData(database, user.id);
    if (sandbox) {
      return context.json({
        summary: sandbox.financialSummary,
        marketplace: { totalSales: 0, totalEarned: 0, totalFees: 0, totalRevenue: 0 },
      });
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

  // orders SUMs are integer cents — convert for display.
  const summary = (result.results || []).map((r: Record<string, unknown>) => ({
    ...r,
    total_revenue: centsToZar(Number(r.total_revenue || 0)),
    total_fees: centsToZar(Number(r.total_fees || 0)),
    total_earnings: centsToZar(Number(r.total_earnings || 0)),
  }));

  return context.json({
    summary,
    marketplace: {
      totalSales: Number(marketplaceResult?.total_sales || 0),
      totalEarned: centsToZar(Number(marketplaceResult?.total_earned_cents || 0)),
      totalFees: centsToZar(Number(marketplaceResult?.total_fees_cents || 0)),
      totalRevenue: centsToZar(Number(marketplaceResult?.total_revenue_cents || 0)),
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
  // amount + balance_after are integer cents — render as rand with 2dp so the
  // CSV is human-readable.
  let csv = "Date,Type,Description,Amount (ZAR),Balance After (ZAR),Reference Type,Reference ID\n";
  for (const r of rows as Record<string, unknown>[]) {
    const amountZar = r.amount !== null && r.amount !== undefined
      ? centsToZar(Number(r.amount)).toFixed(2)
      : "";
    const balanceZar = r.balance_after !== null && r.balance_after !== undefined
      ? centsToZar(Number(r.balance_after)).toFixed(2)
      : "";
    csv += [r.created_at, r.type, r.description, amountZar, balanceZar, r.reference_type || "", r.reference_id || ""].map(csvEscape).join(",") + "\n";
  }

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="zomieks-ledger-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
});

/* ------------------------------------------------------------------ */
/* Seller: Onboarding wizard                                           */
/* ------------------------------------------------------------------ */

sellerProfileRouter.get("/seller/onboarding", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const user = getUserContext(context);
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const row = await database
    .prepare("SELECT onboarding_step, onboarding_completed_at FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<{ onboarding_step: number; onboarding_completed_at: string | null }>();

  return context.json({
    step: row?.onboarding_step ?? 0,
    completedAt: row?.onboarding_completed_at ?? null,
  });
});

sellerProfileRouter.put("/seller/onboarding", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const user = getUserContext(context);
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{ step: number }>();
  const step = Number(body.step);
  if (!Number.isInteger(step) || step < 1 || step > 5) {
    return context.json({ error: "Step must be 1-5" }, 400);
  }

  // Use MAX to prevent regression
  const completedAt = step >= 5 ? ", onboarding_completed_at = datetime('now')" : "";
  await database
    .prepare(`UPDATE sellers SET onboarding_step = MAX(COALESCE(onboarding_step, 0), ?1)${completedAt} WHERE id = ?2`)
    .bind(step, user.id)
    .run();

  const updated = await database
    .prepare("SELECT onboarding_step, onboarding_completed_at FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<{ onboarding_step: number; onboarding_completed_at: string | null }>();

  return context.json({ ok: true, step: updated?.onboarding_step ?? step, completedAt: updated?.onboarding_completed_at ?? null });
});

sellerProfileRouter.post("/seller/onboarding/dismiss", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const user = getUserContext(context);
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  await database
    .prepare("UPDATE sellers SET onboarding_completed_at = datetime('now') WHERE id = ?1")
    .bind(user.id)
    .run();

  return context.json({ ok: true });
});
