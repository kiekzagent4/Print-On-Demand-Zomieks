import { useState, useCallback, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useToast } from "../../components/Toast";
import { API_BASE as API } from "../../lib/api";

type MarketplaceItem = {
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
  { id: "", label: "All" },
  { id: "general", label: "General" },
  { id: "vintage", label: "Vintage" },
  { id: "minimalist", label: "Minimalist" },
  { id: "typography", label: "Typography" },
  { id: "graphic", label: "Graphic" },
  { id: "retro", label: "Retro" },
  { id: "sports", label: "Sports" },
  { id: "streetwear", label: "Streetwear" },
  { id: "nature", label: "Nature" },
  { id: "motivational", label: "Motivational" },
];

const SORT_OPTIONS = [
  { id: "popular", label: "Popular" },
  { id: "newest", label: "Newest" },
  { id: "price_asc", label: "Price: Low → High" },
  { id: "price_desc", label: "Price: High → Low" },
];

export function MarketplacePage() {
  const { addToast } = useToast();
  const token = localStorage.getItem("zomieks_token") || "";
  const navigate = useNavigate();

  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [sort, setSort] = useState("popular");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<MarketplaceItem | null>(null);
  const initialFetch = useRef(false);

  const fetchDesigns = useCallback(async (cursor: string | null, append: boolean) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ sort, limit: "24" });
      if (category) params.set("category", category);
      if (search.trim()) params.set("q", search.trim());
      if (cursor) params.set("cursor", cursor);

      const res = await fetch(`${API}/marketplace/designs?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items: MarketplaceItem[]; nextCursor: string | null; hasMore: boolean };
      setItems((prev) => (append ? [...prev, ...data.items] : data.items));
      setNextCursor(data.nextCursor);
      setHasMore(data.hasMore);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  }, [token, sort, category, search]);

  useEffect(() => {
    if (!initialFetch.current) {
      initialFetch.current = true;
      fetchDesigns(null, false);
    }
  }, [fetchDesigns]);

  // Refetch when filters change
  const prevKey = useRef("");
  useEffect(() => {
    const key = `${sort}:${category}:${search}`;
    if (prevKey.current && prevKey.current !== key) {
      fetchDesigns(null, false);
    }
    prevKey.current = key;
  }, [sort, category, search, fetchDesigns]);

  const handlePurchase = useCallback(async (item: MarketplaceItem) => {
    setPurchasing(item.id);
    try {
      const res = await fetch(`${API}/marketplace/designs/${item.id}/purchase`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: "{}",
      });
      const data = (await res.json()) as { product?: { id: string; name: string }; error?: string };
      if (!res.ok) {
        addToast(data.error || "Purchase failed.", "error");
      } else {
        addToast(`"${item.name}" has been added to your Products!`, "success");
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setSelectedItem(null);
      }
    } catch {
      addToast("Network error. Please try again.", "error");
    } finally {
      setPurchasing(null);
    }
  }, [token, addToast]);

  // Infinite scroll
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sentinelRef.current || !hasMore || loading) return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting && hasMore && !loading) fetchDesigns(nextCursor, true); },
      { rootMargin: "200px" },
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasMore, loading, nextCursor, fetchDesigns]);

  return (
    <>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h1 className="page-header__title">Design Hub</h1>
          <p className="page-header__subtitle">
            Browse and purchase designs from other sellers. Purchased designs appear in your Products tab.
          </p>
        </div>
        <motion.button
          type="button"
          className="btn btn-lg"
          onClick={() => navigate("/dashboard/products")}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          My Products
        </motion.button>
      </div>

      {/* Search + Sort */}
      <div style={{ display: "flex", gap: "0.75rem", marginBottom: "1rem", flexWrap: "wrap" }}>
        <input
          type="text" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search designs..."
          style={{
            flex: 1, minWidth: 200, padding: "0.6rem 1rem", borderRadius: "var(--radius-md)",
            border: "1px solid var(--color-border-light)", fontSize: "0.9rem",
          }}
        />
        <select value={sort} onChange={(e) => setSort(e.target.value)}
          style={{ padding: "0.6rem 1rem", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border-light)", fontSize: "0.85rem", background: "var(--color-surface, white)" }}>
          {SORT_OPTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>

      {/* Category tabs */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginBottom: "1.25rem" }}>
        {CATEGORIES.map((c) => (
          <button key={c.id} type="button" onClick={() => setCategory(c.id)}
            className={category === c.id ? "btn btn-sm" : "btn-ghost btn-sm"}
            style={{ fontSize: "0.82rem" }}>
            {c.label}
          </button>
        ))}
      </div>

      {/* Design grid */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(min(260px, 100%), 1fr))",
        gap: "1.25rem",
      }}>
        {items.map((item) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border-light)",
              background: "var(--color-surface, white)", overflow: "hidden",
              cursor: "pointer", transition: "box-shadow 0.2s, border-color 0.2s",
            }}
            whileHover={{ y: -4, boxShadow: "0 8px 24px rgba(0,0,0,0.08)" }}
            onClick={() => setSelectedItem(item)}
          >
            {/* Preview */}
            <div style={{ width: "100%", aspectRatio: "1", background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {item.previewImageUrl ? (
                <img
                  src={item.previewImageUrl.startsWith("http") ? item.previewImageUrl : `${API}${item.previewImageUrl}`}
                  alt={item.name} loading="lazy"
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <div style={{ fontSize: "3rem", color: "#cbd5e1" }}>👕</div>
              )}
            </div>
            {/* Info */}
            <div style={{ padding: "0.75rem 1rem" }}>
              <div style={{ fontWeight: 700, fontSize: "0.95rem", marginBottom: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {item.name}
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginBottom: 8 }}>
                by {item.sellerName} · {item.salesCount} sold
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontWeight: 800, fontSize: "1.1rem", color: "var(--color-primary)" }}>
                  {item.price > 0 ? `R${(item.price / 100).toFixed(2)}` : "Free"}
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={(e) => { e.stopPropagation(); handlePurchase(item); }}
                  disabled={purchasing === item.id}
                  style={{ fontSize: "0.8rem" }}
                >
                  {purchasing === item.id ? "..." : item.price > 0 ? `Buy R${(item.price / 100).toFixed(2)}` : "Get Free"}
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Infinite scroll sentinel */}
      <div ref={sentinelRef} style={{ height: 1 }} />

      {/* Loading */}
      {loading && (
        <div style={{ display: "flex", justifyContent: "center", padding: "2rem" }}>
          <div style={{ width: 32, height: 32, border: "3px solid #e5e7eb", borderTopColor: "var(--color-primary)", borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
        </div>
      )}

      {/* Empty state */}
      {!loading && items.length === 0 && (
        <div style={{ textAlign: "center", padding: "3rem 1rem" }}>
          <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>🎨</div>
          <h3 style={{ fontWeight: 700, marginBottom: "0.5rem" }}>No designs available yet</h3>
          <p style={{ color: "var(--color-text-muted)", maxWidth: 400, margin: "0 auto" }}>
            Be the first to sell your designs on Design Hub! Create a design and choose "Sell on Design Hub" when saving.
          </p>
        </div>
      )}

      {/* Detail modal */}
      {selectedItem && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={() => setSelectedItem(null)}>
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "relative", background: "white", borderRadius: 16, maxWidth: 520,
              width: "calc(100% - 2rem)", maxHeight: "90vh", overflowY: "auto",
              boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
            }}
          >
            {/* Preview */}
            {selectedItem.previewImageUrl && (
              <div style={{ width: "100%", aspectRatio: "1", background: "#f1f5f9", overflow: "hidden" }}>
                <img
                  src={selectedItem.previewImageUrl.startsWith("http") ? selectedItem.previewImageUrl : `${API}${selectedItem.previewImageUrl}`}
                  alt={selectedItem.name}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              </div>
            )}
            {/* Info */}
            <div style={{ padding: "1.25rem" }}>
              <h2 style={{ margin: "0 0 0.25rem", fontSize: "1.3rem" }}>{selectedItem.name}</h2>
              <p style={{ color: "#64748b", fontSize: "0.85rem", margin: "0 0 0.75rem" }}>
                by {selectedItem.sellerName} · {selectedItem.salesCount} sold
              </p>
              {selectedItem.description && (
                <p style={{ color: "#475569", fontSize: "0.88rem", lineHeight: 1.5, margin: "0 0 1rem" }}>
                  {selectedItem.description}
                </p>
              )}
              <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                <span style={{ fontWeight: 800, fontSize: "1.3rem", color: "var(--color-primary)" }}>
                  {selectedItem.price > 0 ? `R${(selectedItem.price / 100).toFixed(2)}` : "Free"}
                </span>
                <button
                  type="button"
                  className="btn btn-lg btn-shimmer"
                  onClick={() => handlePurchase(selectedItem)}
                  disabled={purchasing === selectedItem.id}
                  style={{ flex: 1 }}
                >
                  {purchasing === selectedItem.id ? "Processing..." : selectedItem.price > 0 ? `Purchase — R${(selectedItem.price / 100).toFixed(2)}` : "Get Free Design"}
                </button>
              </div>
              <p style={{ fontSize: "0.72rem", color: "#94a3b8", margin: "0.75rem 0 0", lineHeight: 1.5 }}>
                Design will be added to your Products as a draft. You can edit, customize pricing, and publish it to your store.
              </p>
            </div>
            {/* Close */}
            <button type="button" onClick={() => setSelectedItem(null)}
              style={{ position: "absolute", top: 12, right: 12, width: 32, height: 32, borderRadius: "50%", border: "none", background: "rgba(0,0,0,0.5)", color: "#fff", fontSize: "1rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
              aria-label="Close">
              ×
            </button>
          </motion.div>
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </>
  );
}
