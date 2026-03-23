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
      setMessage(`Payment successful! Your design is being added to your Products. Order: ${ref || ""}`);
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
      <div className="page-header">
        <h1 className="page-header__title">Design Hub</h1>
        <p className="page-header__subtitle">
          Browse and purchase ready-made designs from other creators to sell in your store.
        </p>
      </div>

      {message && (
        <div style={{
          padding: "var(--space-3) var(--space-4)", marginBottom: "var(--space-4)",
          borderRadius: "var(--radius-md)", fontSize: "0.88rem", fontWeight: 500,
          background: message.includes("successful") || message.includes("added") ? "var(--color-success-light)" : "var(--color-danger-light)",
          color: message.includes("successful") || message.includes("added") ? "var(--color-success)" : "var(--color-danger)",
          display: "flex", justifyContent: "space-between", alignItems: "center",
        }}>
          <span>{message}</span>
          <button
            onClick={() => setMessage("")}
            style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.1rem", opacity: 0.6 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="card" style={{ marginBottom: "var(--space-4)" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", alignItems: "flex-end" }}>
          <div style={{ flex: "1 1 200px" }}>
            <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 500, marginBottom: 4, color: "var(--color-text-muted)" }}>Search</label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search designs..."
              style={{ width: "100%" }}
            />
          </div>
          <div style={{ flex: "0 1 180px" }}>
            <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 500, marginBottom: 4, color: "var(--color-text-muted)" }}>Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ width: "100%" }}>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div style={{ flex: "0 1 160px" }}>
            <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 500, marginBottom: 4, color: "var(--color-text-muted)" }}>Sort By</label>
            <select value={sort} onChange={(e) => setSort(e.target.value)} style={{ width: "100%" }}>
              <option value="popular">Most Popular</option>
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Design Grid */}
      {loading && designs.length === 0 ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
          <div className="spinner" />
        </div>
      ) : designs.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "var(--space-12)", color: "var(--color-text-muted)" }}>
          <div style={{ fontSize: "3rem", marginBottom: "var(--space-4)" }}>🎨</div>
          <h3>No designs found</h3>
          <p>Try adjusting your filters or check back later for new designs.</p>
        </div>
      ) : (
        <>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
            gap: "var(--space-4)",
            marginBottom: "var(--space-4)",
          }}>
            {designs.map((design) => (
              <div
                key={design.id}
                className="card"
                style={{ padding: 0, overflow: "hidden", cursor: "pointer", transition: "transform 0.15s, box-shadow 0.15s" }}
                onClick={() => navigate(`/dashboard/design-hub/${design.id}`)}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.transform = "translateY(-2px)";
                  (e.currentTarget as HTMLElement).style.boxShadow = "0 8px 24px rgba(0,0,0,0.12)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.transform = "";
                  (e.currentTarget as HTMLElement).style.boxShadow = "";
                }}
              >
                {/* Preview image */}
                <div style={{
                  height: 200,
                  background: "linear-gradient(135deg, #f8f9ff 0%, #eef1ff 100%)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}>
                  {design.previewImageUrl ? (
                    <img
                      src={design.previewImageUrl}
                      alt={design.name}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    <span style={{ fontSize: "3rem", opacity: 0.3 }}>🎨</span>
                  )}
                </div>

                {/* Info */}
                <div style={{ padding: "var(--space-3)" }}>
                  <h3 style={{ fontSize: "0.95rem", fontWeight: 600, margin: "0 0 var(--space-1)" }}>
                    {design.name}
                  </h3>
                  {design.description && (
                    <p style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", margin: "0 0 var(--space-2)", lineHeight: 1.4 }}>
                      {design.description.slice(0, 80)}{design.description.length > 80 ? "..." : ""}
                    </p>
                  )}

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-2)" }}>
                    <span style={{
                      display: "inline-block",
                      padding: "2px 8px",
                      borderRadius: "999px",
                      background: "var(--color-primary-light)",
                      color: "var(--color-primary)",
                      fontSize: "0.72rem",
                      fontWeight: 600,
                      textTransform: "capitalize",
                    }}>
                      {design.category}
                    </span>
                    <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                      {design.salesCount} sold
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "1.1rem" }}>
                        {design.price === 0 ? "Free" : `R${(design.price / 100).toFixed(2)}`}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)" }}>
                        by {design.sellerName}
                      </div>
                    </div>
                    <span
                      className="btn"
                      style={{ fontSize: "0.8rem", padding: "var(--space-1) var(--space-3)" }}
                    >
                      View
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {hasMore && (
            <div style={{ textAlign: "center", marginBottom: "var(--space-4)" }}>
              <button
                className="btn btn--secondary"
                onClick={() => fetchDesigns(nextCursor, true)}
                disabled={loading}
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
