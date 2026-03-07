export type DesignFontOption = {
  label: string;
  family: string;
  cssValue: string;
};

export const DESIGN_FONT_OPTIONS: DesignFontOption[] = [
  { label: "Inter", family: "Inter", cssValue: 'Inter, system-ui, sans-serif' },
  { label: "Poppins", family: "Poppins", cssValue: 'Poppins, system-ui, sans-serif' },
  { label: "Montserrat", family: "Montserrat", cssValue: 'Montserrat, system-ui, sans-serif' },
  { label: "Space Grotesk", family: "Space Grotesk", cssValue: '"Space Grotesk", system-ui, sans-serif' },
  { label: "DM Sans", family: "DM Sans", cssValue: '"DM Sans", system-ui, sans-serif' },
  { label: "Oswald", family: "Oswald", cssValue: 'Oswald, sans-serif' },
  { label: "Playfair Display", family: "Playfair Display", cssValue: '"Playfair Display", serif' },
  { label: "Merriweather", family: "Merriweather", cssValue: 'Merriweather, serif' },
  { label: "Bebas Neue", family: "Bebas Neue", cssValue: '"Bebas Neue", sans-serif' },
  { label: "Pacifico", family: "Pacifico", cssValue: 'Pacifico, cursive' },
  { label: "JetBrains Mono", family: "JetBrains Mono", cssValue: '"JetBrains Mono", monospace' },
];

const GOOGLE_FONT_HREF =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&family=Poppins:wght@400;600;700&family=Montserrat:wght@400;600;700;800&family=Space+Grotesk:wght@400;500;700&family=DM+Sans:wght@400;500;700&family=Oswald:wght@400;500;700&family=Playfair+Display:wght@400;600;700&family=Merriweather:wght@400;700&family=Bebas+Neue&family=Pacifico&family=JetBrains+Mono:wght@400;700&display=swap";

export function ensureGoogleFontsLoaded() {
  if (typeof document === "undefined") return;

  const existing = document.querySelector('link[data-zomieks-design-fonts="true"]');
  if (existing) return;

  const preconnectApi = document.createElement("link");
  preconnectApi.rel = "preconnect";
  preconnectApi.href = "https://fonts.googleapis.com";

  const preconnectStatic = document.createElement("link");
  preconnectStatic.rel = "preconnect";
  preconnectStatic.href = "https://fonts.gstatic.com";
  preconnectStatic.crossOrigin = "";

  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = GOOGLE_FONT_HREF;
  stylesheet.setAttribute("data-zomieks-design-fonts", "true");

  document.head.append(preconnectApi, preconnectStatic, stylesheet);
}