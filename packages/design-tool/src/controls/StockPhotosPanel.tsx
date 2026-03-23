import { useState, useCallback, useRef } from "react";

type PexelsPhoto = {
  id: number;
  alt: string;
  photographer: string;
  src: { small: string; medium: string; large: string };
  width: number;
  height: number;
};

type StockPhotosPanelProps = {
  apiBase: string;
  authToken: string;
  onImageSelected: (dataUrl: string) => void;
};

const BRAND_COLOR = "#7b2cbf";

export function StockPhotosPanel({ apiBase, authToken, onImageSelected }: StockPhotosPanelProps) {
  const [query, setQuery] = useState("");
  const [photos, setPhotos] = useState<PexelsPhoto[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  const search = useCallback(async (q: string, p: number, append: boolean) => {
    if (!q.trim() || q.trim().length < 2) return;
    setLoading(true);
    setError("");
    try {
      const url = `${apiBase}/seller/stock-photos/search?q=${encodeURIComponent(q.trim())}&page=${p}&per_page=20`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${authToken}` } });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: "Search failed" }));
        setError((data as { error?: string }).error || "Search failed");
        return;
      }
      const data = (await res.json()) as { photos: PexelsPhoto[]; hasMore: boolean };
      setPhotos((prev) => (append ? [...prev, ...data.photos] : data.photos));
      setHasMore(data.hasMore);
      setPage(p);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [apiBase, authToken]);

  const handleQueryChange = useCallback((val: string) => {
    setQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (val.trim().length >= 2) {
        setPhotos([]);
        search(val, 1, false);
      }
    }, 400);
  }, [search]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (query.trim().length >= 2) {
        setPhotos([]);
        search(query, 1, false);
      }
    }
  }, [query, search]);

  const handleLoadMore = useCallback(() => {
    search(query, page + 1, true);
  }, [query, page, search]);

  const handleSelectPhoto = useCallback(async (photo: PexelsPhoto) => {
    setLoadingId(photo.id);
    try {
      const res = await fetch(photo.src.large);
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          onImageSelected(reader.result);
        }
        setLoadingId(null);
      };
      reader.onerror = () => setLoadingId(null);
      reader.readAsDataURL(blob);
    } catch {
      setLoadingId(null);
    }
  }, [onImageSelected]);

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {/* Search input */}
      <div style={{ position: "relative" }}>
        <input
          type="text"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search free photos..."
          style={{
            width: "100%", padding: "9px 12px", borderRadius: 10,
            border: "1px solid rgba(0,0,0,0.08)", fontSize: "0.82rem",
            background: "#fff", boxSizing: "border-box",
          }}
        />
      </div>

      {/* Error */}
      {error && (
        <div style={{ fontSize: "0.75rem", color: "#dc2626", padding: "6px 10px", background: "rgba(220,38,38,0.06)", borderRadius: 8 }}>
          {error}
        </div>
      )}

      {/* Results grid */}
      {photos.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          {photos.map((photo) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => handleSelectPhoto(photo)}
              disabled={loadingId === photo.id}
              style={{
                position: "relative", border: "1px solid rgba(0,0,0,0.06)",
                borderRadius: 8, overflow: "hidden", cursor: loadingId === photo.id ? "wait" : "pointer",
                padding: 0, background: "#f1f5f9", transition: "all 0.15s",
                opacity: loadingId === photo.id ? 0.6 : 1,
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.06)"; }}
            >
              <img
                src={photo.src.small}
                alt={photo.alt || "Stock photo"}
                loading="lazy"
                style={{
                  width: "100%",
                  aspectRatio: `${photo.width}/${photo.height}`,
                  objectFit: "cover",
                  display: "block",
                  maxHeight: 140,
                }}
              />
              {loadingId === photo.id && (
                <div style={{
                  position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
                  background: "rgba(255,255,255,0.7)",
                }}>
                  <div style={{ width: 20, height: 20, border: "2px solid #e5e7eb", borderTopColor: BRAND_COLOR, borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
                </div>
              )}
              <div style={{
                padding: "3px 6px", fontSize: "0.58rem", color: "#94a3b8",
                whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              }}>
                {photo.photographer}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Loading */}
      {loading && photos.length === 0 && (
        <div style={{ display: "flex", justifyContent: "center", padding: 20 }}>
          <div style={{ width: 24, height: 24, border: "2px solid #e5e7eb", borderTopColor: BRAND_COLOR, borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
        </div>
      )}

      {/* Empty state */}
      {!loading && photos.length === 0 && query.length >= 2 && (
        <div style={{ textAlign: "center", padding: 20, color: "#94a3b8", fontSize: "0.78rem" }}>
          No photos found. Try a different search.
        </div>
      )}

      {/* Initial state */}
      {photos.length === 0 && query.length < 2 && !loading && (
        <div style={{ textAlign: "center", padding: "20px 10px", color: "#94a3b8", fontSize: "0.78rem", lineHeight: 1.5 }}>
          Search millions of free photos from Pexels. Click a photo to place it on your design.
        </div>
      )}

      {/* Load more */}
      {hasMore && !loading && photos.length > 0 && (
        <button
          type="button"
          onClick={handleLoadMore}
          style={{
            padding: "8px 14px", borderRadius: 8, border: "none",
            background: "rgba(0,0,0,0.04)", color: "#475569",
            fontWeight: 600, fontSize: "0.78rem", cursor: "pointer",
          }}
        >
          Load More
        </button>
      )}

      {loading && photos.length > 0 && (
        <div style={{ display: "flex", justifyContent: "center", padding: 10 }}>
          <div style={{ width: 20, height: 20, border: "2px solid #e5e7eb", borderTopColor: BRAND_COLOR, borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
        </div>
      )}

      {/* Pexels attribution */}
      <div style={{ fontSize: "0.6rem", color: "#cbd5e1", textAlign: "center", padding: "4px 0" }}>
        Photos provided by Pexels
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
