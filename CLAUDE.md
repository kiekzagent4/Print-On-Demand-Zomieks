# CLAUDE.md — ZomieksPOD

## Project Overview

ZomieksPOD is a South African print-on-demand (POD) e-commerce platform. Sellers design custom t-shirts, build storefronts, and sell products. Buyers browse, customize, and purchase. Admins manage the platform, and printing partners fulfill orders.

**Tech stack**: React 18 + Vite (frontend), Hono on Cloudflare Workers (API), Cloudflare D1/R2/KV (data layer), custom Canvas 2D engine (design tool).

## Repository Structure

```
zomieks-pod/                    # npm workspaces monorepo
├── apps/
│   ├── api/                    # Cloudflare Workers API (Hono framework)
│   │   ├── src/                # 46 root route/utility files + admin/, auth-routes/, types/, __tests__/ subdirs
│   │   │   ├── index.ts        # App entry, middleware chain & route registration
│   │   │   ├── auth.ts         # JWT middleware (HS256) + cookie-based auth
│   │   │   ├── security.ts     # Password hashing (PBKDF2-SHA256), rate limiting, CSP, bot protection
│   │   │   ├── csrf.ts         # CSRF token issuance + verification
│   │   │   ├── cookies.ts      # HttpOnly cookie auth (setAuthCookies, clearAuthCookies)
│   │   │   ├── db.ts           # D1 database helpers
│   │   │   ├── money.ts        # Integer-cents canonical form + rand ↔ cents conversions (boundary helpers)
│   │   │   ├── cache.ts        # Edge cache middleware (Cloudflare Workers Cache API)
│   │   │   ├── kv-cache.ts     # KV-backed caching layer
│   │   │   ├── orders.ts       # Checkout, order management, refund requests
│   │   │   ├── payment-webhooks.ts # Ozow payment & refund webhooks
│   │   │   ├── ozow.ts         # Ozow payment + refund integration
│   │   │   ├── ozow-config-cache.ts # In-memory Ozow config cache (first-request populate)
│   │   │   ├── ozow-config-loader.ts # Loads Ozow config from D1 sys_settings
│   │   │   ├── payouts.ts      # KYC, withdrawals (with KYC gate + payment references)
│   │   │   ├── storefront.ts   # Store templates & themes
│   │   │   ├── themes.ts       # Theme management
│   │   │   ├── admin-orders.ts # Admin order management + refund request processing
│   │   │   ├── email.ts        # Resend API email templates
│   │   │   ├── analytics.ts    # Platform analytics (seller + admin + sandbox overrides)
│   │   │   ├── billing.ts      # Subscription billing
│   │   │   ├── campaigns.ts    # Marketing campaigns + growth tools + pro analytics
│   │   │   ├── collections.ts  # Product collections
│   │   │   ├── competitions.ts # Design competitions
│   │   │   ├── fraud-detection.ts # Order/checkout fraud signals + scoring
│   │   │   ├── fulfillment.ts  # Order fulfillment + print job creation
│   │   │   ├── google-shopping.ts # Google Shopping feed export
│   │   │   ├── insights.ts     # Store insights endpoints
│   │   │   ├── marketplace.ts  # Supplier marketplace (sample ordering, supplier picker)
│   │   │   ├── notifications.ts # In-app notifications
│   │   │   ├── partner-api.ts  # Partner-facing endpoints (orders, shipping, finances)
│   │   │   ├── partner-auth.ts # Partner login, contract signing, price management
│   │   │   ├── partner-admin.ts # Admin partner ops + markup + margin + pricing sync
│   │   │   ├── print-export.ts # Print file service (R2 storage, partner delivery)
│   │   │   ├── design-marketplace.ts # Design Hub marketplace
│   │   │   ├── push.ts         # Web push subscription management + delivery
│   │   │   ├── stock-photos.ts # Pexels stock photo integration
│   │   │   ├── assets.ts       # R2 asset upload/management
│   │   │   ├── ledger.ts       # Financial ledger
│   │   │   ├── logger.ts       # Server-side logging utilities
│   │   │   ├── pagination.ts   # Pagination helpers
│   │   │   ├── sandbox-helpers.ts # Sandbox data override helpers
│   │   │   ├── scheduled.ts    # Cron handler (daily at 2am UTC)
│   │   │   ├── static-routes.ts # Static/health endpoints
│   │   │   ├── auto-migrate.ts # Self-healing DB schema (all tables + ALTER + indexes)
│   │   │   ├── dev-routes.ts   # Dev-only routes (migrate, seed, seed-sales)
│   │   │   ├── types/          # Shared API type definitions (mockup-bundle, etc.)
│   │   │   ├── admin/          # 15 admin sub-route files
│   │   │   │   ├── index.ts    # Admin router aggregator
│   │   │   │   ├── sandbox.ts  # Sandbox demo system (create, seed, reset, stories)
│   │   │   │   ├── print-routes.ts # Print file management
│   │   │   │   ├── templates.ts # Product template CRUD
│   │   │   │   ├── bundles.ts  # Mockup bundle management
│   │   │   │   ├── bundle-storage.ts # Bundle R2 storage
│   │   │   │   ├── bundle-validation.ts # Bundle validation
│   │   │   │   ├── bundle-generation.ts # Bundle generation pipeline
│   │   │   │   ├── products.ts # Admin product management
│   │   │   │   ├── settings.ts # Platform settings
│   │   │   │   ├── kyc.ts      # KYC document review
│   │   │   │   ├── color-propagation.ts # Color variant propagation
│   │   │   │   ├── ai-mockups.ts    # Admin AI Mockup Wizard API (garment_generation_jobs/tiles)
│   │   │   │   ├── openai-image.ts  # Minimal OpenAI Images API client (gpt-image-1 only)
│   │   │   │   └── garment-prompts.ts # Prompt library for admin garment-template generation
│   │   │   └── auth-routes/    # 14 auth-scoped route files
│   │   │       ├── index.ts    # Auth router aggregator
│   │   │       ├── login.ts    # Email/password login
│   │   │       ├── register.ts # User registration
│   │   │       ├── google.ts   # Google OAuth / FedCM
│   │   │       ├── logout.ts   # Session termination
│   │   │       ├── refresh.ts  # Token refresh
│   │   │       ├── session.ts  # Session validation
│   │   │       ├── email-verification.ts # Email verify flow
│   │   │       ├── password-reset.ts # Password reset flow
│   │   │       ├── data-deletion.ts # POPIA/GDPR data-deletion requests
│   │   │       ├── seller-profile.ts # Seller profile + financial summary
│   │   │       ├── products.ts # Authenticated product endpoints
│   │   │       ├── admin-ledger.ts # Admin ledger access
│   │   │       └── types.ts    # Shared auth route types
│   │   ├── migrations/         # 67 D1 SQL migration files (0001–0066, incl. 0049a). Latest: 0066_ai_mockup_wizard.sql (0063 thumbhash, 0064 preset mockups, 0065 og image, 0066 AI mockup wizard tables)
│   │   └── wrangler.toml       # Cloudflare bindings (D1, R2, KV, vars, cron)
│   │
│   └── web/                    # React SPA (Vite)
│       ├── src/
│       │   ├── main.tsx         # App bootstrap + service worker registration
│       │   ├── App.tsx          # Route definitions (all lazy-loaded via lazyRetry)
│       │   ├── types.ts         # Shared frontend types
│       │   ├── context/         # 4 context providers
│       │   │   ├── AuthContext.tsx      # Cookie-based auth state
│       │   │   ├── CartContext.tsx      # Shopping cart state
│       │   │   ├── DashboardContext.tsx # Seller dashboard ViewModel
│       │   │   └── PartnerAuthContext.tsx # Partner portal auth
│       │   ├── layouts/         # 3 layout shells
│       │   │   ├── PublicLayout.tsx
│       │   │   ├── DashboardLayout.tsx
│       │   │   └── PartnerDashboardLayout.tsx
│       │   ├── hooks/           # 59 hook + supporting type/utility files (ViewModel, commerce, storefront, seller, realtime events, push, haptics, swipe, pull-to-refresh, Turnstile, etc.)
│       │   ├── components/      # 53 shared UI components
│       │   │   ├── (44 root components)  # EditableValue, GoogleSignInButton, Toast, InstallPrompt, MobileBottomSheet, OfflineBar, QrScanner, SampleCart, SupplierPicker, PdpEnhancements, ShareKit, etc.
│       │   │   ├── admin/       # 4 admin components (BundleAssetUploader, BundleManager, BundlePreview, BundleVersionManager)
│       │   │   └── premium-elements/ # 8 storefront premium elements + index.ts (ConversionBar, CountdownTimer, FeaturedSpotlight, MarqueeTicker, ParallaxHero, ScrollAnimationWrapper, SeasonalParticles, SocialProofToast)
│       │   ├── dev/             # Dev-mode helpers (claudeInspector support)
│       │   ├── styles/          # Shared stylesheets
│       │   ├── pages/           # ~115 page components
│       │   │   ├── (11 root pages)     # Landing, Login, Register, Error/NotFound, ForgotPassword, ResetPassword, AdminLogin, PartnerLogin, PartnerRegister, VerifyEmail, VerifyEmailRequired
│       │   │   ├── admin/       # 24 admin panel pages (incl. AdminAiMockupWizardPage for the AI garment-template wizard)
│       │   │   ├── dashboard/   # 17 root seller dashboard pages + 3 sub-dirs (Overview, Products, Sales, Finances, Analytics, Collections, Competitions, DesignHub, DesignHubDetail, Design, Kyc, Marketplace, MyPlans, Settings, WebsiteBuilder, Affiliate, ProductRowActions)
│       │   │   │   ├── competitions/       # 11 sub-components + helpers/hooks/types/index
│       │   │   │   ├── onboarding/         # OnboardingWizard + QuickMockup + steps/ + hook + styles
│       │   │   │   └── website-builder/    # 5 builder components + panels/ + sidebarConfig + hooks + types
│       │   │   ├── landing/     # 15 landing sections + shared.ts + index.ts
│       │   │   ├── public/      # 12 public-facing pages (Checkout, CheckoutReturn, OrderTracking, TrackOrder, PDP + PdpGallery + PdpPersuasionBlocks, Policy, PublicStorefront, RefundRequest, StoreBlog, Wishlist)
│       │   │   └── partner/     # 12 printing partner portal pages
│       │   └── lib/             # 14 utility files
│       │       ├── api.ts       # Base API URL + fetch wrapper
│       │       ├── apiClient.ts # Typed API client
│       │       ├── validation.ts # Form validation helpers
│       │       ├── theme.ts     # Theme utilities
│       │       ├── passwordStrength.ts # Password strength checker
│       │       ├── generateFinancialReport.ts # PDF report generation
│       │       ├── i18n.ts      # Localization helpers (ZA/EN)
│       │       ├── money.ts     # Rand ↔ integer-cents display helpers (client-side mirror of api/src/money.ts)
│       │       ├── thumbhash.ts # Client-side Thumbhash encode/decode for storefront blur placeholders (migration 0063)
│       │       ├── presetVariants.ts # renderPreset — storefront_card/pdp_main webp variants at publish time (migration 0064)
│       │       ├── ogImage.ts   # 1200×630 OG/social share image generator (migration 0065)
│       │       ├── relatedProducts.ts # Related-products computation
│       │       ├── sellerTools.ts # Seller-side utility helpers
│       │       └── sw-register.ts # Service worker registration
│       └── vite.config.ts       # React plugin, API proxy, code splitting, claudeInspector
│
├── packages/
│   └── design-tool/            # Shared t-shirt design editor (@zomieks/design-tool)
│       ├── src/
│       │   ├── DesignToolV2.tsx # Main editor (preflight modal, bundle manifest)
│       │   ├── index.ts        # Package exports
│       │   ├── tokens.ts       # Design tokens
│       │   ├── viewModes.ts    # View mode definitions
│       │   ├── engine/          # 54-file custom Canvas 2D renderer (pro-grade)
│       │   │   ├── CanvasEngine.ts       # Core renderer (RAF-throttled, dirty-rect)
│       │   │   ├── BundleCompositor.ts   # 7-step layer compositing pipeline
│       │   │   ├── ExportManager.ts      # Export orchestration
│       │   │   ├── SpatialIndex.ts       # Spatial indexing for hit testing
│       │   │   ├── ShapeRenderer.ts      # Shape drawing
│       │   │   ├── TextRenderer.ts       # Text rendering
│       │   │   ├── SelectionRenderer.ts  # Selection UI overlay
│       │   │   ├── sceneRenderer.ts      # Scene graph renderer
│       │   │   ├── printValidation.ts    # Preflight score (0-100)
│       │   │   ├── printQualityUtils.ts  # Print quality checks + helpers
│       │   │   ├── safezoneDetection.ts  # Per-garment-type safezone heuristics
│       │   │   ├── previewPresets.ts     # 7 preview configs
│       │   │   ├── displacementMap.ts    # Fabric displacement mapping
│       │   │   ├── hitTest.ts            # Click/pointer hit detection
│       │   │   ├── exportSVG.ts          # SVG vector export
│       │   │   ├── exportWorker.ts       # Web worker export support
│       │   │   ├── professionalExport.ts, professionalExport2.ts # Pro export pipelines
│       │   │   ├── exportDeliveryPolish.ts # Final-pass polish on exports
│       │   │   ├── versionHistory.ts     # Undo/redo
│       │   │   ├── usePointerInteraction.ts # Pointer event handling
│       │   │   ├── advancedTools.ts, advancedVector.ts # Advanced editing primitives
│       │   │   ├── pathOperations.ts, nodeEditor.ts # Vector path editing
│       │   │   ├── colorProfile.ts, colorScience.ts # Color management (CMYK, sRGB)
│       │   │   ├── cmykSoftProof.ts      # CMYK soft-proof preview
│       │   │   ├── colorBlindFilter.ts   # Color-blind simulation filter
│       │   │   ├── plateSeparations.ts   # Print plate separation preview
│       │   │   ├── inkLimitOverlay.ts    # Total ink coverage overlay
│       │   │   ├── swatchLinks.ts        # Global swatch linking
│       │   │   ├── meshGradientEditor.ts # Mesh gradient editing
│       │   │   ├── widthProfileEditor.ts # Variable-width stroke profiles
│       │   │   ├── appearanceStack.ts    # Multi-fill/stroke appearance stack
│       │   │   ├── artboards.ts          # Multi-artboard support
│       │   │   ├── imageFilters.ts, imageProAnd3D.ts # Image filters + 3D effects
│       │   │   ├── imageDpi.ts           # Image DPI detection + warnings
│       │   │   ├── textureManager.ts     # Texture asset manager
│       │   │   ├── typographyPro.ts      # Pro typography features
│       │   │   ├── fineDetail.ts         # Fine-detail rendering pass
│       │   │   ├── gpuRenderer.ts        # GPU-accelerated rendering path
│       │   │   ├── backendRenderer.ts, rendererBackendSelector.ts # Render backend abstraction
│       │   │   ├── offscreenRenderClient.ts # OffscreenCanvas worker client
│       │   │   ├── qualityScaler.ts      # Adaptive quality scaling
│       │   │   ├── performanceTools.ts   # Runtime perf instrumentation
│       │   │   ├── proGrade.ts, proTools.ts # Pro-tier gated tools
│       │   │   ├── corelDrawParity.ts    # CorelDRAW feature parity helpers
│       │   │   ├── specialtyPrint.ts     # Specialty print modes (foil, puff, etc.)
│       │   │   ├── websiteQuality.ts     # Storefront asset quality checks
│       │   │   └── types.ts              # Engine type definitions
│       │   ├── components/      # 5 React UI components
│       │   ├── controls/        # 42 control panel components (layers, history, shortcuts, text, image editor, mesh gradients, appearance stack, artboards, comments, CMYK soft proof, plate separations, ink limit, DPI badge, eyedropper, measure, rulers, preflight checklist, print queue, quality settings, renderer backend, swatches, width profile, etc.)
│       │   ├── canvas/          # 4 canvas interaction files
│       │   ├── preview/         # 3 preview components (storefront, split-view, mockup)
│       │   ├── templates/       # 3 product template files
│       │   ├── renderers/       # 1 t-shirt renderer
│       │   ├── fonts/           # 2 font files (Google Fonts + pairings)
│       │   ├── hooks/           # 2 hooks (autoSave, designHistory)
│       │   ├── clipart/         # 1 clipart library
│       │   ├── export/          # 2 export files (PNG, PDF)
│       │   ├── assets/mockups/  # 4 SVG mockup templates
│       │   └── __tests__/       # 40 test files
│
├── customer-worker-1/          # Separate Cloudflare Worker (customer ops)
│   ├── src/index.js
│   ├── package.json
│   └── wrangler.toml
│
├── e2e/                        # Playwright end-to-end tests
│   ├── playwright.config.ts
│   ├── tests/                  # 6 spec files + auth.setup.ts
│   └── helpers/credentials.ts
│
├── docs/                       # Detailed documentation (12 .md files)
│   ├── ADMIN_PRODUCT_TEMPLATES.md
│   ├── AI_FEATURE.md           # (legacy; AI generation feature retired in 0062)
│   ├── BACKEND.md
│   ├── CLOUDFLARE_DEPLOYMENT.md
│   ├── DESIGN_ASSET_PROMPTS.md
│   ├── DESIGN_TOOL_INTEGRATION.md
│   ├── DESIGN_TOOL_PHASE_PLAN.md
│   ├── FRONTEND.md
│   ├── PARTNER_FEATURE.md
│   ├── PRIVACY_POLICY.md
│   ├── USER_TUTORIAL.md
│   └── ZOMIEKS_LAUNCH_ACADEMY_CURRICULUM.md
│
├── scripts/deploy.sh           # Deployment script
├── autostart.sh                # Dev environment auto-start
├── start.sh                    # Production start
├── restart-dev.sh              # Dev server restart helper
├── start-dev.py                # Python dev orchestrator
├── apply_seed.py               # Database seed applier
├── package.json                # Monorepo root (workspaces: apps/*, packages/*)
├── tsconfig.base.json          # Shared TS config (ES2022, strict, react-jsx)
├── vitest.config.ts            # Vitest project config (api, web, design-tool)
└── .github/workflows/ci.yml   # GitHub Actions CI (3 jobs)
```

