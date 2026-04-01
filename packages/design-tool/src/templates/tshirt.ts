/* ------------------------------------------------------------------ *
 *  T-Shirt template data — silhouette path, color palette & safezone *
 * ------------------------------------------------------------------ */

/** Canvas reference size the paths are authored against. */
export const CANVAS_W = 500;
export const CANVAS_H = 600;
export const MOCKUP_EXPORT_SCALE = 4;
export const MOCKUP_EXPORT_W = CANVAS_W * MOCKUP_EXPORT_SCALE;
export const MOCKUP_EXPORT_H = CANVAS_H * MOCKUP_EXPORT_SCALE;

/**
 * @deprecated — Admin-uploaded mockup images are used instead.
 * Kept as empty array so existing imports don't break at compile time.
 */
export const TSHIRT_PATH: [number, number][] = [];

/**
 * @deprecated — Admin-uploaded mockup images are used instead.
 * Kept as stub so existing imports don't break at compile time.
 */
export const COLLAR = { cx: 250, cy: 62, rx: 0, ry: 0 } as const;

/* ------------------------------------------------------------------ *
 *  Colour palette                                                     *
 * ------------------------------------------------------------------ */

export type TshirtColor = { name: string; hex: string; contrast: string };

export const TSHIRT_COLORS: TshirtColor[] = [
  { name: "Black",    hex: "#1A1A1A", contrast: "#FFFFFF" },
  { name: "White",    hex: "#FFFFFF", contrast: "#333333" },
  { name: "Navy",     hex: "#1B2A4A", contrast: "#FFFFFF" },
  { name: "Red",      hex: "#C0392B", contrast: "#FFFFFF" },
  { name: "Grey",     hex: "#7F8C8D", contrast: "#FFFFFF" },
  { name: "Charcoal", hex: "#2C3E50", contrast: "#FFFFFF" },
  { name: "Olive",    hex: "#556B2F", contrast: "#FFFFFF" },
  { name: "Maroon",   hex: "#6B1C23", contrast: "#FFFFFF" },
  { name: "Royal",    hex: "#2E5DB3", contrast: "#FFFFFF" },
  { name: "Sand",     hex: "#D4C5A9", contrast: "#333333" },
  { name: "Sage",     hex: "#9CAF88", contrast: "#333333" },
  { name: "Pink",     hex: "#E8A0BF", contrast: "#333333" },
];

/* ------------------------------------------------------------------ *
 *  Chest print safezone                                               *
 * ------------------------------------------------------------------ */

export type Rect = { x: number; y: number; width: number; height: number };
export type TshirtSide = "front" | "back";

/**
 * The printable chest area — centred on the torso, sized so designs
 * won't wrap around seams or hit the collar/armpit.
 *
 * It is calibrated to an A4 aspect ratio (1:1.414).
 * Coordinates are relative to the 500x600 reference canvas.
 */
export const FRONT_SAFEZONE: Rect = {
  x: 170,
  y: 110,
  width: 160,
  height: 226,
};

export const BACK_SAFEZONE: Rect = {
  x: 170,
  y: 130,
  width: 160,
  height: 226,
};

export const TSHIRT_SAFEZONES: Record<TshirtSide, Rect> = {
  front: FRONT_SAFEZONE,
  back: BACK_SAFEZONE,
};

/** Default/front safezone kept for compatibility with existing imports. */
export const CHEST_SAFEZONE: Rect = FRONT_SAFEZONE;

export function getSafezoneForSide(side: TshirtSide): Rect {
  return TSHIRT_SAFEZONES[side];
}
