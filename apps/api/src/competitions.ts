import { Hono } from "hono";
import { attachUserContext, getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { prepareLedgerEntry } from "./ledger";
import { sendEmail, competitionEntryEmail, competitionWonEmail } from "./email";
import { centsToZar, zarToCents } from "./money";

type Env = {
  DB?: D1Database;
  JWT_SECRET?: string;
  RESEND_API_KEY?: string;
};
type Variables = { user: { id: string; role: string } };

export const competitionsRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

/* ------------------------------------------------------------------ */
/*  PUBLIC — active competition + previous winners                     */
/* ------------------------------------------------------------------ */

competitionsRouter.get("/competitions/active", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const comp = await db
    .prepare(
      `SELECT id, title, description, prize_1st, prize_2nd, prize_3rd, currency,
              start_date, end_date, status, created_at
       FROM competitions
       WHERE status = 'active' AND end_date > datetime('now')
       ORDER BY created_at DESC LIMIT 1`,
    )
    .first();

  if (!comp) return c.json({ competition: null });

  const countRow = await db
    .prepare("SELECT COUNT(*) AS cnt FROM competition_entries WHERE competition_id = ?1")
    .bind(comp.id)
    .first<{ cnt: number }>();

  const recentEntrants = await db
    .prepare(
      `SELECT s.name, ce.entered_at
       FROM competition_entries ce
       JOIN sellers s ON s.id = ce.seller_id
       WHERE ce.competition_id = ?1
       ORDER BY ce.entered_at DESC LIMIT 10`,
    )
    .bind(comp.id)
    .all();

  // competitions.prize_* are stored as integer cents — convert for display.
  const compOut = comp
    ? {
        ...comp,
        prize_1st: centsToZar(Number(comp.prize_1st || 0)),
        prize_2nd: centsToZar(Number(comp.prize_2nd || 0)),
        prize_3rd: centsToZar(Number(comp.prize_3rd || 0)),
      }
    : null;

  return c.json({
    competition: compOut,
    entrantCount: countRow?.cnt || 0,
    recentEntrants: recentEntrants.results || [],
  });
});

competitionsRouter.get("/competitions/previous-winners", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const winners = await db
    .prepare(
      `SELECT c.id, c.title, c.prize_1st, c.prize_2nd, c.prize_3rd, c.currency,
              c.end_date, c.winner_1st_id, c.winner_2nd_id, c.winner_3rd_id,
              c.winner_1st_quote, c.winner_2nd_quote, c.winner_3rd_quote,
              s1.name AS winner_1st_name, s1.store_slug AS winner_1st_store,
              s2.name AS winner_2nd_name, s2.store_slug AS winner_2nd_store,
              s3.name AS winner_3rd_name, s3.store_slug AS winner_3rd_store
       FROM competitions c
       LEFT JOIN sellers s1 ON s1.id = c.winner_1st_id
       LEFT JOIN sellers s2 ON s2.id = c.winner_2nd_id
       LEFT JOIN sellers s3 ON s3.id = c.winner_3rd_id
       WHERE c.status = 'awarded'
       ORDER BY c.end_date DESC LIMIT 5`,
    )
    .all();

  // Fetch top 3 products for each 1st-place winner store
  const enriched = [];
  for (const w of (winners.results || []) as Record<string, unknown>[]) {
    let featuredProducts: unknown[] = [];
    if (w.winner_1st_id) {
      const prods = await db
        .prepare(
          `SELECT id, name, design_image_url, base_price, markup
           FROM products
           WHERE seller_id = ?1 AND status = 'published'
           ORDER BY created_at DESC LIMIT 3`,
        )
        .bind(w.winner_1st_id)
        .all();
      featuredProducts = prods.results || [];
    }
    enriched.push({ ...w, featuredProducts });
  }

  return c.json({ winners: enriched });
});

/* ------------------------------------------------------------------ */
/*  SELLER — enter, progress, tasks, entrants, leaderboard             */
/* ------------------------------------------------------------------ */

