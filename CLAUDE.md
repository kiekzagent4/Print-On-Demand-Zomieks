# CLAUDE.md — ZomieksPOD

## Project Overview

ZomieksPOD is a South African print-on-demand (POD) e-commerce platform. Sellers design custom t-shirts, build storefronts, and sell products. Buyers browse, customize, and purchase. Admins manage the platform, and printing partners fulfill orders.

**Tech stack**: React 18 + Vite (frontend), Hono on Cloudflare Workers (API), Cloudflare D1/R2/KV (data layer), custom Canvas 2D engine (design tool).

## Repository Structure

```
zomieks-pod/                    # npm workspaces monorepo
├── apps/
│   ├── api/                    # Cloudflare Workers API (Hono framework)
│   │   ├── src/                # 38 route handler & middleware files
│   │   │   ├── index.ts        # App entry & route registration
│   │   │   ├── auth.ts         # JWT middleware (HS256)
│   │   │   ├── security.ts     # Password hashing (PBKDF2-SHA256), rate limiting, CSP
│   │   │   ├── db.ts           # D1 database helpers
│   │   │   ├── orders.ts       # Checkout & order management
│   │   │   ├── payment-webhooks.ts # Ozow payment webhooks
│   │   │   ├── ozow.ts         # Ozow payment integration
│   │   │   ├── payouts.ts      # KYC & withdrawals
│   │   │   ├── storefront.ts   # Store templates & themes
│   │   │   ├── themes.ts       # Theme management
│   │   │   ├── admin.ts        # Admin operations (via admin-orders.ts)
│   │   │   ├── admin-orders.ts # Admin order management
│   │   │   ├── email.ts        # Resend API email templates
│   │   │   ├── ai-generation.ts # AI-powered design generation
│   │   │   ├── analytics.ts    # Platform analytics
│   │   │   ├── billing.ts      # Subscription billing
│   │   │   ├── competitions.ts # Design competitions
│   │   │   ├── fulfillment.ts  # Order fulfillment
│   │   │   ├── partner-api.ts  # Printing partner API
│   │   │   ├── partner-auth.ts # Partner authentication
│   │   │   ├── partner-admin.ts # Partner admin operations
│   │   │   ├── notifications.ts # User notifications
│   │   │   ├── insights.ts     # Business insights
│   │   │   ├── stock-photos.ts # Stock photo integration
│   │   │   ├── design-marketplace.ts # Design marketplace
│   │   │   ├── scheduled.ts    # Cron/scheduled tasks
│   │   │   ├── campaigns.ts    # Marketing campaigns
│   │   │   ├── collections.ts  # Product collections
│   │   │   ├── assets.ts       # Asset management
│   │   │   ├── cookies.ts      # Cookie utilities
│   │   │   ├── cache.ts        # Caching helpers
│   │   │   ├── kv-cache.ts     # KV-specific caching
│   │   │   ├── ozow-config-cache.ts # Ozow config caching
│   │   │   ├── ledger.ts       # Financial ledger
│   │   │   ├── logger.ts       # Logging utilities
│   │   │   ├── pagination.ts   # Cursor-based pagination
│   │   │   ├── auto-migrate.ts # Database auto-migration
│   │   │   ├── dev-routes.ts   # Development-only routes
│   │   │   ├── static-routes.ts # Static route handlers
│   │   │   └── __tests__/      # Vitest unit tests
│   │   ├── migrations/         # 53 D1 SQL migration files
│   │   ├── scripts/            # DB seed & utility scripts
│   │   └── wrangler.toml       # Cloudflare bindings (D1, R2, KV, vars)
│   │
│   └── web/                    # React SPA (Vite)
│       ├── src/
│       │   ├── App.tsx          # Route definitions (all lazy-loaded)
│       │   ├── context/         # AuthContext, CartContext, DashboardContext, PartnerAuthContext
│       │   ├── hooks/           # 54 custom hooks + supporting type/utility files
│       │   ├── components/      # Shared UI components
│       │   ├── pages/           # 100 page components
│       │   │   ├── admin/       # Admin panel pages
│       │   │   ├── dashboard/   # Seller dashboard pages
│       │   │   │   ├── competitions/ # Design competition pages
│       │   │   │   └── website-builder/ # Storefront website builder
│       │   │   │       └── panels/    # Builder UI panels
│       │   │   ├── landing/     # Landing & marketing pages
│       │   │   ├── public/      # Public-facing pages
│       │   │   └── partner/     # Printing partner portal pages
│       │   └── lib/             # API client, validation, utilities
│       └── vite.config.ts       # React plugin, API proxy, code splitting
│
├── packages/
│   └── design-tool/            # Shared t-shirt design editor
│       ├── src/
│       │   ├── DesignToolV2.tsx # Main editor component
│       │   ├── engine/          # 14-file custom Canvas 2D renderer
│       │   │   ├── CanvasEngine.ts    # Core renderer (RAF-throttled, dirty-rect)
│       │   │   ├── ExportManager.ts   # Export orchestration
│       │   │   ├── SelectionRenderer.ts # Selection UI rendering
│       │   │   ├── ShapeRenderer.ts   # Shape drawing
│       │   │   ├── TextRenderer.ts    # Text rendering
│       │   │   ├── SpatialIndex.ts    # Hit-test spatial indexing
│       │   │   ├── hitTest.ts         # Hit testing logic
│       │   │   ├── displacementMap.ts # Fabric distortion effects
│       │   │   ├── exportSVG.ts       # SVG export
│       │   │   ├── exportWorker.ts    # Web worker for exports
│       │   │   ├── printValidation.ts # Print-ready validation
│       │   │   ├── versionHistory.ts  # Undo/redo system
│       │   │   ├── usePointerInteraction.ts # Pointer event handling
│       │   │   └── types.ts           # Engine type definitions
│       │   ├── canvas/          # Canvas React wrappers
│       │   ├── controls/        # Property panels
│       │   ├── renderers/       # T-shirt mockup renderers
│       │   ├── export/          # PNG/SVG/PDF export
│       │   └── __tests__/       # 11 test files
│
├── e2e/                        # Playwright end-to-end tests
│   ├── tests/                  # 8 specs (API health, auth flows, dashboards, public pages)
│   └── playwright.config.ts
│
├── docs/                       # Detailed documentation
│   ├── BACKEND.md              # API endpoints, auth, DB schema
│   ├── FRONTEND.md             # Pages, components, routing, state
│   ├── CLOUDFLARE_DEPLOYMENT.md
│   ├── USER_TUTORIAL.md
│   ├── ADMIN_PRODUCT_TEMPLATES.md # Admin template management
│   └── DESIGN_ASSET_PROMPTS.md    # AI design asset prompts
│
├── package.json                # Monorepo root (workspaces: apps/*, packages/*)
├── tsconfig.base.json          # Shared TS config (ES2022, strict)
├── vitest.config.ts            # Root test config (projects: api, web, design-tool)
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
# Unit tests (Vitest)
npm run test             # Run all unit tests
npm run test:watch       # Watch mode
npm run test:coverage    # With coverage

# Per-workspace
cd apps/api && npx vitest run --reporter=verbose
cd apps/web && npx vitest run --reporter=verbose
cd packages/design-tool && npx vitest run --reporter=verbose

# E2E tests (Playwright — requires dev servers running)
npm run e2e              # Run all E2E tests
npm run e2e:headed       # With browser visible
npm run e2e:ui           # Interactive Playwright UI
npm run e2e:debug        # Debug mode
npm run e2e:auth         # Auth-specific tests only
npm run e2e:api          # API health tests only
npm run e2e:report       # View last test report
npm run e2e:install      # Install Playwright browsers
```

