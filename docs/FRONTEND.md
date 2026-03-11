# ZomieksPOD — Frontend Documentation

## Overview

React 18 SPA built with Vite, TypeScript, Framer Motion, and Recharts. Provides seller dashboard, admin panel, public storefronts, and buyer checkout.

**Build:** Vite · **Framework:** React 18 + React Router v6 · **Language:** TypeScript · **Animation:** Framer Motion · **Charts:** Recharts · **Design:** @zomieks/design-tool

---

## Project Structure

```
apps/web/src/
├── App.tsx                     # Routes (all lazy-loaded)
├── main.tsx                    # Entry point
├── types.ts                    # Shared types
├── context/
│   ├── AuthContext.tsx          # Auth state + JWT management
│   ├── CartContext.tsx          # Shopping cart (localStorage)
│   └── DashboardContext.tsx     # Dashboard ViewModel provider
├── hooks/ (30+ files)
│   ├── useDashboardViewModel.ts   # Main state machine
│   ├── useDashboardData.ts        # Data fetching
│   ├── useCommerceActions.ts      # Cart/checkout
│   ├── useProductActions.ts       # Product CRUD
│   ├── useSellerActions.ts        # Profile actions
│   ├── useStorefrontActions.ts    # Store settings
│   ├── useKeyboardShortcuts.ts    # Global shortcuts
│   ├── useDesignExport.ts         # Design export handler
│   └── useRealtimeEvents.ts       # SSE notifications
├── components/ (25+ files)
│   ├── StorefrontShell.tsx        # Public store wrapper
│   ├── CartDrawer.tsx / CartIcon.tsx
│   ├── ErrorBoundary.tsx / Toast.tsx
│   ├── FormField.tsx / SearchBar.tsx
│   ├── OptimizedImage.tsx / Skeleton.tsx
│   ├── SEOHead.tsx / ShareButtons.tsx
│   ├── NotificationBell.tsx / SubscriptionBanner.tsx
│   ├── ProtectedRoute.tsx
│   └── premium-elements/ (8 components)
├── layouts/
│   ├── DashboardLayout.tsx     # Sidebar + header
│   └── PublicLayout.tsx        # Public wrapper
├── pages/
│   ├── LandingPage.tsx         # Marketing homepage
│   ├── Login/Register/ForgotPassword/ResetPassword
│   ├── AdminLoginPage.tsx / PartnerLoginPage.tsx
│   ├── NotFoundPage.tsx / ErrorPage.tsx
│   ├── dashboard/ (8 pages)    # Seller dashboard
│   ├── admin/ (13 pages)       # Admin panel
│   ├── public/ (6 pages)       # Public pages
│   └── partner/ (2 pages)      # Partner portal
├── lib/
│   ├── api.ts / apiClient.ts   # API configuration
│   ├── validation.ts           # Form validation
│   ├── passwordStrength.ts     # Password scoring
│   └── theme.ts / sw-register.ts
└── styles.css                  # Global CSS
```

---

## Routing (31 routes)

### Public (6)
`/` Landing · `/store/:slug` Storefront · `/store/:slug/product/:id` Product · `/checkout` · `/track-order` · `/policies/:type`

### Auth (6)
`/login` · `/register` · `/forgot-password` · `/reset-password` · `/admin/login` · `/partner/login`

### Seller Dashboard (8) — protected: seller/admin
`/dashboard` Overview · `/dashboard/products` · `/dashboard/products/design` · `/dashboard/storefront` · `/dashboard/analytics` · `/dashboard/finances` · `/dashboard/settings` · `/dashboard/kyc`

### Admin (13) — protected: admin
`/admin` Dashboard · `/admin/products` · `/admin/kyc` · `/admin/orders` · `/admin/policies` · `/admin/settings` · `/admin/settings/email` · `/admin/settings/ozow` · `/admin/templates` · `/admin/themes` · `/admin/users` · `/admin/partners` · `/admin/partner-analytics`

### Partner (2)
`/partner/contract` · `/partner/dashboard`

---

## State Management

### AuthContext
- `user`, `token`, `isAuthenticated`
- `login()`, `register()`, `logout()`
- Auto token refresh on mount

### CartContext (localStorage-persisted)
- `items`, `subtotal`
- `addItem()`, `removeItem()`, `updateQuantity()`, `clearCart()`

### DashboardContext (ViewModel pattern)
- Products, storefront, subscription, analytics, notifications
- All CRUD actions
- Loading/error states per operation

---

## Key Pages

### LandingPage
Animated hero, feature cards, live platform stats from API, pricing comparison, testimonials

### PublicStorefrontPage
10+ themes, custom nav/hero/footer, search, product badges, quick-view, wishlist, mobile menu, announcement bar

### DesignPage
Canvas editor (@zomieks/design-tool), template picker, auto-save (30s), markup calculator, asset upload

### WebsiteBuilderPage
Split-pane editor with live preview, theme selection, hero types (banner/video/slideshow/split/minimal), nav styles, footer customization, announcement bar

### CheckoutPage
Multi-item checkout, form validation, real-time pricing from API, Ozow integration, analytics tracking

### Admin Pages
Order management (batch ops, timeline, notes, refunds), KYC review, platform settings, template CRUD (views/colors/sizes), theme catalog, partner management

---

## Performance

1. Route-based code splitting (React.lazy on all 31 routes)
2. OptimizedImage with lazy loading + blur-up
3. Debounced search inputs
4. Edge caching for static assets
5. Only 6 production dependencies
6. No CSS framework overhead

---

## Development

```bash
cd apps/web
npm install
npm run dev           # http://localhost:5173
npm run typecheck     # TS verification
npm run build         # Production build → dist/
```

## Deployment

**Live URL:** `https://www.zomieks.com` (custom domain on Cloudflare Pages)
**Pages URL:** `https://zomieks-pod.pages.dev`

```bash
cd apps/web

# Build with production API URL
VITE_API_BASE_URL=https://zomieks-api.example.workers.dev npx vite build

# Deploy to Cloudflare Pages
npx wrangler pages deploy dist --project-name=zomieks-pod --branch=main --commit-dirty=true
```

**Important:** The `VITE_API_BASE_URL` env var must be set at build time. The frontend is a static SPA — the API URL is baked into the JS bundle during `vite build`.

After deploying, purge the Cloudflare cache if users report stale content. See [CLOUDFLARE_DEPLOYMENT.md](CLOUDFLARE_DEPLOYMENT.md) for the full guide.
