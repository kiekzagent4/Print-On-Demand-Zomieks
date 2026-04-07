# ZomieksPOD — Backend Documentation

## Overview

The ZomieksPOD API is a **Cloudflare Workers** application built with **Hono**. It handles authentication, product management, order processing, payments, fulfillment, and analytics for a South African print-on-demand platform.

**Runtime:** Cloudflare Workers (V8 isolates)
**Framework:** Hono v4
**Database:** Cloudflare D1 (SQLite)
**Storage:** Cloudflare R2 (object storage)
**Cache:** Cloudflare KV
**Email:** Resend API
**Payments:** Ozow (SA instant EFT)

---

## Project Structure

```
apps/api/
├── src/
│   ├── index.ts           # Main app, middleware, auth routes, core routes
│   ├── auth.ts            # JWT auth middleware, role checks
│   ├── security.ts        # Password hashing, JWT, rate limiting, CSP, Turnstile
│   ├── db.ts              # Database helpers, product record mapping
│   ├── orders.ts          # Checkout, Ozow webhooks, order management
│   ├── payouts.ts         # KYC, balances, withdrawals
│   ├── billing.ts         # Subscriptions, enhanced analytics
│   ├── storefront.ts      # Store settings, templates, themes, public store
│   ├── admin.ts           # Admin: settings, KYC, templates, sellers
│   ├── admin/templates.ts # Admin: product templates, seller management
│   ├── admin/sandbox.ts   # Admin: sandbox demo accounts
│   ├── admin/kyc.ts       # Admin: KYC review & approval
│   ├── admin-orders.ts    # Admin: order management, batch updates
│   ├── analytics.ts       # Pageviews, checkout events, dashboards
│   ├── ai-generation.ts   # AI-powered design generation
│   ├── assets.ts          # R2 file upload/download
│   ├── billing.ts         # Subscriptions, Pro plan, renewal
│   ├── campaigns.ts       # Marketing campaigns
│   ├── collections.ts     # Product collections
│   ├── competitions.ts    # Design competitions
│   ├── design-marketplace.ts # Design template marketplace
│   ├── themes.ts          # Theme marketplace, purchases
│   ├── notifications.ts   # SSE real-time events, in-app notifications
│   ├── fulfillment.ts     # Print fulfillment triggers
│   ├── insights.ts        # Product performance insights
│   ├── stock-photos.ts    # Stock photo integration
│   ├── email.ts           # Transactional email templates (Resend)
│   ├── ledger.ts          # Financial ledger
│   ├── pagination.ts      # Cursor-based pagination
│   ├── cache.ts           # Edge cache middleware
│   ├── kv-cache.ts        # KV cache helpers
│   ├── scheduled.ts       # Cron: subscription expiry, cleanup
│   ├── auto-migrate.ts    # Auto-migration on first request
│   ├── partner-auth.ts    # Partner authentication
│   ├── partner-admin.ts   # Admin partner management
│   └── partner-api.ts     # Partner portal API
│   ├── print-export.ts    # Print file service (R2, partner delivery, placement specs)
│   ├── cookies.ts         # HttpOnly cookie auth helpers
│   ├── auth-routes/       # 13 auth-scoped route files
│   │   └── seller-profile.ts # Seller profile + financial summary (sandbox-aware)
│   └── __tests__/         # Vitest unit tests
├── migrations/            # 58 D1 SQL migrations
├── wrangler.toml
└── package.json
```

---

## Authentication & Security

### JWT Authentication
- Access tokens: HS256, 1-hour expiry
- Refresh tokens: 7-day expiry
- **Primary auth**: HttpOnly cookies (`zomieks_token`, `zomieks_refresh`) — set via `cookies.ts`
- **Fallback**: `Authorization: Bearer <token>` header
- Cookie domain: `.zomieks.com` in production, `localhost` in dev

### Roles: `buyer`, `seller`, `admin`

### Password Hashing: PBKDF2-SHA256, 100K iterations, 16-byte salt

### Rate Limiting (in-memory, per-worker)

| Category       | Limit       |
|----------------|-------------|
| Asset uploads  | 10/min      |
| Write ops      | 60/min      |
| Read ops       | 200/min     |
| Admin ops      | 300/min     |
| Checkout       | 20/min (IP) |
| Login          | 5/min (IP)  |