### Type checking

```bash
npm run typecheck        # Typecheck all workspaces
cd apps/api && npx tsc --noEmit
cd apps/web && npx tsc --noEmit
```

### Building

```bash
npm run build            # Build all workspaces
cd apps/web && npm run build   # Web production build (tsc + vite)
```

### Database

```bash
cd apps/api
npm run db:migrate       # Apply D1 migrations locally
npm run db:seed          # Populate seed data
npm run db:reset         # Migrate + seed (full reset)
```

## CI Pipeline

GitHub Actions runs on push/PR to `main` and `develop`:

1. **lint-typecheck** — TypeScript strict check on api + web
2. **test** — Vitest in api, web, and design-tool
3. **build** — Web production build + API type check (depends on 1 & 2)

All CI uses Node 20.

## Architecture & Patterns

### Backend (API)

- **Framework**: Hono with middleware chain: security headers → auth → rate limiting → CORS → routes
- **Auth**: JWT (HS256) with role-based access (`buyer`, `seller`, `admin`) + separate partner auth
- **Database**: Cloudflare D1 (SQLite); helpers in `db.ts`; 53 incremental migrations
- **Storage**: R2 for file uploads (designs, assets); KV for caching (`cache.ts`, `kv-cache.ts`)
- **Payments**: Ozow (SA instant EFT) with webhook idempotency via `payment-webhooks.ts`
- **Email**: Resend API with HTML templates in `email.ts`
- **AI**: AI-powered design generation via `ai-generation.ts`
- **Billing**: Subscription management via `billing.ts`
- **Fulfillment**: Order fulfillment pipeline via `fulfillment.ts`; partner API for printing partners
- **Competitions**: Design competitions system via `competitions.ts`
- **Financial ledger**: Transaction tracking via `ledger.ts`
- **Campaigns**: Marketing campaigns via `campaigns.ts`
- **Collections**: Product collections via `collections.ts`
- **Assets**: Asset management via `assets.ts`
- **Scheduled tasks**: Cron jobs via `scheduled.ts`
- **API style**: RESTful JSON; errors as `{ error: string, code?: string }`; cursor-based pagination via `pagination.ts`

### Frontend (Web)

