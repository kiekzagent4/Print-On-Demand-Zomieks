import { useEffect, useState, useCallback, useRef, useMemo, memo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { useDashboard } from "../../context/DashboardContext";
import { API_BASE } from "../../lib/api";
import { ProFeatureGate } from "../../components/ProFeatureGate";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */
type ThemeData = {
  storeName: string;
  storeSlug: string | null;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  fontFamily: string;
  templateId: string;
  gradientEnabled: boolean;
  backgroundPattern: string;
  heroSubtitle: string;
  heroCtaText: string;
  productsTitle: string;
  faviconUrl: string | null;
  seoDescription: string;
  ogImageUrl: string | null;
  menuStyle: string;
  footerStyle: string;
  footerTagline: string;
  cardStyle: string;
  cardShadow: string;
  bannerOverlay: number;
  heroCtaText2?: string;
  heroCtaLink2?: string;
};

type SectionSettings = {
  menu: { title: string; links: string[] };
  banner: { heading: string; imageUrl: string | null; heroType?: string; videoUrl?: string; slideshowImages?: string[] };
  products: { layout: string; showReviews: boolean };
  footer: { trackOrderEnabled: boolean; socialLinks: string[]; layoutBgColor?: string; layoutTextColor?: string; bgColor?: string; textColor?: string; newsletterEnabled?: boolean; socialMediaLinks?: { instagram?: string; tiktok?: string; twitter?: string; facebook?: string }; footerColumns?: { title: string; links: { label: string; url: string }[] }[] };
  announcement?: { enabled: boolean; text: string; link: string };
};

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */
const TEMPLATES = [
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

const FONTS = [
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

const COLOR_PALETTES = [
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

const BG_PATTERNS = [
  { id: "none", label: "None", css: "none" },
  { id: "dots", label: "Dots", css: "radial-gradient(circle, rgba(0,0,0,0.05) 1px, transparent 1px)" },
  { id: "grid", label: "Grid", css: "linear-gradient(rgba(0,0,0,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.03) 1px, transparent 1px)" },
  { id: "waves", label: "Waves", css: "repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(0,0,0,0.02) 10px, rgba(0,0,0,0.02) 20px)" },
];

const FOOTER_LAYOUTS = [
  { id: "classic", label: "Classic", desc: "Logo + links in columns" },
  { id: "centered", label: "Centered", desc: "Everything centered" },
  { id: "minimal", label: "Minimal", desc: "Just copyright + links" },
  { id: "columns", label: "Columns", desc: "Multi-column with tagline" },
];

const MENU_STYLES = [
  { id: "default", label: "Standard", desc: "Logo left, links right" },
  { id: "centered", label: "Centered", desc: "Centered logo + links below" },
  { id: "minimal", label: "Minimal", desc: "Text only, no background" },
  { id: "transparent", label: "Glass", desc: "Transparent with blur" },
];

const CARD_STYLES = [
  { id: "rounded", label: "Rounded" },
  { id: "sharp", label: "Sharp" },
  { id: "pill", label: "Pill" },
  { id: "minimal", label: "Minimal" },
  { id: "elevated", label: "Elevated" },
];

const CARD_SHADOWS = [
  { id: "none", label: "None" },
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
];

const DEFAULT_SECTIONS: SectionSettings = {
  menu: { title: "My Store", links: ["Home", "Products", "Track Order"] },
  banner: { heading: "Welcome to my store!", imageUrl: null, heroType: "banner" },
  products: { layout: "grid", showReviews: false },
  footer: { trackOrderEnabled: true, socialLinks: [], layoutBgColor: "#111827", layoutTextColor: "#ffffff", newsletterEnabled: false, socialMediaLinks: {}, footerColumns: [] },
  announcement: { enabled: false, text: "", link: "" },
};

const FIXED_NAV_LINKS = ["Home", "Products", "Track Order"];

type PaidThemeConfig = {
  countdownEnabled?: boolean;
  countdownEndDate?: string;
  countdownLabel?: string;
  animationStyle?: string;
  socialProofEnabled?: boolean;
  socialProofInterval?: number;
  marqueeText?: string;
  marqueeSpeed?: number;
  particleType?: string;
  particleDensity?: number;
  featuredProductId?: string;
  conversionBarEnabled?: boolean;
  conversionBarText?: string;
};

type ActivePanel = "template" | "colors" | "hero" | "products" | "footer" | "seo" | "effects" | null;
type ViewportSize = "desktop" | "tablet" | "mobile";

/* ------------------------------------------------------------------ */
/*  Undo/Redo History                                                  */
/* ------------------------------------------------------------------ */
type HistoryEntry = { theme: ThemeData; sections: SectionSettings };
const MAX_HISTORY = 50;

/* ------------------------------------------------------------------ */
/*  Helper: card border-radius from style                              */
/* ------------------------------------------------------------------ */
function getCardRadius(style: string): string {
  switch (style) {
    case "sharp": return "0px";
    case "pill": return "24px";
    case "minimal": return "4px";
    case "elevated": return "12px";
    default: return "16px";
  }
}
function getCardShadowCSS(shadow: string): string {
  switch (shadow) {
    case "none": return "none";
    case "small": return "0 1px 3px rgba(0,0,0,0.08)";
    case "large": return "0 20px 40px rgba(0,0,0,0.15)";
    default: return "0 4px 12px rgba(0,0,0,0.1)";
  }
}

/* ------------------------------------------------------------------ */
/*  Performance: Debounced callback hook (WB-1)                        */
/* ------------------------------------------------------------------ */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function useDebouncedCallback<T extends (...args: any[]) => void>(fn: T, delay: number): T {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  // Clean up timer on unmount
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  return useCallback((...args: Parameters<T>) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => fnRef.current(...args), delay);
  }, [delay]) as unknown as T;
}

/* ------------------------------------------------------------------ */
/*  Performance: Memoised product card (WB-4)                          */
/* ------------------------------------------------------------------ */
const PreviewProductCard = memo(function PreviewProductCard({
  n, i, cardStyle, cardShadow, primaryColor,
}: {
  n: number; i: number; cardStyle: string; cardShadow: string; primaryColor: string;
}) {
  const radius = getCardRadius(cardStyle);
  const shadow = getCardShadowCSS(cardShadow);
  const isNew = i < 2; // First 2 products get "New" badge
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: i * 0.1 }}
      style={{
        background: cardStyle === "minimal" ? "transparent" : "#fff",
        borderRadius: radius,
        overflow: "hidden",
        boxShadow: cardStyle === "minimal" ? "none" : shadow,
        border: cardStyle === "minimal" ? "1px solid var(--color-border)" : "1px solid rgba(0,0,0,0.05)",
        transition: "transform 0.2s, box-shadow 0.2s",
        cursor: "pointer",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-4px)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.transform = "none"; }}
    >
      <div style={{
        width: "100%", aspectRatio: "1",
        background: "linear-gradient(135deg, #f1f5f9 0%, #e9ecef 100%)",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: "4rem", position: "relative",
      }}>
        {n % 2 === 0 ? "👕" : "👚"}
        {/* "New" pill badge — top-left */}
        {isNew && (
          <div style={{ position: "absolute", top: "12px", left: "12px", background: "#10b981", color: "#fff", padding: "4px 10px", borderRadius: "20px", fontSize: "0.7rem", fontWeight: 700 }}>
            NEW
          </div>
        )}
        {/* Wishlist heart — top-right */}
        <div style={{
          position: "absolute", top: "12px", right: "12px",
          width: 28, height: 28, borderRadius: "50%",
          background: "rgba(255,255,255,0.85)", backdropFilter: "blur(4px)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: "0.85rem", color: "#9ca3af",
        }}>
          &#9825;
        </div>
        {/* Shop Now badge — bottom-right */}
        <div style={{ position: "absolute", bottom: "12px", right: "12px", background: "rgba(255,255,255,0.9)", backdropFilter: "blur(4px)", padding: "4px 8px", borderRadius: "20px", fontSize: "0.75rem", fontWeight: 600, color: primaryColor }}>
          Shop Now
        </div>
      </div>
      <div style={{ padding: "1.25rem" }}>
        <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "#1a1a1a", marginBottom: "0.25rem" }}>Premium Product {n}</div>
        <div style={{ display: "flex", gap: 4, marginTop: "0.3rem", marginBottom: "0.75rem" }}>
          {["#1A1A1A", "#FFFFFF", "#C0392B", "#1B2A4A"].slice(0, 3).map((hex) => (
            <div key={hex} style={{ width: 12, height: 12, borderRadius: "50%", background: hex, border: `1px solid ${hex === "#FFFFFF" ? "#d1d5db" : "rgba(0,0,0,0.1)"}` }} />
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontSize: "1.25rem", color: primaryColor, fontWeight: 800 }}>R299.00</div>
          <div style={{ background: primaryColor, color: "#fff", width: "32px", height: "32px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold" }}>+</div>
        </div>
      </div>
    </motion.div>
  );
});

