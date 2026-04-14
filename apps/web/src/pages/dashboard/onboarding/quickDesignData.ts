/**
 * Static catalogue for the onboarding fast-start flow.
 *
 * Kept local to the wizard (instead of fetching `/seller/templates`) because:
 *   - The admin-managed product_templates table is empty on fresh installs;
 *     a brand-new seller would see no options.
 *   - Onboarding needs to be deterministic and instant — no spinners.
 *   - The seller can swap to richer presets in the full design tool later.
 *
 * Base prices match the default in `productDrafts.ts → buildNewProductDraft`.
 */

export type StarterProduct = {
  id: "tee" | "hoodie" | "long-sleeve";
  name: string;
  /** Short outcome-y descriptor for cold sellers ("Sells the most" wins). */
  tagline: string;
  /** Production cost in ZAR — what gets stored as Product.basePrice. */
  basePrice: number;
  /** Markup nudge (R) for the live profit example on the card. */
  suggestedMarkup: number;
};

export const STARTER_PRODUCTS: StarterProduct[] = [
  { id: "tee", name: "Classic T-shirt", tagline: "Sells the most", basePrice: 180, suggestedMarkup: 120 },
  { id: "hoodie", name: "Pullover Hoodie", tagline: "Highest profit", basePrice: 380, suggestedMarkup: 220 },
  { id: "long-sleeve", name: "Long-sleeve Tee", tagline: "Premium feel", basePrice: 230, suggestedMarkup: 150 },
];

export type StarterColor = {
  hex: string;
  name: string;
  /** True when the swatch is dark and design text should render in white. */
  dark: boolean;
};

export const STARTER_COLORS: StarterColor[] = [
  { hex: "#1A1A1A", name: "Black", dark: true },
  { hex: "#FFFFFF", name: "White", dark: false },
  { hex: "#9CA3AF", name: "Heather", dark: false },
  { hex: "#1E3A8A", name: "Navy", dark: true },
  { hex: "#4D5D2C", name: "Olive", dark: true },
  { hex: "#F5F1E8", name: "Cream", dark: false },
];

export type StarterTemplate = {
  id: "big-logo" | "quote" | "monogram" | "custom";
  name: string;
  /** Hint shown under the template option to set expectations. */
  hint: string;
  /** Default copy when this template is picked — sellers can edit. */
  defaults: { line1: string; line2?: string };
};

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: "big-logo",
    name: "Big Logo",
    hint: "Your store name, large and centered.",
    defaults: { line1: "YOUR BRAND" },
  },
  {
    id: "quote",
    name: "Quote",
    hint: "Two-line message — works for slogans or drops.",
    defaults: { line1: "STAY", line2: "DIFFERENT" },
  },
  {
    id: "monogram",
    name: "Monogram",
    hint: "Single-letter mark in a circle. Clean and minimal.",
    defaults: { line1: "Z" },
  },
  {
    id: "custom",
    name: "Custom Text",
    hint: "Type your own — exactly what you want on the shirt.",
    defaults: { line1: "" },
  },
];
