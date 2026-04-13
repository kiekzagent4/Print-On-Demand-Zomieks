import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { API_BASE } from "../../lib/api";

type WishlistItem = {
  id: string;
  product_id: string;
  store_slug: string;
  name: string;
  sale_price: number;
  mockup_image_url_front: string | null;
  tshirt_color: string;
  created_at: string;
};

export function WishlistPage() {
  const [email, setEmail] = useState(() => localStorage.getItem("zomieks_buyer_email") || "");
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const fetchWishlist = async (e: string) => {
    if (!e) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/wishlist?email=${encodeURIComponent(e)}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
      }
    } catch { /* ignore */ }
    setLoading(false);
    setSubmitted(true);
  };

  const removeItem = async (id: string) => {
    await fetch(`${API_BASE}/wishlist/${id}`, { method: "DELETE" }).catch(() => {});
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  useEffect(() => {
    if (email) fetchWishlist(email);
  }, []); // eslint-disable-line

  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "2rem 1rem", minHeight: "60vh" }}>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: 8 }}>My Wishlist</h1>
      <p style={{ color: "#6b7280", fontSize: "0.88rem", marginBottom: 24 }}>
        Products you've saved for later.
      </p>

      {!submitted && (
        <div style={{ display: "flex", gap: 8, marginBottom: 24 }}>
          <input type="email" placeholder="Enter your email to view saved items"
            value={email} onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { localStorage.setItem("zomieks_buyer_email", email); fetchWishlist(email); } }}
            style={{ flex: 1, padding: "10px 14px", borderRadius: 10, border: "1px solid #d1d5db", fontSize: "0.88rem" }} />
          <button type="button" onClick={() => { localStorage.setItem("zomieks_buyer_email", email); fetchWishlist(email); }}
            style={{ padding: "10px 20px", borderRadius: 10, border: "none", background: "#6366f1", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
            View
          </button>
        </div>
      )}

      {loading && <div style={{ textAlign: "center", padding: "2rem" }}><div className="spinner" /></div>}

      {submitted && items.length === 0 && (
        <div style={{ textAlign: "center", padding: "3rem", color: "#9ca3af" }}>
          <div style={{ fontSize: "3rem", marginBottom: 12 }}>&#128150;</div>
          <p>No saved items yet. Browse stores and click the heart to save products!</p>
        </div>
      )}

      {items.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 16 }}>
          {items.map((item) => (
            <div key={item.id} style={{ background: "#fff", borderRadius: 14, overflow: "hidden", border: "1px solid #e5e7eb", boxShadow: "0 2px 8px rgba(0,0,0,0.04)" }}>
              <Link to={`/store/${item.store_slug}/product/${item.product_id}`} style={{ textDecoration: "none", color: "inherit" }}>
                <div style={{ width: "100%", aspectRatio: "1", background: "#f8fafc", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {item.mockup_image_url_front ? (
                    <img src={item.mockup_image_url_front} alt={item.name} style={{ width: "100%", height: "100%", objectFit: "contain" }} loading="lazy" />
                  ) : (
                    <span style={{ fontSize: "2rem" }}>&#128085;</span>
                  )}
                </div>
                <div style={{ padding: "10px 12px" }}>
                  <div style={{ fontWeight: 600, fontSize: "0.82rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.name}</div>
                  <div style={{ fontSize: "0.88rem", fontWeight: 700, color: "#6366f1", marginTop: 4 }}>R{Number(item.sale_price).toFixed(2)}</div>
                </div>
              </Link>
              <button type="button" onClick={() => removeItem(item.id)}
                style={{ width: "100%", padding: "8px", border: "none", borderTop: "1px solid #f3f4f6", background: "none", color: "#ef4444", fontSize: "0.75rem", cursor: "pointer" }}>
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
