import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { API_BASE, resolveAssetUrl } from "../../lib/api";
import { StorefrontShell } from "../../components/StorefrontShell";
import { MockupPreview } from "@zomieks/design-tool";
import { OptimizedImage } from "../../components/OptimizedImage";
import { SearchBar } from "../../components/SearchBar";
import { SEOHead } from "../../components/SEOHead";
import { ShareButtons } from "../../components/ShareButtons";
import { useCart } from "../../context/CartContext";
import type { ShellTheme, ShellSettings } from "../../components/StorefrontShell";
import {
  CountdownTimer,
  SocialProofToast,
  MarqueeTicker,
  ConversionBar,
  SeasonalParticles,
  FeaturedSpotlight,
  ScrollAnimationWrapper,
  ParallaxHero,
} from "../../components/premium-elements";

/* ------------------------------------------------------------------ */
/*  Debug reporter                                                     */
/* ------------------------------------------------------------------ */
/**
 * Reports storefront fetch failures to the /client-error sink so we have
 * production visibility when a user says "my store link errored". Mirrors
 * the sendBeacon-with-fetch-fallback pattern used in ErrorBoundary.tsx.
 * Never throws.
 */
function reportStorefrontFetchError(details: {
  stage: "response-not-ok" | "network" | "timeout";
  url: string;
  status?: number;
  statusText?: string;
  bodySnippet?: string;
  errorMessage?: string;
}): void {
  try {
    const payload = JSON.stringify({
      message: `[storefront-fetch] ${details.stage} status=${details.status ?? "n/a"} ${details.statusText ?? ""}`.trim(),
      stack: details.errorMessage ? `error: ${details.errorMessage}` : undefined,
      componentStack: `PublicStorefrontPage | url=${details.url} | body=${(details.bodySnippet ?? "").slice(0, 500)}`,
      url: typeof window !== "undefined" ? window.location.href : "",
      userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    });
    const sinkUrl = `${API_BASE}/client-error`;
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon(sinkUrl, payload);
      return;
    }
    void fetch(sinkUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
      credentials: "include",
    }).catch(() => {});
  } catch { /* never let reporting itself throw */ }
}

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */
type StoreTheme = ShellTheme & {
  heroSubtitle: string;
  heroCtaText: string;
  productsTitle: string;
  faviconUrl: string | null;
  seoDescription: string;
  ogImageUrl: string | null;
};

type NormalizedSettings = ShellSettings & {
  banner: { heading: string; imageUrl: string | null; heroType?: string; videoUrl?: string; slideshowImages?: string[] };
  products: { layout: string; showReviews: boolean };
};

type StoreProduct = {
  id: string;
  name: string;
  basePrice: number;
  markup: number;
  salePrice: number;
  designImageUrl: string | null;
  designImageUrlBack: string | null;
  mockupImageUrlFront: string | null;
  mockupImageUrlBack: string | null;
  /** 400×400 webp storefront-card variant; preferred over mockupImageUrlFront
   *  on the tile when present. Null for legacy products. */
  mockupCardUrlFront?: string | null;
  /** 800×960 webp PDP hero variant; preferred on the PDP when present. */
  mockupHeroUrlFront?: string | null;
  /** Thumbhash for instant blur placeholder (nullable for legacy products). */
  thumbhash?: string | null;
  tshirtColor: string;
  sellableColors: string[];
  previewColor: string;
  templateId?: string | null;
  orderCount?: number;
  colorMockups?: Record<string, { front: string | null; back: string | null }>;
  safezones?: Record<string, { x: number; y: number; width: number; height: number }> | null;
  createdAt?: string;
};

/** Find the best mockup URL for a product's display color */
// Resolve asset URLs: prepend API_BASE for relative /assets/ paths
// resolveAssetUrl is now imported from lib/api.ts

function getBestMockupUrl(p: StoreProduct): string | null {
  // 0. Preset storefront-card variant (~20× smaller than the full mockup)
  //    — plan #3/#4/#29. Only set on products published after 0064 landed.
  if (p.mockupCardUrlFront) return resolveAssetUrl(p.mockupCardUrlFront);
  // 1. Direct mockup URL (seller's exported HD mockup)
  if (p.mockupImageUrlFront) return resolveAssetUrl(p.mockupImageUrlFront);
  // 2. Template color mockup for the product's preview/tshirt color
  if (p.colorMockups) {
    const color = (p.previewColor || p.tshirtColor || "").toUpperCase();
    for (const [hex, mockup] of Object.entries(p.colorMockups)) {
      if (hex.toUpperCase() === color && mockup.front) return resolveAssetUrl(mockup.front);
    }
    // Fall back to any available front mockup from the template
    for (const mockup of Object.values(p.colorMockups)) {
      if (mockup.front) return resolveAssetUrl(mockup.front);
    }
  }
  // 3. Final fallback: raw design image (better than "Image unavailable")
  if (p.designImageUrl) return resolveAssetUrl(p.designImageUrl);
  return null;
}

type PaidThemeConfig = {
  countdownEnabled?: boolean;
  countdownEndDate?: string;
  countdownLabel?: string;
  socialProofEnabled?: boolean;
  socialProofInterval?: number;
  marqueeText?: string;
  marqueeSpeed?: number;
  particleType?: "snow" | "confetti" | "leaves";
  particleDensity?: number;
  featuredProductId?: string;
  conversionBarEnabled?: boolean;
  conversionBarText?: string;
  animationStyle?: "fadeUp" | "scaleIn" | "slideIn";
};

interface StoreCollection {
  id: string;
  name: string;
  slug: string;
  description: string;
}

