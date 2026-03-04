#!/usr/bin/env bash
set -e

echo "=== Zomieks POD — Quick Start ==="
echo ""

cd "$(dirname "$0")"

# 1. Install workspace dependencies (if needed)
if [ ! -d node_modules ]; then
  echo "→ Installing root workspace dependencies..."
  npm install
fi

# 2. Install API dependencies (if needed)
if [ ! -d apps/api/node_modules ]; then
  echo "→ Installing API dependencies..."
  npm install --workspace @zomieks/api
fi

# 3. Install Web dependencies (if needed)
if [ ! -d apps/web/node_modules ]; then
  echo "→ Installing Web dependencies..."
  npm install --workspace @zomieks/web
fi

# 4. Run database migrations + seed
echo ""
echo "→ Running database migrations..."
cd apps/api
npm run db:migrate 2>/dev/null || echo "  (migrations may already be applied)"
echo "→ Seeding test data..."
npm run db:seed 2>/dev/null || echo "  (seed data may already exist)"
cd ../..

# 5. Start API server in background
echo ""
echo "→ Starting API server on port 8787..."
cd apps/api
npm run dev &
API_PID=$!
cd ../..

# Wait a moment for API to start
sleep 3

# 6. Start Web dev server
echo ""
echo "→ Starting Web dev server on port 5173..."
echo "  (API calls are proxied through Vite → localhost:8787)"
echo ""
echo "=== Login credentials ==="
echo "  Seller: demo@zomieks.co.za / seller123"
echo "  Admin:  admin@zomieks.co.za / zomieks-admin-2026"
echo ""
cd apps/web
npm run dev

# Cleanup API server when web server exits
kill $API_PID 2>/dev/null
