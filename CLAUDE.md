# CLAUDE.md — ZomieksPOD

## Project Overview

ZomieksPOD is a South African print-on-demand (POD) e-commerce platform. Sellers design custom t-shirts, build storefronts, and sell products. Buyers browse, customize, and purchase. Admins manage the platform, and printing partners fulfill orders.

**Tech stack**: React 18 + Vite (frontend), Hono on Cloudflare Workers (API), Cloudflare D1/R2/KV (data layer), custom Canvas 2D engine (design tool).

## Repository Structure

```
zomieks-pod/                    # npm workspaces monorepo
├── apps/
│   ├── api/                    # Cloudflare Workers API (Hono framework)
│   │   ├── src/                # Route handlers, middleware, helpers
│   │   │   ├── index.ts        # App entry & route registration
│   │   │   ├── auth.ts         # JWT middleware (HS256)
│   │   │   ├── security.ts     # Password hashing (PBKDF2-SHA256), rate limiting, CSP
│   │   │   ├── db.ts           # D1 database helpers
│   │   │   ├── orders.ts       # Checkout & Ozow payment webhooks
│   │   │   ├── payouts.ts      # KYC & withdrawals
│   │   │   ├── storefront.ts   # Store templates & themes
│   │   │   ├── admin.ts        # Admin operations
│   │   │   ├── email.ts        # Resend API email templates
│   │   │   └── __tests__/      # Vitest unit tests
│   │   ├── migrations/         # 36 D1 SQL migration files
│   │   ├── scripts/            # DB seed & utility scripts
│   │   └── wrangler.toml       # Cloudflare bindings (D1, R2, KV, vars)
│   │
│   └── web/                    # React SPA (Vite)
│       ├── src/
│       │   ├── App.tsx          # Route definitions (all lazy-loaded)
│       │   ├── context/         # AuthContext, CartContext, DashboardContext, PartnerAuthContext
│       │   ├── hooks/           # 53 custom hooks
│       │   ├── components/      # Shared UI components
│       │   ├── pages/           # 76 page components (admin/, dashboard/, landing/, public/, partner/)
│       │   └── lib/             # API client, validation, utilities
│       └── vite.config.ts       # React plugin, API proxy, code splitting
│
├── packages/
│   └── design-tool/            # Shared t-shirt design editor
│       ├── src/
│       │   ├── DesignToolV2.tsx # Main editor component
│       │   ├── engine/          # Custom Canvas 2D renderer (CanvasEngine, ExportManager, SpatialIndex)
│       │   ├── canvas/          # Canvas React wrappers
│       │   ├── controls/        # Property panels
│       │   ├── renderers/       # T-shirt mockup renderers
│       │   ├── export/          # PNG/SVG/PDF export
│       │   └── __tests__/       # 11 test files
│
├── e2e/                        # Playwright end-to-end tests
│   ├── tests/                  # 6 specs (API health, auth flows, dashboards)
│   └── playwright.config.ts
│
├── docs/                       # Detailed documentation
│   ├── BACKEND.md              # API endpoints, auth, DB schema
│   ├── FRONTEND.md             # Pages, components, routing, state
│   ├── CLOUDFLARE_DEPLOYMENT.md
│   └── USER_TUTORIAL.md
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

# E2E tests (Playwright)
npm run e2e              # Run all E2E tests (requires dev servers running)
npm run e2e:headed       # With browser visible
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
- **Auth**: JWT (HS256) with role-based access (`buyer`, `seller`, `admin`)
- **Database**: Cloudflare D1 (SQLite); helpers in `db.ts`; 36 incremental migrations
- **Storage**: R2 for file uploads (designs, assets); KV for caching
- **Payments**: Ozow (SA instant EFT) with webhook idempotency
- **Email**: Resend API with 12 HTML templates
- **API style**: RESTful JSON; errors as `{ error: string, code?: string }`; cursor-based pagination

### Frontend (Web)

- **Routing**: React Router v6; all pages lazy-loaded with `React.lazy()` + Suspense
- **State**: ViewModel pattern via `DashboardContext`; consumers use `useDashboardViewModel()`
- **Hooks-first**: 53 custom hooks; no class components
- **Context providers**: Auth, Cart, Dashboard, PartnerAuth
- **Animation**: Framer Motion
- **Charts**: Recharts

### Design Tool

- **Custom Canvas 2D engine**: RAF-throttled rendering, dirty-rect tracking, off-screen caching
- **Spatial indexing**: `SpatialIndex.ts` for efficient hit testing
- **Undo/redo**: Version history system
- **Export**: PNG (mockup), SVG (vector), PDF (print-ready 300 DPI)
- **Zero external canvas libs**: Entirely custom renderer

## Code Conventions

- **TypeScript strict mode** everywhere (`strict: true` in tsconfig)
- **Type-only imports**: Use `import type { ... }` for types
- **Union types** for state machines (e.g., `UserRole = "buyer" | "seller" | "admin"`)
- **No ESLint/Prettier** configured — rely on TypeScript strict mode
- **No class components** — functional components + hooks only
- **Lazy loading** for all page routes
- **Structured returns**: API functions return `{ data, error }` result types
- **Naming**: RESTful routes (`/products`, `/seller/balance`); action verbs for mutations (`/templates/:id/apply`)

## Key Files to Know

| Purpose | File |
|---------|------|
| API entry point | `apps/api/src/index.ts` |
| Auth middleware | `apps/api/src/auth.ts` |
| Database helpers | `apps/api/src/db.ts` |
| Frontend routes | `apps/web/src/App.tsx` |
| Auth context | `apps/web/src/context/AuthContext.tsx` |
| Dashboard state | `apps/web/src/context/DashboardContext.tsx` |
| Design editor | `packages/design-tool/src/DesignToolV2.tsx` |
| Canvas engine | `packages/design-tool/src/engine/CanvasEngine.ts` |
| DB schema | `apps/api/migrations/` (apply in order) |
| Cloudflare config | `apps/api/wrangler.toml` |

## Deployment

- **API**: `cd apps/api && npx wrangler deploy` → Cloudflare Workers
- **Web**: `cd apps/web && npm run build && npx wrangler pages deploy dist` → Cloudflare Pages
- **Production domain**: `www.zomieks.co.za`

## Working with This Codebase

1. **Always typecheck** before considering work complete — CI enforces strict TypeScript
2. **Run relevant tests** after changes — Vitest for unit, Playwright for E2E
3. **Migrations are incremental** — never modify existing migration files; create new ones
4. **The design tool has no external canvas dependencies** — understand `CanvasEngine.ts` before modifying rendering
5. **API routes are registered in `index.ts`** — follow existing patterns when adding new endpoints
6. **All pages must be lazy-loaded** — use `React.lazy()` and add to `App.tsx`
7. **Check `docs/`** for detailed backend/frontend documentation before making architectural changes
