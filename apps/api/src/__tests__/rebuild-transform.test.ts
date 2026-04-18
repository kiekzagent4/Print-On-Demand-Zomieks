/**
 * Unit tests for the CREATE TABLE → cents transform used by
 * rebuildMoneyColumnsAsCents in auto-migrate.ts.
 *
 * Regression cases driven by real schemas seen in the repo. If this file
 * fails after a schema change, the rebuild will also fail at runtime —
 * either update the test with the expected new output or fix the transform.
 */
import { describe, it, expect } from "vitest";
import { transformCreateTableForCents } from "../auto-migrate";

describe("transformCreateTableForCents", () => {
  it("rewrites a plain REAL money column to INTEGER", () => {
    const input = `CREATE TABLE seller_balances (seller_id TEXT PRIMARY KEY, available_amount REAL NOT NULL DEFAULT 0, pending_amount REAL NOT NULL DEFAULT 0)`;
    const out = transformCreateTableForCents(input, "seller_balances", ["available_amount", "pending_amount"]);
    expect(out).toContain(`CREATE TABLE "seller_balances_new"`);
    expect(out).toContain("available_amount INTEGER NOT NULL DEFAULT 0");
    expect(out).toContain("pending_amount INTEGER NOT NULL DEFAULT 0");
    expect(out).not.toContain("REAL");
  });

  it("re-scales numeric DEFAULTs by 100", () => {
    // category_pricing_rules — the case that originally broke the rebuild.
    const input = `CREATE TABLE category_pricing_rules (id TEXT PRIMARY KEY, category TEXT NOT NULL UNIQUE, base_fee_zar REAL NOT NULL DEFAULT 15, commission_percent REAL NOT NULL DEFAULT 3, seller_fee_percent REAL NOT NULL DEFAULT 10, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`;
    const out = transformCreateTableForCents(input, "category_pricing_rules", ["base_fee_zar"]);
    expect(out).toContain("base_fee_zar INTEGER NOT NULL DEFAULT 1500");
    // Non-money REAL columns are untouched.
    expect(out).toContain("commission_percent REAL NOT NULL DEFAULT 3");
    expect(out).toContain("seller_fee_percent REAL NOT NULL DEFAULT 10");
    // Function defaults preserved verbatim (the real reason to use a string
    // transform instead of a hand-rolled column rebuild).
    expect(out).toContain("DEFAULT (datetime('now'))");
  });

  it("preserves inline UNIQUE constraints", () => {
    const input = `CREATE TABLE t (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, price REAL NOT NULL DEFAULT 99.50)`;
    const out = transformCreateTableForCents(input, "t", ["price"]);
    expect(out).toContain("slug TEXT NOT NULL UNIQUE");
    expect(out).toContain("price INTEGER NOT NULL DEFAULT 9950");
  });

  it("preserves inline CHECK constraints that reference the money column", () => {
    // partner_withdrawal_requests has CHECK(amount > 0) — the cents version
    // still satisfies `> 0`, so carry it forward verbatim. The transform
    // does not try to be clever here; it just leaves the CHECK expression.
    const input = `CREATE TABLE partner_withdrawal_requests (id TEXT PRIMARY KEY, partner_id TEXT NOT NULL, amount REAL NOT NULL CHECK(amount > 0), status TEXT NOT NULL DEFAULT 'requested')`;
    const out = transformCreateTableForCents(input, "partner_withdrawal_requests", ["amount"]);
    expect(out).toContain("amount INTEGER NOT NULL CHECK(amount > 0)");
  });

  it("handles the `CREATE TABLE IF NOT EXISTS` form", () => {
    // SQLite normalises away `IF NOT EXISTS` when storing in sqlite_master,
    // but tolerate it anyway for future-proofing / direct callers.
    const input = `CREATE TABLE IF NOT EXISTS foo (amount REAL NOT NULL DEFAULT 0)`;
    const out = transformCreateTableForCents(input, "foo", ["amount"]);
    expect(out).toMatch(/^CREATE TABLE "foo_new"/);
  });

  it("does not touch columns that aren't in the money list", () => {
    const input = `CREATE TABLE products (base_price REAL NOT NULL DEFAULT 231, markup REAL NOT NULL DEFAULT 0, weight_grams REAL DEFAULT 180)`;
    const out = transformCreateTableForCents(input, "products", ["base_price", "markup"]);
    expect(out).toContain("base_price INTEGER NOT NULL DEFAULT 23100");
    expect(out).toContain("markup INTEGER NOT NULL DEFAULT 0");
    expect(out).toContain("weight_grams REAL DEFAULT 180");
  });

  it("handles decimal DEFAULTs", () => {
    const input = `CREATE TABLE t (price REAL DEFAULT 0.00, tip REAL DEFAULT 12.50)`;
    const out = transformCreateTableForCents(input, "t", ["price", "tip"]);
    expect(out).toContain("price INTEGER DEFAULT 0");
    expect(out).toContain("tip INTEGER DEFAULT 1250");
  });

  it("is idempotent: reapplying on an INTEGER schema is a no-op on those columns", () => {
    // If we accidentally call the transform on an already-rebuilt table,
    // columns already INTEGER shouldn't be touched again.
    const input = `CREATE TABLE t (amount INTEGER NOT NULL DEFAULT 0)`;
    const out = transformCreateTableForCents(input, "t", ["amount"]);
    // The only transformation is the CREATE TABLE rename.
    expect(out).toBe(`CREATE TABLE "t_new" (amount INTEGER NOT NULL DEFAULT 0)`);
  });
});