## Quick Reference Commands

### Development

```bash
npm run dev:api          # Start API on port 8787 (wrangler dev)
npm run dev:web          # Start web on port 5173 (vite)
```

### Testing

```bash
npm run test             # Run all unit tests (Vitest) across 3 workspaces
npm run test:watch       # Run tests in watch mode
npm run test:coverage    # Run tests with coverage
npm run typecheck        # Typecheck all workspaces (strict TS)
npm run e2e              # Run Playwright E2E tests
npm run e2e:headed       # E2E with browser visible
npm run e2e:ui           # Playwright UI mode
```

### Database

```bash
cd apps/api
npm run db:migrate       # Apply D1 migrations locally
npm run db:seed          # Populate seed data
npm run db:reset         # Migrate + seed (full reset)
```

### Deployment

```bash
cd apps/api && npx wrangler deploy          # Deploy API → Cloudflare Workers
cd apps/web && npm run build && npx wrangler pages deploy dist  # Deploy Web → Cloudflare Pages
```

## Architecture & Patterns

### Backend (API)

- **Framework**: Hono on Cloudflare Workers
- **Middleware chain** (in order): request timing → CORS → security headers → content-type validation → edge cache → bot protection/honeypot → auth context extraction → tiered rate limiting → CSRF verification → error handler → env var checks → auto-migration → Ozow config from D1 → route handlers
- **Auth**: JWT (HS256) with HttpOnly cookies; role-based access (`buyer`, `seller`, `admin`) + separate partner auth
- **CSRF**: Token-based CSRF protection (`csrf.ts`) on state-changing routes
- **Database**: Cloudflare D1 (SQLite); auto-migrate.ts self-heals schema on first request; 67 incremental migrations (latest: 0066 AI mockup wizard tables). Money columns are rebuilt as INTEGER cents via `rebuildMoneyColumnsAsCents` on startup
- **Storage**: R2 (`ASSETS` bucket) for file uploads (designs, assets, print files, KYC docs); KV (`CONFIG_CACHE`) for caching
- **Payments**: Ozow (SA instant EFT) with webhook idempotency + refund integration; config loaded from D1 on startup via `ozow-config-loader.ts` → cached in `ozow-config-cache.ts` (admin panel is single source of truth)
- **Email**: Resend API with HTML templates (order confirmation, refund, shipping, etc.)
- **AI (retired — seller flow)**: Migration 0062 dropped the old seller-facing AI credit/generation tables; that flow is gone. `docs/AI_FEATURE.md` is kept for historical reference only
- **AI Mockup Wizard (admin-only, new)**: Migration 0066 introduces `garment_generation_jobs` + `garment_generation_tiles` for admin-triggered AI garment-template generation (OpenAI `gpt-image-1`). Endpoints live in `src/admin/ai-mockups.ts`; prompt library in `src/admin/garment-prompts.ts`; API client in `src/admin/openai-image.ts`. Accepted tiles are copied into `template_mockups` at publish time; wizard tables remain as an audit log. Requires the `OPENAI_API_KEY` secret
- **Scheduled worker**: Cron trigger daily at 2am UTC (`handleScheduled`)
- **Print system**: R2-based print file storage, partner webhook delivery, placement specs
- **Partner system**: Contract-first onboarding, per-product pricing, platform markup, margin tracking
- **Refund system**: Buyer-initiated requests (phone + bank required), admin approve/reject flow
- **Withdrawal system**: KYC-gated, status CRUD (requested→processing→paid/rejected), payment references
- **Sandbox demo**: Story-based scenarios, fake data seeding, impersonate with cookies
- **Pro analytics**: Revenue forecast, customer insights, conversion funnel, product scorecard, peak hours heatmap
- **Supplier marketplace**: Sample ordering, supplier picker, order-gated partner subscriptions (migrations 0059, 0060)
- **Web push**: VAPID-based push subscriptions with delivery (migration 0061, `push.ts`)
- **Fraud detection**: Signal extraction + scoring during checkout (`fraud-detection.ts`)
- **Google Shopping**: Feed export for product syndication (`google-shopping.ts`)
- **Onboarding wizard**: Guided seller setup (migration 0058, dashboard/onboarding pages)
- **Data deletion**: POPIA/GDPR-compliant user data deletion requests (`auth-routes/data-deletion.ts`)
- **Security**: Bot fingerprinting, known AI scraper blocking, honeypot trap (auto-blocks IPs via KV), X-Robots-Tag on all responses, CSP violation reporting, tiered rate limiting (in-memory for authenticated, KV-backed for anonymous)
- **Money handling**: All monetary amounts are integer cents end-to-end. Conversions happen only at external boundaries — inbound rand→cents via `zarToCents()`, outbound cents→rand via `centsToZar()`/`centsToZarString()` (`src/money.ts`). D1 money columns are enforced as `INTEGER` via `rebuildMoneyColumnsAsCents` in `auto-migrate.ts`

