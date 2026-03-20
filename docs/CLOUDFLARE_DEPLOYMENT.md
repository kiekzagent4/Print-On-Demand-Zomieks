# ZomieksPOD — Cloudflare Deployment Guide

> **Audience:** AI agents and developers deploying ZomieksPOD to Cloudflare.
> This guide covers every step from authentication to production deployment.

---

## Architecture Overview

```
┌──────────────────┐     ┌──────────────────────────────────┐
│  Cloudflare Pages │     │  Cloudflare Workers               │
│  (Static SPA)     │────▶│  (Hono API)                       │
│                    │     │                                    │
│  Project:          │     │  Worker:  zomieks-api              │
│  zomieks-pod       │     │  Bindings: D1, R2, KV             │
│                    │     │                                    │
│  Custom domain:    │     │  URL:                              │
│  www.zomieks.com   │     │  zomieks-api.example.workers.dev│
└──────────────────┘     └──────────────────────────────────┘
```

| Component         | Service           | Identifier / URL                                |
|-------------------|-------------------|-------------------------------------------------|
| Frontend (SPA)    | Cloudflare Pages  | Project: `zomieks-pod` → `https://www.zomieks.com` |
| API               | Cloudflare Workers| Worker: `zomieks-api` → `https://zomieks-api.example.workers.dev` |
| Database          | Cloudflare D1     | `zomieks-pod` (ID: `2da020e9-3899-4315-8300-856ce479acee`) |
| Object Storage    | Cloudflare R2     | Bucket: `zomieks-pod-assets`                     |
| Cache             | Cloudflare KV     | Namespace ID: `922f0fbf6a704298b20fe5ccb9cbc880` |

---

## Prerequisites

- Node.js 18+
- `wrangler` CLI (bundled in `devDependencies`, use via `npx wrangler`)
- Cloudflare account credentials (API key + email)

---

## Authentication

All `wrangler` commands require authentication. Set these environment variables:

```bash
export CLOUDFLARE_API_KEY=<global-api-key>
export CLOUDFLARE_EMAIL=<account-email>
```

These are read automatically by `wrangler`. **Never commit credentials to the repository.**

Alternatively, for interactive use: `npx wrangler login` (opens browser OAuth flow).

---

## Step 1: Deploy the API (Cloudflare Workers)

### 1a. Install dependencies

```bash
cd apps/api
npm install
```

### 1b. Apply database migrations (remote)

If there are new migrations to apply:

```bash
npx wrangler d1 migrations apply zomieks-pod --remote
```

### 1c. Set secrets (one-time setup)

Secrets are stored encrypted in Cloudflare. Run each once per environment:

```bash
npx wrangler secret put JWT_SECRET
npx wrangler secret put OZOW_SITE_CODE
npx wrangler secret put OZOW_PRIVATE_KEY
npx wrangler secret put OZOW_API_KEY
npx wrangler secret put OZOW_CALLBACK_SECRET
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put TURNSTILE_SECRET_KEY
```

Each command prompts for the value interactively. For non-interactive (CI/agent) use:

```bash
echo "my-secret-value" | npx wrangler secret put JWT_SECRET
```

### 1d. Deploy the worker

```bash
cd apps/api
npx wrangler deploy
```

Expected output:
```
Uploaded zomieks-api (X.XX sec)
Deployed zomieks-api triggers (X.XX sec)
  https://zomieks-api.example.workers.dev
  schedule: 0 2 * * *
```

### 1e. Verify API health

```bash
curl https://zomieks-api.example.workers.dev/health
```

Expected: `{"status":"ok","timestamp":"..."}` with HTTP 200.

---

## Step 2: Deploy the Frontend (Cloudflare Pages)

### 2a. Build the SPA

The API URL must be set at **build time** via environment variable:

```bash
cd apps/web
VITE_API_BASE_URL=https://zomieks-api.example.workers.dev npx vite build
```

This creates the `dist/` directory with the production bundle.

**Critical:** The `VITE_API_BASE_URL` is baked into the JavaScript bundle at build time. If you use the wrong URL, the frontend will fail to reach the API. The correct URL for this project is:

```
https://zomieks-api.example.workers.dev
```

> **Common mistake:** Using `https://zomieks-api.workers.dev` (without the account subdomain). This is WRONG and will cause "Unable to reach the server" errors.

### 2b. Deploy to Cloudflare Pages

```bash
npx wrangler pages deploy dist --project-name=zomieks-pod --branch=main --commit-dirty=true
```

Expected output:
```
✨ Deployment complete! Take a peek over at https://<hash>.zomieks-pod.pages.dev
```

The custom domain `www.zomieks.com` automatically serves the latest `main` branch deployment.

### 2c. Purge Cloudflare Cache (if needed)

If the custom domain (`www.zomieks.com`) serves stale content after deployment:

```bash
curl -s -X POST "https://api.cloudflare.com/client/v4/zones/<zone-id>/purge_cache" \
  -H "X-Auth-Email: $CLOUDFLARE_EMAIL" \
  -H "X-Auth-Key: $CLOUDFLARE_API_KEY" \
  -H "Content-Type: application/json" \
  --data '{"purge_everything":true}'
```

Zone ID for `zomieks.com`: `d584541834b4fc184ce70a6d5581145a`

---

## Full Deployment Script (Copy-Paste)

Deploy both API and frontend in one go:

