import { useCallback, useEffect, useState } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";

type LedgerEntry = {
  id: string;
  seller_id: string;
  seller_name: string;
  type: string;
  amount: number;
  balance_after: number;
  reference_type: string;
  reference_id: string;
  description: string;
  created_at: string;
};

const LEDGER_TYPES = ["all", "sale", "withdrawal", "withdrawal_paid", "withdrawal_reversal", "refund", "adjustment"];

export function AdminLedgerPage() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [typeFilter, setTypeFilter] = useState("all");
  const [sellerIdFilter, setSellerIdFilter] = useState("");

  const headers = useCallback(() => getAuthHeaders(user), [user]);

  const load = useCallback((cursor?: string) => {
    if (!cursor) setLoading(true);
    else setLoadingMore(true);

    const params = new URLSearchParams();
    params.set("limit", "50");
    if (cursor) params.set("cursor", cursor);
    if (typeFilter !== "all") params.set("type", typeFilter);
    if (sellerIdFilter.trim()) params.set("seller_id", sellerIdFilter.trim());

    fetch(`${API}/admin/ledger?${params.toString()}`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (cursor) {
          setEntries((prev) => [...prev, ...(data.entries || [])]);
        } else {
          setEntries(data.entries || []);
        }
        setNextCursor(data.nextCursor || null);
      })
      .catch(() => {
        if (!cursor) setEntries([]);
        setNextCursor(null);
      })
      .finally(() => {
        setLoading(false);
        setLoadingMore(false);
      });
  }, [headers, typeFilter, sellerIdFilter]);

  useEffect(() => { load(); }, [load]);

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Ledger</h1>
        <p className="page-header__subtitle">
          View all financial ledger entries across the platform.
        </p>
      </div>

      {/* Filter bar */}
      <div style={{
        display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-4)", flexWrap: "wrap",
        padding: "var(--space-2)", background: "rgba(255,255,255,0.3)", borderRadius: "var(--radius-lg)",
        backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", alignItems: "center",
      }}>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          style={{
            padding: "6px 12px", borderRadius: "var(--radius-md)", border: "1px solid var(--glass-border, #d1d5db)",
            fontSize: "0.85rem", background: "transparent", color: "inherit", cursor: "pointer",
          }}
        >
          {LEDGER_TYPES.map((t) => (
            <option key={t} value={t}>
              {t === "all" ? "All Types" : t.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={sellerIdFilter}
          onChange={(e) => setSellerIdFilter(e.target.value)}
          placeholder="Seller ID..."
          style={{
            padding: "6px 12px", borderRadius: "var(--radius-md)", border: "1px solid var(--glass-border, #d1d5db)",
            fontSize: "0.85rem", background: "transparent", color: "inherit", maxWidth: 220,
          }}
        />
      </div>

      {/* Table */}
      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
          <div className="spinner" />
        </div>
      ) : entries.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__icon">📒</div>
          <h3 className="empty-state__title">No ledger entries found</h3>
        </div>
      ) : (
        <div className="card" style={{ overflow: "auto" }}>
          <table className="order-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Seller</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Balance After</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td data-label="Date" style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                    {new Date(e.created_at).toLocaleDateString("en-ZA")}
                  </td>
                  <td data-label="Seller" style={{ fontSize: "0.85rem" }}>
                    {e.seller_name || e.seller_id || "—"}
                  </td>
                  <td data-label="Type" style={{ fontSize: "0.85rem", textTransform: "capitalize" }}>
                    {e.type.replace(/_/g, " ")}
                  </td>
                  <td data-label="Amount" style={{ fontWeight: 600, color: e.amount >= 0 ? "#16a34a" : "#ef4444" }}>
                    R {e.amount.toFixed(2)}
                  </td>
                  <td data-label="Balance After" style={{ fontWeight: 600 }}>
                    R {e.balance_after.toFixed(2)}
                  </td>
                  <td data-label="Description" style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>
                    {e.description || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Load More */}
      {nextCursor && !loading && (
        <div style={{ display: "flex", justifyContent: "center", marginTop: "var(--space-4)" }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => load(nextCursor)}
            disabled={loadingMore}
          >
            {loadingMore ? "Loading..." : "Load More"}
          </button>
        </div>
      )}
    </>
  );
}