### Frontend (Web)

- **Routing**: React Router v6; all pages lazy-loaded with `lazyRetry()` (auto-recovers from stale chunk failures after deploy)
- **Layouts**: 3 layout shells — PublicLayout, DashboardLayout, PartnerDashboardLayout
- **State**: ViewModel pattern via `DashboardContext`; consumers use `useDashboardViewModel()`
- **Hooks-first**: 59 hook + type/utility files; no class components
- **Context providers**: Auth (cookie-based), Cart, Dashboard, PartnerAuth (4 contexts)
- **Animation**: Framer Motion; **Charts**: Recharts (both vendor-chunked in build)
- **~116 page components** across root (11), admin (24), dashboard (17 root + competitions/onboarding/website-builder sub-trees), landing (15 sections + shared/index), public (12), and partner (12)
- **Image performance**: Products publish with a Thumbhash (0063) for instant blur placeholders, pre-rendered `storefront_card` and `pdp_main` webp variants (0064) to avoid shipping 3000×3600 PNGs to tiles, and a 1200×630 OG/social-share image (0065). All three are generated client-side during publish and uploaded to R2
- **Premium elements**: 8 storefront enhancement components (ParallaxHero, CountdownTimer, SocialProofToast, ConversionBar, FeaturedSpotlight, MarqueeTicker, ScrollAnimationWrapper, SeasonalParticles)
- **Website builder**: Drag-and-drop storefront builder with theme system and 7 config panels
- **Partner portal**: 12 pages (dashboard, orders, order detail, shipping, finances, analytics, settings, contract, profile, subscription, templates list, template editor)
- **PWA/mobile**: InstallPrompt, OfflineBar, MobileBottomNav/Sheet, QrScanner, push subscriptions, pull-to-refresh, haptics, swipe navigation
- **Seller onboarding**: 5-step OnboardingWizard (store identity → theme → pricing → design → publish)
- **Sandbox mode**: EditableValue double-click editing, SandboxChartEditor, live visitors counter
- **Build optimization**: Manual chunk splitting (vendor-react, vendor-charts, vendor-motion), CSS code splitting, no source maps in production
- **Dev tooling**: claudeInspectorPlugin for dev-mode element selection, API proxy to port 8787

