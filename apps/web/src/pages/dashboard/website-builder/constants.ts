import type { SectionSettings } from "./types";

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */
export const TEMPLATES = [
  { id: "starter", name: "Starter", description: "Clean and simple — great for new stores", preview: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)", defaults: { primary: "#6366f1", secondary: "#8b5cf6", font: "Inter", layoutBg: "#111827", layoutText: "#ffffff", menuStyle: "default", footerStyle: "classic", cardStyle: "rounded", cardShadow: "medium" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "bold", name: "Bold", description: "High contrast, eye-catching layout", preview: "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)", defaults: { primary: "#e11d48", secondary: "#f43f5e", font: "Montserrat", layoutBg: "#000000", layoutText: "#ffffff", menuStyle: "default", footerStyle: "columns", cardStyle: "sharp", cardShadow: "large" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "minimal", name: "Minimal", description: "Elegant whitespace-focused design", preview: "linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)", defaults: { primary: "#0f766e", secondary: "#14b8a6", font: "DM Sans", layoutBg: "#f8fafc", layoutText: "#0f172a", menuStyle: "minimal", footerStyle: "minimal", cardStyle: "minimal", cardShadow: "none" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "vibrant", name: "Vibrant", description: "Colorful and energetic streetwear vibe", preview: "linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)", defaults: { primary: "#ea580c", secondary: "#f97316", font: "Space Grotesk", layoutBg: "#ea580c", layoutText: "#ffffff", menuStyle: "default", footerStyle: "classic", cardStyle: "rounded", cardShadow: "medium" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "luxury", name: "Luxury", description: "Premium dark theme with gold accents", preview: "linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #c9a84c 100%)", defaults: { primary: "#c9a84c", secondary: "#e8d48b", font: "Playfair Display", layoutBg: "#0a0a0a", layoutText: "#e8d48b", menuStyle: "centered", footerStyle: "columns", cardStyle: "elevated", cardShadow: "large" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "retro", name: "Retro", description: "Vintage-inspired warm palette", preview: "linear-gradient(135deg, #f4845f 0%, #f25c54 50%, #7b2d8e 100%)", defaults: { primary: "#f4845f", secondary: "#f25c54", font: "Bitter", layoutBg: "#2d1b33", layoutText: "#f4d58d", menuStyle: "default", footerStyle: "classic", cardStyle: "rounded", cardShadow: "medium" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "neon", name: "Neon", description: "Dark mode with electric neon glow", preview: "linear-gradient(135deg, #0d0d0d 0%, #1a0033 50%, #ff00ff 100%)", defaults: { primary: "#00ff88", secondary: "#ff00ff", font: "Space Grotesk", layoutBg: "#0a0a0a", layoutText: "#00ff88", menuStyle: "transparent", footerStyle: "minimal", cardStyle: "sharp", cardShadow: "large" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "earthy", name: "Earthy", description: "Natural tones, organic feel", preview: "linear-gradient(135deg, #606c38 0%, #dda15e 100%)", defaults: { primary: "#606c38", secondary: "#dda15e", font: "Merriweather", layoutBg: "#283618", layoutText: "#fefae0", menuStyle: "default", footerStyle: "columns", cardStyle: "rounded", cardShadow: "small" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "pastel", name: "Pastel", description: "Soft pastel colors, dreamy aesthetic", preview: "linear-gradient(135deg, #fbc2eb 0%, #a6c1ee 100%)", defaults: { primary: "#c084fc", secondary: "#f9a8d4", font: "Quicksand", layoutBg: "#faf5ff", layoutText: "#6b21a8", menuStyle: "centered", footerStyle: "centered", cardStyle: "pill", cardShadow: "small" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "tech", name: "Tech", description: "Clean tech startup look with mono font", preview: "linear-gradient(135deg, #0f172a 0%, #1e40af 100%)", defaults: { primary: "#3b82f6", secondary: "#60a5fa", font: "JetBrains Mono", layoutBg: "#0f172a", layoutText: "#e2e8f0", menuStyle: "minimal", footerStyle: "minimal", cardStyle: "sharp", cardShadow: "medium" }, isFree: true, priceZar: 0, features: [] as string[] },
  // ---- Paid Premium Themes ----
  { id: "flash-drop", name: "Flash Drop", description: "Urgency-driven with real countdown timer", preview: "linear-gradient(135deg, #dc2626 0%, #f59e0b 100%)", defaults: { primary: "#dc2626", secondary: "#f59e0b", font: "Montserrat", layoutBg: "#1a1a1a", layoutText: "#ffffff", menuStyle: "default", footerStyle: "columns", cardStyle: "sharp", cardShadow: "large" }, isFree: false, priceZar: 249, features: ["countdown", "urgency-badges"] },
  { id: "parallax-pro", name: "Parallax Pro", description: "Depth and motion with parallax scrolling", preview: "linear-gradient(135deg, #e0f2fe 0%, #7dd3fc 50%, #0284c7 100%)", defaults: { primary: "#0284c7", secondary: "#38bdf8", font: "DM Sans", layoutBg: "#0c4a6e", layoutText: "#e0f2fe", menuStyle: "transparent", footerStyle: "classic", cardStyle: "rounded", cardShadow: "medium" }, isFree: false, priceZar: 199, features: ["parallax", "scroll-animations"] },
  { id: "social-proof", name: "Social Proof", description: "Trust-building with live purchase notifications", preview: "linear-gradient(135deg, #10b981 0%, #34d399 50%, #6ee7b7 100%)", defaults: { primary: "#10b981", secondary: "#34d399", font: "Inter", layoutBg: "#064e3b", layoutText: "#d1fae5", menuStyle: "default", footerStyle: "columns", cardStyle: "rounded", cardShadow: "medium" }, isFree: false, priceZar: 249, features: ["social-toast", "trust-badges"] },
  { id: "spotlight", name: "Spotlight", description: "Cinematic featured product hero showcase", preview: "linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #f59e0b 100%)", defaults: { primary: "#f59e0b", secondary: "#fbbf24", font: "Playfair Display", layoutBg: "#0a0a0a", layoutText: "#fef3c7", menuStyle: "transparent", footerStyle: "columns", cardStyle: "elevated", cardShadow: "large" }, isFree: false, priceZar: 349, features: ["featured-product", "hover-zoom"] },
  { id: "glassmorphic", name: "Glassmorphic", description: "Frosted glass cards with animated gradients", preview: "linear-gradient(135deg, #a855f7 0%, #ec4899 50%, #6366f1 100%)", defaults: { primary: "#a855f7", secondary: "#ec4899", font: "Space Grotesk", layoutBg: "rgba(0,0,0,0.8)", layoutText: "#e9d5ff", menuStyle: "transparent", footerStyle: "centered", cardStyle: "rounded", cardShadow: "large" }, isFree: false, priceZar: 299, features: ["glass-cards", "animated-bg"] },
  { id: "motion-grid", name: "Motion Grid", description: "Scroll-triggered animations on every element", preview: "linear-gradient(135deg, #1e293b 0%, #3b82f6 50%, #60a5fa 100%)", defaults: { primary: "#3b82f6", secondary: "#60a5fa", font: "Inter", layoutBg: "#0f172a", layoutText: "#dbeafe", menuStyle: "minimal", footerStyle: "minimal", cardStyle: "rounded", cardShadow: "medium" }, isFree: false, priceZar: 199, features: ["scroll-animations", "stagger"] },
  { id: "convert-pro", name: "Convert Pro", description: "Maximum conversion with urgency & social proof", preview: "linear-gradient(135deg, #f97316 0%, #dc2626 50%, #1e293b 100%)", defaults: { primary: "#f97316", secondary: "#dc2626", font: "Montserrat", layoutBg: "#1c1917", layoutText: "#fed7aa", menuStyle: "default", footerStyle: "columns", cardStyle: "sharp", cardShadow: "large" }, isFree: false, priceZar: 499, features: ["conversion-bar", "countdown", "quick-add"] },
  { id: "editorial", name: "Editorial", description: "Magazine-style layout with elegant typography", preview: "linear-gradient(135deg, #faf5ff 0%, #e9d5ff 50%, #7c3aed 100%)", defaults: { primary: "#7c3aed", secondary: "#a78bfa", font: "Playfair Display", layoutBg: "#1e1b4b", layoutText: "#e9d5ff", menuStyle: "centered", footerStyle: "centered", cardStyle: "elevated", cardShadow: "small" }, isFree: false, priceZar: 299, features: ["magazine-layout", "drop-caps"] },
  { id: "streetwear", name: "Streetwear", description: "Urban drops with marquee ticker & bold hover", preview: "linear-gradient(135deg, #18181b 0%, #3f3f46 50%, #22d3ee 100%)", defaults: { primary: "#22d3ee", secondary: "#06b6d4", font: "Space Grotesk", layoutBg: "#09090b", layoutText: "#22d3ee", menuStyle: "default", footerStyle: "minimal", cardStyle: "sharp", cardShadow: "large" }, isFree: false, priceZar: 249, features: ["marquee", "hover-invert", "drop-badges"] },
  { id: "seasonal", name: "Seasonal", description: "Animated particles and seasonal decorations", preview: "linear-gradient(135deg, #065f46 0%, #10b981 50%, #fbbf24 100%)", defaults: { primary: "#10b981", secondary: "#fbbf24", font: "Quicksand", layoutBg: "#064e3b", layoutText: "#ecfdf5", menuStyle: "centered", footerStyle: "columns", cardStyle: "pill", cardShadow: "medium" }, isFree: false, priceZar: 349, features: ["particles", "seasonal-badge"] },
  // ---- Paid Premium Themes (Wave 2) ----
  { id: "aurora", name: "Aurora Borealis", description: "Ethereal northern lights with gradient shifts", preview: "linear-gradient(135deg, #06b6d4 0%, #a855f7 50%, #0c0a1a 100%)", defaults: { primary: "#06b6d4", secondary: "#a855f7", font: "Quicksand", layoutBg: "#0c0a1a", layoutText: "#e0f2fe", menuStyle: "transparent", footerStyle: "centered", cardStyle: "rounded", cardShadow: "large" }, isFree: false, priceZar: 249, features: ["animated-bg", "scroll-animations"] },
  { id: "brutalist", name: "Brutalist", description: "Raw anti-design with bold borders and contrast", preview: "linear-gradient(135deg, #f5f5f5 0%, #000000 50%, #ff0000 100%)", defaults: { primary: "#000000", secondary: "#ff0000", font: "Space Grotesk", layoutBg: "#f5f5f5", layoutText: "#000000", menuStyle: "minimal", footerStyle: "minimal", cardStyle: "sharp", cardShadow: "none" }, isFree: false, priceZar: 199, features: ["hover-invert", "scroll-animations"] },
  { id: "tokyo-night", name: "Tokyo Night", description: "Cyberpunk neon with electric glow effects", preview: "linear-gradient(135deg, #0d0d1a 0%, #ff007f 50%, #00e5ff 100%)", defaults: { primary: "#ff007f", secondary: "#00e5ff", font: "JetBrains Mono", layoutBg: "#0d0d1a", layoutText: "#00e5ff", menuStyle: "transparent", footerStyle: "columns", cardStyle: "sharp", cardShadow: "large" }, isFree: false, priceZar: 349, features: ["marquee", "animated-bg", "scroll-animations"] },
  { id: "art-deco", name: "Art Deco", description: "1920s geometric elegance with gold accents", preview: "linear-gradient(135deg, #0a0a14 0%, #d4a843 50%, #1a1a2e 100%)", defaults: { primary: "#d4a843", secondary: "#1a1a2e", font: "Playfair Display", layoutBg: "#0a0a14", layoutText: "#d4a843", menuStyle: "centered", footerStyle: "columns", cardStyle: "elevated", cardShadow: "medium" }, isFree: false, priceZar: 299, features: ["scroll-animations", "hover-zoom"] },
  { id: "tropical", name: "Tropical", description: "Vibrant island vibes with warm lush gradients", preview: "linear-gradient(135deg, #ff6b6b 0%, #48c6ef 50%, #fff8f0 100%)", defaults: { primary: "#ff6b6b", secondary: "#48c6ef", font: "Quicksand", layoutBg: "#fff8f0", layoutText: "#1a1a2e", menuStyle: "default", footerStyle: "classic", cardStyle: "pill", cardShadow: "small" }, isFree: false, priceZar: 249, features: ["particles", "scroll-animations"] },
  { id: "dark-mode-pro", name: "Dark Mode Pro", description: "Pure OLED-black with electric accent glow", preview: "linear-gradient(135deg, #000000 0%, #7b61ff 50%, #00ff88 100%)", defaults: { primary: "#00ff88", secondary: "#7b61ff", font: "Inter", layoutBg: "#000000", layoutText: "#00ff88", menuStyle: "transparent", footerStyle: "minimal", cardStyle: "rounded", cardShadow: "large" }, isFree: false, priceZar: 299, features: ["glass-cards", "scroll-animations", "hover-zoom"] },
  { id: "magazine", name: "Magazine", description: "Editorial spreads with featured hero typography", preview: "linear-gradient(135deg, #faf7f2 0%, #1a1a1a 50%, #c41e3a 100%)", defaults: { primary: "#1a1a1a", secondary: "#c41e3a", font: "Playfair Display", layoutBg: "#faf7f2", layoutText: "#1a1a1a", menuStyle: "centered", footerStyle: "columns", cardStyle: "elevated", cardShadow: "small" }, isFree: false, priceZar: 349, features: ["featured-product", "magazine-layout", "drop-caps"] },
  { id: "gradient-mesh", name: "Gradient Mesh", description: "Flowing mesh gradients with frosted glass UI", preview: "linear-gradient(135deg, #667eea 0%, #f97316 50%, #1a1033 100%)", defaults: { primary: "#667eea", secondary: "#f97316", font: "DM Sans", layoutBg: "#1a1033", layoutText: "#e9d5ff", menuStyle: "transparent", footerStyle: "centered", cardStyle: "rounded", cardShadow: "large" }, isFree: false, priceZar: 349, features: ["animated-bg", "glass-cards", "scroll-animations"] },
  { id: "pop-art", name: "Pop Art", description: "Bold comic-inspired with halftone pop effects", preview: "linear-gradient(135deg, #ffd700 0%, #ff1493 50%, #fff5e6 100%)", defaults: { primary: "#ffd700", secondary: "#ff1493", font: "Montserrat", layoutBg: "#fff5e6", layoutText: "#1a1a1a", menuStyle: "default", footerStyle: "classic", cardStyle: "sharp", cardShadow: "medium" }, isFree: false, priceZar: 249, features: ["hover-invert", "scroll-animations", "stagger"] },
  { id: "zen", name: "Zen", description: "Minimalist Japanese zen with whitespace mastery", preview: "linear-gradient(135deg, #faf8f5 0%, #2d5016 50%, #8b7355 100%)", defaults: { primary: "#2d5016", secondary: "#8b7355", font: "Merriweather", layoutBg: "#faf8f5", layoutText: "#2d5016", menuStyle: "minimal", footerStyle: "centered", cardStyle: "minimal", cardShadow: "none" }, isFree: false, priceZar: 199, features: ["scroll-animations", "particles"] },
];

