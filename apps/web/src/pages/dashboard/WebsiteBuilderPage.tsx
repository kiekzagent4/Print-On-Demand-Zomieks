import { useEffect, useState, useCallback, useRef, useMemo, memo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE } from "../../lib/api";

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
};

type SectionSettings = {
  menu: { title: string; links: string[] };
  banner: { heading: string; imageUrl: string | null };
  products: { layout: string; showReviews: boolean };
  footer: { trackOrderEnabled: boolean; socialLinks: string[]; layoutBgColor?: string; layoutTextColor?: string; bgColor?: string; textColor?: string };
};

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */
const TEMPLATES = [
  { id: "starter", name: "Starter", description: "Clean and simple — great for new stores", preview: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)", defaults: { primary: "#6366f1", secondary: "#8b5cf6", font: "Inter", layoutBg: "#111827", layoutText: "#ffffff", menuStyle: "default", footerStyle: "classic", cardStyle: "rounded", cardShadow: "medium" } },
  { id: "bold", name: "Bold", description: "High contrast, eye-catching layout", preview: "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)", defaults: { primary: "#e11d48", secondary: "#f43f5e", font: "Montserrat", layoutBg: "#000000", layoutText: "#ffffff", menuStyle: "default", footerStyle: "columns", cardStyle: "sharp", cardShadow: "large" } },
  { id: "minimal", name: "Minimal", description: "Elegant whitespace-focused design", preview: "linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)", defaults: { primary: "#0f766e", secondary: "#14b8a6", font: "DM Sans", layoutBg: "#f8fafc", layoutText: "#0f172a", menuStyle: "minimal", footerStyle: "minimal", cardStyle: "minimal", cardShadow: "none" } },
  { id: "vibrant", name: "Vibrant", description: "Colorful and energetic streetwear vibe", preview: "linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)", defaults: { primary: "#ea580c", secondary: "#f97316", font: "Space Grotesk", layoutBg: "#ea580c", layoutText: "#ffffff", menuStyle: "default", footerStyle: "classic", cardStyle: "rounded", cardShadow: "medium" } },
  { id: "luxury", name: "Luxury", description: "Premium dark theme with gold accents", preview: "linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #c9a84c 100%)", defaults: { primary: "#c9a84c", secondary: "#e8d48b", font: "Playfair Display", layoutBg: "#0a0a0a", layoutText: "#e8d48b", menuStyle: "centered", footerStyle: "columns", cardStyle: "elevated", cardShadow: "large" } },
  { id: "retro", name: "Retro", description: "Vintage-inspired warm palette", preview: "linear-gradient(135deg, #f4845f 0%, #f25c54 50%, #7b2d8e 100%)", defaults: { primary: "#f4845f", secondary: "#f25c54", font: "Bitter", layoutBg: "#2d1b33", layoutText: "#f4d58d", menuStyle: "default", footerStyle: "classic", cardStyle: "rounded", cardShadow: "medium" } },
  { id: "neon", name: "Neon", description: "Dark mode with electric neon glow", preview: "linear-gradient(135deg, #0d0d0d 0%, #1a0033 50%, #ff00ff 100%)", defaults: { primary: "#00ff88", secondary: "#ff00ff", font: "Space Grotesk", layoutBg: "#0a0a0a", layoutText: "#00ff88", menuStyle: "transparent", footerStyle: "minimal", cardStyle: "sharp", cardShadow: "large" } },
  { id: "earthy", name: "Earthy", description: "Natural tones, organic feel", preview: "linear-gradient(135deg, #606c38 0%, #dda15e 100%)", defaults: { primary: "#606c38", secondary: "#dda15e", font: "Merriweather", layoutBg: "#283618", layoutText: "#fefae0", menuStyle: "default", footerStyle: "columns", cardStyle: "rounded", cardShadow: "small" } },
  { id: "pastel", name: "Pastel", description: "Soft pastel colors, dreamy aesthetic", preview: "linear-gradient(135deg, #fbc2eb 0%, #a6c1ee 100%)", defaults: { primary: "#c084fc", secondary: "#f9a8d4", font: "Quicksand", layoutBg: "#faf5ff", layoutText: "#6b21a8", menuStyle: "centered", footerStyle: "centered", cardStyle: "pill", cardShadow: "small" } },
  { id: "tech", name: "Tech", description: "Clean tech startup look with mono font", preview: "linear-gradient(135deg, #0f172a 0%, #1e40af 100%)", defaults: { primary: "#3b82f6", secondary: "#60a5fa", font: "JetBrains Mono", layoutBg: "#0f172a", layoutText: "#e2e8f0", menuStyle: "minimal", footerStyle: "minimal", cardStyle: "sharp", cardShadow: "medium" } },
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
  banner: { heading: "Welcome to my store!", imageUrl: null },
  products: { layout: "grid", showReviews: false },
  footer: { trackOrderEnabled: true, socialLinks: [], layoutBgColor: "#111827", layoutTextColor: "#ffffff" },
};

const FIXED_NAV_LINKS = ["Home", "Products", "Track Order"];

