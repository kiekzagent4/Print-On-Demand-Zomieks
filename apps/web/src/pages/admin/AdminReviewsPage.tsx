import { useCallback, useEffect, useState } from "react";
import { authFetch, API_BASE as API } from "../../lib/api";

/**
 * Admin moderation for product reviews (plan1.md M8).
 *
 * Lists reviews newest-first, filterable by status. Each row gets a
 * three-way switch (publish / hide / flag) backed by PATCH /admin/reviews/:id.
 * Hidden + flagged reviews disappear from the buyer-facing GET endpoint
 * (storefront.ts filters by status='published') and stop counting toward
 * the public average — moderation actually changes what shoppers see.
 */

type StatusFilter = "all" | "published" | "hidden" | "flagged";

type Review = {
  id: string;
  product_id: string;
  product_name: string | null;
  rating: number;
  comment: string | null;
  buyer_name: string | null;
  buyer_email: string | null;
  verified_purchase: number;
  photo_url: string | null;
  helpful_count: number;
  status: "published" | "hidden" | "flagged";
  created_at: string;
};

const STATUS_LABEL: Record<Review["status"], string> = {
  published: "Published",
  hidden: "Hidden",
  flagged: "Flagged",
};

const STATUS_TINT: Record<Review["status"], string> = {
  published: "#dcfce7",
  hidden: "#f1f5f9",
  flagged: "#fee2e2",
};

export function AdminReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const url = `${API}/admin/reviews?status=${encodeURIComponent(filter)}&limit=200`;
      const res = await authFetch(url, { signal });
      if (signal?.aborted) return;
      if (!res.ok) {
        setError("Failed to load reviews.");
        return;
      }
      const data = (await res.json()) as { reviews: Review[] };
      if (!signal?.aborted) setReviews(data.reviews || []);
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      setError("Network error loading reviews.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const setStatus = useCallback(async (id: string, status: Review["status"]) => {
    setBusyId(id);
    try {
      const res = await authFetch(`${API}/admin/reviews/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        // Optimistic local update so the row reflects the new state without
        // a full reload — but if the filter excludes the new state, drop
        // the row from view.
        setReviews((prev) =>
          prev
            .map((r) => (r.id === id ? { ...r, status } : r))
            .filter((r) => filter === "all" || r.status === filter),
        );
      } else {
        setError("Failed to update review.");
      }
    } catch {
      setError("Network error updating review.");
    } finally {
      setBusyId(null);
    }
  }, [filter]);

  return (
    <div style={{ padding: "var(--space-6, 24px)" }}>
      <h1 style={{ fontSize: "1.5rem", marginBottom: "0.5rem" }}>Review moderation</h1>
      <p style={{ color: "#64748b", marginBottom: "1.5rem" }}>
        Hide spam or abusive reviews. Hidden reviews don't appear on storefronts and don't affect product averages.
      </p>

      <div role="tablist" aria-label="Filter reviews" style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem" }}>
        {(["all", "published", "hidden", "flagged"] as StatusFilter[]).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            style={{
              padding: "0.5rem 1rem",
              border: filter === f ? "2px solid #7b2cbf" : "1px solid #cbd5e1",
              background: filter === f ? "rgba(123, 44, 191, 0.08)" : "#fff",
              color: filter === f ? "#7b2cbf" : "#475569",
              borderRadius: 6,
              fontWeight: 600,
              textTransform: "capitalize",
              cursor: "pointer",
            }}
          >
            {f}
          </button>
        ))}
      </div>

      {error ? (
        <div role="alert" style={{ padding: "0.75rem 1rem", background: "#fee2e2", color: "#991b1b", borderRadius: 6, marginBottom: "1rem" }}>
          {error}
        </div>
      ) : null}

      {loading ? (
        <div style={{ padding: "2rem", textAlign: "center", color: "#94a3b8" }}>Loading reviews…</div>
      ) : reviews.length === 0 ? (
        <div style={{ padding: "2rem", textAlign: "center", color: "#94a3b8" }}>No reviews to show.</div>
      ) : (
        <div style={{ display: "grid", gap: "0.75rem" }}>
          {reviews.map((r) => (
            <article key={r.id} style={{ padding: "1rem", border: "1px solid #e2e8f0", borderRadius: 8, background: "#fff" }}>
              <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", marginBottom: "0.5rem" }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{r.product_name || "(unknown product)"}</div>
                  <div style={{ fontSize: "0.85rem", color: "#64748b", marginTop: 2 }}>
                    {"★".repeat(r.rating)}<span style={{ color: "#cbd5e1" }}>{"★".repeat(5 - r.rating)}</span>
                    <span style={{ marginLeft: "0.5rem" }}>{r.buyer_name || "Anonymous"}</span>
                    {r.verified_purchase ? (
                      <span style={{ marginLeft: "0.5rem", padding: "1px 6px", background: "#dcfce7", color: "#166534", borderRadius: 4, fontSize: "0.7rem", fontWeight: 600 }}>verified</span>
                    ) : null}
                  </div>
                </div>
                <span style={{ padding: "2px 8px", borderRadius: 4, background: STATUS_TINT[r.status], fontSize: "0.75rem", fontWeight: 600 }}>
                  {STATUS_LABEL[r.status]}
                </span>
              </header>

              {r.comment ? (
                <p style={{ margin: "0.5rem 0", color: "#1e293b", whiteSpace: "pre-wrap" }}>{r.comment}</p>
              ) : (
                <p style={{ margin: "0.5rem 0", color: "#94a3b8", fontStyle: "italic" }}>(no comment)</p>
              )}

              <footer style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.75rem", fontSize: "0.8rem", color: "#64748b" }}>
                <span>{new Date(r.created_at).toLocaleString()}</span>
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  {(["published", "hidden", "flagged"] as Review["status"][]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busyId === r.id || r.status === s}
                      onClick={() => setStatus(r.id, s)}
                      style={{
                        padding: "0.25rem 0.625rem",
                        border: r.status === s ? "1px solid #7b2cbf" : "1px solid #cbd5e1",
                        background: r.status === s ? "rgba(123, 44, 191, 0.08)" : "#fff",
                        color: r.status === s ? "#7b2cbf" : "#475569",
                        borderRadius: 4,
                        fontSize: "0.75rem",
                        textTransform: "capitalize",
                        cursor: busyId === r.id || r.status === s ? "not-allowed" : "pointer",
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </footer>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