competitionsRouter.post("/competitions/:id/enter", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const user = getUserContext(c);
  const compId = c.req.param("id");

  // Check competition exists and is active
  const comp = await db
    .prepare("SELECT id, status, end_date FROM competitions WHERE id = ?1")
    .bind(compId)
    .first();
  if (!comp) return c.json({ error: "Competition not found" }, 404);
  if (comp.status !== "active") return c.json({ error: "Competition is not active" }, 400);

  // Check not already entered
  const existing = await db
    .prepare("SELECT id FROM competition_entries WHERE competition_id = ?1 AND seller_id = ?2")
    .bind(compId, user.id)
    .first();
  if (existing) return c.json({ error: "Already entered" }, 409);

  const entryId = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO competition_entries (id, competition_id, seller_id, task_signup)
       VALUES (?1, ?2, ?3, 1)`,
    )
    .bind(entryId, compId, user.id)
    .run();

  // Send entry confirmation email (fire & forget)
  const sellerRow = await db
    .prepare("SELECT name, email FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<{ name: string; email: string }>();
  if (sellerRow?.email) {
    const compDetails = await db
      .prepare("SELECT title, end_date FROM competitions WHERE id = ?1")
      .bind(compId)
      .first<{ title: string; end_date: string }>();
    if (compDetails) {
      const endFormatted = new Date(compDetails.end_date).toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric" });
      const entryEmail = competitionEntryEmail(sellerRow.name || "there", compDetails.title, endFormatted);
      entryEmail.to = sellerRow.email;
      c.executionCtx.waitUntil(
        sendEmail(entryEmail, c.env.RESEND_API_KEY).catch((err) => console.error("[competitions:entry] email failed:", err?.message || err))
      );
    }
  }

  return c.json({ ok: true, entryId });
});

competitionsRouter.get("/competitions/:id/my-progress", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const user = getUserContext(c);
  const compId = c.req.param("id");

  const entry = await db
    .prepare(
      `SELECT * FROM competition_entries WHERE competition_id = ?1 AND seller_id = ?2`,
    )
    .bind(compId, user.id)
    .first();

  if (!entry) return c.json({ entered: false });

  // Count daily challenge claims
  const dailyResult = await db.prepare(
    "SELECT COUNT(*) as cnt FROM competition_daily_claims WHERE competition_id = ?1 AND seller_id = ?2"
  ).bind(compId, user.id).first<{ cnt: number }>().catch(() => null);
  const dailyClaims = dailyResult?.cnt ?? 0;

  // Calculate total entries (base + referrals + bonuses + daily claims)
  const bonusReferrals = Math.max(0, Number(entry.total_referrals || 0) - 3);
  const totalEntries =
    1 +
    bonusReferrals +
    Number(entry.bonus_social_share || 0) +
    Number(entry.bonus_sale || 0) * 2 +
    Number(entry.bonus_kyc || 0) +
    dailyClaims;

  return c.json({ entered: true, ...entry, totalEntries, dailyClaims });
});

competitionsRouter.put("/competitions/:id/tasks/refresh", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const user = getUserContext(c);
  const compId = c.req.param("id");

  const entry = await db
    .prepare("SELECT id FROM competition_entries WHERE competition_id = ?1 AND seller_id = ?2")
    .bind(compId, user.id)
    .first();
  if (!entry) return c.json({ error: "Not entered" }, 400);

  // Auto-detect task completion
  const [designCount, seller, publishedCount, referralCount, kycStatus, saleCount] =
    await Promise.all([
      db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM products WHERE seller_id = ?1 AND design_image_url IS NOT NULL",
        )
        .bind(user.id)
        .first<{ cnt: number }>(),
      db
        .prepare("SELECT store_slug, kyc_status FROM sellers WHERE id = ?1")
        .bind(user.id)
        .first<{ store_slug: string | null; kyc_status: string | null }>(),
      db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM products WHERE seller_id = ?1 AND status = 'published'",
        )
        .bind(user.id)
        .first<{ cnt: number }>(),
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM sellers WHERE referred_by_code IN
           (SELECT code FROM referral_codes WHERE seller_id = ?1)`,
        )
        .bind(user.id)
        .first<{ cnt: number }>(),
      db
        .prepare("SELECT kyc_status FROM sellers WHERE id = ?1")
        .bind(user.id)
        .first<{ kyc_status: string | null }>(),
      db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM orders WHERE seller_id = ?1 AND status = 'paid'",
        )
        .bind(user.id)
        .first<{ cnt: number }>(),
    ]);

  const taskDesign = (designCount?.cnt || 0) > 0 ? 1 : 0;
  const taskWebsite = seller?.store_slug ? 1 : 0;
  const taskListProduct = (publishedCount?.cnt || 0) > 0 ? 1 : 0;
  const totalReferrals = referralCount?.cnt || 0;
  const taskReferrals = totalReferrals >= 3 ? 1 : 0;
  const bonusKyc = (kycStatus?.kyc_status === "approved" || kycStatus?.kyc_status === "verified") ? 1 : 0;
  const bonusSale = (saleCount?.cnt || 0) > 0 ? 1 : 0;

  const isQualified =
    taskDesign && taskWebsite && taskListProduct && taskReferrals ? 1 : 0;

  await db
    .prepare(
      `UPDATE competition_entries
       SET task_design = ?1, task_website = ?2, task_list_product = ?3,
           task_referrals = ?4, total_referrals = ?5, bonus_kyc = ?6,
           bonus_sale = ?7, is_qualified = ?8
       WHERE competition_id = ?9 AND seller_id = ?10`,
    )
    .bind(
      taskDesign,
      taskWebsite,
      taskListProduct,
      taskReferrals,
      totalReferrals,
      bonusKyc,
      bonusSale,
      isQualified,
      compId,
      user.id,
    )
    .run();

  return c.json({
    ok: true,
    tasks: {
      signup: 1,
      design: taskDesign,
      website: taskWebsite,
      shareStore: 0, // self-reported, preserved from existing value
      referrals: taskReferrals,
      listProduct: taskListProduct,
    },
    totalReferrals,
    bonusKyc,
    bonusSale,
    isQualified,
  });
});

