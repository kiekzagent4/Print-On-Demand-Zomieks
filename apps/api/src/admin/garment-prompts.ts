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
 * OpenAI DALL-E provider
 */
export const openaiProvider: ImageGenerationProvider = {
  name: "openai",
  async generate(prompt, _negativePrompt, options): Promise<GenerationOutput> {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "dall-e-3",
        prompt,
        n: 1,
        size: `${options.width}x${options.height}`,
        quality: options.quality || "standard",
        style: options.style || "natural",
        response_format: "url",
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return { imageData: null, model: "dall-e-3", error: (err as { error?: { message?: string } }).error?.message || "Generation failed" };
    }

    const data = await res.json() as { data?: Array<{ url?: string; revised_prompt?: string }> };
    const imageUrl = data.data?.[0]?.url;
    if (!imageUrl) {
      return { imageData: null, model: "dall-e-3", error: "No image URL in response" };
    }

    return {
      imageData: null,
      imageUrl,
      model: "dall-e-3",
      revisedPrompt: data.data?.[0]?.revised_prompt,
    };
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
