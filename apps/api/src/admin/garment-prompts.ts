/**
 * AI Garment Source Generation — Prompt Library & Provider Abstraction (P14)
 *
 * Centralized prompt builders, generation settings, and provider abstraction
 * for generating blank garment source images suitable for mockup bundle derivation.
 *
 * Rules for generated images:
 * - Isolated blank garment (no model, no props, no scene)
 * - Transparent or removable background
 * - Centered composition
 * - No text/design on garment
 * - Realistic product-photography style
 * - Consistent front/back proportions
 */

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type GarmentType = "tshirt" | "hoodie" | "longsleeve" | "tanktop" | "polo";
export type GarmentView = "front" | "back";
export type GarmentFit = "regular" | "oversized" | "slim" | "relaxed";

export interface GarmentGenerationInput {
  productType: GarmentType;
  view: GarmentView;
  colorName: string;
  colorHex: string;
  fit?: GarmentFit;
  fabricNotes?: string;
  referenceImageUrl?: string;
}

export interface GarmentGenerationResult {
  imageUrl: string;
  r2Key?: string;
  provider: string;
  model: string;
  promptVersion: string;
  generationSettings: Record<string, unknown>;
  timestamp: string;
  qualityNotes?: string;
}

export interface GarmentValidation {
  isValid: boolean;
  hasTransparentBg: boolean;
  isIsolatedGarment: boolean;
  isCentered: boolean;
  colorMatch: boolean;
  confidence: number;
  warnings: string[];
}

/* ------------------------------------------------------------------ */
/*  Prompt Templates                                                   */
/* ------------------------------------------------------------------ */

const PROMPT_VERSION = "v1.0";

const BASE_RULES = [
  "isolated product on a perfectly transparent background",
  "centered composition",
  "no human model, no mannequin, no body",
  "no props, no accessories, no hangers",
  "no text, no logos, no designs on the garment",
  "no wrinkles or creases — crisp and clean",
  "studio product photography lighting",
  "professional e-commerce product shot",
  "high resolution, sharp details",
  "symmetrical positioning",
].join(", ");

const GARMENT_DESCRIPTIONS: Record<GarmentType, { front: string; back: string }> = {
  tshirt: {
    front: "plain blank crew-neck short-sleeve t-shirt, front view, laid flat or floating",
    back: "plain blank crew-neck short-sleeve t-shirt, back view, laid flat or floating",
  },
  hoodie: {
    front: "plain blank pullover hoodie with hood down, front view, kangaroo pocket visible",
    back: "plain blank pullover hoodie, back view, hood folded down",
  },
  longsleeve: {
    front: "plain blank long-sleeve crew-neck shirt, front view, sleeves visible",
    back: "plain blank long-sleeve crew-neck shirt, back view",
  },
  tanktop: {
    front: "plain blank tank top, front view, no sleeves",
    back: "plain blank tank top, back view",
  },
  polo: {
    front: "plain blank polo shirt with collar, front view, buttons visible",
    back: "plain blank polo shirt, back view",
  },
};

const FIT_MODIFIERS: Record<GarmentFit, string> = {
  regular: "standard regular fit",
  oversized: "oversized boxy fit, wider shoulders, longer body",
  slim: "slim fit, narrower cut",
  relaxed: "relaxed fit, slightly loose",
};

/**
 * Build a generation prompt for a specific garment configuration.
 */
export function buildGarmentPrompt(input: GarmentGenerationInput): string {
  const desc = GARMENT_DESCRIPTIONS[input.productType]?.[input.view]
    || `plain blank ${input.productType}, ${input.view} view`;

  const fitDesc = input.fit ? FIT_MODIFIERS[input.fit] : FIT_MODIFIERS.regular;

  const parts = [
    desc,
    `${input.colorName} color (hex: ${input.colorHex})`,
    fitDesc,
    BASE_RULES,
  ];

  // Back view consistency: match front view proportions
  if (input.view === "back") {
    parts.push(
      "CRITICAL: this is the back view of the same garment shown from the front — match the exact same proportions, size, shape, color shade, fabric texture, and positioning as the front view",
      "same garment silhouette rotated 180 degrees",
      "identical shoulder width, sleeve length, and hem position",
    );
  }

  if (input.fabricNotes) {
    parts.push(`fabric style: ${input.fabricNotes}`);
  }

  return parts.join(", ");
}

/**
 * Build a negative prompt to exclude unwanted content.
 */
