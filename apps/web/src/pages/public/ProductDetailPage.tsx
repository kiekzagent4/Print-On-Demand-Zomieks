/* ------------------------------------------------------------------ *
 *  ProductDetailPage — B6: Proper PDP with mockup preview             *
 *  B7: Black/White color selector for buyers                          *
 * ------------------------------------------------------------------ */

import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { API_BASE } from "../../lib/api";
import { MockupPreview } from "@zomieks/design-tool";

/* ---- Types ------------------------------------------------------- */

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
  theme: {
    primaryColor: string;
    secondaryColor: string;
    fontFamily: string;
  } | null;
  products: StoreProduct[];
};

/* ---- Color palette lookup --------------------------------------- */

const ALL_BUYER_COLORS: Record<string, { name: string; border: string }> = {
  "#FFFFFF": { name: "White", border: "#ddd" },
  "#1A1A1A": { name: "Black", border: "#1A1A1A" },
};

/* ------------------------------------------------------------------ *
 *  Component                                                          *
 * ------------------------------------------------------------------ */

export function ProductDetailPage() {
  const { storeSlug, productId } = useParams<{ storeSlug: string; productId: string }>();
  const navigate = useNavigate();

  const [store, setStore] = useState<StoreData | null>(null);
  const [product, setProduct] = useState<StoreProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // B7: Color selection
  const [selectedColor, setSelectedColor] = useState<string>("#1A1A1A");

  /* ---- Fetch store + product ------------------------------------- */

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

  /* ---- Loading / error states ------------------------------------ */

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh" }}>
        <div style={{ width: 32, height: 32, border: "3px solid #e5e7eb", borderTopColor: "#4f46e5", borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    );
  }

  if (error || !product || !store) {
    return (
      <div style={{ maxWidth: 600, margin: "3rem auto", textAlign: "center", padding: "2rem" }}>
        <h2 style={{ fontSize: "1.5rem", color: "#1a1a1a" }}>😿 {error || "Product not found"}</h2>
        <Link to={`/store/${storeSlug}`} style={{ color: "#4f46e5", textDecoration: "none" }}>
          ← Back to store
        </Link>
      </div>
    );
  }

  const theme = store.theme;
  const primary = theme?.primaryColor || "#4f46e5";
  const fontFamily = theme?.fontFamily || "Inter, system-ui, sans-serif";

  /* ---- Render ----------------------------------------------------- */

  return (
    <div
      style={{
        maxWidth: 1100,
        margin: "0 auto",
        padding: "2rem 1.5rem",
        fontFamily,
      }}
    >
      {/* Breadcrumb */}
      <div style={{ marginBottom: "1.5rem", fontSize: "0.85rem", color: "#64748b" }}>
        <Link to={`/store/${storeSlug}`} style={{ color: primary, textDecoration: "none" }}>
          {store.storeName}
        </Link>
        {" / "}
        <span style={{ color: "#1a1a1a" }}>{product.name}</span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "3rem",
          alignItems: "start",
        }}
      >
        {/* LEFT: Mockup preview */}
        <div
          style={{
            background: "linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)",
            borderRadius: 20,
            padding: "2rem",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            minHeight: 400,
          }}
        >
          <MockupPreview
            designImageUrl={product.designImageUrl}
            tshirtColor={selectedColor}
            width={380}
          />
        </div>

        {/* RIGHT: Product info */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          <h1
            style={{
              fontSize: "2rem",
              fontWeight: 800,
              color: "#1a1a1a",
              margin: 0,
              lineHeight: 1.2,
            }}
          >
            {product.name}
          </h1>

          <div
            style={{
              fontSize: "2rem",
              fontWeight: 800,
              color: primary,
            }}
          >
            R{product.salePrice.toFixed(2)}
          </div>

          {/* B7: Color selector — dynamic from seller's sellable colors */}
          <div>
            <div
              style={{
                fontSize: "0.85rem",
                fontWeight: 600,
                color: "#4b5563",
                marginBottom: "0.5rem",
              }}
            >
              Color: <strong>{ALL_BUYER_COLORS[selectedColor]?.name || "Custom"}</strong>
            </div>
            {(product.sellableColors?.length ?? 0) > 1 && (
            <div style={{ display: "flex", gap: 10 }}>
              {(product.sellableColors ?? ["#FFFFFF", "#1A1A1A"]).map((hex) => {
                const info = ALL_BUYER_COLORS[hex] || { name: hex, border: "#ccc" };
                return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setSelectedColor(hex)}
                  title={info.name}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: "50%",
                    border: selectedColor === hex
                      ? `3px solid ${primary}`
                      : `2px solid ${info.border}`,
                    background: hex,
                    cursor: "pointer",
                    outline: selectedColor === hex ? `2px solid ${primary}33` : "none",
                    outlineOffset: 2,
                    transition: "all 0.15s",
                  }}
                />
                );
              })}
            </div>
            )}
          </div>

          {/* Product details */}
          <div
            style={{
              background: "#f8fafc",
              borderRadius: 12,
              padding: "1rem 1.25rem",
              fontSize: "0.88rem",
              color: "#475569",
              lineHeight: 1.7,
            }}
          >
            <div>🚚 Free shipping on orders over R500</div>
            <div>✅ Premium quality print-on-demand</div>
            <div>📦 Made to order — ships in 3-5 business days</div>
          </div>

          {/* Buy Now button */}
          <button
            type="button"
            onClick={() => {
              const params = new URLSearchParams({
                productId: product.id,
                productName: product.name,
                price: product.salePrice.toString(),
                sellerId: store.sellerId,
                color: selectedColor,
                ...(product.designImageUrl ? { imageUrl: product.designImageUrl } : {}),
              });
              navigate(`/checkout?${params.toString()}`);
            }}
            style={{
              background: primary,
              color: "#fff",
              border: "none",
              borderRadius: 12,
              padding: "14px 32px",
              fontSize: "1.1rem",
              fontWeight: 700,
              cursor: "pointer",
              transition: "transform 0.15s, box-shadow 0.15s",
              boxShadow: `0 4px 14px ${primary}40`,
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.transform = "translateY(-2px)";
              (e.currentTarget as HTMLElement).style.boxShadow = `0 8px 20px ${primary}50`;
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.transform = "";
              (e.currentTarget as HTMLElement).style.boxShadow = `0 4px 14px ${primary}40`;
            }}
          >
            🛒 Buy Now — R{product.salePrice.toFixed(2)}
          </button>

          {/* Back to store */}
          <Link
            to={`/store/${storeSlug}`}
            style={{
              color: primary,
              textDecoration: "none",
              fontSize: "0.88rem",
              fontWeight: 500,
            }}
          >
            ← Back to store
          </Link>
        </div>
      </div>
    </div>
  );
}
