# plan1 — Product Reviews: polish + completion

## Context

The reviews feature is **half-built** and has been since migration 0005
(`0005_product_reviews.sql`, 2025). The plumbing is there — `product_reviews`
table exists, `GET`/`POST /products/:id/reviews` endpoints live in
[storefront.ts:1244](apps/api/src/storefront.ts#L1244), the PDP reads averages and
renders a basic list — but the feature is operationally dead because none of
the high-leverage pieces around it are wired up:

- **No request-for-review email.** Buyers don't know they can leave one.
  `scheduled.ts` has a cron placeholder but doesn't currently touch reviews.
- **No submission UI on the buyer side.** The POST endpoint exists but no
  page calls it — buyers must hit the raw API.
- **No verified-buyer logic.** Anyone can POST a review with a fake email;
  the `order_id` column is on the table but we never cross-reference it
  against a real paid order.
- **No admin moderation.** Spam / abusive reviews accumulate silently.
- **PDP display is minimal.** Star rating + unformatted list; no photos,
  no helpful-vote sort, no "verified purchase" badge.
- **Storefront tiles drop the rating entirely.** The `product_reviews`
  aggregate isn't joined into the tile query, so a 5-star product looks
  identical to a brand-new one at scan time — worst-case for conversion.

Reviews are the single highest-leverage social-proof mechanic a storefront
can have. Every piece of preview-quality work we've just shipped (realistic
mockups, preset variants, thumbhash, HD zoom, OG cards) is aimed at *getting
eyeballs on the product*; reviews are what convert those eyeballs into
orders. Completing this feature compounds with the recent work in a way no
individual polish item would.

**Scope rule:** this is one PR. If a sub-item is a full workstream (e.g. a
mobile-app push notification system, or an AI-moderated-review filter), it
doesn't belong here — flag as a follow-up.

---

## Current state

### Schema (`product_reviews`, migration 0005 + 0005-tail ALTERs in auto-migrate)

```sql
id          TEXT PRIMARY KEY
product_id  TEXT NOT NULL          -- FK → products(id) ON DELETE CASCADE
order_id    TEXT                   -- FK → orders(id) ON DELETE SET NULL (nullable!)
rating      INTEGER NOT NULL       -- 1-5
comment     TEXT
buyer_name  TEXT DEFAULT ''        -- added via ALTER in auto-migrate
buyer_email TEXT DEFAULT ''        -- added via ALTER in auto-migrate
created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
```

**Missing columns we'll need:**
- `verified_purchase INTEGER NOT NULL DEFAULT 0` — 1 when order_id maps to a paid+delivered order by this buyer
- `photo_url TEXT DEFAULT NULL` — optional photo attached to the review (R2 upload)
- `helpful_count INTEGER NOT NULL DEFAULT 0` — thumbs-up tally
- `status TEXT NOT NULL DEFAULT 'published'` — published | hidden | flagged (admin moderation)
- `review_token TEXT` — hash-of-(order_id + buyer_email + secret) so the email link is unguessable

### API surface (exists)

