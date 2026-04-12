/* ------------------------------------------------------------------ *
 *  F27: StorefrontPreview — live preview of design in store context    *
 * ------------------------------------------------------------------ */

import { useEffect, useRef } from "react";

const BRAND_COLOR = "#7b2cbf";

type StorefrontPreviewProps = {
  /** The design mockup as a blob URL or data URL. */
  mockupUrl: string | null;
  /** Product title. */
  title: string;
  /** Sale price in ZAR. */
  price: number;
  /** T-shirt color name. */
  colorName: string;
  /** Seller store name. */
  storeName: string;
  /** Store theme color. */
  themeColor?: string;
  /** Whether to show as product card or full PDP. */
  viewMode: "card" | "pdp";
  onClose?: () => void;
};

export function StorefrontPreview({
  mockupUrl,
  title,
  price,
  colorName,
  storeName,
  themeColor = BRAND_COLOR,
  viewMode,
  onClose,
}: StorefrontPreviewProps) {
  if (viewMode === "card") {
    return (
      <div style={{
        width: 220, borderRadius: 14, overflow: "hidden",
        border: "1px solid rgba(0,0,0,0.08)", background: "#fff",
        boxShadow: "0 4px 16px rgba(0,0,0,0.06)",
      }}>
        {/* Product image */}
        <div style={{ width: "100%", aspectRatio: "1/1", background: "#f8fafc", position: "relative" }}>
          {mockupUrl ? (
            <img src={mockupUrl} alt={title} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          ) : (
            <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "#94a3b8", fontSize: "0.8rem" }}>
              Preview
            </div>
          )}
        </div>

        {/* Product info */}
        <div style={{ padding: "10px 12px" }}>
          <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#1e293b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {title || "Product Title"}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
            <span style={{ fontSize: "0.85rem", fontWeight: 700, color: themeColor }}>
              R{price.toFixed(2)}
            </span>
            <span style={{ fontSize: "0.6rem", color: "#94a3b8" }}>{colorName}</span>
          </div>
          <div style={{ fontSize: "0.6rem", color: "#94a3b8", marginTop: 4 }}>{storeName}</div>
        </div>
      </div>
    );
  }

  // PDP view
  return (
    <div style={{
      width: 400, borderRadius: 16, overflow: "hidden",
      border: "1px solid rgba(0,0,0,0.08)", background: "#fff",
      boxShadow: "0 8px 32px rgba(0,0,0,0.08)",
    }}>
      {/* Header */}
      <div style={{ padding: "12px 16px", borderBottom: "1px solid rgba(0,0,0,0.06)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: "0.72rem", fontWeight: 600, color: "#64748b" }}>
          Store Preview — {storeName}
        </span>
        {onClose && (
          <button type="button" onClick={onClose}
            style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", fontSize: "1rem" }}>
            ×
          </button>
        )}
      </div>

      {/* Product image */}
      <div style={{ width: "100%", aspectRatio: "4/5", background: "#f8fafc" }}>
        {mockupUrl ? (
          <img src={mockupUrl} alt={title} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
        ) : (
          <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "#94a3b8" }}>
            Design preview will appear here
          </div>
        )}
      </div>

      {/* Product details */}
      <div style={{ padding: "16px 20px", display: "grid", gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700, color: "#1e293b" }}>
          {title || "Product Title"}
        </h3>
        <div style={{ fontSize: "1.2rem", fontWeight: 700, color: themeColor }}>
          R{price.toFixed(2)}
        </div>

        {/* Fake size selector */}
        <div>
          <label style={{ fontSize: "0.68rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.04em" }}>Size</label>
          <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
            {["S", "M", "L", "XL"].map((s) => (
              <div key={s} style={{
                padding: "5px 12px", borderRadius: 6, border: "1px solid rgba(0,0,0,0.1)",
                fontSize: "0.72rem", fontWeight: 600, color: "#475569",
                background: s === "M" ? "rgba(0,0,0,0.05)" : "transparent",
              }}>
                {s}
              </div>
            ))}
          </div>
        </div>

        {/* Fake color selector */}
        <div>
          <label style={{ fontSize: "0.68rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.04em" }}>
            Color: {colorName}
          </label>
        </div>

        {/* Fake add to cart */}
        <button type="button" disabled
          style={{
            padding: "12px 20px", borderRadius: 10, border: "none",
            background: themeColor, color: "#fff", fontWeight: 700,
            fontSize: "0.85rem", cursor: "default", opacity: 0.8,
          }}>
          Add to Cart
        </button>

        <div style={{ fontSize: "0.68rem", color: "#94a3b8", textAlign: "center" }}>
          This is a preview — not a live product page
        </div>
      </div>
    </div>
  );
}
