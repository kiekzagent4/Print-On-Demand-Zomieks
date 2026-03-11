/**
 * Tests for KV cache helper — cache hit, miss, error handling
 */
import { describe, it, expect, vi } from "vitest";
import { kvCacheGet, kvCacheInvalidate } from "../kv-cache";

function createMockKV(): KVNamespace {
  const store = new Map<string, string>();
  return {
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    put: vi.fn(async (key: string, value: string) => { store.set(key, value); }),
    delete: vi.fn(async (key: string) => { store.delete(key); }),
    list: vi.fn(async () => ({ keys: [], list_complete: true, cursor: "" })),
    getWithMetadata: vi.fn(async () => ({ value: null, metadata: null, cacheStatus: null })),
  } as unknown as KVNamespace;
}

describe("kvCacheGet", () => {
  it("should return computed value on cache miss", async () => {
    const kv = createMockKV();
    const result = await kvCacheGet(kv, "test-key", 300, async () => ({ data: 42 }));
    expect(result).toEqual({ data: 42 });
    expect(kv.get).toHaveBeenCalledWith("test-key");
    expect(kv.put).toHaveBeenCalled();
  });

  it("should return cached value on cache hit", async () => {
    const kv = createMockKV();
    // Pre-populate cache
    await kv.put("cached-key", JSON.stringify({ data: "cached" }));
    const computeFn = vi.fn(async () => ({ data: "computed" }));
    const result = await kvCacheGet(kv, "cached-key", 300, computeFn);
    expect(result).toEqual({ data: "cached" });
    expect(computeFn).not.toHaveBeenCalled();
  });

  it("should compute value when KV is undefined", async () => {
    const result = await kvCacheGet(undefined, "key", 300, async () => "fallback");
    expect(result).toBe("fallback");
  });

  it("should log error when KV put fails", async () => {
    const kv = createMockKV();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    (kv.put as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("KV write failed"));

    const result = await kvCacheGet(kv, "fail-key", 300, async () => "value");
    expect(result).toBe("value");

    // Wait for async .catch to fire
    await new Promise((r) => setTimeout(r, 10));
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("[kv-cache:put]"),
      expect.any(String),
    );
    errorSpy.mockRestore();
  });
});

describe("kvCacheInvalidate", () => {
  it("should delete the key from KV", async () => {
    const kv = createMockKV();
    await kvCacheInvalidate(kv, "del-key");
    expect(kv.delete).toHaveBeenCalledWith("del-key");
  });

  it("should do nothing when KV is undefined", async () => {
    // Should not throw
    await kvCacheInvalidate(undefined, "key");
  });

  it("should log error when KV delete fails", async () => {
    const kv = createMockKV();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    (kv.delete as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("KV delete failed"));

    await kvCacheInvalidate(kv, "fail-del");

    await new Promise((r) => setTimeout(r, 10));
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("[kv-cache:delete]"),
      expect.any(String),
    );
    errorSpy.mockRestore();
  });
});
