#!/usr/bin/env bash
# Auto-start API and frontend — runs on every Codespace start/resume

echo "[autostart] Killing old processes on :8787 and :5173..."
fuser -k 8787/tcp 2>/dev/null || true
fuser -k 5173/tcp 2>/dev/null || true
sleep 1

echo "[autostart] Starting API (Wrangler :8787)..."
cd /workspaces/ZomieksPOD/apps/api
nohup bash -c "yes '' | npx wrangler dev --port 8787 --persist-to ../../.wrangler-data" \
  > /tmp/api.log 2>&1 &
echo "[autostart] API PID: $!"

echo "[autostart] Waiting for DB to initialize (polling up to 60s)..."
python3 - <<'PYEOF'
import glob, sqlite3, os, re, time

ROOT = '/workspaces/ZomieksPOD'
pattern = ROOT + '/.wrangler-data/v3/d1/miniflare-D1DatabaseObject/*.sqlite'

# Poll for the DB file with retries
dbs = []
for attempt in range(30):
    dbs = glob.glob(pattern)
    if dbs:
        break
    print(f"  Waiting for DB... ({attempt+1}/30)")
    time.sleep(2)

if not dbs:
    print("  ERROR: DB file never appeared after 60s — migrations skipped")
else:
    print(f"  Found DB: {dbs[0]}")
    conn = sqlite3.connect(dbs[0])
    conn.execute("PRAGMA journal_mode=WAL")

    # Apply migrations
    migrations = sorted(glob.glob(ROOT + '/apps/api/migrations/*.sql'))
    applied = 0
    for mpath in migrations:
        sql = open(mpath).read()
        for stmt in [s.strip() for s in re.split(r';', sql) if s.strip()]:
            try:
                conn.execute(stmt)
                applied += 1
            except sqlite3.OperationalError as e:
                msg = str(e)
                if "already exists" not in msg and "duplicate column" not in msg:
                    print(f"  SQL warn: {msg[:80]}")
    conn.commit()
    print(f"  Migrations done ({applied} statements across {len(migrations)} files)")

    # Apply seed data
    seed_path = ROOT + '/apps/api/seed.sql'
    if os.path.exists(seed_path):
        seed_sql = open(seed_path).read()
        seeded = 0
        for stmt in [s.strip() for s in re.split(r';', seed_sql) if s.strip()]:
            try:
                conn.execute(stmt)
                seeded += 1
            except sqlite3.OperationalError as e:
                msg = str(e)
                if "already exists" not in msg and "duplicate column" not in msg and "UNIQUE constraint" not in msg:
                    print(f"  Seed warn: {msg[:80]}")
            except sqlite3.IntegrityError:
                pass  # seed rows already exist
        conn.commit()
        print(f"  Seed done ({seeded} statements)")

    conn.close()
PYEOF

echo "[autostart] Starting Frontend (Vite :5173)..."
cd /workspaces/ZomieksPOD/apps/web
nohup npx vite --host 0.0.0.0 --port 5173 > /tmp/vite.log 2>&1 &
echo "[autostart] Frontend PID: $!"

echo "[autostart] Done. API: http://localhost:8787 | Frontend: http://localhost:5173"
