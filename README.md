# ZomieksPOD

Open-source print-on-demand platform. Sellers design custom apparel with a browser-native canvas editor, build branded storefronts, and sell through an integrated checkout — the platform handles order routing, KYC-gated withdrawals, and partner printing.

Built on **Cloudflare Workers + D1 + R2 + KV**, React 18, and a custom Canvas 2D design engine (no Fabric/Konva — zero external canvas deps).

[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)

> **Official deployment:** [www.zomieks.com](https://www.zomieks.com) is the canonical, operator-run instance of ZomieksPOD. "Zomieks" and the Zomieks logo are trademarks of the project maintainers. The AGPL covers the source code — it does **not** grant permission to use the Zomieks name or branding for a forked deployment. If you self-host, please rebrand.

---

## Quick start (local)

```bash
# 1. Install
git clone https://github.com/zomieks/ZomieksPOD.git
cd ZomieksPOD
npm install

# 2. Configure local secrets — see SETUP below
cp apps/api/.env.example apps/api/.dev.vars
cp apps/web/.env.example apps/web/.env.local

# 3. Run
npm run dev:api    # http://127.0.0.1:8787
npm run dev:web    # http://127.0.0.1:5173  (separate terminal)
```

### Demo accounts (local dev only)

After `npm run db:seed` the database is pre-populated with these accounts for testing. **Do not use these in production** — they're plaintext-seeded and well-known.

| Role   | URL                                | Email                | Password              |
|--------|------------------------------------|----------------------|-----------------------|
| Seller | http://127.0.0.1:5173/login        | `demo@zomieks.com`   | `seller123`           |
| Admin  | http://127.0.0.1:5173/admin/login  | `admin@zomieks.com`  | `zomieks-admin-2026`  |

Both are auto-migrated to Argon2id hashes on first login, so subsequent logins go through the hashed path. The seed also creates a demo store, sample products, and a batch of fake orders so the dashboards have something to render.

---

## Setup — minimum viable config

Create `apps/api/.dev.vars` with at least:

```bash
JWT_SECRET=any-32-byte-random-string-for-dev
ENABLE_DEV_HTTP_ROUTES=true
```

Everything else is optional for local dev — Google Sign-In, Turnstile, Ozow, Resend, and OpenAI all degrade gracefully when unset. See `apps/api/.env.example` for the full list.

---

## Tech stack

| Layer          | Technology                                                     |
|----------------|----------------------------------------------------------------|
| Frontend       | React 18 · TypeScript · Vite · Framer Motion · Recharts       |
| API            | Hono on Cloudflare Workers                                     |
| Database       | Cloudflare D1 (SQLite, 67 migrations)                          |
| Object Storage | Cloudflare R2 (designs, KYC docs, print files)                |
| Cache          | Cloudflare KV                                                  |
| Payments       | Ozow (SA instant EFT) + refund webhooks                        |
| Email          | Resend                                                         |
| Auth           | JWT (HS256) + HttpOnly cookies + refresh rotation              |
| Design engine  | Custom Canvas 2D (RAF-throttled, dirty-rect, pluggable GPU/worker backends) |
| CAPTCHA        | Cloudflare Turnstile                                           |

---

## Repository layout

```
zomieks-pod/                          # npm workspaces monorepo
├── apps/
│   ├── api/                          # Cloudflare Workers API
│   │   ├── src/                      # Hono routes, auth, D1 helpers
│   │   ├── migrations/               # D1 SQL migrations (0001–0066)
│   │   └── wrangler.toml
│   └── web/                          # React SPA
│       └── src/                      # pages/, components/, hooks/, context/, lib/
├── packages/
│   └── design-tool/                  # Shared @zomieks/design-tool package
│       └── src/engine/               # 54-file Canvas 2D engine
├── customer-worker-1/                # Separate Cloudflare Worker (customer ops)
├── e2e/                              # Playwright E2E tests
├── docs/                             # Detailed docs
└── .github/workflows/ci.yml          # Typecheck + test + build (3 jobs)
```

See [`CLAUDE.md`](CLAUDE.md) for the deep architectural tour.

---

## Features

<details>
<summary><strong>For sellers</strong></summary>

- Canvas 2D design editor with text, image, vector primitives
- Pro tools: CMYK soft-proof, plate separations, ink-limit overlay, color-blind simulation, multi-artboards, mesh gradients, variable-width strokes, appearance stack
- Preflight validation (0–100 score) with per-garment safezone detection
- Storefront builder with drag-and-drop panels and 10+ themes
- Real-time analytics, revenue forecast, customer insights, conversion funnel
- KYC-gated withdrawal system with payment-reference tracking
- Auto-save, undo/redo, keyboard shortcuts

</details>

<details>
<summary><strong>For buyers</strong></summary>

- Browse seller storefronts (with optional premium elements: parallax hero, countdown timer, marquee ticker, social-proof toasts)
- PDP with zoom, thumbhash blur placeholders, pre-rendered webp variants
- Ozow checkout (SA instant EFT)
- Order tracking and email notifications
- Refund requests (phone + bank required)
- Wishlist

</details>

<details>
<summary><strong>For admins</strong></summary>

- Order management with batch operations and refund-request review
- KYC document review
- Product template CRUD with mockup bundle pipeline
- AI Mockup Wizard (OpenAI `gpt-image-1` — optional)
- Platform settings (pricing, fees, Ozow credentials)
- Sandbox demo mode (impersonate, seed fake data, edit on the fly)
- Design Hub marketplace moderation
- Audit log

</details>

<details>
<summary><strong>For partners</strong></summary>

- Dedicated partner portal (separate auth stack)
- Order queue with status transitions
- Balance and withdrawal tracking
- Contract-first onboarding
- Per-product pricing and platform markup

</details>

---

## Documentation

| Document | Description |
|----------|-------------|
| [`docs/CLOUDFLARE_DEPLOYMENT.md`](docs/CLOUDFLARE_DEPLOYMENT.md) | End-to-end deployment guide (secrets, D1, R2, KV, custom domains) |
| [`docs/BACKEND.md`](docs/BACKEND.md) | API endpoints, DB schema, security, configuration |
| [`docs/FRONTEND.md`](docs/FRONTEND.md) | Pages, components, state management, routing |
| [`docs/USER_TUTORIAL.md`](docs/USER_TUTORIAL.md) | Step-by-step walkthrough for each role |
| [`docs/ADMIN_PRODUCT_TEMPLATES.md`](docs/ADMIN_PRODUCT_TEMPLATES.md) | Admin product-template management |
| [`docs/DESIGN_TOOL_INTEGRATION.md`](docs/DESIGN_TOOL_INTEGRATION.md) | Consuming `@zomieks/design-tool` outside this repo |
| [`CLAUDE.md`](CLAUDE.md) | Architectural tour (written for AI agents, useful for humans too) |

---

## Commands

```bash
# Dev
npm run dev:api            # API on 8787 (wrangler dev)
npm run dev:web            # Web on 5173 (vite)

# Testing
npm run test               # Vitest across api/web/design-tool
npm run test:coverage      # With coverage
npm run typecheck          # Strict TS across all workspaces
npm run e2e                # Playwright

# Database (from apps/api)
npm run db:migrate         # Apply D1 migrations locally
npm run db:seed            # Seed development data
npm run db:reset           # Migrate + seed

# Deploy (see docs/CLOUDFLARE_DEPLOYMENT.md first)
cd apps/api && npx wrangler deploy
cd apps/web && VITE_API_BASE_URL=https://api.your-domain.com npx vite build \
            && npx wrangler pages deploy dist
```

---

## Security

- Argon2id password hashing (OWASP 2023 parameters), legacy PBKDF2 verify for migration
- JWT access + refresh with HttpOnly cookies and rotation on refresh
- Tiered rate limiting (in-memory for authed, KV-backed for anonymous)
- CSRF double-submit tokens + strict Origin/Referer checks on cookie routes
- CSP with per-request nonces + CSP violation reporting
- Bot protection: known-AI-scraper blocklist + honeypot trap (auto-IP block via KV)
- `X-Robots-Tag`, HSTS, X-Frame-Options, XSS protection headers
- Ozow webhook signature verification + idempotent processing
- Audit logging for admin actions
- POPIA/GDPR-compliant data-deletion endpoint

See [`SECURITY.md`](SECURITY.md) for vulnerability reporting.

---

## Contributing

Contributions welcome — see [`CONTRIBUTING.md`](CONTRIBUTING.md) for branch strategy, PR rules, and code style. First-time contributors: the [`good first issue`](../../labels/good%20first%20issue) label is the best place to start.

---

## License

ZomieksPOD is **dual-licensed**:

1. **GNU Affero General Public License v3.0** — see [`LICENSE`](LICENSE) for the full text. Free for anyone who wants to self-host and is comfortable with AGPL's share-alike obligations.
2. **Commercial License** — for organizations that cannot accept the AGPL's network-service source-disclosure obligation (AGPL §13). See [`COMMERCIAL-LICENSE.md`](COMMERCIAL-LICENSE.md) for terms and how to buy.

### What the AGPL means

- You can use, modify, and self-host ZomieksPOD for any purpose.
- If you modify ZomieksPOD and run it as a service that users interact with over a network, you must make your modified source code available to those users under the AGPL.
- Commercial use is permitted, but derivative works offered as a hosted service must remain open source.

### What the commercial license means

- Same code, same rights — but **without** the obligation to publish your modifications under AGPL.
- Suitable if you want to extend ZomieksPOD with proprietary modules, integrate it into a closed-source product, or operate a hosted service without the §13 source-offer.
- Contact the maintainers for a quote. See [`COMMERCIAL-LICENSE.md`](COMMERCIAL-LICENSE.md) for pricing tiers.

Copyright © 2026 ZomieksPOD maintainers. All rights reserved for the "Zomieks" name and logo.
