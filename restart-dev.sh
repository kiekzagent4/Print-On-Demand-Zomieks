#!/usr/bin/env bash
set -e
echo "[restart] Killing old processes..."
fuser -k 8787/tcp 2>/dev/null || true
fuser -k 5173/tcp 2>/dev/null || true
sleep 2

echo "[restart] Starting API..."
cd /workspaces/ZomieksPOD/apps/api
nohup npx wrangler dev --port 8787 --ip 0.0.0.0 --persist-to ../../.wrangler-data > /tmp/api.log 2>&1 &
API_PID=$!
echo "[restart] API PID: $API_PID"

echo "[restart] Waiting 15s for API to initialize..."
sleep 15

echo "[restart] Checking API health..."
curl -s http://127.0.0.1:8787/health && echo "" || echo "[restart] API not responding yet"

echo "[restart] Checking API log..."
tail -20 /tmp/api.log

echo "[restart] Starting Frontend..."
cd /workspaces/ZomieksPOD/apps/web
nohup npx vite --host 0.0.0.0 --port 5173 > /tmp/vite.log 2>&1 &
VITE_PID=$!
echo "[restart] Frontend PID: $VITE_PID"

sleep 5
echo "[restart] Checking Vite log..."
tail -10 /tmp/vite.log

echo "[restart] Done!"
