# ZomieksPOD

South Africa's print-on-demand platform. Design custom t-shirts, build your online store, and sell — we handle printing, packing, and shipping.

## Quick Start

### Prerequisites
- Node.js 18+
- Wrangler CLI (`npm install -g wrangler`)

### Setup

```bash
# Install dependencies
npm install

# Start the API (Cloudflare Workers dev server)
cd apps/api
npm run dev          # runs on http://localhost:8787

# In another terminal, start the web app
cd apps/web
npm run dev          # runs on http://localhost:5173
```

### Database Setup

```bash
cd apps/api
npm run db:migrate   # Apply D1 migrations
npm run db:seed      # Seed development data
```

---

## Architecture

```
ZomieksPOD/
├── apps/
│   ├── api/         # Cloudflare Workers API (Hono framework)
│   │   ├── src/     # TypeScript source
│   │   └── migrations/ # D1 SQL migrations (30 files)
│   └── web/         # React SPA (Vite + TypeScript)
│       └── src/
│           ├── pages/       # 30+ page components
│           ├── components/  # 25+ reusable components
│           ├── hooks/       # 30+ custom hooks
│           ├── context/     # Auth, Cart, Dashboard contexts
│           └── lib/         # Utilities
└── docs/            # Documentation
```

### Tech Stack

| Layer      | Technology                                      |
|------------|--------------------------------------------------|
| Frontend   | React 18, TypeScript, Vite, Framer Motion, Recharts |
| Backend    | Hono on Cloudflare Workers                       |
| Database   | Cloudflare D1 (SQLite)                           |
| Storage    | Cloudflare R2 (design assets, KYC documents)     |
| Cache      | Cloudflare KV                                    |
| Payments   | Ozow (South African instant EFT)                 |
| Email      | Resend API                                       |
| Auth       | JWT (HS256) with refresh tokens                  |

---

## Features

### For Sellers
- Canvas design tool with image upload and text editing
- Product template system (admin-managed base products)
- Full website builder with 10+ themes
- Custom storefront (nav, hero, products, footer)
- Real-time analytics and insights
- Financial dashboard with transaction history
- Withdrawal system with KYC verification
- Free and Pro subscription plans
- Keyboard shortcuts for power users
- Auto-save designs to localStorage

### For Buyers
- Browse seller storefronts
- Product detail with size/color selection
- Multi-item shopping cart
- Secure checkout via Ozow
- Order tracking with email notifications
- Policy pages (terms, privacy, refund, shipping)

### For Admins
- Full order management with batch operations
- KYC document review and approval
- Platform settings (pricing, shipping, VAT)
- Product template management
- Theme marketplace management
- Email and payment configuration
- User and seller oversight
- Financial ledger and audit logs
- Printing partner management

### For Printing Partners
- Dedicated partner portal
- Order queue with status management
- Balance and payment tracking
- Contract signing flow

---

## Documentation

| Document | Description |
|----------|-------------|
| [Backend Documentation](docs/BACKEND.md) | API endpoints, database schema, security, configuration |
| [Frontend Documentation](docs/FRONTEND.md) | Pages, components, state management, routing |
| [Cloudflare Deployment Guide](docs/CLOUDFLARE_DEPLOYMENT.md) | Full deployment guide for agents and developers |
| [User Tutorial](docs/USER_TUTORIAL.md) | Step-by-step guide for all user roles |
| [Product Templates Guide](docs/ADMIN_PRODUCT_TEMPLATES.md) | Admin guide for managing product templates |

---

## Key Endpoints

| Category       | Count | Examples                           |
|----------------|-------|------------------------------------|
| Public         | 14    | `/checkout`, `/stores/:id`, `/track-order` |
| Auth           | 8     | `/auth/login`, `/auth/register`    |
| Seller         | 35+   | `/products`, `/seller/storefront`  |
| Admin          | 30+   | `/admin/orders`, `/admin/settings` |
| Partner        | 7     | `/partner/orders`, `/partner/balance` |

See [BACKEND.md](docs/BACKEND.md) for the complete API reference.

---

## Security

- PBKDF2-SHA256 password hashing (100K iterations)
- JWT access + refresh token authentication
- Tiered rate limiting per endpoint category
- Content Security Policy with per-request nonces
- HSTS, X-Frame-Options, XSS protection headers
- Cloudflare Turnstile bot protection
- Input sanitization and validation
- Audit logging for admin actions
- Webhook signature verification (Ozow)
- Idempotent webhook processing

---

## Deployment

See the full deployment guide: **[Cloudflare Deployment Guide](docs/CLOUDFLARE_DEPLOYMENT.md)**

### API (Cloudflare Workers)
```bash
cd apps/api
npx wrangler deploy                        # Deploy to https://zomieks-api.example.workers.dev
```

### Web (Cloudflare Pages)
```bash
cd apps/web
VITE_API_BASE_URL=https://zomieks-api.example.workers.dev npx vite build
npx wrangler pages deploy dist --project-name=zomieks-pod --branch=main --commit-dirty=true
```

### Production URLs
| Service  | URL                                              |
|----------|--------------------------------------------------|
| Website  | `https://www.zomieks.com` (custom domain)        |
| API      | `https://zomieks-api.example.workers.dev`     |
| Pages    | `https://zomieks-pod.pages.dev` (Cloudflare CDN) |

---

## Scripts

### API (`apps/api`)
| Script         | Command                          |
|----------------|----------------------------------|
| `npm run dev`  | Start dev server (port 8787)     |
| `npm run build` | Dry-run deploy                  |
| `npm run typecheck` | TypeScript type checking    |
| `npm run db:migrate` | Apply D1 migrations        |
| `npm run db:seed` | Seed development data         |

### Web (`apps/web`)
| Script         | Command                          |
|----------------|----------------------------------|
| `npm run dev`  | Start dev server (port 5173)     |
| `npm run build` | Production build               |
| `npm run typecheck` | TypeScript type checking    |

---

## License

Private — All rights reserved.
