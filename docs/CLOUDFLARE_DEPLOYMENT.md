# ZomieksPOD — Cloudflare Deployment Guide

> **Audience:** self-hosters and contributors deploying their own instance.
> Everything runs on Cloudflare's free tier — no paid add-ons required for a working install.

---

## Architecture

```
┌────────────────────┐     ┌──────────────────────────────┐
│  Cloudflare Pages  │     │  Cloudflare Workers          │
│  (static SPA)      │────▶│  (Hono API)                  │
│                    │     │                              │
│  Project name:     │     │  Worker name:  zomieks-api   │
│  zomieks-pod       │     │  Bindings: D1, R2, KV        │
│                    │     │                              │
│  Custom domain:    │     │  URL:                        │
│  www.example.com   │     │  api.example.com             │
└────────────────────┘     └──────────────────────────────┘
```

| Component      | Service            | Notes                                                 |
|----------------|--------------------|-------------------------------------------------------|
| Frontend (SPA) | Cloudflare Pages   | Project name is yours — `zomieks-pod` is a suggestion |
| API            | Cloudflare Workers | Worker name: `zomieks-api`                             |
| Database       | Cloudflare D1      | SQLite-compatible; free tier is generous              |
| Object Storage | Cloudflare R2      | S3-compatible; free egress to Workers                 |
| Cache          | Cloudflare KV      | Eventually-consistent KV                              |

---

## Prerequisites

- Node.js 18+
- `wrangler` CLI (bundled in `devDependencies` — use `npx wrangler` to avoid a global install)
- A Cloudflare account

---

## Authentication

Easiest path: browser OAuth.

```bash
npx wrangler login
```

If you prefer a token:

```bash
export CLOUDFLARE_API_TOKEN=<your-token>
```

Create a token at **dash.cloudflare.com → My Profile → API Tokens → Create Token** using the "Edit Cloudflare Workers" template. Grant access to the D1, R2, and KV resources you'll provision below.

> **Never commit credentials.** Tokens that end up in git history should be rotated immediately.

---

## One-time setup (per Cloudflare account)

```bash
# 1. D1 database — copy the returned `database_id` into apps/api/wrangler.toml
npx wrangler d1 create zomieks-pod

# 2. R2 bucket
npx wrangler r2 bucket create zomieks-pod-assets

# 3. KV namespace — copy the returned `id` into apps/api/wrangler.toml
npx wrangler kv namespace create CONFIG_CACHE
```

Open `apps/api/wrangler.toml` and replace the three placeholders:

```toml
account_id = "YOUR_CLOUDFLARE_ACCOUNT_ID"   # dash → right sidebar
database_id = "YOUR_D1_DATABASE_ID"         # from step 1
id = "YOUR_KV_NAMESPACE_ID"                 # from step 3
```

---

## Secrets

Set Worker secrets with `wrangler secret put <NAME>` (interactively prompts for the value):

| Name                    | Purpose                                              | Required? |
|-------------------------|------------------------------------------------------|-----------|
| `JWT_SECRET`            | 32+ byte random string for signing JWTs              | ✅        |
| `SITE_BASE_URL`         | `https://www.<your-domain>`                          | ✅        |
| `API_BASE_URL`          | `https://api.<your-domain>`                          | ✅        |
| `RESEND_API_KEY`        | Email sending — resend.com                           | ✅        |
| `TURNSTILE_SECRET_KEY`  | CAPTCHA backend secret                               | ✅        |
| `OZOW_SITE_CODE`        | Ozow payment site code                               | optional  |
| `OZOW_PRIVATE_KEY`      | Ozow private key                                     | optional  |
| `OZOW_API_KEY`          | Ozow refund API key                                  | optional  |
| `OZOW_CALLBACK_SECRET`  | Extra HMAC secret for Ozow webhooks                  | optional  |
| `OPENAI_API_KEY`        | Admin AI Mockup Wizard (`gpt-image-1`)               | optional  |
| `PEXELS_API_KEY`        | Stock-photo integration                              | optional  |
| `GOOGLE_CLIENT_ID`      | Backend verifies Google ID tokens against this       | optional  |
| `CF_API_TOKEN`          | Worker-initiated R2/KV management                    | optional  |
| `CF_ACCOUNT_ID`         | Paired with `CF_API_TOKEN`                           | optional  |

For local dev, put the same keys in `apps/api/.dev.vars` (**gitignored** — never commit it).

---

## Database migrations

```bash
cd apps/api

# Local (miniflare)
npx wrangler d1 migrations apply zomieks-pod --local

# Remote (production)
npx wrangler d1 migrations apply zomieks-pod --remote
```

`src/auto-migrate.ts` also runs idempotent schema fix-ups on the first request after a deploy, so the remote apply step is belt-and-braces.

---

## Deploy — API Worker

```bash
cd apps/api
npx wrangler deploy
```

Your Worker will be available at `https://zomieks-api.<your-subdomain>.workers.dev`. Map a custom domain under **Workers & Pages → zomieks-api → Settings → Domains & Routes** to get a branded URL.

---

## Deploy — Frontend (Pages)

Build with the production API URL baked in:

```bash
cd apps/web
VITE_API_BASE_URL=https://api.<your-domain> npx vite build
npx wrangler pages deploy dist --project-name=zomieks-pod --branch=main --commit-dirty=true
```

Cloudflare will return a preview URL; add your custom domain via **Pages → zomieks-pod → Custom Domains**.

---

## Verify

```bash
# API health
curl https://api.<your-domain>/health
# → {"ok":true,"service":"zomieks-api","region":"south-africa","currency":"ZAR"}

# Admin login
curl -X POST https://api.<your-domain>/admin/auth/login \
  -H 'Content-Type: application/json' \
  -H 'Origin: https://www.<your-domain>' \
  -d '{"email":"admin@example.com","passphrase":"change-me"}'
```

---

## Common mistakes

- **CORS failures:** the API builds its CORS allow-list from `SITE_BASE_URL`. Double-check the secret matches your Pages URL exactly (scheme + host, no trailing slash).
- **Cookies not persisting across subdomains:** cookies are set `Domain=.your-domain.com` so the API and SPA must share a parent domain. `*.workers.dev` won't work cross-origin with the production SPA — use a custom domain.
- **Wrangler v3 vs v4:** `.dev.vars` has intermittent loading issues on Windows with v3. `npx wrangler@4 dev` is a reliable workaround.
- **Stale Pages cache after deploy:** purge via **Caching → Configuration → Purge Everything** in the Cloudflare dashboard, or ask users to hard-refresh.

---

## Rollback

Cloudflare keeps the last 10 Worker deployments. Roll back from the dashboard:
**Workers & Pages → zomieks-api → Deployments → "..." → Rollback**.
Pages rollbacks work the same way from the Pages deployments list.
