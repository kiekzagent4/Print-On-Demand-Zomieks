#!/usr/bin/env python3
"""
ZomieksPOD startup script.
Run this to start the dev servers and get a public URL.

Usage: python3 start-dev.py
"""
import subprocess, os, time, re, sys, glob, sqlite3

ROOT = os.path.dirname(os.path.abspath(__file__))
API_DIR = os.path.join(ROOT, "apps/api")
PERSIST_DIR = os.path.join(ROOT, ".wrangler-data")

def apply_migrations():
    """Apply all SQL migrations to the local D1 SQLite, idempotently."""
    pattern = os.path.join(PERSIST_DIR, "v3/d1/miniflare-D1DatabaseObject/*.sqlite")
    dbs = glob.glob(pattern)
    if not dbs:
        print("  (DB file not found yet — will apply after first Wrangler start)")
        return
    db_path = dbs[0]
    conn = sqlite3.connect(db_path)
    conn.execute("PRAGMA journal_mode=WAL")
    migrations = sorted(glob.glob(os.path.join(API_DIR, "migrations/*.sql")))
    applied = 0
    for mpath in migrations:
        sql = open(mpath).read()
        stmts = [s.strip() for s in re.split(r';', sql) if s.strip()]
        for stmt in stmts:
            try:
                conn.execute(stmt)
                applied += 1
            except sqlite3.OperationalError as e:
                msg = str(e)
                if "already exists" not in msg and "duplicate column" not in msg:
                    print(f"    SQL warn: {msg[:80]}")
    conn.commit()
    conn.close()
    print(f"  ✓ Migrations applied ({applied} statements across {len(migrations)} files)")

def main():
    print("ZomieksPOD Dev Server Launcher")
    print("="*50)
    
    env = {
        **os.environ,
        "CI": "1",
        "WRANGLER_SEND_METRICS": "false",
        "NO_UPDATE_NOTIFIER": "1",
        "FORCE_COLOR": "0",
    }
    
    # Kill any existing processes
    print("Stopping existing servers...")
    for port in [5173, 8787]:
        subprocess.run(["fuser", "-k", f"{port}/tcp"], capture_output=True)
    time.sleep(2)
    
    # Start API (Wrangler)
    print("Starting API (Wrangler on :8787)...")
    api = subprocess.Popen(
        ["bash", "-c", "yes '' | npx wrangler dev --port 8787 --persist-to ../../.wrangler-data 2>&1"],
        cwd=os.path.join(ROOT, "apps/api"),
        env=env,
        stdout=open("/tmp/api.log", "w"),
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    print(f"  API PID: {api.pid}")
    
    # Let Wrangler create the DB file, then apply migrations
    print("Waiting for Wrangler to initialize DB...")
    time.sleep(8)
    print("Applying database migrations...")
    apply_migrations()
    
    # Start Frontend (Vite)
    print("Starting frontend (Vite on :5173)...")
    fe = subprocess.Popen(
        ["npx", "vite", "--host", "0.0.0.0", "--port", "5173"],
        cwd=os.path.join(ROOT, "apps/web"),
        env=env,
        stdout=open("/tmp/vite.log", "w"),
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    print(f"  Frontend PID: {fe.pid}")
    
    print("Waiting for Vite to start...")
    time.sleep(6)
    
    # Download cloudflared if not present
    cf_path = "/tmp/cloudflared"
    if not os.path.exists(cf_path):
        print("Downloading cloudflared...")
        subprocess.run([
            "curl", "-sL", "-o", cf_path,
            "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64",
            "--max-time", "30"
        ], check=True)
        subprocess.run(["chmod", "+x", cf_path])
    
    # Start Cloudflare Tunnel for frontend
    print("Creating public tunnel...")
    cf = subprocess.Popen(
        [cf_path, "tunnel", "--url", "http://localhost:5173", "--no-autoupdate"],
        stdout=open("/tmp/cf.log", "w"),
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    time.sleep(15)
    
    with open("/tmp/cf.log") as f:
        content = f.read()
    
    match = re.search(r'https://[a-z0-9-]+\.trycloudflare\.com', content)
    if match:
        url = match.group(0)
        print("\n" + "="*60)
        print("✓ ZomieksPOD is LIVE!")
        print(f"\n  Frontend: {url}")
        print(f"  API:      {url}/api/health")
        print("\n  Note: URL changes each restart (Cloudflare Quick Tunnel)")
        print("="*60)
        # Save to file
        with open("/tmp/dev-url.txt", "w") as f:
            f.write(url + "\n")
    else:
        print("ERROR: Could not get public URL. Check /tmp/cf.log")
        sys.exit(1)

if __name__ == "__main__":
    main()
