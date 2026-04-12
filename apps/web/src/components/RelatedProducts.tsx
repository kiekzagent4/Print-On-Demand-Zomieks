/* ------------------------------------------------------------------ *
 *  Item 14: Related Products on PDP                                    *
 *  Similarity scoring: same template + overlapping tags + seller bias *
 * ------------------------------------------------------------------ */

import { memo } from "react";
import { OptimizedImage } from "./OptimizedImage";

export interface RelatedProduct {
  id: string;
  name: string;
  price: number;
  mockupImageUrlFront: string | null;
  sellerSlug: string;
  templateId?: string;
  tags?: string[];
}

interface RelatedProductsProps {
  currentProduct: RelatedProduct;
  allProducts: RelatedProduct[];
  onProductClick: (product: RelatedProduct) => void;
  maxShown?: number;
}

/**
 * Score similarity between two products.
 * Higher score = more similar.
 */
function similarityScore(a: RelatedProduct, b: RelatedProduct): number {
  if (a.id === b.id) return 0;
  let score = 0;

  // Same product template (big signal)
  if (a.templateId && b.templateId && a.templateId === b.templateId) {
    score += 10;
  }

  // Same seller (moderate signal — keeps browsers on same storefront)
  if (a.sellerSlug === b.sellerSlug) {
    score += 5;
  }

  // Overlapping tags
  if (a.tags && b.tags) {
    const aTags = new Set(a.tags);
    for (const tag of b.tags) {
      if (aTags.has(tag)) score += 2;
    }
  }

  // Similar price range (within 30%)
  if (a.price > 0 && b.price > 0) {
    const ratio = Math.min(a.price, b.price) / Math.max(a.price, b.price);
    if (ratio > 0.7) score += 3;
    else if (ratio > 0.5) score += 1;
  }

  return score;
}

export const RelatedProducts = memo(function RelatedProducts({
  currentProduct, allProducts, onProductClick, maxShown = 6,
}: RelatedProductsProps) {
  const scored = allProducts
    .filter((p) => p.id !== currentProduct.id)
    .map((p) => ({ product: p, score: similarityScore(currentProduct, p) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxShown);

  if (scored.length === 0) return null;

  return (
    <div style={{ padding: "2rem 0", borderTop: "1px solid #e5e7eb" }}>
      <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "1rem", color: "#1e293b" }}>
        You May Also Like
      </h3>
      <div style={{
        display: "grid",
        gridTemplateColumns: `repeat(auto-fill, minmax(180px, 1fr))`,
        gap: "1rem",
      }}>
        {scored.map(({ product }) => (
          <button
            key={product.id}
            type="button"
            onClick={() => onProductClick(product)}
            style={{
              background: "#fff", border: "1px solid #e5e7eb",
              borderRadius: 12, padding: 0, cursor: "pointer",
              textAlign: "left", transition: "transform 0.15s, box-shadow 0.15s",
              overflow: "hidden",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = "translateY(-3px)";
              e.currentTarget.style.boxShadow = "0 6px 16px rgba(0,0,0,0.1)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            <div style={{ aspectRatio: "1", background: "#f8fafc", overflow: "hidden" }}>
              {product.mockupImageUrlFront ? (
                <OptimizedImage
                  src={product.mockupImageUrlFront}
                  alt={product.name}
                  sizes="(max-width: 640px) 180px, 220px"
                  style={{ width: "100%", height: "100%" }}
                />
              ) : (
                <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "2rem" }}>
                  👕
                </div>
              )}
            </div>
            <div style={{ padding: "0.75rem 0.9rem" }}>
              <div style={{
                fontSize: "0.88rem", fontWeight: 600, color: "#1e293b",
                overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
              }}>
                {product.name}
              </div>
              <div style={{ fontSize: "0.95rem", fontWeight: 800, color: "#7b2cbf", marginTop: "0.25rem" }}>
                R{product.price.toFixed(2)}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
});
