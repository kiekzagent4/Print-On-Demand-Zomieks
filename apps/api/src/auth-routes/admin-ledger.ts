import { requireRole } from "../auth";
import { requireDatabase } from "../db";
import { centsToZar } from "../money";
import { createRouter } from "./types";

export const adminLedgerRouter = createRouter();

// Admin: platform-wide ledger view
adminLedgerRouter.get("/admin/ledger", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const limit = Math.min(Number(context.req.query("limit") || 50), 100);
  const cursor = context.req.query("cursor");
  const sellerId = context.req.query("seller_id");
  const typeFilter = context.req.query("type");

  let query = `SELECT l.id, l.seller_id, s.name AS seller_name, l.type, l.amount, l.balance_after,
                      l.reference_type, l.reference_id, l.description, l.created_at
               FROM ledger_entries l
               LEFT JOIN sellers s ON s.id = l.seller_id
               WHERE 1=1`;
  const binds: unknown[] = [];
  let bindIdx = 1;

  if (sellerId) {
    query += ` AND l.seller_id = ?${bindIdx}`;
    binds.push(sellerId);
    bindIdx++;
  }
  if (typeFilter) {
    query += ` AND l.type = ?${bindIdx}`;
    binds.push(typeFilter);
    bindIdx++;
  }
  if (cursor) {
    query += ` AND l.created_at < ?${bindIdx}`;
    binds.push(cursor);
    bindIdx++;
  }

  query += ` ORDER BY l.created_at DESC LIMIT ?${bindIdx}`;
  binds.push(limit + 1);

  const result = await database.prepare(query).bind(...binds).all();
  const rows = (result.results || []) as Record<string, unknown>[];
  const hasMore = rows.length > limit;
  const entriesRaw = hasMore ? rows.slice(0, limit) : rows;
  // ledger_entries.amount + .balance_after are integer cents — convert for display.
  const entries = entriesRaw.map((r) => ({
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
  const nextCursor = hasMore ? String((entries[entries.length - 1] as Record<string, unknown>).created_at) : null;

  return context.json({ entries, nextCursor });
});
