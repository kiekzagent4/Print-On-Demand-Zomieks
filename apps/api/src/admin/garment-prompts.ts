/**
 * Prompt library for the admin AI mockup wizard.
 *
 * Every prompt produces a photorealistic garment template that the platform's
 * existing bundle pipeline can then derive alpha/print/shadow/highlight layers
 * from. The non-negotiable constraint — baked into every print-carrying view —
 * is that the generated image must leave a **smooth, flat, unobstructed area
 * on the chest (or upper back) approximately the proportions of A4 portrait
 * (210 × 297 mm)** so the derived print_mask lands inside fabric, not over
 * seams/folds/labels.
 *
 * Non-print views (flatlay, sleeve, detail, model) drop the A4 constraint
 * — those angles exist to enrich the PDP gallery, not to carry designs.
 */

export type GarmentType = "tshirt" | "tank" | "hoodie" | "sweatshirt";
export type GarmentView = "front" | "back" | "flatlay" | "sleeve" | "detail" | "model";

export interface PromptInput {
  garmentType: GarmentType;
  colorHex: string;      // "#RRGGBB" — must be a sellable colour
  view: GarmentView;
  fabric?: string;       // e.g. "180gsm cotton jersey", "heather", "fleece"
  notes?: string;        // admin freeform ("slight vintage wash", etc.)
}

/** Human-readable garment label used inside the prompt body. */
const GARMENT_LABEL: Record<GarmentType, string> = {
  tshirt: "classic unisex short-sleeve t-shirt",
  tank: "unisex tank top with low armholes",
  hoodie: "unisex pullover hoodie with front kangaroo pocket",
  sweatshirt: "unisex crewneck sweatshirt",
};

/** Default fabric hint per garment type when the admin leaves the fabric blank. */
const DEFAULT_FABRIC: Record<GarmentType, string> = {
  tshirt: "180gsm combed ringspun cotton jersey",
  tank: "170gsm cotton jersey",
  hoodie: "320gsm brushed cotton/poly fleece",
  sweatshirt: "280gsm brushed cotton/poly fleece",
};

/**
 * Views that MUST carry a clean A4-portrait print area. The back view sits
 * on the upper back; every other printed view centres on the chest.
 */
const PRINT_CARRYING_VIEWS = new Set<GarmentView>(["front", "back"]);

/** Where the A4 print area lands on a given view. */
function a4PlacementClause(view: GarmentView): string {
  if (view === "front") return "centred on the chest, starting ~7cm below the neckline";
  if (view === "back") return "centred on the upper back, starting ~8cm below the neckline";
  return "";
}

/**
 * Build the full prompt string sent to the provider for a single tile.
 *
 * The shape is deliberately long and rigid — gpt-image-1 is sensitive to
 * ordering and repetition. Keep new constraints in the same slot so we can
 * snapshot-test the output.
 */
export function buildPrompt(input: PromptInput): string {
  const garment = GARMENT_LABEL[input.garmentType];
  const fabric = (input.fabric ?? DEFAULT_FABRIC[input.garmentType]).trim();
  const color = input.colorHex.trim().toUpperCase();

  const parts: string[] = [];

  // 1) Subject + colour.
  parts.push(
    `Photorealistic product photography of a ${garment} in solid ${color} ` +
    `${fabric}, garment ONLY (no model, no mannequin unless the view explicitly asks for one), ` +
    `flat-laid or ghost-mannequin rendering.`,
  );

  // 2) View-specific framing.
  switch (input.view) {
    case "front":
      parts.push("View: straight-on front, garment facing the camera, shoulders square, arms at rest.");
      break;
    case "back":
      parts.push("View: straight-on back, garment seen from directly behind, shoulders square.");
      break;
    case "flatlay":
      parts.push("View: flat lay on neutral backdrop, seen from directly above, garment symmetric.");
      break;
    case "sleeve":
      parts.push("View: close-up of the sleeve only, showing cuff + seam detail, garment context blurred.");
      break;
    case "detail":
      parts.push("View: tight close-up on the fabric surface, showing weave + stitch detail on the chest.");
      break;
    case "model":
      parts.push("View: worn by a model from the chest up, natural pose, neutral expression, studio backdrop.");
      break;
  }

  // 3) Lighting + background (consistent across batch for visual continuity).
  parts.push(
    "Lighting: studio strobe, 45 degree key light, soft-box fill, crisp but not harsh shadows. " +
    "Background: solid off-white #f8fafc, no gradient, no texture, no drop shadow bleeding into fabric. " +
    "Garment fills approximately 70% of the frame, centred.",
  );

  // 4) The A4 print-area constraint (print-carrying views only).
  //
  // Prompt-tuning note (2026-04-19): gpt-image-1 interprets bare "A4 portrait
  // (210x297mm)" wording as roughly square. Switching to spatial-first
  // language ("VERTICAL RECTANGLE", "noticeably TALLER than it is wide",
  // explicit 1.4x width ratio, grounded in the "printer paper oriented
  // portrait-side-up" analogy) produces a clear vertical rectangle in the
  // same single-call budget. Verified with side-by-side test at
  // C:\Users\ceega\AppData\Local\Temp\openai-tuned.png vs. openai-smoke.png.
  // ASCII-only punctuation — the API rejected em-dashes / degree signs in
  // the raw JSON body with a unicode decode error during the tuning pass.
  if (PRINT_CARRYING_VIEWS.has(input.view)) {
    parts.push(
      `Critical constraint: leave a SMOOTH, FLAT, UNOBSTRUCTED VERTICAL RECTANGLE ${a4PlacementClause(input.view)}. ` +
      "The area must be noticeably TALLER than it is wide -- its height should be about 1.4 times its width, " +
      "like a standard piece of A4 printer paper oriented portrait-side-up. " +
      "The area spans roughly half the garment width; its height extends from just below the collar area " +
      "down to the midriff. Inside that area: no folds, no wrinkles, no seams, no labels, no existing graphics, " +
      "no creases, no lighting hotspots.",
    );
  }

  // 5) Admin notes — free-text, kept last so they can gently override defaults.
  if (input.notes && input.notes.trim().length > 0) {
    parts.push(`Additional notes: ${input.notes.trim()}`);
  }

  // 6) Anti-hallucination / safety tail. Reduces "stock photo" hand-gesture artefacts.
  parts.push(
    "Do NOT include: text, logos, watermarks, labels, price tags, hands, rings, jewellery, " +
    "or accessories. No hanger. No reflections of a studio environment.",
  );

  return parts.join(" ");
}

/** Convenience — cost estimate (USD) before firing a batch. */
export function estimateJobCostUsd(tileCount: number, perImageUsd: number): number {
  return Math.round(tileCount * perImageUsd * 100) / 100;
}
