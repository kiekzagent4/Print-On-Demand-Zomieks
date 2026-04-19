/**
 * Minimal OpenAI Images API client — gpt-image-1 only.
 *
 * Kept deliberately narrow: one function, one model. If we ever add a second
 * provider we'll do it behind the call site in `ai-mockups.ts`, not here.
 *
 * We intentionally don't pull in the `openai` npm package — it drags a
 * ~500KB runtime bundle onto the Cloudflare Worker for one endpoint.
 */

const OPENAI_IMAGES_URL = "https://api.openai.com/v1/images/generations";

export interface OpenAIImageRequest {
  prompt: string;
  /** 1024×1024, 1024×1536 portrait, or 1536×1024 landscape. gpt-image-1 only. */
  size: "1024x1024" | "1024x1536" | "1536x1024";
  /** "high" for print-quality; "medium" for iteration; "low" for throwaway. */
  quality: "low" | "medium" | "high" | "auto";
}

export interface OpenAIImageResult {
  /** The decoded PNG bytes. gpt-image-1 always returns base64, never URLs. */
  imageBytes: Uint8Array;
  /** Raw base64 string — kept alongside the decoded bytes for logging. */
  b64: string;
  /** Revised prompt (gpt-image-1 sometimes rewrites the input for safety). */
  revisedPrompt?: string;
}

/**
 * Call OpenAI gpt-image-1 for a single image. Throws on non-2xx or malformed
 * response; caller catches + records the failure on the tile row.
 *
 * Timeout: 90s. OpenAI itself times at ~60s for HD; leaving headroom for
 * Cloudflare's 30s CPU budget (we're I/O-bound inside waitUntil, not CPU).
 */
export async function generateOpenAIImage(
  apiKey: string,
  req: OpenAIImageRequest,
): Promise<OpenAIImageResult> {
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured.");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);

  let response: Response;
  try {
    response = await fetch(OPENAI_IMAGES_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-image-1",
        prompt: req.prompt,
        n: 1,
        size: req.size,
        quality: req.quality,
        // gpt-image-1 ALWAYS returns b64_json and rejects the response_format
        // parameter with a 400 (that parameter is DALL-E 2/3 only). Do NOT
        // re-add it — a smoke test against the real model 400'd before this
        // note landed.
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    let detail = `status=${response.status}`;
    try {
      const errJson = await response.json() as { error?: { message?: string } };
      if (errJson.error?.message) detail = errJson.error.message;
    } catch { /* response wasn't JSON */ }
    throw new Error(`OpenAI images.generate failed: ${detail}`);
  }

  const json = await response.json() as {
    data?: Array<{ b64_json?: string; revised_prompt?: string }>;
  };
  const first = json.data?.[0];
  if (!first?.b64_json) {
    throw new Error("OpenAI returned no image data.");
  }

  // Decode base64 → Uint8Array without pulling in a helper library.
  const binary = atob(first.b64_json);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  return {
    imageBytes: bytes,
    b64: first.b64_json,
    revisedPrompt: first.revised_prompt,
  };
}
