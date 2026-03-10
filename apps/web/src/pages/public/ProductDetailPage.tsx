/* ------------------------------------------------------------------ *
 *  ProductDetailPage — PDP with themed nav/footer via StorefrontShell  *
 * ------------------------------------------------------------------ */

import { useEffect, useState } from "react";
import { useParams, useNavigate, Link, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { API_BASE } from "../../lib/api";
import { MockupPreview } from "@zomieks/design-tool";
import { StorefrontShell } from "../../components/StorefrontShell";
import { useCart } from "../../context/CartContext";
import { SEOHead } from "../../components/SEOHead";
import { ShareButtons } from "../../components/ShareButtons";
import type { ShellTheme, ShellSettings } from "../../components/StorefrontShell";

/* ---- Types ------------------------------------------------------- */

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
  tshirtColor: string;
  sellableColors: string[];
  previewColor: string;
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
  settings: any;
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
function normalizeShellSettings(raw: any): ShellSettings {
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
  return {
    menu: { title: menuTitle, links: menuLinks },
    footer: { trackOrderEnabled: true, socialLinks: [], layoutBgColor, layoutTextColor },
  };
}

/** Returns true for light hex colours that need a visible border. */
function isLightHex(hex: string): boolean {
  const h = hex.replace("#", "");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 180;
}

/** Best-effort colour name from hex. */
function colorName(hex: string): string {
  const map: Record<string, string> = {
    "#FFFFFF": "White", "#1A1A1A": "Black", "#1B2A4A": "Navy",
    "#C0392B": "Red",   "#7F8C8D": "Grey",  "#2C3E50": "Charcoal",
    "#556B2F": "Olive",  "#6B1C23": "Maroon", "#2E5DB3": "Royal",
    "#D4C5A9": "Sand",  "#9CAF88": "Sage",   "#E8A0BF": "Pink",
  };
  return map[hex.toUpperCase()] ?? hex;
}

const TRUST_BADGES = [
  { icon: "🚚", text: "Free shipping on orders over R500" },
  { icon: "✅", text: "Premium quality print-on-demand" },
  { icon: "📦", text: "Made to order — ships in 3-5 business days" },
  { icon: "🔒", text: "Secure checkout with OZOW" },
];

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { delay: i * 0.1, duration: 0.5, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
  }),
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

  const SIZES = ["S", "M", "L", "XL", "2XL", "3XL"];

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
          setSelectedColor(found.previewColor || found.tshirtColor || "#1A1A1A");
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

  const pdpContent = (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "2rem 1.5rem", fontFamily }}>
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

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3rem", alignItems: "start" }}>
        {/* LEFT: Mockup preview */}
        <motion.div
          custom={0} initial="hidden" animate="visible" variants={fadeUp}
          style={{
            background: "linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)",
            borderRadius: 24, padding: "2.5rem",
            display: "flex", justifyContent: "center", alignItems: "center",
            minHeight: 420, position: "relative", overflow: "hidden",
          }}
        >
          <div style={{
            position: "absolute", top: "-20%", right: "-15%", width: "60%", height: "60%",
            borderRadius: "50%", background: `radial-gradient(circle, ${primary}10, transparent 70%)`,
            filter: "blur(40px)", pointerEvents: "none",
          }} />

          <AnimatePresence mode="wait">
            <motion.div
              key={`${selectedColor}-${viewSide}`}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              {viewSide === "front" && product.mockupImageUrlFront ? (
                <img src={product.mockupImageUrlFront} alt={`${product.name} - Front`} loading="lazy" decoding="async" style={{ maxWidth: 380, width: "100%", height: "auto", objectFit: "contain" }} />
              ) : viewSide === "back" && product.mockupImageUrlBack ? (
                <img src={product.mockupImageUrlBack} alt={`${product.name} - Back`} loading="lazy" decoding="async" style={{ maxWidth: 380, width: "100%", height: "auto", objectFit: "contain" }} />
              ) : (
                <MockupPreview
                  designImageUrl={viewSide === "front" ? product.designImageUrl : product.designImageUrlBack}
                  tshirtColor={selectedColor}
                  width={380}
                />
              )}
            </motion.div>
          </AnimatePresence>

          {(product.mockupImageUrlBack || product.designImageUrlBack) && (
            <div style={{
              position: "absolute", bottom: 16, left: "50%", transform: "translateX(-50%)",
              display: "flex", gap: 8, background: "rgba(255,255,255,0.9)",
              backdropFilter: "blur(8px)", borderRadius: 20, padding: "4px 6px",
              boxShadow: "0 2px 12px rgba(0,0,0,0.1)",
            }}>
              {(["front", "back"] as const).map((side) => (
                <button key={side} type="button" onClick={() => setViewSide(side)}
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
            style={{ fontSize: "2.2rem", fontWeight: 800, color: "#1a1a1a", margin: 0, lineHeight: 1.15, letterSpacing: "-0.02em" }}>
            {product.name}
          </motion.h1>

          <motion.div custom={2} initial="hidden" animate="visible" variants={fadeUp}
            style={{
              fontSize: "2.2rem", fontWeight: 800,
              background: `linear-gradient(135deg, ${primary}, ${secondary})`,
              WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
            }}>
            R{product.salePrice.toFixed(2)}
          </motion.div>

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
            <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#4b5563", marginBottom: "0.6rem" }}>
              Size: <strong>{selectedSize}</strong>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {SIZES.map((size) => (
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

          {/* Back to store */}
          <motion.div custom={6} initial="hidden" animate="visible" variants={fadeUp}>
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
          </motion.div>

          <motion.div custom={7} initial="hidden" animate="visible" variants={fadeUp}
            style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <span style={{ fontSize: "0.85rem", color: "#9ca3af", fontWeight: 500 }}>Share:</span>
            <ShareButtons
              url={typeof window !== "undefined" ? window.location.href : ""}
              title={`${product.name} — R${product.salePrice.toFixed(2)}`}
              description={`Check out ${product.name} at ${store.storeName}`}
            />
          </motion.div>
        </div>
      </div>

      <style>{`
        @media (max-width: 768px) {
          div[style*="gridTemplateColumns: \"1fr 1fr\""] {
            grid-template-columns: 1fr !important;
            gap: 1.5rem !important;
          }
        }
      `}</style>
    </div>
  );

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
        description={`${product.name} — R${product.salePrice.toFixed(2)} at ${store.storeName}. Premium print-on-demand t-shirt.`}
        image={product.mockupImageUrlFront || product.designImageUrl}
        url={typeof window !== "undefined" ? window.location.href : undefined}
        type="product"
        price={product.salePrice}
        storeName={store.storeName}
      />
      {pdpContent}
    </StorefrontShell>
  );
}