competitionsRouter.put("/competitions/:id/tasks/share-store", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const user = getUserContext(c);
  const compId = c.req.param("id");

  await db
    .prepare(
      `UPDATE competition_entries SET task_share_store = 1
       WHERE competition_id = ?1 AND seller_id = ?2`,
    )
    .bind(compId, user.id)
    .run();

  // Re-check qualification
  const entry = await db
    .prepare("SELECT * FROM competition_entries WHERE competition_id = ?1 AND seller_id = ?2")
    .bind(compId, user.id)
    .first();

  if (entry) {
    const qualified =
      Number(entry.task_signup) &&
      Number(entry.task_design) &&
      Number(entry.task_website) &&
      Number(entry.task_share_store) &&
      Number(entry.task_referrals) &&
      Number(entry.task_list_product)
        ? 1
        : 0;

    await db
      .prepare(
        "UPDATE competition_entries SET is_qualified = ?1 WHERE competition_id = ?2 AND seller_id = ?3",
      )
      .bind(qualified, compId, user.id)
      .run();
  }

  return c.json({ ok: true });
});

competitionsRouter.put("/competitions/:id/tasks/social-share", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const user = getUserContext(c);
  const compId = c.req.param("id");

  await db
    .prepare(
      `UPDATE competition_entries SET bonus_social_share = 1
       WHERE competition_id = ?1 AND seller_id = ?2`,
    )
    .bind(compId, user.id)
    .run();

  return c.json({ ok: true });
});

competitionsRouter.get("/competitions/:id/entrants", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const compId = c.req.param("id");

  const entrants = await db
    .prepare(
      `SELECT ce.seller_id, s.name, ce.entered_at, ce.is_qualified,
              ce.task_signup, ce.task_design, ce.task_website,
              ce.task_share_store, ce.task_referrals, ce.task_list_product
       FROM competition_entries ce
       JOIN sellers s ON s.id = ce.seller_id
       WHERE ce.competition_id = ?1
       ORDER BY ce.entered_at DESC
       LIMIT 200`,
    )
    .bind(compId)
    .all();

  return c.json({ entrants: entrants.results || [] });
});

competitionsRouter.get("/competitions/:id/leaderboard", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const compId = c.req.param("id");

  const leaders = await db
    .prepare(
      `SELECT ce.seller_id, s.name, ce.total_referrals
       FROM competition_entries ce
       JOIN sellers s ON s.id = ce.seller_id
       WHERE ce.competition_id = ?1 AND ce.total_referrals > 0
       ORDER BY ce.total_referrals DESC LIMIT 10`,
    )
    .bind(compId)
    .all();

  return c.json({ leaderboard: leaders.results || [] });
});

