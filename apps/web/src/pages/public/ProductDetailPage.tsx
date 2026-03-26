/* ------------------------------------------------------------------ *
 *  ProductDetailPage — PDP with themed nav/footer via StorefrontShell  *
 * ------------------------------------------------------------------ */

import { useEffect, useState, useCallback, memo } from "react";
import { useParams, useNavigate, Link, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { API_BASE } from "../../lib/api";
import { MockupPreview } from "@zomieks/design-tool";
import { StorefrontShell } from "../../components/StorefrontShell";
import { useCart } from "../../context/CartContext";
import { SEOHead } from "../../components/SEOHead";
import { ShareButtons } from "../../components/ShareButtons";
import type { ShellTheme, ShellSettings } from "../../components/StorefrontShell";

/* ---- HD Mockup Image — instant PDP render with blur-up ----------- */
const HdMockupImage = memo(function HdMockupImage({ src, alt, width }: { src: string; alt: string; width: number }) {
  const [loaded, setLoaded] = useState(false);
  const height = Math.round(width * 1.2); // 5:6 aspect ratio matching CANVAS_H/CANVAS_W
  return (
    <div style={{ position: "relative", width, height, borderRadius: 10, overflow: "hidden", background: "#edeff1" }}>
      {!loaded && (
        <div style={{
          position: "absolute", inset: 0,
          background: "linear-gradient(110deg, rgba(237,239,241,0.8) 30%, rgba(250,250,252,0.8) 50%, rgba(237,239,241,0.8) 70%)",
          backgroundSize: "200% 100%",
          animation: "shimmer 1.4s ease-in-out infinite",
          borderRadius: 10,
        }} />
      )}
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading="eager"
        decoding="async"
        fetchPriority="high"
        onLoad={() => setLoaded(true)}
        style={{
          width: "100%", height: "100%", objectFit: "contain", borderRadius: 10,
          opacity: loaded ? 1 : 0, transition: "opacity 0.25s ease",
        }}
      />
    </div>
  );
});

/* ---- Types ------------------------------------------------------- */

type StoreProduct = {
  id: string;
  name: string;
  description?: string;
  basePrice: number;
  markup: number;
  salePrice: number;
  designImageUrl: string | null;
  designImageUrlBack: string | null;
  mockupImageUrlFront: string | null;
  mockupImageUrlBack: string | null;
  tshirtColor: string;
  sellableColors: string[];
  previewColor: string;
  colorMockups?: Record<string, { front: string | null; back: string | null }>;
  safezones?: Record<string, { x: number; y: number; width: number; height: number }> | null;
  availableSizes?: string[];
  createdAt?: string;
};

type StoreTheme = ShellTheme & {
  heroSubtitle?: string;
  heroCtaText?: string;
  productsTitle?: string;
  faviconUrl?: string | null;
  seoDescription?: string;
  ogImageUrl?: string | null;
};

type StoreData = {
  sellerId: string;
  storeName: string;
  storeSlug: string | null;
  theme: StoreTheme | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  settings: Record<string, any>;
  products: StoreProduct[];
  themeIsFree?: boolean;
  sellerPlanCode?: string;
};

/* ---- Helpers ----------------------------------------------------- */

const DEFAULT_THEME: ShellTheme = {
  logoUrl: null, primaryColor: "#7b2cbf", secondaryColor: "#5a189a",
  fontFamily: "Inter", templateId: "starter", gradientEnabled: true,
  backgroundPattern: "none", menuStyle: "default", footerStyle: "classic",
  footerTagline: "", cardStyle: "rounded", cardShadow: "medium", bannerOverlay: 0,
};

const DEFAULT_SETTINGS: ShellSettings = {
  menu: { title: "My Store", links: ["Home", "Products", "Track Order"] },
  footer: { trackOrderEnabled: true, socialLinks: [], layoutBgColor: "#111827", layoutTextColor: "#ffffff" },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeShellSettings(raw: Record<string, any> | null | undefined): ShellSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_SETTINGS;
  let menuLinks = DEFAULT_SETTINGS.menu.links;
  let menuTitle = DEFAULT_SETTINGS.menu.title;
  if (raw.menu) {
    if (Array.isArray(raw.menu.links)) menuLinks = raw.menu.links;
    if (raw.menu.title) menuTitle = raw.menu.title;
  }
  let layoutBgColor = DEFAULT_SETTINGS.footer.layoutBgColor;
  let layoutTextColor = DEFAULT_SETTINGS.footer.layoutTextColor;
  if (raw.footer) {
    if (raw.footer.layoutBgColor) layoutBgColor = raw.footer.layoutBgColor;
    else if (raw.footer.bgColor) layoutBgColor = raw.footer.bgColor;
    if (raw.footer.layoutTextColor) layoutTextColor = raw.footer.layoutTextColor;
    else if (raw.footer.textColor) layoutTextColor = raw.footer.textColor;
  }
  const newsletterEnabled = raw.footer?.newsletterEnabled ?? false;
  const socialMediaLinks = raw.footer?.socialMediaLinks || {};
  const footerColumns = Array.isArray(raw.footer?.footerColumns) ? raw.footer.footerColumns : [];
  const announcement = raw.announcement?.enabled
    ? { enabled: true, text: raw.announcement.text || "", link: raw.announcement.link || "" }
    : undefined;

  return {
    menu: { title: menuTitle, links: menuLinks },
    footer: { trackOrderEnabled: true, socialLinks: [], layoutBgColor, layoutTextColor, newsletterEnabled, socialMediaLinks, footerColumns },
    announcement,
  };
}

function isLightHex(hex: string): boolean {
  const h = hex.replace("#", "");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 180;
}

function colorName(hex: string): string {
  const map: Record<string, string> = {
    "#FFFFFF": "White", "#1A1A1A": "Black", "#000000": "Black", "#1B2A4A": "Navy",
    "#C0392B": "Red",   "#7F8C8D": "Grey",  "#2C3E50": "Charcoal",
    "#556B2F": "Olive",  "#6B1C23": "Maroon", "#2E5DB3": "Royal",
    "#D4C5A9": "Sand",  "#9CAF88": "Sage",   "#E8A0BF": "Pink",
  };
  return map[hex.toUpperCase()] ?? hex;
}

/** Parse hex to RGB for color distance comparison */
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.substring(0, 2), 16), parseInt(h.substring(2, 4), 16), parseInt(h.substring(4, 6), 16)];
}

