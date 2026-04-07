# CLAUDE.md — ZomieksPOD

## Project Overview

ZomieksPOD is a South African print-on-demand (POD) e-commerce platform. Sellers design custom t-shirts, build storefronts, and sell products. Buyers browse, customize, and purchase. Admins manage the platform, and printing partners fulfill orders.

**Tech stack**: React 18 + Vite (frontend), Hono on Cloudflare Workers (API), Cloudflare D1/R2/KV (data layer), custom Canvas 2D engine (design tool).

## Repository Structure

```
zomieks-pod/                    # npm workspaces monorepo
├── apps/
│   ├── api/                    # Cloudflare Workers API (Hono framework)
│   │   ├── src/                # 39 root route files + admin/ + auth-routes/ subdirs
│   │   │   ├── index.ts        # App entry & route registration
│   │   │   ├── auth.ts         # JWT middleware (HS256) + cookie-based auth
│   │   │   ├── security.ts     # Password hashing (PBKDF2-SHA256), rate limiting, CSP
│   │   │   ├── cookies.ts      # HttpOnly cookie auth (setAuthCookies, clearAuthCookies)
│   │   │   ├── db.ts           # D1 database helpers
│   │   │   ├── orders.ts       # Checkout, order management, refund requests
│   │   │   ├── payment-webhooks.ts # Ozow payment & refund webhooks
│   │   │   ├── ozow.ts         # Ozow payment + refund integration
│   │   │   ├── payouts.ts      # KYC, withdrawals (with KYC gate + payment references)
│   │   │   ├── storefront.ts   # Store templates & themes
│   │   │   ├── themes.ts       # Theme management
│   │   │   ├── admin-orders.ts # Admin order management + refund request processing
│   │   │   ├── email.ts        # Resend API email templates
│   │   │   ├── ai-generation.ts # AI-powered design generation (GPT-image-1)
│   │   │   ├── analytics.ts    # Platform analytics (seller + admin + sandbox overrides)
│   │   │   ├── billing.ts      # Subscription billing
│   │   │   ├── campaigns.ts    # Marketing campaigns + growth tools + pro analytics
│   │   │   ├── competitions.ts # Design competitions
│   │   │   ├── fulfillment.ts  # Order fulfillment + print job creation
│   │   │   ├── partner-api.ts  # Partner-facing endpoints (orders, shipping, finances)
│   │   │   ├── partner-auth.ts # Partner login, contract signing, price management
│   │   │   ├── partner-admin.ts # Admin partner ops + markup + margin + pricing sync
│   │   │   ├── print-export.ts # Print file service (R2 storage, partner delivery)
│   │   │   ├── design-marketplace.ts # Design Hub marketplace
│   │   │   ├── ledger.ts       # Financial ledger
│   │   │   ├── auto-migrate.ts # Self-healing DB schema (all tables + ALTER + indexes)
│   │   │   ├── dev-routes.ts   # Dev-only routes (migrate, seed, seed-sales)
│   │   │   ├── admin/          # 14 admin sub-route files
│   │   │   │   ├── sandbox.ts  # Sandbox demo system (create, seed, reset, stories)
│   │   │   │   ├── print-routes.ts # Print file management
│   │   │   │   ├── templates.ts # Product template CRUD
│   │   │   │   ├── bundles.ts  # Mockup bundle management
│   │   │   │   └── ...         # settings, kyc, garment-gen, color-propagation
│   │   │   └── auth-routes/    # 13 auth-scoped route files
│   │   │       └── seller-profile.ts # Seller profile + financial summary
│   │   ├── migrations/         # 58 D1 SQL migration files
│   │   └── wrangler.toml       # Cloudflare bindings (D1, R2, KV, vars)
│   │
│   └── web/                    # React SPA (Vite)
│       ├── src/
│       │   ├── App.tsx          # Route definitions (all lazy-loaded)
│       │   ├── context/         # AuthContext, CartContext, DashboardContext, PartnerAuthContext
│       │   ├── hooks/           # 54 custom hooks + supporting type/utility files
│       │   ├── components/      # 34 shared UI components
│       │   │   ├── EditableValue.tsx    # Double-click edit for sandbox mode
│       │   │   ├── SandboxChartEditor.tsx # Chart data point editor
│       │   │   ├── GoogleSignInButton.tsx # Google FedCM sign-in
│       │   │   └── admin/       # Admin-specific components (wizards, uploaders)
│       │   ├── pages/           # 112 page components
│       │   │   ├── admin/       # 23 admin panel pages
│       │   │   ├── dashboard/   # Seller dashboard pages
│       │   │   │   ├── OverviewPage.tsx    # KPI cards + charts + sandbox live visitors
│       │   │   │   ├── AnalyticsPage.tsx   # Pro analytics (6 features) + ROI calculator
│       │   │   │   ├── FinancesPage.tsx    # Balance, withdrawals, bank details
│       │   │   │   ├── competitions/       # Design competition pages
│       │   │   │   └── website-builder/    # Storefront website builder
│       │   │   ├── landing/     # Landing & marketing pages
│       │   │   ├── public/      # Public-facing pages
│       │   │   │   ├── RefundRequestPage.tsx   # Buyer refund form (phone + bank required)
│       │   │   │   ├── TrackOrderPage.tsx      # Order tracking + refund status
│       │   │   │   └── PublicStorefrontPage.tsx # Seller's live store
│       │   │   └── partner/     # 8 printing partner portal pages
│       │   └── lib/             # API client, validation, utilities
│       └── vite.config.ts       # React plugin, API proxy, code splitting
│
├── packages/
│   └── design-tool/            # Shared t-shirt design editor
│       ├── src/
│       │   ├── DesignToolV2.tsx # Main editor (preflight modal, bundle manifest)
│       │   ├── engine/          # 17-file custom Canvas 2D renderer
│       │   │   ├── CanvasEngine.ts       # Core renderer (RAF-throttled, dirty-rect)
│       │   │   ├── BundleCompositor.ts   # 7-step layer compositing pipeline
│       │   │   ├── printValidation.ts    # Print-ready validation + preflight score
│       │   │   ├── safezoneDetection.ts  # Auto safezone detection per garment type
│       │   │   ├── previewPresets.ts     # 7 preview configs (editor, PDP, storefront)
│       │   │   └── ...                   # renderers, export, hit testing, undo/redo
│       │   └── __tests__/       # 11 test files
│
├── e2e/                        # Playwright end-to-end tests
├── docs/                       # Detailed documentation (6 .md files)
├── package.json                # Monorepo root (workspaces: apps/*, packages/*)
└── .github/workflows/ci.yml   # GitHub Actions CI
```

