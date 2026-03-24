import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { API_BASE } from "../../lib/api";

type MarketplaceDesign = {
  id: string;
  name: string;
  description: string;
  category: string;
  previewImageUrl: string | null;
  previewImageUrlBack: string | null;
  price: number;
  salesCount: number;
  sellerName: string;
  createdAt: string;
};

const CATEGORIES = [
  { value: "", label: "All Categories" },
  { value: "general", label: "General" },
  { value: "vintage", label: "Vintage" },
  { value: "minimalist", label: "Minimalist" },
  { value: "typography", label: "Typography" },
  { value: "graphic", label: "Graphic" },
  { value: "retro", label: "Retro" },
  { value: "sports", label: "Sports" },
  { value: "streetwear", label: "Streetwear" },
  { value: "nature", label: "Nature" },
  { value: "motivational", label: "Motivational" },
];

export function DesignHubPage() {
  const token = localStorage.getItem("zomieks_token");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [designs, setDesigns] = useState<MarketplaceDesign[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [sort, setSort] = useState("popular");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");

  // Handle payment callbacks from Ozow
  useEffect(() => {
    const payment = searchParams.get("payment");
    const ref = searchParams.get("ref");
    if (payment === "success") {
      setMessage(`Payment successful! Your design has been added to your Products tab. Order: ${ref || ""}`);
    } else if (payment === "cancelled") {
      setMessage("Payment was cancelled. You can try again.");
    } else if (payment === "error") {
      setMessage("Payment failed. Please try again or contact support.");
    }
  }, [searchParams]);

  const fetchDesigns = useCallback(async (cursor: string | null, append: boolean) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ sort, limit: "20" });
      if (category) params.set("category", category);
      if (search.trim()) params.set("q", search.trim());
      if (cursor) params.set("cursor", cursor);

      const res = await fetch(`${API_BASE}/marketplace/designs?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items: MarketplaceDesign[]; nextCursor: string | null; hasMore: boolean };
      setDesigns((prev) => (append ? [...prev, ...data.items] : data.items));
      setNextCursor(data.nextCursor);
      setHasMore(data.hasMore);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  }, [sort, category, search, token]);

  useEffect(() => {
    fetchDesigns(null, false);
  }, [fetchDesigns]);

  return (
    <>
      {/* ============ HERO SECTION ============ */}
      <div style={{
        background: "linear-gradient(135deg, #7c3aed 0%, #a855f7 50%, #c084fc 100%)",
        borderRadius: 20,
        padding: "48px 40px",
        marginBottom: 32,
        color: "#fff",
        position: "relative",
        overflow: "hidden",
      }}>
        {/* Background decoration */}
        <div style={{
          position: "absolute", top: -40, right: -40, width: 200, height: 200,
          borderRadius: "50%", background: "rgba(255,255,255,0.08)",
        }} />
        <div style={{
          position: "absolute", bottom: -60, left: "30%", width: 300, height: 300,
          borderRadius: "50%", background: "rgba(255,255,255,0.05)",
        }} />

        <div style={{ position: "relative", zIndex: 1, maxWidth: 650 }}>
          <div style={{ fontSize: "0.85rem", fontWeight: 600, opacity: 0.85, marginBottom: 8, letterSpacing: 1.5, textTransform: "uppercase" }}>
            Design Hub
          </div>
          <h1 style={{ fontSize: "2.4rem", fontWeight: 800, margin: "0 0 12px", lineHeight: 1.15 }}>
            Skip the Design Work.<br />Start Selling Today.
          </h1>
          <p style={{ fontSize: "1.1rem", opacity: 0.9, lineHeight: 1.6, margin: "0 0 24px", maxWidth: 520 }}>
            Browse ready-made t-shirt designs from talented creators. Buy one, and it lands straight in your <strong>Products</strong> tab as a draft — set your price, hit publish, and start making sales.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
            <button
              className="btn"
              onClick={() => navigate("/dashboard/designs")}
              style={{
                background: "#fff", color: "#7c3aed", fontWeight: 700,
                fontSize: "1rem", padding: "14px 32px", borderRadius: 12,
                border: "none", cursor: "pointer", boxShadow: "0 4px 16px rgba(0,0,0,0.15)",
              }}
            >
              Create Your Own Design
            </button>
            <span style={{ fontSize: "0.9rem", opacity: 0.8 }}>
              or browse designs below
            </span>
          </div>
        </div>

        {/* Quick info badges */}
        <div style={{
          display: "flex", flexWrap: "wrap", gap: 12, marginTop: 28,
          position: "relative", zIndex: 1,
        }}>
          {[
            ["Instant Import", "Buy and it's in your Products tab"],
            ["Set Your Price", "Add your own markup and profit"],
            ["Commercial License", "Full rights to sell on your store"],
          ].map(([title, desc]) => (
            <div key={title} style={{
              background: "rgba(255,255,255,0.15)", backdropFilter: "blur(8px)",
              borderRadius: 12, padding: "12px 18px", flex: "1 1 160px", minWidth: 160,
              border: "1px solid rgba(255,255,255,0.2)",
            }}>
              <div style={{ fontWeight: 700, fontSize: "0.88rem", marginBottom: 2 }}>{title}</div>
              <div style={{ fontSize: "0.78rem", opacity: 0.85 }}>{desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ============ SUCCESS / ERROR MESSAGE ============ */}
      {message && (
        <div style={{
          padding: "16px 20px", marginBottom: 24,
          borderRadius: 12, fontSize: "0.92rem", fontWeight: 600,
          background: message.includes("successful") || message.includes("added")
            ? "linear-gradient(135deg, #ecfdf5, #d1fae5)" : "linear-gradient(135deg, #fef2f2, #fecaca)",
          color: message.includes("successful") || message.includes("added") ? "#065f46" : "#991b1b",
          display: "flex", justifyContent: "space-between", alignItems: "center",
          border: message.includes("successful") || message.includes("added")
            ? "1px solid #a7f3d0" : "1px solid #fca5a5",
        }}>
          <span>{message}</span>
          <button
            onClick={() => setMessage("")}
            style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.2rem", opacity: 0.6, padding: 4 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* ============ HOW IT WORKS ============ */}
      <div style={{
        display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
        gap: 16, marginBottom: 32,
      }}>
        {[
          { step: "1", title: "Browse", desc: "Find a design you love from our marketplace of creators", icon: "🔍" },
          { step: "2", title: "Buy It", desc: "Free or paid — purchase securely with Ozow instant EFT", icon: "💳" },
          { step: "3", title: "It's Yours", desc: "Design lands in your Products tab as a draft, ready to go", icon: "📦" },
          { step: "4", title: "Sell & Profit", desc: "Set your own price, publish, and earn on every sale", icon: "🤑" },
        ].map((s) => (
          <div key={s.step} style={{
            background: "#fff", borderRadius: 16, padding: "24px 20px",
            border: "1px solid #e2e8f0", textAlign: "center",
            transition: "transform 0.15s, box-shadow 0.15s",
          }}
            onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-3px)"; e.currentTarget.style.boxShadow = "0 8px 24px rgba(124,58,237,0.1)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = ""; e.currentTarget.style.boxShadow = ""; }}
          >
            <div style={{ fontSize: "2rem", marginBottom: 8 }}>{s.icon}</div>
            <div style={{
              display: "inline-flex", width: 28, height: 28, borderRadius: "50%",
              background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff",
              alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: "0.8rem",
              marginBottom: 8,
            }}>{s.step}</div>
            <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "0 0 4px" }}>{s.title}</h3>
            <p style={{ fontSize: "0.82rem", color: "#64748b", margin: 0, lineHeight: 1.5 }}>{s.desc}</p>
          </div>
        ))}
      </div>

      {/* ============ FILTERS ============ */}
      <div style={{
        background: "#fff", borderRadius: 16, border: "1px solid #e2e8f0",
        padding: "20px 24px", marginBottom: 24,
        boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
      }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
          <div style={{ flex: "1 1 220px" }}>
            <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 600, marginBottom: 6, color: "#64748b" }}>Search Designs</label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. vintage, streetwear, SA heritage..."
              style={{
                width: "100%", padding: "10px 14px", borderRadius: 10,
                border: "1px solid #e2e8f0", fontSize: "0.88rem",
                transition: "border-color 0.15s",
              }}
            />
          </div>
          <div style={{ flex: "0 1 180px" }}>
            <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 600, marginBottom: 6, color: "#64748b" }}>Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)}
              style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: "1px solid #e2e8f0", fontSize: "0.88rem" }}>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div style={{ flex: "0 1 170px" }}>
            <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 600, marginBottom: 6, color: "#64748b" }}>Sort By</label>
            <select value={sort} onChange={(e) => setSort(e.target.value)}
              style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: "1px solid #e2e8f0", fontSize: "0.88rem" }}>
              <option value="popular">Most Popular</option>
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* ============ SECTION TITLE ============ */}
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: "1.4rem", fontWeight: 800, margin: "0 0 4px" }}>
          {category ? CATEGORIES.find((c) => c.value === category)?.label || "Designs" : "All Designs"}
        </h2>
        <p style={{ fontSize: "0.85rem", color: "#94a3b8", margin: 0 }}>
          {designs.length > 0 ? `${designs.length} design${designs.length !== 1 ? "s" : ""} found` : ""}
        </p>
      </div>

      {/* ============ DESIGN GRID ============ */}
      {loading && designs.length === 0 ? (
        <div style={{ display: "flex", justifyContent: "center", padding: 80 }}>
          <div className="spinner" />
        </div>
      ) : designs.length === 0 ? (
        <div style={{
          textAlign: "center", padding: "80px 24px",
          background: "#fff", borderRadius: 20, border: "1px solid #e2e8f0",
        }}>
          <div style={{ fontSize: "4rem", marginBottom: 16 }}>🎨</div>
          <h3 style={{ fontSize: "1.3rem", fontWeight: 700, margin: "0 0 8px" }}>No designs found</h3>
          <p style={{ fontSize: "0.95rem", color: "#64748b", margin: "0 0 24px" }}>
            Try adjusting your filters or check back later for fresh designs.
          </p>
          <button className="btn" onClick={() => { setSearch(""); setCategory(""); }}
            style={{ padding: "12px 28px", borderRadius: 10, fontSize: "0.9rem" }}>
            Clear Filters
          </button>
        </div>
      ) : (
        <>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
            gap: 20,
            marginBottom: 32,
          }}>
            {designs.map((design) => (
              <div
                key={design.id}
                style={{
                  background: "#fff", borderRadius: 18, overflow: "hidden",
                  border: "1px solid #e2e8f0", cursor: "pointer",
                  transition: "transform 0.2s, box-shadow 0.2s",
                }}
                onClick={() => navigate(`/dashboard/design-hub/${design.id}`)}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.transform = "translateY(-4px)";
                  (e.currentTarget as HTMLElement).style.boxShadow = "0 12px 32px rgba(124,58,237,0.12)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.transform = "";
                  (e.currentTarget as HTMLElement).style.boxShadow = "";
                }}
              >
                {/* T-shirt mockup preview */}
                <div style={{
                  height: 240,
                  background: "#edeff1",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                  position: "relative",
                }}>
                  {design.previewImageUrl ? (
                    <>
                      <img
                        src={design.previewImageUrl}
                        alt={design.name}
                        style={{ maxWidth: "90%", maxHeight: "90%", objectFit: "contain", borderRadius: 8 }}
                        loading="lazy"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                          const sibling = (e.target as HTMLImageElement).nextElementSibling as HTMLElement | null;
                          if (sibling) sibling.style.display = "flex";
                        }}
                      />
                      <div style={{
                        display: "none",
                        flexDirection: "column", alignItems: "center", justifyContent: "center",
                        height: "100%", width: "100%", color: "#94a3b8", fontSize: "0.8rem",
                        background: "linear-gradient(135deg, #f3f4f6, #e5e7eb)",
                        position: "absolute", top: 0, left: 0,
                      }}>
                        <span style={{ fontSize: "2rem", marginBottom: 8 }}>👕</span>
                        <span>Preview not available</span>
                      </div>
                    </>
                  ) : (
                    <div style={{
                      display: "flex",
                      flexDirection: "column", alignItems: "center", justifyContent: "center",
                      height: "100%", width: "100%", color: "#94a3b8", fontSize: "0.8rem",
                      background: "linear-gradient(135deg, #f3f4f6, #e5e7eb)",
                    }}>
                      <span style={{ fontSize: "2rem", marginBottom: 8 }}>👕</span>
                      <span>Preview not available</span>
                    </div>
                  )}

                  {/* Price badge overlay */}
                  <div style={{
                    position: "absolute", top: 12, right: 12,
                    background: design.price === 0 ? "#16a34a" : "linear-gradient(135deg, #7c3aed, #a855f7)",
                    color: "#fff", fontWeight: 800, fontSize: "0.85rem",
                    padding: "6px 14px", borderRadius: 20,
                    boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                  }}>
                    {design.price === 0 ? "FREE" : `R${(design.price / 100).toFixed(2)}`}
                  </div>
                </div>

                {/* Card info */}
                <div style={{ padding: "16px 18px 18px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                    <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: 0, lineHeight: 1.3, flex: 1 }}>
                      {design.name}
                    </h3>
                    <span style={{
                      display: "inline-block", padding: "3px 10px", borderRadius: 20,
                      background: "#f0e6ff", color: "#7c3aed",
                      fontSize: "0.7rem", fontWeight: 600, textTransform: "capitalize",
                      whiteSpace: "nowrap", marginLeft: 8,
                    }}>
                      {design.category}
                    </span>
                  </div>

                  {design.description && (
                    <p style={{ fontSize: "0.82rem", color: "#64748b", margin: "0 0 12px", lineHeight: 1.5 }}>
                      {design.description.slice(0, 90)}{design.description.length > 90 ? "..." : ""}
                    </p>
                  )}

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                        by <span style={{ color: "#64748b", fontWeight: 500 }}>{design.sellerName}</span>
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#cbd5e1", marginTop: 2 }}>
                        {design.salesCount} sold
                      </div>
                    </div>
                    <span style={{
                      display: "inline-flex", alignItems: "center", gap: 4,
                      padding: "8px 18px", borderRadius: 10,
                      background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                      color: "#fff", fontWeight: 700, fontSize: "0.82rem",
                      boxShadow: "0 2px 8px rgba(124,58,237,0.25)",
                    }}>
                      View
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {hasMore && (
            <div style={{ textAlign: "center", marginBottom: 32 }}>
              <button
                onClick={() => fetchDesigns(nextCursor, true)}
                disabled={loading}
                style={{
                  padding: "14px 40px", borderRadius: 12, fontSize: "0.95rem",
                  fontWeight: 700, cursor: loading ? "wait" : "pointer",
                  background: loading ? "#e2e8f0" : "#fff",
                  color: loading ? "#94a3b8" : "#7c3aed",
                  border: "2px solid #7c3aed",
                  transition: "all 0.15s",
                }}
              >
                {loading ? "Loading..." : "Load More Designs"}
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
