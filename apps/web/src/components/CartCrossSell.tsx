/* ------------------------------------------------------------------ *
 *  CartCrossSell — "People also bought" strip inside CartDrawer        *
 *  Surfaces 3 products from the same store the buyer hasn't added yet. *
 * ------------------------------------------------------------------ */

import { useEffect, useMemo, useState } from "react";
import { API_BASE, resolveAssetUrl } from "../lib/api";
import { useCart, type CartItem } from "../context/CartContext";
import { OptimizedImage } from "./OptimizedImage";
import { pickRelated, type ScorableProduct } from "../lib/relatedProducts";

const MAX_SHOWN = 3;

interface StoreProductLite {
  id: string;
  name: string;
  salePrice: number;
  mockupImageUrlFront: string | null;
  designImageUrl: string | null;
  sellableColors?: string[];
  previewColor?: string;
  tshirtColor?: string;
  templateId?: string;
  tags?: string[];
  availableSizes?: string[];
}

interface StoreFetchResponse {
  sellerId: string;
  storeSlug: string | null;
  products: StoreProductLite[];
}

/** In-memory cache keyed by storeSlug; survives drawer open/close. */
const storeProductCache = new Map<string, StoreFetchResponse>();
const inflight = new Map<string, Promise<StoreFetchResponse | null>>();

async function fetchStore(slug: string): Promise<StoreFetchResponse | null> {
  const cached = storeProductCache.get(slug);
  if (cached) return cached;
  const pending = inflight.get(slug);
  if (pending) return pending;

  const promise = fetch(`${API_BASE}/stores/${encodeURIComponent(slug)}`)
    .then((r) => (r.ok ? r.json() as Promise<StoreFetchResponse> : null))
    .then((data) => {
      if (data) storeProductCache.set(slug, data);
      return data;
    })
    .catch(() => null)
    .finally(() => { inflight.delete(slug); });

  inflight.set(slug, promise);
  return promise;
}

interface CartCrossSellProps {
  items: CartItem[];
  storeSlug: string;
}

export function CartCrossSell({ items, storeSlug }: CartCrossSellProps) {
  const { addItem } = useCart();
  const [data, setData] = useState<StoreFetchResponse | null>(() => storeProductCache.get(storeSlug) ?? null);
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!data) {
      fetchStore(storeSlug).then((res) => {
        if (!cancelled) setData(res);
      });
    }
    return () => { cancelled = true; };
  }, [storeSlug, data]);

  const candidates = useMemo<StoreProductLite[]>(() => {
    if (!data?.products?.length || items.length === 0) return [];
    const cartIds = new Set(items.map((i) => i.productId));
    const sellerSlug = data.storeSlug || storeSlug;

    const toScorable = (p: StoreProductLite): ScorableProduct => ({
      id: p.id,
      price: p.salePrice,
      sellerSlug,
      templateId: p.templateId,
      tags: p.tags,
    });

    const refs: ScorableProduct[] = [];
    for (const item of items) {
      const match = data.products.find((p) => p.id === item.productId);
      if (match) refs.push(toScorable(match));
    }
    if (refs.length === 0) return [];

    const pool: ScorableProduct[] = data.products.map(toScorable);
    const top = pickRelated(refs, pool, cartIds, MAX_SHOWN);

    const out: StoreProductLite[] = [];
    for (const s of top) {
      const found = data.products.find((p) => p.id === s.id);
      if (found) out.push(found);
    }
    return out;
  }, [data, items, storeSlug]);

  if (candidates.length < 2) return null;

  const handleAdd = (product: StoreProductLite) => {
    if (adding) return;
    const color = product.previewColor || product.tshirtColor || product.sellableColors?.[0] || "#1A1A1A";
    const size = product.availableSizes?.includes("M") ? "M" : (product.availableSizes?.[0] ?? "M");
    const imageUrl = resolveAssetUrl(product.mockupImageUrlFront) || resolveAssetUrl(product.designImageUrl) || undefined;
    setAdding(product.id);
    addItem({
      productId: product.id,
      productName: product.name,
      price: product.salePrice,
      sellerId: data?.sellerId ?? items[0]?.sellerId ?? "",
      storeSlug,
      imageUrl,
      tshirtColor: color,
      size,
    }, 1);
    // Brief lockout so a double-tap doesn't queue duplicates
    setTimeout(() => setAdding(null), 350);
  };

  return (
    <div
      style={{
        padding: "0.85rem 1.5rem 1rem",
        borderTop: "1px solid var(--color-border-light, #f3f4f6)",
        background: "var(--color-surface, white)",
      }}
    >
      <div
        style={{
          fontSize: "0.78rem",
          fontWeight: 700,
          color: "var(--color-text-secondary, #4b5563)",
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          marginBottom: 8,
        }}
      >
        People also bought
      </div>
      <div className="cart-cross-sell-grid"
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${candidates.length}, minmax(0, 1fr))`,
          gap: 8,
        }}
      >
        {candidates.map((p) => {
          const img = resolveAssetUrl(p.mockupImageUrlFront);
          const isAdding = adding === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => handleAdd(p)}
              disabled={isAdding}
              aria-label={`Add ${p.name} to cart`}
              style={{
                background: "var(--color-surface, white)",
                border: "1px solid var(--color-border, #e5e7eb)",
                borderRadius: 10,
                padding: 0,
                cursor: isAdding ? "wait" : "pointer",
                textAlign: "left",
                overflow: "hidden",
                transition: "transform 0.15s, box-shadow 0.15s, opacity 0.15s",
                opacity: isAdding ? 0.6 : 1,
                display: "flex",
                flexDirection: "column",
              }}
              onMouseEnter={(e) => {
                if (isAdding) return;
                e.currentTarget.style.transform = "translateY(-2px)";
                e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.08)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = "";
                e.currentTarget.style.boxShadow = "";
              }}
            >
              <div style={{ aspectRatio: "1", background: "var(--color-border-light, #f3f4f6)" }}>
                {img ? (
                  <OptimizedImage src={img} alt={p.name} sizes="120px" style={{ width: "100%", height: "100%" }} />
                ) : (
                  <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.5rem" }}>
                    👕
                  </div>
                )}
              </div>
              <div style={{ padding: "6px 8px 8px" }}>
                <div
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 600,
                    color: "var(--color-text)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    lineHeight: 1.2,
                  }}
                >
                  {p.name}
                </div>
                <div
                  style={{
                    fontSize: "0.78rem",
                    fontWeight: 800,
                    color: "var(--color-primary, #7b2cbf)",
                    marginTop: 2,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 4,
                  }}
                >
                  <span>R{p.salePrice.toFixed(2)}</span>
                  <span aria-hidden="true" style={{ fontSize: "0.95rem", lineHeight: 1, color: "var(--color-primary, #7b2cbf)" }}>+</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
