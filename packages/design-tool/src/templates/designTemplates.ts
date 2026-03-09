/* ------------------------------------------------------------------ *
 *  F9: Design Templates Library — pre-built design starting points    *
 * ------------------------------------------------------------------ */

import type { SerializedObject } from "../engine/types";

export type TemplateCategory =
  | "vintage"
  | "minimalist"
  | "typography"
  | "graphic"
  | "retro"
  | "sports"
  | "streetwear";

export interface DesignTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  description: string;
  /** Serialized objects to load into canvas. */
  objects: SerializedObject[];
  /** Recommended t-shirt color hex. */
  tshirtColor: string;
}

const TEMPLATE_CATEGORIES: { id: TemplateCategory; label: string }[] = [
  { id: "vintage", label: "Vintage" },
  { id: "minimalist", label: "Minimalist" },
  { id: "typography", label: "Typography" },
  { id: "graphic", label: "Graphic" },
  { id: "retro", label: "Retro" },
  { id: "sports", label: "Sports" },
  { id: "streetwear", label: "Streetwear" },
];

export { TEMPLATE_CATEGORIES };

/* ---- Template definitions ----------------------------------------- */

export const DESIGN_TEMPLATES: DesignTemplate[] = [
  // ---- Vintage ----
  {
    id: "vintage-badge",
    name: "Vintage Badge",
    category: "vintage",
    description: "Classic circular badge with banner text",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "v1-circle", x: 250, y: 280, width: 200, height: 200, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "circle", fill: "transparent", stroke: "#D4A574", strokeWidth: 3, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "v1-circle2", x: 250, y: 280, width: 180, height: 180, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "circle", fill: "transparent", stroke: "#D4A574", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "v1-title", x: 250, y: 260, width: 140, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "ESTABLISHED", fontFamily: "Playfair Display", fontSize: 16, fill: "#D4A574", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "v1-year", x: 250, y: 290, width: 120, height: 50, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "1985", fontFamily: "Bebas Neue", fontSize: 48, fill: "#D4A574", fontWeight: "bold", fontStyle: "normal", letterSpacing: 2, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "vintage-classic",
    name: "Heritage Label",
    category: "vintage",
    description: "Distressed vintage label look",
    tshirtColor: "#2C3E50",
    objects: [
      { type: "shape", id: "vc-rect", x: 250, y: 280, width: 220, height: 120, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "transparent", stroke: "#E8D5B7", strokeWidth: 2, cornerRadius: 4, points: 5, arrowHead: "none" },
      { type: "text", id: "vc-brand", x: 250, y: 260, width: 200, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "BRAND NAME", fontFamily: "Oswald", fontSize: 28, fill: "#E8D5B7", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "vc-sub", x: 250, y: 300, width: 200, height: 20, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "Premium Quality Goods", fontFamily: "Lora", fontSize: 12, fill: "#E8D5B7", fontWeight: "normal", fontStyle: "italic", letterSpacing: 1, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Minimalist ----
  {
    id: "minimal-center",
    name: "Clean Center",
    category: "minimalist",
    description: "Simple centered text with clean lines",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "text", id: "mc-title", x: 250, y: 270, width: 200, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "less is more", fontFamily: "Inter", fontSize: 24, fill: "#1A1A1A", fontWeight: "normal", fontStyle: "normal", letterSpacing: 2, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "shape", id: "mc-line", x: 250, y: 300, width: 60, height: 2, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "line", fill: "#1A1A1A", stroke: "#1A1A1A", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
    ],
  },
  {
    id: "minimal-corner",
    name: "Corner Accent",
    category: "minimalist",
    description: "Small text with geometric accent",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "mcn-diamond", x: 250, y: 250, width: 20, height: 20, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "diamond", fill: "#FFFFFF", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "mcn-text", x: 250, y: 285, width: 180, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "YOUR TEXT", fontFamily: "Space Grotesk", fontSize: 18, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Typography ----
  {
    id: "typo-bold",
    name: "Bold Statement",
    category: "typography",
    description: "Large bold text that makes a statement",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "tb-main", x: 250, y: 260, width: 240, height: 50, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "DREAM BIG", fontFamily: "Anton", fontSize: 52, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 3, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "tb-sub", x: 250, y: 310, width: 200, height: 20, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "work harder", fontFamily: "Dancing Script", fontSize: 22, fill: "#F59E0B", fontWeight: "normal", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "typo-stacked",
    name: "Stacked Words",
    category: "typography",
    description: "Stacked words with mixed weights",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "text", id: "ts-1", x: 250, y: 240, width: 220, height: 35, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "CREATE", fontFamily: "Bebas Neue", fontSize: 42, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 8, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "ts-2", x: 250, y: 280, width: 220, height: 35, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "INSPIRE", fontFamily: "Bebas Neue", fontSize: 42, fill: "#7C3AED", fontWeight: "bold", fontStyle: "normal", letterSpacing: 8, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "ts-3", x: 250, y: 320, width: 220, height: 35, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "REPEAT", fontFamily: "Bebas Neue", fontSize: 42, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 8, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "typo-curved",
    name: "Arc Text",
    category: "typography",
    description: "Curved text with retro feel",
    tshirtColor: "#2C3E50",
    objects: [
      { type: "text", id: "tc-arc", x: 250, y: 260, width: 200, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "GOOD VIBES ONLY", fontFamily: "Righteous", fontSize: 22, fill: "#F59E0B", fontWeight: "bold", fontStyle: "normal", letterSpacing: 2, textAlign: "center", shadow: null, outline: null, arcRadius: 200 },
      { type: "shape", id: "tc-star", x: 250, y: 300, width: 30, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "star", fill: "#F59E0B", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
    ],
  },

  // ---- Graphic ----
  {
    id: "graphic-shapes",
    name: "Geometric",
    category: "graphic",
    description: "Abstract geometric composition",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "gs-tri", x: 220, y: 260, width: 80, height: 80, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "triangle", fill: "#7C3AED", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "gs-cir", x: 280, y: 260, width: 60, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "circle", fill: "#F59E0B", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "gs-rect", x: 250, y: 310, width: 100, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#EC4899", stroke: "", strokeWidth: 0, cornerRadius: 6, points: 5, arrowHead: "none" },
    ],
  },
  {
    id: "graphic-badge",
    name: "Star Badge",
    category: "graphic",
    description: "Star shape with centered text",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "gb-star", x: 250, y: 275, width: 180, height: 180, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "star", fill: "#F59E0B", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 8, arrowHead: "none" },
      { type: "text", id: "gb-text", x: 250, y: 275, width: 100, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "SALE", fontFamily: "Anton", fontSize: 32, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 2, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Retro ----
  {
    id: "retro-neon",
    name: "Neon Glow",
    category: "retro",
    description: "Neon-style glowing text",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "rn-main", x: 250, y: 270, width: 220, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "NEON NIGHTS", fontFamily: "Bungee", fontSize: 30, fill: "#00FFD1", fontWeight: "bold", fontStyle: "normal", letterSpacing: 2, textAlign: "center", shadow: { offsetX: 0, offsetY: 0, blur: 20, color: "#00FFD1" }, outline: null, arcRadius: 0 },
      { type: "text", id: "rn-sub", x: 250, y: 310, width: 160, height: 20, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "OPEN 24/7", fontFamily: "JetBrains Mono", fontSize: 12, fill: "#FF6B9D", fontWeight: "normal", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: { offsetX: 0, offsetY: 0, blur: 10, color: "#FF6B9D" }, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "retro-stripe",
    name: "Retro Stripe",
    category: "retro",
    description: "70s inspired stripe design",
    tshirtColor: "#FEF3C7",
    objects: [
      { type: "shape", id: "rs-r1", x: 250, y: 250, width: 200, height: 12, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#DC2626", stroke: "", strokeWidth: 0, cornerRadius: 6, points: 5, arrowHead: "none" },
      { type: "shape", id: "rs-r2", x: 250, y: 268, width: 200, height: 12, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#F59E0B", stroke: "", strokeWidth: 0, cornerRadius: 6, points: 5, arrowHead: "none" },
      { type: "shape", id: "rs-r3", x: 250, y: 286, width: 200, height: 12, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#16A34A", stroke: "", strokeWidth: 0, cornerRadius: 6, points: 5, arrowHead: "none" },
      { type: "text", id: "rs-text", x: 250, y: 320, width: 200, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "RETRO VIBES", fontFamily: "Righteous", fontSize: 24, fill: "#92400E", fontWeight: "bold", fontStyle: "normal", letterSpacing: 3, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Sports ----
  {
    id: "sports-jersey",
    name: "Jersey Number",
    category: "sports",
    description: "Sports jersey number and name",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "sj-name", x: 250, y: 240, width: 200, height: 25, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "YOUR NAME", fontFamily: "Oswald", fontSize: 22, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "sj-num", x: 250, y: 300, width: 120, height: 70, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "23", fontFamily: "Anton", fontSize: 72, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: { width: 3, color: "#F59E0B" }, arcRadius: 0 },
    ],
  },
  {
    id: "sports-team",
    name: "Team Spirit",
    category: "sports",
    description: "Team name with star accent",
    tshirtColor: "#1E3A5F",
    objects: [
      { type: "shape", id: "st-star", x: 250, y: 240, width: 30, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "star", fill: "#F59E0B", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "st-team", x: 250, y: 280, width: 220, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "TEAM NAME", fontFamily: "Archivo Black", fontSize: 36, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 3, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "st-est", x: 250, y: 315, width: 160, height: 18, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "EST. 2024", fontFamily: "Inter", fontSize: 12, fill: "#94A3B8", fontWeight: "normal", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Streetwear ----
  {
    id: "street-graffiti",
    name: "Urban Bold",
    category: "streetwear",
    description: "Bold urban streetwear style",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "sg-main", x: 250, y: 260, width: 240, height: 50, scaleX: 1, scaleY: 1, rotation: -0.05, zIndex: 1, text: "FEARLESS", fontFamily: "Black Ops One", fontSize: 42, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: { offsetX: 3, offsetY: 3, blur: 0, color: "#7C3AED" }, outline: null, arcRadius: 0 },
      { type: "text", id: "sg-sub", x: 250, y: 310, width: 180, height: 18, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "STAY TRUE TO YOURSELF", fontFamily: "Space Grotesk", fontSize: 10, fill: "#94A3B8", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "street-oversized",
    name: "Oversized Logo",
    category: "streetwear",
    description: "Large centered logo style",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "so-hex", x: 250, y: 275, width: 160, height: 160, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "hexagon", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "so-text", x: 250, y: 270, width: 100, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "ZM", fontFamily: "Titan One", fontSize: 48, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "so-sub", x: 250, y: 310, width: 100, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "COLLECTIVE", fontFamily: "Inter", fontSize: 8, fill: "#94A3B8", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Extra: South Africa themed ----
  {
    id: "sa-pride",
    name: "SA Pride",
    category: "graphic",
    description: "South African inspired design",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "sa-r1", x: 250, y: 240, width: 200, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#DE3831", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "sa-r2", x: 250, y: 258, width: 200, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#FFFFFF", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "sa-r3", x: 250, y: 276, width: 200, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#007A4D", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "sa-r4", x: 250, y: 294, width: 200, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, shapeType: "rectangle", fill: "#FFB612", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "sa-r5", x: 250, y: 312, width: 200, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 5, shapeType: "rectangle", fill: "#002395", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "sa-r6", x: 250, y: 330, width: 200, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 6, shapeType: "rectangle", fill: "#000000", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "sa-text", x: 250, y: 370, width: 200, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 7, text: "SOUTH AFRICA", fontFamily: "Montserrat", fontSize: 20, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Minimal quote ----
  {
    id: "typo-quote",
    name: "Quote Card",
    category: "typography",
    description: "Inspirational quote layout",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "text", id: "tq-quote", x: 250, y: 260, width: 220, height: 50, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "Be the change\nyou wish to see", fontFamily: "Lora", fontSize: 22, fill: "#1E293B", fontWeight: "normal", fontStyle: "italic", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "shape", id: "tq-line", x: 250, y: 305, width: 40, height: 2, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "line", fill: "#7C3AED", stroke: "#7C3AED", strokeWidth: 2, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "tq-author", x: 250, y: 325, width: 160, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "— Gandhi", fontFamily: "Inter", fontSize: 12, fill: "#94A3B8", fontWeight: "normal", fontStyle: "normal", letterSpacing: 1, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Heart graphic ----
  {
    id: "graphic-heart",
    name: "Love Design",
    category: "graphic",
    description: "Heart shape with text overlay",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "gh-heart", x: 250, y: 270, width: 140, height: 140, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "heart", fill: "#EC4899", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "gh-city", x: 250, y: 275, width: 100, height: 25, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "CPT", fontFamily: "Bebas Neue", fontSize: 36, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Streetwear drip ----
  {
    id: "street-drip",
    name: "Drip Culture",
    category: "streetwear",
    description: "Street culture aesthetic",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "sd-main", x: 250, y: 255, width: 240, height: 45, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "DRIP", fontFamily: "Rubik Mono One", fontSize: 52, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: { width: 2, color: "#EC4899" }, arcRadius: 0 },
      { type: "text", id: "sd-sub", x: 250, y: 300, width: 160, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "CULTURE", fontFamily: "Space Grotesk", fontSize: 14, fill: "#EC4899", fontWeight: "bold", fontStyle: "normal", letterSpacing: 10, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
];