- [storefront.ts:1244](apps/api/src/storefront.ts#L1244) `GET /products/:id/reviews` — list + average
- [storefront.ts:1260](apps/api/src/storefront.ts#L1260) `POST /products/:id/reviews` — open-to-anyone write
- `insights.ts` reads review count + avg rating for seller analytics
- `scheduled.ts` — daily cron, no review logic yet

### Frontend (exists)

- [ProductDetailPage.tsx](apps/web/src/pages/public/ProductDetailPage.tsx) — renders `averageRating` + `totalReviews` + list below the fold. Styling is minimal.
- No review submission form anywhere.
- No review prompt on OrderTrackingPage.

---

## Plan

### Milestones (single PR, ship in this order)

| # | Milestone | Effort | Unlocks |
|---|---|---|---|
| 1 | Schema additions (migration 0067 + auto-migrate mirror) | 0.5d | Everything downstream |
| 2 | Review-token generator + order-verification helper | 0.5d | Verified-purchase badge + magic-link email |
| 3 | Post-purchase review request email (Resend template) | 1d | Actual review volume |
| 4 | Scheduled trigger — 5 days after `delivery_confirmed_at` | 0.5d | Email fires at the right time |
| 5 | Review submission page `/review/:token` | 1d | Buyers can leave a review |
| 6 | PDP review display polish: stars, filters, photo thumbs | 1d | Social proof on PDP |
| 7 | Storefront-tile rating badge | 0.5d | Social proof on grid |
| 8 | Admin moderation in `/admin/reviews` page | 1d | Spam control |
| 9 | Helpful-vote endpoint + UI | 0.5d | Better review ordering |
| 10 | Vitest coverage for review-token hashing + order-verification | 0.5d | CI guard |
| **Total** | | **~7d** | Whole feature complete |

Ship as one commit per milestone so each is reviewable. Deploy after each — every piece is backward-compatible with the old minimal reviews flow.

---

### M1 — Schema (migration 0067)

New migration file `apps/api/migrations/0067_reviews_polish.sql`:

```sql
ALTER TABLE product_reviews ADD COLUMN verified_purchase INTEGER NOT NULL DEFAULT 0;
ALTER TABLE product_reviews ADD COLUMN photo_url TEXT DEFAULT NULL;
ALTER TABLE product_reviews ADD COLUMN helpful_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE product_reviews ADD COLUMN status TEXT NOT NULL DEFAULT 'published'
  CHECK(status IN ('published', 'hidden', 'flagged'));
ALTER TABLE product_reviews ADD COLUMN review_token TEXT;

CREATE INDEX IF NOT EXISTS idx_pr_token ON product_reviews(review_token)
  WHERE review_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pr_product_status ON product_reviews(product_id, status);
```

Plus the mirror in `apps/api/src/auto-migrate.ts` `alterStatements` array,
and a `MIGRATION_VERSION` bump to `v51`. The version-aware KV fix from
commit `10d4092` now means the new ALTERs auto-apply on next deploy —
no manual D1 intervention needed.

### M2 — Verification helper

`apps/api/src/reviews.ts` (new file):

```ts
export async function issueReviewToken(orderId: string, buyerEmail: string, secret: string): Promise<string>
export async function verifyReviewToken(token: string, db: D1Database): Promise<{orderId: string, productId: string, buyerEmail: string} | null>
export async function isVerifiedPurchase(db: D1Database, orderId: string, productId: string, buyerEmail: string): Promise<boolean>
```

Token scheme: `base64url(HMAC-SHA256(secret, "${orderId}|${buyerEmail}"))` truncated to 32 chars. Stored on the `product_reviews.review_token` column on insert so lookup is O(1) via the new index.

Secret lives in `env.REVIEW_TOKEN_SECRET` (new Worker secret; document in `wrangler.toml` + fall back to JWT_SECRET if unset so local dev doesn't need extra config).

### M3 — Post-purchase email template

`apps/api/src/email.ts` new function `sendReviewRequestEmail(buyerEmail, orderRef, product, reviewUrl)`:
- Subject: `"How's your ${product.name}? Leave a quick review 🌟"`
- Body: photo of the product (use `mockupHeroUrlFront` from our 0064 preset variants — they're right-sized for email), 1-click star-rating buttons (each links to `${SITE_BASE_URL}/review/${token}?rating=N`), plain-text fallback.
- Uses the existing Resend setup (already configured, no new infrastructure).

### M4 — Scheduled trigger

`apps/api/src/scheduled.ts` gains:

```ts
// 5 days after delivery confirmation, send a review request email.
// Skipped for orders where we already sent one (track via a `review_request_sent_at`
// column on the orders table — M1 migration adds it).
const orders = await db.prepare(`
  SELECT o.id, o.order_ref, o.buyer_email, o.product_id, p.name, p.mockup_hero_url_front
  FROM orders o JOIN products p ON p.id = o.product_id
  WHERE o.delivery_confirmed_at IS NOT NULL
    AND o.delivery_confirmed_at < datetime('now', '-5 days')
    AND o.review_request_sent_at IS NULL
    AND o.status IN ('delivered', 'paid')
  LIMIT 500
`).all();
```

Add `review_request_sent_at` column to orders in the same migration (M1).

### M5 — Review submission page

`/review/:token` — new route in `App.tsx`, page at `apps/web/src/pages/public/ReviewSubmitPage.tsx`:
- Token from URL → GET `/reviews/token/:token` (new endpoint, returns `{productId, productName, mockupUrl, buyerName}` without exposing the email).
- 5 star selector, textarea, optional photo upload (reuses `/assets` R2 upload path).
- POST `/reviews` with token in the body — backend verifies + inserts with `verified_purchase = 1`.
- Success: "Thanks — your review is live" + link to the product page.
- Rate-limited: 3 submissions per hour per IP.

### M6 — PDP polish

`apps/web/src/pages/public/ProductDetailPage.tsx`:
- New `ReviewSummary` component at the top-right of the product info panel: large average (e.g. `4.6`), star row, count (`based on 128 reviews`), click-to-scroll to review section.
- `ReviewList` component below the description: filter chips ("All", "5★", "4★", "With photos"), sort (most helpful / most recent), each row shows verified-purchase badge + buyer name + rating + date + optional photo thumb.
- Photo thumb → lightbox (reuse ImageZoomModal).
- "Was this helpful?" thumbs-up on each review (M9 wires the endpoint).

### M7 — Storefront tile rating

`apps/web/src/pages/public/PublicStorefrontPage.tsx`:
- Storefront list API now joins avg + count: update `selectCols` in storefront.ts to include `COALESCE(r.avg, 0) AS avg_rating, COALESCE(r.cnt, 0) AS review_count` with a LEFT JOIN on an aggregate subquery.
- Tile component shows `★ 4.6 (128)` under the product name when `review_count > 0`. Hidden entirely when zero — no sign worse than a "★ 0 (0)" tile.

### M8 — Admin moderation

`apps/web/src/pages/admin/AdminReviewsPage.tsx` (new, lazy-loaded via `lazyRetry`):
- Lists all reviews newest-first; filter by status (published / hidden / flagged).
- Each row: hide, un-hide, flag. Single endpoint `PATCH /admin/reviews/:id` body `{status}`.
- Admin-only via `requireRole(["admin"])`.

### M9 — Helpful votes

- `POST /products/:productId/reviews/:reviewId/helpful` — rate-limited per IP, dedupes via KV (`helpful:${ip}:${reviewId}` expiry 24h).
- Increments `helpful_count`. No "un-vote" — once clicked, committed, matches how other sites do it.

### M10 — Tests

`apps/api/src/__tests__/reviews.test.ts`:
- Snapshot `issueReviewToken` for deterministic-secret input (catches algorithm regressions).
- `verifyReviewToken` returns null for: bad HMAC, unknown token, expired (if we add TTL later), well-formed but wrong secret.
- `isVerifiedPurchase` returns true only when the order was paid+delivered AND the buyer_email matches.

---

## Critical files touched (execution reference)

- **New**:
  - `apps/api/migrations/0067_reviews_polish.sql`
  - `apps/api/src/reviews.ts`
  - `apps/api/src/__tests__/reviews.test.ts`
  - `apps/web/src/pages/public/ReviewSubmitPage.tsx`
  - `apps/web/src/pages/admin/AdminReviewsPage.tsx`
  - `apps/web/src/components/ReviewSummary.tsx`
  - `apps/web/src/components/ReviewList.tsx`
  - `apps/web/src/components/StarRating.tsx` (shared atom)
- **Modified**:
  - `apps/api/src/auto-migrate.ts` — add the ALTERs + version bump
  - `apps/api/src/storefront.ts` — LEFT JOIN review aggregate + updated POST to verify token
  - `apps/api/src/email.ts` — new `sendReviewRequestEmail`
  - `apps/api/src/scheduled.ts` — daily review-request cron block
  - `apps/api/src/admin/index.ts` — register new admin reviews sub-router
  - `apps/web/src/App.tsx` — `/review/:token` + `/admin/reviews` routes
  - `apps/web/src/pages/public/ProductDetailPage.tsx` — new review components
  - `apps/web/src/pages/public/PublicStorefrontPage.tsx` — tile rating
  - `apps/web/src/types.ts` — add `averageRating?: number`, `reviewCount?: number`, `verified_purchase?: boolean` where needed
- **Reuse** (don't re-invent):
  - `apps/api/src/security.ts` — `checkRateLimit` for the submission + helpful endpoints
  - `apps/api/src/cookies.ts` — nothing new; reviews are unauthenticated via token
  - `apps/web/src/components/OptimizedImage.tsx` — for photo thumbs in the review list
  - `apps/web/src/components/ImageZoomModal.tsx` — photo lightbox (reuse from PDP hero zoom)
  - `apps/web/src/lib/api.ts` — existing `authFetch`

---

## Open questions / decisions I'd like before execution

1. **Photo upload on reviews** — nice to have but doubles M5's scope (R2 upload + EXIF strip + thumbnail derivation). Option to defer to a follow-up PR if we want to ship the core loop faster.
2. **Review-request email delay** — plan says 5 days after `delivery_confirmed_at`; some platforms go 3, some 10. I'd pick 5 by default but flag it as tunable via `platform_settings.review_request_delay_days` for zero-code adjustment later.
3. **Single-review-per-order-per-buyer limit** — migrate 0067 *could* add a UNIQUE constraint on `(order_id, buyer_email)`. Simpler to enforce in the POST handler and keep the schema relaxed; defaulting to that.

---

## Verification

### Automated
- `npm run typecheck` across all workspaces
- `npm run test` — new `reviews.test.ts` plus existing suite (currently 766 tests; target ~780 after adding)
- Snapshot tests for the review-request email HTML + the review-token hash

### Manual
1. Place a test order through the buyer flow against the seller sandbox (`/store/:slug`).
2. Fast-forward `delivery_confirmed_at` via `d1_database_query` MCP to 6 days ago on that order.
3. Trigger the scheduled handler — `curl "https://api.zomieks.com/cdn-cgi/handler/scheduled"` (local dev equivalent during wrangler dev).
4. Confirm the review-request email arrives (Resend dashboard → logs) with the right `mockupHeroUrlFront` embedded.
5. Click the star link in the email → submission page loads with the token prefilled → submit → check storefront tile shows `★ 5.0 (1)`.
6. Load PDP → new ReviewSummary at top, ReviewList below with the verified-purchase badge.
7. Admin navigates to `/admin/reviews` → can hide the test review.
8. Reload PDP → hidden review no longer in the list; average drops accordingly.

### Rollback
- Every schema change is a pure `ADD COLUMN` — safe to leave in place if we revert the code.
- New routes are additive; removing them breaks no existing surface.
- The storefront-tile join falls back to `0` on missing rows via `COALESCE`, so partial rollouts stay renderable.

---

## What this does NOT cover (future PRs)

- Moderated-by-AI review filtering (hate speech / spam). Would need OpenAI Moderation API integration — out of scope.
- Review replies by sellers. Nice-to-have, extra table (`product_review_replies`).
- Aggregate seller-level rating. Trivial to add once product-level is solid.
- Fraud detection (same IP posts 10 5-star reviews for one seller). Deferred; rate limit + verified-purchase badge covers the common case.
- Multi-photo per review. Current plan is one photo_url; upgrading to JSON array is a clean follow-up.
- Video reviews. Never.