### Security Headers
CSP (per-request nonce), HSTS, X-Frame-Options: DENY, XSS protection, Referrer-Policy, Permissions-Policy

### Cloudflare Turnstile
Bot protection on auth endpoints (skipped when no secret configured).

---

## API Endpoints

### Public (14 routes)
`GET /health` · `GET /robots.txt` · `GET /sitemap.xml` · `GET /stores/:sellerId` · `GET /orders/track/:reference` · `GET /policies` · `GET /themes` · `GET /pricing-settings` · `GET /available-colors` · `GET /public/stats` · `POST /checkout` · `POST /payments/ozow/webhook` · `POST /analytics/pageview` · `POST /analytics/checkout-event` · `POST /pricing/calculate`

### Auth (8 routes)
`GET /auth/session` · `POST /auth/register` · `POST /auth/login` · `POST /auth/refresh` · `POST /auth/forgot-password` · `POST /auth/reset-password` · `GET /auth/check-slug/:slug` · `POST /admin/auth/login`

### Seller (35+ routes)
Products: `GET|POST /products` · `PATCH|DELETE /products/:id`
Profile: `GET|PUT /seller/profile` · `PUT /seller/change-password`
Storefront: `GET|PUT /seller/storefront` · `GET|POST /seller/storefront/templates` · `POST .../templates/:id/apply`
Theme: `GET|PUT /seller/theme` · `GET /seller/themes` · `POST /seller/themes/:id/purchase` · `GET|PUT /seller/theme-config`
Subscription: `GET /seller/subscription` · `POST /seller/subscription/upgrade` · `POST /seller/subscription/renew`
Finance: `GET /seller/balance` · `POST /seller/withdrawals` · `PUT /bank_details` · `GET /seller/transactions` · `GET /seller/transactions/export` · `GET /seller/financial-summary`
Analytics: `GET /seller/analytics` · `GET /seller/analytics/daily` · `GET /seller/analytics/summary` · `GET /seller/analytics/enhanced`
Assets: `POST|GET /seller/assets` · `DELETE /seller/assets/:id`
KYC: `GET /kyc/status` · `POST /kyc/submit` · `POST /kyc/upload`
Notifications: `GET /seller/events` (SSE) · `GET /seller/notifications` · `PUT /seller/notifications/:id/read` · `PUT /seller/notifications/read-all`

### Admin (30+ routes)
Orders: `GET /admin/orders` · `PUT /admin/orders/:id/status` · `PUT /admin/orders/batch-status` · `GET|POST /admin/orders/:id/notes` · `GET /admin/orders/:id/timeline` · `POST /admin/orders/:id/refund`
Products: `GET /admin/products` · `PATCH /admin/products/:id/pricing`
Settings: `GET|PUT /admin/settings` · `GET|POST /admin/settings/email` · `GET|POST /admin/settings/ozow`
KYC: `GET /admin/kyc` · `PUT /admin/kyc/:id` · `GET /admin/kyc/:id/document/:type` · `POST /kyc/review`
Templates: `GET|POST|DELETE /admin/templates` · views/colors/sizes CRUD
Themes: `GET /admin/themes` · `PUT /admin/themes/:id`
Partners: `GET|POST|PUT /admin/partners` · prices · assign-partner · payments · analytics
Other: `GET /admin/sellers` · `GET /admin/ledger` · `GET /admin/analytics/summary` · `POST /admin/release-pending`

### Partner (15+ routes)
Auth: `POST /partner/login` · `POST /partner/contract/sign` · `GET /partner/my-prices` · `POST /partner/prices/update`
Orders: `GET /partner/orders` · `GET /partner/orders/:id` · `PUT /partner/orders/:id/status` · `PUT /partner/orders/bulk-accept` · `PUT /partner/orders/:id/shipping` · `GET /partner/orders/:id/print-files`
Finance: `GET /partner/balance` · `GET /partner/payments` · `POST /partner/withdrawals` · `GET /partner/withdrawals` · `GET /partner/analytics`
Profile: `GET|PUT /partner/profile`

