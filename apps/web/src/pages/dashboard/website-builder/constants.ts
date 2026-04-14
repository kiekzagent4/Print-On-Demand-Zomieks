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
  // ---- Paid Premium Themes (15 Pro themes) ----
  { id: "flash-drop", name: "Flash Drop", description: "Urgency-driven with real countdown timer", preview: "linear-gradient(135deg, #dc2626 0%, #f59e0b 100%)", defaults: { primary: "#dc2626", secondary: "#f59e0b", font: "Montserrat", layoutBg: "#1a1a1a", layoutText: "#ffffff", menuStyle: "default", footerStyle: "columns", cardStyle: "sharp", cardShadow: "large" }, isFree: false, priceZar: 249, features: ["countdown", "urgency-badges"] },
  { id: "parallax-pro", name: "Parallax Pro", description: "Depth and motion with parallax scrolling", preview: "linear-gradient(135deg, #e0f2fe 0%, #7dd3fc 50%, #0284c7 100%)", defaults: { primary: "#0284c7", secondary: "#38bdf8", font: "DM Sans", layoutBg: "#0c4a6e", layoutText: "#e0f2fe", menuStyle: "transparent", footerStyle: "classic", cardStyle: "rounded", cardShadow: "medium" }, isFree: false, priceZar: 199, features: ["parallax", "scroll-animations"] },
  { id: "social-proof", name: "Social Proof", description: "Trust-building with live purchase notifications", preview: "linear-gradient(135deg, #10b981 0%, #34d399 50%, #6ee7b7 100%)", defaults: { primary: "#10b981", secondary: "#34d399", font: "Inter", layoutBg: "#064e3b", layoutText: "#d1fae5", menuStyle: "default", footerStyle: "columns", cardStyle: "rounded", cardShadow: "medium" }, isFree: false, priceZar: 249, features: ["social-toast", "trust-badges"] },
  { id: "spotlight", name: "Spotlight", description: "Cinematic featured product hero showcase", preview: "linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #f59e0b 100%)", defaults: { primary: "#f59e0b", secondary: "#fbbf24", font: "Playfair Display", layoutBg: "#0a0a0a", layoutText: "#fef3c7", menuStyle: "transparent", footerStyle: "columns", cardStyle: "elevated", cardShadow: "large" }, isFree: false, priceZar: 349, features: ["featured-product", "hover-zoom"] },
  { id: "glassmorphic", name: "Glassmorphic", description: "Frosted glass cards with animated gradients", preview: "linear-gradient(135deg, #a855f7 0%, #ec4899 50%, #6366f1 100%)", defaults: { primary: "#a855f7", secondary: "#ec4899", font: "Space Grotesk", layoutBg: "rgba(0,0,0,0.8)", layoutText: "#e9d5ff", menuStyle: "transparent", footerStyle: "centered", cardStyle: "rounded", cardShadow: "large" }, isFree: false, priceZar: 299, features: ["glass-cards", "animated-bg"] },
  { id: "convert-pro", name: "Convert Pro", description: "Maximum conversion with urgency & social proof", preview: "linear-gradient(135deg, #f97316 0%, #dc2626 50%, #1e293b 100%)", defaults: { primary: "#f97316", secondary: "#dc2626", font: "Montserrat", layoutBg: "#1c1917", layoutText: "#fed7aa", menuStyle: "default", footerStyle: "columns", cardStyle: "sharp", cardShadow: "large" }, isFree: false, priceZar: 499, features: ["conversion-bar", "countdown", "quick-add"] },
  { id: "editorial", name: "Editorial", description: "Magazine-style layout with elegant typography", preview: "linear-gradient(135deg, #faf5ff 0%, #e9d5ff 50%, #7c3aed 100%)", defaults: { primary: "#7c3aed", secondary: "#a78bfa", font: "Playfair Display", layoutBg: "#1e1b4b", layoutText: "#e9d5ff", menuStyle: "centered", footerStyle: "centered", cardStyle: "elevated", cardShadow: "small" }, isFree: false, priceZar: 299, features: ["magazine-layout", "drop-caps"] },
  { id: "streetwear", name: "Streetwear", description: "Urban drops with marquee ticker & bold hover", preview: "linear-gradient(135deg, #18181b 0%, #3f3f46 50%, #22d3ee 100%)", defaults: { primary: "#22d3ee", secondary: "#06b6d4", font: "Space Grotesk", layoutBg: "#09090b", layoutText: "#22d3ee", menuStyle: "default", footerStyle: "minimal", cardStyle: "sharp", cardShadow: "large" }, isFree: false, priceZar: 249, features: ["marquee", "hover-invert", "drop-badges"] },
  { id: "seasonal", name: "Seasonal", description: "Animated particles and seasonal decorations", preview: "linear-gradient(135deg, #065f46 0%, #10b981 50%, #fbbf24 100%)", defaults: { primary: "#10b981", secondary: "#fbbf24", font: "Quicksand", layoutBg: "#064e3b", layoutText: "#ecfdf5", menuStyle: "centered", footerStyle: "columns", cardStyle: "pill", cardShadow: "medium" }, isFree: false, priceZar: 349, features: ["particles", "seasonal-badge"] },
  { id: "aurora", name: "Aurora Borealis", description: "Ethereal northern lights with gradient shifts", preview: "linear-gradient(135deg, #06b6d4 0%, #a855f7 50%, #0c0a1a 100%)", defaults: { primary: "#06b6d4", secondary: "#a855f7", font: "Quicksand", layoutBg: "#0c0a1a", layoutText: "#e0f2fe", menuStyle: "transparent", footerStyle: "centered", cardStyle: "rounded", cardShadow: "large" }, isFree: false, priceZar: 249, features: ["animated-bg", "scroll-animations"] },
  { id: "tokyo-night", name: "Tokyo Night", description: "Cyberpunk neon with electric glow effects", preview: "linear-gradient(135deg, #0d0d1a 0%, #ff007f 50%, #00e5ff 100%)", defaults: { primary: "#ff007f", secondary: "#00e5ff", font: "JetBrains Mono", layoutBg: "#0d0d1a", layoutText: "#00e5ff", menuStyle: "transparent", footerStyle: "columns", cardStyle: "sharp", cardShadow: "large" }, isFree: false, priceZar: 349, features: ["marquee", "animated-bg", "scroll-animations"] },
  { id: "art-deco", name: "Art Deco", description: "1920s geometric elegance with gold accents", preview: "linear-gradient(135deg, #0a0a14 0%, #d4a843 50%, #1a1a2e 100%)", defaults: { primary: "#d4a843", secondary: "#1a1a2e", font: "Playfair Display", layoutBg: "#0a0a14", layoutText: "#d4a843", menuStyle: "centered", footerStyle: "columns", cardStyle: "elevated", cardShadow: "medium" }, isFree: false, priceZar: 299, features: ["scroll-animations", "hover-zoom"] },
  { id: "dark-mode-pro", name: "Dark Mode Pro", description: "Pure OLED-black with electric accent glow", preview: "linear-gradient(135deg, #000000 0%, #7b61ff 50%, #00ff88 100%)", defaults: { primary: "#00ff88", secondary: "#7b61ff", font: "Inter", layoutBg: "#000000", layoutText: "#00ff88", menuStyle: "transparent", footerStyle: "minimal", cardStyle: "rounded", cardShadow: "large" }, isFree: false, priceZar: 299, features: ["glass-cards", "scroll-animations", "hover-zoom"] },
  { id: "magazine", name: "Magazine", description: "Editorial spreads with featured hero typography", preview: "linear-gradient(135deg, #faf7f2 0%, #1a1a1a 50%, #c41e3a 100%)", defaults: { primary: "#1a1a1a", secondary: "#c41e3a", font: "Playfair Display", layoutBg: "#faf7f2", layoutText: "#1a1a1a", menuStyle: "centered", footerStyle: "columns", cardStyle: "elevated", cardShadow: "small" }, isFree: false, priceZar: 349, features: ["featured-product", "magazine-layout", "drop-caps"] },
  { id: "zen", name: "Zen", description: "Minimalist Japanese zen with whitespace mastery", preview: "linear-gradient(135deg, #faf8f5 0%, #2d5016 50%, #8b7355 100%)", defaults: { primary: "#2d5016", secondary: "#8b7355", font: "Merriweather", layoutBg: "#faf8f5", layoutText: "#2d5016", menuStyle: "minimal", footerStyle: "centered", cardStyle: "minimal", cardShadow: "none" }, isFree: false, priceZar: 199, features: ["scroll-animations", "particles"] },
  // ---- Free Themes Wave 2 (10 additional free themes) ----
  { id: "coastal", name: "Coastal", description: "Beach-inspired soft blues and sandy whites", preview: "linear-gradient(135deg, #bae6fd 0%, #38bdf8 50%, #f0f9ff 100%)", defaults: { primary: "#38bdf8", secondary: "#0ea5e9", font: "Nunito", layoutBg: "#f0f9ff", layoutText: "#0c4a6e", menuStyle: "default", footerStyle: "classic", cardStyle: "rounded", cardShadow: "small" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "midnight", name: "Midnight", description: "Deep blue-black corporate professional", preview: "linear-gradient(135deg, #030712 0%, #1e40af 100%)", defaults: { primary: "#3b82f6", secondary: "#60a5fa", font: "Inter", layoutBg: "#030712", layoutText: "#e5e7eb", menuStyle: "minimal", footerStyle: "minimal", cardStyle: "sharp", cardShadow: "medium" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "sunset", name: "Sunset", description: "Warm gradient orange and pink glow", preview: "linear-gradient(135deg, #f97316 0%, #ec4899 100%)", defaults: { primary: "#f97316", secondary: "#ec4899", font: "Poppins", layoutBg: "#fef3c7", layoutText: "#7c2d12", menuStyle: "centered", footerStyle: "classic", cardStyle: "rounded", cardShadow: "medium" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "forest", name: "Forest", description: "Deep green woodland with organic feel", preview: "linear-gradient(135deg, #052e16 0%, #22c55e 100%)", defaults: { primary: "#15803d", secondary: "#22c55e", font: "Merriweather", layoutBg: "#052e16", layoutText: "#bbf7d0", menuStyle: "default", footerStyle: "columns", cardStyle: "rounded", cardShadow: "small" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "cream", name: "Cream", description: "Off-white serif elegance for boutiques", preview: "linear-gradient(135deg, #fefce8 0%, #a16207 100%)", defaults: { primary: "#78350f", secondary: "#a16207", font: "Playfair Display", layoutBg: "#fefce8", layoutText: "#451a03", menuStyle: "centered", footerStyle: "centered", cardStyle: "minimal", cardShadow: "none" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "cosmic", name: "Cosmic", description: "Deep space purple with stellar vibes", preview: "linear-gradient(135deg, #1e1b4b 0%, #7c3aed 100%)", defaults: { primary: "#7c3aed", secondary: "#a78bfa", font: "Space Grotesk", layoutBg: "#1e1b4b", layoutText: "#ddd6fe", menuStyle: "transparent", footerStyle: "minimal", cardStyle: "rounded", cardShadow: "large" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "monochrome", name: "Monochrome", description: "Pure black and white editorial", preview: "linear-gradient(135deg, #ffffff 0%, #000000 100%)", defaults: { primary: "#000000", secondary: "#404040", font: "DM Sans", layoutBg: "#ffffff", layoutText: "#000000", menuStyle: "minimal", footerStyle: "minimal", cardStyle: "minimal", cardShadow: "none" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "candy", name: "Candy", description: "Playful bubblegum pink and pastel pop", preview: "linear-gradient(135deg, #fdf2f8 0%, #ec4899 100%)", defaults: { primary: "#ec4899", secondary: "#f472b6", font: "Quicksand", layoutBg: "#fdf2f8", layoutText: "#831843", menuStyle: "centered", footerStyle: "centered", cardStyle: "pill", cardShadow: "small" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "desert", name: "Desert", description: "Warm sand tones with terracotta accents", preview: "linear-gradient(135deg, #fef3c7 0%, #d97706 100%)", defaults: { primary: "#d97706", secondary: "#f59e0b", font: "Bitter", layoutBg: "#fef3c7", layoutText: "#78350f", menuStyle: "default", footerStyle: "classic", cardStyle: "rounded", cardShadow: "medium" }, isFree: true, priceZar: 0, features: [] as string[] },
  { id: "mint", name: "Mint", description: "Fresh green spa aesthetic, calm and clean", preview: "linear-gradient(135deg, #ecfdf5 0%, #10b981 100%)", defaults: { primary: "#10b981", secondary: "#6ee7b7", font: "DM Sans", layoutBg: "#ecfdf5", layoutText: "#064e3b", menuStyle: "minimal", footerStyle: "minimal", cardStyle: "rounded", cardShadow: "small" }, isFree: true, priceZar: 0, features: [] as string[] },
  // ---- Pro Themes Wave 3 (20 additional premium themes) ----
  { id: "velvet-noir", name: "Velvet Noir", description: "Luxury dark burgundy with theatrical drama", preview: "linear-gradient(135deg, #1a0510 0%, #881337 50%, #ffd700 100%)", defaults: { primary: "#881337", secondary: "#ffd700", font: "Playfair Display", layoutBg: "#1a0510", layoutText: "#fecdd3", menuStyle: "centered", footerStyle: "columns", cardStyle: "elevated", cardShadow: "large" }, isFree: false, priceZar: 299, features: ["scroll-animations", "hover-zoom"] },
  { id: "cyber-punk", name: "Cyber Punk", description: "Neon cyberpunk with glitch and chromatic aberration", preview: "linear-gradient(135deg, #0a0014 0%, #ff00ff 50%, #00ffff 100%)", defaults: { primary: "#ff00ff", secondary: "#00ffff", font: "JetBrains Mono", layoutBg: "#0a0014", layoutText: "#00ffff", menuStyle: "transparent", footerStyle: "minimal", cardStyle: "sharp", cardShadow: "large" }, isFree: false, priceZar: 349, features: ["animated-bg", "marquee", "scroll-animations"] },
  { id: "botanical", name: "Botanical", description: "Lush green editorial with leafy elegance", preview: "linear-gradient(135deg, #064e3b 0%, #10b981 50%, #fef3c7 100%)", defaults: { primary: "#10b981", secondary: "#fbbf24", font: "Playfair Display", layoutBg: "#064e3b", layoutText: "#d1fae5", menuStyle: "centered", footerStyle: "columns", cardStyle: "elevated", cardShadow: "medium" }, isFree: false, priceZar: 249, features: ["magazine-layout", "scroll-animations"] },
  { id: "ocean-deep", name: "Ocean Deep", description: "Deep sea gradients with bioluminescent accents", preview: "linear-gradient(135deg, #020617 0%, #0e7490 50%, #06b6d4 100%)", defaults: { primary: "#06b6d4", secondary: "#22d3ee", font: "Space Grotesk", layoutBg: "#020617", layoutText: "#cffafe", menuStyle: "transparent", footerStyle: "minimal", cardStyle: "rounded", cardShadow: "large" }, isFree: false, priceZar: 249, features: ["animated-bg", "scroll-animations"] },
  { id: "gold-rush", name: "Gold Rush", description: "Opulent gold foil with deep black backdrop", preview: "linear-gradient(135deg, #000000 0%, #ca8a04 50%, #facc15 100%)", defaults: { primary: "#facc15", secondary: "#ca8a04", font: "Playfair Display", layoutBg: "#0c0a09", layoutText: "#fef3c7", menuStyle: "centered", footerStyle: "columns", cardStyle: "elevated", cardShadow: "large" }, isFree: false, priceZar: 399, features: ["featured-product", "hover-zoom", "scroll-animations"] },
  { id: "y2k-futurism", name: "Y2K Futurism", description: "Nostalgic 2000s tech aesthetic with chrome", preview: "linear-gradient(135deg, #c7d2fe 0%, #818cf8 50%, #c4b5fd 100%)", defaults: { primary: "#6366f1", secondary: "#c4b5fd", font: "Space Grotesk", layoutBg: "#1e1b4b", layoutText: "#e0e7ff", menuStyle: "transparent", footerStyle: "minimal", cardStyle: "pill", cardShadow: "large" }, isFree: false, priceZar: 299, features: ["glass-cards", "animated-bg"] },
  { id: "scandinavian", name: "Scandinavian", description: "Nordic minimal with hygge warmth", preview: "linear-gradient(135deg, #fafafa 0%, #737373 100%)", defaults: { primary: "#262626", secondary: "#a3a3a3", font: "Inter", layoutBg: "#fafafa", layoutText: "#171717", menuStyle: "minimal", footerStyle: "minimal", cardStyle: "minimal", cardShadow: "small" }, isFree: false, priceZar: 199, features: ["scroll-animations"] },
  { id: "electric-dreams", name: "Electric Dreams", description: "Synthwave neon with retro sunset grid", preview: "linear-gradient(135deg, #2d0052 0%, #ff006e 50%, #ffbe0b 100%)", defaults: { primary: "#ff006e", secondary: "#ffbe0b", font: "Oswald", layoutBg: "#2d0052", layoutText: "#ffbe0b", menuStyle: "transparent", footerStyle: "centered", cardStyle: "sharp", cardShadow: "large" }, isFree: false, priceZar: 299, features: ["animated-bg", "marquee", "scroll-animations"] },
  { id: "vintage-film", name: "Vintage Film", description: "Analog aesthetic with grain and faded tones", preview: "linear-gradient(135deg, #f5e6d3 0%, #b08968 50%, #3a2e1f 100%)", defaults: { primary: "#b08968", secondary: "#7f5539", font: "Bitter", layoutBg: "#f5e6d3", layoutText: "#3a2e1f", menuStyle: "centered", footerStyle: "classic", cardStyle: "rounded", cardShadow: "medium" }, isFree: false, priceZar: 249, features: ["scroll-animations", "drop-caps"] },
  { id: "marble-luxe", name: "Marble Luxe", description: "Elegant marble textures with gold veining", preview: "linear-gradient(135deg, #f5f5f4 0%, #e7e5e4 50%, #d4a843 100%)", defaults: { primary: "#d4a843", secondary: "#78716c", font: "Playfair Display", layoutBg: "#fafaf9", layoutText: "#1c1917", menuStyle: "centered", footerStyle: "columns", cardStyle: "elevated", cardShadow: "medium" }, isFree: false, priceZar: 399, features: ["featured-product", "hover-zoom", "magazine-layout"] },
  { id: "holographic", name: "Holographic", description: "Iridescent holo with shifting rainbow gradients", preview: "linear-gradient(135deg, #fbbf24 0%, #ec4899 33%, #8b5cf6 66%, #06b6d4 100%)", defaults: { primary: "#a855f7", secondary: "#06b6d4", font: "Space Grotesk", layoutBg: "#1e1b4b", layoutText: "#fce7f3", menuStyle: "transparent", footerStyle: "centered", cardStyle: "rounded", cardShadow: "large" }, isFree: false, priceZar: 349, features: ["animated-bg", "glass-cards", "scroll-animations"] },
  { id: "safari", name: "Safari", description: "Earth-tone premium with savanna warmth", preview: "linear-gradient(135deg, #44403c 0%, #a8a29e 50%, #fbbf24 100%)", defaults: { primary: "#b45309", secondary: "#fbbf24", font: "Merriweather", layoutBg: "#1c1917", layoutText: "#fef3c7", menuStyle: "default", footerStyle: "columns", cardStyle: "rounded", cardShadow: "medium" }, isFree: false, priceZar: 249, features: ["featured-product", "hover-zoom"] },
  { id: "cherry-blossom", name: "Cherry Blossom", description: "Soft Japanese pink with delicate florals", preview: "linear-gradient(135deg, #fdf2f8 0%, #f9a8d4 50%, #db2777 100%)", defaults: { primary: "#db2777", secondary: "#f9a8d4", font: "Quicksand", layoutBg: "#fdf2f8", layoutText: "#831843", menuStyle: "centered", footerStyle: "centered", cardStyle: "pill", cardShadow: "small" }, isFree: false, priceZar: 299, features: ["particles", "scroll-animations"] },
  { id: "midnight-gold", name: "Midnight Gold", description: "Dark navy with radiant gold accents", preview: "linear-gradient(135deg, #020617 0%, #1e3a8a 50%, #facc15 100%)", defaults: { primary: "#facc15", secondary: "#3b82f6", font: "Playfair Display", layoutBg: "#020617", layoutText: "#fef3c7", menuStyle: "centered", footerStyle: "columns", cardStyle: "elevated", cardShadow: "large" }, isFree: false, priceZar: 349, features: ["featured-product", "scroll-animations", "hover-zoom"] },
  { id: "terracotta", name: "Terracotta", description: "Warm clay earth with Mediterranean charm", preview: "linear-gradient(135deg, #fed7aa 0%, #c2410c 100%)", defaults: { primary: "#c2410c", secondary: "#fb923c", font: "Bitter", layoutBg: "#431407", layoutText: "#fed7aa", menuStyle: "default", footerStyle: "classic", cardStyle: "rounded", cardShadow: "medium" }, isFree: false, priceZar: 199, features: ["scroll-animations"] },
  { id: "arctic", name: "Arctic", description: "Icy cold minimal with crystalline elegance", preview: "linear-gradient(135deg, #f0f9ff 0%, #bae6fd 50%, #0369a1 100%)", defaults: { primary: "#0369a1", secondary: "#38bdf8", font: "DM Sans", layoutBg: "#f0f9ff", layoutText: "#0c4a6e", menuStyle: "minimal", footerStyle: "minimal", cardStyle: "minimal", cardShadow: "small" }, isFree: false, priceZar: 249, features: ["glass-cards", "scroll-animations"] },
  { id: "mocha", name: "Mocha", description: "Coffee shop warmth with espresso browns", preview: "linear-gradient(135deg, #fef3c7 0%, #92400e 100%)", defaults: { primary: "#92400e", secondary: "#d97706", font: "Merriweather", layoutBg: "#1c1008", layoutText: "#fef3c7", menuStyle: "default", footerStyle: "columns", cardStyle: "rounded", cardShadow: "medium" }, isFree: false, priceZar: 199, features: ["scroll-animations", "drop-caps"] },
  { id: "disco", name: "Disco", description: "Retro 70s disco with mirror-ball sparkle", preview: "linear-gradient(135deg, #7c2d12 0%, #c026d3 50%, #fde047 100%)", defaults: { primary: "#c026d3", secondary: "#fde047", font: "Oswald", layoutBg: "#2d0a4e", layoutText: "#fde047", menuStyle: "centered", footerStyle: "centered", cardStyle: "pill", cardShadow: "large" }, isFree: false, priceZar: 299, features: ["particles", "animated-bg", "marquee"] },
  { id: "cityscape", name: "Cityscape", description: "Urban skyline noir with neon billboards", preview: "linear-gradient(135deg, #0f172a 0%, #334155 50%, #f97316 100%)", defaults: { primary: "#f97316", secondary: "#64748b", font: "Oswald", layoutBg: "#0f172a", layoutText: "#f1f5f9", menuStyle: "transparent", footerStyle: "columns", cardStyle: "sharp", cardShadow: "large" }, isFree: false, priceZar: 349, features: ["marquee", "scroll-animations", "hover-zoom"] },
  { id: "fairytale", name: "Fairytale", description: "Whimsical purple magic with sparkle accents", preview: "linear-gradient(135deg, #faf5ff 0%, #c084fc 50%, #581c87 100%)", defaults: { primary: "#a855f7", secondary: "#f0abfc", font: "Quicksand", layoutBg: "#2e1065", layoutText: "#f3e8ff", menuStyle: "centered", footerStyle: "centered", cardStyle: "pill", cardShadow: "large" }, isFree: false, priceZar: 249, features: ["particles", "animated-bg", "scroll-animations"] },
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
  banner: { heading: "Welcome to my store!", imageUrl: null, heroType: "banner", showHeading: true, showSubtitle: true, showCta: true },
  products: { layout: "grid", showReviews: false },
  footer: { trackOrderEnabled: true, socialLinks: [], layoutBgColor: "#111827", layoutTextColor: "#ffffff" },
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
