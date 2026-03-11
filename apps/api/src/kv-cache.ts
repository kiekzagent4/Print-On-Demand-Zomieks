/**
 * KV-backed caching helper for reducing D1 queries.
 * Caches frequently-read, rarely-changed data in Cloudflare KV.
 */

/**
 * Get a value from KV cache, or compute and store it.
 * @param kv - KV namespace binding
 * @param key - Cache key
 * @param ttlSeconds - Time-to-live in seconds
 * @param compute - Function to compute the value on cache miss
 */
export async function kvCacheGet<T>(
  kv: KVNamespace | undefined,
  key: string,
  ttlSeconds: number,
  compute: () => Promise<T>,
): Promise<T> {
  if (kv) {
    const cached = await kv.get(key);
    if (cached !== null) {
      return JSON.parse(cached) as T;
    }
  }

  const value = await compute();

  if (kv) {
    // Non-blocking write to KV
    kv.put(key, JSON.stringify(value), { expirationTtl: ttlSeconds }).catch((err) => console.error("[kv-cache:put] failed:", err?.message || err));
  }

  return value;
}

/**
 * Invalidate a KV cache key (call after writes that change the cached data).
 */
export async function kvCacheInvalidate(
  kv: KVNamespace | undefined,
  key: string,
): Promise<void> {
  if (kv) {
    await kv.delete(key).catch((err) => console.error("[kv-cache:delete] failed:", err?.message || err));
  }
}
