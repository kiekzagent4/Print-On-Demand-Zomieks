import { useState, useEffect, useCallback } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";

type Design = {
  id: string;
  name: string;
  description: string;
  category: string;
  previewImageUrl: string | null;
  price: number;
  status: string;
  salesCount: number;
  viewCount: number;
  totalRevenue: number;
  tags: string;
  sellerId: string;
  sellerName: string;
  createdAt: string;
};

export function AdminDesignHubPage() {
  const { user } = useAuth();
  const [designs, setDesigns] = useState<Design[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const headers = useCallback(() => getAuthHeaders(user), [user]);
  const jsonHeaders = useCallback(
    () => ({ ...getAuthHeaders(user), "Content-Type": "application/json" }),
    [user],
  );

  const fetchDesigns = useCallback(
    async (cursor?: string | null) => {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search) params.set("q", search);
      if (cursor) params.set("cursor", cursor);
      params.set("limit", "50");

      const res = await fetch(`${API}/admin/design-marketplace?${params.toString()}`, {
        headers: headers(),
      });
      if (!res.ok) return { designs: [], nextCursor: null };
      return res.json() as Promise<{ designs: Design[]; nextCursor: string | null }>;
    },
    [statusFilter, search, headers],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchDesigns();
      setDesigns(data.designs);
      setNextCursor(data.nextCursor);
    } catch {
      setDesigns([]);
      setNextCursor(null);
    }
    setLoading(false);
  }, [fetchDesigns]);

  useEffect(() => {
    load();
  }, [load]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await fetchDesigns(nextCursor);
      setDesigns((prev) => [...prev, ...data.designs]);
      setNextCursor(data.nextCursor);
    } catch {
      /* ignore */
    }
    setLoadingMore(false);
  };

  const handleSearch = () => {
    setSearch(searchInput.trim());
  };

  const toggleStatus = async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === "active" ? "paused" : "active";
    await fetch(`${API}/admin/design-marketplace/${id}`, {
      method: "PUT",
      headers: jsonHeaders(),
      body: JSON.stringify({ status: newStatus }),
    });
    load();
  };

  const deleteDesign = async (id: string) => {
    await fetch(`${API}/admin/design-marketplace/${id}`, {
      method: "DELETE",
      headers: headers(),
    });
    setDeleteConfirm(null);
    load();
  };

  const activeCount = designs.filter((d) => d.status === "active").length;
  const pausedCount = designs.filter((d) => d.status === "paused").length;
  const draftCount = designs.filter((d) => d.status === "draft").length;

  const statusClass = (status: string) =>
    `badge badge--${({ active: "published", paused: "pending", draft: "draft", delisted: "cancelled" }[status]) ?? "draft"}`;

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Design Hub</h1>
        <p className="page-header__subtitle">
          Manage all marketplace designs listed by sellers.
        </p>
      </div>

      {/* Stats */}
      <div
        className="stats-grid"
        style={{
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          marginBottom: "var(--space-6)",
        }}
      >
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Total</div>
          <div className="stat-card__value">{designs.length}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Active</div>
          <div className="stat-card__value" style={{ color: "#10b981" }}>
            {activeCount}
          </div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Paused</div>
          <div className="stat-card__value" style={{ color: "#f59e0b" }}>
            {pausedCount}
          </div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Draft</div>
          <div className="stat-card__value" style={{ color: "#94a3b8" }}>
            {draftCount}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div
        style={{
          display: "flex",
          gap: "var(--space-3)",
          marginBottom: "var(--space-4)",
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        {/* Status filter */}
        <div
          style={{
            display: "flex",
            gap: "var(--space-2)",
            padding: "var(--space-2)",
            background: "rgba(255,255,255,0.3)",
            borderRadius: "var(--radius-lg)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
          }}
        >
          {["all", "active", "paused", "draft", "delisted"].map((f) => (
            <button
              key={f}
              type="button"
              className={statusFilter === f ? "btn btn-sm" : "btn-outline btn-sm"}
              onClick={() => setStatusFilter(f)}
              style={{ textTransform: "capitalize", borderRadius: "var(--radius-md)" }}
            >
              {f}
            </button>
          ))}
        </div>

        {/* Search */}
        <div style={{ display: "flex", gap: "var(--space-2)", flex: 1, minWidth: 200 }}>
          <input
            type="text"
            className="form-input"
            placeholder="Search by name..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            style={{ flex: 1, fontSize: "0.85rem" }}
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleSearch}
            style={{ borderRadius: "var(--radius-md)" }}
          >
            Search
          </button>
          {search && (
            <button
              type="button"
              className="btn-outline btn-sm"
              onClick={() => {
                setSearch("");
                setSearchInput("");
              }}
              style={{ borderRadius: "var(--radius-md)" }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
          <div className="spinner" />
        </div>
      ) : designs.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__icon">🎨</div>
          <h3 className="empty-state__title">No designs found</h3>
          <p className="empty-state__text">
            {search
              ? "No designs match your search. Try a different query."
              : "Marketplace designs from sellers will appear here."}
          </p>
        </div>
      ) : (
        <div className="card" style={{ overflow: "auto" }}>
          <div className="table-container">
            <table className="order-table">
              <thead>
                <tr>
                  <th>Preview</th>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Seller</th>
                  <th>Price</th>
                  <th>Sales</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {designs.map((d) => (
                  <tr key={d.id}>
                    <td data-label="Preview">
                      {d.previewImageUrl ? (
                        <img
                          src={d.previewImageUrl}
                          alt={d.name}
                          style={{
                            width: 48,
                            height: 48,
                            objectFit: "cover",
                            borderRadius: "var(--radius-md)",
                            border: "1px solid #e2e8f0",
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: "var(--radius-md)",
                            background: "#f1f5f9",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "1.2rem",
                            color: "#94a3b8",
                          }}
                        >
                          🎨
                        </div>
                      )}
                    </td>
                    <td data-label="Name">
                      <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>{d.name}</div>
                    </td>
                    <td data-label="Category">
                      <span
                        style={{
                          fontSize: "0.78rem",
                          textTransform: "capitalize",
                          color: "var(--color-text-muted)",
                        }}
                      >
                        {d.category}
                      </span>
                    </td>
                    <td data-label="Seller">
                      <div style={{ fontSize: "0.85rem" }}>{d.sellerName}</div>
                    </td>
                    <td data-label="Price" style={{ fontWeight: 600 }}>
                      {d.price === 0 ? "Free" : `R${(d.price / 100).toFixed(2)}`}
                    </td>
                    <td data-label="Sales" style={{ textAlign: "center" }}>
                      {d.salesCount}
                    </td>
                    <td data-label="Status">
                      <span className={statusClass(d.status)}>{d.status}</span>
                    </td>
                    <td
                      data-label="Created"
                      style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}
                    >
                      {new Date(d.createdAt).toLocaleDateString("en-ZA")}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: "var(--space-2)" }}>
                        <button
                          type="button"
                          className="btn-outline"
                          style={{
                            fontSize: "0.75rem",
                            padding: "4px 12px",
                            borderRadius: "var(--radius-md)",
                          }}
                          onClick={() => toggleStatus(d.id, d.status)}
                        >
                          {d.status === "active" ? "Pause" : "Activate"}
                        </button>
                        <button
                          type="button"
                          className="btn-outline"
                          style={{
                            fontSize: "0.75rem",
                            padding: "4px 12px",
                            borderRadius: "var(--radius-md)",
                            color: "#ef4444",
                            borderColor: "#fca5a5",
                          }}
                          onClick={() => setDeleteConfirm(d.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Load More */}
          {nextCursor && (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                padding: "var(--space-4)",
              }}
            >
              <button
                type="button"
                className="btn-outline"
                onClick={loadMore}
                disabled={loadingMore}
                style={{ fontSize: "0.85rem" }}
              >
                {loadingMore ? "Loading..." : "Load More"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "rgba(0,0,0,0.4)",
              backdropFilter: "blur(4px)",
            }}
            onClick={() => setDeleteConfirm(null)}
          />
          <div
            style={{
              position: "relative",
              background: "var(--color-bg, white)",
              borderRadius: "var(--radius-lg)",
              padding: "24px",
              maxWidth: 420,
              width: "90%",
              boxShadow: "0 16px 48px rgba(0,0,0,0.15)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 16,
              }}
            >
              <h3 style={{ margin: 0, fontSize: "1.1rem" }}>Delete Design</h3>
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  fontSize: "1.2rem",
                  color: "var(--color-text-muted)",
                }}
              >
                X
              </button>
            </div>
            <p
              style={{
                color: "var(--color-text-muted)",
                fontSize: "0.85rem",
                marginBottom: 20,
              }}
            >
              Are you sure you want to permanently delete this design? This action cannot be
              undone. Associated wishlist entries will also be removed.
            </p>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn-outline btn-sm"
                onClick={() => setDeleteConfirm(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => deleteDesign(deleteConfirm)}
                style={{ background: "#ef4444", color: "white" }}
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
