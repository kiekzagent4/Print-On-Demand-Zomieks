/* ------------------------------------------------------------------ *
 *  F10: Clipart/SVG Library — curated inline SVGs for design tool     *
 * ------------------------------------------------------------------ */

export type ClipartCategory = "badges" | "borders" | "icons" | "decorative" | "arrows" | "banners";

export interface ClipartItem {
  id: string;
  name: string;
  category: ClipartCategory;
  tags: string[];
  /** SVG path data (d attribute) to be rendered in a viewBox="0 0 100 100" */
  svgPath: string;
  /** Whether fill colors can be replaced by user. */
  colorizable: boolean;
}

export const CLIPART_CATEGORIES: { id: ClipartCategory; label: string }[] = [
  { id: "badges", label: "Badges" },
  { id: "borders", label: "Borders" },
  { id: "icons", label: "Icons" },
  { id: "decorative", label: "Decorative" },
  { id: "arrows", label: "Arrows" },
  { id: "banners", label: "Banners" },
];

export const CLIPART_LIBRARY: ClipartItem[] = [
  // ---- Badges ----
  { id: "badge-circle", name: "Circle Badge", category: "badges", tags: ["circle", "ring", "seal"], colorizable: true,
    svgPath: "M50 5 A45 45 0 1 0 50 95 A45 45 0 1 0 50 5 M50 12 A38 38 0 1 1 50 88 A38 38 0 1 1 50 12" },
  { id: "badge-shield", name: "Shield", category: "badges", tags: ["shield", "crest", "protection"], colorizable: true,
    svgPath: "M50 5 L90 20 L90 55 Q90 80 50 95 Q10 80 10 55 L10 20 Z" },
  { id: "badge-ribbon", name: "Ribbon Badge", category: "badges", tags: ["ribbon", "award", "medal"], colorizable: true,
    svgPath: "M50 5 L70 15 L90 10 L85 30 L95 50 L80 55 L85 75 L65 70 L50 85 L35 70 L15 75 L20 55 L5 50 L15 30 L10 10 L30 15 Z" },
  { id: "badge-hex", name: "Hex Badge", category: "badges", tags: ["hexagon", "modern", "tech"], colorizable: true,
    svgPath: "M50 5 L90 27.5 L90 72.5 L50 95 L10 72.5 L10 27.5 Z" },
  { id: "badge-star", name: "Star Seal", category: "badges", tags: ["star", "seal", "burst"], colorizable: true,
    svgPath: "M50 5 L58 35 L90 35 L64 55 L72 85 L50 67 L28 85 L36 55 L10 35 L42 35 Z" },

  // ---- Borders ----
  { id: "border-simple", name: "Simple Frame", category: "borders", tags: ["frame", "border", "square"], colorizable: true,
    svgPath: "M5 5 H95 V95 H5 Z M10 10 V90 H90 V10 Z" },
  { id: "border-rounded", name: "Rounded Frame", category: "borders", tags: ["frame", "rounded", "soft"], colorizable: true,
    svgPath: "M20 5 H80 Q95 5 95 20 V80 Q95 95 80 95 H20 Q5 95 5 80 V20 Q5 5 20 5 M20 10 Q10 10 10 20 V80 Q10 90 20 90 H80 Q90 90 90 80 V20 Q90 10 80 10 Z" },
  { id: "border-double", name: "Double Frame", category: "borders", tags: ["frame", "double", "classic"], colorizable: true,
    svgPath: "M5 5 H95 V95 H5 Z M8 8 V92 H92 V8 Z M12 12 H88 V88 H12 Z M15 15 V85 H85 V15 Z" },
  { id: "border-deco", name: "Corner Deco", category: "borders", tags: ["corner", "decorative", "ornament"], colorizable: true,
    svgPath: "M5 5 L25 5 L25 10 L10 10 L10 25 L5 25 Z M95 5 L75 5 L75 10 L90 10 L90 25 L95 25 Z M5 95 L25 95 L25 90 L10 90 L10 75 L5 75 Z M95 95 L75 95 L75 90 L90 90 L90 75 L95 75 Z" },

  // ---- Icons ----
  { id: "icon-crown", name: "Crown", category: "icons", tags: ["crown", "king", "royal"], colorizable: true,
    svgPath: "M10 70 L10 40 L30 55 L50 30 L70 55 L90 40 L90 70 Z M10 75 H90 V85 H10 Z" },
  { id: "icon-lightning", name: "Lightning", category: "icons", tags: ["lightning", "bolt", "power", "electric"], colorizable: true,
    svgPath: "M55 5 L25 50 L45 50 L38 95 L75 45 L55 45 Z" },
  { id: "icon-fire", name: "Fire", category: "icons", tags: ["fire", "flame", "hot"], colorizable: true,
    svgPath: "M50 5 Q65 25 65 40 Q75 30 75 45 Q80 55 75 70 Q70 85 50 95 Q30 85 25 70 Q20 55 25 45 Q25 30 35 40 Q35 25 50 5 Z M50 50 Q55 55 55 65 Q55 75 50 80 Q45 75 45 65 Q45 55 50 50 Z" },
  { id: "icon-music", name: "Music Note", category: "icons", tags: ["music", "note", "sound"], colorizable: true,
    svgPath: "M65 10 V65 Q65 80 55 80 Q45 80 45 70 Q45 60 55 60 Q58 60 60 62 V25 L35 32 V75 Q35 90 25 90 Q15 90 15 80 Q15 70 25 70 Q28 70 30 72 V20 Z" },
  { id: "icon-diamond", name: "Diamond Gem", category: "icons", tags: ["diamond", "gem", "luxury"], colorizable: true,
    svgPath: "M50 5 L25 35 L50 95 L75 35 Z M25 35 L50 5 L75 35 M15 35 H85 L50 95 Z" },
  { id: "icon-peace", name: "Peace Sign", category: "icons", tags: ["peace", "symbol", "love"], colorizable: true,
    svgPath: "M50 5 A45 45 0 1 0 50 95 A45 45 0 1 0 50 5 M50 12 A38 38 0 1 1 50 88 A38 38 0 1 1 50 12 M50 12 V88 M50 50 L22 78 M50 50 L78 78" },

  // ---- Decorative ----
  { id: "deco-laurel", name: "Laurel Wreath", category: "decorative", tags: ["laurel", "wreath", "victory", "classic"], colorizable: true,
    svgPath: "M50 85 Q30 80 20 65 Q15 55 18 45 Q20 55 28 60 Q22 50 25 40 Q28 50 32 55 Q28 42 30 30 Q35 42 38 48 Q35 35 38 22 Q42 35 45 42 Q43 30 48 18 Q50 32 50 45 M50 85 Q70 80 80 65 Q85 55 82 45 Q80 55 72 60 Q78 50 75 40 Q72 50 68 55 Q72 42 70 30 Q65 42 62 48 Q65 35 62 22 Q58 35 55 42 Q57 30 52 18 Q50 32 50 45" },
  { id: "deco-scroll", name: "Scroll Banner", category: "decorative", tags: ["scroll", "banner", "ribbon"], colorizable: true,
    svgPath: "M10 35 Q10 25 20 25 H80 Q90 25 90 35 V65 Q90 75 80 75 H20 Q10 75 10 65 Z M15 30 H85 M15 70 H85" },
  { id: "deco-sunburst", name: "Sunburst", category: "decorative", tags: ["sun", "burst", "rays", "retro"], colorizable: true,
    svgPath: "M50 5 L53 40 L80 10 L58 42 L95 30 L60 48 L95 50 L60 52 L95 70 L58 58 L80 90 L53 60 L50 95 L47 60 L20 90 L42 58 L5 70 L40 52 L5 50 L40 48 L5 30 L42 42 L20 10 L47 40 Z" },
  { id: "deco-infinity", name: "Infinity", category: "decorative", tags: ["infinity", "loop", "eternal"], colorizable: true,
    svgPath: "M50 50 Q30 20 15 35 Q0 50 15 65 Q30 80 50 50 Q70 20 85 35 Q100 50 85 65 Q70 80 50 50" },

  // ---- Arrows ----
  { id: "arrow-right", name: "Arrow Right", category: "arrows", tags: ["arrow", "right", "direction"], colorizable: true,
    svgPath: "M10 45 H65 L65 25 L95 50 L65 75 L65 55 H10 Z" },
  { id: "arrow-curved", name: "Curved Arrow", category: "arrows", tags: ["arrow", "curved", "cycle"], colorizable: true,
    svgPath: "M75 25 L85 40 L65 40 Z M80 35 Q80 70 50 75 Q20 80 15 55" },
  { id: "arrow-double", name: "Double Arrow", category: "arrows", tags: ["arrow", "double", "exchange"], colorizable: true,
    svgPath: "M5 35 L25 20 L25 30 H75 L75 20 L95 35 L75 50 L75 40 H25 L25 50 Z M5 65 L25 50 L25 60 H75 L75 50 L95 65 L75 80 L75 70 H25 L25 80 Z" },

  // ---- Banners ----
  { id: "banner-ribbon", name: "Ribbon Banner", category: "banners", tags: ["banner", "ribbon", "title"], colorizable: true,
    svgPath: "M5 35 L15 35 L15 25 L25 35 H75 L85 25 L85 35 L95 35 L85 50 L95 65 L85 65 L85 75 L75 65 H25 L15 75 L15 65 L5 65 L15 50 Z" },
  { id: "banner-wave", name: "Wave Banner", category: "banners", tags: ["banner", "wave", "flowing"], colorizable: true,
    svgPath: "M5 35 Q25 25 50 35 Q75 45 95 35 V65 Q75 55 50 65 Q25 75 5 65 Z" },
  { id: "banner-fold", name: "Folded Banner", category: "banners", tags: ["banner", "fold", "classic"], colorizable: true,
    svgPath: "M10 30 H90 V70 H10 Z M5 35 L10 30 L10 50 Z M95 35 L90 30 L90 50 Z" },
];