export function WebsiteBuilderPage() {
  const { user } = useAuth();
  const { planCode: rawPlanCode, subscriptionStatus } = useDashboard();
  // Treat expired Pro as free
  const planCode = rawPlanCode === "pro" && subscriptionStatus === "expired" ? "free" : rawPlanCode;
  const headers = getAuthHeaders(user);

  const [theme, setTheme] = useState<ThemeData>({
    storeName: "",
    storeSlug: null,
    logoUrl: null,
    primaryColor: "#6366f1",
    secondaryColor: "#8b5cf6",
    fontFamily: "Inter",
    templateId: "starter",
    gradientEnabled: true,
    backgroundPattern: "none",
    heroSubtitle: "",
    heroCtaText: "Shop Now",
    productsTitle: "Our Products",
    faviconUrl: null,
    seoDescription: "",
    ogImageUrl: null,
    menuStyle: "default",
    footerStyle: "classic",
    footerTagline: "",
    cardStyle: "rounded",
    cardShadow: "medium",
    bannerOverlay: 0,
  });
  const [sections, setSections] = useState<SectionSettings>(DEFAULT_SECTIONS);
  const [activePanel, setActivePanel] = useState<ActivePanel>("template");
  const [viewport, setViewport] = useState<ViewportSize>("desktop");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);
  const [uploadingOg, setUploadingOg] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLInputElement>(null);
  const faviconRef = useRef<HTMLInputElement>(null);
  const ogRef = useRef<HTMLInputElement>(null);

  // Theme marketplace state
  const [purchasedThemes, setPurchasedThemes] = useState<Set<string>>(new Set());
  const [showPurchaseModal, setShowPurchaseModal] = useState<string | null>(null);
  const [purchasing, setPurchasing] = useState(false);
  const [paidThemeConfig, setPaidThemeConfig] = useState<PaidThemeConfig>({});

  // Paid theme preview state
  const [previewingPaidTheme, setPreviewingPaidTheme] = useState<string | null>(null);
  const [savedThemeBeforePreview, setSavedThemeBeforePreview] = useState<{ theme: ThemeData; sections: SectionSettings } | null>(null);

  // Undo/Redo
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const isUndoRedoRef = useRef(false);

  // Auto-save
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<"" | "saving" | "saved" | "error">("");
  const lastSavedRef = useRef<string>("");

  // Push to undo history when theme/sections change
  useEffect(() => {
    if (isUndoRedoRef.current) {
      isUndoRedoRef.current = false;
      return;
    }
    if (loading) return;
    const entry: HistoryEntry = { theme: { ...theme }, sections: JSON.parse(JSON.stringify(sections)) };
    setHistory((prev) => {
      const trimmed = prev.slice(0, historyIndex + 1);
      const next = [...trimmed, entry];
      if (next.length > MAX_HISTORY) next.shift();
      return next;
    });
    setHistoryIndex((prev) => Math.min(prev + 1, MAX_HISTORY - 1));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, sections]);

  const undo = useCallback(() => {
    if (historyIndex <= 0) return;
    isUndoRedoRef.current = true;
    const prev = history[historyIndex - 1];
    setTheme(prev.theme);
    setSections(prev.sections);
    setHistoryIndex((i) => i - 1);
  }, [history, historyIndex]);

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    isUndoRedoRef.current = true;
    const next = history[historyIndex + 1];
    setTheme(next.theme);
    setSections(next.sections);
    setHistoryIndex((i) => i + 1);
  }, [history, historyIndex]);

  // Keyboard shortcuts for undo/redo
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) { e.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [undo, redo]);

  // Load existing theme + sections + purchased themes on mount
  useEffect(() => {
    async function load() {
      try {
        const [themeRes, sectionsRes, themesRes, configRes] = await Promise.all([
          fetch(`${API_BASE}/seller/theme`, { headers }),
          fetch(`${API_BASE}/seller/storefront`, { headers }),
          fetch(`${API_BASE}/seller/themes`, { headers }),
          fetch(`${API_BASE}/seller/theme-config`, { headers }),
        ]);
        if (themeRes.ok) {
          const data = await themeRes.json() as ThemeData;
          setTheme(data);
        }
        if (sectionsRes.ok) {
          const data = await sectionsRes.json() as SectionSettings;
          // Force fixed nav links
          setSections({ ...data, menu: { ...data.menu, links: FIXED_NAV_LINKS } });
        }
        if (themesRes.ok) {
          const data = await themesRes.json() as { themes: Array<{ id: string; isFree: boolean; purchased: boolean }> };
          const purchased = new Set<string>();
          for (const t of data.themes) {
            if (t.isFree || t.purchased) purchased.add(t.id);
          }
          setPurchasedThemes(purchased);
        }
        if (configRes.ok) {
          const data = await configRes.json() as { config: PaidThemeConfig };
          setPaidThemeConfig(data.config || {});
        }
      } catch {
        // Use defaults
      }
      setLoading(false);
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = useCallback(async () => {
    if (previewingPaidTheme) {
      setSaveMessage("Purchase this theme to save & publish");
      setTimeout(() => setSaveMessage(""), 3000);
      return false;
    }
    setSaving(true);
    setSaveMessage("");
    try {
      const activeTmpl = TEMPLATES.find((t) => t.id === theme.templateId);
      const saveRequests: Promise<Response>[] = [
        fetch(`${API_BASE}/seller/theme`, {
          method: "PUT",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(theme),
        }),
        fetch(`${API_BASE}/seller/storefront`, {
          method: "PUT",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(sections),
        }),
      ];
      // Also save paid theme config if on a paid theme
      if (activeTmpl && !activeTmpl.isFree) {
        saveRequests.push(
          fetch(`${API_BASE}/seller/theme-config`, {
            method: "PUT",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify(paidThemeConfig),
          })
        );
      }
      const [themeRes, sectionsRes] = await Promise.all(saveRequests);

      if (!themeRes.ok || !sectionsRes.ok) {
        const errors: string[] = [];
        for (const res of [themeRes, sectionsRes]) {
          if (!res.ok) {
            try {
              const data = await res.json() as { error?: string };
              errors.push(data.error || `HTTP ${res.status}`);
            } catch {
              errors.push(`HTTP ${res.status}`);
            }
          }
        }
        const msg = errors.join("; ");
        if (themeRes.status === 401 || sectionsRes.status === 401 || themeRes.status === 404 || sectionsRes.status === 404) {
          setSaveMessage(`Session expired — please log out and log in again. (${msg})`);
        } else {
          setSaveMessage(`Failed to save: ${msg}`);
        }
        return false;
      } else {
        setSaveMessage("Saved!");
        lastSavedRef.current = JSON.stringify({ theme, sections });
        setTimeout(() => setSaveMessage(""), 2000);
        return true;
      }
    } catch {
      setSaveMessage("Failed to save — check your connection");
      return false;
    } finally {
      setSaving(false);
    }
  }, [theme, sections, headers, paidThemeConfig, previewingPaidTheme]);

  // WB-5: Auto-save: debounce 30s after changes — with smarter dirty detection
  const prevStateHashRef = useRef<string>("");
  useEffect(() => {
    if (loading || previewingPaidTheme) return;
    const currentState = JSON.stringify({ theme, sections });
    // Skip scheduling auto-save if state hasn't actually changed
    if (currentState === lastSavedRef.current || currentState === prevStateHashRef.current) return;
    prevStateHashRef.current = currentState;

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(async () => {
      // Re-check before saving to avoid redundant saves
      const latestState = JSON.stringify({ theme, sections });
      if (latestState === lastSavedRef.current) return;
      setAutoSaveStatus("saving");
      const ok = await save();
      setAutoSaveStatus(ok ? "saved" : "error");
      setTimeout(() => setAutoSaveStatus(""), 3000);
    }, 30000);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, sections, loading]);

  /* File upload helper — converts to base64 data URL so it survives save/reload */
  const fileToDataUrl = useCallback(
    (file: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      }),
    [],
  );

  /* Try server upload first, fall back to data URL */
  const uploadFile = useCallback(
    async (file: File): Promise<string | null> => {
      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch(`${API_BASE}/seller/assets`, {
          method: "POST",
          headers,
          body: fd,
        });
        if (res.ok) {
          const data = await res.json() as { assetUrl: string };
          return `${API_BASE}${data.assetUrl}`;
        }
      } catch { /* server upload failed, fall back */ }
      // Fallback: base64 data URL (works offline / when R2 is unavailable)
      return fileToDataUrl(file);
    },
    [headers, fileToDataUrl],
  );

  const handleFileUpload = useCallback(
    async (
      e: React.ChangeEvent<HTMLInputElement>,
      field: "logoUrl" | "faviconUrl" | "ogImageUrl",
      setUploading: (v: boolean) => void,
    ) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) { setSaveMessage("File too large (max 5MB)"); return; }
      if (!file.type.startsWith("image/")) { setSaveMessage("Only image files allowed"); return; }
      setUploading(true);
      const url = await uploadFile(file);
      if (url) setTheme((prev) => ({ ...prev, [field]: url }));
      setUploading(false);
    },
    [uploadFile],
  );

  const handleBannerUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) { setSaveMessage("File too large (max 5MB)"); return; }
      if (!file.type.startsWith("image/")) { setSaveMessage("Only image files allowed"); return; }
      setUploadingBanner(true);
      const url = await uploadFile(file);
      if (url) setSections((prev) => ({ ...prev, banner: { ...prev.banner, imageUrl: url } }));
      setUploadingBanner(false);
    },
    [uploadFile],
  );

  const updateTheme = <K extends keyof ThemeData>(key: K, value: ThemeData[K]) =>
    setTheme((prev) => ({ ...prev, [key]: value }));

  /* WB-1: Debounced theme update for high-frequency inputs (color pickers, sliders) */
  const debouncedUpdateTheme = useDebouncedCallback(
    <K extends keyof ThemeData>(key: K, value: ThemeData[K]) => updateTheme(key, value),
    50,
  );

  const updateSection = <K extends keyof SectionSettings>(section: K, data: Partial<SectionSettings[K]>) =>
    setSections((prev) => ({ ...prev, [section]: { ...prev[section], ...data } }));

  /* WB-1: Debounced section update for high-frequency inputs */
  const debouncedUpdateSection = useDebouncedCallback(
    <K extends keyof SectionSettings>(section: K, data: Partial<SectionSettings[K]>) => updateSection(section, data),
    50,
  );

  const applyTemplate = (templateId: string) => {
    const tmpl = TEMPLATES.find((t) => t.id === templateId);
    if (!tmpl) return;

    const isPaidAndUnowned = !tmpl.isFree && !purchasedThemes.has(tmpl.id);

    if (isPaidAndUnowned) {
      // Save current state so user can cancel the preview
      if (!previewingPaidTheme) {
        setSavedThemeBeforePreview({ theme: { ...theme }, sections: { ...sections } });
      }
      setPreviewingPaidTheme(tmpl.id);
    } else {
      setPreviewingPaidTheme(null);
      setSavedThemeBeforePreview(null);
    }

    // Apply the theme visually regardless (preview or permanent)
    setTheme((prev) => ({
      ...prev,
      templateId: tmpl.id,
      primaryColor: tmpl.defaults.primary,
      secondaryColor: tmpl.defaults.secondary,
      fontFamily: tmpl.defaults.font,
      menuStyle: tmpl.defaults.menuStyle,
      footerStyle: tmpl.defaults.footerStyle,
      cardStyle: tmpl.defaults.cardStyle,
      cardShadow: tmpl.defaults.cardShadow,
    }));
    setSections((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        layoutBgColor: tmpl.defaults.layoutBg,
        layoutTextColor: tmpl.defaults.layoutText
      }
    }));
  };

  const cancelPreview = () => {
    if (savedThemeBeforePreview) {
      setTheme(savedThemeBeforePreview.theme);
      setSections(savedThemeBeforePreview.sections);
    }
    setPreviewingPaidTheme(null);
    setSavedThemeBeforePreview(null);
  };

  const handlePurchaseTheme = async (themeId: string) => {
    // Premium themes require active Pro plan
    if (planCode !== "pro") {
      setShowPurchaseModal(null);
      setSaveMessage("Active Pro subscription required for premium themes. Upgrade in Settings → Billing.");
      setTimeout(() => setSaveMessage(""), 5000);
      return;
    }
    setPurchasing(true);
    try {
      const res = await fetch(`${API_BASE}/seller/themes/${themeId}/purchase`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
      });
      if (res.ok) {
        setPurchasedThemes((prev) => new Set([...prev, themeId]));
        setShowPurchaseModal(null);
        // Clear preview state — theme is now owned
        setPreviewingPaidTheme(null);
        setSavedThemeBeforePreview(null);
        // Auto-apply the newly purchased theme (if not already previewing it)
        const tmpl = TEMPLATES.find((t) => t.id === themeId);
        if (tmpl && theme.templateId !== tmpl.id) {
          setTheme((prev) => ({
            ...prev,
            templateId: tmpl.id,
            primaryColor: tmpl.defaults.primary,
            secondaryColor: tmpl.defaults.secondary,
            fontFamily: tmpl.defaults.font,
            menuStyle: tmpl.defaults.menuStyle,
            footerStyle: tmpl.defaults.footerStyle,
            cardStyle: tmpl.defaults.cardStyle,
            cardShadow: tmpl.defaults.cardShadow,
          }));
          setSections((prev) => ({
            ...prev,
            footer: { ...prev.footer, layoutBgColor: tmpl.defaults.layoutBg, layoutTextColor: tmpl.defaults.layoutText }
          }));
        }
        setSaveMessage("Theme purchased & applied!");
        setTimeout(() => setSaveMessage(""), 3000);
      } else {
        const data = await res.json() as { error?: string; requiresPro?: boolean };
        if (data.requiresPro) {
          setSaveMessage("Active Pro subscription required for premium themes.");
        } else {
          setSaveMessage(`Purchase failed: ${data.error || "Unknown error"}`);
        }
      }
    } catch {
      setSaveMessage("Purchase failed — check your connection");
    } finally {
      setPurchasing(false);
    }
  };

  const savePaidThemeConfig = useCallback(async (config: PaidThemeConfig) => {
    setPaidThemeConfig(config);
    try {
      await fetch(`${API_BASE}/seller/theme-config`, {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
    } catch { /* silent */ }
  }, [headers]);

  const applyPalette = (primary: string, secondary: string) => {
    setTheme((prev) => ({ ...prev, primaryColor: primary, secondaryColor: secondary }));
  };

  /* Computed values (WB-2: memoized to avoid recomputing on every render) */
  const heroBg = useMemo(() => {
    const heroType = sections.banner.heroType || "banner";
    if (heroType === "gradient" || heroType === "video") {
      return theme.gradientEnabled
        ? `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor})`
        : theme.primaryColor;
    }
    return sections.banner.imageUrl
      ? `url(${sections.banner.imageUrl}) center/cover`
      : theme.gradientEnabled
        ? `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor})`
        : theme.primaryColor;
  }, [sections.banner.imageUrl, sections.banner.heroType, theme.gradientEnabled, theme.primaryColor, theme.secondaryColor]);

  const patternCss = useMemo(
    () => BG_PATTERNS.find((p) => p.id === theme.backgroundPattern)?.css || "none",
    [theme.backgroundPattern],
  );
  const viewportWidth = useMemo(
    () => viewport === "desktop" ? "100%" : viewport === "tablet" ? "768px" : "375px",
    [viewport],
  );

  const cardRadius = useMemo(() => getCardRadius(theme.cardStyle), [theme.cardStyle]);
  const cardShadowCss = useMemo(() => getCardShadowCSS(theme.cardShadow), [theme.cardShadow]);

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "4rem" }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="website-builder">
      {/* ====== Sidebar ====== */}
      <aside className="wb-sidebar">
        <div className="wb-sidebar__tabs">
          {([
            { id: "template" as const, icon: "🎨", label: "Theme" },
            { id: "colors" as const, icon: "🎯", label: "Colors" },
            { id: "hero" as const, icon: "🖼️", label: "Hero" },
            { id: "products" as const, icon: "👕", label: "Products" },
            { id: "footer" as const, icon: "📋", label: "Footer" },
            { id: "seo" as const, icon: "🔍", label: "SEO" },
            ...(() => {
              const activeTmpl = TEMPLATES.find((t) => t.id === theme.templateId);
              return activeTmpl && !activeTmpl.isFree ? [{ id: "effects" as const, icon: "✨", label: "Effects" }] : [];
            })(),
          ]).map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`wb-sidebar__tab ${activePanel === tab.id ? "wb-sidebar__tab--active" : ""}`}
              onClick={() => setActivePanel(activePanel === tab.id ? null : tab.id)}
            >
              <span>{tab.icon}</span>
              <span className="wb-sidebar__tab-label">{tab.label}</span>
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {activePanel && (
            <motion.div 
              key={activePanel}
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -20, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="wb-sidebar__panel"
            >
              {/* TEMPLATE PANEL */}
              {activePanel === "template" && (
              <div className="wb-panel">
                <h3 className="wb-panel__title">Template &amp; Font</h3>
                <div className="wb-templates">
                  {TEMPLATES.map((t) => {
                    const owned = t.isFree || purchasedThemes.has(t.id);
                    const isPreviewing = previewingPaidTheme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={`wb-template-card ${theme.templateId === t.id ? "wb-template-card--selected" : ""}`}
                        onClick={() => applyTemplate(t.id)}
                      >
                        <div className="wb-template-card__preview" style={{ background: t.preview, position: "relative" }}>
                          <span style={{
                            position: "absolute", top: 4, right: 4,
                            background: isPreviewing ? "#8b5cf6" : t.isFree ? "#10b981" : owned ? "#3b82f6" : planCode !== "pro" && !t.isFree ? "#6b7581" : "#f59e0b",
                            color: "#fff", fontSize: "0.6rem", fontWeight: 700,
                            padding: "2px 6px", borderRadius: 8,
                          }}>
                            {isPreviewing ? "PREVIEWING" : t.isFree ? "FREE" : owned ? "OWNED" : planCode !== "pro" ? "PRO" : `R${t.priceZar}`}
                          </span>
                          {!t.isFree && planCode !== "pro" && (
                            <span style={{
                              position: "absolute", bottom: 4, left: 4,
                              background: "rgba(0,0,0,0.7)", color: "#fbbf24",
                              fontSize: "0.55rem", fontWeight: 700,
                              padding: "2px 6px", borderRadius: 6,
                            }}>
                              🔒 R{t.priceZar} · Pro Plan
                            </span>
                          )}
                        </div>
                        <div className="wb-template-card__name">{t.name}</div>
                        <div className="wb-template-card__desc">{t.description}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="wb-panel__group">
                  <label>Font Family</label>
                  <select value={theme.fontFamily} onChange={(e) => updateTheme("fontFamily", e.target.value)} style={{ fontFamily: theme.fontFamily }}>
                    {FONTS.map((f) => (
                      <option key={f.id} value={f.id} style={{ fontFamily: f.id }}>{f.label}</option>
                    ))}
                  </select>
                </div>

                <div className="wb-panel__group">
                  <label>Store Name</label>
                  <input type="text" value={theme.storeName} onChange={(e) => updateTheme("storeName", e.target.value)} placeholder="My Store" />
                </div>

                <div className="wb-panel__group">
                  <label>Logo</label>
                  <input ref={logoRef} type="file" accept="image/*" hidden onChange={(e) => handleFileUpload(e, "logoUrl", setUploadingLogo)} />
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    {theme.logoUrl && <img src={theme.logoUrl} alt="Logo" style={{ height: 36, borderRadius: 6, background: "rgba(255,255,255,0.1)", padding: 2 }} />}
                    <button type="button" className="btn-outline btn-sm" onClick={() => logoRef.current?.click()} disabled={uploadingLogo}>
                      {uploadingLogo ? "Uploading…" : theme.logoUrl ? "Change" : "Upload Logo"}
                    </button>
                    {theme.logoUrl && <button type="button" className="btn-ghost btn-sm" onClick={() => updateTheme("logoUrl", null)}>✕</button>}
                  </div>
                </div>

                <div className="wb-panel__group">
                  <label>Background Pattern</label>
                  <div className="wb-pattern-grid">
                    {BG_PATTERNS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`wb-pattern-btn ${theme.backgroundPattern === p.id ? "wb-pattern-btn--active" : ""}`}
                        onClick={() => updateTheme("backgroundPattern", p.id)}
                        style={{ backgroundImage: p.css !== "none" ? p.css : undefined, backgroundSize: p.id === "dots" ? "12px 12px" : p.id === "grid" ? "20px 20px" : undefined, backgroundColor: "#f8f9fa" }}
                      >
                        <span className="wb-pattern-btn__label">{p.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* COLORS PANEL */}
            {activePanel === "colors" && (
              <div className="wb-panel">
                <h3 className="wb-panel__title">Colors</h3>
                <div className="wb-panel__group">
                  <label>Color Palettes</label>
                  <div className="wb-palette-grid">
                    {COLOR_PALETTES.map((p) => (
                      <button key={p.name} type="button" className={`wb-palette-btn ${theme.primaryColor === p.primary && theme.secondaryColor === p.secondary ? "wb-palette-btn--active" : ""}`} onClick={() => applyPalette(p.primary, p.secondary)} title={p.name}>
                        <span className="wb-palette-swatch" style={{ background: p.primary }} />
                        <span className="wb-palette-swatch" style={{ background: p.secondary }} />
                        <span className="wb-palette-label">{p.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="wb-panel__group">
                  <label>Primary Color</label>
                  <div className="wb-color-row">
                    <input type="color" value={theme.primaryColor} onChange={(e) => debouncedUpdateTheme("primaryColor", e.target.value)} className="wb-color-input" />
                    <input type="text" value={theme.primaryColor} onChange={(e) => updateTheme("primaryColor", e.target.value)} style={{ flex: 1 }} />
                  </div>
                </div>
                <div className="wb-panel__group">
                  <label>Secondary Color</label>
                  <div className="wb-color-row">
                    <input type="color" value={theme.secondaryColor} onChange={(e) => debouncedUpdateTheme("secondaryColor", e.target.value)} className="wb-color-input" />
                    <input type="text" value={theme.secondaryColor} onChange={(e) => updateTheme("secondaryColor", e.target.value)} style={{ flex: 1 }} />
                  </div>
                </div>
                <div className="wb-panel__group">
                  <label className="wb-checkbox-label">
                    <input type="checkbox" checked={theme.gradientEnabled} onChange={(e) => updateTheme("gradientEnabled", e.target.checked)} />
                    Enable gradient backgrounds
                  </label>
                  {theme.gradientEnabled && (
                    <div className="wb-gradient-preview" style={{ background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor})` }} />
                  )}
                </div>
                <div style={{ height: '1px', background: 'var(--color-border)', margin: '1rem 0' }} />
                <div className="wb-panel__group">
                  <label>Header & Footer Background</label>
                  <div className="wb-color-row">
                    <input type="color" value={sections.footer.layoutBgColor?.startsWith('#') ? sections.footer.layoutBgColor : '#111827'} onChange={(e) => debouncedUpdateSection("footer", { layoutBgColor: e.target.value })} className="wb-color-input" />
                    <input type="text" value={sections.footer.layoutBgColor || '#111827'} onChange={(e) => updateSection("footer", { layoutBgColor: e.target.value })} style={{ flex: 1 }} />
                  </div>
                </div>
                <div className="wb-panel__group">
                  <label>Header & Footer Text Color</label>
                  <div className="wb-color-row">
                    <input type="color" value={sections.footer.layoutTextColor?.startsWith('#') ? sections.footer.layoutTextColor : '#ffffff'} onChange={(e) => debouncedUpdateSection("footer", { layoutTextColor: e.target.value })} className="wb-color-input" />
                    <input type="text" value={sections.footer.layoutTextColor || '#ffffff'} onChange={(e) => updateSection("footer", { layoutTextColor: e.target.value })} style={{ flex: 1 }} />
                  </div>
                </div>
              </div>
            )}

            {/* HERO PANEL */}
            {activePanel === "hero" && (() => {
              const heroType = sections.banner.heroType || "banner";
              const activeTmpl = TEMPLATES.find((t) => t.id === theme.templateId);
              const themeIsPaid = activeTmpl ? !activeTmpl.isFree : false;
              return (
              <div className="wb-panel">
                <h3 className="wb-panel__title">Hero Banner</h3>

                {/* Announcement Bar */}
                <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
                  <label className="wb-checkbox-label">
                    <input type="checkbox" checked={sections.announcement?.enabled || false} onChange={(e) => setSections((prev) => ({ ...prev, announcement: { ...prev.announcement || { text: "", link: "" }, enabled: e.target.checked } }))} />
                    Announcement Bar
                  </label>
                  {sections.announcement?.enabled && (
                    <>
                      <input type="text" value={sections.announcement?.text || ""} onChange={(e) => setSections((prev) => ({ ...prev, announcement: { ...prev.announcement || { enabled: true, link: "" }, text: e.target.value } }))} placeholder="Free shipping on orders over R500!" style={{ marginTop: "0.5rem" }} />
                      <input type="text" value={sections.announcement?.link || ""} onChange={(e) => setSections((prev) => ({ ...prev, announcement: { ...prev.announcement || { enabled: true, text: "" }, link: e.target.value } }))} placeholder="Link URL (optional)" style={{ marginTop: "0.25rem" }} />
                    </>
                  )}
                </div>

                <div className="wb-panel__group">
                  <label>Hero Type</label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
                    {([
                      { id: "banner", label: "Banner", desc: "Image or gradient", paid: false },
                      { id: "video", label: "Video", desc: "Video background", paid: true },
                      { id: "gradient", label: "Gradient", desc: "Gradient only", paid: false },
                      { id: "slideshow", label: "Slideshow", desc: "Image slideshow", paid: true },
                    ] as const).map((ht) => (
                      <button key={ht.id} type="button" className={`wb-palette-btn ${heroType === ht.id ? "wb-palette-btn--active" : ""}`} onClick={() => updateSection("banner", { heroType: ht.id })} style={{ flexDirection: "column", alignItems: "flex-start", padding: "0.5rem", position: "relative" }}>
                        <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{ht.label}</span>
                        <span style={{ fontSize: "0.6rem", color: "var(--color-text-muted)" }}>{ht.desc}</span>
                        {ht.paid && <span style={{ position: "absolute", top: 4, right: 4, background: "#f59e0b", color: "#fff", fontSize: "0.5rem", fontWeight: 700, padding: "1px 4px", borderRadius: 6 }}>PRO</span>}
                      </button>
                    ))}
                  </div>
                  {(heroType === "video" || heroType === "slideshow") && !themeIsPaid && (
                    <div style={{ marginTop: "0.5rem", padding: "0.75rem", background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.3)", borderRadius: 8, fontSize: "0.8rem", color: "#92400e" }}>
                      Paid theme required for {heroType} hero. Select a premium theme to use this feature.
                    </div>
                  )}
                </div>

                <div className="wb-panel__group">
                  <label>Heading</label>
                  <input type="text" value={sections.banner.heading} onChange={(e) => updateSection("banner", { heading: e.target.value })} placeholder="Welcome to our store!" />
                </div>
                <div className="wb-panel__group">
                  <label>Subtitle</label>
                  <input type="text" value={theme.heroSubtitle} onChange={(e) => updateTheme("heroSubtitle", e.target.value)} placeholder="Discover unique designs crafted with care" />
                </div>
                <div className="wb-panel__group">
                  <label>CTA Button Text</label>
                  <input type="text" value={theme.heroCtaText} onChange={(e) => updateTheme("heroCtaText", e.target.value)} placeholder="Shop Now" />
                </div>

                <div style={{ height: '1px', background: 'var(--color-border)', margin: '0.75rem 0' }} />
                <div className="wb-panel__group">
                  <label>Secondary CTA Button</label>
                  <input type="text" value={theme.heroCtaText2 || ""} onChange={(e) => updateTheme("heroCtaText2", e.target.value)} placeholder="Learn More" />
                </div>
                <div className="wb-panel__group">
                  <label>Secondary CTA Link</label>
                  <input type="text" value={theme.heroCtaLink2 || ""} onChange={(e) => updateTheme("heroCtaLink2", e.target.value)} placeholder="/about or #products-section" />
                </div>
                <div style={{ height: '1px', background: 'var(--color-border)', margin: '0.75rem 0' }} />

                {heroType === "video" && (
                  <div className="wb-panel__group">
                    <label>Video URL</label>
                    <input type="text" value={sections.banner.videoUrl || ""} onChange={(e) => updateSection("banner", { videoUrl: e.target.value })} placeholder="https://youtube.com/watch?v=... or .mp4 URL" />
                    <small style={{ color: "var(--color-text-muted)", fontSize: "0.7rem" }}>YouTube or direct video URL. Autoplay, muted, loop.</small>
                  </div>
                )}

                {heroType !== "gradient" && heroType !== "video" && (
                  <div className="wb-panel__group">
                    <label>Banner Image</label>
                    <input ref={bannerRef} type="file" accept="image/*" hidden onChange={handleBannerUpload} />
                    <button type="button" className="btn-outline btn-sm" onClick={() => bannerRef.current?.click()} disabled={uploadingBanner}>
                      {uploadingBanner ? "Uploading…" : sections.banner.imageUrl ? "Change Image" : "Upload Banner"}
                    </button>
                    {sections.banner.imageUrl && (
                      <>
                        <img src={sections.banner.imageUrl} alt="Banner" style={{ width: "100%", borderRadius: 8, maxHeight: 120, objectFit: "cover", marginTop: "0.5rem" }} />
                        <button type="button" className="btn-ghost btn-sm" style={{ marginTop: "0.25rem" }} onClick={() => updateSection("banner", { imageUrl: null })}>Remove Image</button>
                      </>
                    )}
                  </div>
                )}

                <div className="wb-panel__group">
                  <label>Banner Overlay</label>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <input type="range" min="0" max="0.7" step="0.05" value={theme.bannerOverlay} onChange={(e) => debouncedUpdateTheme("bannerOverlay", parseFloat(e.target.value))} style={{ flex: 1 }} />
                    <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", minWidth: 32 }}>{Math.round(theme.bannerOverlay * 100)}%</span>
                  </div>
                </div>

                <div className="wb-panel__group">
                  <label>Menu Style</label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
                    {MENU_STYLES.map((ms) => (
                      <button key={ms.id} type="button" className={`wb-palette-btn ${theme.menuStyle === ms.id ? "wb-palette-btn--active" : ""}`} onClick={() => updateTheme("menuStyle", ms.id)} style={{ flexDirection: "column", alignItems: "flex-start", padding: "0.5rem" }}>
                        <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{ms.label}</span>
                        <span style={{ fontSize: "0.6rem", color: "var(--color-text-muted)" }}>{ms.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="wb-panel__group">
                  <label>Navigation Links</label>
                  {FIXED_NAV_LINKS.map((link, i) => (
                    <div key={i} style={{ display: "flex", gap: "0.25rem", marginBottom: "0.25rem" }}>
                      <input type="text" value={link} disabled style={{ flex: 1, opacity: 0.6, cursor: "not-allowed" }} />
                    </div>
                  ))}
                </div>
              </div>
              );
            })()}

            {/* PRODUCTS PANEL */}
            {activePanel === "products" && (
              <div className="wb-panel">
                <h3 className="wb-panel__title">Products Section</h3>
                <div className="wb-panel__group">
                  <label>Section Title</label>
                  <input type="text" value={theme.productsTitle} onChange={(e) => updateTheme("productsTitle", e.target.value)} placeholder="Our Products" />
                </div>
                <div className="wb-panel__group">
                  <label>Layout</label>
                  <select value={sections.products.layout} onChange={(e) => updateSection("products", { layout: e.target.value })}>
                    <option value="grid">Grid (2 columns)</option>
                    <option value="list">List (1 column)</option>
                    <option value="carousel">Carousel</option>
                  </select>
                </div>
                <div style={{ height: '1px', background: 'var(--color-border)', margin: '1rem 0' }} />
                <div className="wb-panel__group">
                  <label>Card Style</label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.4rem" }}>
                    {CARD_STYLES.map((cs) => (
                      <button key={cs.id} type="button" className={`wb-palette-btn ${theme.cardStyle === cs.id ? "wb-palette-btn--active" : ""}`} onClick={() => updateTheme("cardStyle", cs.id)} style={{ justifyContent: "center", padding: "0.5rem 0.25rem" }}>
                        <span style={{ fontSize: "0.7rem", fontWeight: 600 }}>{cs.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="wb-panel__group">
                  <label>Card Shadow</label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
                    {CARD_SHADOWS.map((cs) => (
                      <button key={cs.id} type="button" className={`wb-palette-btn ${theme.cardShadow === cs.id ? "wb-palette-btn--active" : ""}`} onClick={() => updateTheme("cardShadow", cs.id)} style={{ justifyContent: "center", padding: "0.5rem 0.25rem" }}>
                        <span style={{ fontSize: "0.7rem", fontWeight: 600 }}>{cs.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="wb-panel__group">
                  <label>Preview</label>
                  <div style={{ background: "#f8f9fa", borderRadius: cardRadius, boxShadow: cardShadowCss, padding: "1rem", border: "1px solid var(--color-border)", transition: "all 0.2s" }}>
                    <div style={{ background: "linear-gradient(135deg, #e2e8f0, #f1f5f9)", borderRadius: `calc(${cardRadius} - 4px)`, height: 60, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.5rem", marginBottom: "0.5rem" }}>👕</div>
                    <div style={{ fontSize: "0.8rem", fontWeight: 700 }}>Sample Product</div>
                    <div style={{ fontSize: "0.75rem", color: theme.primaryColor, fontWeight: 700 }}>R299.00</div>
                  </div>
                </div>
              </div>
            )}

            {/* FOOTER PANEL */}
            {activePanel === "footer" && (
              <div className="wb-panel">
                <h3 className="wb-panel__title">Footer</h3>
                
                <div className="wb-panel__group">
                  <label>Footer Layout</label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
                    {FOOTER_LAYOUTS.map((fl) => (
                      <button key={fl.id} type="button" className={`wb-palette-btn ${theme.footerStyle === fl.id ? "wb-palette-btn--active" : ""}`} onClick={() => updateTheme("footerStyle", fl.id)} style={{ flexDirection: "column", alignItems: "flex-start", padding: "0.5rem" }}>
                        <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{fl.label}</span>
                        <span style={{ fontSize: "0.6rem", color: "var(--color-text-muted)" }}>{fl.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="wb-panel__group">
                  <label>Footer Tagline</label>
                  <input type="text" value={theme.footerTagline} onChange={(e) => updateTheme("footerTagline", e.target.value)} placeholder="Quality custom apparel designed with passion." />
                </div>

                <div style={{ height: "1px", background: "var(--color-border)", margin: "0.75rem 0" }} />

                {/* Newsletter toggle */}
                <div className="wb-panel__group">
                  <label className="wb-checkbox-label">
                    <input type="checkbox" checked={sections.footer.newsletterEnabled || false} onChange={(e) => updateSection("footer", { newsletterEnabled: e.target.checked })} />
                    Newsletter Signup
                  </label>
                  <small style={{ color: "var(--color-text-muted)" }}>Show email subscription form in footer</small>
                </div>

                <div style={{ height: "1px", background: "var(--color-border)", margin: "0.75rem 0" }} />

                {/* Social Media Links */}
                <div className="wb-panel__group">
                  <label style={{ fontWeight: 600, marginBottom: "0.5rem", display: "block" }}>Social Media Links</label>
                  {(["instagram", "tiktok", "twitter", "facebook"] as const).map((platform) => (
                    <div key={platform} style={{ marginBottom: "0.35rem" }}>
                      <input
                        type="url"
                        value={sections.footer.socialMediaLinks?.[platform] || ""}
                        onChange={(e) => updateSection("footer", { socialMediaLinks: { ...sections.footer.socialMediaLinks, [platform]: e.target.value } })}
                        placeholder={`${platform.charAt(0).toUpperCase() + platform.slice(1)} URL`}
                        style={{ width: "100%" }}
                      />
                    </div>
                  ))}
                </div>

                <div style={{ height: "1px", background: "var(--color-border)", margin: "0.75rem 0" }} />

                {/* Custom Footer Columns */}
                <div className="wb-panel__group">
                  <label style={{ fontWeight: 600, marginBottom: "0.5rem", display: "block" }}>Custom Footer Columns</label>
                  {(sections.footer.footerColumns || []).map((col, ci) => (
                    <div key={ci} style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: "0.5rem", marginBottom: "0.5rem" }}>
                      <div style={{ display: "flex", gap: "0.25rem", alignItems: "center", marginBottom: "0.35rem" }}>
                        <input type="text" value={col.title} onChange={(e) => {
                          const cols = [...(sections.footer.footerColumns || [])];
                          cols[ci] = { ...cols[ci], title: e.target.value };
                          updateSection("footer", { footerColumns: cols });
                        }} placeholder="Column title" style={{ flex: 1, fontWeight: 600 }} />
                        <button type="button" className="btn-ghost btn-sm" onClick={() => {
                          const cols = (sections.footer.footerColumns || []).filter((_, i) => i !== ci);
                          updateSection("footer", { footerColumns: cols });
                        }} style={{ fontSize: "0.8rem", padding: "2px 6px" }}>✕</button>
                      </div>
                      {col.links.map((link, li) => (
                        <div key={li} style={{ display: "flex", gap: "0.25rem", marginBottom: "0.2rem" }}>
                          <input type="text" value={link.label} onChange={(e) => {
                            const cols = [...(sections.footer.footerColumns || [])];
                            const links = [...cols[ci].links];
                            links[li] = { ...links[li], label: e.target.value };
                            cols[ci] = { ...cols[ci], links };
                            updateSection("footer", { footerColumns: cols });
                          }} placeholder="Label" style={{ flex: 1, fontSize: "0.8rem" }} />
                          <input type="text" value={link.url} onChange={(e) => {
                            const cols = [...(sections.footer.footerColumns || [])];
                            const links = [...cols[ci].links];
                            links[li] = { ...links[li], url: e.target.value };
                            cols[ci] = { ...cols[ci], links };
                            updateSection("footer", { footerColumns: cols });
                          }} placeholder="URL" style={{ flex: 1, fontSize: "0.8rem" }} />
                          <button type="button" className="btn-ghost btn-sm" onClick={() => {
                            const cols = [...(sections.footer.footerColumns || [])];
                            cols[ci] = { ...cols[ci], links: cols[ci].links.filter((_, i) => i !== li) };
                            updateSection("footer", { footerColumns: cols });
                          }} style={{ fontSize: "0.7rem", padding: "2px 4px" }}>✕</button>
                        </div>
                      ))}
                      <button type="button" className="btn-ghost btn-sm" onClick={() => {
                        const cols = [...(sections.footer.footerColumns || [])];
                        cols[ci] = { ...cols[ci], links: [...cols[ci].links, { label: "", url: "" }] };
                        updateSection("footer", { footerColumns: cols });
                      }} style={{ fontSize: "0.75rem" }}>+ Add Link</button>
                    </div>
                  ))}
                  <button type="button" className="btn-outline btn-sm" onClick={() => {
                    const cols = [...(sections.footer.footerColumns || []), { title: "Links", links: [{ label: "", url: "" }] }];
                    updateSection("footer", { footerColumns: cols });
                  }}>+ Add Column</button>
                </div>
              </div>
            )}

            {/* SEO PANEL */}
            {activePanel === "seo" && (
              <div className="wb-panel">
                <h3 className="wb-panel__title">SEO &amp; Meta</h3>
                {planCode !== "pro" ? (
                  <div style={{
                    padding: "2rem 1.5rem",
                    textAlign: "center",
                    background: "linear-gradient(135deg, rgba(123,44,191,0.05), rgba(99,102,241,0.05))",
                    borderRadius: "12px",
                    border: "1px solid rgba(123,44,191,0.1)",
                  }}>
                    <div style={{ fontSize: "2rem", marginBottom: "0.75rem" }}>🔍</div>
                    <h4 style={{ margin: "0 0 0.5rem", fontWeight: 700 }}>Unlock SEO Tools</h4>
                    <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", marginBottom: "1rem", lineHeight: 1.5 }}>
                      Upgrade to Pro to customize meta descriptions, OG images for social sharing, and favicons to boost your store's visibility.
                    </p>
                    <a href="/dashboard/settings" className="btn" style={{ textDecoration: "none", display: "inline-block" }}>
                      Upgrade to Pro
                    </a>
                  </div>
                ) : (
                  <>
                    <div className="wb-panel__group">
                      <label>Meta Description</label>
                      <textarea value={theme.seoDescription} onChange={(e) => updateTheme("seoDescription", e.target.value)} placeholder="A short description of your store for search engines…" rows={3} style={{ resize: "vertical" }} />
                      <small style={{ color: "var(--color-text-muted)" }}>{theme.seoDescription.length}/160 characters</small>
                    </div>
                    <div className="wb-panel__group">
                      <label>OG Image (social sharing)</label>
                      <input ref={ogRef} type="file" accept="image/*" hidden onChange={(e) => handleFileUpload(e, "ogImageUrl", setUploadingOg)} />
                      <button type="button" className="btn-outline btn-sm" onClick={() => ogRef.current?.click()} disabled={uploadingOg}>
                        {uploadingOg ? "Uploading…" : theme.ogImageUrl ? "Change OG Image" : "Upload OG Image"}
                      </button>
                      {theme.ogImageUrl && (
                        <>
                          <img src={theme.ogImageUrl} alt="OG preview" style={{ width: "100%", borderRadius: 8, maxHeight: 100, objectFit: "cover", marginTop: "0.5rem" }} />
                          <button type="button" className="btn-ghost btn-sm" style={{ marginTop: "0.25rem" }} onClick={() => updateTheme("ogImageUrl", null)}>Remove</button>
                        </>
                      )}
                    </div>
                    <div className="wb-panel__group">
                      <label>Favicon</label>
                      <input ref={faviconRef} type="file" accept="image/*" hidden onChange={(e) => handleFileUpload(e, "faviconUrl", setUploadingFavicon)} />
                      <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                        {theme.faviconUrl && <img src={theme.faviconUrl} alt="Favicon" style={{ width: 24, height: 24, borderRadius: 4 }} />}
                        <button type="button" className="btn-outline btn-sm" onClick={() => faviconRef.current?.click()} disabled={uploadingFavicon}>
                          {uploadingFavicon ? "Uploading…" : theme.faviconUrl ? "Change" : "Upload Favicon"}
                        </button>
                        {theme.faviconUrl && <button type="button" className="btn-ghost btn-sm" onClick={() => updateTheme("faviconUrl", null)}>✕</button>}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* EFFECTS PANEL (paid themes only) */}
            {activePanel === "effects" && (() => {
              const activeTmpl = TEMPLATES.find((t) => t.id === theme.templateId);
              const features = activeTmpl?.features || [];
              return (
                <div className="wb-panel">
                  <h3 className="wb-panel__title">Theme Effects</h3>
                  <p style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginBottom: "1rem" }}>Configure premium elements for your {activeTmpl?.name} theme.</p>

                  {/* Countdown Timer */}
                  {(features.includes("countdown")) && (
                    <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
                      <label className="wb-checkbox-label">
                        <input type="checkbox" checked={paidThemeConfig.countdownEnabled || false} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, countdownEnabled: e.target.checked })} />
                        Countdown Timer
                      </label>
                      {paidThemeConfig.countdownEnabled && (
                        <>
                          <label style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>End Date & Time</label>
                          <input type="datetime-local" value={paidThemeConfig.countdownEndDate || ""} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, countdownEndDate: e.target.value })} />
                          <label style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>Label</label>
                          <input type="text" value={paidThemeConfig.countdownLabel || ""} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, countdownLabel: e.target.value })} placeholder="Sale ends in:" />
                        </>
                      )}
                    </div>
                  )}

                  {/* Conversion Bar */}
                  {(features.includes("conversion-bar")) && (
                    <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
                      <label className="wb-checkbox-label">
                        <input type="checkbox" checked={paidThemeConfig.conversionBarEnabled || false} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, conversionBarEnabled: e.target.checked })} />
                        Conversion Bar
                      </label>
                      {paidThemeConfig.conversionBarEnabled && (
                        <>
                          <label style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>Bar Text</label>
                          <input type="text" value={paidThemeConfig.conversionBarText || ""} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, conversionBarText: e.target.value })} placeholder="Free shipping on orders over R500!" />
                        </>
                      )}
                    </div>
                  )}

                  {/* Social Proof */}
                  {(features.includes("social-toast")) && (
                    <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
                      <label className="wb-checkbox-label">
                        <input type="checkbox" checked={paidThemeConfig.socialProofEnabled || false} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, socialProofEnabled: e.target.checked })} />
                        Social Proof Toasts
                      </label>
                      {paidThemeConfig.socialProofEnabled && (
                        <>
                          <label style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>Interval (seconds)</label>
                          <input type="number" min={5} max={60} value={paidThemeConfig.socialProofInterval || 15} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, socialProofInterval: parseInt(e.target.value) || 15 })} />
                        </>
                      )}
                    </div>
                  )}

                  {/* Animation Style */}
                  {(features.includes("scroll-animations")) && (
                    <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
                      <label>Animation Style</label>
                      <select value={paidThemeConfig.animationStyle || "fadeUp"} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, animationStyle: e.target.value })}>
                        <option value="fadeUp">Fade Up</option>
                        <option value="scaleIn">Scale In</option>
                        <option value="slideIn">Slide In</option>
                      </select>
                    </div>
                  )}

                  {/* Marquee Ticker */}
                  {(features.includes("marquee")) && (
                    <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
                      <label>Marquee Text</label>
                      <input type="text" value={paidThemeConfig.marqueeText || ""} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, marqueeText: e.target.value })} placeholder="NEW DROP ALERT — LIMITED EDITION" />
                      <label style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>Speed</label>
                      <input type="range" min={5} max={30} value={paidThemeConfig.marqueeSpeed || 15} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, marqueeSpeed: parseInt(e.target.value) })} />
                    </div>
                  )}

                  {/* Particles */}
                  {(features.includes("particles")) && (
                    <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
                      <label>Particle Type</label>
                      <select value={paidThemeConfig.particleType || "snow"} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, particleType: e.target.value })}>
                        <option value="snow">Snow</option>
                        <option value="confetti">Confetti</option>
                        <option value="leaves">Leaves</option>
                      </select>
                      <label style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>Density</label>
                      <input type="range" min={10} max={60} value={paidThemeConfig.particleDensity || 30} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, particleDensity: parseInt(e.target.value) })} />
                    </div>
                  )}

                  {features.length === 0 && (
                    <p style={{ fontSize: "0.8rem", color: "var(--color-text-muted)" }}>No configurable effects for this theme.</p>
                  )}
                </div>
              );
            })()}
          </motion.div>
        )}
        </AnimatePresence>

        {/* Save */}
        <div className="wb-sidebar__save">
          <button type="button" className="btn btn-full" onClick={save} disabled={saving || !!previewingPaidTheme}>
            {previewingPaidTheme ? "Purchase Theme to Save" : saving ? "Saving…" : "Save & Publish"}
          </button>
          {saveMessage && <small style={{ color: saveMessage === "Saved!" ? "var(--color-success)" : "var(--color-danger)", marginTop: "0.25rem" }}>{saveMessage}</small>}
        </div>
      </aside>

      {/* ====== Live Preview ====== */}
      <div className="wb-preview">
        {/* Viewport Toggle */}
        <div className="wb-viewport-bar" style={{ display: 'flex', gap: '8px', background: 'var(--color-surface)', padding: '8px 12px', borderRadius: '12px', boxShadow: 'var(--shadow-sm)', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Undo/Redo */}
          <div style={{ display: 'flex', gap: '4px', borderRight: '1px solid var(--color-border)', paddingRight: '8px', marginRight: '4px' }}>
            <button type="button" onClick={undo} disabled={historyIndex <= 0} style={{ background: 'transparent', border: 'none', cursor: historyIndex <= 0 ? 'not-allowed' : 'pointer', opacity: historyIndex <= 0 ? 0.3 : 1, fontSize: '1rem', padding: '4px 6px', borderRadius: '6px' }} title="Undo (Ctrl+Z)">↩️</button>
            <button type="button" onClick={redo} disabled={historyIndex >= history.length - 1} style={{ background: 'transparent', border: 'none', cursor: historyIndex >= history.length - 1 ? 'not-allowed' : 'pointer', opacity: historyIndex >= history.length - 1 ? 0.3 : 1, fontSize: '1rem', padding: '4px 6px', borderRadius: '6px' }} title="Redo (Ctrl+Y)">↪️</button>
          </div>

          {(["desktop", "tablet", "mobile"] as ViewportSize[]).map((v) => (
            <motion.button 
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              key={v} 
              type="button" 
              className={`wb-viewport-btn ${viewport === v ? "wb-viewport-btn--active" : ""}`} 
              onClick={() => setViewport(v)}
              style={{
                background: viewport === v ? 'rgba(123, 44, 191, 0.1)' : 'transparent',
                color: viewport === v ? 'var(--color-primary)' : 'var(--color-text-muted)',
                fontWeight: viewport === v ? 600 : 400
              }}
            >
              {v === "desktop" ? "🖥️" : v === "tablet" ? "📱" : "📲"} {v.charAt(0).toUpperCase() + v.slice(1)}
            </motion.button>
          ))}
          {theme.storeSlug && (
            <a href={`/store/${theme.storeSlug}`} target="_blank" rel="noopener noreferrer" className="wb-viewport-link" style={{ background: 'var(--color-primary)', color: '#fff', padding: '6px 12px', borderRadius: '8px', textDecoration: 'none', fontWeight: 600 }}>Open Live Store ↗</a>
          )}
          {autoSaveStatus && (
            <span style={{ fontSize: '0.7rem', color: autoSaveStatus === 'saved' ? 'var(--color-success)' : autoSaveStatus === 'error' ? 'var(--color-danger)' : 'var(--color-text-muted)', fontWeight: 500, marginLeft: 'auto' }}>
              {autoSaveStatus === 'saving' ? '⏳ Auto-saving…' : autoSaveStatus === 'saved' ? '✓ Auto-saved' : '⚠ Save failed'}
            </span>
          )}
        </div>

        {/* Paid Theme Preview Banner */}
        <AnimatePresence>
          {previewingPaidTheme && (() => {
            const tmpl = TEMPLATES.find((t) => t.id === previewingPaidTheme);
            if (!tmpl) return null;
            return (
              <motion.div
                key="preview-banner"
                initial={{ y: -20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -20, opacity: 0 }}
                transition={{ duration: 0.25 }}
                style={{
                  background: 'linear-gradient(135deg, #7c3aed, #6366f1)',
                  color: '#fff',
                  padding: '14px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderRadius: '12px',
                  margin: '0 0 12px',
                  gap: '12px',
                  boxShadow: '0 4px 20px rgba(99,102,241,0.3)',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                    Previewing: {tmpl.name}
                  </div>
                  <div style={{ opacity: 0.85, fontSize: '0.8rem' }}>
                    R{tmpl.priceZar} — Purchase this theme to save &amp; publish your store
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={cancelPreview}
                    style={{
                      background: 'rgba(255,255,255,0.15)',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.3)',
                      padding: '8px 16px',
                      borderRadius: '8px',
                      fontWeight: 600,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                    }}
                  >
                    Cancel Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePurchaseTheme(tmpl.id)}
                    disabled={purchasing}
                    style={{
                      background: '#fff',
                      color: '#7c3aed',
                      border: 'none',
                      padding: '8px 20px',
                      borderRadius: '8px',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                    }}
                  >
                    {purchasing ? 'Processing…' : `Purchase R${tmpl.priceZar}`}
                  </button>
                </div>
              </motion.div>
            );
          })()}
        </AnimatePresence>

        {/* Preview Frame */}
        <motion.div
          className="wb-preview__frame"
          style={{
            maxWidth: viewportWidth,
            fontFamily: theme.fontFamily,
            backgroundImage: patternCss !== "none" ? patternCss : undefined,
            backgroundSize: theme.backgroundPattern === "dots" ? "12px 12px" : theme.backgroundPattern === "grid" ? "20px 20px" : undefined,
            minHeight: '80vh',
            boxShadow: 'var(--shadow-lg)',
            border: '1px solid var(--color-border)',
            borderRadius: '16px',
            backgroundColor: '#ffffff',
            marginBottom: '4rem',
            overflow: 'hidden',
            flexShrink: 0
          }}
        >
          {/* Announcement Bar Preview */}
          {sections.announcement?.enabled && sections.announcement.text && (
            <div style={{ background: theme.primaryColor, color: '#fff', padding: '0.35rem 1rem', fontSize: '0.7rem', fontWeight: 500, textAlign: 'center' }}>
              {sections.announcement.text}
            </div>
          )}

          {/* Nav */}
          <nav className="wb-preview__nav" style={{
            background: theme.menuStyle === 'transparent' ? 'rgba(0,0,0,0.2)' : theme.menuStyle === 'minimal' ? 'transparent' : (sections.footer.layoutBgColor || theme.primaryColor),
            backdropFilter: theme.menuStyle === 'transparent' ? 'blur(12px)' : undefined,
            padding: theme.menuStyle === 'centered' ? '1rem 2rem 0.5rem' : '1rem 2rem',
            display: 'flex',
            flexDirection: theme.menuStyle === 'centered' ? 'column' : 'row',
            alignItems: 'center',
            justifyContent: theme.menuStyle === 'centered' ? 'center' : 'space-between',
            gap: theme.menuStyle === 'centered' ? '0.5rem' : undefined,
            boxShadow: theme.menuStyle === 'minimal' ? 'none' : '0 4px 12px rgba(0,0,0,0.05)',
            borderBottom: theme.menuStyle === 'minimal' ? `1px solid rgba(0,0,0,0.1)` : undefined,
          }}>
            <div className="wb-preview__nav-logo" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {theme.logoUrl ? <img src={theme.logoUrl} alt="Logo" style={{ height: 36, borderRadius: 6, objectFit: 'contain', background: 'rgba(255,255,255,0.9)', padding: '2px' }} /> : <span style={{ color: theme.menuStyle === 'minimal' ? '#1a1a1a' : (sections.footer.layoutTextColor || "#fff"), fontWeight: 800, fontSize: '1.25rem', letterSpacing: '-0.5px' }}>{theme.storeName || "My Store"}</span>}
            </div>
            <div className="wb-preview__nav-links" style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
              {sections.menu.links.map((link, i) => <span key={i} style={{ color: theme.menuStyle === 'minimal' ? '#374151' : (sections.footer.layoutTextColor || "rgba(255,255,255,0.9)"), fontSize: "0.9rem", fontWeight: 500, cursor: 'pointer', transition: 'color 0.2s' }}>{link}</span>)}
            </div>
          </nav>

          {/* Hero */}
          <div className="wb-preview__hero" style={{
              background: (sections.banner.heroType === 'video' && sections.banner.videoUrl) ? theme.primaryColor : heroBg,
              padding: viewport === 'mobile' ? '3rem 1rem' : '5rem 2rem',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              position: 'relative',
              overflow: 'hidden'
          }}>
            {/* Video background for preview */}
            {sections.banner.heroType === 'video' && sections.banner.videoUrl && (() => {
              const url = sections.banner.videoUrl;
              const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]+)/);
              if (ytMatch) {
                return <iframe src={`https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&mute=1&loop=1&playlist=${ytMatch[1]}&controls=0&showinfo=0`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: 0, border: 'none', pointerEvents: 'none' }} allow="autoplay; encrypted-media" title="Hero video" />;
              }
              return <video src={url} autoPlay muted loop playsInline style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: 0 }} />;
            })()}
            {theme.bannerOverlay > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${theme.bannerOverlay})`, zIndex: 0 }} />}
            <div className="wb-preview__hero-content" style={{ position: 'relative', zIndex: 1, maxWidth: '800px' }}>
              <motion.h2 initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} style={{ color: "#fff", textShadow: "0 4px 12px rgba(0,0,0,0.15)", fontSize: viewport === 'mobile' ? '2rem' : '3.5rem', margin: 0, fontWeight: 800, lineHeight: 1.1 }}>
                {sections.banner.heading || "Welcome!"}
              </motion.h2>
              {theme.heroSubtitle && <motion.p initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }} style={{ color: "rgba(255,255,255,0.9)", fontSize: viewport === 'mobile' ? '1rem' : '1.25rem', margin: "1.25rem 0 0", fontWeight: 400, maxWidth: '600px', marginLeft: 'auto', marginRight: 'auto' }}>{theme.heroSubtitle}</motion.p>}
              <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                {theme.heroCtaText && (
                  <motion.button
                    initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.3 }}
                    whileHover={{ scale: 1.05 }}
                    type="button"
                    style={{ background: "#fff", color: theme.primaryColor, padding: "0.75rem 2rem", borderRadius: 30, fontWeight: 700, fontSize: "1.1rem", marginTop: "2rem", cursor: "pointer", border: 'none', boxShadow: '0 8px 24px rgba(0,0,0,0.15)' }}
                  >
                    {theme.heroCtaText}
                  </motion.button>
                )}
                {theme.heroCtaText2 && (
                  <motion.button
                    initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.4 }}
                    whileHover={{ scale: 1.05 }}
                    type="button"
                    style={{ background: "transparent", color: "#fff", padding: "0.75rem 2rem", borderRadius: 30, fontWeight: 700, fontSize: "1.1rem", marginTop: "2rem", cursor: "pointer", border: '2px solid rgba(255,255,255,0.8)', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  >
                    {theme.heroCtaText2}
                  </motion.button>
                )}
              </div>
            </div>
          </div>

          {/* Products */}
          <div className="wb-preview__products" style={{ padding: viewport === 'mobile' ? '2rem 1rem' : '4rem 2rem', background: '#f8f9fa' }}>
            <h3 style={{ textAlign: "center", marginBottom: "2.5rem", color: '#1a1a1a', fontSize: '2rem', fontWeight: 800 }}>{theme.productsTitle || "Featured Collection"}</h3>
            {/* Sort dropdown preview */}
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "1.25rem", maxWidth: "1200px", margin: "0 auto 1.25rem" }}>
              <select
                disabled
                style={{
                  padding: "6px 14px", borderRadius: 8,
                  border: `1px solid ${theme.primaryColor}40`,
                  background: "#fff", color: "#1a1a1a",
                  fontSize: "0.8rem", fontWeight: 500,
                  cursor: "default", opacity: 0.85,
                }}
              >
                <option>Newest</option>
              </select>
            </div>
            <div style={{
              display: sections.products.layout === "list" ? "flex" : "grid",
              gridTemplateColumns: sections.products.layout === "list" ? '1fr' : (viewport === 'mobile' ? "1fr" : "repeat(auto-fit, minmax(240px, 1fr))"),
              flexDirection: "column",
              gap: "2rem",
              maxWidth: '1200px',
              margin: '0 auto'
            }}>
              {[1, 2, 3, 4].map((n, i) => (
                <PreviewProductCard key={n} n={n} i={i} cardStyle={theme.cardStyle} cardShadow={theme.cardShadow} primaryColor={theme.primaryColor} />
              ))}
            </div>
          </div>

          {/* Footer */}
          <div className="wb-preview__footer" style={{ background: sections.footer.layoutBgColor || '#111827', color: sections.footer.layoutTextColor || '#ffffff', padding: '3rem 2rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2rem' }}>
            {theme.footerStyle === 'minimal' ? (
              /* Minimal footer */
              <div style={{ width: '100%', maxWidth: '1200px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div style={{ fontSize: "0.85rem", opacity: 0.8 }}>&copy; {new Date().getFullYear()} {theme.storeName || "My Store"}</div>
                <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.85rem' }}>
                  {sections.menu.links.map((l, i) => <span key={i} style={{ cursor: 'pointer', opacity: 0.8 }}>{l}</span>)}
                </div>
                {planCode !== "pro" && <div style={{ fontSize: "0.8rem", opacity: 0.5 }}>Powered by <span style={{ color: sections.footer.layoutTextColor || '#fff' }}>Zomieks</span></div>}
              </div>
            ) : theme.footerStyle === 'centered' ? (
              /* Centered footer */
              <div style={{ textAlign: 'center', width: '100%', maxWidth: '600px' }}>
                <div style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: '0.75rem' }}>{theme.storeName || "My Store"}</div>
                {theme.footerTagline && <p style={{ fontSize: '0.9rem', opacity: 0.8, marginBottom: '1.5rem' }}>{theme.footerTagline}</p>}
                <div style={{ display: 'flex', gap: '2rem', justifyContent: 'center', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
                  {sections.menu.links.map((l, i) => <span key={i} style={{ cursor: 'pointer', opacity: 0.8 }}>{l}</span>)}
                </div>
                <div style={{ borderTop: '1px solid currentColor', opacity: 0.3, marginBottom: '1rem' }} />
                <div style={{ fontSize: "0.85rem", opacity: 0.6 }}>&copy; {new Date().getFullYear()} {theme.storeName || "My Store"}.{planCode !== "pro" && " Powered by Zomieks"}</div>
              </div>
            ) : (
              /* Classic / Columns footer */
              <>
                <div style={{ display: 'flex', flexDirection: viewport === 'mobile' ? 'column' : 'row', gap: '2rem', justifyContent: 'space-between', width: '100%', maxWidth: '1200px' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: "1.5rem", fontWeight: 800, color: sections.footer.layoutTextColor || '#fff', marginBottom: '1rem' }}>{theme.storeName || "My Store"}</div>
                    <p style={{ fontSize: '0.9rem', lineHeight: 1.6, maxWidth: '300px' }}>{theme.footerTagline || "Quality custom apparel designed with passion."}</p>
                  </div>
                  
                  <div style={{ display: 'flex', gap: '3rem' }}>
                    <div>
                      <h4 style={{ color: sections.footer.layoutTextColor || '#fff', marginBottom: '1rem', fontWeight: 600 }}>Shop</h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.9rem' }}>
                        {sections.menu.links.map((l, i) => <span key={i} style={{ cursor: 'pointer' }}>{l}</span>)}
                      </div>
                    </div>
                    <div>
                      <h4 style={{ color: sections.footer.layoutTextColor || '#fff', marginBottom: '1rem', fontWeight: 600 }}>Support</h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.9rem' }}>
                        <span style={{ cursor: 'pointer' }}>Track Order</span>
                        <span style={{ cursor: 'pointer' }}>Contact Us</span>
                        <span style={{ cursor: 'pointer' }}>FAQ</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ width: '100%', maxWidth: '1200px', borderTop: '1px solid currentColor', opacity: 0.8, paddingTop: '2rem', display: 'flex', flexDirection: viewport === 'mobile' ? 'column' : 'row', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ fontSize: "0.85rem", opacity: 0.8 }}>&copy; {new Date().getFullYear()} {theme.storeName || "My Store"}. All rights reserved.</div>
                  {planCode !== "pro" && <div style={{ fontSize: "0.8rem", opacity: 0.5, fontWeight: 500 }}>Powered by <span style={{ color: '#fff' }}>Zomieks</span></div>}
                </div>
              </>
            )}
          </div>
        </motion.div>
      </div>

      {/* Purchase Modal */}
      <AnimatePresence>
        {showPurchaseModal && (() => {
          const tmpl = TEMPLATES.find((t) => t.id === showPurchaseModal);
          if (!tmpl) return null;
          return (
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}
              onClick={() => !purchasing && setShowPurchaseModal(null)}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                style={{ background: "var(--color-surface)", borderRadius: 16, padding: "2rem", maxWidth: 400, width: "90%", boxShadow: "0 24px 48px rgba(0,0,0,0.2)" }}
              >
                <div style={{ background: tmpl.preview, height: 80, borderRadius: 12, marginBottom: "1.5rem" }} />
                <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.25rem", fontWeight: 700 }}>{tmpl.name}</h3>
                <p style={{ color: "var(--color-text-muted)", fontSize: "0.9rem", margin: "0 0 1rem" }}>{tmpl.description}</p>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginBottom: "1.5rem" }}>
                  {tmpl.features.map((f) => (
                    <div key={f} style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem" }}>
                      <span style={{ color: "#10b981" }}>✓</span> {f.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                    </div>
                  ))}
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem" }}>
                    <span style={{ color: "#10b981" }}>✓</span> No &quot;Powered by Zomieks&quot; branding
                  </div>
                </div>
                {planCode !== "pro" && (
                  <div style={{ background: "linear-gradient(135deg, rgba(123,44,191,0.06), rgba(99,102,241,0.06))", border: "1px solid rgba(123,44,191,0.15)", borderRadius: 10, padding: "0.75rem 1rem", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <span style={{ fontSize: "1rem" }}>🔒</span>
                    <span style={{ fontSize: "0.8rem", color: "#5a189a", fontWeight: 600 }}>Active Pro plan required. <a href="/dashboard/settings" style={{ color: "#7b2cbf", fontWeight: 700 }}>Upgrade now →</a></span>
                  </div>
                )}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
                  <span style={{ fontSize: "1.5rem", fontWeight: 800, color: "var(--color-primary)" }}>R{tmpl.priceZar}</span>
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    <button type="button" className="btn-outline" onClick={() => setShowPurchaseModal(null)} disabled={purchasing}>Cancel</button>
                    <button type="button" className="btn" onClick={() => handlePurchaseTheme(tmpl.id)} disabled={purchasing || planCode !== "pro"}
                      style={planCode !== "pro" ? { opacity: 0.5, cursor: "not-allowed" } : {}}
                    >
                      {purchasing ? "Processing…" : planCode !== "pro" ? "Pro Required" : "Purchase"}
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
