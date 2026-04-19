import { memo } from "react";
import { motion } from "framer-motion";
import { getCardRadius, getCardShadowCSS } from "./constants";
import type { PreviewProduct } from "./PreviewFrame";

export const PreviewProductCard = memo(function PreviewProductCard({
  n, i, cardStyle, cardShadow, primaryColor, realProduct,
  glass = false, hoverInvert = false, hoverZoom = false, magazineFirst = false,
}: {
  n: number; i: number; cardStyle: string; cardShadow: string; primaryColor: string;
  realProduct?: PreviewProduct;
  /** templateId feature flags — mirror the live storefront so the preview
   * actually looks like what a seller will publish. */
  glass?: boolean;
  hoverInvert?: boolean;
  hoverZoom?: boolean;
  magazineFirst?: boolean;
}) {
  const radius = getCardRadius(cardStyle);
  const shadow = getCardShadowCSS(cardShadow);
  const isNew = realProduct?.isNew ?? (i < 2);
  const productName = realProduct?.name || `Premium Product ${n}`;
  const productPrice = realProduct ? `R${realProduct.price.toFixed(2)}` : "R299.00";
  const colors = realProduct?.sellableColors?.slice(0, 3) || ["#1A1A1A", "#FFFFFF", "#C0392B"];
  const hasImage = realProduct?.imageUrl;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: i * 0.1 }}
      style={{
        background: glass
          ? "rgba(255,255,255,0.15)"
          : cardStyle === "minimal" ? "transparent" : "#fff",
        backdropFilter: glass ? "blur(12px)" : undefined,
        borderRadius: radius,
        overflow: "hidden",
        boxShadow: cardStyle === "minimal" ? "none" : shadow,
        border: glass
          ? "1px solid rgba(255,255,255,0.2)"
          : cardStyle === "minimal" ? "1px solid var(--color-border)" : "1px solid rgba(0,0,0,0.05)",
        transition: "transform 0.2s, box-shadow 0.2s, filter 0.2s",
        cursor: "pointer",
        // magazine-layout: first card spans 2 cols x 2 rows (mirrors live).
        ...(magazineFirst ? { gridColumn: "span 2", gridRow: "span 2" } : {}),
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = hoverInvert ? "scale(1.02)" : "translateY(-4px)";
        if (hoverInvert) e.currentTarget.style.filter = "invert(1)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "none";
        if (hoverInvert) e.currentTarget.style.filter = "";
      }}
    >
      <div style={{
        width: "100%", aspectRatio: "1",
        background: hasImage ? `url(${hasImage}) center/cover no-repeat` : "linear-gradient(135deg, #f1f5f9 0%, #e9ecef 100%)",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: "4rem", position: "relative",
        // hover-zoom: gentle image scale (applied via CSS var so the outer
        // card transform doesn't fight it).
        transition: "transform 0.4s ease",
      }}
        onMouseEnter={hoverZoom ? (e) => { (e.currentTarget as HTMLElement).style.transform = "scale(1.08)"; } : undefined}
        onMouseLeave={hoverZoom ? (e) => { (e.currentTarget as HTMLElement).style.transform = ""; } : undefined}
      >
        {!hasImage && (n % 2 === 0 ? "\uD83D\uDC55" : "\uD83D\uDC5A")}
        {isNew && (
          <div style={{ position: "absolute", top: "12px", left: "12px", background: "#10b981", color: "#fff", padding: "4px 10px", borderRadius: "20px", fontSize: "0.7rem", fontWeight: 700 }}>
            NEW
          </div>
        )}
        <div style={{
          position: "absolute", top: "12px", right: "12px",
          width: 28, height: 28, borderRadius: "50%",
          background: "rgba(255,255,255,0.85)", backdropFilter: "blur(4px)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: "0.85rem", color: "#9ca3af",
        }}>
          &#9825;
        </div>
        <div style={{ position: "absolute", bottom: "12px", right: "12px", background: "rgba(255,255,255,0.9)", backdropFilter: "blur(4px)", padding: "4px 8px", borderRadius: "20px", fontSize: "0.75rem", fontWeight: 600, color: primaryColor }}>
          Shop Now
        </div>
      </div>
      <div style={{ padding: "1.25rem" }}>
        <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "#1a1a1a", marginBottom: "0.25rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{productName}</div>
        <div style={{ display: "flex", gap: 4, marginTop: "0.3rem", marginBottom: "0.75rem" }}>
          {colors.map((hex) => (
            <div key={hex} style={{ width: 12, height: 12, borderRadius: "50%", background: hex, border: `1px solid ${hex === "#FFFFFF" ? "#d1d5db" : "rgba(0,0,0,0.1)"}` }} />
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontSize: "1.25rem", color: primaryColor, fontWeight: 800 }}>{productPrice}</div>
          <div style={{ background: primaryColor, color: "#fff", width: "32px", height: "32px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold" }}>+</div>
        </div>
      </div>
    </motion.div>
  );
});
