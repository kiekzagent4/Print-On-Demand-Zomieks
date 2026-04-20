/* ------------------------------------------------------------------ *
 *  ProductDetailPage — PDP with themed nav/footer via StorefrontShell  *
 * ------------------------------------------------------------------ */

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useNavigate, Link, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { API_BASE, resolveAssetUrl } from "../../lib/api";
import { MockupPreview } from "@zomieks/design-tool";
import { StorefrontShell } from "../../components/StorefrontShell";
import { useCart } from "../../context/CartContext";
import { SEOHead } from "../../components/SEOHead";
import { ShareButtons } from "../../components/ShareButtons";
import { OptimizedImage } from "../../components/OptimizedImage";
import { ImageZoomModal } from "../../components/ImageZoomModal";
import {
  PdpTrustRow,
  PdpWhyBuyCard,
  PdpSellerCard,
  PdpDetailsAccordion,
} from "./PdpPersuasionBlocks";
import { PdpGallery } from "./PdpGallery";

/* ---- Inline Reviews Component ----
 * PDP review polish (plan1.md M6): large summary header, per-review
 * verified-purchase badge, photo thumbs (click-to-zoom), filter chips
 * (All / N-stars / With photos), sort (recent / most helpful), helpful-vote
 * thumbs-up backed by /products/:productId/reviews/:reviewId/helpful with
 * optimistic local increment + KV-side dedupe per (review, IP).
 *
 * Free-form submission form is preserved so casual buyers without a
 * magic-link can still drop a review (verified badge stays off in that
 * case). The token-driven /review/:token page is the canonical path for
 * verified reviews.
 */
type ReviewRow = {
  id: string;
  rating: number;
  comment: string | null;
  buyer_name: string | null;
  created_at: string;
  verified_purchase?: number;
  photo_url?: string | null;
  helpful_count?: number;
};

type ReviewFilter = "all" | "5" | "4" | "3" | "2" | "1" | "photos";
type ReviewSort = "recent" | "helpful";

