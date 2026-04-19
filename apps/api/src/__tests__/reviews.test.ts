import { describe, it, expect } from "vitest";
import { issueReviewToken, verifyReviewToken, isVerifiedPurchase } from "../reviews";

/**
 * Minimal D1-shaped stub: every fluent chain resolves to the row this stub
 * was primed with. Enough to exercise the branches in reviews.ts without
 * pulling in the full D1 driver.
 */
function stubDb(row: Record<string, unknown> | null) {
  return {
    prepare() {
      return {
        bind() {
          return {
            first: async () => row,
          };
        },
      };
    },
  } as unknown as D1Database;
}

const SECRET = "test-secret-abcdefghijklmnopqrstuvwxyz123456";
const OTHER_SECRET = "different-secret-abcdefghij123456";

describe("reviews", () => {
  describe("issueReviewToken", () => {
    it("is deterministic for the same inputs and secret", async () => {
      const a = await issueReviewToken("order-1", "buyer@example.com", SECRET);
      const b = await issueReviewToken("order-1", "buyer@example.com", SECRET);
      expect(a).toBe(b);
    });

    it("normalises email casing", async () => {
      const lower = await issueReviewToken("order-1", "buyer@example.com", SECRET);
      const upper = await issueReviewToken("order-1", "Buyer@Example.COM", SECRET);
      expect(lower).toBe(upper);
    });

    it("returns a 32-char base64url string (no padding, no + or /)", async () => {
      const t = await issueReviewToken("order-xyz", "someone@zomieks.com", SECRET);
      expect(t).toHaveLength(32);
      expect(t).toMatch(/^[A-Za-z0-9_-]{32}$/);
    });

    it("changes when the order id changes", async () => {
      const a = await issueReviewToken("order-1", "buyer@example.com", SECRET);
      const b = await issueReviewToken("order-2", "buyer@example.com", SECRET);
      expect(a).not.toBe(b);
    });

    it("changes when the email changes", async () => {
      const a = await issueReviewToken("order-1", "a@example.com", SECRET);
      const b = await issueReviewToken("order-1", "b@example.com", SECRET);
      expect(a).not.toBe(b);
    });

    it("changes when the secret changes", async () => {
      const a = await issueReviewToken("order-1", "buyer@example.com", SECRET);
      const b = await issueReviewToken("order-1", "buyer@example.com", OTHER_SECRET);
      expect(a).not.toBe(b);
    });
  });

  describe("verifyReviewToken", () => {
    it("returns null for a malformed token", async () => {
      const db = stubDb(null);
      expect(await verifyReviewToken("", db, SECRET)).toBeNull();
      expect(await verifyReviewToken("too-short", db, SECRET)).toBeNull();
      // Length must be exactly 32; 33 chars must also fail.
      expect(await verifyReviewToken("x".repeat(33), db, SECRET)).toBeNull();
    });

    it("returns null when the token isn't in the DB", async () => {
      const db = stubDb(null);
      const t = await issueReviewToken("order-1", "buyer@example.com", SECRET);
      expect(await verifyReviewToken(t, db, SECRET)).toBeNull();
    });

    it("returns null when the stored row's HMAC doesn't match the token", async () => {
      // The token was issued for order-1 + buyer@ — but the DB row claims
      // order-2 + buyer@. Either a column was tampered with or the token is
      // counterfeit; either way verification must fail.
      const token = await issueReviewToken("order-1", "buyer@example.com", SECRET);
      const db = stubDb({ order_id: "order-2", product_id: "prod-1", buyer_email: "buyer@example.com" });
      expect(await verifyReviewToken(token, db, SECRET)).toBeNull();
    });

    it("returns null when the secret is wrong", async () => {
      const token = await issueReviewToken("order-1", "buyer@example.com", SECRET);
      const db = stubDb({ order_id: "order-1", product_id: "prod-1", buyer_email: "buyer@example.com" });
      expect(await verifyReviewToken(token, db, OTHER_SECRET)).toBeNull();
    });

    it("returns the row's fields when signature + secret + inputs all match", async () => {
      const token = await issueReviewToken("order-1", "buyer@example.com", SECRET);
      const db = stubDb({ order_id: "order-1", product_id: "prod-1", buyer_email: "buyer@example.com" });
      const res = await verifyReviewToken(token, db, SECRET);
      expect(res).toEqual({ orderId: "order-1", productId: "prod-1", buyerEmail: "buyer@example.com" });
    });

    it("returns null when order_id is missing on the row", async () => {
      const token = await issueReviewToken("order-1", "buyer@example.com", SECRET);
      const db = stubDb({ order_id: null, product_id: "prod-1", buyer_email: "buyer@example.com" });
      expect(await verifyReviewToken(token, db, SECRET)).toBeNull();
    });
  });

  describe("isVerifiedPurchase", () => {
    it("returns true when the query finds a matching paid/delivered order", async () => {
      const db = stubDb({ 1: 1 });
      expect(await isVerifiedPurchase(db, "o1", "p1", "buyer@example.com")).toBe(true);
    });

    it("returns false when the query finds no row", async () => {
      const db = stubDb(null);
      expect(await isVerifiedPurchase(db, "o1", "p1", "buyer@example.com")).toBe(false);
    });
  });
});
