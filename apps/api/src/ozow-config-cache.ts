/** Time-based cache so the Ozow config middleware in index.ts re-checks D1 every 5 minutes. */
let loadedAt: number | null = null;

const CACHE_TTL_MS = 300_000; // 5 minutes

export function isOzowConfigLoaded(): boolean {
  if (loadedAt === null) return false;
  return Date.now() - loadedAt < CACHE_TTL_MS;
}
export function markOzowConfigLoaded(): void { loadedAt = Date.now(); }
export function resetOzowConfigCache(): void { loadedAt = null; }
