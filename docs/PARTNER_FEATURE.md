# Printing Partner Feature — Hidden (Reactivation Guide)

**Status**: Hidden from frontend UI  
**Date hidden**: 2026-04-11  
**Reason**: Feature parked for later launch — all code preserved, only UI entry points commented out  
**Backend**: Fully intact (API routes, database tables, webhooks all still functional)

---

## What the Partner Feature Does

The printing partner system allows third-party printing companies to:

1. **Register & onboard** — `/partner/register` creates an account, `/partner/contract` signs the service agreement
2. **Receive orders** — platform assigns orders to partners based on product type, location, capacity
3. **Manage fulfillment** — partners view orders, update shipping status, upload tracking numbers
4. **Track finances** — view earnings, request withdrawals (KYC-gated), see cost breakdowns
5. **Set pricing** — per-product pricing with platform markup on top
6. **Analytics** — order volumes, turnaround times, revenue trends

### User-Facing Pages (12 pages)

| Page | Path | File |
|------|------|------|
| Partner Login | `/partner/login` | `pages/PartnerLoginPage.tsx` |
| Partner Register | `/partner/register` | `pages/PartnerRegisterPage.tsx` |
| Contract Signing | `/partner/contract` | `pages/partner/PartnerContractPage.tsx` |
| Dashboard | `/partner/dashboard` | `pages/partner/PartnerDashboardPage.tsx` |
| Orders | `/partner/dashboard/orders` | `pages/partner/PartnerOrdersPage.tsx` |
| Order Detail | `/partner/dashboard/orders/:id` | `pages/partner/PartnerOrderDetailPage.tsx` |
| Shipping | `/partner/dashboard/shipping` | `pages/partner/PartnerShippingPage.tsx` |
| Finances | `/partner/dashboard/finances` | `pages/partner/PartnerFinancesPage.tsx` |
| Analytics | `/partner/dashboard/analytics` | `pages/partner/PartnerAnalyticsPage.tsx` |
| Settings | `/partner/dashboard/settings` | `pages/partner/PartnerSettingsPage.tsx` |
| Profile | `/partner/dashboard/profile` | `pages/partner/PartnerProfilePage.tsx` |
| Templates | `/partner/dashboard/templates` | `pages/partner/PartnerTemplatesPage.tsx` |
| Template Editor | `/partner/dashboard/templates/:id/edit` | `pages/partner/PartnerTemplateEditorPage.tsx` |
| Subscription | `/partner/dashboard/subscription` | `pages/partner/PartnerSubscriptionPage.tsx` |

### Admin Pages (3 pages)

| Page | Path | File |
|------|------|------|
| Partner Management | `/admin/partners` | `pages/admin/AdminPartnersPage.tsx` |
| Partner Analytics | `/admin/partner-analytics` | `pages/admin/AdminPartnerAnalyticsPage.tsx` |
| Partner Withdrawals | `/admin/partner-withdrawals` | `pages/admin/AdminPartnerWithdrawalsPage.tsx` |

### Supporting Infrastructure

| Component | File | Purpose |
|-----------|------|---------|
| PartnerAuthContext | `context/PartnerAuthContext.tsx` | Separate auth state for partner portal |
| PartnerProtectedRoute | `components/PartnerProtectedRoute.tsx` | Route guard for partner pages |
| PartnerDashboardLayout | `layouts/PartnerDashboardLayout.tsx` | Sidebar + header shell for partner portal |
| PrintPartnerSection | `pages/landing/PrintPartnerSection.tsx` | Landing page CTA section |
| SupplierPicker | `components/SupplierPicker.tsx` | Partner template selector in admin |

### Backend (API — untouched, still active)

| File | Purpose |
|------|---------|
| `apps/api/src/partner-api.ts` | Partner-facing endpoints (orders, shipping, finances) |
| `apps/api/src/partner-auth.ts` | Partner login, contract signing, price management |
| `apps/api/src/partner-admin.ts` | Admin partner ops, markup, margin, pricing sync |
| `apps/api/src/fulfillment.ts` | Order fulfillment + print job creation |
| `apps/api/src/print-export.ts` | Print file service (R2 storage, partner delivery) |

### Database Tables (preserved in migrations)

- `printing_partners` — partner accounts
- `partner_contracts` — signed agreements
- `partner_product_prices` — per-product pricing
- `print_jobs` — fulfillment jobs assigned to partners
- `partner_withdrawals` — withdrawal requests

---

## How to Reactivate

All code is preserved — nothing was deleted. Every hidden line is marked with `[PARTNER FEATURE HIDDEN]` for easy searching.

### Step 1: Uncomment imports in `App.tsx`

Search for `[PARTNER FEATURE HIDDEN]` and uncomment:
- Partner page lazy imports (lines ~91-117)
- `PartnerAuthProvider`, `PartnerDashboardLayout`, `PartnerProtectedRoute` imports (lines ~11-14)
- Partner route block (lines ~176-195)
- Admin partner routes (lines ~238-244)

### Step 2: Uncomment landing page section

- `apps/web/src/pages/LandingPage.tsx` — uncomment `PrintPartnerSection` import and `<PrintPartnerSection />` render
- `apps/web/src/pages/landing/NavbarSection.tsx` — uncomment `{ label: "Partners", href: "#print-partners" }` in both desktop and mobile nav arrays

### Step 3: Uncomment admin sidebar nav items

- `apps/web/src/layouts/DashboardLayout.tsx` — uncomment:
  - `{ to: "/admin/partners", ... }` nav item
  - `{ to: "/admin/partner-analytics", ... }` nav item
  - `{ to: "/admin/partner-withdrawals", ... }` nav item
  - Page meta entries for partner analytics and withdrawals
  - `"Print Partners"` breadcrumb link

### Step 4: Uncomment admin dashboard metrics

- `apps/web/src/pages/admin/AdminDashboardPage.tsx` — uncomment "Partner Costs" metric card and restore `- Number(summary.total_partner_costs ?? 0)` to Net Profit calculation
- `apps/web/src/pages/admin/AdminFinancesPage.tsx` — uncomment "Partner Printing Costs" card and the entire "Partner Cost & Margin Tracking" section

### Quick Search

Run this to find all hidden locations:
```bash
grep -rn "PARTNER FEATURE HIDDEN" apps/web/src/
```

### Verification After Reactivation

1. `npm run typecheck` — should pass with no new errors
2. Visit `/partner/login` — partner login form should render
3. Visit `/partner/register` — partner registration form should render
4. Admin sidebar should show "Print Partners", "Partner Analytics", "Partner Withdrawals"
5. Landing page should show the "Print Partners" section between Pricing and FAQ
6. Admin dashboard should show "Partner Costs" metric