- **Routing**: React Router v6; all pages lazy-loaded with `React.lazy()` + Suspense
- **State**: ViewModel pattern via `DashboardContext`; consumers use `useDashboardViewModel()`
- **Hooks-first**: 54 custom hooks + extensive supporting utility files; no class components
- **Context providers**: Auth, Cart, Dashboard, PartnerAuth (4 contexts)
- **Animation**: Framer Motion (vendor-chunked in production)
- **Charts**: Recharts (vendor-chunked in production)
- **Pages**: 100 page components across admin, dashboard, landing, public, and partner sections
- **Website builder**: Drag-and-drop storefront builder (`pages/dashboard/website-builder/`)
- **Partner portal**: Printing partner management pages (`pages/partner/`)

### Design Tool

- **Custom Canvas 2D engine**: RAF-throttled rendering, dirty-rect tracking, off-screen caching
- **14-file engine**: `CanvasEngine.ts` (core, ~65K), plus specialized renderers, hit testing, export
- **Spatial indexing**: `SpatialIndex.ts` for efficient hit testing
- **Undo/redo**: Version history system (`versionHistory.ts`)
- **Export**: PNG (mockup), SVG (vector), PDF (print-ready 300 DPI) — with web worker support
- **Displacement mapping**: Fabric distortion effects for realistic mockups (`displacementMap.ts`)
- **Print validation**: Pre-flight checks for print readiness (`printValidation.ts`)
- **Zero external canvas libs**: Entirely custom renderer

### Vite Configuration

- **Dev plugin**: `claudeInspectorPlugin` writes UI selections to `.claude-selection.json`
- **Path alias**: `@zomieks/design-tool` → `packages/design-tool/src`
- **API proxy**: `/api` routes proxy to `localhost:8787` in dev
- **Code splitting**: Manual chunks for `vendor-react`, `vendor-charts`, `vendor-motion`
- **Production**: CSS code splitting enabled, source maps disabled

## Code Conventions

- **TypeScript strict mode** everywhere (`strict: true`, target ES2022, module ESNext, bundler resolution)
- **Type-only imports**: Use `import type { ... }` for types
- **Union types** for state machines (e.g., `UserRole = "buyer" | "seller" | "admin"`)
- **No ESLint/Prettier** configured — rely on TypeScript strict mode
- **No class components** — functional components + hooks only
- **Lazy loading** for all page routes
- **Structured returns**: API functions return `{ data, error }` result types
- **Naming**: RESTful routes (`/products`, `/seller/balance`); action verbs for mutations (`/templates/:id/apply`)
- **Hook utilities**: Hooks directory includes supporting `.types.ts`, `.constants.ts`, `.formatters.ts` files alongside hook implementations

## Key Files to Know

| Purpose | File |
|---------|------|
| API entry point | `apps/api/src/index.ts` |
| Auth middleware | `apps/api/src/auth.ts` |
| Database helpers | `apps/api/src/db.ts` |
| Security (hashing, CSP) | `apps/api/src/security.ts` |
| Payment integration | `apps/api/src/ozow.ts`, `apps/api/src/payment-webhooks.ts` |
| AI design generation | `apps/api/src/ai-generation.ts` |
| Partner API | `apps/api/src/partner-api.ts`, `apps/api/src/partner-auth.ts` |
| Billing/subscriptions | `apps/api/src/billing.ts` |
| Campaigns | `apps/api/src/campaigns.ts` |
| Product collections | `apps/api/src/collections.ts` |
| Frontend routes | `apps/web/src/App.tsx` |
| Auth context | `apps/web/src/context/AuthContext.tsx` |
| Dashboard state | `apps/web/src/context/DashboardContext.tsx` |
| Vite config | `apps/web/vite.config.ts` |
| Design editor | `packages/design-tool/src/DesignToolV2.tsx` |
| Canvas engine | `packages/design-tool/src/engine/CanvasEngine.ts` |
| DB schema | `apps/api/migrations/` (53 files, apply in order) |
| Cloudflare config | `apps/api/wrangler.toml` |

## Deployment

- **API**: `cd apps/api && npx wrangler deploy` → Cloudflare Workers
- **Web**: `cd apps/web && npm run build && npx wrangler pages deploy dist` → Cloudflare Pages
- **Production domain**: `www.zomieks.com`

## Working with This Codebase

1. **Always typecheck** before considering work complete — CI enforces strict TypeScript
2. **Run relevant tests** after changes — Vitest for unit, Playwright for E2E
3. **Migrations are incremental** — never modify existing migration files; create new ones (next: `0053_*.sql`)
4. **The design tool has no external canvas dependencies** — understand `CanvasEngine.ts` before modifying rendering
5. **API routes are registered in `index.ts`** — follow existing patterns when adding new endpoints
6. **All pages must be lazy-loaded** — use `React.lazy()` and add to `App.tsx`
7. **Check `docs/`** for detailed backend/frontend documentation before making architectural changes
8. **Partner portal is separate** — partner auth uses `PartnerAuthContext`, not main `AuthContext`
9. **Hook supporting files** — when adding hooks, follow the pattern of co-located `.types.ts`, `.constants.ts`, and endpoint files
10. **Vite chunking** — large vendor deps should be added to manual chunk config in `vite.config.ts`
