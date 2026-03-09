/* ------------------------------------------------------------------ *
 *  Font Pairings — curated headline + body font combinations          *
 * ------------------------------------------------------------------ */

export interface FontPairing {
  name: string;
  heading: { family: string; weight: "normal" | "bold" };
  body: { family: string; weight: "normal" | "bold" };
}

export const FONT_PAIRINGS: FontPairing[] = [
  {
    name: "Bold Impact",
    heading: { family: "Bebas Neue", weight: "bold" },
    body: { family: "Inter", weight: "normal" },
  },
  {
    name: "Elegant Classic",
    heading: { family: "Playfair Display", weight: "bold" },
    body: { family: "Lato", weight: "normal" },
  },
  {
    name: "Modern Clean",
    heading: { family: "Montserrat", weight: "bold" },
    body: { family: "Open Sans", weight: "normal" },
  },
  {
    name: "Street Style",
    heading: { family: "Anton", weight: "bold" },
    body: { family: "Space Grotesk", weight: "normal" },
  },
  {
    name: "Handwritten",
    heading: { family: "Permanent Marker", weight: "normal" },
    body: { family: "Quicksand", weight: "normal" },
  },
  {
    name: "Retro Vibe",
    heading: { family: "Righteous", weight: "bold" },
    body: { family: "DM Sans", weight: "normal" },
  },
  {
    name: "Professional",
    heading: { family: "Oswald", weight: "bold" },
    body: { family: "Merriweather", weight: "normal" },
  },
  {
    name: "Creative Mix",
    heading: { family: "Bungee", weight: "bold" },
    body: { family: "Nunito", weight: "normal" },
  },
  {
    name: "Soft & Elegant",
    heading: { family: "Cormorant Garamond", weight: "bold" },
    body: { family: "Raleway", weight: "normal" },
  },
  {
    name: "Tech Mono",
    heading: { family: "Archivo Black", weight: "bold" },
    body: { family: "JetBrains Mono", weight: "normal" },
  },
];