/* ------------------------------------------------------------------ */
/*  ADMIN — CRUD + draw winners                                        */
/* ------------------------------------------------------------------ */

competitionsRouter.get("/admin/competitions", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const comps = await db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM competition_entries WHERE competition_id = c.id) AS entrant_count,
              (SELECT COUNT(*) FROM competition_entries WHERE competition_id = c.id AND is_qualified = 1) AS qualified_count
       FROM competitions c
       ORDER BY c.created_at DESC`,
    )
    .all();

  return c.json({ competitions: comps.results || [] });
});

competitionsRouter.post("/admin/competitions", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const body = await c.req.json<{
    title: string;
    description?: string;
    prize_1st: number;
    prize_2nd?: number;
    prize_3rd?: number;
    start_date: string;
    end_date: string;
  }>();

  if (!body.title || !body.prize_1st || !body.start_date || !body.end_date) {
    return c.json({ error: "Missing required fields" }, 400);
  }

  const id = crypto.randomUUID();
  // prize_* values come from admin UI (rands) — persist as integer cents.
  await db
    .prepare(
      `INSERT INTO competitions (id, title, description, prize_1st, prize_2nd, prize_3rd, start_date, end_date, status)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'active')`,
    )
    .bind(
      id,
      body.title,
      body.description || "",
      zarToCents(body.prize_1st),
      zarToCents(body.prize_2nd || 0),
      zarToCents(body.prize_3rd || 0),
      body.start_date,
      body.end_date,
    )
    .run();

  return c.json({ ok: true, id });
});

competitionsRouter.put("/admin/competitions/:id", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const compId = c.req.param("id");

  const body = await c.req.json<{
    title?: string;
    description?: string;
    prize_1st?: number;
    prize_2nd?: number;
    prize_3rd?: number;
    start_date?: string;
    end_date?: string;
    status?: string;
    winner_1st_quote?: string;
    winner_2nd_quote?: string;
    winner_3rd_quote?: string;
  }>();

  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  const addField = (name: string, value: unknown) => {
    if (value !== undefined) {
      fields.push(`${name} = ?${idx}`);
      values.push(value);
      idx++;
    }
  };

  addField("title", body.title);
  addField("description", body.description);
  // Admin sends prizes in rands — convert to integer cents before binding.
  addField("prize_1st", body.prize_1st !== undefined ? zarToCents(body.prize_1st) : undefined);
  addField("prize_2nd", body.prize_2nd !== undefined ? zarToCents(body.prize_2nd) : undefined);
  addField("prize_3rd", body.prize_3rd !== undefined ? zarToCents(body.prize_3rd) : undefined);
  addField("start_date", body.start_date);
  addField("end_date", body.end_date);
  addField("status", body.status);
  addField("winner_1st_quote", body.winner_1st_quote);
  addField("winner_2nd_quote", body.winner_2nd_quote);
  addField("winner_3rd_quote", body.winner_3rd_quote);

  if (fields.length === 0) return c.json({ error: "Nothing to update" }, 400);

  values.push(compId);
  await db
    .prepare(`UPDATE competitions SET ${fields.join(", ")} WHERE id = ?${idx}`)
    .bind(...values)
    .run();

  return c.json({ ok: true });
});

competitionsRouter.get("/admin/competitions/:id/entrants", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const compId = c.req.param("id");

  const entrants = await db
    .prepare(
      `SELECT ce.*, s.name, s.email, s.store_slug
       FROM competition_entries ce
       JOIN sellers s ON s.id = ce.seller_id
       WHERE ce.competition_id = ?1
       ORDER BY ce.entered_at DESC
       LIMIT 500`,
    )
    .bind(compId)
    .all();

  return c.json({ entrants: entrants.results || [] });
});

competitionsRouter.post("/admin/competitions/:id/draw", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const compId = c.req.param("id");

  // Verify competition exists and is drawable
  const comp = await db
    .prepare("SELECT * FROM competitions WHERE id = ?1")
    .bind(compId)
    .first<Record<string, unknown>>();
  if (!comp) return c.json({ error: "Competition not found" }, 404);
  if (comp.winner_1st_id) return c.json({ error: "Winners already drawn" }, 400);

  // Get qualified entrants
  const qualifiedResult = await db
    .prepare(
      `SELECT ce.seller_id, ce.total_referrals, ce.bonus_social_share, ce.bonus_sale, ce.bonus_kyc,
              s.name
       FROM competition_entries ce
       JOIN sellers s ON s.id = ce.seller_id AND s.id IS NOT NULL
       WHERE ce.competition_id = ?1 AND ce.is_qualified = 1`,
    )
    .bind(compId)
    .all();

  const qualified = (qualifiedResult.results || []) as Array<{
    seller_id: string;
    total_referrals: number;
    bonus_social_share: number;
    bonus_sale: number;
    bonus_kyc: number;
    name: string;
  }>;

  if (qualified.length === 0) {
    return c.json({ error: "No qualified entrants" }, 400);
  }

  // Build weighted pool (including daily challenge claims)
  const pool: Array<{ sellerId: string; name: string }> = [];
  for (const e of qualified) {
    const dailyResult = await db.prepare(
      "SELECT COUNT(*) as cnt FROM competition_daily_claims WHERE competition_id = ?1 AND seller_id = ?2"
    ).bind(compId, String(e.seller_id)).first<{ cnt: number }>().catch(() => null);
    const dailyClaims = dailyResult?.cnt ?? 0;

    const bonusReferrals = Math.max(0, Number(e.total_referrals) - 3);
    const totalEntries =
      1 +
      bonusReferrals +
      Number(e.bonus_social_share) +
      Number(e.bonus_sale) * 2 +
      Number(e.bonus_kyc) +
      dailyClaims;
    for (let i = 0; i < totalEntries; i++) {
      pool.push({ sellerId: String(e.seller_id), name: String(e.name) });
    }
  }

  // Shuffle and pick winners (no duplicates)
  const shuffle = (arr: typeof pool) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  };
  shuffle(pool);

  const winners: Array<{ sellerId: string; name: string; place: string; amount: number }> = [];
  const usedIds = new Set<string>();

  const pickWinner = (place: string, amount: number) => {
    if (amount <= 0) return;
    const entry = pool.find((p) => !usedIds.has(p.sellerId));
    if (!entry) return;
    usedIds.add(entry.sellerId);
    winners.push({ sellerId: entry.sellerId, name: entry.name, place, amount });
  };

  pickWinner("1st", Number(comp.prize_1st));
  pickWinner("2nd", Number(comp.prize_2nd));
  pickWinner("3rd", Number(comp.prize_3rd));

  // Update competition with winners
  await db
    .prepare(
      `UPDATE competitions SET status = 'awarded',
       winner_1st_id = ?1, winner_2nd_id = ?2, winner_3rd_id = ?3
       WHERE id = ?4`,
    )
    .bind(
      winners[0]?.sellerId || null,
      winners[1]?.sellerId || null,
      winners[2]?.sellerId || null,
      compId,
    )
    .run();

  // Payout through ledger + update balances + notify winners. Per-winner
  // batch so a failure on one winner doesn't leave half of them with a
  // ledger entry but no balance credit (or vice versa).
  for (const w of winners) {
    await db.batch([
      db.prepare(
        `INSERT INTO seller_balances (seller_id, available_amount, pending_amount)
         VALUES (?1, ?2, 0)
         ON CONFLICT(seller_id) DO UPDATE SET
           available_amount = available_amount + ?2,
           updated_at = CURRENT_TIMESTAMP`,
      ).bind(w.sellerId, w.amount),
      prepareLedgerEntry(db, {
        sellerId: w.sellerId,
        type: "competition_prize",
        amount: w.amount,
        referenceType: "competition",
        referenceId: compId,
        description: `Competition prize (${w.place}) - ${comp.title}`,
      }),
    ]);

    // Send winner notification email (fire & forget)
    const winnerRow = await db
      .prepare("SELECT email FROM sellers WHERE id = ?1")
      .bind(w.sellerId)
      .first<{ email: string }>();
    if (winnerRow?.email) {
      // w.amount is cents; email template expects rands.
      const wonEmail = competitionWonEmail(w.name || "there", w.place, centsToZar(w.amount), String(comp.title));
      wonEmail.to = winnerRow.email;
      c.executionCtx.waitUntil(
        sendEmail(wonEmail, c.env.RESEND_API_KEY).catch((err) => console.error("[competitions:winner] email failed:", err?.message || err))
      );
    }
  }

  return c.json({ ok: true, winners });
});

/* ------------------------------------------------------------------ */
/*  ADMIN — manually select winners (instead of random draw)           */
/* ------------------------------------------------------------------ */

competitionsRouter.post("/admin/competitions/:id/select-winners", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const compId = c.req.param("id");

  const body = await c.req.json<{
    winner_1st_id?: string | null;
    winner_2nd_id?: string | null;
    winner_3rd_id?: string | null;
  }>().catch(() => ({} as { winner_1st_id?: string | null; winner_2nd_id?: string | null; winner_3rd_id?: string | null }));

  const pick1 = body.winner_1st_id || null;
  const pick2 = body.winner_2nd_id || null;
  const pick3 = body.winner_3rd_id || null;

  if (!pick1 && !pick2 && !pick3) {
    return c.json({ error: "Select at least one winner." }, 400);
  }

  // Ensure winners are distinct
  const picked = [pick1, pick2, pick3].filter(Boolean) as string[];
  if (new Set(picked).size !== picked.length) {
    return c.json({ error: "The same seller cannot be chosen for multiple places." }, 400);
  }

  // Verify competition exists and hasn't been awarded
  const comp = await db
    .prepare("SELECT * FROM competitions WHERE id = ?1")
    .bind(compId)
    .first<Record<string, unknown>>();
  if (!comp) return c.json({ error: "Competition not found" }, 404);
  if (comp.winner_1st_id) return c.json({ error: "Winners already selected for this competition." }, 400);

  // Verify each selected seller has an entry for this competition (don't require qualified —
  // admin may choose any entrant on merit)
  const placeholders = picked.map((_, i) => `?${i + 2}`).join(",");
  const entriesResult = await db
    .prepare(
      `SELECT ce.seller_id, s.name, s.email
       FROM competition_entries ce
       JOIN sellers s ON s.id = ce.seller_id
       WHERE ce.competition_id = ?1 AND ce.seller_id IN (${placeholders})`
    )
    .bind(compId, ...picked)
    .all();
  const entries = (entriesResult.results || []) as Array<{ seller_id: string; name: string; email: string }>;
  const entryMap = new Map(entries.map((e) => [String(e.seller_id), e]));
  for (const id of picked) {
    if (!entryMap.has(id)) {
      return c.json({ error: `Selected seller ${id} is not an entrant for this competition.` }, 400);
    }
  }

  // Build winners list with prize amounts
  const winners: Array<{ sellerId: string; name: string; email: string; place: string; amount: number }> = [];
  const pushWin = (place: string, sellerId: string | null, amount: number) => {
    if (!sellerId || amount <= 0) return;
    const e = entryMap.get(sellerId);
    if (!e) return;
    winners.push({ sellerId, name: e.name || "there", email: e.email || "", place, amount });
  };
  pushWin("1st", pick1, Number(comp.prize_1st));
  pushWin("2nd", pick2, Number(comp.prize_2nd));
  pushWin("3rd", pick3, Number(comp.prize_3rd));

  // Update competition with winners
  await db
    .prepare(
      `UPDATE competitions SET status = 'awarded',
       winner_1st_id = ?1, winner_2nd_id = ?2, winner_3rd_id = ?3
       WHERE id = ?4`
    )
    .bind(pick1, pick2, pick3, compId)
    .run();

  // Payout through ledger + update balances + notify winners. Per-winner
  // batch so a partial crash can't leave one of balance/ledger written
  // without the other.
  for (const w of winners) {
    await db.batch([
      db.prepare(
        `INSERT INTO seller_balances (seller_id, available_amount, pending_amount)
         VALUES (?1, ?2, 0)
         ON CONFLICT(seller_id) DO UPDATE SET
           available_amount = available_amount + ?2,
           updated_at = CURRENT_TIMESTAMP`
      ).bind(w.sellerId, w.amount),
      prepareLedgerEntry(db, {
        sellerId: w.sellerId,
        type: "competition_prize",
        amount: w.amount,
        referenceType: "competition",
        referenceId: compId,
        description: `Competition prize (${w.place}) - ${comp.title}`,
      }),
    ]);

    if (w.email) {
      // w.amount is cents; email template expects rands.
      const wonEmail = competitionWonEmail(w.name, w.place, centsToZar(w.amount), String(comp.title));
      wonEmail.to = w.email;
      c.executionCtx.waitUntil(
        sendEmail(wonEmail, c.env.RESEND_API_KEY).catch((err) => console.error("[competitions:winner] email failed:", err?.message || err))
      );
    }
  }

  return c.json({
    ok: true,
    winners: winners.map(({ sellerId, name, place, amount }) => ({ sellerId, name, place, amount })),
  });
});

/* ------------------------------------------------------------------ */
/*  PUBLIC — check if seller has competition badge                     */
/* ------------------------------------------------------------------ */

competitionsRouter.get("/competitions/badge/:sellerId", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const sellerId = c.req.param("sellerId");

  const entry = await db
    .prepare(
      `SELECT ce.is_qualified FROM competition_entries ce
       JOIN competitions c ON c.id = ce.competition_id
       WHERE ce.seller_id = ?1 AND c.status = 'active' AND ce.is_qualified = 1
       LIMIT 1`,
    )
    .bind(sellerId)
    .first();

  return c.json({ hasBadge: !!entry });
});

/* ------------------------------------------------------------------ */
/*  DAILY CHALLENGE — earn +1 entry per day                            */
/* ------------------------------------------------------------------ */

const DAILY_CHALLENGES = [
  { type: "free", label: "Free Entry Sunday", description: "Claim your free daily entry!", icon: "🎁" },
  { type: "share-store", label: "Share Your Store", description: "Share your store link with someone today", icon: "📤" },
  { type: "create-design", label: "Create a Design", description: "Open the design tool and create or edit a design", icon: "🎨" },
  { type: "invite-friend", label: "Invite a Friend", description: "Share your referral link with a friend", icon: "👥" },
  { type: "check-analytics", label: "Check Your Stats", description: "Visit your analytics page today", icon: "📊" },
  { type: "share-product", label: "Share a Product", description: "Share one of your products on social media", icon: "📱" },
  { type: "update-store", label: "Update Your Store", description: "Visit the website builder and tweak your store", icon: "🏪" },
];

competitionsRouter.get("/competitions/:id/daily-challenge", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const user = getUserContext(c);
  const compId = c.req.param("id");

  const today = new Date().toISOString().slice(0, 10);
  const dayOfWeek = new Date().getDay(); // 0=Sun, 1=Mon...6=Sat
  const challenge = DAILY_CHALLENGES[dayOfWeek];

  const [claimed, totalResult] = await Promise.all([
    db.prepare("SELECT id FROM competition_daily_claims WHERE competition_id = ?1 AND seller_id = ?2 AND claim_date = ?3")
      .bind(compId, user.id, today).first(),
    db.prepare("SELECT COUNT(*) as cnt FROM competition_daily_claims WHERE competition_id = ?1 AND seller_id = ?2")
      .bind(compId, user.id).first<{ cnt: number }>(),
  ]);

  return c.json({
    challenge,
    date: today,
    claimed: !!claimed,
    totalDailyClaims: totalResult?.cnt ?? 0,
  });
});

competitionsRouter.post("/competitions/:id/daily-challenge/claim", attachUserContext, async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);
  const user = getUserContext(c);
  const compId = c.req.param("id");

  // Must have entered the competition
  const entry = await db
    .prepare("SELECT id FROM competition_entries WHERE competition_id = ?1 AND seller_id = ?2")
    .bind(compId, user.id).first();
  if (!entry) return c.json({ error: "Enter the competition first" }, 400);

  const today = new Date().toISOString().slice(0, 10);
  const dayOfWeek = new Date().getDay();
  const challenge = DAILY_CHALLENGES[dayOfWeek];

  try {
    await db.prepare(
      "INSERT INTO competition_daily_claims (competition_id, seller_id, claim_date, challenge_type) VALUES (?1, ?2, ?3, ?4)"
    ).bind(compId, user.id, today, challenge.type).run();
  } catch {
    return c.json({ error: "Already claimed today" }, 409);
  }

  const total = await db.prepare(
    "SELECT COUNT(*) as cnt FROM competition_daily_claims WHERE competition_id = ?1 AND seller_id = ?2"
  ).bind(compId, user.id).first<{ cnt: number }>();

  return c.json({ ok: true, totalDailyClaims: total?.cnt ?? 1, bonusEntry: 1 });
});
