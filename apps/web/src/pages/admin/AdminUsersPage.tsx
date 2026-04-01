import { useState, useEffect, useCallback } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE } from "../../lib/api";

interface Seller {
  id: string;
  name: string;
  email: string;
  store_slug: string | null;
  kyc_status: string;
  role: string;
  created_at: string;
  available_amount: number;
  pending_amount: number;
  product_count: number;
  order_count: number;
  ai_credits: number;
  ai_free_credits: number;
}

export function AdminUsersPage() {
  const { user } = useAuth();
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [editingCredits, setEditingCredits] = useState<string | null>(null);
  const [creditInput, setCreditInput] = useState("");

  const fetchSellers = useCallback(async (query?: string, cursor?: string) => {
    if (!user) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      if (cursor) params.set("cursor", cursor);
      const res = await fetch(`${API_BASE}/admin/sellers?${params}`, {
        headers: getAuthHeaders(user),
      });
      if (res.ok) {
        const data = await res.json();
        setSellers(cursor ? (prev) => [...prev, ...data.sellers] : data.sellers);
        setNextCursor(data.nextCursor);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { fetchSellers(); }, [fetchSellers]);

  const handleSearch = () => {
    setSellers([]);
    fetchSellers(search);
  };

  const [creditError, setCreditError] = useState<string | null>(null);

  const handleSaveCredits = async (sellerId: string) => {
    if (!user) return;
    setCreditError(null);
    const balance = Math.max(0, Math.round(Number(creditInput) || 0));
    try {
      const res = await fetch(`${API_BASE}/admin/sellers/${sellerId}/credits`, {
        method: "PUT",
        headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
        body: JSON.stringify({ balance }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: "Failed to save credits" }));
        setCreditError(data.error || `Failed to save credits (${res.status})`);
        return;
      }
      setEditingCredits(null);
      setSellers((prev) => prev.map((s) => s.id === sellerId ? { ...s, ai_credits: balance } : s));
    } catch {
      setCreditError("Network error — could not reach the server.");
    }
  };

  const handleSuspend = async (sellerId: string, suspended: boolean) => {
    if (!user) return;
    await fetch(`${API_BASE}/admin/sellers/${sellerId}/suspend`, {
      method: "PUT",
      headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
      body: JSON.stringify({ suspended }),
    });
    fetchSellers();
  };

  const handleDelete = async (sellerId: string, email: string) => {
    if (!user) return;
    if (!window.confirm(`Permanently delete seller "${email}" and ALL their data? This cannot be undone.`)) return;
    await fetch(`${API_BASE}/admin/sellers/${sellerId}`, {
      method: "DELETE",
      headers: getAuthHeaders(user),
    });
    fetchSellers();
  };

  return (
    <>
      {creditError && (
        <div style={{ padding: "8px 16px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, color: "#dc2626", fontSize: "0.85rem", marginBottom: 12 }}>
          {creditError}
        </div>
      )}
      <div className="page-header">
        <h1 className="page-header__title">Seller Management</h1>
        <p className="page-header__subtitle">View and manage all sellers on the platform.</p>
      </div>

      {/* Search */}
      <div style={{ display: "flex", gap: "var(--space-3)", marginBottom: "var(--space-6)" }}>
        <input
          type="search"
          className="form-input"
          placeholder="Search by name, email, or store..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSearch()}
          style={{ flex: 1 }}
        />
        <button type="button" className="btn" onClick={handleSearch}>Search</button>
      </div>

      {/* Table */}
      <div className="card" style={{ overflow: "auto" }}>
        <table className="responsive-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
          <thead>
            <tr style={{ borderBottom: "2px solid var(--color-border)" }}>
              <th style={{ textAlign: "left", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Seller</th>
              <th style={{ textAlign: "left", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Store</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Products</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Orders</th>
              <th style={{ textAlign: "right", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Balance</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>AI Credits</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>KYC</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {sellers.map((s) => (
              <tr key={s.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                <td style={{ padding: "0.75rem 0.5rem" }}>
                  <div style={{ fontWeight: 600 }}>{s.name || "—"}</div>
                  <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>{s.email}</div>
                </td>
                <td style={{ padding: "0.75rem 0.5rem" }}>
                  {s.store_slug ? (
                    <a href={`/store/${s.store_slug}`} target="_blank" rel="noopener noreferrer"
                      style={{ color: "var(--color-primary)", textDecoration: "none", fontSize: "0.82rem" }}>
                      /store/{s.store_slug}
                    </a>
                  ) : "—"}
                </td>
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>{s.product_count}</td>
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>{s.order_count}</td>
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "right" }}>
                  <div style={{ fontWeight: 600 }}>R{Number(s.available_amount).toFixed(2)}</div>
                  <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                    +R{Number(s.pending_amount).toFixed(2)} pending
                  </div>
                </td>
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>
                  {editingCredits === s.id ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 4, justifyContent: "center" }}>
                      <input
                        type="number"
                        min={0}
                        value={creditInput}
                        onChange={(e) => setCreditInput(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") handleSaveCredits(s.id); if (e.key === "Escape") setEditingCredits(null); }}
                        autoFocus
                        style={{ width: 70, padding: "2px 6px", border: "1px solid var(--color-border)", borderRadius: 4, fontSize: "0.82rem", textAlign: "center" }}
                      />
                      <button type="button" className="btn-sm btn-ghost" onClick={() => handleSaveCredits(s.id)}
                        style={{ fontSize: "0.72rem", color: "#10b981", padding: "2px 4px" }}>Save</button>
                    </div>
                  ) : (
                    <button type="button" className="btn-sm btn-ghost"
                      onClick={() => { setEditingCredits(s.id); setCreditInput(String(s.ai_credits || 0)); }}
                      style={{ fontSize: "0.82rem", fontWeight: 600, cursor: "pointer" }}
                      title="Click to edit paid AI credits">
                      {(s.ai_credits || 0) + (s.ai_free_credits || 0)}
                      {(s.ai_free_credits || 0) > 0 && (
                        <span style={{ fontSize: "0.7rem", color: "var(--color-text-muted)", fontWeight: 400 }}>
                          {" "}({s.ai_free_credits} free)
                        </span>
                      )}
                    </button>
                  )}
                </td>
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>
                  <span className={`badge badge--${s.kyc_status === "verified" ? "published" : s.kyc_status === "suspended" ? "draft" : "pending"}`}>
                    {s.kyc_status}
                  </span>
                </td>
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>
                  <div style={{ display: "flex", gap: "4px", justifyContent: "center" }}>
                    {s.kyc_status === "suspended" ? (
                      <button type="button" className="btn-sm btn-ghost" onClick={() => handleSuspend(s.id, false)}
                        style={{ fontSize: "0.78rem", color: "#10b981" }}>
                        Unsuspend
                      </button>
                    ) : (
                      <button type="button" className="btn-sm btn-ghost" onClick={() => handleSuspend(s.id, true)}
                        style={{ fontSize: "0.78rem", color: "#ef4444" }}>
                        Suspend
                      </button>
                    )}
                    <button type="button" className="btn-sm btn-ghost" onClick={() => handleDelete(s.id, s.email)}
                      style={{ fontSize: "0.78rem", color: "#991b1b" }}>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {loading && <div style={{ padding: "2rem", textAlign: "center" }}><div className="spinner" /></div>}

        {!loading && sellers.length === 0 && (
          <div style={{ padding: "3rem", textAlign: "center", color: "var(--color-text-muted)" }}>
            No sellers found.
          </div>
        )}

        {nextCursor && !loading && (
          <div style={{ padding: "1rem", textAlign: "center" }}>
            <button type="button" className="btn-ghost" onClick={() => fetchSellers(search, nextCursor)}>
              Load More
            </button>
          </div>
        )}
      </div>
    </>
  );
}