### Refund System
Buyer: `POST /refund-requests` (public, no auth — requires phone + bank details)
Admin: `GET /admin/refund-requests` · `PUT /admin/refund-requests/:id` · `POST /admin/refund-requests/:id/process`
Track: `GET /orders/track/:ref` includes `refundRequest` data

### Sandbox Demo
`POST /admin/sandbox` · `GET /admin/sandbox` · `GET|PUT /admin/sandbox/:id` · `POST /admin/sandbox/:id/impersonate` · `POST /admin/sandbox/:id/seed` · `POST /admin/sandbox/:id/reset` · `POST /admin/sandbox/:id/generate-story` · `PUT /admin/sandbox/:id/settings` · `DELETE /admin/sandbox/:id` · `POST /admin/sandbox/:id/duplicate`

### Pro Analytics
`GET /seller/pro-analytics` (forecast, customer insights, funnel, scorecard, peak hours, competitor pricing)

---

## Database (50+ tables across 58 migrations)

Core: `sellers` · `products` · `orders` · `payments` · `seller_balances` · `withdrawal_requests`
Auth: `admin_users` · `kyc_profiles` · `refresh_tokens`
Fulfillment: `fulfillment_events` · `seller_subscriptions`
Store: `storefront_settings` · `storefront_templates` · `theme_catalog` · `seller_theme_purchases`
Analytics: `page_views` · `checkout_events` · `notifications`
Templates: `product_templates` · `product_views` · `fabric_palettes` · `template_sizes` · `template_mockups`
Bundles: `bundle_assets` · `bundle_generation_jobs` · `template_versions` · `order_template_snapshots`
Partners: `printing_partners` · `partner_product_prices` · `partner_orders` · `partner_payments` · `partner_withdrawal_requests`
Design Hub: `design_marketplace` · `design_marketplace_purchases` · `seller_designs` · `seller_design_surfaces`
AI: `seller_ai_credits` · `ai_generation_log` · `ai_credit_purchases`
Finance: `ledger_entries` · `refunds` · `refund_requests`
Sandbox: `sandbox_overrides` · `seller_goals`
Security: `audit_log` · `webhook_processed` · `rate_limit_log`
Other: `platform_settings` · `platform_policies` · `sys_settings` · `order_events` · `order_notes` · `competitions` · `competition_entries`

---

## Configuration (wrangler.toml)

| Variable                | Default        | Description                    |
|-------------------------|----------------|--------------------------------|
| `PLATFORM_FEE_PERCENT`  | `15`           | Fee on seller markup           |
| `DEFAULT_CURRENCY`      | `ZAR`          | Currency code                  |
| `WITHDRAWAL_MIN_ZAR`    | `100`          | Minimum withdrawal             |
| `JWT_SECRET`            | dev default    | JWT signing secret             |
| `OZOW_CALLBACK_SECRET`  | `replace-me`   | Webhook signature secret       |
| `RESEND_API_KEY`        | (optional)     | Email delivery                 |
| `TURNSTILE_SECRET_KEY`  | (optional)     | Bot protection                 |

Bindings: `DB` (D1) · `ASSETS` (R2) · `CONFIG_CACHE` (KV)

---

## Cron Jobs

Daily at 2:00 AM UTC: checks expiring Pro subscriptions, sends warnings (3-day, 1-day), downgrades expired plans.

---

## Development

```bash
cd apps/api
npm install
npm run db:migrate    # Apply migrations
npm run db:seed       # Seed dev data
npm run dev           # http://localhost:8787
npm run typecheck     # TS verification
```

## Deployment

**Live URL:** `https://api.zomieks.com`

```bash
cd apps/api
npx wrangler deploy       # Deploys to Cloudflare Workers
```

### Setting Secrets (one-time per environment)

```bash
npx wrangler secret put JWT_SECRET
npx wrangler secret put OZOW_SITE_CODE
npx wrangler secret put OZOW_PRIVATE_KEY
npx wrangler secret put OZOW_API_KEY
npx wrangler secret put OZOW_CALLBACK_SECRET
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put TURNSTILE_SECRET_KEY
```

### Applying D1 Migrations (Remote)

```bash
npx wrangler d1 migrations apply zomieks-pod --remote
```

See [CLOUDFLARE_DEPLOYMENT.md](CLOUDFLARE_DEPLOYMENT.md) for the full deployment guide.