export const FONTS = [
  { id: "Inter", label: "Inter", category: "Sans-serif" },
  { id: "Poppins", label: "Poppins", category: "Sans-serif" },
  { id: "Montserrat", label: "Montserrat", category: "Sans-serif" },
  { id: "Space Grotesk", label: "Space Grotesk", category: "Sans-serif" },
  { id: "DM Sans", label: "DM Sans", category: "Sans-serif" },
  { id: "Nunito", label: "Nunito", category: "Sans-serif" },
  { id: "Raleway", label: "Raleway", category: "Sans-serif" },
  { id: "Lato", label: "Lato", category: "Sans-serif" },
  { id: "Quicksand", label: "Quicksand", category: "Sans-serif" },
  { id: "Oswald", label: "Oswald", category: "Display" },
  { id: "Playfair Display", label: "Playfair Display", category: "Serif" },
  { id: "Bitter", label: "Bitter", category: "Serif" },
  { id: "Roboto Slab", label: "Roboto Slab", category: "Serif" },
  { id: "Merriweather", label: "Merriweather", category: "Serif" },
  { id: "JetBrains Mono", label: "JetBrains Mono", category: "Monospace" },
];

export const COLOR_PALETTES = [
  { name: "Indigo", primary: "#6366f1", secondary: "#8b5cf6" },
  { name: "Ocean", primary: "#0284c7", secondary: "#38bdf8" },
  { name: "Sunset", primary: "#ea580c", secondary: "#f97316" },
  { name: "Forest", primary: "#16a34a", secondary: "#4ade80" },
  { name: "Neon", primary: "#a855f7", secondary: "#ec4899" },
  { name: "Rose", primary: "#e11d48", secondary: "#fb7185" },
  { name: "Teal", primary: "#0d9488", secondary: "#2dd4bf" },
  { name: "Slate", primary: "#475569", secondary: "#94a3b8" },
  { name: "Gold", primary: "#c9a84c", secondary: "#e8d48b" },
  { name: "Coral", primary: "#f97066", secondary: "#fda4af" },
];