### Design Tool

- **Custom Canvas 2D engine**: 54-file engine, RAF-throttled, dirty-rect tracking, off-screen caching, pluggable render backend (`rendererBackendSelector.ts` → Canvas2D, GPU via `gpuRenderer.ts`, or OffscreenCanvas worker via `offscreenRenderClient.ts`)
- **BundleCompositor**: 7-step layer compositing for realistic mockups
- **Print validation**: Preflight checks with score (0-100), neckline/hem proximity, font count, plus `printQualityUtils.ts` helpers
- **Safezone detection**: Per-garment-type heuristics for printable area
- **Export**: PNG (mockup), SVG (vector), PDF (print-ready 300 DPI) — with web worker support, pro export pipelines (`professionalExport`, `professionalExport2`, `exportDeliveryPolish`)
- **Pro/CorelDRAW-parity tools**: Advanced vector path ops, node editor, width-profile editor, mesh gradients, appearance stack (multi fill/stroke), multi-artboards, typography pro, color science (CMYK/sRGB profiles), CMYK soft proof, color-blind simulation, plate separations + ink-limit overlay, global swatch links, image filters + 3D, specialty print modes (foil, puff)
- **Zero external canvas libs**: Entirely custom renderer
- **42 control panels**: bulk-create, clipart browser, color palette/picker/wheel/HSL, filters, gradients, mesh gradients, history, image editor/upload, layers, comments, context menu, DPI badge, eyedropper, measure, rulers, swatches, preflight checklist, print queue, quality settings, renderer backend picker/status, plate separations, ink limit, CMYK soft proof, color-blind proof, width profile, object inspector, onboarding tour, texture manager, shape picker, shortcuts overlay, stock photos, text controls, toolbar, transform, artboards, appearance stack
- **3 preview modes**: Storefront, split-view, mockup

