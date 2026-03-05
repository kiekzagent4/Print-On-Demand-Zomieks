import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { API_BASE } from "../../lib/api";
import { MockupPreview } from "@zomieks/design-tool";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */
type StoreTheme = {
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

type NormalizedSettings = {
  menu: { title: string; links: string[] };
  banner: { heading: string; imageUrl: string | null };
  products: { layout: string; showReviews: boolean };
  footer: {
    trackOrderEnabled: boolean;
    socialLinks: string[];
    layoutBgColor: string;
    layoutTextColor: string;
  };
};

type StoreProduct = {
  id: string;
  name: string;
  basePrice: number;
  markup: number;
  salePrice: number;
  designImageUrl: string | null;
  tshirtColor: string;
  sellableColors: string[];
  previewColor: string;
};

type StoreData = {
  sellerId: string;
  storeName: string;
  storeSlug: string | null;
  theme: StoreTheme | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  settings: any;
  products: StoreProduct[];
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

/** Normalize settings from any API shape to the expected shape */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeSettings(raw: any): NormalizedSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_SETTINGS;

  // Menu: handle {items: [{label}]} or {links: [string]}
  let menuLinks: string[] = DEFAULT_SETTINGS.menu.links;
  let menuTitle = DEFAULT_SETTINGS.menu.title;
  if (raw.menu) {
    if (Array.isArray(raw.menu.links)) {
      menuLinks = raw.menu.links;
    } else if (Array.isArray(raw.menu.items)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      menuLinks = raw.menu.items.map((item: any) =>
        typeof item === "string" ? item : item?.label || item?.title || "Link"
      );
    }
    if (raw.menu.title) menuTitle = raw.menu.title;
  }

  // Banner: handle {heading} or {headline}
  let bannerHeading = DEFAULT_SETTINGS.banner.heading;
  let bannerImage: string | null = null;
  if (raw.banner) {
    bannerHeading = raw.banner.heading || raw.banner.headline || raw.banner.title || DEFAULT_SETTINGS.banner.heading;
    bannerImage = raw.banner.imageUrl || raw.banner.image_url || null;
  }

  // Products
  const productsLayout = raw.products?.layout || DEFAULT_SETTINGS.products.layout;
  const showReviews = raw.products?.showReviews ?? raw.products?.show_reviews ?? DEFAULT_SETTINGS.products.showReviews;

  // Footer: handle {text: ""} or full structure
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

  return {
    menu: { title: menuTitle, links: menuLinks },
    banner: { heading: bannerHeading, imageUrl: bannerImage },
    products: { layout: productsLayout, showReviews },
    footer: { trackOrderEnabled, socialLinks, layoutBgColor, layoutTextColor },
  };
}

const BG_PATTERNS: Record<string, string> = {
  dots: "radial-gradient(circle, rgba(0,0,0,0.05) 1px, transparent 1px)",
  grid: "linear-gradient(rgba(0,0,0,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.03) 1px, transparent 1px)",
  waves: "repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(0,0,0,0.02) 10px, rgba(0,0,0,0.02) 20px)",
};

function socialIcon(url: string) {
  if (url.includes("instagram")) return "📷";
  if (url.includes("twitter") || url.includes("x.com")) return "𝕏";
  if (url.includes("facebook")) return "📘";
  if (url.includes("tiktok")) return "🎵";
  if (url.includes("youtube")) return "▶️";
  return "🔗";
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

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */
export function PublicStorefrontPage() {
  const { storeSlug } = useParams<{ storeSlug: string }>();
  const navigate = useNavigate();
  const [store, setStore] = useState<StoreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!storeSlug) return;
    let cancelled = false;

    async function loadStore() {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(`${API_BASE}/stores/${encodeURIComponent(storeSlug!)}`);
        if (!res.ok) throw new Error("Store not found");
        const data = await res.json() as StoreData;
        if (!cancelled) setStore(data);
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load store");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadStore();
    return () => { cancelled = true; };
  }, [storeSlug]);

  /* Update page title & meta when store loads */
  useEffect(() => {
    if (!store) return;
    document.title = `${store.storeName} | Zomieks`;
    const meta = document.querySelector('meta[name="description"]');
    if (meta && store.theme?.seoDescription) meta.setAttribute("content", store.theme.seoDescription);
    if (store.theme?.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) { link = document.createElement("link"); link.rel = "icon"; document.head.appendChild(link); }
      link.href = store.theme.faviconUrl;
    }
  }, [store]);

  /* ---- Loading ---- */
  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", background: "#f8f9fa" }}>
        <div className="spinner" />
      </div>
    );
  }

  /* ---- Error ---- */
  if (error || !store) {
    return (
      <div style={{ minHeight: "100vh", background: "#f8f9fa", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "2rem" }}>
        <div style={{ fontSize: "4rem", marginBottom: "1rem" }}>🏪</div>
        <h3 style={{ fontSize: "1.5rem", fontWeight: 700, color: "#1a1a1a", marginBottom: "0.5rem" }}>Store Not Found</h3>
        <p style={{ color: "#6b7280", maxWidth: 400, textAlign: "center", marginBottom: "0.5rem" }}>
          {error || "This store doesn't exist or hasn't been set up yet."}
        </p>
        <p style={{ color: "#9ca3af", fontSize: "0.9rem", maxWidth: 400, textAlign: "center" }}>
          If you just registered, try logging out and back in. If the database was recently reset, you may need to re-register.
        </p>
        <div style={{ display: "flex", gap: "1rem", marginTop: "1.5rem" }}>
          <Link to="/" style={{ color: "#6366f1", textDecoration: "none", fontWeight: 600 }}>← Back to Zomieks</Link>
          <Link to="/login" style={{ color: "#fff", background: "#6366f1", padding: "0.5rem 1.25rem", borderRadius: 8, textDecoration: "none", fontWeight: 600 }}>Log In</Link>
        </div>
      </div>
    );
  }

  /* ---- Resolve theme & settings ---- */
  const theme: StoreTheme = store.theme || {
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
  };

  // Ensure all new fields have defaults even if API returns partial data
  const menuStyle = theme.menuStyle || "default";
  const footerStyle = theme.footerStyle || "classic";
  const footerTagline = theme.footerTagline || "";
  const cardStyle = theme.cardStyle || "rounded";
  const cardShadow = theme.cardShadow || "medium";
  const bannerOverlay = theme.bannerOverlay || 0;

  const settings = normalizeSettings(store.settings);

  const gradientBg = theme.gradientEnabled
    ? `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor})`
    : theme.primaryColor;

  const heroBg = settings.banner.imageUrl
    ? `url(${settings.banner.imageUrl}) center/cover`
    : gradientBg;

  const patternBg = BG_PATTERNS[theme.backgroundPattern] || "";
  const patternSize = theme.backgroundPattern === "dots" ? "12px 12px" : theme.backgroundPattern === "grid" ? "20px 20px" : undefined;

  return (
    <div
      style={{
        fontFamily: theme.fontFamily,
        minHeight: "100vh",
        background: "#ffffff",
        color: "#1a1a1a",
        backgroundImage: patternBg || undefined,
        backgroundSize: patternSize,
      }}
    >
      {/* ---- Nav ---- */}
      <nav
        style={{
          background: menuStyle === 'transparent' ? 'rgba(0,0,0,0.2)' : menuStyle === 'minimal' ? 'transparent' : (settings.footer.layoutBgColor || theme.primaryColor),
          backdropFilter: menuStyle === 'transparent' ? 'blur(12px)' : undefined,
          padding: menuStyle === 'centered' ? '1rem 2.5rem 0.5rem' : '1rem 2.5rem',
          display: "flex",
          flexDirection: menuStyle === 'centered' ? 'column' : 'row',
          alignItems: "center",
          justifyContent: menuStyle === 'centered' ? 'center' : 'space-between',
          gap: menuStyle === 'centered' ? '0.5rem' : undefined,
          position: "sticky",
          top: 0,
          zIndex: 50,
          boxShadow: menuStyle === 'minimal' ? 'none' : '0 4px 12px rgba(0,0,0,0.05)',
          borderBottom: menuStyle === 'minimal' ? '1px solid rgba(0,0,0,0.1)' : undefined,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          {theme.logoUrl ? (
            <img src={theme.logoUrl} alt="Logo" style={{ height: 40, borderRadius: 6, objectFit: "contain", background: "rgba(255,255,255,0.9)", padding: "2px" }} />
          ) : (
            <span style={{ color: menuStyle === 'minimal' ? '#1a1a1a' : (settings.footer.layoutTextColor || "#fff"), fontWeight: 800, fontSize: "1.5rem", letterSpacing: "-0.5px" }}>{store.storeName}</span>
          )}
        </div>
        <div style={{ display: "flex", gap: "2rem", alignItems: "center" }}>
          {settings.menu.links.map((link, i) => (
            <span
              key={i}
              style={{ color: menuStyle === 'minimal' ? '#374151' : (settings.footer.layoutTextColor || "rgba(255,255,255,0.9)"), fontSize: "1rem", fontWeight: 500, cursor: "pointer", transition: "opacity 0.2s" }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.85")}
              onClick={() => {
                const lower = link.toLowerCase();
                if (lower === "home") window.scrollTo({ top: 0, behavior: "smooth" });
                else if (lower === "products") document.getElementById("products-section")?.scrollIntoView({ behavior: "smooth" });
                else if (lower.includes("track")) navigate("/track-order");
              }}
            >
              {link}
            </span>
          ))}
        </div>
      </nav>

      {/* ---- Hero ---- */}
      <div
        style={{
          background: heroBg,
          padding: "6rem 2rem",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          minHeight: 360,
          textAlign: "center",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {bannerOverlay > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${bannerOverlay})`, zIndex: 0 }} />}
        <div style={{ position: 'relative', zIndex: 1 }}>
        <h1 style={{ color: "#fff", textShadow: "0 4px 12px rgba(0,0,0,0.15)", fontSize: "3.5rem", margin: 0, fontWeight: 800, lineHeight: 1.1 }}>
          {settings.banner.heading || "Welcome!"}
        </h1>
        {theme.heroSubtitle && (
          <p style={{ color: "rgba(255,255,255,0.9)", fontSize: "1.25rem", marginTop: "1.25rem", maxWidth: 600, fontWeight: 400, marginLeft: "auto", marginRight: "auto" }}>
            {theme.heroSubtitle}
          </p>
        )}
        {theme.heroCtaText && (
          <button
            type="button"
            style={{
              marginTop: "2rem",
              background: "#fff",
              border: "none",
              boxShadow: "0 8px 24px rgba(0,0,0,0.15)",
              color: theme.primaryColor,
              padding: "0.75rem 2.5rem",
              borderRadius: 30,
              fontWeight: 700,
              fontSize: "1.1rem",
              cursor: "pointer",
              transition: "transform 0.2s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.transform = "scale(1.05)")}
            onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
            onClick={() => document.getElementById("products-section")?.scrollIntoView({ behavior: "smooth" })}
          >
            {theme.heroCtaText}
          </button>
        )}
        </div>
      </div>

      {/* ---- Products ---- */}
      <div id="products-section" style={{ background: "#f8f9fa", padding: "4rem 2rem" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <h2 style={{ textAlign: "center", marginBottom: "2.5rem", color: "#1a1a1a", fontSize: "2.5rem", fontWeight: 800 }}>
            {theme.productsTitle || "Featured Collection"}
          </h2>

          {store.products.length === 0 ? (
            <div style={{ textAlign: "center", padding: "4rem 2rem" }}>
              <div style={{ fontSize: "4rem", marginBottom: "1rem" }}>🛒</div>
              <h3 style={{ fontSize: "1.25rem", fontWeight: 700, color: "#1a1a1a" }}>No products yet</h3>
              <p style={{ color: "#6b7280" }}>Check back soon for new designs!</p>
            </div>
          ) : (
            <div
              style={{
                display: settings.products.layout === "list" ? "flex" : "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                flexDirection: "column",
                gap: "2rem",
              }}
            >
            {store.products.map((p) => (
              <article
                key={p.id}
                style={{
                  background: cardStyle === "minimal" ? "transparent" : "#fff",
                  borderRadius: getCardRadius(cardStyle),
                  overflow: "hidden",
                  boxShadow: cardStyle === "minimal" ? "none" : getCardShadowCSS(cardShadow),
                  border: cardStyle === "minimal" ? "1px solid rgba(0,0,0,0.1)" : "1px solid rgba(0,0,0,0.05)",
                  transition: "transform 0.2s, box-shadow 0.2s",
                  cursor: "pointer",
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.transform = "translateY(-4px)";
                  (e.currentTarget as HTMLElement).style.boxShadow = "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.transform = "";
                  (e.currentTarget as HTMLElement).style.boxShadow = "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)";
                }}
                onClick={() => {
                  // B6: Navigate to PDP instead of checkout
                  navigate(`/store/${storeSlug}/product/${p.id}`);
                }}
              >
                <div style={{ width: "100%", aspectRatio: "1", background: "linear-gradient(135deg, #f1f5f9 0%, #e9ecef 100%)", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
                  {/* B8: Render t-shirt mockup instead of flat design image */}
                  {p.designImageUrl ? (
                    <MockupPreview
                      designImageUrl={p.designImageUrl}
                      tshirtColor={p.previewColor || p.tshirtColor || "#1A1A1A"}
                      width={280}
                    />
                  ) : (
                    <span style={{ fontSize: "4rem" }}>👕</span>
                  )}
                  <div style={{ position: "absolute", top: "12px", right: "12px", background: "rgba(255,255,255,0.9)", backdropFilter: "blur(4px)", padding: "4px 8px", borderRadius: "20px", fontSize: "0.75rem", fontWeight: 600, color: theme.primaryColor }}>
                    Shop Now
                  </div>
                </div>
                <div style={{ padding: "1.25rem" }}>
                  <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "#1a1a1a", marginBottom: "0.25rem" }}>{p.name}</div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "1rem" }}>
                    <div style={{ color: theme.primaryColor, fontWeight: 800, fontSize: "1.25rem" }}>R{p.salePrice.toFixed(2)}</div>
                    <button
                      type="button"
                      style={{
                        background: theme.primaryColor,
                        color: "#fff",
                        border: "none",
                        borderRadius: "50%",
                        width: "36px",
                        height: "36px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 600,
                        cursor: "pointer",
                        fontSize: "1.2rem",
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
            ))}
          </div>
        )}
        </div>
      </div>

      {/* ---- Track Order ---- */}
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "4rem 2rem" }}>
        <div
          style={{
            background: theme.gradientEnabled ? `linear-gradient(135deg, ${theme.primaryColor}15, ${theme.secondaryColor}15)` : `${theme.primaryColor}15`,
            border: `1px solid ${theme.primaryColor}30`,
            borderRadius: 24,
            padding: "2.5rem",
            textAlign: "center",
          }}
        >
          <h3 style={{ fontSize: "1.5rem", marginBottom: "1rem", color: "#1a1a1a", fontWeight: 800 }}>📦 Track Your Order</h3>
          <p style={{ color: "#6b7280", marginBottom: "1.5rem" }}>Check the status of your recent purchases.</p>
          <Link
            to="/track-order"
            style={{
              display: "inline-block",
              padding: "0.75rem 2rem",
              background: theme.primaryColor,
              borderRadius: 30,
              color: "#fff",
              fontWeight: 600,
              fontSize: "1rem",
              textDecoration: "none",
              boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
            }}
          >
            Track Order →
          </Link>
        </div>
      </div>

      {/* ---- Footer ---- */}
      <footer
        style={{
          background: settings.footer.layoutBgColor,
          color: settings.footer.layoutTextColor,
          padding: "4rem 2rem",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "2rem",
        }}
      >
        {footerStyle === "minimal" ? (
          /* Minimal footer */
          <div style={{ width: "100%", maxWidth: "1200px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
            <div style={{ fontSize: "0.9rem", opacity: 0.7 }}>&copy; {new Date().getFullYear()} {store.storeName}</div>
            <div style={{ display: "flex", gap: "2rem", fontSize: "0.9rem" }}>
              {settings.menu.links.map((l, i) => (
                <span key={i} style={{ cursor: "pointer", opacity: 0.8 }} onClick={() => {
                  const lower = l.toLowerCase();
                  if (lower === "home") window.scrollTo({ top: 0, behavior: "smooth" });
                  else if (lower === "products") document.getElementById("products-section")?.scrollIntoView({ behavior: "smooth" });
                  else if (lower.includes("track")) navigate("/track-order");
                }}>{l}</span>
              ))}
            </div>
            {settings.footer.socialLinks.length > 0 && (
              <div style={{ display: "flex", gap: "1rem" }}>
                {settings.footer.socialLinks.map((s, i) => (
                  <a key={i} href={s.startsWith("http") ? s : `https://${s}`} target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "none", fontSize: "1.25rem", opacity: 0.7 }}>{socialIcon(s)}</a>
                ))}
              </div>
            )}
            <div style={{ fontSize: "0.85rem", opacity: 0.6 }}>Powered by <a href="/" style={{ color: "inherit", textDecoration: "none", fontWeight: 700 }}>Zomieks</a></div>
          </div>
        ) : footerStyle === "centered" ? (
          /* Centered footer */
          <div style={{ textAlign: "center", width: "100%", maxWidth: "600px" }}>
            <div style={{ fontSize: "1.75rem", fontWeight: 800, marginBottom: "0.75rem" }}>{store.storeName}</div>
            {footerTagline && <p style={{ fontSize: "1rem", opacity: 0.8, marginBottom: "1.5rem", lineHeight: 1.6 }}>{footerTagline}</p>}
            <div style={{ display: "flex", gap: "2rem", justifyContent: "center", marginBottom: "1.5rem", fontSize: "0.95rem" }}>
              {settings.menu.links.map((l, i) => (
                <span key={i} style={{ cursor: "pointer", opacity: 0.8 }} onClick={() => {
                  const lower = l.toLowerCase();
                  if (lower === "home") window.scrollTo({ top: 0, behavior: "smooth" });
                  else if (lower === "products") document.getElementById("products-section")?.scrollIntoView({ behavior: "smooth" });
                  else if (lower.includes("track")) navigate("/track-order");
                }}>{l}</span>
              ))}
            </div>
            {settings.footer.socialLinks.length > 0 && (
              <div style={{ display: "flex", gap: "1rem", justifyContent: "center", marginBottom: "1.5rem" }}>
                {settings.footer.socialLinks.map((s, i) => (
                  <a key={i} href={s.startsWith("http") ? s : `https://${s}`} target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "none", fontSize: "1.25rem", opacity: 0.8 }}>{socialIcon(s)}</a>
                ))}
              </div>
            )}
            <div style={{ borderTop: "1px solid currentColor", opacity: 0.3, marginBottom: "1rem" }} />
            <div style={{ fontSize: "0.85rem", opacity: 0.6 }}>
              &copy; {new Date().getFullYear()} {store.storeName}. Powered by{" "}
              <a href="/" style={{ color: "inherit", textDecoration: "none", fontWeight: 700 }}>Zomieks</a>
            </div>
          </div>
        ) : (
          /* Classic / Columns footer */
          <>
            <div style={{ display: "flex", gap: "4rem", flexWrap: "wrap", justifyContent: "space-between", width: "100%", maxWidth: "1200px" }}>
              <div style={{ flex: 1, minWidth: "250px" }}>
                <div style={{ fontSize: "1.75rem", fontWeight: 800, color: settings.footer.layoutTextColor, marginBottom: "1rem" }}>{store.storeName}</div>
                <p style={{ fontSize: "1rem", lineHeight: 1.6, maxWidth: "350px", opacity: 0.8 }}>{footerTagline || "Quality custom apparel designed with passion."}</p>
                {settings.footer.socialLinks.length > 0 && (
                  <div style={{ display: "flex", gap: "1rem", alignItems: "center", marginTop: "1.5rem" }}>
                    {settings.footer.socialLinks.map((s, i) => (
                      <a key={i} href={s.startsWith("http") ? s : `https://${s}`} target="_blank" rel="noopener noreferrer" style={{ color: settings.footer.layoutTextColor, textDecoration: "none", fontSize: "1.25rem", opacity: 0.8, transition: "opacity 0.2s" }} title={s} onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")} onMouseLeave={(e) => (e.currentTarget.style.opacity = "0.8")}>
                        {socialIcon(s)}
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", gap: "4rem", flexWrap: "wrap" }}>
                <div>
                  <h4 style={{ color: settings.footer.layoutTextColor, marginBottom: "1.25rem", fontWeight: 600, fontSize: "1.1rem" }}>Shop</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.95rem", opacity: 0.8 }}>
                    {settings.menu.links.map((l, i) => (
                      <span key={i} style={{ cursor: "pointer" }} onClick={() => {
                        const lower = l.toLowerCase();
                        if (lower === "home") window.scrollTo({ top: 0, behavior: "smooth" });
                        else if (lower === "products") document.getElementById("products-section")?.scrollIntoView({ behavior: "smooth" });
                        else if (lower.includes("track")) navigate("/track-order");
                      }}>{l}</span>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 style={{ color: settings.footer.layoutTextColor, marginBottom: "1.25rem", fontWeight: 600, fontSize: "1.1rem" }}>Support</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.95rem", opacity: 0.8 }}>
                    <Link to="/track-order" style={{ color: "inherit", textDecoration: "none" }}>Track Order</Link>
                    <Link to="/policies/privacy" style={{ color: "inherit", textDecoration: "none" }}>Privacy Policy</Link>
                    <Link to="/policies/terms" style={{ color: "inherit", textDecoration: "none" }}>Terms</Link>
                    <Link to="/policies/refund" style={{ color: "inherit", textDecoration: "none" }}>Refund Policy</Link>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ width: "100%", maxWidth: "1200px", borderTop: "1px solid currentColor", opacity: 0.8, paddingTop: "2rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
              <div style={{ fontSize: "0.9rem", opacity: 0.7 }}>
                &copy; {new Date().getFullYear()} {store.storeName}. All rights reserved.
              </div>
              <div style={{ fontSize: "0.85rem", opacity: 0.6, fontWeight: 500 }}>
                Powered by{" "}
                <a href="/" style={{ color: "inherit", textDecoration: "none", fontWeight: 700, opacity: 1 }}>Zomieks</a>
              </div>
            </div>
          </>
        )}
      </footer>
    </div>
  );
}
