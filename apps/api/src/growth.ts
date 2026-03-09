import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const growthRouter = new Hono<{ Variables: Variables }>();

growthRouter.get("/seller/growth", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);

  const referrals = await database
    .prepare(
      `
      SELECT id, code, active, conversions_count, created_at, updated_at
      FROM referral_codes
      WHERE seller_id = ?1
      ORDER BY created_at DESC
      `
    )
    .bind(user.id)
    .all();

  return context.json({ coupons: [], referrals: referrals.results || [] });
});

growthRouter.post("/seller/referrals", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    code?: string;
  };

  const id = crypto.randomUUID();
  const code = (payload.code || `REF-${user.id.slice(0, 4)}-${Math.random().toString(36).slice(2, 6)}`).toUpperCase();

  await database
    .prepare(
      `
      INSERT INTO referral_codes (id, seller_id, code)
      VALUES (?1, ?2, ?3)
      `
    )
    .bind(id, user.id, code)
    .run();

  return context.json({ id, code }, 201);
});

/* ------------------------------------------------------------------ */
/*  GET /seller/referrals/details — Detailed referral breakdown        */
/* ------------------------------------------------------------------ */
growthRouter.get("/seller/referrals/details", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);

  // Get referral code(s) for this seller
  const codes = await database
    .prepare("SELECT id, code, active, created_at FROM referral_codes WHERE seller_id = ?1 ORDER BY created_at DESC")
    .bind(user.id)
    .all();

  const referralCode = (codes.results || [])[0]?.code as string | undefined;

  // Get referred sellers (those who registered with this seller's referral code)
  const referred = await database
    .prepare(`
      SELECT s.id, s.name, s.store_slug, s.created_at,
             rc.created_at AS code_activated_at
      FROM sellers s
      INNER JOIN referral_codes rc ON s.referred_by_code = rc.code
      WHERE rc.seller_id = ?1
      ORDER BY s.created_at DESC
    `)
    .bind(user.id)
    .all();

  // Get commissions from referral_commissions table
  const commissions = await database
    .prepare(`
      SELECT rc.referred_seller_id, rc.order_id, rc.sale_amount, rc.commission_amount, rc.created_at,
             o.order_ref
      FROM referral_commissions rc
      LEFT JOIN orders o ON rc.order_id = o.id
      WHERE rc.referrer_seller_id = ?1
      ORDER BY rc.created_at DESC
    `)
    .bind(user.id)
    .all();

  const commissionRows = (commissions.results || []) as Array<{
    referred_seller_id: string;
    order_id: string;
    sale_amount: number;
    commission_amount: number;
    created_at: string;
    order_ref: string | null;
  }>;

  // Build per-referred-seller breakdown
  const rewardWindowMonths = 2;
  const referredSellers = ((referred.results || []) as Array<{
    id: string; name: string; store_slug: string | null; created_at: string; code_activated_at: string;
  }>).map((s) => {
    const joinedAt = s.created_at;
    const windowEnd = new Date(joinedAt);
    windowEnd.setMonth(windowEnd.getMonth() + rewardWindowMonths);
    const now = new Date();
    const isActive = now < windowEnd;
    const daysRemaining = isActive ? Math.ceil((windowEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : 0;

    const sellerCommissions = commissionRows.filter((c) => c.referred_seller_id === s.id);
    const totalEarnings = sellerCommissions.reduce((sum, c) => sum + c.commission_amount, 0);
    const totalSales = sellerCommissions.length;

    return {
      id: s.id,
      name: s.name || "Unnamed Store",
      storeSlug: s.store_slug || "",
      joinedAt,
      rewardWindowEnds: windowEnd.toISOString(),
      isActive,
      daysRemaining,
      totalSales,
      totalEarnings: Math.round(totalEarnings * 100) / 100,
      recentCommissions: sellerCommissions.slice(0, 10).map((c) => ({
        orderRef: c.order_ref || c.order_id.slice(0, 8),
        saleAmount: c.sale_amount,
        commission: c.commission_amount,
        date: c.created_at,
      })),
    };
  });

  const lifetimeEarnings = Math.round(commissionRows.reduce((sum, c) => sum + c.commission_amount, 0) * 100) / 100;
  const activeReferrals = referredSellers.filter((s) => s.isActive).length;
  const totalReferredSales = commissionRows.length;

  return context.json({
    referralCode: referralCode || null,
    lifetimeEarnings,
    activeReferrals,
    totalReferredSales,
    referredSellers,
  });
});

/* ------------------------------------------------------------------ */
/*  GET /admin/referrals — Platform-wide referral stats                */
/* ------------------------------------------------------------------ */
growthRouter.get("/admin/referrals", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  // Total commissions paid
  const totalResult = await database
    .prepare("SELECT COALESCE(SUM(commission_amount), 0) AS total FROM referral_commissions")
    .first<{ total: number }>();

  // Active referral relationships
  const activeResult = await database
    .prepare("SELECT COUNT(*) AS cnt FROM sellers WHERE referred_by_code IS NOT NULL")
    .first<{ cnt: number }>();

  // Top referrers
  const topReferrers = await database
    .prepare(`
      SELECT rc.seller_id, s.name, rc.code,
             COUNT(DISTINCT s2.id) AS referral_count,
             COALESCE(SUM(rcom.commission_amount), 0) AS total_earned
      FROM referral_codes rc
      INNER JOIN sellers s ON rc.seller_id = s.id
      LEFT JOIN sellers s2 ON s2.referred_by_code = rc.code
      LEFT JOIN referral_commissions rcom ON rcom.referrer_seller_id = rc.seller_id
      GROUP BY rc.seller_id
      HAVING referral_count > 0
      ORDER BY total_earned DESC
      LIMIT 10
    `)
    .all();

  // Recent commissions
  const recent = await database
    .prepare(`
      SELECT rc.commission_amount, rc.sale_amount, rc.created_at,
             s1.name AS referrer_name, s2.name AS referred_name
      FROM referral_commissions rc
      INNER JOIN sellers s1 ON rc.referrer_seller_id = s1.id
      INNER JOIN sellers s2 ON rc.referred_seller_id = s2.id
      ORDER BY rc.created_at DESC
      LIMIT 20
    `)
    .all();

  return context.json({
    totalCommissionsPaid: totalResult?.total || 0,
    activeReferralRelationships: activeResult?.cnt || 0,
    topReferrers: topReferrers.results || [],
    recentCommissions: recent.results || [],
  });
});