## Quick Reference Commands

### Development

```bash
npm run dev:api          # Start API on port 8787 (wrangler dev)
npm run dev:web          # Start web on port 5173 (vite)
```

### Testing

```bash
npm run test             # Run all unit tests (Vitest)
npm run typecheck        # Typecheck all workspaces
npm run e2e              # Run Playwright E2E tests
```

### Database

```bash
cd apps/api
npm run db:migrate       # Apply D1 migrations locally
npm run db:seed          # Populate seed data
npm run db:reset         # Migrate + seed (full reset)
```

## Architecture & Patterns

### Backend (API)

- **Framework**: Hono with middleware chain: security headers → auth → rate limiting → CORS → routes
- **Auth**: JWT (HS256) with HttpOnly cookies; role-based access (`buyer`, `seller`, `admin`) + separate partner auth
- **Database**: Cloudflare D1 (SQLite); auto-migrate.ts self-heals schema; 58 incremental migrations
- **Storage**: R2 for file uploads (designs, assets, print files, KYC docs); KV for caching
- **Payments**: Ozow (SA instant EFT) with webhook idempotency + refund integration
- **Email**: Resend API with HTML templates (order confirmation, refund, shipping, etc.)
- **AI**: GPT-image-1 for design generation with transparent backgrounds
- **Print system**: R2-based print file storage, partner webhook delivery, placement specs
- **Partner system**: Contract-first onboarding, per-product pricing, platform markup, margin tracking
- **Refund system**: Buyer-initiated requests (phone + bank required), admin approve/reject flow
- **Withdrawal system**: KYC-gated, status CRUD (requested→processing→paid/rejected), payment references
- **Sandbox demo**: Story-based scenarios, fake data seeding, impersonate with cookies
- **Pro analytics**: Revenue forecast, customer insights, conversion funnel, product scorecard, peak hours heatmap

