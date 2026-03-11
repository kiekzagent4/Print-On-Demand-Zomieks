/**
 * Extended tests for rate limiting — KV-backed and in-memory fallback
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { checkRateLimit, checkRequestVelocity } from "../security";

describe("checkRateLimit — in-memory fallback (no KV)", () => {
  it("should allow requests up to the limit", async () => {
    const key = `rl-test-${Date.now()}-${Math.random()}`;
    for (let i = 0; i < 5; i++) {
      expect(await checkRateLimit(key, 5, 60_000)).toBe(true);
    }
    expect(await checkRateLimit(key, 5, 60_000)).toBe(false);
  });

  it("should isolate different keys", async () => {
    const keyA = `rl-iso-a-${Date.now()}`;
    const keyB = `rl-iso-b-${Date.now()}`;
    await checkRateLimit(keyA, 1, 60_000);
    expect(await checkRateLimit(keyA, 1, 60_000)).toBe(false);
    expect(await checkRateLimit(keyB, 1, 60_000)).toBe(true);
  });

  it("should reset after window expires", async () => {
    const key = `rl-expire-${Date.now()}`;
    await checkRateLimit(key, 1, 1); // 1ms window
    const start = Date.now();
    while (Date.now() - start < 10) { /* spin */ }
    expect(await checkRateLimit(key, 1, 1)).toBe(true);
  });
});

describe("checkRateLimit — KV-backed", () => {
  function createMockKV(): KVNamespace {
    const store = new Map<string, string>();
    return {
      get: vi.fn(async (key: string) => store.get(key) ?? null),
      put: vi.fn(async (key: string, value: string) => { store.set(key, value); }),
      delete: vi.fn(async (key: string) => { store.delete(key); }),
      list: vi.fn(async () => ({ keys: [], list_complete: true, cpiCursor: "" })),
      getWithMetadata: vi.fn(async () => ({ value: null, metadata: null, cacheStatus: null })),
    } as unknown as KVNamespace;
  }

  it("should enforce limits via KV", async () => {
    const kv = createMockKV();
    const key = `kv-rl-${Date.now()}`;
    expect(await checkRateLimit(key, 2, 60_000, kv)).toBe(true);
    expect(await checkRateLimit(key, 2, 60_000, kv)).toBe(true);
    expect(await checkRateLimit(key, 2, 60_000, kv)).toBe(false);
  });

  it("should gracefully handle KV errors", async () => {
    const kv = createMockKV();
    (kv.get as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("KV down"));
    // Should fall through and return true (KV error = allow request, count lost)
    const key = `kv-err-${Date.now()}`;
    const result = await checkRateLimit(key, 1, 60_000, kv);
    // KV get fails → returns null → count = 0 → allows
    expect(result).toBe(true);
  });
});

describe("checkRequestVelocity — in-memory", () => {
  it("should allow normal request rates", async () => {
    const ip = `127.0.0.${Math.floor(Math.random() * 255)}`;
    for (let i = 0; i < 15; i++) {
      expect(await checkRequestVelocity(ip, 5_000, 15)).toBe(true);
    }
    expect(await checkRequestVelocity(ip, 5_000, 15)).toBe(false);
  });
});