type StoreData = {
  sellerId: string;
  storeName: string;
  storeSlug: string | null;
  theme: StoreTheme | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  settings: Record<string, any>;
  products: StoreProduct[];
  collections?: StoreCollection[];
  themeIsFree: boolean;
  paidThemeConfig: PaidThemeConfig;
  sellerPlanCode?: string;
};

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */
const DEFAULT_SETTINGS: NormalizedSettings = {
  menu: { title: "My Store", links: ["Home", "Products", "Track Order"] },
  banner: { heading: "Welcome to our store!", imageUrl: null },
  products: { layout: "grid", showReviews: false },
  footer: { trackOrderEnabled: true, socialLinks: [], layoutBgColor: "#111827", layoutTextColor: "#ffffff" },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeSettings(raw: Record<string, any> | null | undefined): NormalizedSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_SETTINGS;

  let menuLinks: string[] = DEFAULT_SETTINGS.menu.links;
  let menuTitle = DEFAULT_SETTINGS.menu.title;
  if (raw.menu) {
    if (Array.isArray(raw.menu.links)) menuLinks = raw.menu.links;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    else if (Array.isArray(raw.menu.items)) menuLinks = raw.menu.items.map((item: unknown) => typeof item === "string" ? item : (item as Record<string, string>)?.label || "Link");
    if (raw.menu.title) menuTitle = raw.menu.title;
  }

  let bannerHeading = DEFAULT_SETTINGS.banner.heading;
  let bannerImage: string | null = null;
  if (raw.banner) {
    bannerHeading = raw.banner.heading || raw.banner.headline || raw.banner.title || DEFAULT_SETTINGS.banner.heading;
    bannerImage = raw.banner.imageUrl || raw.banner.image_url || null;
  }

  const productsLayout = raw.products?.layout || DEFAULT_SETTINGS.products.layout;
  const showReviews = raw.products?.showReviews ?? raw.products?.show_reviews ?? DEFAULT_SETTINGS.products.showReviews;

  let socialLinks: string[] = DEFAULT_SETTINGS.footer.socialLinks;
  let layoutBgColor = DEFAULT_SETTINGS.footer.layoutBgColor;
  let layoutTextColor = DEFAULT_SETTINGS.footer.layoutTextColor;
  let trackOrderEnabled = DEFAULT_SETTINGS.footer.trackOrderEnabled;
  if (raw.footer) {
    if (Array.isArray(raw.footer.socialLinks)) socialLinks = raw.footer.socialLinks.filter(Boolean);
    if (raw.footer.layoutBgColor) layoutBgColor = raw.footer.layoutBgColor;
    else if (raw.footer.bgColor) layoutBgColor = raw.footer.bgColor;
    if (raw.footer.layoutTextColor) layoutTextColor = raw.footer.layoutTextColor;
    else if (raw.footer.textColor) layoutTextColor = raw.footer.textColor;
    if (typeof raw.footer.trackOrderEnabled === "boolean") trackOrderEnabled = raw.footer.trackOrderEnabled;
  }

  const heroType = raw.banner?.heroType || "banner";
  const videoUrl = raw.banner?.videoUrl || undefined;
  const slideshowImages = Array.isArray(raw.banner?.slideshowImages) ? raw.banner.slideshowImages : undefined;

  const announcement = raw.announcement?.enabled
    ? { enabled: true, text: raw.announcement.text || "", link: raw.announcement.link || "" }
    : undefined;

  return {
    menu: { title: menuTitle, links: menuLinks },
    banner: { heading: bannerHeading, imageUrl: bannerImage, heroType, videoUrl, slideshowImages },
    products: { layout: productsLayout, showReviews },
    footer: { trackOrderEnabled, socialLinks, layoutBgColor, layoutTextColor },
    announcement,
  };
}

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

/* ---- Premium theme feature helpers ------------------------------- */

const THEME_FEATURES: Record<string, string[]> = {
  "flash-drop": ["countdown", "urgency-badges"],
  "parallax-pro": ["parallax", "scroll-animations"],
  "social-proof": ["social-toast", "trust-badges"],
  "spotlight": ["featured-product", "hover-zoom"],
  "glassmorphic": ["glass-cards", "animated-bg"],
  "motion-grid": ["scroll-animations", "stagger"],
  "convert-pro": ["conversion-bar", "countdown", "quick-add"],
  "editorial": ["magazine-layout", "drop-caps"],
  "streetwear": ["marquee", "hover-invert", "drop-badges"],
  "seasonal": ["particles", "seasonal-badge"],
  // Wave 2
  "aurora": ["animated-bg", "scroll-animations"],
  "brutalist": ["hover-invert", "scroll-animations"],
  "tokyo-night": ["marquee", "animated-bg", "scroll-animations"],
  "art-deco": ["scroll-animations", "hover-zoom"],
  "tropical": ["particles", "scroll-animations"],
  "dark-mode-pro": ["glass-cards", "scroll-animations", "hover-zoom"],
  "magazine": ["featured-product", "magazine-layout", "drop-caps"],
  "gradient-mesh": ["animated-bg", "glass-cards", "scroll-animations"],
  "pop-art": ["hover-invert", "scroll-animations", "stagger"],
  "zen": ["scroll-animations", "particles"],
};

