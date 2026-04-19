/**
 * Unit tests for the OpenAI gpt-image-1 client.
 *
 * We don't want to (a) run real billable generations during CI, or (b) pull
 * in a heavy fetch-mocking library. vi.stubGlobal("fetch", ...) is enough —
 * the module under test calls fetch directly so one stub per test covers
 * every code path.
 *
 * The three error paths are worth pinning because each has a user-visible
 * consequence:
 *   - missing API key → wizard endpoints return 503 cleanly
 *   - non-2xx → the tile row records the OpenAI error message
 *   - empty data array → treated as a failure, not a silent success
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateOpenAIImage } from "../admin/openai-image";

describe("generateOpenAIImage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Minimal base64 string ("AAA" → [0x00, 0x00]) — just to cover the
   *  decode-to-Uint8Array path without crafting a real PNG. */
  const FAKE_B64 = "AAAA";

  it("returns decoded bytes + raw b64 + revised_prompt on 200", async () => {
    const stub = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: [{ b64_json: FAKE_B64, revised_prompt: "cleaned version" }],
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", stub);

    const result = await generateOpenAIImage("sk-test", {
      prompt: "test prompt",
      size: "1024x1536",
      quality: "high",
    });

    // Decoded bytes — 4-char b64 yields 3 bytes (standard base64 math).
    expect(result.imageBytes).toBeInstanceOf(Uint8Array);
    expect(result.imageBytes.length).toBe(3);
    expect(result.b64).toBe(FAKE_B64);
    expect(result.revisedPrompt).toBe("cleaned version");
  });

  it("sends exactly the OpenAI contract we negotiated", async () => {
    const stub = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: [{ b64_json: FAKE_B64 }],
    }), { status: 200 }));
    vi.stubGlobal("fetch", stub);

    await generateOpenAIImage("sk-test", {
      prompt: "my prompt",
      size: "1024x1024",
      quality: "medium",
    });

    expect(stub).toHaveBeenCalledTimes(1);
    const [url, init] = stub.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/images/generations");
    expect(init.method).toBe("POST");
    // Body MUST NOT include response_format — gpt-image-1 400s on that
    // parameter (that's a DALL-E 2/3 flag). Regression guard for the
    // 2026-04-19 fix in commit d2eeac8.
    const body = JSON.parse(init.body);
    expect(body).toStrictEqual({
      model: "gpt-image-1",
      prompt: "my prompt",
      n: 1,
      size: "1024x1024",
      quality: "medium",
    });
    // Auth header carries the Bearer prefix.
    expect(init.headers.Authorization).toBe("Bearer sk-test");
    expect(init.headers["Content-Type"]).toBe("application/json");
  });

  it("throws a clear error when the API key is missing", async () => {
    vi.stubGlobal("fetch", vi.fn()); // must never be called
    await expect(generateOpenAIImage("", {
      prompt: "p", size: "1024x1536", quality: "high",
    })).rejects.toThrow(/OPENAI_API_KEY is not configured/);
  });

  it("surfaces the extracted OpenAI error.message on non-2xx", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { message: "Unknown parameter: 'response_format'.", type: "invalid_request_error" },
    }), { status: 400 })));

    await expect(generateOpenAIImage("sk-test", {
      prompt: "p", size: "1024x1536", quality: "high",
    })).rejects.toThrow(/Unknown parameter: 'response_format'/);
  });

  it("uses a generic message when the error body isn't JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("upstream exploded", {
      status: 502,
    })));

    await expect(generateOpenAIImage("sk-test", {
      prompt: "p", size: "1024x1536", quality: "high",
    })).rejects.toThrow(/status=502/);
  });

  it("throws when OpenAI returns no image data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: [],
    }), { status: 200 })));

    await expect(generateOpenAIImage("sk-test", {
      prompt: "p", size: "1024x1536", quality: "high",
    })).rejects.toThrow(/no image data/);
  });

  it("throws when the data row lacks b64_json", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: [{ revised_prompt: "oops no image" }],
    }), { status: 200 })));

    await expect(generateOpenAIImage("sk-test", {
      prompt: "p", size: "1024x1536", quality: "high",
    })).rejects.toThrow(/no image data/);
  });
});
