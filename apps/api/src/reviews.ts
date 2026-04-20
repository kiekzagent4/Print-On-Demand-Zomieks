/**
 * Reviews — verified-purchase checks + signed magic-link tokens (plan1.md M2).
 *
 * Token scheme
 * ------------
 * `base64url(HMAC-SHA256(secret, "${orderId}|${buyerEmailLower}"))` truncated
 * to 32 chars. Stored on `product_reviews.review_token` on insert so the
 * magic-link email URL is O(1) to resolve via the partial UNIQUE index
 * `idx_pr_token`, and unguessable to anyone without the server secret.
 *
 * The secret is Worker env `REVIEW_TOKEN_SECRET`, falling back to
 * `JWT_SECRET` so local/dev doesn't need an extra knob.
 *
 * Verification
 * ------------
 * Two call sites:
 *  1. Inbound magic-link GET — we take the token from the URL, look up the
 *     matching review_token row, recompute the HMAC from that row's
 *     order_id + buyer_email and reject if they don't match. This closes
 *     the "swap the order_id after the token was issued" attack.
 *  2. isVerifiedPurchase — independent of tokens; confirms the given
 *     order was paid/delivered and bought by this email, so the review
 *     row can be flagged `verified_purchase = 1`.
 */

const TOKEN_LENGTH = 32;

function base64UrlFromBytes(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Issue a deterministic review token for (orderId, buyerEmail). Deterministic
 * means the same inputs always produce the same token — so a retry of the
 * scheduled-email send doesn't thrash the stored token on the review row.
 */
export async function issueReviewToken(
  orderId: string,
  buyerEmail: string,
  secret: string,
): Promise<string> {
  const msg = `${orderId}|${buyerEmail.trim().toLowerCase()}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return base64UrlFromBytes(new Uint8Array(sig)).slice(0, TOKEN_LENGTH);
}

/**
 * Look up a token in the reviews table and re-verify its HMAC against the
 * stored order/buyer pair. Returns null for bad signatures, unknown tokens,
 * or malformed input. Deliberately returns one shape regardless of failure
 * mode so the caller can't distinguish "wrong secret" from "unknown token"
 * (no oracle for brute-forcing).
 */
export async function verifyReviewToken(
  token: string,
  db: D1Database,
  secret: string,
): Promise<{ orderId: string; productId: string; buyerEmail: string } | null> {
  if (!token || typeof token !== "string" || token.length !== TOKEN_LENGTH) return null;

  const row = await db
    .prepare("SELECT order_id, product_id, buyer_email FROM product_reviews WHERE review_token = ?1")
    .bind(token)
    .first<{ order_id: string | null; product_id: string; buyer_email: string | null }>();

  if (!row || !row.order_id || !row.buyer_email) return null;

  const expected = await issueReviewToken(String(row.order_id), String(row.buyer_email), secret);
  if (expected !== token) return null;

  return {
    orderId: String(row.order_id),
    productId: String(row.product_id),
    buyerEmail: String(row.buyer_email),
  };
}

/**
 * True when the given buyer_email actually bought this product via the given
 * order, and that order is in a finalised state (paid/delivered). Used to
 * flag `verified_purchase = 1` on new review rows.
 */
export async function isVerifiedPurchase(
  db: D1Database,
  orderId: string,
  productId: string,
  buyerEmail: string,
): Promise<boolean> {
  const email = buyerEmail.trim().toLowerCase();
  const row = await db
    .prepare(
      `SELECT 1 FROM orders
       WHERE id = ?1
         AND product_id = ?2
         AND LOWER(buyer_email) = ?3
         AND status IN ('paid', 'delivered')
       LIMIT 1`,
    )
    .bind(orderId, productId, email)
    .first();
  return !!row;
}
