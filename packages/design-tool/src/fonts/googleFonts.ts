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
  { label: "Rubik", family: "Rubik", cssValue: 'Rubik, sans-serif', category: "sans" },
  { label: "Kanit", family: "Kanit", cssValue: 'Kanit, sans-serif', category: "sans" },
  { label: "Mukta", family: "Mukta", cssValue: 'Mukta, sans-serif', category: "sans" },
  { label: "Barlow", family: "Barlow", cssValue: 'Barlow, sans-serif', category: "sans" },
  { label: "Barlow Condensed", family: "Barlow Condensed", cssValue: '"Barlow Condensed", sans-serif', category: "sans" },
  { label: "Outfit", family: "Outfit", cssValue: 'Outfit, sans-serif', category: "sans" },
  { label: "Figtree", family: "Figtree", cssValue: 'Figtree, sans-serif', category: "sans" },
  { label: "Plus Jakarta Sans", family: "Plus Jakarta Sans", cssValue: '"Plus Jakarta Sans", sans-serif', category: "sans" },
  { label: "Manrope", family: "Manrope", cssValue: 'Manrope, sans-serif', category: "sans" },
  { label: "Urbanist", family: "Urbanist", cssValue: 'Urbanist, sans-serif', category: "sans" },
  { label: "Sora", family: "Sora", cssValue: 'Sora, sans-serif', category: "sans" },
  { label: "Lexend", family: "Lexend", cssValue: 'Lexend, sans-serif', category: "sans" },
  { label: "Exo 2", family: "Exo 2", cssValue: '"Exo 2", sans-serif', category: "sans" },
  { label: "Ubuntu", family: "Ubuntu", cssValue: 'Ubuntu, sans-serif', category: "sans" },
  { label: "Cabin", family: "Cabin", cssValue: 'Cabin, sans-serif', category: "sans" },
  { label: "Karla", family: "Karla", cssValue: 'Karla, sans-serif', category: "sans" },
  { label: "Josefin Sans", family: "Josefin Sans", cssValue: '"Josefin Sans", sans-serif', category: "sans" },
  { label: "Noto Sans", family: "Noto Sans", cssValue: '"Noto Sans", sans-serif', category: "sans" },
  { label: "PT Sans", family: "PT Sans", cssValue: '"PT Sans", sans-serif', category: "sans" },
  { label: "Titillium Web", family: "Titillium Web", cssValue: '"Titillium Web", sans-serif', category: "sans" },
  { label: "Mulish", family: "Mulish", cssValue: 'Mulish, sans-serif', category: "sans" },
  { label: "Overpass", family: "Overpass", cssValue: 'Overpass, sans-serif', category: "sans" },

  // Serif
  { label: "Playfair Display", family: "Playfair Display", cssValue: '"Playfair Display", serif', category: "serif" },
  { label: "Merriweather", family: "Merriweather", cssValue: 'Merriweather, serif', category: "serif" },
  { label: "Lora", family: "Lora", cssValue: 'Lora, serif', category: "serif" },
  { label: "Libre Baskerville", family: "Libre Baskerville", cssValue: '"Libre Baskerville", serif', category: "serif" },
  { label: "Cormorant Garamond", family: "Cormorant Garamond", cssValue: '"Cormorant Garamond", serif', category: "serif" },
  { label: "EB Garamond", family: "EB Garamond", cssValue: '"EB Garamond", serif', category: "serif" },
  { label: "Bitter", family: "Bitter", cssValue: 'Bitter, serif', category: "serif" },
  { label: "Roboto Slab", family: "Roboto Slab", cssValue: '"Roboto Slab", serif', category: "serif" },
  { label: "Crimson Text", family: "Crimson Text", cssValue: '"Crimson Text", serif', category: "serif" },
  { label: "PT Serif", family: "PT Serif", cssValue: '"PT Serif", serif', category: "serif" },
  { label: "Noto Serif", family: "Noto Serif", cssValue: '"Noto Serif", serif', category: "serif" },
  { label: "Source Serif 4", family: "Source Serif 4", cssValue: '"Source Serif 4", serif', category: "serif" },
  { label: "DM Serif Display", family: "DM Serif Display", cssValue: '"DM Serif Display", serif', category: "serif" },
  { label: "Fraunces", family: "Fraunces", cssValue: 'Fraunces, serif', category: "serif" },
  { label: "Cardo", family: "Cardo", cssValue: 'Cardo, serif', category: "serif" },

  // Display
  { label: "Bebas Neue", family: "Bebas Neue", cssValue: '"Bebas Neue", sans-serif', category: "display" },
  { label: "Anton", family: "Anton", cssValue: 'Anton, sans-serif', category: "display" },
  { label: "Righteous", family: "Righteous", cssValue: 'Righteous, sans-serif', category: "display" },
  { label: "Archivo Black", family: "Archivo Black", cssValue: '"Archivo Black", sans-serif', category: "display" },
  { label: "Rubik Mono One", family: "Rubik Mono One", cssValue: '"Rubik Mono One", sans-serif', category: "display" },
  { label: "Bungee", family: "Bungee", cssValue: 'Bungee, sans-serif', category: "display" },
  { label: "Titan One", family: "Titan One", cssValue: '"Titan One", sans-serif', category: "display" },
  { label: "Black Ops One", family: "Black Ops One", cssValue: '"Black Ops One", sans-serif', category: "display" },
  { label: "Alfa Slab One", family: "Alfa Slab One", cssValue: '"Alfa Slab One", serif', category: "display" },
  { label: "Passion One", family: "Passion One", cssValue: '"Passion One", sans-serif', category: "display" },
  { label: "Staatliches", family: "Staatliches", cssValue: 'Staatliches, sans-serif', category: "display" },
  { label: "Fugaz One", family: "Fugaz One", cssValue: '"Fugaz One", sans-serif', category: "display" },
  { label: "Lilita One", family: "Lilita One", cssValue: '"Lilita One", sans-serif', category: "display" },
  { label: "Bowlby One SC", family: "Bowlby One SC", cssValue: '"Bowlby One SC", sans-serif', category: "display" },
  { label: "Monoton", family: "Monoton", cssValue: 'Monoton, sans-serif', category: "display" },
  { label: "Orbitron", family: "Orbitron", cssValue: 'Orbitron, sans-serif', category: "display" },
  { label: "Press Start 2P", family: "Press Start 2P", cssValue: '"Press Start 2P", monospace', category: "display" },
  { label: "Bangers", family: "Bangers", cssValue: 'Bangers, sans-serif', category: "display" },
  { label: "Fredoka One", family: "Fredoka One", cssValue: '"Fredoka One", sans-serif', category: "display" },
  { label: "Luckiest Guy", family: "Luckiest Guy", cssValue: '"Luckiest Guy", sans-serif', category: "display" },
  { label: "Russo One", family: "Russo One", cssValue: '"Russo One", sans-serif', category: "display" },
  { label: "Bungee Shade", family: "Bungee Shade", cssValue: '"Bungee Shade", sans-serif', category: "display" },
  { label: "Rubik Glitch", family: "Rubik Glitch", cssValue: '"Rubik Glitch", sans-serif', category: "display" },

  // Handwriting / Script
  { label: "Pacifico", family: "Pacifico", cssValue: 'Pacifico, cursive', category: "handwriting" },
  { label: "Dancing Script", family: "Dancing Script", cssValue: '"Dancing Script", cursive', category: "handwriting" },
  { label: "Satisfy", family: "Satisfy", cssValue: 'Satisfy, cursive', category: "handwriting" },
  { label: "Permanent Marker", family: "Permanent Marker", cssValue: '"Permanent Marker", cursive', category: "handwriting" },
  { label: "Caveat", family: "Caveat", cssValue: 'Caveat, cursive', category: "handwriting" },
  { label: "Shadows Into Light", family: "Shadows Into Light", cssValue: '"Shadows Into Light", cursive', category: "handwriting" },
  { label: "Great Vibes", family: "Great Vibes", cssValue: '"Great Vibes", cursive', category: "handwriting" },
  { label: "Sacramento", family: "Sacramento", cssValue: 'Sacramento, cursive', category: "handwriting" },
  { label: "Indie Flower", family: "Indie Flower", cssValue: '"Indie Flower", cursive', category: "handwriting" },
  { label: "Kalam", family: "Kalam", cssValue: 'Kalam, cursive', category: "handwriting" },
  { label: "Amatic SC", family: "Amatic SC", cssValue: '"Amatic SC", cursive', category: "handwriting" },
  { label: "Courgette", family: "Courgette", cssValue: 'Courgette, cursive', category: "handwriting" },
  { label: "Patrick Hand", family: "Patrick Hand", cssValue: '"Patrick Hand", cursive', category: "handwriting" },
  { label: "Covered By Your Grace", family: "Covered By Your Grace", cssValue: '"Covered By Your Grace", cursive', category: "handwriting" },
  { label: "Rock Salt", family: "Rock Salt", cssValue: '"Rock Salt", cursive', category: "handwriting" },
  { label: "Architects Daughter", family: "Architects Daughter", cssValue: '"Architects Daughter", cursive', category: "handwriting" },
  { label: "Tangerine", family: "Tangerine", cssValue: 'Tangerine, cursive', category: "handwriting" },
  { label: "Allura", family: "Allura", cssValue: 'Allura, cursive', category: "handwriting" },
  { label: "Alex Brush", family: "Alex Brush", cssValue: '"Alex Brush", cursive', category: "handwriting" },
  { label: "Yellowtail", family: "Yellowtail", cssValue: 'Yellowtail, cursive', category: "handwriting" },

  // Monospace
  { label: "JetBrains Mono", family: "JetBrains Mono", cssValue: '"JetBrains Mono", monospace', category: "mono" },
  { label: "Fira Code", family: "Fira Code", cssValue: '"Fira Code", monospace', category: "mono" },
  { label: "Source Code Pro", family: "Source Code Pro", cssValue: '"Source Code Pro", monospace', category: "mono" },
  { label: "IBM Plex Mono", family: "IBM Plex Mono", cssValue: '"IBM Plex Mono", monospace', category: "mono" },
  { label: "Roboto Mono", family: "Roboto Mono", cssValue: '"Roboto Mono", monospace', category: "mono" },
  { label: "Space Mono", family: "Space Mono", cssValue: '"Space Mono", monospace', category: "mono" },
  { label: "Inconsolata", family: "Inconsolata", cssValue: 'Inconsolata, monospace', category: "mono" },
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