export function buildNegativePrompt(): string {
  return [
    "person", "human", "body", "mannequin", "model",
    "background", "scene", "room", "studio backdrop",
    "text", "logo", "design", "print", "graphic",
    "hanger", "tag", "label",
    "wrinkled", "crumpled", "folded",
    "low quality", "blurry", "pixelated", "watermark",
    "lifestyle", "worn", "outfit",
  ].join(", ");
}

/* ------------------------------------------------------------------ */
/*  Provider Abstraction                                               */
/* ------------------------------------------------------------------ */

export interface ImageGenerationProvider {
  name: string;
  generate(prompt: string, negativePrompt: string, options: GenerationOptions): Promise<GenerationOutput>;
}

export interface GenerationOptions {
  width: number;
  height: number;
  quality?: "standard" | "hd";
  style?: "natural" | "vivid";
  apiKey: string;
}

export interface GenerationOutput {
  imageData: ArrayBuffer | null;
  imageUrl?: string;
  model: string;
  revisedPrompt?: string;
  error?: string;
}

/**
 * OpenAI Image Generation provider
 * Uses gpt-image-1 (GPT-4o image generation) — best quality for product shots.
 * Falls back to dall-e-3 if gpt-image-1 is not available.
 */
export const openaiProvider: ImageGenerationProvider = {
  name: "openai",
  async generate(prompt, _negativePrompt, options): Promise<GenerationOutput> {
    // Try gpt-image-1 first (best quality), fall back to dall-e-3
    const models = ["gpt-image-1", "dall-e-3"];

    for (const model of models) {
      const body: Record<string, unknown> = {
        model,
        prompt,
        n: 1,
        size: `${options.width}x${options.height}`,
      };

      // gpt-image-1 uses different params than dall-e-3
      if (model === "gpt-image-1") {
        body.quality = "high";
        body.background = "transparent"; // Native transparent background support!
        body.output_format = "png";
      } else {
        body.quality = options.quality || "hd";
        body.style = options.style || "natural";
        body.response_format = "url";
      }

      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${options.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const errMsg = (err as { error?: { message?: string } }).error?.message || "";
        // If model not available, try next
        if (errMsg.includes("model") || errMsg.includes("not found") || errMsg.includes("invalid")) {
          console.warn(`[garment-gen] ${model} not available, trying next...`);
          continue;
        }
        return { imageData: null, model, error: errMsg || "Generation failed" };
      }

      const data = await res.json() as { data?: Array<{ url?: string; b64_json?: string; revised_prompt?: string }> };

      // gpt-image-1 may return b64_json instead of url
      const entry = data.data?.[0];
      if (entry?.b64_json) {
        // Decode base64 to ArrayBuffer
        const binary = atob(entry.b64_json);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return { imageData: bytes.buffer, model, revisedPrompt: entry.revised_prompt };
      }

      const imageUrl = entry?.url;
      if (!imageUrl) {
        return { imageData: null, model, error: "No image in response" };
      }

      return {
        imageData: null,
        imageUrl,
        model,
        revisedPrompt: entry?.revised_prompt,
      };
    }

    return { imageData: null, model: "dall-e-3", error: "No supported image model available" };
  },
};

/**
 * Google Gemini Imagen provider
 */
export const geminiProvider: ImageGenerationProvider = {
  name: "gemini",
  async generate(prompt, _negativePrompt, options): Promise<GenerationOutput> {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${options.apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Generate an image: ${prompt}` }] }],
          generationConfig: { responseModalities: ["TEXT"] },
        }),
      },
    );

    if (!res.ok) {
      return { imageData: null, model: "gemini-2.0-flash", error: "Gemini generation failed" };
    }

    // Gemini image generation via Imagen would use a different endpoint
    // This is a placeholder — actual Imagen API integration would go here
    return { imageData: null, model: "gemini-imagen", error: "Gemini Imagen not yet configured" };
  },
};

/**
 * Get the appropriate provider based on available API keys.
 */
export function getProvider(env: Record<string, unknown>): { provider: ImageGenerationProvider; apiKey: string } | null {
  if (env.OPENAI_API_KEY) {
    return { provider: openaiProvider, apiKey: String(env.OPENAI_API_KEY) };
  }
  // Add more providers here as needed
  return null;
}

/* ------------------------------------------------------------------ */
/*  Generation metadata                                                */
/* ------------------------------------------------------------------ */

export function buildGenerationMetadata(
  input: GarmentGenerationInput,
  provider: string,
  model: string,
): Record<string, unknown> {
  return {
    promptVersion: PROMPT_VERSION,
    provider,
    model,
    productType: input.productType,
    view: input.view,
    colorName: input.colorName,
    colorHex: input.colorHex,
    fit: input.fit || "regular",
    timestamp: new Date().toISOString(),
  };
}