```bash
#!/usr/bin/env bash
set -euo pipefail

# --- Configuration ---
API_URL="https://zomieks-api.example.workers.dev"
PAGES_PROJECT="zomieks-pod"
ZONE_ID="d584541834b4fc184ce70a6d5581145a"

# --- Ensure auth is set ---
: "${CLOUDFLARE_API_KEY:?Set CLOUDFLARE_API_KEY}"
: "${CLOUDFLARE_EMAIL:?Set CLOUDFLARE_EMAIL}"

# --- Step 1: Deploy API ---
echo "==> Deploying API worker..."
cd apps/api
npx wrangler deploy
echo "==> API deployed."

# --- Step 2: Build + Deploy Frontend ---
echo "==> Building frontend..."
cd ../web
VITE_API_BASE_URL="$API_URL" npx vite build
echo "==> Deploying to Cloudflare Pages..."
npx wrangler pages deploy dist --project-name="$PAGES_PROJECT" --branch=main --commit-dirty=true
echo "==> Frontend deployed."

# --- Step 3: Purge cache ---
echo "==> Purging Cloudflare cache..."
curl -s -X POST "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/purge_cache" \
  -H "X-Auth-Email: $CLOUDFLARE_EMAIL" \
  -H "X-Auth-Key: $CLOUDFLARE_API_KEY" \
  -H "Content-Type: application/json" \
  --data '{"purge_everything":true}' | python3 -c "import sys,json; print('Cache purged:', json.load(sys.stdin).get('success', False))"

echo "==> Deployment complete!"
echo "    API:  $API_URL/health"
echo "    Web:  https://www.zomieks.com"
```

---

## Troubleshooting

### "Unable to reach the server" on login page

**Cause:** Frontend was built with the wrong `VITE_API_BASE_URL`.

**Fix:** Rebuild with the correct URL:
```bash
VITE_API_BASE_URL=https://zomieks-api.example.workers.dev npx vite build
```
Then redeploy the frontend and purge cache.

**How to verify:** Open browser DevTools > Network tab. The login request should go to `https://zomieks-api.example.workers.dev/admin/auth/login`. If it goes to a different host, the build URL is wrong.

### API returns 500 errors

**Cause:** Missing secrets or D1 migrations not applied.

**Fix:**
1. Check worker logs: `npx wrangler tail` (streams live logs)
2. Ensure all secrets are set (see Step 1c)
3. Apply pending migrations: `npx wrangler d1 migrations apply zomieks-pod --remote`

### Stale content after deploy

**Cause:** Cloudflare edge cache serving old files.

**Fix:** Purge cache (see Step 2c). Also ask users to hard-refresh (`Ctrl+Shift+R`).

### CORS errors in browser console

**Cause:** The API has CORS middleware that allows `https://www.zomieks.com` and `https://zomieks-pod.pages.dev`. If testing from a different origin, CORS will block.

**Fix:** For local dev, run `npm run dev` in both `apps/api` and `apps/web` — the Vite dev server proxies API requests.

### D1 migration errors

```bash
# List applied migrations
npx wrangler d1 migrations list zomieks-pod --remote

# Apply pending ones
npx wrangler d1 migrations apply zomieks-pod --remote
```

---

## Environment Reference

### wrangler.toml (apps/api/wrangler.toml)

| Variable               | Value                                        |
|------------------------|----------------------------------------------|
| `PLATFORM_FEE_PERCENT` | `15`                                         |
| `DEFAULT_CURRENCY`     | `ZAR`                                        |
| `WITHDRAWAL_MIN_ZAR`   | `100`                                        |
| `OZOW_IS_TEST`         | `false` (production)                         |
| `API_BASE_URL`         | `https://zomieks-api.example.workers.dev` |
| `SITE_BASE_URL`        | `https://www.zomieks.com`                      |

### Frontend build env (set at build time)

| Variable               | Value                                        |
|------------------------|----------------------------------------------|
| `VITE_API_BASE_URL`   | `https://zomieks-api.example.workers.dev` |

### Cloudflare Resource IDs

| Resource     | Identifier                                |
|--------------|-------------------------------------------|
| Account ID   | `1842cd01813277b018d4172a14a00f17`        |
| Zone ID      | `d584541834b4fc184ce70a6d5581145a`        |
| D1 Database  | `2da020e9-3899-4315-8300-856ce479acee`    |
| KV Namespace | `922f0fbf6a704298b20fe5ccb9cbc880`        |
| R2 Bucket    | `zomieks-pod-assets`                      |
| Pages Project| `zomieks-pod`                             |
| Worker Name  | `zomieks-api`                             |

---

## Order of Operations (Quick Reference)

1. Set `CLOUDFLARE_API_KEY` and `CLOUDFLARE_EMAIL` env vars
2. `cd apps/api && npx wrangler deploy` — deploy API
3. `cd apps/web && VITE_API_BASE_URL=https://zomieks-api.example.workers.dev npx vite build` — build frontend
4. `npx wrangler pages deploy dist --project-name=zomieks-pod --branch=main --commit-dirty=true` — deploy frontend
5. Purge Cloudflare cache if needed
6. Verify: `curl <API_URL>/health` and visit `https://www.zomieks.com`

---

## Notes for AI Agents

- **Always deploy API before frontend** — the frontend build bakes in the API URL, and the API must be live for the frontend to work.
- **Never use `https://zomieks-api.workers.dev`** — the correct URL includes the account subdomain: `https://zomieks-api.example.workers.dev`.
- **The `--commit-dirty=true` flag** is needed for `wrangler pages deploy` when the working directory has uncommitted changes (common in agent environments).
- **Cache purging** is recommended after every frontend deployment to avoid stale bundle issues on the custom domain.
- **Secrets cannot be read back** — they can only be set. If you need to verify a secret exists, check worker logs for auth errors rather than trying to read the secret.
- **D1 migrations are append-only** — never modify existing migration files; always create new ones.
- **`wrangler tail`** is your best friend for debugging production issues — it streams real-time logs from the deployed worker.
