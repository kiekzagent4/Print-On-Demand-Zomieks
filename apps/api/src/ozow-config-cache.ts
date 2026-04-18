/**
 * Time-based cache so the Ozow config middleware in index.ts re-checks D1
 * periodically. The TTL is also the maximum time an admin has to wait for a
 * test↔live toggle to take effect across every Worker isolate. Keep this
 * small — the D1 read is cheap (one row) and the cost of serving a payment
 * against stale credentials is high.
 */
let loadedAt: number | null = null;

const CACHE_TTL_MS = 60_000; // 60s — bounds the admin-toggle propagation window.

export function isOzowConfigLoaded(): boolean {
  if (loadedAt === null) return false;
  return Date.now() - loadedAt < CACHE_TTL_MS;
}
export function markOzowConfigLoaded(): void { loadedAt = Date.now(); }
export function resetOzowConfigCache(): void { loadedAt = null; }