function ProductReviews({ productId }: { productId: string }) {
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [avg, setAvg] = useState(0);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [sort, setSort] = useState<ReviewSort>("recent");
  const [showForm, setShowForm] = useState(false);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formRating, setFormRating] = useState(5);
  const [formComment, setFormComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [helpfulVoted, setHelpfulVoted] = useState<Record<string, boolean>>({});
  const [zoomedPhoto, setZoomedPhoto] = useState<string | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const r = await fetch(`${API_BASE}/products/${productId}/reviews`, { signal });
    if (signal?.aborted) return;
    if (!r.ok) return;
    const data = await r.json();
    if (signal?.aborted) return;
    setReviews(data.reviews || []);
    setAvg(data.averageRating || 0);
    setTotal(data.totalReviews || 0);
  }, [productId]);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal).catch(() => { /* aborted or network */ });
    return () => controller.abort();
  }, [refresh]);

  const handleSubmit = async () => {
    if (!formRating || !formName.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/products/${productId}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: formRating, comment: formComment, buyerName: formName, buyerEmail: formEmail }),
      });
      if (res.ok) {
        setSubmitted(true);
        setShowForm(false);
        await refresh();
      }
    } catch { /* ignore */ }
    setSubmitting(false);
  };

  const handleHelpful = useCallback(async (reviewId: string) => {
    if (helpfulVoted[reviewId]) return;
    // Optimistic: bump the count immediately and disable the button so
    // double-clicks don't re-send. Server-side KV dedupe is the source
    // of truth — a duplicate submit returns alreadyVoted: true and we
    // just leave the local state as-is.
    setHelpfulVoted((p) => ({ ...p, [reviewId]: true }));
    setReviews((prev) => prev.map((r) => r.id === reviewId ? { ...r, helpful_count: (r.helpful_count || 0) + 1 } : r));
    try {
      await fetch(`${API_BASE}/products/${productId}/reviews/${reviewId}/helpful`, { method: "POST" });
    } catch { /* network error — keep the optimistic state */ }
  }, [helpfulVoted, productId]);

  const stars = (n: number) => { const r = Math.max(0, Math.min(5, Math.round(n) || 0)); return "★".repeat(r) + "☆".repeat(5 - r); };

  // Filter + sort the loaded reviews. Both happen client-side because the
  // payload is already capped at 50 by the API; server-side filtering would
  // multiply DB calls without saving meaningful bandwidth.
  const visibleReviews = (() => {
    let result = reviews;
    if (filter === "photos") {
      result = result.filter((r) => !!r.photo_url);
    } else if (filter !== "all") {
      const target = parseInt(filter, 10);
      result = result.filter((r) => r.rating === target);
    }
    if (sort === "helpful") {
      result = [...result].sort((a, b) => (b.helpful_count || 0) - (a.helpful_count || 0));
    }
    return result;
  })();

  // Per-rating histogram for the summary card. 5★ at top so the visual
  // matches how shoppers read it.
  const histogram = [5, 4, 3, 2, 1].map((n) => ({
    rating: n,
    count: reviews.filter((r) => r.rating === n).length,
  }));

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}
      style={{ marginTop: "3rem", paddingTop: "2rem", borderTop: "1px solid #e5e7eb" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: 12 }}>
        <h2 style={{ fontSize: "1.3rem", fontWeight: 800, color: "#1a1a1a", margin: 0 }}>Customer Reviews</h2>
        {!showForm && !submitted && (
          <button type="button" onClick={() => setShowForm(true)}
            style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: "0.82rem", fontWeight: 600 }}>
            Write a Review
          </button>
        )}
      </div>

      {/* ReviewSummary — large average + per-rating histogram */}
      {total > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "2rem", padding: "1.5rem", background: "#fafafa", border: "1px solid #f3f4f6", borderRadius: 12, marginBottom: "1.5rem", alignItems: "center" }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "3rem", fontWeight: 800, color: "#1a1a1a", lineHeight: 1 }}>{avg.toFixed(1)}</div>
            <div style={{ color: "#f59e0b", fontSize: "1.1rem", marginTop: 4 }}>{stars(avg)}</div>
            <div style={{ fontSize: "0.78rem", color: "#6b7280", marginTop: 2 }}>{total} {total === 1 ? "review" : "reviews"}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
            {histogram.map((h) => {
              const pct = total > 0 ? (h.count / total) * 100 : 0;
              return (
                <div key={h.rating} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.78rem", color: "#4b5563" }}>
                  <span style={{ width: 24 }}>{h.rating}★</span>
                  <div style={{ flex: 1, height: 8, background: "#e5e7eb", borderRadius: 4, overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${pct}%`, background: "#fbbf24", transition: "width 0.3s ease" }} />
                  </div>
                  <span style={{ width: 24, textAlign: "right" }}>{h.count}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter + sort row — only meaningful with reviews loaded */}
      {total > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: "1rem" }}>
          {(["all", "5", "4", "3", "2", "1", "photos"] as ReviewFilter[]).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              style={{
                padding: "6px 12px",
                borderRadius: 999,
                border: filter === f ? "2px solid #7b2cbf" : "1px solid #d1d5db",
                background: filter === f ? "rgba(123,44,191,0.08)" : "#fff",
                color: filter === f ? "#7b2cbf" : "#475569",
                fontSize: "0.78rem",
                fontWeight: 600,
                cursor: "pointer",
              }}>
              {f === "all" ? "All" : f === "photos" ? "📷 With photos" : `${f}★`}
            </button>
          ))}
          <span style={{ flex: 1 }} />
          <label style={{ fontSize: "0.78rem", color: "#6b7280", display: "inline-flex", alignItems: "center", gap: 6 }}>
            Sort:
            <select value={sort} onChange={(e) => setSort(e.target.value as ReviewSort)}
              style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid #d1d5db", background: "#fff", fontSize: "0.78rem" }}>
              <option value="recent">Most recent</option>
              <option value="helpful">Most helpful</option>
            </select>
          </label>
        </div>
      )}

      {/* Free-form submission form (kept for sellers who haven't been emailed) */}
      {showForm && (
        <div style={{ background: "#f9fafb", borderRadius: 12, padding: 20, marginBottom: 20, border: "1px solid #e5e7eb" }}>
          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "flex", gap: 4 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" onClick={() => setFormRating(n)}
                  aria-label={`${n} star${n === 1 ? "" : "s"}`}
                  style={{ fontSize: "1.5rem", background: "none", border: "none", cursor: "pointer", color: n <= formRating ? "#f59e0b" : "#d1d5db" }}>
                  ★
                </button>
              ))}
            </div>
            <input type="text" placeholder="Your name" value={formName} onChange={(e) => setFormName(e.target.value)} maxLength={100}
              style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: "0.85rem" }} />
            <input type="email" placeholder="Email (optional)" value={formEmail} onChange={(e) => setFormEmail(e.target.value)}
              style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: "0.85rem" }} />
            <textarea placeholder="Your review..." value={formComment} onChange={(e) => setFormComment(e.target.value)} rows={3} maxLength={2000}
              style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: "0.85rem", resize: "vertical" }} />
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={handleSubmit} disabled={submitting || !formName.trim()}
                style={{ padding: "8px 20px", borderRadius: 8, border: "none", background: "#6366f1", color: "#fff", fontWeight: 600, fontSize: "0.85rem", cursor: "pointer" }}>
                {submitting ? "Submitting..." : "Submit Review"}
              </button>
              <button type="button" onClick={() => setShowForm(false)}
                style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer", fontSize: "0.82rem" }}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {submitted && <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, padding: "10px 16px", marginBottom: 16, fontSize: "0.85rem", color: "#065f46" }}>Thank you for your review!</div>}

      {/* Review list */}
      {visibleReviews.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {visibleReviews.map((r) => (
            <div key={r.id} style={{ padding: "14px 16px", borderRadius: 10, background: "#f9fafb", border: "1px solid #f3f4f6" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4, gap: 8, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 600, fontSize: "0.88rem" }}>{r.buyer_name || "Anonymous"}</span>
                  <span style={{ color: "#f59e0b", fontSize: "0.82rem" }}>{stars(r.rating)}</span>
                  {r.verified_purchase ? (
                    <span title="Verified purchase — this buyer ordered through Zomieks"
                      style={{ padding: "2px 8px", background: "#dcfce7", color: "#166534", borderRadius: 4, fontSize: "0.68rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.3 }}>
                      ✓ Verified
                    </span>
                  ) : null}
                </div>
                <span style={{ fontSize: "0.72rem", color: "#9ca3af" }}>{new Date(r.created_at).toLocaleDateString("en-ZA")}</span>
              </div>
              {r.comment && <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: "#4b5563", lineHeight: 1.5 }}>{r.comment}</p>}
              {r.photo_url ? (
                <button type="button" onClick={() => setZoomedPhoto(r.photo_url!)}
                  aria-label="View attached photo full-size"
                  style={{ marginTop: 10, padding: 0, background: "none", border: "none", cursor: "zoom-in" }}>
                  <img src={r.photo_url} alt="Buyer photo" width={96} height={96}
                    style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 8, border: "1px solid #e5e7eb" }}
                    loading="lazy" decoding="async" />
                </button>
              ) : null}
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
                <button type="button" onClick={() => handleHelpful(r.id)} disabled={!!helpfulVoted[r.id]}
                  aria-label={helpfulVoted[r.id] ? "You marked this review as helpful" : "Mark this review as helpful"}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 999,
                    border: "1px solid #e5e7eb",
                    background: helpfulVoted[r.id] ? "#dcfce7" : "#fff",
                    color: helpfulVoted[r.id] ? "#166534" : "#475569",
                    fontSize: "0.72rem",
                    fontWeight: 600,
                    cursor: helpfulVoted[r.id] ? "default" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}>
                  <span aria-hidden>👍</span>
                  Helpful{r.helpful_count ? ` (${r.helpful_count})` : ""}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : reviews.length > 0 ? (
        <p style={{ color: "#9ca3af", fontSize: "0.88rem", textAlign: "center", padding: "2rem 0" }}>No reviews match this filter.</p>
      ) : !submitted && (
        <p style={{ color: "#9ca3af", fontSize: "0.88rem", textAlign: "center", padding: "2rem 0" }}>No reviews yet. Be the first to review this product!</p>
      )}

      {zoomedPhoto && (
        <ImageZoomModal src={zoomedPhoto} alt="Buyer photo" onClose={() => setZoomedPhoto(null)} />
      )}
    </motion.div>
  );
}
import type { ShellTheme, ShellSettings } from "../../components/StorefrontShell";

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
  /** 400×400 preset storefront-card variant. Not used on the PDP directly
   *  but carried here so related/recent tiles can pass it into OptimizedImage. */
  mockupCardUrlFront?: string | null;
  /** 800×960 preset PDP-hero variant. Preferred over mockupImageUrlFront on
   *  the hero + as fallback for og:image when ogImageUrl is missing. */
  mockupHeroUrlFront?: string | null;
  /** 1200×630 branded OG share card. Preferred for og:image, Twitter card,
   *  WhatsApp preview, and JSON-LD image array when present. */
  ogImageUrl?: string | null;
  thumbhash?: string | null;
  tshirtColor: string;
  sellableColors: string[];
  previewColor: string;
  orderCount?: number;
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
  const announcement = raw.announcement?.enabled
    ? { enabled: true, text: raw.announcement.text || "", link: raw.announcement.link || "" }
    : undefined;

  return {
    menu: { title: menuTitle, links: menuLinks },
    footer: { trackOrderEnabled: true, socialLinks: [], layoutBgColor, layoutTextColor },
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

/* TRUST_BADGES removed — the three-line text row was replaced by the
 * richer <PdpTrustRow /> component in PdpPersuasionBlocks.tsx which
 * uses tiled icons + titles + descriptions. See that file for copy. */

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
  const { addItem, isOpen: cartOpen } = useCart();

  const [store, setStore] = useState<StoreData | null>(null);
  const [product, setProduct] = useState<StoreProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recentlyViewed, setRecentlyViewed] = useState<StoreProduct[]>([]);
  const [selectedColor, setSelectedColor] = useState<string>("#1A1A1A");
  const [selectedSize, setSelectedSize] = useState<string>("M");
  const [viewSide, setViewSide] = useState<"front" | "back">("front");
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  /* detailsExpanded removed — PdpDetailsAccordion manages its own open
     state internally (one section open at a time). */
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const addToCartButtonRef = useRef<HTMLButtonElement | null>(null);
  const [showStickyBar, setShowStickyBar] = useState(false);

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
          // Track recently viewed
          try {
            const key = "zomieks_recently_viewed";
            let existing: StoreProduct[] = [];
            try { existing = JSON.parse(localStorage.getItem(key) || "[]"); } catch { existing = []; }
            const filtered = existing.filter((p) => p.id !== found.id).slice(0, 7);
            localStorage.setItem(key, JSON.stringify([found, ...filtered]));
            setRecentlyViewed(filtered.slice(0, 4));
          } catch { /* ignore */ }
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

  /* Sticky mobile Buy bar: show only after main Add-to-Cart scrolls out of view */
  useEffect(() => {
    if (!product) return;
    const target = addToCartButtonRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setShowStickyBar(!entry.isIntersecting),
      { rootMargin: "0px 0px -20% 0px", threshold: 0 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [product]);

  /* Prevent context menu on the entire PDP area */
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === "IMG" || target.tagName === "CANVAS") {
      e.preventDefault();
    }
  }, []);

  /* Track recently viewed products (safe — wrapped in try/catch).
     IMPORTANT: Must be declared BEFORE any conditional return below,
     otherwise the number of hooks between renders changes and React
     throws error #310 ("Rendered more hooks than during the previous render"). */
  useEffect(() => {
    if (!product) return;
    try {
      const key = "zomieks_recently_viewed";
      const existing = JSON.parse(localStorage.getItem(key) || "[]");
      const filtered = Array.isArray(existing) ? existing.filter((p: Record<string, unknown>) => p.id !== product.id).slice(0, 9) : [];
      filtered.unshift({ id: product.id, name: product.name || "", price: product.salePrice || 0, image: product.mockupImageUrlFront || product.designImageUrl || null, storeSlug: storeSlug || "" });
      localStorage.setItem(key, JSON.stringify(filtered.slice(0, 10)));
    } catch { /* ignore localStorage errors */ }
  }, [product?.id]); // eslint-disable-line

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

  // Always use MockupPreview canvas overlay so the design renders on every color.
  // Use per-color template images as backgrounds when available.
  const colorMockupEntry = product.colorMockups
    ? (Object.entries(product.colorMockups).find(([hex]) => colorsMatch(hex, selectedColor))?.[1]
       ?? product.colorMockups["__default"]
       ?? null)
    : null;
  const currentMockupFront = resolveAssetUrl(colorMockupEntry?.front || null);
  const currentMockupBack = resolveAssetUrl(colorMockupEntry?.back || null);

  // Preferred front-mockup URL for surfaces that show the seller's uploaded
  // image directly (preload hints, cart thumbnail, etc.). Prefer the 800×960
  // preset hero — way smaller than the full 3000×3600 PNG — and fall back
  // to the full mockup for products published before 0064.
  const preferredFrontMockup = product.mockupHeroUrlFront || product.mockupImageUrlFront;

  // Social-share image priority: the dedicated 1200×630 branded OG card
  // (plan #8) wins when present; otherwise the hero variant at correct
  // social-crop aspect is next-best; otherwise the full mockup. The design
  // URL is the final fallback — truly old products that never had a mockup.
  const socialImage = product.ogImageUrl || preferredFrontMockup || product.designImageUrl;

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
        image={socialImage}
        images={[socialImage, preferredFrontMockup, product.mockupImageUrlBack, product.designImageUrl].filter((u): u is string => !!u)}
        url={typeof window !== "undefined" ? window.location.href : undefined}
        canonicalUrl={typeof window !== "undefined" ? `${window.location.origin}/store/${storeSlug}/product/${product.id}` : undefined}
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
          {/* LEFT: Gallery — hero + thumbnail strip + hover zoom + swipe.
              All the previous inline mockup chrome (HD badge, front/back
              toggle, click-to-zoom overlay) lives inside PdpGallery now.
              The parent wires zoom requests into its ImageZoomModal so
              the full-screen behaviour stays identical. */}
          <motion.div
            custom={0} initial="hidden" animate="visible" variants={fadeUp}
            style={{ margin: "0 auto", width: "100%", maxWidth: 640 }}
          >
            <PdpGallery
              designFrontUrl={product.designImageUrl}
              designBackUrl={product.designImageUrlBack}
              mockupFrontUrl={currentMockupFront}
              mockupBackUrl={currentMockupBack}
              tshirtColor={selectedColor}
              safezones={
                product.safezones
                  ? {
                      front: product.safezones.front,
                      back: product.safezones.back,
                    }
                  : null
              }
              accent={primary}
              viewSide={viewSide}
              onViewSideChange={setViewSide}
              /* HD zoom: route click-to-zoom at the seller's full 3000×3600
                 mockup instead of the 400-800px hero variant. Colour may
                 not match the currently-selected chip (the full mockup is
                 baked in the seller's original colour), but the modal is
                 explicitly for design-detail inspection — users expect
                 sharpness, not re-colour. */
              zoomFrontUrl={resolveAssetUrl(product.mockupImageUrlFront)}
              zoomBackUrl={resolveAssetUrl(product.mockupImageUrlBack)}
              onRequestZoom={setZoomImageUrl}
            />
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

            {/* Product details accordion — replaces the old single
                "Product Details" toggle. Four expandable sections
                (materials / fit / shipping / refund) so buyers can
                answer their own question without scrolling through
                everything. Lives in PdpPersuasionBlocks.tsx. */}
            <motion.div custom={3.8} initial="hidden" animate="visible" variants={fadeUp}>
              <PdpDetailsAccordion />
            </motion.div>

            {/* Social proof */}
            {(product.orderCount || 0) > 0 && (
              <motion.div custom={4.8} initial="hidden" animate="visible" variants={fadeUp}
                style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", background: "#fef3c7", borderRadius: 12, fontSize: "0.85rem", fontWeight: 600, color: "#92400e" }}>
                <span style={{ fontSize: "1rem" }}>&#9733;</span>
                {product.orderCount} {product.orderCount === 1 ? "person" : "people"} bought this
              </motion.div>
            )}

            {/* Quantity selector */}
            <motion.div custom={4.9} initial="hidden" animate="visible" variants={fadeUp}
              style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: "0.88rem", fontWeight: 600, color: "#374151" }}>Quantity:</span>
              <div style={{ display: "flex", alignItems: "center", border: "1px solid #d1d5db", borderRadius: 12, overflow: "hidden" }}>
                <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  style={{ width: 40, height: 40, border: "none", background: "#f9fafb", cursor: "pointer", fontSize: "1.1rem", fontWeight: 700, color: "#374151", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  &minus;
                </button>
                <span style={{ width: 44, textAlign: "center", fontWeight: 700, fontSize: "1rem", color: "#1a1a1a" }}>{quantity}</span>
                <button type="button" onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                  style={{ width: 40, height: 40, border: "none", background: "#f9fafb", cursor: "pointer", fontSize: "1.1rem", fontWeight: 700, color: "#374151", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  +
                </button>
              </div>
            </motion.div>

            {/* Buy Now button */}
            {/* Primary CTA — Add to Cart.
                Swapped with Buy Now per the conversion spec: cart flow
                is the lower-friction path (users can come back and
                review), so it gets the dominant gradient treatment.
                Buy Now stays as the strong secondary for users who
                know they want it now. */}
            <motion.button custom={5} initial="hidden" animate="visible" variants={fadeUp}
              whileHover={{ scale: 1.02, y: -2 }} whileTap={{ scale: 0.98 }}
              type="button"
              ref={addToCartButtonRef}
              onClick={() => {
                addItem({
                  productId: product.id,
                  productName: product.name,
                  price: product.salePrice,
                  sellerId: store.sellerId,
                  storeSlug: storeSlug || "",
                  imageUrl: currentMockupFront || product.mockupImageUrlFront || product.designImageUrl || undefined,
                  tshirtColor: selectedColor,
                  size: selectedSize,
                }, quantity);
              }}
              className="btn-shimmer"
              style={{
                background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                color: "#fff", border: "none", borderRadius: 16,
                padding: "18px 36px", fontSize: "1.1rem", fontWeight: 700,
                cursor: "pointer", boxShadow: `0 10px 28px ${primary}3d`,
                transition: "box-shadow 0.3s ease", position: "relative", overflow: "hidden",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              }}
            >
              <span aria-hidden>{"\u{1F6D2}"}</span>
              Add to Cart — R{(product.salePrice * quantity).toFixed(2)}{quantity > 1 ? ` (${quantity}x)` : ""}
            </motion.button>

            {/* Secondary CTA — Buy Now.
                Strong but visually quieter than Add to Cart (outlined,
                smaller padding). Skips the cart and jumps straight to
                checkout for users who've decided. */}
            <motion.button custom={5.5} initial="hidden" animate="visible" variants={fadeUp}
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => {
                const ckParams = new URLSearchParams({
                  productId: product.id, productName: product.name,
                  price: product.salePrice.toString(), sellerId: store.sellerId,
                  color: selectedColor, size: selectedSize, qty: quantity.toString(),
                  imageUrl: currentMockupFront || product.mockupImageUrlFront || product.designImageUrl || "",
                });
                navigate(`/checkout?${ckParams.toString()}`);
              }}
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
              Buy Now {"\u2192"}
            </motion.button>

            {/* Delivery estimate */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.82rem", color: "#6b7280", padding: "8px 0" }}>
              <span style={{ fontSize: "1rem" }}>&#128666;</span>
              <span>Estimated delivery: <strong style={{ color: "#111" }}>
                {(() => {
                  const d = new Date();
                  d.setDate(d.getDate() + 5);
                  const d2 = new Date();
                  d2.setDate(d2.getDate() + 8);
                  return `${d.toLocaleDateString("en-ZA", { day: "numeric", month: "short" })} – ${d2.toLocaleDateString("en-ZA", { day: "numeric", month: "short" })}`;
                })()}
              </strong></span>
            </div>

            {/* ---- Persuasion stack ----
                Three cards stacked directly under the CTAs so a buyer
                who scrolls past the Add to Cart button hits reassurance
                immediately, not a footer. Order matters:
                  1. Trust row — quiet the "is this site legit?" voice
                  2. Why buy   — positive reasons to say yes
                  3. Seller    — parasocial trust ("who made this?") */}
            <motion.div custom={5.8} initial="hidden" animate="visible" variants={fadeUp}>
              <PdpTrustRow />
            </motion.div>
            <motion.div custom={6} initial="hidden" animate="visible" variants={fadeUp}>
              <PdpWhyBuyCard />
            </motion.div>
            <motion.div custom={6.2} initial="hidden" animate="visible" variants={fadeUp}>
              <PdpSellerCard
                storeSlug={storeSlug || ""}
                storeName={store.storeName || storeSlug || "Independent seller"}
                /* tagline isn't a first-class field on StoreData yet;
                   check settings.tagline as a soft convention so a
                   seller who has set one sees it surfaced here. Falls
                   back to the component's default trust line. */
                tagline={
                  (typeof store.settings?.tagline === "string"
                    ? store.settings.tagline
                    : null) as string | null
                }
                accentColor={primary}
              />
            </motion.div>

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
                <button type="button" onClick={() => {
                  const email = prompt("Enter your email to save this product:");
                  if (email) {
                    fetch(`${API_BASE}/wishlist`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ buyerEmail: email, productId: product.id, storeSlug }) }).catch(() => {});
                    localStorage.setItem("zomieks_buyer_email", email);
                    alert("Saved to wishlist!");
                  }
                }} title="Save to wishlist"
                  style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.2rem", padding: 4 }}>
                  &#10084;&#65039;
                </button>
                <span style={{ fontSize: "0.85rem", color: "#9ca3af", fontWeight: 500 }}>Share:</span>
                <ShareButtons
                  url={`${API_BASE}/og/product/${encodeURIComponent(store.sellerId)}/${encodeURIComponent(product.id)}`}
                  title={product.name}
                  price={`R${product.salePrice.toFixed(2)}`}
                  description={`Check out ${product.name} at ${store.storeName}`}
                  image={product.mockupImageUrlFront || product.designImageUrl || undefined}
                />
              </div>
            </motion.div>
          </div>
        </div>

        {/* ---- Customer Reviews ---- */}
        <ProductReviews productId={product.id} />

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
                        <OptimizedImage src={rp.mockupImageUrlFront} alt={rp.name}
                          sizes="(max-width: 640px) 200px, 280px"
                          thumbhash={(rp as { thumbhash?: string | null }).thumbhash ?? null}
                          style={{ width: "100%", height: "100%", pointerEvents: "none" }} />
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

      {/* ---- Recently Viewed ---- */}
      {recentlyViewed.length > 0 && (
        <div style={{ marginTop: "2rem", paddingTop: "2rem", borderTop: "1px solid #f3f4f6" }}>
          <h3 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#1a1a1a", marginBottom: "1rem" }}>Recently Viewed</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "1rem" }}>
            {recentlyViewed.map((rp) => (
              <Link key={rp.id} to={`/store/${storeSlug}/product/${rp.id}`} style={{ textDecoration: "none" }}>
                <div style={{ background: "#f9fafb", borderRadius: 12, overflow: "hidden", transition: "transform 0.15s" }}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-2px)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; }}>
                  <div style={{ height: 140, display: "flex", alignItems: "center", justifyContent: "center", background: "#f3f4f6" }}>
                    {rp.mockupImageUrlFront ? (
                      <OptimizedImage src={rp.mockupImageUrlFront} alt={rp.name}
                        sizes="140px"
                        thumbhash={(rp as { thumbhash?: string | null }).thumbhash ?? null}
                        style={{ width: "100%", height: "100%" }} />
                    ) : <span style={{ fontSize: "2rem" }}>👕</span>}
                  </div>
                  <div style={{ padding: "0.5rem 0.75rem" }}>
                    <div style={{ fontWeight: 600, fontSize: "0.82rem", color: "#1a1a1a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{rp.name}</div>
                    <div style={{ color: primary, fontWeight: 700, fontSize: "0.88rem" }}>R{(Number(rp.salePrice) || 0).toFixed(2)}</div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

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

      {/* Mobile sticky Add to Cart — appears after main button scrolls out, hides when cart drawer opens */}
      <AnimatePresence>
        {showStickyBar && !cartOpen && (
          <motion.div
            key="pdp-sticky-cart"
            className="pdp-sticky-cart"
            initial={{ y: "110%" }}
            animate={{ y: 0 }}
            exit={{ y: "110%" }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            style={{
              position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 1100,
              background: "rgba(255,255,255,0.96)", backdropFilter: "blur(12px)",
              borderTop: "1px solid #e5e7eb",
              padding: "12px 20px",
              paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))",
              display: "none", alignItems: "center", gap: "12px",
              boxShadow: "0 -4px 16px rgba(0,0,0,0.08)",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, color: primary, fontSize: "1.1rem", fontVariantNumeric: "tabular-nums" }}>
                R{(product.salePrice * quantity).toFixed(2)}{quantity > 1 ? ` (${quantity}x)` : ""}
              </div>
              {/* Live-updating summary of the current selection so the
                  seller's choices are always visible at the moment of
                  purchase — size/color pills are far above the fold on
                  mobile. Updates the moment selectedSize/Color/quantity
                  change because the bar re-renders on every state tick. */}
              <div style={{ fontSize: "0.72rem", color: "#6b7280", display: "flex", alignItems: "center", gap: 8, marginTop: 2 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <span
                    aria-hidden
                    style={{
                      width: 10, height: 10, borderRadius: "50%",
                      background: selectedColor,
                      border: "1px solid rgba(15,23,42,0.15)",
                    }}
                  />
                  Size {selectedSize}
                </span>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", border: "1px solid #d1d5db", borderRadius: 8, overflow: "hidden" }}>
              <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                style={{ width: 32, height: 32, border: "none", background: "#f3f4f6", cursor: "pointer", fontSize: "1rem", fontWeight: 700, color: "#374151" }}>
                &minus;
              </button>
              <span style={{ width: 28, textAlign: "center", fontWeight: 700, fontSize: "0.85rem" }}>{quantity}</span>
              <button type="button" onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                aria-label="Increase quantity"
                style={{ width: 32, height: 32, border: "none", background: "#f3f4f6", cursor: "pointer", fontSize: "1rem", fontWeight: 700, color: "#374151" }}>
                +
              </button>
            </div>
            <button type="button"
              onClick={() => {
                addItem({
                  productId: product.id,
                  productName: product.name,
                  price: product.salePrice,
                  sellerId: store.sellerId,
                  storeSlug: storeSlug || "",
                  imageUrl: currentMockupFront || product.mockupImageUrlFront || product.designImageUrl || undefined,
                  tshirtColor: selectedColor,
                  size: selectedSize,
                }, quantity);
              }}
              style={{
                background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                color: "#fff", border: "none", borderRadius: 12,
                padding: "12px 24px", fontWeight: 700, fontSize: "0.9rem",
                cursor: "pointer", whiteSpace: "nowrap",
              }}>
              Add to Cart
            </button>
          </motion.div>
        )}
      </AnimatePresence>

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

      {/* Item 1: Image zoom lightbox */}
      {zoomImageUrl && (
        <ImageZoomModal
          src={zoomImageUrl}
          alt={product?.name || "Product"}
          onClose={() => setZoomImageUrl(null)}
        />
      )}
    </StorefrontShell>
  );
}