## Environment Variables

The API expects these bindings/secrets (defined in `wrangler.toml` and `.dev.vars`):

| Variable | Purpose |
|----------|---------|
| `DB` | D1 database binding |
| `ASSETS` | R2 bucket binding |
| `CONFIG_CACHE` | KV namespace binding |
| `JWT_SECRET` | JWT signing secret |
| `RESEND_API_KEY` | Email sending (Resend) |
| `OZOW_SITE_CODE` | Payment gateway (overridden by D1 config) |
| `OZOW_PRIVATE_KEY` | Payment signing key (overridden by D1 config) |
| `OZOW_API_KEY` | Payment API key (overridden by D1 config) |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile CAPTCHA |
| `PEXELS_API_KEY` | Stock photo integration |
| `CF_API_TOKEN` | Cloudflare API (for deployments) |
| `CF_ACCOUNT_ID` | Cloudflare account ID |
| `OPENAI_API_KEY` | OpenAI API key for the admin AI Mockup Wizard (`gpt-image-1`) |
| `PLATFORM_FEE_PERCENT` | Platform fee percentage |
| `DEFAULT_CURRENCY` | Default currency (ZAR) |
| `API_BASE_URL` | API domain |
| `SITE_BASE_URL` | Frontend domain |

## Key Files to Know