### Frontend (Web)

- **Routing**: React Router v6; all pages lazy-loaded with `React.lazy()` + Suspense
- **State**: ViewModel pattern via `DashboardContext`; consumers use `useDashboardViewModel()`
- **Hooks-first**: 54 custom hooks; no class components
- **Context providers**: Auth (cookie-based), Cart, Dashboard, PartnerAuth (4 contexts)
- **Animation**: Framer Motion; **Charts**: Recharts (both vendor-chunked)
- **112 page components** across admin (23), dashboard, landing, public, and partner (8) sections
- **Website builder**: Drag-and-drop storefront builder with theme system
- **Partner portal**: 8 pages (dashboard, orders, order detail, shipping, finances, analytics, settings, contract)
- **Sandbox mode**: EditableValue double-click editing, SandboxChartEditor, live visitors counter

### Design Tool

- **Custom Canvas 2D engine**: 17-file engine, RAF-throttled, dirty-rect tracking, off-screen caching
- **BundleCompositor**: 7-step layer compositing for realistic mockups
- **Print validation**: Preflight checks with score (0-100), neckline/hem proximity, font count
- **Safezone detection**: Per-garment-type heuristics for printable area
- **Export**: PNG (mockup), SVG (vector), PDF (print-ready 300 DPI) — with web worker support
- **Zero external canvas libs**: Entirely custom renderer

## Key Files to Know

| Purpose | File |
|---------|------|
| API entry point | `apps/api/src/index.ts` |
| Auth middleware + cookies | `apps/api/src/auth.ts`, `apps/api/src/cookies.ts` |
| Database + auto-migrate | `apps/api/src/db.ts`, `apps/api/src/auto-migrate.ts` |
| Payment + refunds | `apps/api/src/ozow.ts`, `apps/api/src/payment-webhooks.ts` |
| Orders + refund requests | `apps/api/src/orders.ts`, `apps/api/src/admin-orders.ts` |
| Withdrawals + KYC | `apps/api/src/payouts.ts` |
| Partner system | `apps/api/src/partner-api.ts`, `apps/api/src/partner-auth.ts`, `apps/api/src/partner-admin.ts` |
| Print file system | `apps/api/src/print-export.ts`, `apps/api/src/admin/print-routes.ts` |
| Analytics + pro features | `apps/api/src/analytics.ts`, `apps/api/src/campaigns.ts` |
| Sandbox demo | `apps/api/src/admin/sandbox.ts` |
| Frontend routes | `apps/web/src/App.tsx` |
| Auth context | `apps/web/src/context/AuthContext.tsx` |
| Dashboard state | `apps/web/src/context/DashboardContext.tsx` |
| Design editor | `packages/design-tool/src/DesignToolV2.tsx` |
| Canvas engine | `packages/design-tool/src/engine/CanvasEngine.ts` |
| DB schema | `apps/api/migrations/` (58 files) + `apps/api/src/auto-migrate.ts` |

## Deployment

- **API**: `cd apps/api && npx wrangler deploy` → Cloudflare Workers
- **Web**: `cd apps/web && npm run build && npx wrangler pages deploy dist` → Cloudflare Pages
- **Production**: `www.zomieks.com` (web) / `api.zomieks.com` (API)

## Working with This Codebase

1. **Always typecheck** before considering work complete — CI enforces strict TypeScript
2. **Run relevant tests** after changes — Vitest for unit, Playwright for E2E
3. **Migrations are incremental** — never modify existing files; auto-migrate.ts handles schema self-healing
4. **The design tool has no external canvas dependencies** — understand `CanvasEngine.ts` before modifying rendering
5. **API routes are registered in `index.ts`** — follow existing patterns when adding new endpoints
6. **All pages must be lazy-loaded** — use `React.lazy()` and add to `App.tsx`
7. **Partner portal is separate** — partner auth uses `PartnerAuthContext`, not main `AuthContext`
8. **Cookie-based auth** — all API calls use `credentials: "include"`, not localStorage tokens
9. **Sandbox overrides** — analytics/finances/daily endpoints check `getSandboxOverrides()` for demo data
10. **Print file system** — R2 storage with partner webhook delivery; placement specs from safezone data
