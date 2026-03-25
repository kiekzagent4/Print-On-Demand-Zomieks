export type DesignFontOption = {
  label: string;
  family: string;
  cssValue: string;
  category?: "sans" | "serif" | "display" | "handwriting" | "mono";
};

export const DESIGN_FONT_OPTIONS: DesignFontOption[] = [
  // Sans-serif
  { label: "Inter", family: "Inter", cssValue: 'Inter, system-ui, sans-serif', category: "sans" },
  { label: "Poppins", family: "Poppins", cssValue: 'Poppins, system-ui, sans-serif', category: "sans" },
  { label: "Montserrat", family: "Montserrat", cssValue: 'Montserrat, system-ui, sans-serif', category: "sans" },
  { label: "Space Grotesk", family: "Space Grotesk", cssValue: '"Space Grotesk", system-ui, sans-serif', category: "sans" },
  { label: "DM Sans", family: "DM Sans", cssValue: '"DM Sans", system-ui, sans-serif', category: "sans" },
  { label: "Oswald", family: "Oswald", cssValue: 'Oswald, sans-serif', category: "sans" },
  { label: "Raleway", family: "Raleway", cssValue: 'Raleway, sans-serif', category: "sans" },
  { label: "Open Sans", family: "Open Sans", cssValue: '"Open Sans", sans-serif', category: "sans" },
  { label: "Lato", family: "Lato", cssValue: 'Lato, sans-serif', category: "sans" },
  { label: "Roboto", family: "Roboto", cssValue: 'Roboto, sans-serif', category: "sans" },
  { label: "Nunito", family: "Nunito", cssValue: 'Nunito, sans-serif', category: "sans" },
  { label: "Work Sans", family: "Work Sans", cssValue: '"Work Sans", sans-serif', category: "sans" },
  { label: "Quicksand", family: "Quicksand", cssValue: 'Quicksand, sans-serif', category: "sans" },

  // Serif
  { label: "Playfair Display", family: "Playfair Display", cssValue: '"Playfair Display", serif', category: "serif" },
  { label: "Merriweather", family: "Merriweather", cssValue: 'Merriweather, serif', category: "serif" },
  { label: "Lora", family: "Lora", cssValue: 'Lora, serif', category: "serif" },
  { label: "Libre Baskerville", family: "Libre Baskerville", cssValue: '"Libre Baskerville", serif', category: "serif" },
  { label: "Cormorant Garamond", family: "Cormorant Garamond", cssValue: '"Cormorant Garamond", serif', category: "serif" },

  // Display
  { label: "Bebas Neue", family: "Bebas Neue", cssValue: '"Bebas Neue", sans-serif', category: "display" },
  { label: "Anton", family: "Anton", cssValue: 'Anton, sans-serif', category: "display" },
  { label: "Righteous", family: "Righteous", cssValue: 'Righteous, sans-serif', category: "display" },
  { label: "Archivo Black", family: "Archivo Black", cssValue: '"Archivo Black", sans-serif', category: "display" },
  { label: "Rubik Mono One", family: "Rubik Mono One", cssValue: '"Rubik Mono One", sans-serif', category: "display" },
  { label: "Bungee", family: "Bungee", cssValue: 'Bungee, sans-serif', category: "display" },
  { label: "Titan One", family: "Titan One", cssValue: '"Titan One", sans-serif', category: "display" },
  { label: "Black Ops One", family: "Black Ops One", cssValue: '"Black Ops One", sans-serif', category: "display" },

  // Handwriting / Script
  { label: "Pacifico", family: "Pacifico", cssValue: 'Pacifico, cursive', category: "handwriting" },
  { label: "Dancing Script", family: "Dancing Script", cssValue: '"Dancing Script", cursive', category: "handwriting" },
  { label: "Satisfy", family: "Satisfy", cssValue: 'Satisfy, cursive', category: "handwriting" },
  { label: "Permanent Marker", family: "Permanent Marker", cssValue: '"Permanent Marker", cursive', category: "handwriting" },
  { label: "Caveat", family: "Caveat", cssValue: 'Caveat, cursive', category: "handwriting" },
  { label: "Shadows Into Light", family: "Shadows Into Light", cssValue: '"Shadows Into Light", cursive', category: "handwriting" },

  // Monospace
  { label: "JetBrains Mono", family: "JetBrains Mono", cssValue: '"JetBrains Mono", monospace', category: "mono" },
  { label: "Fira Code", family: "Fira Code", cssValue: '"Fira Code", monospace', category: "mono" },
  { label: "Source Code Pro", family: "Source Code Pro", cssValue: '"Source Code Pro", monospace', category: "mono" },
];

/** Priority fonts loaded eagerly (covers most user designs). */
const PRIORITY_FONTS = DESIGN_FONT_OPTIONS.slice(0, 8); // Inter, Poppins, Montserrat, Space Grotesk, DM Sans, Oswald, Raleway, Open Sans

function buildFontsUrl(fonts: DesignFontOption[]): string {
  const families = fonts.map((f) => {
    const name = f.family.replace(/ /g, "+");
    if (f.category === "display" || f.category === "handwriting") return `family=${name}`;
    return `family=${name}:wght@400;600;700;800`;
  });
  return `https://fonts.googleapis.com/css2?${families.join("&")}&display=swap`;
}

let _deferredLoaded = false;

function injectStylesheet(href: string, marker: string): void {
  if (document.querySelector(`link[data-zomieks-fonts="${marker}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.setAttribute("data-zomieks-fonts", marker);
  document.head.appendChild(link);
}

/** Load priority fonts immediately, defer the rest until idle / user interaction. */
export function ensureGoogleFontsLoaded() {
  if (typeof document === "undefined") return;

  // Preconnect (only once)
  if (!document.querySelector('link[data-zomieks-design-fonts="true"]')) {
    const preconnectApi = document.createElement("link");
    preconnectApi.rel = "preconnect";
    preconnectApi.href = "https://fonts.googleapis.com";
    const preconnectStatic = document.createElement("link");
    preconnectStatic.rel = "preconnect";
    preconnectStatic.href = "https://fonts.gstatic.com";
    preconnectStatic.crossOrigin = "";
    document.head.append(preconnectApi, preconnectStatic);
    // Mark as done
    const marker = document.createElement("meta");
    marker.setAttribute("data-zomieks-design-fonts", "true");
    document.head.appendChild(marker);
  }

  // Load priority fonts eagerly
  injectStylesheet(buildFontsUrl(PRIORITY_FONTS), "priority");

  // Load remaining fonts on idle (or after 2s fallback)
  if (!_deferredLoaded) {
    _deferredLoaded = true;
    const remaining = DESIGN_FONT_OPTIONS.slice(PRIORITY_FONTS.length);
    if (remaining.length > 0) {
      const load = () => injectStylesheet(buildFontsUrl(remaining), "deferred");
      if ("requestIdleCallback" in window) {
        (window as Window).requestIdleCallback(load, { timeout: 2000 });
      } else {
        setTimeout(load, 1500);
      }
    }
  }
}
