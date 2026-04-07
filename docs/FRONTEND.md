# ZomieksPOD — Frontend Documentation

## Overview

React 18 SPA built with Vite, TypeScript, Framer Motion, and Recharts. Provides seller dashboard, admin panel, public storefronts, buyer checkout, and printing partner portal.

**Build:** Vite · **Framework:** React 18 + React Router v6 · **Language:** TypeScript · **Animation:** Framer Motion · **Charts:** Recharts · **Design:** @zomieks/design-tool

---

## Project Structure

```
apps/web/src/
├── App.tsx                     # Routes (all lazy-loaded)
├── main.tsx                    # Entry point
├── context/
│   ├── AuthContext.tsx          # Cookie-based auth + Google Sign-In
│   ├── CartContext.tsx          # Shopping cart (localStorage)
│   ├── DashboardContext.tsx     # Dashboard ViewModel provider
│   └── PartnerAuthContext.tsx   # Partner JWT auth (localStorage)
├── hooks/ (54 files)
│   ├── useDashboardViewModel.ts   # Main state machine
│   ├── useDashboardData.ts        # Data fetching (7 parallel endpoints)
│   ├── dashboardBootstrap.fetchers.ts # Bootstrap data loaders
│   ├── dashboardFetchers.ts       # API fetch helpers
│   └── ...                        # 50+ hooks with co-located .types.ts files
├── components/ (34 files)
│   ├── EditableValue.tsx          # Double-click edit for sandbox mode
│   ├── SandboxChartEditor.tsx     # Chart data point editor for sandbox
│   ├── GoogleSignInButton.tsx     # Google FedCM sign-in button
│   ├── admin/                     # Admin components (wizards, uploaders, previews)
│   │   ├── ProductCreationWizard.tsx  # 5-step AI product creation
│   │   ├── BundleManager.tsx          # Mockup bundle management
│   │   └── BundlePreview.tsx          # Live composite preview
│   └── ...                        # StorefrontShell, CartDrawer, ErrorBoundary, etc.
├── pages/ (112 files)
│   ├── admin/ (23 pages)          # Admin panel
│   │   ├── AdminOrdersPage.tsx        # Orders + print + AI purchases + refund requests
│   │   ├── AdminPartnersPage.tsx      # Partners + markup + margin overview
│   │   ├── AdminWithdrawalsPage.tsx   # Withdrawals with KYC gate + bank details
│   │   ├── AdminFinancesPage.tsx      # Revenue + margins + cost analysis
│   │   ├── AdminSandboxPage.tsx       # Sandbox demo (stories, seed, preview)
│   │   ├── AdminProductTemplatesPage.tsx # POD products + safezone + bundles
│   │   └── ...                        # KYC, settings, ledger, analytics, etc.
│   ├── dashboard/                 # Seller dashboard pages
│   │   ├── OverviewPage.tsx           # KPIs + charts + sandbox live visitors
│   │   ├── AnalyticsPage.tsx          # Pro analytics (6 features) + ROI calculator
│   │   ├── FinancesPage.tsx           # Balance + withdrawal history + bank details
│   │   ├── DesignPage.tsx             # Canvas design tool integration
│   │   ├── competitions/              # Design competition pages
│   │   └── website-builder/           # Storefront builder with panels
│   ├── public/ (10+ pages)        # Public-facing pages
│   │   ├── PublicStorefrontPage.tsx    # Seller's live store (10+ themes)
│   │   ├── ProductDetailPage.tsx      # PDP with color mockups
│   │   ├── RefundRequestPage.tsx      # Buyer refund form (phone + bank required)
│   │   ├── TrackOrderPage.tsx         # Order tracking + refund status
│   │   ├── CheckoutPage.tsx           # Multi-item checkout with Ozow
│   │   └── CheckoutReturnPage.tsx     # Payment return handler
│   ├── partner/ (8 pages)         # Printing partner portal
│   │   ├── PartnerDashboardPage.tsx   # Overview + quick actions
│   │   ├── PartnerOrdersPage.tsx      # Orders with bulk accept + earnings
│   │   ├── PartnerOrderDetailPage.tsx # Print files + shipping + financials
│   │   ├── PartnerFinancesPage.tsx    # Balance + earnings table + withdrawals
│   │   ├── PartnerContractPage.tsx    # NDA + terms + pricing (locked on sign)
│   │   └── ...                        # analytics, shipping, settings
│   └── landing/                   # Marketing pages
├── lib/
│   ├── api.ts                     # Global fetch with credentials:include
│   └── ...                        # validation, theme, utilities
└── styles/                        # CSS (base, buttons, pages)
```