/** Check if two hex colors are visually similar (Euclidean distance < threshold) */
function colorsMatch(a: string, b: string): boolean {
  if (a.toUpperCase() === b.toUpperCase()) return true;
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const dist = Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
  return dist < 50; // e.g. #1A1A1A and #000000 have distance ~45
}

const TRUST_BADGES = [
  { icon: "🚚", text: "Free shipping on orders over R500" },
  { icon: "✅", text: "Premium quality print-on-demand" },
  { icon: "📦", text: "Made to order — ships in 3-5 business days" },
  { icon: "🔒", text: "Secure checkout with OZOW" },
];

const DEFAULT_SIZES = ["S", "M", "L", "XL", "2XL", "3XL"];

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { delay: i * 0.1, duration: 0.5, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
  }),
};

/** Prevent right-click and drag on protected images */
const protectedImageProps = {
  onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  onDragStart: (e: React.DragEvent) => e.preventDefault(),
  draggable: false as const,
  style: { pointerEvents: "none" as const, userSelect: "none" as const, WebkitUserSelect: "none" as const },
};

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function ProductDetailPage() {
  const { storeSlug, productId } = useParams<{ storeSlug: string; productId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { addItem } = useCart();

  const [store, setStore] = useState<StoreData | null>(null);
  const [product, setProduct] = useState<StoreProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState<string>("#1A1A1A");
  const [selectedSize, setSelectedSize] = useState<string>("M");
  const [viewSide, setViewSide] = useState<"front" | "back">("front");
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  useEffect(() => {
    if (!storeSlug) return;
    setLoading(true);
    fetch(`${API_BASE}/stores/${encodeURIComponent(storeSlug!)}`)
      .then((r) => r.json())
      .then((data: StoreData) => {
        setStore(data);
        const found = data.products.find((p) => p.id === productId);
        if (found) {
          setProduct(found);
          // Initialize to the sellable color that matches the tshirtColor (the color
          // the HD mockup was rendered on), so the swatch highlights correctly
          const heroHex = found.tshirtColor || found.previewColor || "#1A1A1A";
          const sellable = found.sellableColors ?? ["#FFFFFF", "#1A1A1A"];
          const matchingSellable = sellable.find((c) => colorsMatch(c, heroHex));
          setSelectedColor(matchingSellable || sellable[0] || heroHex);
          // Eagerly preload primary mockup + design images so canvas paints faster
          const preloadUrls = [found.mockupImageUrlFront, found.designImageUrl].filter(Boolean) as string[];
          for (const url of preloadUrls) {
            const link = document.createElement("link");
            link.rel = "preload";
            link.as = "image";
            link.href = url;
            document.head.appendChild(link);
          }
        } else {
          setError("Product not found.");
        }
      })
      .catch(() => setError("Failed to load store."))
      .finally(() => setLoading(false));
  }, [storeSlug, productId]);

  /* Track page view */
  useEffect(() => {
    if (!store) return;
    try {
      const body = JSON.stringify({ sellerId: store.sellerId, path: `/store/${storeSlug}/product/${productId}` });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(`${API_BASE}/analytics/pageview`, new Blob([body], { type: "application/json" }));
      } else {
        fetch(`${API_BASE}/analytics/pageview`, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true });
      }
    } catch { /* silent */ }
  }, [store, storeSlug, productId]);

  /* Prevent context menu on the entire PDP area */
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === "IMG" || target.tagName === "CANVAS") {
      e.preventDefault();
    }
  }, []);

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh" }}>
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
          style={{ width: 36, height: 36, border: "3px solid #e5e7eb", borderTopColor: "#7b2cbf", borderRadius: "50%" }}
        />
      </div>
    );
  }

  if (error || !product || !store) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        style={{ maxWidth: 600, margin: "3rem auto", textAlign: "center", padding: "2rem" }}
      >
        <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>😿</div>
        <h2 style={{ fontSize: "1.5rem", color: "#1a1a1a" }}>{error || "Product not found"}</h2>
        <Link to={`/store/${storeSlug}`} style={{ color: "#7b2cbf", textDecoration: "none", fontWeight: 600 }}>
          ← Back to store
        </Link>
      </motion.div>
    );
  }

  const theme: ShellTheme = store.theme || DEFAULT_THEME;
  const primary = theme.primaryColor || "#7b2cbf";
  const secondary = (store.theme as StoreTheme)?.secondaryColor || primary;
  const fontFamily = theme.fontFamily || "Inter, system-ui, sans-serif";
  const shellSettings = normalizeShellSettings(store.settings);
  const themeIsFree = store.themeIsFree !== false;
  const sizes = (product.availableSizes?.length ? product.availableSizes : DEFAULT_SIZES);

  // Related products (up to 4, excluding current)
  const relatedProducts = store.products.filter((p) => p.id !== product.id).slice(0, 4);

  // Determine mockup to show: prefer per-color mockups from template, fall back to product-level HD mockup
  const colorMockupEntry = product.colorMockups
    ? Object.entries(product.colorMockups).find(([hex]) => colorsMatch(hex, selectedColor))?.[1]
    : null;
  const heroColor = product.tshirtColor || product.previewColor || "#1A1A1A";
  const isHeroColor = colorsMatch(selectedColor, heroColor);
  const currentMockupFront = colorMockupEntry?.front
    || (isHeroColor && product.mockupImageUrlFront ? product.mockupImageUrlFront : null);
  const currentMockupBack = colorMockupEntry?.back
    || (isHeroColor && product.mockupImageUrlBack ? product.mockupImageUrlBack : null);

  return (
    <StorefrontShell
      storeName={store.storeName}
      storeSlug={store.storeSlug}
      theme={theme}
      settings={shellSettings}
      themeIsFree={themeIsFree}
      sellerPlanCode={store.sellerPlanCode}
    >
      <SEOHead
        title={product.name}
        description={product.description || `${product.name} — R${product.salePrice.toFixed(2)} at ${store.storeName}. Premium print-on-demand t-shirt.`}
        image={product.mockupImageUrlFront || product.designImageUrl}
        url={typeof window !== "undefined" ? window.location.href : undefined}
        type="product"
        price={product.salePrice}
        storeName={store.storeName}
      />

      <div onContextMenu={handleContextMenu} style={{ maxWidth: "100%", margin: 0, padding: "clamp(1rem, 3vw, 2rem) clamp(0.75rem, 3vw, 1.5rem)", fontFamily, background: "#edeff1", color: "inherit" }}>
        {/* Breadcrumb */}
        <motion.div
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4 }}
          className="breadcrumb"
          style={{ marginBottom: "1.5rem" }}
        >
          <Link to={`/store/${storeSlug}`} style={{ color: primary, textDecoration: "none", fontWeight: 500 }}>
            {store.storeName}
          </Link>
          <span className="breadcrumb__separator">/</span>
          <span className="breadcrumb__current">{product.name}</span>
        </motion.div>

        <div className="pdp-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3rem", alignItems: "start" }}>
          {/* LEFT: Mockup preview with download protection + image zoom */}
          <motion.div
            custom={0} initial="hidden" animate="visible" variants={fadeUp}
            style={{
              background: "#edeff1",
              borderRadius: 24, padding: 0,
              display: "flex", justifyContent: "center", alignItems: "center",
              minHeight: 420, position: "relative", overflow: "hidden",
              cursor: isZoomed ? "zoom-out" : "zoom-in",
            }}
            onClick={() => {
              // On mobile: tap toggles zoom
              if ("ontouchstart" in window) {
                setIsZoomed((z) => !z);
              } else {
                setLightboxOpen(true);
              }
            }}
            onMouseMove={(e) => {
              if ("ontouchstart" in window) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const x = ((e.clientX - rect.left) / rect.width) * 100;
              const y = ((e.clientY - rect.top) / rect.height) * 100;
              setZoomPos({ x, y });
              if (!isZoomed) setIsZoomed(true);
            }}
            onMouseLeave={() => {
              if (!("ontouchstart" in window)) setIsZoomed(false);
            }}
          >
            <div style={{
              position: "absolute", top: "-20%", right: "-15%", width: "60%", height: "60%",
              borderRadius: "50%", background: `radial-gradient(circle, ${primary}10, transparent 70%)`,
              filter: "blur(40px)", pointerEvents: "none",
            }} />

            {/* Transparent overlay to prevent save-as */}
            <div style={{ position: "absolute", inset: 0, zIndex: 2 }} />

            <AnimatePresence mode="wait">
              <motion.div
                key={`${selectedColor}-${viewSide}`}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: "relative", zIndex: 1,
                  transform: isZoomed ? `scale(2)` : "scale(1)",
                  transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`,
                  transition: isZoomed ? "transform 0.1s ease-out" : "transform 0.3s ease",
                }}
              >
                {/* Use instant <img> when pre-rendered HD mockup exists, canvas fallback otherwise */}
                {viewSide === "front" && currentMockupFront && isHeroColor ? (
                  <HdMockupImage src={currentMockupFront} alt={product.name} width={560} />
                ) : viewSide === "back" && currentMockupBack && isHeroColor ? (
                  <HdMockupImage src={currentMockupBack} alt={`${product.name} back`} width={560} />
                ) : viewSide === "front" && currentMockupFront ? (
                  <MockupPreview
                    designImageUrl={product.designImageUrl}
                    tshirtColor={selectedColor}
                    mockupImageUrl={currentMockupFront}
                    safezone={product.safezones?.front ?? null}
                    width={560}
                  />
                ) : viewSide === "back" && currentMockupBack ? (
                  <MockupPreview
                    designImageUrl={product.designImageUrlBack}
                    tshirtColor={selectedColor}
                    mockupImageUrl={currentMockupBack}
                    safezone={product.safezones?.back ?? null}
                    width={560}
                  />
                ) : (
                  <MockupPreview
                    designImageUrl={viewSide === "front" ? product.designImageUrl : product.designImageUrlBack}
                    tshirtColor={selectedColor}
                    safezone={product.safezones?.[viewSide] ?? null}
                    width={560}
                  />
                )}
              </motion.div>
            </AnimatePresence>

            {/* HD badge */}
            {isHeroColor && product.mockupImageUrlFront && (
              <div style={{
                position: "absolute", top: 16, left: 16, zIndex: 3,
                background: "rgba(0,0,0,0.6)", color: "#fff",
                padding: "3px 8px", borderRadius: 6, fontSize: "0.65rem",
                fontWeight: 700, letterSpacing: "0.05em", backdropFilter: "blur(4px)",
              }}>
                HD
              </div>
            )}

            {/* Zoom hint badge */}
            {!isZoomed && (
              <div style={{
                position: "absolute", top: 16, right: 16, zIndex: 3,
                background: "rgba(0,0,0,0.5)", color: "#fff",
                padding: "4px 10px", borderRadius: 8, fontSize: "0.7rem",
                fontWeight: 600, backdropFilter: "blur(4px)",
                display: "flex", alignItems: "center", gap: 4,
                opacity: 0.8, transition: "opacity 0.3s",
              }}>
                <span style={{ fontSize: "0.85rem" }}>🔍</span> Hover to zoom
              </div>
            )}

            {(product.mockupImageUrlBack || product.designImageUrlBack) && (
              <div style={{
                position: "absolute", bottom: 16, left: "50%", transform: "translateX(-50%)", zIndex: 3,
                display: "flex", gap: 8, background: "rgba(255,255,255,0.9)",
                backdropFilter: "blur(8px)", borderRadius: 20, padding: "4px 6px",
                boxShadow: "0 2px 12px rgba(0,0,0,0.1)",
              }}>
                {(["front", "back"] as const).map((side) => (
                  <button key={side} type="button" onClick={(e) => { e.stopPropagation(); setViewSide(side); }}
                    style={{
                      padding: "6px 16px", borderRadius: 16, border: "none",
                      background: viewSide === side ? primary : "transparent",
                      color: viewSide === side ? "#fff" : "#4b5563",
                      fontWeight: 600, fontSize: "0.8rem", cursor: "pointer",
                      transition: "all 0.2s ease", textTransform: "capitalize",
                    }}
                  >
                    {side}
                  </button>
                ))}
              </div>
            )}
          </motion.div>

          {/* RIGHT: Product info */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
            <motion.h1 custom={1} initial="hidden" animate="visible" variants={fadeUp}
              style={{ fontSize: "clamp(1.5rem, 4vw, 2.2rem)", fontWeight: 800, color: "#1a1a1a", margin: 0, lineHeight: 1.15, letterSpacing: "-0.02em" }}>
              {product.name}
            </motion.h1>

            <motion.div custom={2} initial="hidden" animate="visible" variants={fadeUp}
              style={{
                fontSize: "clamp(1.5rem, 4vw, 2.2rem)", fontWeight: 800,
                background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
              }}>
              R{product.salePrice.toFixed(2)}
            </motion.div>

            {/* Product description */}
            {product.description && (
              <motion.div custom={2.5} initial="hidden" animate="visible" variants={fadeUp}>
                <p style={{ fontSize: "0.95rem", color: "#475569", lineHeight: 1.6, margin: 0 }}>
                  {product.description}
                </p>
              </motion.div>
            )}

            {/* Color selector */}
            <motion.div custom={3} initial="hidden" animate="visible" variants={fadeUp}>
              <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#4b5563", marginBottom: "0.6rem" }}>
                Color: <strong>{colorName(selectedColor)}</strong>
              </div>
              {(product.sellableColors?.length ?? 0) > 1 && (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {(product.sellableColors ?? ["#FFFFFF", "#1A1A1A"]).map((hex) => {
                    const name = colorName(hex);
                    const light = isLightHex(hex);
                    const isActive = selectedColor === hex;
                    return (
                      <motion.button key={hex} type="button" onClick={() => setSelectedColor(hex)} title={name}
                        whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.95 }}
                        style={{
                          width: 44, height: 44, borderRadius: "50%",
                          border: isActive ? `3px solid ${primary}` : `2px solid ${light ? "#ddd" : hex}`,
                          background: hex, cursor: "pointer",
                          outline: isActive ? `3px solid ${primary}25` : "none", outlineOffset: 3,
                          transition: "border-color 0.2s, outline 0.2s",
                          boxShadow: isActive ? `0 4px 12px ${primary}30` : "0 2px 8px rgba(0,0,0,0.08)",
                        }}
                      />
                    );
                  })}
                </div>
              )}
            </motion.div>

            {/* Size selector */}
            <motion.div custom={3.5} initial="hidden" animate="visible" variants={fadeUp}>
              <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#4b5563", marginBottom: "0.6rem", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span>Size: <strong>{selectedSize}</strong></span>
                <button type="button" onClick={() => setSizeGuideOpen(true)}
                  style={{ background: "none", border: "none", color: primary, fontSize: "0.8rem", fontWeight: 600, cursor: "pointer", textDecoration: "underline", padding: 0 }}>
                  Size Guide
                </button>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {sizes.map((size) => (
                  <button key={size} type="button" onClick={() => setSelectedSize(size)}
                    style={{
                      padding: "8px 16px", borderRadius: 8,
                      border: selectedSize === size ? `2px solid ${primary}` : "2px solid #e5e7eb",
                      background: selectedSize === size ? `${primary}10` : "white",
                      color: selectedSize === size ? primary : "#4b5563",
                      fontWeight: 600, fontSize: "0.85rem", cursor: "pointer",
                      transition: "all 0.2s ease",
                    }}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </motion.div>

            {/* Product details (expandable) */}
            <motion.div custom={3.8} initial="hidden" animate="visible" variants={fadeUp}>
              <button type="button" onClick={() => setDetailsExpanded(!detailsExpanded)}
                style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
                  padding: "12px 16px", borderRadius: 12, border: "1px solid #e5e7eb",
                  background: "#f8fafc", cursor: "pointer", fontSize: "0.88rem", fontWeight: 600, color: "#374151",
                }}>
                <span>Product Details</span>
                <span style={{ transition: "transform 0.2s", transform: detailsExpanded ? "rotate(180deg)" : "rotate(0)" }}>
                  ▼
                </span>
              </button>
              <AnimatePresence>
                {detailsExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    style={{ overflow: "hidden" }}
                  >
                    <div style={{ padding: "12px 16px", fontSize: "0.85rem", color: "#6b7280", lineHeight: 1.8 }}>
                      <div><strong>Material:</strong> 100% Ring-spun Cotton</div>
                      <div><strong>Print Method:</strong> Direct-to-Garment (DTG)</div>
                      <div><strong>Care:</strong> Machine wash cold, tumble dry low</div>
                      <div><strong>Fit:</strong> Unisex regular fit</div>
                      <div><strong>Available Sizes:</strong> {sizes.join(", ")}</div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            {/* Trust badges */}
            <motion.div custom={4} initial="hidden" animate="visible" variants={fadeUp}
              style={{
                background: "linear-gradient(135deg, rgba(248, 250, 252, 0.8), rgba(238, 242, 255, 0.6))",
                borderRadius: 16, padding: "1.25rem 1.5rem", border: "1px solid rgba(0, 0, 0, 0.04)",
              }}>
              {TRUST_BADGES.map((badge, i) => (
                <motion.div key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 + i * 0.08, duration: 0.35 }}
                  style={{ fontSize: "0.88rem", color: "#475569", lineHeight: 2, display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <span>{badge.icon}</span><span>{badge.text}</span>
                </motion.div>
              ))}
            </motion.div>

            {/* Buy Now button */}
            <motion.button custom={5} initial="hidden" animate="visible" variants={fadeUp}
              whileHover={{ scale: 1.02, y: -2 }} whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => {
                const ckParams = new URLSearchParams({
                  productId: product.id, productName: product.name,
                  price: product.salePrice.toString(), sellerId: store.sellerId,
                  color: selectedColor, size: selectedSize,
                  ...(product.designImageUrl ? { imageUrl: product.designImageUrl } : {}),
                });
                navigate(`/checkout?${ckParams.toString()}`);
              }}
              className="btn-shimmer"
              style={{
                background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                color: "#fff", border: "none", borderRadius: 16,
                padding: "16px 36px", fontSize: "1.1rem", fontWeight: 700,
                cursor: "pointer", boxShadow: `0 8px 24px ${primary}35`,
                transition: "box-shadow 0.3s ease", position: "relative", overflow: "hidden",
              }}
            >
              Buy Now — R{product.salePrice.toFixed(2)}
            </motion.button>

            {/* Add to Cart button */}
            <motion.button custom={5.5} initial="hidden" animate="visible" variants={fadeUp}
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => addItem({
                productId: product.id,
                productName: product.name,
                price: product.salePrice,
                sellerId: store.sellerId,
                storeSlug: storeSlug || "",
                imageUrl: product.mockupImageUrlFront || product.designImageUrl || undefined,
                tshirtColor: selectedColor,
                size: selectedSize,
              })}
              style={{
                background: "transparent",
                color: primary,
                border: `2px solid ${primary}`,
                borderRadius: 16,
                padding: "14px 36px",
                fontSize: "1rem",
                fontWeight: 700,
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
            >
              Add to Cart
            </motion.button>

            {/* Back to store + Share */}
            <motion.div custom={6} initial="hidden" animate="visible" variants={fadeUp}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Link to={`/store/${storeSlug}`}
                style={{
                  color: primary, textDecoration: "none", fontSize: "0.88rem", fontWeight: 600,
                  display: "inline-flex", alignItems: "center", gap: "0.3rem", transition: "gap 0.2s ease",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.gap = "0.6rem"; }}
                onMouseLeave={(e) => { e.currentTarget.style.gap = "0.3rem"; }}
              >
                ← Back to store
              </Link>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <span style={{ fontSize: "0.85rem", color: "#9ca3af", fontWeight: 500 }}>Share:</span>
                <ShareButtons
                  url={`${API_BASE}/og/product/${encodeURIComponent(store.sellerId)}/${encodeURIComponent(product.id)}`}
                  title={product.name}
                  price={`R${product.salePrice.toFixed(2)}`}
                  description={`Check out ${product.name} at ${store.storeName}`}
                />
              </div>
            </motion.div>
          </div>
        </div>

        {/* ---- More from this store ---- */}
        {relatedProducts.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8, duration: 0.5 }}
            style={{ marginTop: "4rem", paddingTop: "3rem", borderTop: "1px solid #e5e7eb" }}
          >
            <h2 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1a1a1a", marginBottom: "1.5rem" }}>
              More from {store.storeName}
            </h2>
            <div className="related-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "1.25rem" }}>
              {relatedProducts.map((rp) => (
                <Link key={rp.id} to={`/store/${storeSlug}/product/${rp.id}`}
                  style={{ textDecoration: "none", color: "inherit" }}
                  onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                >
                  <div style={{
                    background: "#fff", borderRadius: 16, overflow: "hidden",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.06)", border: "1px solid rgba(0,0,0,0.05)",
                    transition: "transform 0.2s, box-shadow 0.2s",
                  }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.transform = "translateY(-4px)"; (e.currentTarget as HTMLElement).style.boxShadow = "0 8px 24px rgba(0,0,0,0.1)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = ""; (e.currentTarget as HTMLElement).style.boxShadow = "0 2px 8px rgba(0,0,0,0.06)"; }}
                  >
                    <div style={{ width: "100%", aspectRatio: "1", background: "#edeff1", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}
                      onContextMenu={(e) => e.preventDefault()}>
                      {/* Transparent overlay for protection */}
                      <div style={{ position: "absolute", inset: 0, zIndex: 1 }} />
                      {rp.mockupImageUrlFront ? (
                        <img src={rp.mockupImageUrlFront} alt={rp.name} loading="lazy" decoding="async"
                          style={{ width: "100%", height: "100%", objectFit: "contain", pointerEvents: "none" }} />
                      ) : rp.designImageUrl ? (
                        <MockupPreview designImageUrl={rp.designImageUrl} tshirtColor={rp.tshirtColor || "#FFFFFF"} width={200} />
                      ) : (
                        <span style={{ fontSize: "2.5rem" }}>👕</span>
                      )}
                    </div>
                    <div style={{ padding: "0.75rem 1rem" }}>
                      <div style={{ fontWeight: 600, fontSize: "0.9rem", color: "#1a1a1a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {rp.name}
                      </div>
                      <div style={{ color: primary, fontWeight: 700, fontSize: "1rem", marginTop: "0.25rem" }}>
                        R{rp.salePrice.toFixed(2)}
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </div>

      {/* ---- Size Guide Modal ---- */}
      <AnimatePresence>
        {sizeGuideOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setSizeGuideOpen(false)}
            style={{
              position: "fixed", inset: 0, zIndex: 9998,
              background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)",
              display: "flex", alignItems: "center", justifyContent: "center",
              padding: "1rem",
            }}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#fff", borderRadius: 16, padding: "2rem",
                maxWidth: 520, width: "100%", position: "relative",
                boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
              }}
            >
              <button type="button" onClick={() => setSizeGuideOpen(false)}
                style={{
                  position: "absolute", top: 12, right: 12,
                  background: "none", border: "none", fontSize: "1.2rem",
                  cursor: "pointer", color: "#6b7280", padding: "4px 8px",
                }}>
                ✕
              </button>
              <h3 style={{ fontSize: "1.25rem", fontWeight: 700, color: "#1a1a1a", margin: "0 0 0.5rem" }}>Size Guide</h3>
              <p style={{ fontSize: "0.8rem", color: "#6b7280", marginBottom: "1rem" }}>Measurements in centimeters (cm). Unisex regular fit.</p>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                <thead>
                  <tr style={{ borderBottom: `2px solid ${primary}` }}>
                    <th style={{ padding: "8px 12px", textAlign: "left", fontWeight: 700, color: "#1a1a1a" }}>Size</th>
                    <th style={{ padding: "8px 12px", textAlign: "center", fontWeight: 700, color: "#1a1a1a" }}>Chest</th>
                    <th style={{ padding: "8px 12px", textAlign: "center", fontWeight: 700, color: "#1a1a1a" }}>Length</th>
                    <th style={{ padding: "8px 12px", textAlign: "center", fontWeight: 700, color: "#1a1a1a" }}>Shoulder</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { size: "S", chest: "46", length: "69", shoulder: "42" },
                    { size: "M", chest: "51", length: "72", shoulder: "45" },
                    { size: "L", chest: "56", length: "74", shoulder: "48" },
                    { size: "XL", chest: "61", length: "76", shoulder: "51" },
                    { size: "2XL", chest: "66", length: "78", shoulder: "54" },
                    { size: "3XL", chest: "71", length: "80", shoulder: "57" },
                  ].map((row, i) => (
                    <tr key={row.size} style={{ background: i % 2 === 0 ? "#f9fafb" : "#fff", borderBottom: "1px solid #e5e7eb" }}>
                      <td style={{ padding: "8px 12px", fontWeight: 600, color: selectedSize === row.size ? primary : "#374151" }}>{row.size}</td>
                      <td style={{ padding: "8px 12px", textAlign: "center", color: "#4b5563" }}>{row.chest}</td>
                      <td style={{ padding: "8px 12px", textAlign: "center", color: "#4b5563" }}>{row.length}</td>
                      <td style={{ padding: "8px 12px", textAlign: "center", color: "#4b5563" }}>{row.shoulder}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p style={{ fontSize: "0.75rem", color: "#9ca3af", marginTop: "0.75rem" }}>Tip: If between sizes, we recommend sizing up for a relaxed fit.</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---- HD Lightbox ---- */}
      <AnimatePresence>
        {lightboxOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setLightboxOpen(false)}
            onContextMenu={(e) => e.preventDefault()}
            style={{
              position: "fixed", inset: 0, zIndex: 9999,
              background: "rgba(0,0,0,0.85)", backdropFilter: "blur(8px)",
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: "zoom-out",
            }}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={(e) => e.stopPropagation()}
              style={{ position: "relative", maxWidth: "90vw", maxHeight: "90vh" }}
            >
              {/* Transparent overlay for protection */}
              <div style={{ position: "absolute", inset: 0, zIndex: 2 }} />

              {viewSide === "front" && currentMockupFront && isHeroColor ? (
                <div style={{ background: "#f8fafc", borderRadius: 12, padding: "2rem" }}>
                  <HdMockupImage src={currentMockupFront} alt={product.name} width={600} />
                </div>
              ) : viewSide === "back" && currentMockupBack && isHeroColor ? (
                <div style={{ background: "#f8fafc", borderRadius: 12, padding: "2rem" }}>
                  <HdMockupImage src={currentMockupBack} alt={`${product.name} back`} width={600} />
                </div>
              ) : viewSide === "front" && currentMockupFront ? (
                <div style={{ background: "#f8fafc", borderRadius: 12, padding: "2rem" }}>
                  <MockupPreview
                    designImageUrl={product.designImageUrl}
                    tshirtColor={selectedColor}
                    mockupImageUrl={currentMockupFront}
                    safezone={product.safezones?.front ?? null}
                    width={600}
                  />
                </div>
              ) : viewSide === "back" && currentMockupBack ? (
                <div style={{ background: "#f8fafc", borderRadius: 12, padding: "2rem" }}>
                  <MockupPreview
                    designImageUrl={product.designImageUrlBack}
                    tshirtColor={selectedColor}
                    mockupImageUrl={currentMockupBack}
                    safezone={product.safezones?.back ?? null}
                    width={600}
                  />
                </div>
              ) : (
                <div style={{ background: "#f8fafc", borderRadius: 12, padding: "2rem" }}>
                  <MockupPreview
                    designImageUrl={viewSide === "front" ? product.designImageUrl : product.designImageUrlBack}
                    tshirtColor={selectedColor}
                    safezone={product.safezones?.[viewSide] ?? null}
                    width={600}
                  />
                </div>
              )}

              {/* Close button */}
              <button type="button" onClick={() => setLightboxOpen(false)}
                style={{
                  position: "absolute", top: -16, right: -16, zIndex: 3,
                  width: 36, height: 36, borderRadius: "50%",
                  background: "rgba(255,255,255,0.9)", border: "none",
                  fontSize: "1.2rem", cursor: "pointer", fontWeight: 700,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
                }}>
                ✕
              </button>

              {/* Side switcher in lightbox */}
              {(product.mockupImageUrlBack || product.designImageUrlBack) && (
                <div style={{
                  position: "absolute", bottom: -48, left: "50%", transform: "translateX(-50%)", zIndex: 3,
                  display: "flex", gap: 8, background: "rgba(255,255,255,0.15)",
                  backdropFilter: "blur(8px)", borderRadius: 20, padding: "4px 6px",
                }}>
                  {(["front", "back"] as const).map((side) => (
                    <button key={side} type="button" onClick={() => setViewSide(side)}
                      style={{
                        padding: "6px 20px", borderRadius: 16, border: "none",
                        background: viewSide === side ? "#fff" : "transparent",
                        color: viewSide === side ? "#1a1a1a" : "rgba(255,255,255,0.7)",
                        fontWeight: 600, fontSize: "0.85rem", cursor: "pointer",
                        transition: "all 0.2s ease", textTransform: "capitalize",
                      }}
                    >
                      {side}
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile sticky Add to Cart */}
      <div className="pdp-sticky-cart" style={{
        position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 100,
        background: "rgba(255,255,255,0.95)", backdropFilter: "blur(12px)",
        borderTop: "1px solid #e5e7eb", padding: "12px 20px",
        display: "none", alignItems: "center", gap: "12px",
      }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: "0.85rem", color: "#1a1a1a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {product.name}
          </div>
          <div style={{ fontWeight: 800, color: primary, fontSize: "1.05rem" }}>R{product.salePrice.toFixed(2)}</div>
        </div>
        <button type="button"
          onClick={() => addItem({
            productId: product.id,
            productName: product.name,
            price: product.salePrice,
            sellerId: store.sellerId,
            storeSlug: storeSlug || "",
            imageUrl: product.mockupImageUrlFront || product.designImageUrl || undefined,
            tshirtColor: selectedColor,
            size: selectedSize,
          })}
          style={{
            background: `linear-gradient(135deg, ${primary}, ${secondary})`,
            color: "#fff", border: "none", borderRadius: 12,
            padding: "12px 24px", fontWeight: 700, fontSize: "0.9rem",
            cursor: "pointer", whiteSpace: "nowrap",
          }}>
          Add to Cart
        </button>
      </div>

      {/* Mobile responsive styles */}
      <style>{`
        @media (max-width: 768px) {
          .pdp-grid {
            grid-template-columns: 1fr !important;
            gap: 1.5rem !important;
          }
          .pdp-sticky-cart {
            display: flex !important;
          }
          .related-grid {
            grid-template-columns: repeat(2, 1fr) !important;
            gap: 0.75rem !important;
          }
        }
        @media (max-width: 480px) {
          .related-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </StorefrontShell>
  );
}