type ActivePanel = "template" | "colors" | "hero" | "products" | "footer" | "seo" | null;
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
function useDebouncedCallback<T extends (...args: any[]) => void>(fn: T, delay: number): T {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  // Clean up timer on unmount
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  return useCallback((...args: any[]) => {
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
        <div style={{ position: "absolute", top: "12px", right: "12px", background: "rgba(255,255,255,0.9)", backdropFilter: "blur(4px)", padding: "4px 8px", borderRadius: "20px", fontSize: "0.75rem", fontWeight: 600, color: primaryColor }}>New</div>
      </div>
      <div style={{ padding: "1.25rem" }}>
        <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "#1a1a1a", marginBottom: "0.25rem" }}>Premium Product {n}</div>
        <div style={{ fontSize: "0.9rem", color: "var(--color-text-muted)", marginBottom: "1rem" }}>Classic Fit</div>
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

  // Load existing theme + sections on mount
  useEffect(() => {
    async function load() {
      try {
        const [themeRes, sectionsRes] = await Promise.all([
          fetch(`${API_BASE}/seller/theme`, { headers }),
          fetch(`${API_BASE}/seller/storefront`, { headers }),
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
      } catch {
        // Use defaults
      }
      setLoading(false);
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = useCallback(async () => {
    setSaving(true);
    setSaveMessage("");
    try {
      const [themeRes, sectionsRes] = await Promise.all([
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
      ]);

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
  }, [theme, sections, headers]);

  // WB-5: Auto-save: debounce 30s after changes — with smarter dirty detection
  const prevStateHashRef = useRef<string>("");
  useEffect(() => {
    if (loading) return;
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

  const applyPalette = (primary: string, secondary: string) => {
    setTheme((prev) => ({ ...prev, primaryColor: primary, secondaryColor: secondary }));
  };

  /* Computed values (WB-2: memoized to avoid recomputing on every render) */
  const heroBg = useMemo(() =>
    sections.banner.imageUrl
      ? `url(${sections.banner.imageUrl}) center/cover`
      : theme.gradientEnabled
        ? `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor})`
        : theme.primaryColor,
    [sections.banner.imageUrl, theme.gradientEnabled, theme.primaryColor, theme.secondaryColor],
  );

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
                  {TEMPLATES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`wb-template-card ${theme.templateId === t.id ? "wb-template-card--selected" : ""}`}
                      onClick={() => applyTemplate(t.id)}
                    >
                      <div className="wb-template-card__preview" style={{ background: t.preview }} />
                      <div className="wb-template-card__name">{t.name}</div>
                      <div className="wb-template-card__desc">{t.description}</div>
                    </button>
                  ))}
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
            {activePanel === "hero" && (
              <div className="wb-panel">
                <h3 className="wb-panel__title">Hero Banner</h3>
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
            )}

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
              </div>
            )}

            {/* SEO PANEL */}
            {activePanel === "seo" && (
              <div className="wb-panel">
                <h3 className="wb-panel__title">SEO &amp; Meta</h3>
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
              </div>
            )}
          </motion.div>
        )}
        </AnimatePresence>

        {/* Save */}
        <div className="wb-sidebar__save">
          <button type="button" className="btn btn-full" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save & Publish"}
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
              background: heroBg,
              padding: viewport === 'mobile' ? '3rem 1rem' : '5rem 2rem',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              position: 'relative',
              overflow: 'hidden'
          }}>
            {theme.bannerOverlay > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${theme.bannerOverlay})`, zIndex: 0 }} />}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="wb-preview__hero-content" style={{ position: 'relative', zIndex: 1, maxWidth: '800px' }}>
              <h2 style={{ color: "#fff", textShadow: "0 4px 12px rgba(0,0,0,0.15)", fontSize: viewport === 'mobile' ? '2rem' : '3.5rem', margin: 0, fontWeight: 800, lineHeight: 1.1 }}>
                {sections.banner.heading || "Welcome!"}
              </h2>
              {theme.heroSubtitle && <p style={{ color: "rgba(255,255,255,0.9)", fontSize: viewport === 'mobile' ? '1rem' : '1.25rem', margin: "1.25rem 0 0", fontWeight: 400, maxWidth: '600px', marginLeft: 'auto', marginRight: 'auto' }}>{theme.heroSubtitle}</p>}
              {theme.heroCtaText && (
                <motion.button 
                  whileHover={{ scale: 1.05 }}
                  type="button" 
                  style={{ background: "#fff", color: theme.primaryColor, padding: "0.75rem 2rem", borderRadius: 30, fontWeight: 700, fontSize: "1.1rem", marginTop: "2rem", cursor: "pointer", border: 'none', boxShadow: '0 8px 24px rgba(0,0,0,0.15)' }}
                >
                  {theme.heroCtaText}
                </motion.button>
              )}
            </motion.div>
          </div>

          {/* Products */}
          <div className="wb-preview__products" style={{ padding: viewport === 'mobile' ? '2rem 1rem' : '4rem 2rem', background: '#f8f9fa' }}>
            <h3 style={{ textAlign: "center", marginBottom: "2.5rem", color: '#1a1a1a', fontSize: '2rem', fontWeight: 800 }}>{theme.productsTitle || "Featured Collection"}</h3>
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
                <div style={{ fontSize: "0.8rem", opacity: 0.5 }}>Powered by <span style={{ color: sections.footer.layoutTextColor || '#fff' }}>Zomieks</span></div>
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
                <div style={{ fontSize: "0.85rem", opacity: 0.6 }}>&copy; {new Date().getFullYear()} {theme.storeName || "My Store"}. Powered by Zomieks</div>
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
                  <div style={{ fontSize: "0.8rem", opacity: 0.5, fontWeight: 500 }}>Powered by <span style={{ color: '#fff' }}>Zomieks</span></div>
                </div>
              </>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