---

## Routing (50+ routes)

### Public
`/` · `/store/:slug` · `/store/:slug/product/:id` · `/checkout` · `/checkout/return` · `/track-order` · `/refund` · `/policies/:type`

### Auth
`/login` · `/register` · `/forgot-password` · `/reset-password` · `/admin/login` · `/partner/login`

### Seller Dashboard — protected: seller/admin
`/dashboard` · `/dashboard/products` · `/dashboard/products/design` · `/dashboard/analytics` · `/dashboard/finances` · `/dashboard/website-builder` · `/dashboard/design-hub` · `/dashboard/competitions` · `/dashboard/my-plans` · `/dashboard/settings` · `/dashboard/verification`

### Admin — protected: admin
`/admin` · `/admin/orders` · `/admin/templates` · `/admin/kyc` · `/admin/sellers` · `/admin/partners` · `/admin/partner-analytics` · `/admin/finances` · `/admin/analytics` · `/admin/ledger` · `/admin/withdrawals` · `/admin/partner-withdrawals` · `/admin/policies` · `/admin/settings` · `/admin/settings/email` · `/admin/settings/ozow` · `/admin/themes` · `/admin/ai` · `/admin/users` · `/admin/competitions` · `/admin/design-hub` · `/admin/sandbox`

### Partner — protected: partner
`/partner/contract` · `/partner/dashboard` · `/partner/dashboard/orders` · `/partner/dashboard/orders/:id` · `/partner/dashboard/shipping` · `/partner/dashboard/finances` · `/partner/dashboard/analytics` · `/partner/dashboard/settings`

---

## State Management

### AuthContext (cookie-based)
- `user`, `loading`, `login()`, `register()`, `adminLogin()`, `logout()`
- `setUserDirectly()` for Google Sign-In
- Auto-hydrates from `/auth/me` on mount (cookie auth)
- All fetches use `credentials: "include"`

### CartContext (localStorage)
- `items`, `subtotal`, `addItem()`, `removeItem()`, `clearCart()`
- `savePendingCheckout()` / `restoreItems()` for payment flow

### DashboardContext (ViewModel pattern)
- Products, storefront, subscription, analytics, notifications
- Bootstrap: 7 parallel endpoint fetches on mount
- Sandbox-aware: analytics overrides from `sandbox_overrides` table

### PartnerAuthContext (localStorage JWT)
- `partnerToken`, `getHeaders()`, `login()`, `logout()`
- Separate from main auth — partner portal is isolated

---

## Key Features

### Pro Analytics (AnalyticsPage)
- ROI Calculator with product picker (imports base price + markup)
- Profit Margin Calculator with product selector
- Revenue Forecast (30/60/90 day projections)
- Customer Insights (repeat buyers, top cities, top buyers)
- Conversion Funnel (views → products → checkout → orders with drop-off %)
- Product Scorecard (A/B/C/D grades per product)
- Peak Hours Heatmap (7x24 grid)
- AI Growth Advisor with tips

### Admin Orders (AdminOrdersPage)
- 4 tabs: All Orders, Print Queue, AI Purchases, Refund Requests
- Order detail modal with status CRUD, tracking, partner assignment, print files
- Refund request management: approve/reject with full refund processing
- Batch status updates, zip download, print preview

### Partner System (8 pages)
- Contract-first onboarding with per-product pricing
- Order management with bulk accept, shipping, print files
- Per-order financial breakdown (print cost + shipping reimbursement)
- Withdrawal requests with earnings table

### Sandbox Demo (AdminSandboxPage)
- 3 story-based scenarios: Week 1, Month 1 Growth, Established Store
- One-click data generation with realistic growth curves
- Sales simulator slider + quick presets
- Live preview (KPI cards + revenue chart)
- Seed products/orders/notifications, reset, export/import config
- Store age control, mobile preview, quick switch dropdown
- Impersonate via cookie-based auth

---

## Deployment

**Live URL:** `https://www.zomieks.com`

```bash
cd apps/web
npm run build
npx wrangler pages deploy dist --project-name=zomieks-pod
```

API calls use `/api` proxy in dev (Vite → localhost:8787). In production, cookies handle auth across `www.zomieks.com` and `api.zomieks.com`.
