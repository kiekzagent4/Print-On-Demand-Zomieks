/* ------------------------------------------------------------------ *
 *  F26: MarketplacePage — browse and purchase community designs        *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useCallback } from "react";

const BRAND_COLOR = "#7b2cbf";

type MarketplaceDesign = {
  id: string;
  title: string;
  description: string;
  category: string;
  price: number;
  previewUrl: string;
  sellerName: string;
  downloads: number;
  licenseType: "free" | "paid";
};

const CATEGORIES = ["All", "Typography", "Graphic", "Vintage", "Sports", "Streetwear", "Minimalist"];

export default function MarketplacePage() {
  const [designs, setDesigns] = useState<MarketplaceDesign[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");

  useEffect(() => {
    // Placeholder — would fetch from /api/marketplace/designs
    setLoading(false);
    setDesigns([]);
  }, []);

  const filtered = designs.filter((d) => {
    if (category !== "All" && d.category !== category) return false;
    if (search) {
      const q = search.toLowerCase();
      return d.title.toLowerCase().includes(q) || d.description.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px" }}>
      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: "1.8rem", fontWeight: 800, color: "#1e293b", margin: "0 0 8px" }}>
          Design Marketplace
        </h1>
        <p style={{ fontSize: "0.95rem", color: "#64748b", margin: 0 }}>
          Browse community designs and use them for your products
        </p>
      </div>

      {/* Search & Filter */}
      <div style={{ display: "flex", gap: 12, marginBottom: 24, flexWrap: "wrap" }}>
        <input
          type="text"
          placeholder="Search designs..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            flex: 1, minWidth: 200, padding: "10px 16px", fontSize: "0.9rem",
            border: "1px solid rgba(0,0,0,0.1)", borderRadius: 12,
            outline: "none", background: "#fff",
          }}
        />
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              style={{
                padding: "8px 16px", borderRadius: 10,
                border: "1px solid rgba(0,0,0,0.06)",
                background: category === cat ? BRAND_COLOR : "#fff",
                color: category === cat ? "#fff" : "#64748b",
                cursor: "pointer", fontSize: "0.8rem", fontWeight: 600,
                transition: "all 0.15s ease",
              }}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div style={{ textAlign: "center", padding: 60, color: "#94a3b8" }}>Loading designs...</div>
      ) : filtered.length === 0 ? (
        <div style={{
          textAlign: "center", padding: 60,
          background: "rgba(0,0,0,0.02)", borderRadius: 20,
          border: "1px dashed rgba(0,0,0,0.08)",
        }}>
          <div style={{ fontSize: "2rem", marginBottom: 12 }}>🎨</div>
          <h3 style={{ fontSize: "1.1rem", fontWeight: 600, color: "#475569", margin: "0 0 8px" }}>
            No designs yet
          </h3>
          <p style={{ fontSize: "0.85rem", color: "#94a3b8", margin: 0 }}>
            Be the first to list your designs on the marketplace!
          </p>
        </div>
      ) : (
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
          gap: 20,
        }}>
          {filtered.map((design) => (
            <div
              key={design.id}
              style={{
                borderRadius: 16, overflow: "hidden",
                border: "1px solid rgba(0,0,0,0.06)",
                background: "#fff",
                boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                transition: "all 0.2s ease",
                cursor: "pointer",
              }}
            >
              <div style={{ width: "100%", aspectRatio: "4/5", background: "#f8fafc" }}>
                {design.previewUrl ? (
                  <img src={design.previewUrl} alt={design.title}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "#cbd5e1" }}>
                    No Preview
                  </div>
                )}
              </div>
              <div style={{ padding: "12px 14px" }}>
                <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#1e293b" }}>{design.title}</div>
                <div style={{ fontSize: "0.72rem", color: "#94a3b8", marginTop: 2 }}>{design.description}</div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                  <span style={{ fontSize: "0.9rem", fontWeight: 700, color: design.licenseType === "free" ? "#16a34a" : BRAND_COLOR }}>
                    {design.licenseType === "free" ? "Free" : `R${design.price.toFixed(2)}`}
                  </span>
                  <span style={{ fontSize: "0.6rem", color: "#94a3b8" }}>
                    {design.downloads} uses · by {design.sellerName}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