| Purpose | File |
|---------|------|
| API entry + middleware chain | `apps/api/src/index.ts` |
| Auth middleware + cookies | `apps/api/src/auth.ts`, `apps/api/src/cookies.ts` |
| Security (bot protection, rate limiting) | `apps/api/src/security.ts` |
| Database + auto-migrate | `apps/api/src/db.ts`, `apps/api/src/auto-migrate.ts` |
| Edge caching | `apps/api/src/cache.ts`, `apps/api/src/kv-cache.ts` |
| Payment + refunds | `apps/api/src/ozow.ts`, `apps/api/src/payment-webhooks.ts` |
| Orders + refund requests | `apps/api/src/orders.ts`, `apps/api/src/admin-orders.ts` |
| Withdrawals + KYC | `apps/api/src/payouts.ts` |
| Partner system | `apps/api/src/partner-api.ts`, `apps/api/src/partner-auth.ts`, `apps/api/src/partner-admin.ts` |
| Print file system | `apps/api/src/print-export.ts`, `apps/api/src/admin/print-routes.ts` |
| Analytics + pro features | `apps/api/src/analytics.ts`, `apps/api/src/campaigns.ts` |
| Scheduled worker | `apps/api/src/scheduled.ts` |
| Sandbox demo | `apps/api/src/admin/sandbox.ts`, `apps/api/src/sandbox-helpers.ts` |
| Frontend routes | `apps/web/src/App.tsx` |
| Auth context | `apps/web/src/context/AuthContext.tsx` |
| Dashboard state | `apps/web/src/context/DashboardContext.tsx` |
| API client | `apps/web/src/lib/apiClient.ts` |
| Design editor | `packages/design-tool/src/DesignToolV2.tsx` |
| Canvas engine | `packages/design-tool/src/engine/CanvasEngine.ts` |
| Bundle compositor | `packages/design-tool/src/engine/BundleCompositor.ts` |
| Fraud detection | `apps/api/src/fraud-detection.ts` |
| Web push | `apps/api/src/push.ts`, `apps/web/src/hooks/usePushSubscription.ts` |
| Supplier marketplace | `apps/api/src/marketplace.ts`, `apps/web/src/components/SupplierPicker.tsx` |
| Google Shopping feed | `apps/api/src/google-shopping.ts` |
| Onboarding wizard | `apps/web/src/pages/dashboard/onboarding/OnboardingWizard.tsx` |
| Data deletion (POPIA/GDPR) | `apps/api/src/auth-routes/data-deletion.ts` |
| CSRF protection | `apps/api/src/csrf.ts` |
| Ozow config (D1-backed) | `apps/api/src/ozow-config-loader.ts`, `apps/api/src/ozow-config-cache.ts` |
| DB schema | `apps/api/migrations/` (67 files) + `apps/api/src/auto-migrate.ts` |
| Money helpers (server) | `apps/api/src/money.ts` |
| Admin AI Mockup Wizard | `apps/api/src/admin/ai-mockups.ts`, `apps/api/src/admin/openai-image.ts`, `apps/api/src/admin/garment-prompts.ts`, `apps/web/src/pages/admin/AdminAiMockupWizardPage.tsx` |
| Image perf helpers (client) | `apps/web/src/lib/thumbhash.ts`, `apps/web/src/lib/presetVariants.ts`, `apps/web/src/lib/ogImage.ts` |

