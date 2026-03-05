#!/usr/bin/env python3
"""Apply seed.sql to the local D1 SQLite database."""
import sqlite3, glob, os, re

ROOT = os.path.dirname(os.path.abspath(__file__))
API_DIR = os.path.join(ROOT, "apps/api")
PERSIST_DIR = os.path.join(ROOT, ".wrangler-data")

# Find the DB file
pattern = os.path.join(PERSIST_DIR, "v3/d1/miniflare-D1DatabaseObject/*.sqlite")
dbs = glob.glob(pattern)
if not dbs:
    print("ERROR: No DB file found")
    exit(1)

db_path = dbs[0]
print(f"Using DB: {db_path}")

# Apply migrations first
migrations = sorted(glob.glob(os.path.join(API_DIR, "migrations/*.sql")))
conn = sqlite3.connect(db_path)
conn.execute("PRAGMA journal_mode=WAL")

print(f"Applying {len(migrations)} migration files...")
for mpath in migrations:
    sql = open(mpath).read()
    stmts = [s.strip() for s in re.split(r';', sql) if s.strip()]
    for stmt in stmts:
        try:
            conn.execute(stmt)
        except sqlite3.OperationalError as e:
            msg = str(e)
            if "already exists" not in msg and "duplicate column" not in msg:
                print(f"  Migration warn ({os.path.basename(mpath)}): {msg[:80]}")
conn.commit()
print("  Migrations done.")

# Apply seed
seed_path = os.path.join(API_DIR, "seed.sql")
print(f"Applying seed: {seed_path}")
sql = open(seed_path).read()
stmts = [s.strip() for s in re.split(r';', sql) if s.strip()]
applied = 0
for stmt in stmts:
    if stmt.startswith('--'):
        continue
    try:
        conn.execute(stmt)
        applied += 1
    except sqlite3.OperationalError as e:
        print(f"  Seed warn: {str(e)[:80]}")
    except Exception as e:
        print(f"  Seed error: {str(e)[:80]}")
conn.commit()
conn.close()
print(f"Seed applied: {applied} statements executed successfully.")
print("Done!")