export const BG_PATTERNS = [
  { id: "none", label: "None", css: "none" },
  { id: "dots", label: "Dots", css: "radial-gradient(circle, rgba(0,0,0,0.05) 1px, transparent 1px)" },
  { id: "grid", label: "Grid", css: "linear-gradient(rgba(0,0,0,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.03) 1px, transparent 1px)" },
  { id: "waves", label: "Waves", css: "repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(0,0,0,0.02) 10px, rgba(0,0,0,0.02) 20px)" },
];

export const FOOTER_LAYOUTS = [
  { id: "classic", label: "Classic", desc: "Logo + links in columns" },
  { id: "centered", label: "Centered", desc: "Everything centered" },
  { id: "minimal", label: "Minimal", desc: "Just copyright + links" },
  { id: "columns", label: "Columns", desc: "Multi-column with tagline" },
];

export const MENU_STYLES = [
  { id: "default", label: "Standard", desc: "Logo left, links right" },
  { id: "centered", label: "Centered", desc: "Centered logo + links below" },
  { id: "minimal", label: "Minimal", desc: "Text only, no background" },
  { id: "transparent", label: "Glass", desc: "Transparent with blur" },
];

export const CARD_STYLES = [
  { id: "rounded", label: "Rounded" },
  { id: "sharp", label: "Sharp" },
  { id: "pill", label: "Pill" },
  { id: "minimal", label: "Minimal" },
  { id: "elevated", label: "Elevated" },
];