## CI/CD Pipeline

GitHub Actions CI (`.github/workflows/ci.yml`) runs on push/PR to `main` and `develop`:

1. **lint-typecheck**: TypeScript strict checks for API and Web (`tsc --noEmit`)
2. **test**: Vitest for API, Web, and Design Tool (`vitest run --reporter=verbose`)
3. **build**: Builds Web app + API type check (depends on jobs 1 & 2 passing)

All jobs use Node 20 on `ubuntu-latest` with npm caching.

## Production

- **Web**: `www.zomieks.com` → Cloudflare Pages
- **API**: `api.zomieks.com` → Cloudflare Workers (smart placement — runs near D1)

## Working with This Codebase

### Must-follow rules

1. **Always typecheck** before considering work complete — CI enforces strict TypeScript
2. **Run relevant tests** after changes — Vitest for unit, Playwright for E2E
3. **Migrations are incremental** — never modify existing migration files; add new ones (next available: 0067). `auto-migrate.ts` handles schema self-healing and rebuilds all money columns as INTEGER cents on startup
4. **All pages must be lazy-loaded** — use `lazyRetry()` and add to `App.tsx`
5. **Cookie-based auth** — all API calls use `credentials: "include"`, never localStorage tokens
6. **API routes are registered in `index.ts`** — import the router and `app.route("/", yourRouter)` following existing patterns

