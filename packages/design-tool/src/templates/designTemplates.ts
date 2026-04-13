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
  | "streetwear"
  | "nature"
  | "motivational";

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
  { id: "nature", label: "Nature" },
  { id: "motivational", label: "Motivational" },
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

  // ---- Nature ----
  {
    id: "nature-mountain",
    name: "Mountain Peak",
    category: "nature",
    description: "Minimalist mountain silhouette",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "nm-tri1", x: 250, y: 240, width: 120, height: 100, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "triangle", fill: "#94A3B8", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "nm-tri2", x: 220, y: 255, width: 80, height: 70, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "triangle", fill: "#64748B", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "nm-text", x: 250, y: 310, width: 140, height: 20, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "EXPLORE MORE", fontFamily: "Montserrat", fontSize: 14, fill: "#E2E8F0", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "nature-sunrise",
    name: "Sunrise",
    category: "nature",
    description: "Warm sunrise colour palette",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "ns-sun", x: 250, y: 230, width: 60, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "circle", fill: "#F59E0B", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "ns-r1", x: 250, y: 265, width: 140, height: 8, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#DC2626", stroke: "", strokeWidth: 0, cornerRadius: 4, points: 5, arrowHead: "none" },
      { type: "shape", id: "ns-r2", x: 250, y: 278, width: 120, height: 8, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#F97316", stroke: "", strokeWidth: 0, cornerRadius: 4, points: 5, arrowHead: "none" },
      { type: "shape", id: "ns-r3", x: 250, y: 291, width: 100, height: 8, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, shapeType: "rectangle", fill: "#FBBF24", stroke: "", strokeWidth: 0, cornerRadius: 4, points: 5, arrowHead: "none" },
      { type: "text", id: "ns-text", x: 250, y: 320, width: 120, height: 18, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 5, text: "NEW DAY", fontFamily: "Righteous", fontSize: 16, fill: "#F59E0B", fontWeight: "bold", fontStyle: "normal", letterSpacing: 3, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Motivational ----
  {
    id: "motiv-hustle",
    name: "Hustle Hard",
    category: "motivational",
    description: "Bold motivational statement",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "mh-main", x: 250, y: 220, width: 140, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "HUSTLE", fontFamily: "Anton", fontSize: 36, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "shape", id: "mh-line", x: 250, y: 245, width: 80, height: 3, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#F59E0B", stroke: "", strokeWidth: 0, cornerRadius: 2, points: 5, arrowHead: "none" },
      { type: "text", id: "mh-sub", x: 250, y: 270, width: 140, height: 20, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "until your idols\nbecome your rivals", fontFamily: "Lora", fontSize: 12, fill: "#94A3B8", fontWeight: "normal", fontStyle: "italic", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "motiv-grind",
    name: "Daily Grind",
    category: "motivational",
    description: "Clean motivational layout",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "text", id: "mg-line1", x: 250, y: 210, width: 140, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "RISE", fontFamily: "Bebas Neue", fontSize: 28, fill: "#1E293B", fontWeight: "bold", fontStyle: "normal", letterSpacing: 8, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "mg-line2", x: 250, y: 238, width: 140, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "GRIND", fontFamily: "Bebas Neue", fontSize: 28, fill: "#7C3AED", fontWeight: "bold", fontStyle: "normal", letterSpacing: 8, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "mg-line3", x: 250, y: 266, width: 140, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "SHINE", fontFamily: "Bebas Neue", fontSize: 28, fill: "#1E293B", fontWeight: "bold", fontStyle: "normal", letterSpacing: 8, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "motiv-believe",
    name: "Believe",
    category: "motivational",
    description: "Elegant inspirational quote",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "mb-quote", x: 250, y: 215, width: 140, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "\"", fontFamily: "Playfair Display", fontSize: 48, fill: "#7C3AED", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "mb-text", x: 250, y: 255, width: 130, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "believe in\nyourself", fontFamily: "Lora", fontSize: 18, fill: "#E2E8F0", fontWeight: "normal", fontStyle: "italic", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "shape", id: "mb-line", x: 250, y: 290, width: 40, height: 2, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "line", fill: "#7C3AED", stroke: "#7C3AED", strokeWidth: 2, cornerRadius: 0, points: 5, arrowHead: "none" },
    ],
  },

  // ---- More Streetwear ----
  {
    id: "street-box-logo",
    name: "Box Logo",
    category: "streetwear",
    description: "Supreme-style box logo",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "bl-box", x: 250, y: 250, width: 130, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#DC2626", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "bl-text", x: 250, y: 250, width: 120, height: 28, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "YOUR BRAND", fontFamily: "Inter", fontSize: 16, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "italic", letterSpacing: 1, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- More Graphics ----
  {
    id: "graphic-circles",
    name: "Overlapping Circles",
    category: "graphic",
    description: "Modern circle composition",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "gc-c1", x: 230, y: 240, width: 60, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "circle", fill: "rgba(124,58,237,0.6)", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "gc-c2", x: 260, y: 240, width: 60, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "circle", fill: "rgba(236,72,153,0.6)", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "gc-c3", x: 245, y: 265, width: 60, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "circle", fill: "rgba(245,158,11,0.6)", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "gc-text", x: 250, y: 315, width: 120, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "CREATIVE", fontFamily: "Space Grotesk", fontSize: 12, fill: "#475569", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- More Vintage ----
  {
    id: "vintage-ribbon",
    name: "Ribbon Banner",
    category: "vintage",
    description: "Classic ribbon banner style",
    tshirtColor: "#2C3E50",
    objects: [
      { type: "shape", id: "vr-banner", x: 250, y: 245, width: 140, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#D4A574", stroke: "", strokeWidth: 0, cornerRadius: 2, points: 5, arrowHead: "none" },
      { type: "text", id: "vr-text", x: 250, y: 245, width: 130, height: 22, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "HAND CRAFTED", fontFamily: "Playfair Display", fontSize: 14, fill: "#2C3E50", fontWeight: "bold", fontStyle: "normal", letterSpacing: 3, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "vr-year", x: 250, y: 275, width: 100, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "Since 2024", fontFamily: "Lora", fontSize: 11, fill: "#D4A574", fontWeight: "normal", fontStyle: "italic", letterSpacing: 1, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- More Minimalist ----
  {
    id: "minimal-mono",
    name: "Mono Stamp",
    category: "minimalist",
    description: "Single letter with border",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "mm-border", x: 250, y: 250, width: 80, height: 80, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "circle", fill: "transparent", stroke: "#1A1A1A", strokeWidth: 2, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "mm-letter", x: 250, y: 250, width: 50, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "A", fontFamily: "Playfair Display", fontSize: 36, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Afrofuturism ----
  {
    id: "afro-future",
    name: "Afro Future",
    category: "graphic",
    description: "Bold Afrofuturism geometric design",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "af-hex", x: 250, y: 220, width: 120, height: 120, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "hexagon", fill: "transparent", stroke: "#FFD700", strokeWidth: 2, cornerRadius: 0, points: 6, arrowHead: "none" },
      { type: "shape", id: "af-tri", x: 250, y: 220, width: 60, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "triangle", fill: "#FFD700", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 3, arrowHead: "none" },
      { type: "text", id: "af-text", x: 250, y: 295, width: 140, height: 20, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "AFRO FUTURE", fontFamily: "Orbitron", fontSize: 14, fill: "#FFD700", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Zulu Shield ----
  {
    id: "sa-zulu-shield",
    name: "Zulu Spirit",
    category: "graphic",
    description: "Traditional Zulu-inspired pattern",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "zs-diamond1", x: 250, y: 210, width: 80, height: 80, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "diamond", fill: "#DC2626", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 4, arrowHead: "none" },
      { type: "shape", id: "zs-diamond2", x: 250, y: 210, width: 50, height: 50, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "diamond", fill: "#FFD700", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 4, arrowHead: "none" },
      { type: "shape", id: "zs-diamond3", x: 250, y: 210, width: 24, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "diamond", fill: "#007A4D", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 4, arrowHead: "none" },
      { type: "text", id: "zs-text", x: 250, y: 275, width: 130, height: 20, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "ZULU SPIRIT", fontFamily: "Oswald", fontSize: 18, fill: "#FFD700", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Coffee Culture ----
  {
    id: "typo-coffee",
    name: "Coffee Club",
    category: "typography",
    description: "Cozy coffee-lover layout",
    tshirtColor: "#2C3E50",
    objects: [
      { type: "text", id: "cc-emoji", x: 250, y: 200, width: 40, height: 36, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "☕", fontFamily: "Inter", fontSize: 32, fill: "#D4A574", fontWeight: "normal", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "cc-main", x: 250, y: 240, width: 140, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "BUT FIRST", fontFamily: "Bebas Neue", fontSize: 28, fill: "#E8D5B7", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "cc-sub", x: 250, y: 270, width: 100, height: 22, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "coffee", fontFamily: "Dancing Script", fontSize: 24, fill: "#D4A574", fontWeight: "normal", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Pixel Art ----
  {
    id: "retro-pixel",
    name: "Pixel Heart",
    category: "retro",
    description: "Retro pixel-art heart composition",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "px-r1", x: 235, y: 215, width: 16, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#EC4899", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "px-r2", x: 265, y: 215, width: 16, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#EC4899", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "px-r3", x: 250, y: 230, width: 48, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#EC4899", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "px-r4", x: 250, y: 246, width: 32, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, shapeType: "rectangle", fill: "#EC4899", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "px-r5", x: 250, y: 262, width: 16, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 5, shapeType: "rectangle", fill: "#EC4899", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "px-text", x: 250, y: 295, width: 100, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 6, text: "GAME OVER", fontFamily: "JetBrains Mono", fontSize: 12, fill: "#EC4899", fontWeight: "bold", fontStyle: "normal", letterSpacing: 3, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Gradient Stack ----
  {
    id: "motiv-power",
    name: "Power Words",
    category: "motivational",
    description: "Gradient stacked power words",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "pw-1", x: 250, y: 195, width: 130, height: 28, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "FOCUS", fontFamily: "Anton", fontSize: 30, fill: "#7C3AED", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "pw-2", x: 250, y: 225, width: 130, height: 28, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "BUILD", fontFamily: "Anton", fontSize: 30, fill: "#A855F7", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "pw-3", x: 250, y: 255, width: 130, height: 28, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "WIN", fontFamily: "Anton", fontSize: 30, fill: "#D946EF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Varsity ----
  {
    id: "sports-varsity",
    name: "Varsity Letter",
    category: "sports",
    description: "College varsity letter style",
    tshirtColor: "#1E3A5F",
    objects: [
      { type: "text", id: "sv-letter", x: 250, y: 220, width: 80, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "Z", fontFamily: "Archivo Black", fontSize: 64, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: { width: 3, color: "#F59E0B" }, arcRadius: 0 },
      { type: "text", id: "sv-sub", x: 250, y: 270, width: 120, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "VARSITY", fontFamily: "Inter", fontSize: 11, fill: "#F59E0B", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Aesthetic Wave ----
  {
    id: "street-wave",
    name: "Wave Aesthetic",
    category: "streetwear",
    description: "Vaporwave aesthetic style",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "sw-main", x: 250, y: 215, width: 140, height: 36, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "WAVE", fontFamily: "Bungee", fontSize: 36, fill: "#00FFD1", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: { offsetX: 2, offsetY: 2, blur: 0, color: "#FF6B9D" }, outline: null, arcRadius: 0 },
      { type: "shape", id: "sw-line1", x: 250, y: 245, width: 100, height: 3, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#FF6B9D", stroke: "", strokeWidth: 0, cornerRadius: 2, points: 5, arrowHead: "none" },
      { type: "shape", id: "sw-line2", x: 250, y: 253, width: 80, height: 3, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#00FFD1", stroke: "", strokeWidth: 0, cornerRadius: 2, points: 5, arrowHead: "none" },
      { type: "text", id: "sw-sub", x: 250, y: 280, width: 120, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "永遠に", fontFamily: "Inter", fontSize: 12, fill: "#FF6B9D", fontWeight: "normal", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Mandala ----
  {
    id: "nature-mandala",
    name: "Mandala Circle",
    category: "nature",
    description: "Concentric circles mandala pattern",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "md-c1", x: 250, y: 225, width: 120, height: 120, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "circle", fill: "transparent", stroke: "#E2E8F0", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "md-c2", x: 250, y: 225, width: 90, height: 90, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "circle", fill: "transparent", stroke: "#94A3B8", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "md-c3", x: 250, y: 225, width: 60, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "circle", fill: "transparent", stroke: "#64748B", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "md-c4", x: 250, y: 225, width: 30, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, shapeType: "circle", fill: "#E2E8F0", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "md-text", x: 250, y: 300, width: 100, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 5, text: "PEACE", fontFamily: "Montserrat", fontSize: 12, fill: "#E2E8F0", fontWeight: "bold", fontStyle: "normal", letterSpacing: 8, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Cape Town ----
  {
    id: "sa-capetown",
    name: "Cape Town Love",
    category: "graphic",
    description: "Table Mountain silhouette tribute",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "ct-mtn", x: 250, y: 230, width: 140, height: 50, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#64748B", stroke: "", strokeWidth: 0, cornerRadius: 2, points: 5, arrowHead: "none" },
      { type: "shape", id: "ct-sun", x: 250, y: 195, width: 40, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "circle", fill: "#F59E0B", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "ct-city", x: 250, y: 275, width: 130, height: 20, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "CAPE TOWN", fontFamily: "Oswald", fontSize: 18, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "ct-sub", x: 250, y: 295, width: 100, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "South Africa", fontFamily: "Lora", fontSize: 11, fill: "#94A3B8", fontWeight: "normal", fontStyle: "italic", letterSpacing: 1, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Minimal Arrow ----
  {
    id: "minimal-arrow",
    name: "Arrow Up",
    category: "minimalist",
    description: "Minimal upward arrow with text",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "ma-tri", x: 250, y: 210, width: 30, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "triangle", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 3, arrowHead: "none" },
      { type: "shape", id: "ma-line", x: 250, y: 240, width: 4, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "ma-text", x: 250, y: 285, width: 100, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "ONWARD", fontFamily: "Space Grotesk", fontSize: 12, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Joburg ----
  {
    id: "sa-joburg",
    name: "Jozi Vibes",
    category: "graphic",
    description: "Johannesburg city pride",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "jb-main", x: 250, y: 215, width: 120, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "JOZI", fontFamily: "Anton", fontSize: 42, fill: "#FFD700", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "shape", id: "jb-line", x: 250, y: 245, width: 80, height: 3, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#FFD700", stroke: "", strokeWidth: 0, cornerRadius: 2, points: 5, arrowHead: "none" },
      { type: "text", id: "jb-sub", x: 250, y: 270, width: 130, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "City of Gold", fontFamily: "Dancing Script", fontSize: 16, fill: "#F59E0B", fontWeight: "normal", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Gamer Tag ----
  {
    id: "retro-gamer",
    name: "Gamer Tag",
    category: "retro",
    description: "Gaming-inspired neon tag",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "gt-bg", x: 250, y: 225, width: 140, height: 50, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "rgba(124,58,237,0.3)", stroke: "#7C3AED", strokeWidth: 2, cornerRadius: 8, points: 5, arrowHead: "none" },
      { type: "text", id: "gt-tag", x: 250, y: 220, width: 120, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "PLAYER 1", fontFamily: "Orbitron", fontSize: 18, fill: "#00FFD1", fontWeight: "bold", fontStyle: "normal", letterSpacing: 3, textAlign: "center", shadow: { offsetX: 0, offsetY: 0, blur: 10, color: "#00FFD1" }, outline: null, arcRadius: 0 },
      { type: "text", id: "gt-sub", x: 250, y: 270, width: 100, height: 12, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "PRESS START", fontFamily: "JetBrains Mono", fontSize: 9, fill: "#94A3B8", fontWeight: "normal", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Crown ----
  {
    id: "motiv-crown",
    name: "Crown Royal",
    category: "motivational",
    description: "Crown yourself motivation",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "cr-star1", x: 235, y: 195, width: 14, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "star", fill: "#FFD700", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "cr-star2", x: 250, y: 190, width: 18, height: 18, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "star", fill: "#FFD700", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "cr-star3", x: 265, y: 195, width: 14, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "star", fill: "#FFD700", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "cr-main", x: 250, y: 230, width: 130, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "KING", fontFamily: "Anton", fontSize: 36, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 8, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "cr-sub", x: 250, y: 265, width: 120, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 5, text: "of my own story", fontFamily: "Lora", fontSize: 11, fill: "#94A3B8", fontWeight: "normal", fontStyle: "italic", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Durban ----
  {
    id: "sa-durban",
    name: "Durban Surf",
    category: "graphic",
    description: "Durban beach vibes design",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "db-wave1", x: 250, y: 240, width: 140, height: 8, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#0EA5E9", stroke: "", strokeWidth: 0, cornerRadius: 4, points: 5, arrowHead: "none" },
      { type: "shape", id: "db-wave2", x: 250, y: 252, width: 120, height: 8, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#38BDF8", stroke: "", strokeWidth: 0, cornerRadius: 4, points: 5, arrowHead: "none" },
      { type: "shape", id: "db-wave3", x: 250, y: 264, width: 100, height: 8, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#7DD3FC", stroke: "", strokeWidth: 0, cornerRadius: 4, points: 5, arrowHead: "none" },
      { type: "text", id: "db-main", x: 250, y: 210, width: 130, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "DURBAN", fontFamily: "Righteous", fontSize: 24, fill: "#0369A1", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "db-sub", x: 250, y: 290, width: 80, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 5, text: "SURF CO.", fontFamily: "Inter", fontSize: 10, fill: "#0EA5E9", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  // ---- Crosshair ----
  {
    id: "minimal-cross",
    name: "Crosshair Focus",
    category: "minimalist",
    description: "Precise crosshair with word",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "cx-circ", x: 250, y: 230, width: 80, height: 80, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "circle", fill: "transparent", stroke: "#FFFFFF", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "cx-h", x: 250, y: 230, width: 100, height: 1, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "line", fill: "#FFFFFF", stroke: "#FFFFFF", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "cx-v", x: 250, y: 230, width: 1, height: 100, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#FFFFFF", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "cx-text", x: 250, y: 290, width: 100, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "LOCKED IN", fontFamily: "Space Grotesk", fontSize: 11, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  /* ===== Added: 50 templates (batch 1 — vintage) ===== */
  {
    id: "n1-vintage-est",
    name: "Established Stamp",
    category: "vintage",
    description: "Two-line stamp with year",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n1a", x: 250, y: 250, width: 200, height: 22, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "EST. 1994", fontFamily: "Bebas Neue", fontSize: 22, fill: "#E8D5B7", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n1b", x: 250, y: 290, width: 220, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "ORIGINAL GOODS", fontFamily: "Playfair Display", fontSize: 22, fill: "#E8D5B7", fontWeight: "bold", fontStyle: "italic", letterSpacing: 3, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n2-vintage-shield",
    name: "Heritage Shield",
    category: "vintage",
    description: "Shield-style monogram emblem",
    tshirtColor: "#2C3E50",
    objects: [
      { type: "shape", id: "n2a", x: 250, y: 280, width: 160, height: 200, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "transparent", stroke: "#D4A574", strokeWidth: 3, cornerRadius: 16, points: 5, arrowHead: "none" },
      { type: "text", id: "n2b", x: 250, y: 280, width: 100, height: 80, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "Z", fontFamily: "Playfair Display", fontSize: 78, fill: "#D4A574", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n3-vintage-arch",
    name: "Arched Wordmark",
    category: "vintage",
    description: "Arched headline over a thin rule",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n3a", x: 250, y: 250, width: 240, height: 36, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "OLD WORLD", fontFamily: "Playfair Display", fontSize: 32, fill: "#E8D5B7", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 80 },
      { type: "shape", id: "n3b", x: 250, y: 290, width: 120, height: 1, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "line", fill: "#E8D5B7", stroke: "#E8D5B7", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n3c", x: 250, y: 310, width: 200, height: 18, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "since the beginning", fontFamily: "Lora", fontSize: 12, fill: "#E8D5B7", fontWeight: "normal", fontStyle: "italic", letterSpacing: 2, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n4-vintage-circle",
    name: "Circle Crest",
    category: "vintage",
    description: "Round crest with center monogram",
    tshirtColor: "#2C3E50",
    objects: [
      { type: "shape", id: "n4a", x: 250, y: 280, width: 200, height: 200, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "circle", fill: "transparent", stroke: "#E8D5B7", strokeWidth: 4, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n4b", x: 250, y: 280, width: 170, height: 170, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "circle", fill: "transparent", stroke: "#E8D5B7", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n4c", x: 250, y: 280, width: 120, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "ZP", fontFamily: "Playfair Display", fontSize: 56, fill: "#E8D5B7", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n5-vintage-banner",
    name: "Ribbon Banner",
    category: "vintage",
    description: "Wordmark over an underline ribbon",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n5a", x: 250, y: 260, width: 240, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "MADE WITH PRIDE", fontFamily: "Oswald", fontSize: 26, fill: "#D4A574", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "shape", id: "n5b", x: 250, y: 296, width: 200, height: 18, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#D4A574", stroke: "", strokeWidth: 0, cornerRadius: 4, points: 5, arrowHead: "none" },
      { type: "text", id: "n5c", x: 250, y: 296, width: 200, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "SOUTH AFRICA", fontFamily: "Oswald", fontSize: 11, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n6-vintage-script",
    name: "Script & Stars",
    category: "vintage",
    description: "Cursive headline with star accents",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "n6a", x: 200, y: 270, width: 14, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "star", fill: "#D4A574", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n6b", x: 300, y: 270, width: 14, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "star", fill: "#D4A574", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n6c", x: 250, y: 290, width: 240, height: 50, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "Authentic", fontFamily: "Dancing Script", fontSize: 48, fill: "#D4A574", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  /* batch 2 — minimalist */
  {
    id: "n7-min-dot",
    name: "Single Dot",
    category: "minimalist",
    description: "One word, one dot",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "n7a", x: 250, y: 250, width: 8, height: 8, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "circle", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n7b", x: 250, y: 290, width: 200, height: 28, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "quiet", fontFamily: "Inter", fontSize: 22, fill: "#1A1A1A", fontWeight: "normal", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n8-min-stack",
    name: "Tiny Stack",
    category: "minimalist",
    description: "Two short words, stacked",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n8a", x: 250, y: 270, width: 220, height: 26, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "STAY", fontFamily: "Space Grotesk", fontSize: 24, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 8, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n8b", x: 250, y: 300, width: 220, height: 26, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "WEIRD", fontFamily: "Space Grotesk", fontSize: 24, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 8, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n9-min-bar",
    name: "Top & Bottom Bar",
    category: "minimalist",
    description: "Word framed by two thin bars",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "n9a", x: 250, y: 252, width: 90, height: 2, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n9b", x: 250, y: 280, width: 200, height: 28, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "FOCUS", fontFamily: "Inter", fontSize: 26, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "shape", id: "n9c", x: 250, y: 308, width: 90, height: 2, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
    ],
  },
  {
    id: "n10-min-square",
    name: "Square Outline",
    category: "minimalist",
    description: "Bordered square with single word",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "n10a", x: 250, y: 280, width: 140, height: 140, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "transparent", stroke: "#FFFFFF", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n10b", x: 250, y: 280, width: 120, height: 28, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "MOOD", fontFamily: "Inter", fontSize: 22, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n11-min-arrow",
    name: "Arrow Direction",
    category: "minimalist",
    description: "Forward arrow under bold word",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "text", id: "n11a", x: 250, y: 270, width: 220, height: 32, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "FORWARD", fontFamily: "Space Grotesk", fontSize: 28, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "shape", id: "n11b", x: 250, y: 305, width: 60, height: 2, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "line", fill: "#1A1A1A", stroke: "#1A1A1A", strokeWidth: 2, cornerRadius: 0, points: 5, arrowHead: "end" },
    ],
  },
  {
    id: "n12-min-dotrow",
    name: "Three Dots",
    category: "minimalist",
    description: "Word with three dot accent",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n12a", x: 250, y: 270, width: 220, height: 28, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "patience", fontFamily: "Inter", fontSize: 22, fill: "#FFFFFF", fontWeight: "normal", fontStyle: "italic", letterSpacing: 3, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "shape", id: "n12b", x: 234, y: 304, width: 6, height: 6, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "circle", fill: "#FFFFFF", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n12c", x: 250, y: 304, width: 6, height: 6, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "circle", fill: "#FFFFFF", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n12d", x: 266, y: 304, width: 6, height: 6, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, shapeType: "circle", fill: "#FFFFFF", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
    ],
  },

  /* batch 3 — typography */
  {
    id: "n13-typo-mega",
    name: "Mega Headline",
    category: "typography",
    description: "Single oversized word",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n13a", x: 250, y: 280, width: 260, height: 80, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "BOLD", fontFamily: "Anton", fontSize: 92, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n14-typo-split",
    name: "Two-Tone Split",
    category: "typography",
    description: "Two words, contrasting colours",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "text", id: "n14a", x: 250, y: 260, width: 240, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "GOOD", fontFamily: "Bebas Neue", fontSize: 48, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n14b", x: 250, y: 305, width: 240, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "VIBES", fontFamily: "Bebas Neue", fontSize: 48, fill: "#7C3AED", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n15-typo-script-bold",
    name: "Script Over Bold",
    category: "typography",
    description: "Cursive over a bold caption",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n15a", x: 250, y: 260, width: 240, height: 50, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "hustle", fontFamily: "Dancing Script", fontSize: 48, fill: "#F59E0B", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n15b", x: 250, y: 310, width: 240, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "EVERY DAMN DAY", fontFamily: "Anton", fontSize: 22, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n16-typo-letter",
    name: "Single Letter",
    category: "typography",
    description: "One huge letter, full impact",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "text", id: "n16a", x: 250, y: 280, width: 200, height: 200, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "Z", fontFamily: "Archivo Black", fontSize: 200, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n17-typo-quote",
    name: "Pull Quote",
    category: "typography",
    description: "Quoted phrase with mark",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n17a", x: 250, y: 250, width: 240, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "\u201C", fontFamily: "Playfair Display", fontSize: 56, fill: "#F59E0B", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n17b", x: 250, y: 300, width: 220, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "do it for you", fontFamily: "Lora", fontSize: 22, fill: "#FFFFFF", fontWeight: "normal", fontStyle: "italic", letterSpacing: 1, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n18-typo-outline",
    name: "Outlined Block",
    category: "typography",
    description: "Outlined letters, hollow look",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n18a", x: 250, y: 280, width: 240, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "NIGHT", fontFamily: "Anton", fontSize: 64, fill: "transparent", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: { width: 2, color: "#FFFFFF" }, arcRadius: 0 },
    ],
  },

  /* batch 4 — graphic */
  {
    id: "n19-gr-target",
    name: "Bullseye",
    category: "graphic",
    description: "Concentric circles with caption",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "n19a", x: 250, y: 260, width: 100, height: 100, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "circle", fill: "transparent", stroke: "#EF4444", strokeWidth: 3, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n19b", x: 250, y: 260, width: 60, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "circle", fill: "transparent", stroke: "#EF4444", strokeWidth: 3, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n19c", x: 250, y: 260, width: 24, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "circle", fill: "#EF4444", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n19d", x: 250, y: 330, width: 200, height: 18, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "ON TARGET", fontFamily: "Space Grotesk", fontSize: 14, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n20-gr-grid",
    name: "Grid Geometry",
    category: "graphic",
    description: "2x2 grid with bold caption",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "n20a", x: 230, y: 240, width: 24, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n20b", x: 270, y: 240, width: 24, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#7C3AED", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n20c", x: 230, y: 280, width: 24, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#7C3AED", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n20d", x: 270, y: 280, width: 24, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, shapeType: "rectangle", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n20e", x: 250, y: 330, width: 220, height: 22, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 5, text: "MIXED MEDIA", fontFamily: "Inter", fontSize: 16, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n21-gr-rays",
    name: "Sun Rays",
    category: "graphic",
    description: "Sunburst centerpiece",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "n21a", x: 250, y: 270, width: 90, height: 90, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "star", fill: "#F59E0B", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 12, arrowHead: "none" },
      { type: "shape", id: "n21b", x: 250, y: 270, width: 40, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "circle", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n21c", x: 250, y: 335, width: 200, height: 22, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "RISE", fontFamily: "Anton", fontSize: 22, fill: "#F59E0B", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n22-gr-arrowup",
    name: "Up Arrow",
    category: "graphic",
    description: "Triangle arrow with caption",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "n22a", x: 250, y: 250, width: 60, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "triangle", fill: "#16A34A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n22b", x: 250, y: 310, width: 220, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "ONLY UP", fontFamily: "Space Grotesk", fontSize: 18, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  /* batch 5 — retro */
  {
    id: "n23-rt-cassette",
    name: "Cassette Block",
    category: "retro",
    description: "80s tape-deck inspired wordmark",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "n23a", x: 250, y: 270, width: 220, height: 90, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "transparent", stroke: "#F472B6", strokeWidth: 3, cornerRadius: 8, points: 5, arrowHead: "none" },
      { type: "text", id: "n23b", x: 250, y: 270, width: 200, height: 38, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "MIXTAPE", fontFamily: "Bebas Neue", fontSize: 38, fill: "#F472B6", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n23c", x: 250, y: 305, width: 180, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "SIDE A \u2022 1989", fontFamily: "Inter", fontSize: 11, fill: "#F472B6", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n24-rt-stripe",
    name: "Sunset Stripes",
    category: "retro",
    description: "80s sunset bands behind text",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "n24a", x: 250, y: 250, width: 220, height: 8, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#F59E0B", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n24b", x: 250, y: 264, width: 220, height: 8, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#EF4444", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n24c", x: 250, y: 278, width: 220, height: 8, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#F472B6", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n24d", x: 250, y: 310, width: 240, height: 32, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "MIAMI '85", fontFamily: "Anton", fontSize: 32, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n25-rt-vinyl",
    name: "Vinyl Spin",
    category: "retro",
    description: "Record disc with caption",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "n25a", x: 250, y: 270, width: 110, height: 110, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "circle", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n25b", x: 250, y: 270, width: 30, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "circle", fill: "#EF4444", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n25c", x: 250, y: 340, width: 220, height: 22, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "ANALOG ONLY", fontFamily: "Bebas Neue", fontSize: 18, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n26-rt-arcade",
    name: "Arcade Glow",
    category: "retro",
    description: "Pixel-style headline",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n26a", x: 250, y: 270, width: 240, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "INSERT COIN", fontFamily: "Righteous", fontSize: 30, fill: "#22D3EE", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n26b", x: 250, y: 305, width: 200, height: 18, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "PRESS START", fontFamily: "Righteous", fontSize: 14, fill: "#22D3EE", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n27-rt-disco",
    name: "Disco Ball",
    category: "retro",
    description: "70s disco vibes",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "n27a", x: 250, y: 260, width: 70, height: 70, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "circle", fill: "#A855F7", stroke: "#F472B6", strokeWidth: 3, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n27b", x: 250, y: 320, width: 240, height: 30, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "DANCE FLOOR", fontFamily: "Pacifico", fontSize: 26, fill: "#F472B6", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  /* batch 6 — sports */
  {
    id: "n28-sp-jersey",
    name: "Player Number",
    category: "sports",
    description: "Big number with name above",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n28a", x: 250, y: 240, width: 200, height: 26, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "MABENA", fontFamily: "Anton", fontSize: 24, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n28b", x: 250, y: 300, width: 200, height: 100, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "10", fontFamily: "Anton", fontSize: 110, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n29-sp-team",
    name: "Team Banner",
    category: "sports",
    description: "Team name + EST. year",
    tshirtColor: "#0F172A",
    objects: [
      { type: "text", id: "n29a", x: 250, y: 250, width: 240, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "WARRIORS", fontFamily: "Bebas Neue", fontSize: 42, fill: "#F59E0B", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "shape", id: "n29b", x: 250, y: 285, width: 140, height: 1, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "line", fill: "#F59E0B", stroke: "#F59E0B", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n29c", x: 250, y: 308, width: 200, height: 18, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "EST. 1998", fontFamily: "Inter", fontSize: 14, fill: "#F59E0B", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n30-sp-shield",
    name: "Sports Shield",
    category: "sports",
    description: "Pentagon crest with letter",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "n30a", x: 250, y: 280, width: 130, height: 160, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "pentagon", fill: "transparent", stroke: "#F59E0B", strokeWidth: 4, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n30b", x: 250, y: 280, width: 80, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "W", fontFamily: "Anton", fontSize: 64, fill: "#F59E0B", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n31-sp-sweat",
    name: "Sweat Equity",
    category: "sports",
    description: "Bold gym headline",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n31a", x: 250, y: 260, width: 240, height: 36, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "NO DAYS", fontFamily: "Anton", fontSize: 36, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n31b", x: 250, y: 300, width: 240, height: 36, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "OFF", fontFamily: "Anton", fontSize: 36, fill: "#EF4444", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n32-sp-stripes",
    name: "Race Stripes",
    category: "sports",
    description: "Two stripes with caption",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "n32a", x: 220, y: 280, width: 6, height: 100, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n32b", x: 280, y: 280, width: 6, height: 100, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n32c", x: 250, y: 280, width: 100, height: 26, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "RUN", fontFamily: "Anton", fontSize: 26, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  /* batch 7 — streetwear */
  {
    id: "n33-sw-jhb",
    name: "JHB Drop",
    category: "streetwear",
    description: "City badge with year",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "n33a", x: 250, y: 270, width: 200, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#EF4444", stroke: "", strokeWidth: 0, cornerRadius: 8, points: 5, arrowHead: "none" },
      { type: "text", id: "n33b", x: 250, y: 270, width: 180, height: 32, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "JHB", fontFamily: "Anton", fontSize: 32, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n33c", x: 250, y: 320, width: 180, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "DROP \u2014 VOL. 01", fontFamily: "Inter", fontSize: 12, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n34-sw-tag",
    name: "Receipt Tag",
    category: "streetwear",
    description: "Receipt-style block of info",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "n34a", x: 250, y: 280, width: 180, height: 140, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "transparent", stroke: "#1A1A1A", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n34b", x: 250, y: 240, width: 160, height: 18, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "RECEIPT #042", fontFamily: "Inter", fontSize: 11, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 3, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n34c", x: 250, y: 280, width: 160, height: 36, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "STREET", fontFamily: "Anton", fontSize: 36, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n34d", x: 250, y: 320, width: 160, height: 16, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "PAID IN FULL", fontFamily: "Inter", fontSize: 11, fill: "#1A1A1A", fontWeight: "normal", fontStyle: "normal", letterSpacing: 3, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n35-sw-zigzag",
    name: "Caution Tape",
    category: "streetwear",
    description: "Yellow strip with bold text",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "n35a", x: 250, y: 280, width: 240, height: 50, scaleX: 1, scaleY: 1, rotation: -6, zIndex: 1, shapeType: "rectangle", fill: "#FACC15", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n35b", x: 250, y: 280, width: 220, height: 30, scaleX: 1, scaleY: 1, rotation: -6, zIndex: 2, text: "DO NOT CROSS", fontFamily: "Anton", fontSize: 26, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n36-sw-spray",
    name: "Spray Tag",
    category: "streetwear",
    description: "Hand-drawn tag look",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "text", id: "n36a", x: 250, y: 280, width: 240, height: 50, scaleX: 1, scaleY: 1, rotation: -4, zIndex: 1, text: "outlaws", fontFamily: "Permanent Marker", fontSize: 48, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n36b", x: 250, y: 320, width: 200, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "ZA", fontFamily: "Permanent Marker", fontSize: 14, fill: "#1A1A1A", fontWeight: "normal", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n37-sw-barcode",
    name: "Bar Code",
    category: "streetwear",
    description: "Stripes mimicking a barcode",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "n37a", x: 220, y: 270, width: 4, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#FFFFFF", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n37b", x: 232, y: 270, width: 2, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#FFFFFF", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n37c", x: 244, y: 270, width: 6, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#FFFFFF", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n37d", x: 258, y: 270, width: 3, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, shapeType: "rectangle", fill: "#FFFFFF", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n37e", x: 270, y: 270, width: 5, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 5, shapeType: "rectangle", fill: "#FFFFFF", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n37f", x: 282, y: 270, width: 2, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 6, shapeType: "rectangle", fill: "#FFFFFF", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n37g", x: 250, y: 320, width: 200, height: 14, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 7, text: "9 78 1234 567890", fontFamily: "Inter", fontSize: 12, fill: "#FFFFFF", fontWeight: "normal", fontStyle: "normal", letterSpacing: 1, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n38-sw-stamp",
    name: "Approved Stamp",
    category: "streetwear",
    description: "Rotated stamp wordmark",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "n38a", x: 250, y: 280, width: 200, height: 100, scaleX: 1, scaleY: 1, rotation: -10, zIndex: 1, shapeType: "rectangle", fill: "transparent", stroke: "#EF4444", strokeWidth: 4, cornerRadius: 4, points: 5, arrowHead: "none" },
      { type: "text", id: "n38b", x: 250, y: 280, width: 180, height: 36, scaleX: 1, scaleY: 1, rotation: -10, zIndex: 2, text: "APPROVED", fontFamily: "Anton", fontSize: 32, fill: "#EF4444", fontWeight: "bold", fontStyle: "normal", letterSpacing: 4, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  /* batch 8 — nature */
  {
    id: "n39-nt-mountain",
    name: "Peak Outline",
    category: "nature",
    description: "Triangle peak with caption",
    tshirtColor: "#0F172A",
    objects: [
      { type: "shape", id: "n39a", x: 250, y: 270, width: 100, height: 80, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "triangle", fill: "transparent", stroke: "#22C55E", strokeWidth: 3, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n39b", x: 250, y: 330, width: 220, height: 22, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "GO HIGHER", fontFamily: "Bebas Neue", fontSize: 22, fill: "#22C55E", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n40-nt-leaf",
    name: "Leaf Mark",
    category: "nature",
    description: "Botanical heart with caption",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "n40a", x: 250, y: 260, width: 60, height: 60, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "heart", fill: "#22C55E", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n40b", x: 250, y: 320, width: 220, height: 24, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "STAY WILD", fontFamily: "Lora", fontSize: 22, fill: "#1A1A1A", fontWeight: "normal", fontStyle: "italic", letterSpacing: 3, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n41-nt-wave",
    name: "Ocean Wave",
    category: "nature",
    description: "Three-line wave + caption",
    tshirtColor: "#0F172A",
    objects: [
      { type: "shape", id: "n41a", x: 250, y: 250, width: 200, height: 2, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "rectangle", fill: "#22D3EE", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n41b", x: 250, y: 262, width: 180, height: 2, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#22D3EE", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n41c", x: 250, y: 274, width: 160, height: 2, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, shapeType: "rectangle", fill: "#22D3EE", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n41d", x: 250, y: 310, width: 220, height: 28, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 4, text: "SALT LIFE", fontFamily: "Bebas Neue", fontSize: 28, fill: "#22D3EE", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n42-nt-sun",
    name: "Half Sun",
    category: "nature",
    description: "Half-circle horizon emblem",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "n42a", x: 250, y: 270, width: 120, height: 120, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "circle", fill: "transparent", stroke: "#F59E0B", strokeWidth: 4, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "shape", id: "n42b", x: 250, y: 290, width: 200, height: 2, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#1A1A1A", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n42c", x: 250, y: 330, width: 220, height: 22, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "GOLDEN HOUR", fontFamily: "Inter", fontSize: 16, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n43-nt-bolt",
    name: "Storm Bolt",
    category: "nature",
    description: "Lightning + caption",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "shape", id: "n43a", x: 250, y: 260, width: 50, height: 90, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "lightning", fill: "#FACC15", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n43b", x: 250, y: 330, width: 220, height: 22, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "ELECTRIC", fontFamily: "Anton", fontSize: 22, fill: "#FACC15", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },

  /* batch 9 — motivational */
  {
    id: "n44-mt-keep",
    name: "Keep Going",
    category: "motivational",
    description: "Two-line affirmation",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n44a", x: 250, y: 260, width: 240, height: 36, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "KEEP", fontFamily: "Anton", fontSize: 38, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n44b", x: 250, y: 305, width: 240, height: 36, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "GOING", fontFamily: "Anton", fontSize: 38, fill: "#22C55E", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n45-mt-self",
    name: "Self Made",
    category: "motivational",
    description: "Bold caps over script",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n45a", x: 250, y: 270, width: 240, height: 40, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "SELF MADE", fontFamily: "Anton", fontSize: 36, fill: "#F59E0B", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n45b", x: 250, y: 312, width: 220, height: 26, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "no shortcuts", fontFamily: "Dancing Script", fontSize: 22, fill: "#FFFFFF", fontWeight: "normal", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n46-mt-grind",
    name: "Quiet Grind",
    category: "motivational",
    description: "Soft headline with line accent",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "text", id: "n46a", x: 250, y: 270, width: 220, height: 28, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "do it quietly", fontFamily: "Lora", fontSize: 22, fill: "#1A1A1A", fontWeight: "normal", fontStyle: "italic", letterSpacing: 1, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "shape", id: "n46b", x: 250, y: 300, width: 80, height: 1, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "line", fill: "#1A1A1A", stroke: "#1A1A1A", strokeWidth: 1, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n46c", x: 250, y: 320, width: 220, height: 18, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "let the work speak", fontFamily: "Inter", fontSize: 12, fill: "#1A1A1A", fontWeight: "normal", fontStyle: "normal", letterSpacing: 3, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n47-mt-faith",
    name: "Faith Over Fear",
    category: "motivational",
    description: "Two-tone affirmation",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n47a", x: 250, y: 260, width: 240, height: 36, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "FAITH OVER", fontFamily: "Bebas Neue", fontSize: 30, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 5, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n47b", x: 250, y: 305, width: 240, height: 50, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "FEAR", fontFamily: "Anton", fontSize: 56, fill: "#7C3AED", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n48-mt-rise",
    name: "Rise & Build",
    category: "motivational",
    description: "Stacked two-word affirmation",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "text", id: "n48a", x: 250, y: 260, width: 240, height: 36, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "RISE", fontFamily: "Anton", fontSize: 40, fill: "#1A1A1A", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "shape", id: "n48b", x: 250, y: 295, width: 60, height: 2, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, shapeType: "rectangle", fill: "#7C3AED", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n48c", x: 250, y: 320, width: 240, height: 36, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3, text: "BUILD", fontFamily: "Anton", fontSize: 40, fill: "#7C3AED", fontWeight: "bold", fontStyle: "normal", letterSpacing: 6, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n49-mt-soft",
    name: "Soft Heart",
    category: "motivational",
    description: "Heart icon with caption",
    tshirtColor: "#FFFFFF",
    objects: [
      { type: "shape", id: "n49a", x: 250, y: 260, width: 50, height: 50, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, shapeType: "heart", fill: "#EC4899", stroke: "", strokeWidth: 0, cornerRadius: 0, points: 5, arrowHead: "none" },
      { type: "text", id: "n49b", x: 250, y: 320, width: 240, height: 26, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "be kind anyway", fontFamily: "Lora", fontSize: 22, fill: "#1A1A1A", fontWeight: "normal", fontStyle: "italic", letterSpacing: 1, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
  {
    id: "n50-mt-now",
    name: "Now or Never",
    category: "motivational",
    description: "Massive single-word headline",
    tshirtColor: "#1A1A1A",
    objects: [
      { type: "text", id: "n50a", x: 250, y: 280, width: 260, height: 80, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1, text: "NOW", fontFamily: "Archivo Black", fontSize: 110, fill: "#FFFFFF", fontWeight: "bold", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
      { type: "text", id: "n50b", x: 250, y: 340, width: 240, height: 18, scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2, text: "or never", fontFamily: "Dancing Script", fontSize: 18, fill: "#F59E0B", fontWeight: "normal", fontStyle: "normal", letterSpacing: 0, textAlign: "center", shadow: null, outline: null, arcRadius: 0 },
    ],
  },
];