function hasFeature(templateId: string, feature: string): boolean {
  return (THEME_FEATURES[templateId] || []).includes(feature);
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */
export function PublicStorefrontPage() {
  const { storeSlug } = useParams<{ storeSlug: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const referralCode = searchParams.get("ref") || "";
  const [store, setStore] = useState<StoreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Distinguishes a genuine 404 from a transient/network error so we can show
  // the right message + a "Try again" button on transient failures.
  const [errorKind, setErrorKind] = useState<"notfound" | "transient" | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  // Hydrate search/sort/filter from URL params
  const [searchQuery, setSearchQueryLocal] = useState(searchParams.get("search") || "");
  const [sortBy, setSortByLocal] = useState<string>(searchParams.get("sort") || "newest");
  const [activeCollection, setActiveCollectionLocal] = useState<string | null>(searchParams.get("collection") || null);
  const [collectionProductIds, setCollectionProductIds] = useState<Set<string> | null>(null);
  // Sync search/sort/filter state back to URL params
  const setSearchQuery = useCallback((q: string) => {
    setSearchQueryLocal(q);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (q) next.set("search", q); else next.delete("search");
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const setSortBy = useCallback((s: string) => {
    setSortByLocal(s);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (s && s !== "newest") next.set("sort", s); else next.delete("sort");
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const setActiveCollection = useCallback((c: string | null) => {
    setActiveCollectionLocal(c);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (c) next.set("collection", c); else next.delete("collection");
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const [showBackToTop, setShowBackToTop] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [quickViewProduct, setQuickViewProduct] = useState<StoreProduct | null>(null);
  const [quickViewColor, setQuickViewColor] = useState<string>("");
  const [quickViewSize, setQuickViewSize] = useState<string>("M");
  const [quickViewQty, setQuickViewQty] = useState(1);
  const [quickViewSide, setQuickViewSide] = useState<"front" | "back">("front");
  const [hasCompBadge, setHasCompBadge] = useState(false);
  const [priceMin, setPriceMin] = useState<string>("");
  const [priceMax, setPriceMax] = useState<string>("");
  const { addItem } = useCart();

  useEffect(() => {
    if (!storeSlug) return;
    let cancelled = false;
    // 15s timeout — prevents stuck loading spinner on flaky mobile networks.
    // Same AbortController pattern as authFetch() in lib/api.ts.
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15_000);

    async function loadStore() {
      setLoading(true);
      setError("");
      setErrorKind(null);
      try {
        const storeUrl = sortBy === "popular"
          ? `${API_BASE}/stores/${encodeURIComponent(storeSlug!)}?sort=popular`
          : `${API_BASE}/stores/${encodeURIComponent(storeSlug!)}`;
        const res = await fetch(storeUrl, { signal: controller.signal });
        if (!res.ok) {
          // Peek at response body (best-effort, small snippet) for debug reporter.
          let bodySnippet = "";
          try { bodySnippet = (await res.clone().text()).slice(0, 500); } catch { /* ignore */ }
          reportStorefrontFetchError({
            stage: "response-not-ok",
            url: storeUrl,
            status: res.status,
            statusText: res.statusText,
            bodySnippet,
          });
          // Differentiate a real 404 from a transient server/network error.
          if (res.status === 404) {
            const e = new Error("Store not found") as Error & { kind?: "notfound" };
            e.kind = "notfound";
            throw e;
          }
          const e = new Error("We couldn't reach this store. Check your connection and try again.") as Error & { kind?: "transient" };
          e.kind = "transient";
          throw e;
        }
        const data = await res.json() as StoreData;
        if (!cancelled) {
          setStore({ ...data, products: data.products || [] });
          // Check competition badge — purely decorative, silent failure.
          fetch(`${API_BASE}/competitions/badge/${data.sellerId}`)
            .then(r => r.json())
            .then(d => { if (!cancelled && d.hasBadge) setHasCompBadge(true); })
            .catch(() => { /* silent — badge is optional */ });
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const kind = (err as { kind?: "notfound" | "transient" }).kind;
        if (kind === "notfound") {
          setError("This store doesn't exist or hasn't been set up yet.");
          setErrorKind("notfound");
        } else {
          // AbortError (timeout), TypeError (network), or transient server error.
          // Reporter for response-not-ok has already fired above; only log here
          // for genuine network/timeout failures that never produced a Response.
          if (!kind) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            const stage: "timeout" | "network" = errorMessage.includes("abort") || errorMessage.includes("timeout") ? "timeout" : "network";
            reportStorefrontFetchError({
              stage,
              url: `${API_BASE}/stores/${encodeURIComponent(storeSlug!)}`,
              errorMessage,
            });
          }
          setError("We couldn't reach this store. Check your connection and try again.");
          setErrorKind("transient");
        }
      } finally {
        clearTimeout(timeoutId);
        if (!cancelled) setLoading(false);
      }
    }
    loadStore();
    return () => { cancelled = true; clearTimeout(timeoutId); controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps — sortBy intentionally omitted (preserves pre-existing behavior); retryTick bumps re-run the effect on "Try again".
  }, [storeSlug, retryTick]);

  /* Fetch collection items when a collection is selected */
  useEffect(() => {
    if (!activeCollection || !store?.collections) {
      setCollectionProductIds(null);
      return;
    }
    const col = store.collections.find((c) => c.slug === activeCollection);
    if (!col) { setCollectionProductIds(null); return; }
    // Refetch store with collection filter to get filtered product IDs
    fetch(`${API_BASE}/stores/${encodeURIComponent(storeSlug!)}?collection=${encodeURIComponent(activeCollection)}`)
      .then((r) => r.json())
      .then((data: StoreData) => {
        const ids = new Set((data.products || []).map((p) => p.id));
        setCollectionProductIds(ids);
      })
      .catch(() => setCollectionProductIds(null));
  }, [activeCollection, store?.collections, storeSlug]);

  /* Track page view */
  useEffect(() => {
    if (!store) return;
    try {
      const body = JSON.stringify({ sellerId: store.sellerId, path: `/store/${storeSlug}` });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(`${API_BASE}/analytics/pageview`, new Blob([body], { type: "application/json" }));
      } else {
        fetch(`${API_BASE}/analytics/pageview`, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true });
      }
    } catch { /* silent */ }
  }, [store, storeSlug]);

  /* Update favicon */
  useEffect(() => {
    if (!store) return;
    if (store.theme?.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) { link = document.createElement("link"); link.rel = "icon"; document.head.appendChild(link); }
      link.href = store.theme.faviconUrl;
    }
  }, [store]);

  /* Back to Top scroll listener */
  useEffect(() => {
    const handleScroll = () => setShowBackToTop(window.scrollY > 300);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  /* Load favorites from localStorage */
  useEffect(() => {
    if (!storeSlug) return;
    try {
      const stored = localStorage.getItem(`favorites_${storeSlug}`);
      if (stored) setFavorites(new Set(JSON.parse(stored)));
    } catch { /* silent */ }
  }, [storeSlug]);

  const toggleFavorite = useCallback((productId: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId); else next.add(productId);
      if (storeSlug) {
        try { localStorage.setItem(`favorites_${storeSlug}`, JSON.stringify([...next])); } catch { /* silent */ }
      }
      return next;
    });
  }, [storeSlug]);

  const scrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  if (loading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", minHeight: "100vh", background: "#f8f9fa", gap: "1rem" }} aria-live="polite">
        <div className="spinner" />
        <p style={{ color: "#6b7280", fontSize: "0.95rem", margin: 0 }}>Loading store...</p>
      </div>
    );
  }

  if (error || !store) {
    const isTransient = errorKind === "transient";
    const heading = isTransient ? "Couldn't load this store" : "Store Not Found";
    const icon = isTransient ? "📡" : "🏪";
    const message = error || "This store doesn't exist or hasn't been set up yet.";
    return (
      <div style={{ minHeight: "100vh", background: "#f8f9fa", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "2rem" }}>
        <div style={{ fontSize: "4rem", marginBottom: "1rem" }}>{icon}</div>
        <h3 style={{ fontSize: "1.5rem", fontWeight: 700, color: "#1a1a1a", marginBottom: "0.5rem", textAlign: "center" }}>{heading}</h3>
        <p style={{ color: "#6b7280", maxWidth: 400, textAlign: "center", marginBottom: isTransient ? "1.25rem" : 0 }}>{message}</p>
        {isTransient && (
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            style={{
              padding: "0.625rem 1.5rem",
              borderRadius: 8,
              background: "linear-gradient(135deg, #7b2cbf, #6366f1)",
              color: "#fff",
              fontSize: 14,
              fontWeight: 600,
              border: "none",
              cursor: "pointer",
              minHeight: 44, // iOS touch-target
            }}
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  const theme: StoreTheme = store.theme || {
    logoUrl: null, primaryColor: "#6366f1", secondaryColor: "#8b5cf6", fontFamily: "Inter",
    templateId: "starter", gradientEnabled: true, backgroundPattern: "none",
    heroSubtitle: "", heroCtaText: "Shop Now", productsTitle: "Our Products",
    faviconUrl: null, seoDescription: "", ogImageUrl: null,
    menuStyle: "default", footerStyle: "classic", footerTagline: "",
    cardStyle: "rounded", cardShadow: "medium", bannerOverlay: 0,
  };

  const cardStyle = theme.cardStyle || "rounded";
  const cardShadow = theme.cardShadow || "medium";
  const bannerOverlay = theme.bannerOverlay || 0;
  const settings = normalizeSettings(store.settings);
  const themeIsFree = store.themeIsFree !== false;
  const config = store.paidThemeConfig || {};
  const templateId = theme.templateId || "starter";

  const gradientBg = theme.gradientEnabled
    ? `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor})`
    : theme.primaryColor;

  const heroType = settings.banner.heroType || "banner";
  const heroBg = (heroType === "gradient" || (heroType === "video" && settings.banner.videoUrl))
    ? gradientBg
    : settings.banner.imageUrl
      ? `url(${settings.banner.imageUrl}) center/cover`
      : gradientBg;

  // Find featured product for spotlight theme
  const featuredProduct = config.featuredProductId
    ? store.products.find((p) => p.id === config.featuredProductId)
    : store.products[0];

  // Glass card styles for glassmorphic theme
  const isGlass = templateId === "glassmorphic";
  const isEditorial = templateId === "editorial";
  const isStreet = templateId === "streetwear";

  /* ---- Hero content with optional premium elements ---- */
  const heroContent = (
    <div
      style={{
        background: hasFeature(templateId, "parallax") ? undefined : ((heroType === "video" && settings.banner.videoUrl && !themeIsFree) ? gradientBg : heroBg),
        padding: "clamp(3rem, 8vw, 6rem) clamp(1rem, 4vw, 2rem)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "min(360px, 60vh)",
        textAlign: "center",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Video background (paid themes only) */}
      {heroType === "video" && settings.banner.videoUrl && !themeIsFree && (() => {
        const url = settings.banner.videoUrl!;
        const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]+)/);
        if (ytMatch) {
          return <iframe src={`https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&mute=1&loop=1&playlist=${ytMatch[1]}&controls=0&showinfo=0`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 0, border: "none", pointerEvents: "none" }} allow="autoplay; encrypted-media" title="Hero video" />;
        }
        return <video src={url} autoPlay muted loop playsInline style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 0 }} />;
      })()}
      {bannerOverlay > 0 && <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${bannerOverlay})`, zIndex: 0 }} />}
      <div style={{ position: "relative", zIndex: 1 }}>
        {/* Countdown Timer (flash-drop, convert-pro) */}
        {hasFeature(templateId, "countdown") && config.countdownEnabled && config.countdownEndDate && (
          <CountdownTimer endDate={config.countdownEndDate} label={config.countdownLabel} primaryColor={theme.primaryColor} secondaryColor={theme.secondaryColor} />
        )}

        {/* Featured Product Spotlight */}
        {hasFeature(templateId, "featured-product") && featuredProduct ? (
          <FeaturedSpotlight
            product={featuredProduct}
            primaryColor={theme.primaryColor}
            secondaryColor={theme.secondaryColor}
            onBuyClick={() => navigate(`/store/${storeSlug}/product/${featuredProduct.id}`)}
          />
        ) : (
          <>
            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              style={{ color: "#fff", textShadow: "0 4px 12px rgba(0,0,0,0.15)", fontSize: "clamp(1.75rem, 5vw, 3.5rem)", margin: 0, fontWeight: 800, lineHeight: 1.1 }}
            >
              {settings.banner.heading || "Welcome!"}
            </motion.h1>
            {theme.heroSubtitle && (
              <motion.p
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.15 }}
                style={{ color: "rgba(255,255,255,0.9)", fontSize: "clamp(0.95rem, 2.5vw, 1.25rem)", marginTop: "1.25rem", maxWidth: 600, fontWeight: 400, marginLeft: "auto", marginRight: "auto" }}
              >
                {theme.heroSubtitle}
              </motion.p>
            )}
            <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}>
              {theme.heroCtaText && (
                <motion.button
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.3 }}
                  type="button"
                  style={{
                    marginTop: "2rem", background: "#fff", border: "none",
                    boxShadow: "0 8px 24px rgba(0,0,0,0.15)", color: theme.primaryColor,
                    padding: "0.75rem clamp(1.5rem, 4vw, 2.5rem)", borderRadius: 30, fontWeight: 700,
                    fontSize: "clamp(0.95rem, 2.5vw, 1.1rem)", cursor: "pointer", transition: "transform 0.2s",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.transform = "scale(1.05)")}
                  onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
                  onClick={() => document.getElementById("products-section")?.scrollIntoView({ behavior: "smooth" })}
                >
                  {theme.heroCtaText}
                </motion.button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <StorefrontShell
      storeName={store.storeName}
      storeSlug={store.storeSlug}
      theme={theme}
      settings={settings}
      themeIsFree={themeIsFree}
      sellerPlanCode={store.sellerPlanCode}
    >
      <SEOHead
        title={store.storeName}
        description={theme.seoDescription || `Shop unique designs at ${store.storeName}`}
        image={theme.ogImageUrl || (store.products[0] ? getBestMockupUrl(store.products[0]) : null)}
        url={typeof window !== "undefined" ? window.location.href : undefined}
        storeName={store.storeName}
      />

      {/* Competition Entrant Badge */}
      {hasCompBadge && (
        <div style={{
          display: "flex", justifyContent: "center", padding: "8px 0",
          background: "linear-gradient(90deg, rgba(255,215,0,0.1), rgba(168,85,247,0.1), rgba(255,215,0,0.1))",
          backgroundSize: "200% 100%",
          animation: "competitionTextShift 4s ease-in-out infinite",
        }}>
          <span style={{
            display: "inline-flex", alignItems: "center", gap: 6,
            padding: "4px 14px", borderRadius: 20,
            background: "linear-gradient(135deg, #FFD700, #FFA500)",
            color: "#1a0533", fontSize: "0.78rem", fontWeight: 700,
            boxShadow: "0 2px 8px rgba(255,215,0,0.3)",
          }}>
            <span>🏆</span> Competition Entrant
          </span>
        </div>
      )}

      {/* Conversion Bar (convert-pro) */}
      {hasFeature(templateId, "conversion-bar") && config.conversionBarEnabled && (
        <ConversionBar text={config.conversionBarText || "Limited time offer!"} countdownEndDate={config.countdownEndDate} primaryColor={theme.primaryColor} />
      )}

      {/* Seasonal Particles overlay */}
      {hasFeature(templateId, "particles") && config.particleType && (
        <SeasonalParticles type={config.particleType} density={config.particleDensity} />
      )}

      {/* Social Proof Toast */}
      {hasFeature(templateId, "social-toast") && (
        <SocialProofToast
          enabled={config.socialProofEnabled !== false}
          interval={config.socialProofInterval || 8000}
          primaryColor={theme.primaryColor}
          productNames={store.products.map((p) => p.name)}
        />
      )}

      {/* Hero with optional parallax wrapper */}
      {hasFeature(templateId, "parallax") ? (
        <ParallaxHero imageUrl={settings.banner.imageUrl} speed={0.4}>
          <div style={{ background: settings.banner.imageUrl ? undefined : gradientBg }}>
            {heroContent}
          </div>
        </ParallaxHero>
      ) : (
        heroContent
      )}

      {/* Marquee Ticker (streetwear) */}
      {hasFeature(templateId, "marquee") && config.marqueeText && (
        <MarqueeTicker text={config.marqueeText} speed={config.marqueeSpeed} bgColor={theme.primaryColor} textColor="#fff" />
      )}

      {/* ---- Products ---- */}
      <div id="products-section" style={{ background: isGlass ? "transparent" : "#f8f9fa", padding: "clamp(2rem, 6vw, 4rem) clamp(1rem, 4vw, 2rem)" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <h2 style={{ textAlign: "center", marginBottom: "clamp(1.5rem, 4vw, 2.5rem)", color: "#1a1a1a", fontSize: "clamp(1.5rem, 5vw, 2.5rem)", fontWeight: 800 }}>
            {theme.productsTitle || "Featured Collection"}
          </h2>

          {/* Collection tabs */}
          {store.collections && store.collections.length > 0 && (
            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 8, marginBottom: "clamp(1rem, 3vw, 2rem)" }}>
              <button
                type="button"
                onClick={() => setActiveCollection(null)}
                style={{
                  padding: "6px 16px", borderRadius: 999, border: "none", cursor: "pointer",
                  fontSize: "0.82rem", fontWeight: 600,
                  background: activeCollection === null ? theme.primaryColor : "rgba(0,0,0,0.06)",
                  color: activeCollection === null ? "#fff" : "#4b5563",
                  transition: "all 0.2s ease",
                }}
              >
                All
              </button>
              {store.collections.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setActiveCollection(col.slug)}
                  style={{
                    padding: "6px 16px", borderRadius: 999, border: "none", cursor: "pointer",
                    fontSize: "0.82rem", fontWeight: 600,
                    background: activeCollection === col.slug ? theme.primaryColor : "rgba(0,0,0,0.06)",
                    color: activeCollection === col.slug ? "#fff" : "#4b5563",
                    transition: "all 0.2s ease",
                  }}
                >
                  {col.name}
                </button>
              ))}
            </div>
          )}

          {store.products.length > 3 && (
            <div style={{ maxWidth: "min(400px, 100%)", margin: "0 auto 2rem" }}>
              <SearchBar
                onSearch={setSearchQuery}
                placeholder={`Search ${store.storeName}...`}
              />
            </div>
          )}

          {/* Sort dropdown */}
          {store.products.length > 1 && (
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "1.5rem", maxWidth: 1200 }}>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                style={{
                  padding: "8px 16px",
                  borderRadius: 8,
                  border: `1px solid ${theme.primaryColor}40`,
                  background: "#fff",
                  color: "#1a1a1a",
                  fontFamily: theme.fontFamily || "Inter, system-ui, sans-serif",
                  fontSize: "0.85rem",
                  fontWeight: 500,
                  cursor: "pointer",
                  outline: "none",
                  appearance: "auto" as React.CSSProperties["appearance"],
                }}
              >
                <option value="newest">Newest</option>
                <option value="popular">Most Popular</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="name">Name A-Z</option>
              </select>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: 12 }}>
                <input
                  type="number"
                  min="0"
                  placeholder="Min R"
                  value={priceMin}
                  onChange={(e) => setPriceMin(e.target.value)}
                  style={{
                    width: 80,
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: `1px solid ${theme.primaryColor}40`,
                    background: "#fff",
                    color: "#1a1a1a",
                    fontFamily: theme.fontFamily || "Inter, system-ui, sans-serif",
                    fontSize: "0.85rem",
                    outline: "none",
                  }}
                />
                <span style={{ color: "#6b7280", fontSize: "0.8rem" }}>-</span>
                <input
                  type="number"
                  min="0"
                  placeholder="Max R"
                  value={priceMax}
                  onChange={(e) => setPriceMax(e.target.value)}
                  style={{
                    width: 80,
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: `1px solid ${theme.primaryColor}40`,
                    background: "#fff",
                    color: "#1a1a1a",
                    fontFamily: theme.fontFamily || "Inter, system-ui, sans-serif",
                    fontSize: "0.85rem",
                    outline: "none",
                  }}
                />
              </div>
            </div>
          )}

          {store.products.length === 0 ? (
            <div style={{ textAlign: "center", padding: "4rem 2rem" }}>
              <div style={{ fontSize: "4rem", marginBottom: "1rem" }}>🛒</div>
              <h3 style={{ fontSize: "1.25rem", fontWeight: 700, color: "#1a1a1a" }}>No products yet</h3>
              <p style={{ color: "#6b7280" }}>Check back soon for new designs!</p>
            </div>
          ) : store.products.filter((p) => (!searchQuery || p.name.toLowerCase().includes(searchQuery.toLowerCase())) && (!collectionProductIds || collectionProductIds.has(p.id)) && (!priceMin || p.salePrice >= Number(priceMin)) && (!priceMax || p.salePrice <= Number(priceMax))).length === 0 ? (
            <div style={{ textAlign: "center", padding: "4rem 2rem" }}>
              <h3 style={{ fontSize: "1.25rem", fontWeight: 700, color: "#1a1a1a" }}>No results found</h3>
              <p style={{ color: "#6b7280" }}>Try a different search term.</p>
            </div>
          ) : (
            <div
              className="storefront-product-grid"
              style={{
                display: settings.products.layout === "list" ? "flex" : "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(min(240px, 100%), 1fr))",
                justifyContent: "center",
                flexDirection: "column",
                gap: "clamp(1rem, 3vw, 2rem)",
              }}
            >
              {store.products
                .filter((p) => (!searchQuery || p.name.toLowerCase().includes(searchQuery.toLowerCase())) && (!collectionProductIds || collectionProductIds.has(p.id)) && (!priceMin || p.salePrice >= Number(priceMin)) && (!priceMax || p.salePrice <= Number(priceMax)))
                .slice()
                .sort((a, b) => {
                  switch (sortBy) {
                    case "popular": return (b.orderCount || 0) - (a.orderCount || 0);
                    case "price-low": return a.salePrice - b.salePrice;
                    case "price-high": return b.salePrice - a.salePrice;
                    case "name": return a.name.localeCompare(b.name);
                    default: return 0; // newest = original order
                  }
                })
                .map((p, idx) => {
                const useScrollAnim = hasFeature(templateId, "scroll-animations");
                const card = (
                  <article
                    key={p.id}
                    style={{
                      background: isGlass
                        ? "rgba(255,255,255,0.15)"
                        : cardStyle === "minimal" ? "transparent" : "#fff",
                      backdropFilter: isGlass ? "blur(12px)" : undefined,
                      borderRadius: "12px",
                      overflow: "hidden",
                      boxShadow: cardStyle === "minimal" ? "none" : getCardShadowCSS(cardShadow),
                      border: isGlass
                        ? "1px solid rgba(255,255,255,0.2)"
                        : cardStyle === "minimal" ? "1px solid rgba(0,0,0,0.1)" : "1px solid rgba(0,0,0,0.06)",
                      transition: "transform 0.2s, box-shadow 0.2s",
                      cursor: "pointer",
                      maxWidth: 300,
                      margin: "0 auto",
                      ...(isEditorial && idx === 0 ? { gridColumn: "span 2", gridRow: "span 2", maxWidth: "none", margin: 0 } : {}),
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.transform = isStreet ? "scale(1.02)" : "translateY(-4px)";
                      if (isStreet) {
                        (e.currentTarget as HTMLElement).style.filter = "invert(1)";
                      }
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.transform = "";
                      if (isStreet) {
                        (e.currentTarget as HTMLElement).style.filter = "";
                      }
                    }}
                    onClick={() => {
                      navigate(`/store/${storeSlug}/product/${p.id}${referralCode ? `?ref=${encodeURIComponent(referralCode)}` : ""}`);
                    }}
                  >
                    <div
                      onContextMenu={(e) => e.preventDefault()}
                      style={{ width: "100%", aspectRatio: "4/5", background: "#fafafa", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden", borderRadius: "12px 12px 0 0", transition: "transform 0.25s ease" }}
                      onMouseEnter={(e) => { const img = e.currentTarget.querySelector("img, div[style*='width']") as HTMLElement; if (img) img.style.transform = "scale(1.06)"; }}
                      onMouseLeave={(e) => { const img = e.currentTarget.querySelector("img, div[style*='width']") as HTMLElement; if (img) img.style.transform = "scale(1)"; }}
                    >
                      {/* Transparent overlay to prevent save-as */}
                      <div style={{ position: "absolute", inset: 0, zIndex: 2 }} />
                      {(() => {
                        const bestMockup = getBestMockupUrl(p);
                        if (bestMockup) {
                          return <OptimizedImage src={bestMockup} alt={p.name} sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 280px" thumbhash={p.thumbhash ?? null} style={{ width: "100%", height: "100%", pointerEvents: "none", userSelect: "none", padding: "8px" }} />;
                        }
                        if (p.designImageUrl) {
                          return <MockupPreview designImageUrl={p.designImageUrl} tshirtColor={p.previewColor || p.tshirtColor || "#FFFFFF"} safezone={p.safezones?.front ?? null} width={300} />;
                        }
                        return <span style={{ fontSize: "4rem" }}>👕</span>;
                      })()}
                      {/* "New" or "Popular" badge — top-left */}
                      {(p.orderCount || 0) >= 5 ? (
                        <div style={{ position: "absolute", top: "12px", left: "12px", zIndex: 3 }}>
                          <div style={{ background: "#f59e0b", color: "#fff", padding: "4px 10px", borderRadius: "20px", fontSize: "0.7rem", fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}>
                            <span style={{ fontSize: "0.75rem" }}>&#9733;</span> Popular
                          </div>
                        </div>
                      ) : (
                        (p.createdAt && (Date.now() - new Date(p.createdAt).getTime()) < 7 * 24 * 60 * 60 * 1000)
                        || (!p.createdAt && idx < 2)
                      ) && (
                        <div style={{ position: "absolute", top: "12px", left: "12px", zIndex: 3 }}>
                          <div style={{ background: "#10b981", color: "#fff", padding: "4px 10px", borderRadius: "20px", fontSize: "0.7rem", fontWeight: 700 }}>
                            NEW
                          </div>
                        </div>
                      )}
                      {/* Wishlist heart — top-right */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(p.id);
                        }}
                        style={{
                          position: "absolute", top: "12px", right: "12px", zIndex: 4,
                          width: 44, height: 44, borderRadius: "50%",
                          background: "rgba(255,255,255,0.85)", backdropFilter: "blur(4px)",
                          border: "none", cursor: "pointer",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: "1rem", transition: "transform 0.2s",
                          color: favorites.has(p.id) ? "#ef4444" : "#9ca3af",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.transform = "scale(1.15)")}
                        onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
                      >
                        {favorites.has(p.id) ? "\u2764" : "\u2661"}
                      </button>
                      {/* Badges — bottom-right of image */}
                      <div style={{ position: "absolute", bottom: "12px", right: "12px", display: "flex", gap: "0.4rem", flexDirection: "column", alignItems: "flex-end", zIndex: 3 }}>
                        <button type="button" onClick={(e) => { e.stopPropagation(); setQuickViewProduct(p); }}
                          style={{ background: "rgba(255,255,255,0.9)", backdropFilter: "blur(4px)", padding: "4px 8px", borderRadius: "20px", fontSize: "0.75rem", fontWeight: 600, color: theme.primaryColor, border: "none", cursor: "pointer" }}>
                          Quick View
                        </button>
                        {hasFeature(templateId, "urgency-badges") && (
                          <div style={{ background: "#ef4444", color: "#fff", padding: "4px 8px", borderRadius: "20px", fontSize: "0.7rem", fontWeight: 700, animation: "pulse 2s infinite" }}>
                            Limited!
                          </div>
                        )}
                        {hasFeature(templateId, "drop-badges") && (
                          <div style={{ background: "#000", color: "#22d3ee", padding: "4px 8px", borderRadius: "4px", fontSize: "0.7rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.1em" }}>
                            NEW DROP
                          </div>
                        )}
                      </div>
                    </div>
                    <div style={{ padding: "1.25rem" }}>
                      <div style={{ fontWeight: 700, fontSize: isEditorial && idx === 0 ? "1.4rem" : "1.1rem", color: "#1a1a1a", marginBottom: "0.25rem" }}>{p.name}</div>
                      {(p.orderCount || 0) > 0 && (
                        <div style={{ fontSize: "0.75rem", color: "#6b7280", marginBottom: "0.25rem" }}>
                          {p.orderCount} sold
                        </div>
                      )}
                      {/* Color dots */}
                      {(p.sellableColors?.length ?? 0) > 1 && (
                        <div style={{ display: "flex", gap: 4, marginTop: "0.4rem", flexWrap: "wrap" }}>
                          {(p.sellableColors ?? []).slice(0, 6).map((hex) => (
                            <div key={hex} style={{
                              width: 16, height: 16, borderRadius: "50%", background: hex,
                              border: `1px solid ${hex.toUpperCase() === "#FFFFFF" || hex.toUpperCase() === "#FFF" ? "#d1d5db" : "rgba(0,0,0,0.1)"}`,
                            }} />
                          ))}
                          {(p.sellableColors?.length ?? 0) > 6 && (
                            <span style={{ fontSize: "0.65rem", color: "#9ca3af", alignSelf: "center" }}>+{p.sellableColors.length - 6}</span>
                          )}
                        </div>
                      )}
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "0.75rem" }}>
                        <div style={{ color: theme.primaryColor, fontWeight: 800, fontSize: "1.25rem" }}>R{p.salePrice.toFixed(2)}</div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setQuickViewProduct(p);
                            setQuickViewColor(p.previewColor || (p.sellableColors?.[0]) || "#1A1A1A");
                            setQuickViewSize("M");
                            setQuickViewQty(1);
                            setQuickViewSide("front");
                          }}
                          style={{
                            background: theme.primaryColor, color: "#fff", border: "none",
                            borderRadius: "50%", width: "44px", height: "44px",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            fontWeight: 600, cursor: "pointer", fontSize: "1.3rem",
                            transition: "transform 0.2s",
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.transform = "scale(1.1)")}
                          onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </article>
                );

                return useScrollAnim ? (
                  <ScrollAnimationWrapper key={p.id} animation={config.animationStyle || "fadeUp"} delay={idx * 0.1}>
                    {card}
                  </ScrollAnimationWrapper>
                ) : card;
              })}
            </div>
          )}
        </div>
      </div>

      {/* ---- Track Order CTA ---- */}
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "clamp(2rem, 6vw, 4rem) clamp(1rem, 4vw, 2rem)" }}>
        <div
          style={{
            background: theme.gradientEnabled ? `linear-gradient(135deg, ${theme.primaryColor}15, ${theme.secondaryColor}15)` : `${theme.primaryColor}15`,
            border: `1px solid ${theme.primaryColor}30`,
            borderRadius: 24,
            padding: "clamp(1.5rem, 4vw, 2.5rem)",
            textAlign: "center",
          }}
        >
          <h3 style={{ fontSize: "1.5rem", marginBottom: "1rem", color: "#1a1a1a", fontWeight: 800 }}>📦 Track Your Order</h3>
          <p style={{ color: "#6b7280", marginBottom: "1.5rem" }}>Check the status of your recent purchases.</p>
          <a
            href={store.storeSlug ? `/track-order?store=${encodeURIComponent(store.storeSlug)}` : "/track-order"}
            style={{
              display: "inline-block", padding: "0.75rem 2rem",
              background: theme.primaryColor, borderRadius: 30, color: "#fff",
              fontWeight: 600, fontSize: "1rem", textDecoration: "none",
              boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
            }}
          >
            Track Order →
          </a>
        </div>
      </div>

      {/* Share Store */}
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "0 clamp(1rem, 4vw, 2rem) clamp(2rem, 6vw, 4rem)", textAlign: "center" }}>
        <p style={{ color: "#6b7280", fontSize: "0.9rem", marginBottom: "0.75rem" }}>Share this store</p>
        <ShareButtons
          url={typeof window !== "undefined" ? window.location.href : ""}
          title={`${store.storeName} — Custom T-shirts`}
          description={`Shop unique designs at ${store.storeName}`}
          style={{ justifyContent: "center" }}
        />
      </div>

      {/* Animated BG styles for glassmorphic */}
      {isGlass && (
        <style>{`
          @keyframes animated-bg-shift {
            0% { background-position: 0% 50%; }
            50% { background-position: 100% 50%; }
            100% { background-position: 0% 50%; }
          }
        `}</style>
      )}
      <style>{`
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.7; } }
        @media (max-width: 480px) {
          .storefront-product-grid {
            grid-template-columns: repeat(2, 1fr) !important;
            gap: 0.75rem !important;
          }
        }
        @media (max-width: 360px) {
          .storefront-product-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>

      {/* ---- Quick-View Modal ---- */}
      <AnimatePresence>
        {quickViewProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setQuickViewProduct(null)}
            style={{
              position: "fixed", inset: 0, zIndex: 9999,
              background: "rgba(0,0,0,0.5)", backdropFilter: "blur(6px)",
              display: "flex", alignItems: "center", justifyContent: "center",
              padding: "1rem",
            }}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#fff", borderRadius: 20, maxWidth: "min(520px, calc(100vw - 2rem))", width: "100%",
                maxHeight: "90vh", overflow: "auto", margin: "auto 1rem",
                boxShadow: "0 24px 48px rgba(0,0,0,0.2)",
                fontFamily: theme.fontFamily || "Inter, system-ui, sans-serif",
              }}
            >
              {/* Close button */}
              <div style={{ display: "flex", justifyContent: "flex-end", padding: "12px 16px 0" }}>
                <button
                  type="button"
                  onClick={() => setQuickViewProduct(null)}
                  aria-label="Close quick view"
                  style={{
                    width: 32, height: 32, borderRadius: "50%",
                    background: "#f3f4f6", border: "none", cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: "1rem", fontWeight: 700, color: "#6b7280",
                  }}
                >
                  ✕
                </button>
              </div>

              {/* Front/Back toggle */}
              {quickViewProduct.designImageUrlBack && (
                <div style={{ display: "flex", justifyContent: "center", gap: 6, padding: "8px 0 0" }}>
                  {(["front", "back"] as const).map((side) => (
                    <button key={side} type="button" onClick={() => setQuickViewSide(side)}
                      style={{
                        padding: "4px 16px", borderRadius: 6, fontSize: "0.75rem", fontWeight: 600,
                        border: quickViewSide === side ? `2px solid ${theme.primaryColor}` : "1px solid #e5e7eb",
                        background: quickViewSide === side ? `${theme.primaryColor}10` : "#fff",
                        color: quickViewSide === side ? theme.primaryColor : "#6b7280",
                        cursor: "pointer", textTransform: "capitalize",
                      }}
                    >{side}</button>
                  ))}
                </div>
              )}

              {/* Product image */}
              <div style={{
                width: "100%", aspectRatio: "1", background: "#edeff1",
                display: "flex", alignItems: "center", justifyContent: "center",
                margin: "0 auto", maxWidth: 360,
              }}>
                {(() => {
                  const heroColor = quickViewProduct.previewColor || quickViewProduct.tshirtColor;
                  const c = (quickViewColor || heroColor || "").toUpperCase();
                  const qvMockup = (() => {
                    if (quickViewProduct.colorMockups) {
                      for (const [hex, m] of Object.entries(quickViewProduct.colorMockups)) {
                        if (hex.toUpperCase() === c) {
                          return quickViewSide === "back" ? m.back : m.front;
                        }
                      }
                    }
                    if (quickViewSide === "front" && quickViewProduct.mockupImageUrlFront) return quickViewProduct.mockupImageUrlFront;
                    return null;
                  })();
                  const resolvedMockup = qvMockup ? resolveAssetUrl(qvMockup) : null;
                  if (resolvedMockup) {
                    return <OptimizedImage src={resolvedMockup} alt={quickViewProduct.name} sizes="(max-width: 640px) 90vw, 500px" thumbhash={quickViewProduct.thumbhash ?? null} style={{ width: "100%", height: "100%" }} priority />;
                  }
                  const designUrl = quickViewSide === "back" ? quickViewProduct.designImageUrlBack : quickViewProduct.designImageUrl;
                  if (designUrl) {
                    return <MockupPreview designImageUrl={designUrl} tshirtColor={quickViewColor || quickViewProduct.previewColor || quickViewProduct.tshirtColor || "#FFFFFF"} safezone={quickViewProduct.safezones?.[quickViewSide] ?? null} width={360} />;
                  }
                  return <span style={{ fontSize: "5rem" }}>👕</span>;
                })()}
              </div>

              {/* Product info */}
              <div style={{ padding: "1.25rem 1.5rem 1.5rem" }}>
                <h3 style={{ fontSize: "1.3rem", fontWeight: 700, color: "#1a1a1a", margin: "0 0 0.25rem" }}>
                  {quickViewProduct.name}
                </h3>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: theme.primaryColor, marginBottom: "1rem" }}>
                  R{quickViewProduct.salePrice.toFixed(2)}
                </div>

                {/* Color selector dots */}
                {(quickViewProduct.sellableColors?.length ?? 0) > 1 && (
                  <div style={{ marginBottom: "1rem" }}>
                    <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "#6b7280", marginBottom: "0.4rem" }}>Color</div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {(quickViewProduct.sellableColors ?? []).map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setQuickViewColor(hex)}
                          style={{
                            width: 28, height: 28, borderRadius: "50%", background: hex,
                            border: quickViewColor === hex ? `3px solid ${theme.primaryColor}` : `2px solid ${hex.toUpperCase() === "#FFFFFF" || hex.toUpperCase() === "#FFF" ? "#d1d5db" : "rgba(0,0,0,0.15)"}`,
                            cursor: "pointer", transition: "border-color 0.2s",
                            outline: quickViewColor === hex ? `2px solid ${theme.primaryColor}30` : "none",
                            outlineOffset: 2,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Size selector */}
                <div style={{ marginBottom: "1.25rem" }}>
                  <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "#6b7280", marginBottom: "0.4rem" }}>Size</div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {["S", "M", "L", "XL", "2XL", "3XL"].map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setQuickViewSize(size)}
                        style={{
                          padding: "6px 14px", borderRadius: 8,
                          border: quickViewSize === size ? `2px solid ${theme.primaryColor}` : "2px solid #e5e7eb",
                          background: quickViewSize === size ? `${theme.primaryColor}10` : "#fff",
                          color: quickViewSize === size ? theme.primaryColor : "#4b5563",
                          fontWeight: 600, fontSize: "0.8rem", cursor: "pointer",
                          transition: "all 0.2s",
                        }}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quantity selector */}
                <div style={{ marginBottom: "1rem" }}>
                  <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "#6b7280", marginBottom: "0.4rem" }}>Quantity</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <button type="button" onClick={() => setQuickViewQty((q) => Math.max(1, q - 1))}
                      style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid #e5e7eb", background: "#f9fafb", cursor: "pointer", fontSize: "1rem", fontWeight: 700 }}>-</button>
                    <span style={{ minWidth: 24, textAlign: "center", fontWeight: 600 }}>{quickViewQty}</span>
                    <button type="button" onClick={() => setQuickViewQty((q) => Math.min(10, q + 1))}
                      style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid #e5e7eb", background: "#f9fafb", cursor: "pointer", fontSize: "1rem", fontWeight: 700 }}>+</button>
                  </div>
                </div>

                {/* Trust / shipping note */}
                <div style={{ display: "flex", gap: 12, marginBottom: "1rem", fontSize: "0.72rem", color: "#6b7280" }}>
                  <span>🚚 3-5 day delivery</span>
                  <span>🔒 Secure payment</span>
                  <span>📦 Made to order</span>
                </div>

                {/* Buy Now */}
                <button
                  type="button"
                  onClick={() => {
                    const ckParams = new URLSearchParams({
                      productId: quickViewProduct.id, productName: quickViewProduct.name,
                      price: quickViewProduct.salePrice.toString(), sellerId: store.sellerId,
                      color: quickViewColor, size: quickViewSize, quantity: String(quickViewQty),
                      imageUrl: getBestMockupUrl(quickViewProduct) || quickViewProduct.designImageUrl || "",
                    });
                    setQuickViewProduct(null);
                    navigate(`/checkout?${ckParams.toString()}`);
                  }}
                  style={{
                    width: "100%", padding: "12px 0", borderRadius: 12,
                    background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor || theme.primaryColor})`,
                    color: "#fff", border: "none",
                    fontWeight: 700, fontSize: "1rem", cursor: "pointer",
                    transition: "opacity 0.2s", marginBottom: "0.5rem",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.9")}
                  onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
                >
                  Buy Now — R{(quickViewProduct.salePrice * quickViewQty).toFixed(2)}
                </button>

                {/* Add to Cart */}
                <button
                  type="button"
                  onClick={() => {
                    for (let i = 0; i < quickViewQty; i++) {
                      addItem({
                        productId: quickViewProduct.id,
                        productName: quickViewProduct.name,
                        price: quickViewProduct.salePrice,
                        sellerId: store.sellerId,
                        storeSlug: storeSlug || "",
                        imageUrl: getBestMockupUrl(quickViewProduct) || quickViewProduct.designImageUrl || undefined,
                        tshirtColor: quickViewColor,
                        size: quickViewSize,
                      });
                    }
                    setQuickViewProduct(null);
                  }}
                  style={{
                    width: "100%", padding: "10px 0", borderRadius: 12,
                    background: "transparent", color: theme.primaryColor,
                    border: `2px solid ${theme.primaryColor}`,
                    fontWeight: 700, fontSize: "0.9rem", cursor: "pointer",
                    transition: "background 0.2s", marginBottom: "0.75rem",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = `${theme.primaryColor}08`)}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  Add to Cart
                </button>

                {/* View Full Details link */}
                <button
                  type="button"
                  onClick={() => {
                    setQuickViewProduct(null);
                    navigate(`/store/${storeSlug}/product/${quickViewProduct.id}${referralCode ? `?ref=${encodeURIComponent(referralCode)}` : ""}`);
                  }}
                  style={{
                    width: "100%", padding: "10px 0", borderRadius: 12,
                    background: "transparent", color: theme.primaryColor,
                    border: `2px solid ${theme.primaryColor}`, fontWeight: 600,
                    fontSize: "0.9rem", cursor: "pointer", transition: "background 0.2s",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = `${theme.primaryColor}08`)}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  View Full Details
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---- Back to Top Button ---- */}
      <AnimatePresence>
        {showBackToTop && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.2 }}
            onClick={scrollToTop}
            style={{
              position: "fixed", bottom: 32, right: 32, zIndex: 9990,
              width: 48, height: 48, borderRadius: "50%",
              background: theme.primaryColor, color: "#fff",
              border: "none", cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: `0 4px 16px ${theme.primaryColor}40`,
              fontSize: "1.3rem", fontWeight: 700,
            }}
          >
            ↑
          </motion.button>
        )}
      </AnimatePresence>
      {/* Quick View Modal */}
      {quickViewProduct && (
        <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}
          onClick={() => setQuickViewProduct(null)}>
          <div style={{ background: "#fff", borderRadius: 16, maxWidth: 480, width: "100%", maxHeight: "80vh", overflow: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.2)" }}
            onClick={(e) => e.stopPropagation()}>
            <div style={{ position: "relative" }}>
              <div style={{ aspectRatio: "4/5", background: "#f8fafc", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "16px 16px 0 0", overflow: "hidden" }}>
                {(() => {
                  const url = getBestMockupUrl(quickViewProduct);
                  return url ? <img src={url} alt={quickViewProduct.name} style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <span style={{ fontSize: "4rem" }}>&#128085;</span>;
                })()}
              </div>
              <button type="button" onClick={() => setQuickViewProduct(null)}
                style={{ position: "absolute", top: 12, right: 12, width: 36, height: 36, borderRadius: "50%", background: "rgba(0,0,0,0.5)", color: "#fff", border: "none", cursor: "pointer", fontSize: "1.1rem" }}>
                &#10005;
              </button>
            </div>
            <div style={{ padding: "20px 24px" }}>
              <h3 style={{ margin: "0 0 4px", fontSize: "1.2rem", fontWeight: 700 }}>{quickViewProduct.name}</h3>
              <div style={{ fontSize: "1.1rem", fontWeight: 800, color: theme.primaryColor, marginBottom: 12 }}>R{quickViewProduct.salePrice.toFixed(2)}</div>
              {"description" in quickViewProduct && quickViewProduct.description ? <p style={{ fontSize: "0.85rem", color: "#6b7280", marginBottom: 16, lineHeight: 1.5 }}>{String(quickViewProduct.description)}</p> : null}
              <div style={{ display: "flex", gap: 10 }}>
                <button type="button" onClick={() => { navigate(`/store/${storeSlug}/product/${quickViewProduct.id}`); setQuickViewProduct(null); }}
                  style={{ flex: 1, padding: "12px", borderRadius: 10, border: "none", background: theme.primaryColor, color: "#fff", fontWeight: 700, fontSize: "0.9rem", cursor: "pointer" }}>
                  View Product
                </button>
                <button type="button" onClick={() => { addItem({ productId: quickViewProduct.id, productName: quickViewProduct.name, price: quickViewProduct.salePrice, sellerId: store.sellerId, storeSlug: storeSlug || "", imageUrl: getBestMockupUrl(quickViewProduct) || "", tshirtColor: quickViewProduct.tshirtColor, size: "M" }, 1); setQuickViewProduct(null); }}
                  style={{ flex: 1, padding: "12px", borderRadius: 10, border: `2px solid ${theme.primaryColor}`, background: "#fff", color: theme.primaryColor, fontWeight: 700, fontSize: "0.9rem", cursor: "pointer" }}>
                  Add to Cart
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </StorefrontShell>
  );
}
