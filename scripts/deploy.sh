#!/usr/bin/env bash
# ZomieksPOD Deployment Script
# Usage: ./scripts/deploy.sh [api|web|secrets|all]
#
# Prerequisites:
#   - npm install (dependencies)
#   - npx wrangler login (authenticate with Cloudflare)
#   - Secrets must be set before first deploy (run: ./scripts/deploy.sh secrets)

set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${GREEN}[deploy]${NC} $1"; }
warn() { echo -e "${YELLOW}[warn]${NC} $1"; }
err()  { echo -e "${RED}[error]${NC} $1" >&2; }

setup_secrets() {
  log "Setting up Cloudflare Worker secrets..."
  log "You will be prompted to enter each secret value securely."
  echo ""

  local secrets=(
    "JWT_SECRET"
    "RESEND_API_KEY"
    "TURNSTILE_SECRET_KEY"
    "CF_API_TOKEN"
    "CF_ACCOUNT_ID"
    "OZOW_SITE_CODE"
    "OZOW_PRIVATE_KEY"
    "OZOW_API_KEY"
    "OZOW_CALLBACK_SECRET"
  )

  cd "$ROOT/apps/api"
  for secret in "${secrets[@]}"; do
    echo ""
    read -rp "Set ${secret}? (y/n/skip): " answer
    if [[ "$answer" == "y" ]]; then
      npx wrangler secret put "$secret"
    else
      warn "Skipped $secret"
    fi
  done

  log "Secrets setup complete!"
}

# Supply your own via environment:
#   PROD_API_URL=https://api.your-domain.com \
#   PROD_WEB_URL=https://www.your-domain.com \
#   ./scripts/deploy.sh all
PROD_API_URL="${PROD_API_URL:-}"
PROD_WEB_URL="${PROD_WEB_URL:-}"

check_wrangler_placeholders() {
  # Fail loudly if wrangler.toml still has the public-clone placeholders.
  # Otherwise `wrangler deploy` fails with a confusing "account not found"
  # or silently targets the wrong account.
  local toml="$ROOT/apps/api/wrangler.toml"
  if grep -qE 'YOUR_(CLOUDFLARE_ACCOUNT_ID|D1_DATABASE_ID|KV_NAMESPACE_ID)' "$toml"; then
    err "apps/api/wrangler.toml still contains YOUR_* placeholders."
    err "Replace account_id, database_id, and the KV namespace id with real values before deploying."
    grep -nE 'YOUR_(CLOUDFLARE_ACCOUNT_ID|D1_DATABASE_ID|KV_NAMESPACE_ID)' "$toml" >&2
    exit 1
  fi
}

deploy_api() {
  log "Deploying API to Cloudflare Workers..."
  check_wrangler_placeholders
  cd "$ROOT/apps/api"

  # Type check first
  log "Running type check..."
  npx tsc --noEmit

  # Deploy
  log "Deploying worker..."
  npx wrangler deploy

  log "API deployed successfully!"
  [[ -n "$PROD_API_URL" ]] && echo "  -> $PROD_API_URL"
}

deploy_web() {
  log "Deploying Web to Cloudflare Pages..."
  cd "$ROOT/apps/web"

  if [[ -z "$PROD_API_URL" ]]; then
    err "PROD_API_URL is not set — the build would bake in the wrong API origin."
    err "export PROD_API_URL=https://api.your-domain.com  # then re-run"
    exit 1
  fi

  # Set production API URL for the build
  export VITE_API_BASE_URL="$PROD_API_URL"

  # Type check
  log "Running type check..."
  npx tsc --noEmit

  # Build
  log "Building production bundle..."
  npx vite build

  # Deploy to Cloudflare Pages
  log "Deploying to Cloudflare Pages..."
  npx wrangler pages deploy dist --project-name=zomieks-pod

  log "Web deployed successfully!"
  [[ -n "$PROD_WEB_URL" ]] && echo "  -> $PROD_WEB_URL"
}

deploy_all() {
  deploy_api
  echo ""
  deploy_web
}

# Run database migrations on production (use with caution)
migrate_db() {
  log "Applying D1 migrations to production..."
  check_wrangler_placeholders
  cd "$ROOT/apps/api"
  warn "This will modify the PRODUCTION database!"
  read -rp "Continue? (yes/no): " confirm
  if [[ "$confirm" == "yes" ]]; then
    npx wrangler d1 migrations apply zomieks-pod --remote
    log "Migrations applied successfully!"
  else
    warn "Migrations cancelled."
  fi
}

case "${1:-help}" in
  api)     deploy_api ;;
  web)     deploy_web ;;
  secrets) setup_secrets ;;
  all)     deploy_all ;;
  migrate) migrate_db ;;
  help|*)
    echo "ZomieksPOD Deploy Script"
    echo ""
    echo "Usage: ./scripts/deploy.sh <command>"
    echo ""
    echo "Commands:"
    echo "  secrets   Set up Cloudflare Worker secrets (run once)"
    echo "  api       Deploy API to Cloudflare Workers"
    echo "  web       Deploy Web to Cloudflare Pages"
    echo "  all       Deploy both API and Web"
    echo "  migrate   Apply D1 migrations to production"
    echo "  help      Show this help"
    echo ""
    echo "First-time setup:"
    echo "  1. npx wrangler login"
    echo "  2. ./scripts/deploy.sh secrets"
    echo "  3. ./scripts/deploy.sh migrate"
    echo "  4. ./scripts/deploy.sh all"
    ;;
esac