### Key conventions

7. **The design tool has no external canvas dependencies** — understand `CanvasEngine.ts` before modifying rendering
8. **Partner portal is separate** — partner auth uses `PartnerAuthContext`, not main `AuthContext`
9. **Sandbox overrides** — analytics/finances/daily endpoints check `getSandboxOverrides()` for demo data
10. **Print file system** — R2 storage with partner webhook delivery; placement specs from safezone data
11. **Ozow config from D1** — payment credentials are loaded from `sys_settings` table on startup; admin panel is the single source of truth (overrides wrangler secrets)
12. **Vite proxy** — dev server proxies `/api` requests to `http://127.0.0.1:8787`; CORS is configured for localhost, Codespaces, Gitpod, and production domains
13. **Chunk splitting** — vendor-react, vendor-charts, and vendor-motion are manually chunked; keep large dependencies in their own chunks
14. **Bot protection** — the API blocks known AI scrapers and uses a honeypot trap; public-facing routes (stores, auth, products, checkout) are exempt from bot checks
15. **Money is cents** — treat all money values inside the API and DB as integer cents. Convert to/from rand only at request parsing (inbound) and JSON serialization (outbound) using `src/money.ts`. Never multiply/divide rand floats for arithmetic; do math in cents
16. **AI is admin-only** — the only AI path in the codebase is the admin garment-template wizard (`src/admin/ai-mockups.ts` + `gpt-image-1`). The old seller-facing AI generation was retired in migration 0062; don't re-add it to seller flows