export const CARD_SHADOWS = [
  { id: "none", label: "None" },
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
];

export const DEFAULT_SECTIONS: SectionSettings = {
  menu: { title: "My Store", links: ["Home", "Products", "Track Order"] },
  banner: { heading: "Welcome to my store!", imageUrl: null, heroType: "banner" },
  products: { layout: "grid", showReviews: false },
  footer: { trackOrderEnabled: true, socialLinks: [], layoutBgColor: "#111827", layoutTextColor: "#ffffff", newsletterEnabled: false, socialMediaLinks: {}, footerColumns: [] },
  announcement: { enabled: false, text: "", link: "" },
};

export const FIXED_NAV_LINKS = ["Home", "Products", "Track Order"];

export const MAX_HISTORY = 50;

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */
export function getCardRadius(style: string): string {
  switch (style) {
    case "sharp": return "0px";
    case "pill": return "24px";
    case "minimal": return "4px";
    case "elevated": return "12px";
    default: return "16px";
  }
}

export function getCardShadowCSS(shadow: string): string {
  switch (shadow) {
    case "none": return "none";
    case "small": return "0 1px 3px rgba(0,0,0,0.08)";
    case "large": return "0 20px 40px rgba(0,0,0,0.15)";
    default: return "0 4px 12px rgba(0,0,0,0.1)";
  }
}
