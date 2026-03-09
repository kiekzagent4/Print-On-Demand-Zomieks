/* ------------------------------------------------------------------ *
 *  F20: Multi-Product Templates — product type definitions             *
 * ------------------------------------------------------------------ */

export interface ProductTemplate {
  id: string;
  name: string;
  /** SVG silhouette path (simplified). */
  silhouettePath: string;
  /** Viewbox for the silhouette SVG. */
  viewBox: string;
  /** Print area in canvas coords { x, y, width, height }. */
  printArea: { x: number; y: number; width: number; height: number };
  /** Available colors. */
  colors: { name: string; hex: string }[];
  /** Canvas dimensions. */
  canvasWidth: number;
  canvasHeight: number;
  /** Additional price modifier (added to base). */
  priceModifier: number;
  /** Size options. */
  sizes: string[];
}

export const PRODUCT_TEMPLATES: ProductTemplate[] = [
  {
    id: "tshirt",
    name: "T-Shirt",
    silhouettePath: "M200 50 Q250 10 300 50 L350 60 L370 120 L340 120 L330 90 L330 350 L170 350 L170 90 L160 120 L130 120 L150 60 Z",
    viewBox: "0 0 500 400",
    printArea: { x: 125, y: 75, width: 250, height: 300 },
    canvasWidth: 500,
    canvasHeight: 600,
    colors: [
      { name: "White", hex: "#FFFFFF" },
      { name: "Black", hex: "#1A1A1A" },
      { name: "Navy", hex: "#1E3A5F" },
      { name: "Red", hex: "#DC2626" },
      { name: "Gray", hex: "#6B7280" },
    ],
    priceModifier: 0,
    sizes: ["XS", "S", "M", "L", "XL", "2XL", "3XL"],
  },
  {
    id: "hoodie",
    name: "Hoodie",
    silhouettePath: "M180 60 Q200 30 250 20 Q300 30 320 60 L370 70 L390 140 L360 140 L350 100 L350 380 L150 380 L150 100 L140 140 L110 140 L130 70 Z M220 20 Q250 0 280 20 L270 50 Q250 35 230 50 Z",
    viewBox: "0 0 500 420",
    printArea: { x: 130, y: 80, width: 240, height: 280 },
    canvasWidth: 500,
    canvasHeight: 600,
    colors: [
      { name: "Black", hex: "#1A1A1A" },
      { name: "Gray", hex: "#6B7280" },
      { name: "Navy", hex: "#1E3A5F" },
      { name: "White", hex: "#FFFFFF" },
    ],
    priceModifier: 80,
    sizes: ["S", "M", "L", "XL", "2XL"],
  },
  {
    id: "tank-top",
    name: "Tank Top",
    silhouettePath: "M220 40 Q250 20 280 40 L310 50 L310 350 L190 350 L190 50 Z",
    viewBox: "0 0 500 400",
    printArea: { x: 150, y: 60, width: 200, height: 280 },
    canvasWidth: 500,
    canvasHeight: 600,
    colors: [
      { name: "White", hex: "#FFFFFF" },
      { name: "Black", hex: "#1A1A1A" },
      { name: "Red", hex: "#DC2626" },
    ],
    priceModifier: -20,
    sizes: ["XS", "S", "M", "L", "XL", "2XL"],
  },
  {
    id: "long-sleeve",
    name: "Long Sleeve",
    silhouettePath: "M200 50 Q250 10 300 50 L350 60 L380 250 L340 250 L330 90 L330 350 L170 350 L170 90 L160 250 L120 250 L150 60 Z",
    viewBox: "0 0 500 400",
    printArea: { x: 125, y: 75, width: 250, height: 300 },
    canvasWidth: 500,
    canvasHeight: 600,
    colors: [
      { name: "White", hex: "#FFFFFF" },
      { name: "Black", hex: "#1A1A1A" },
      { name: "Navy", hex: "#1E3A5F" },
    ],
    priceModifier: 30,
    sizes: ["S", "M", "L", "XL", "2XL"],
  },
  {
    id: "tote-bag",
    name: "Tote Bag",
    silhouettePath: "M140 80 L140 380 L360 380 L360 80 Z M180 80 L180 20 M320 80 L320 20",
    viewBox: "0 0 500 420",
    printArea: { x: 150, y: 100, width: 200, height: 260 },
    canvasWidth: 500,
    canvasHeight: 500,
    colors: [
      { name: "Natural", hex: "#F5F0E8" },
      { name: "Black", hex: "#1A1A1A" },
    ],
    priceModifier: 10,
    sizes: ["One Size"],
  },
  {
    id: "mug",
    name: "Mug",
    silhouettePath: "M120 100 L120 320 Q120 340 140 340 L300 340 Q320 340 320 320 L320 100 Z M320 140 Q380 140 380 200 Q380 260 320 260",
    viewBox: "0 0 500 400",
    printArea: { x: 130, y: 110, width: 180, height: 220 },
    canvasWidth: 400,
    canvasHeight: 400,
    colors: [
      { name: "White", hex: "#FFFFFF" },
      { name: "Black", hex: "#1A1A1A" },
    ],
    priceModifier: 20,
    sizes: ["11oz", "15oz"],
  },
];
