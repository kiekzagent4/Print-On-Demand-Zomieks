import { useCallback, useEffect, useState } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";

type AdminOrder = {
  id: string;
  order_ref: string;
  buyer_email: string;
  buyer_name: string;
  product_id: string;
  product_name: string;
  design_image_url: string | null;
  design_image_url_back: string | null;
  mockup_image_url_front: string | null;
  mockup_image_url_back: string | null;
  quantity: number;
  subtotal: number;
  platform_fee: number;
  seller_amount: number;
  status: string;
  fulfillment_status: string;
  tshirt_color: string;
  created_at: string;
  seller_name: string;
  store_slug: string;
};

const STATUSES = ["pending_payment", "paid", "payment_failed", "completed", "shipped", "delivered", "cancelled", "refunded"];

export function AdminOrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  const load = useCallback(() => {
    const headers = getAuthHeaders(user);
    setLoading(true);
    fetch(`${API}/admin/orders`, { headers })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setOrders(data.orders || []))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const updateStatus = async (orderId: string, status: string) => {
    const headers = { ...getAuthHeaders(user), "Content-Type": "application/json" };
    await fetch(`${API}/admin/orders/${orderId}/status`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ status }),
    });
    load();
  };

  /** Download a file from URL with a given filename */
  const downloadFileFromUrl = async (url: string, filename: string) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      alert("Failed to download file.");
    }
  };

  /** Download HD mockup preview (no safezone overlay) */
  const downloadMockup = (order: AdminOrder, side: "front" | "back") => {
    const url = side === "front" ? order.mockup_image_url_front : order.mockup_image_url_back;
    if (!url) {
      alert(`No ${side} mockup available for this product.`);
      return;
    }
    const slug = (order.product_name || "design").replace(/\s+/g, "-");
    downloadFileFromUrl(url, `mockup-${side}-${order.order_ref}-${slug}.png`);
  };

  /** Download print-ready A4 file (safezone content only) */
  const downloadPrintFile = (order: AdminOrder, side: "front" | "back") => {
    const url = side === "front" ? order.design_image_url : order.design_image_url_back;
    if (!url) {
      alert(`No ${side} print file available for this product.`);
      return;
    }
    const slug = (order.product_name || "design").replace(/\s+/g, "-");
    downloadFileFromUrl(url, `print-A4-${side}-${order.order_ref}-${slug}.png`);
  };

  const filtered = filter === "all" ? orders : orders.filter((o) => o.status === filter);
  const totalRevenue = orders.reduce((s, o) => s + (o.subtotal || 0), 0);
  const totalFees = orders.reduce((s, o) => s + (o.platform_fee || 0), 0);

  const statusClass = (status: string) =>
    `badge badge--${({ pending_payment: "pending", paid: "paid", payment_failed: "cancelled", completed: "published", shipped: "shipped", delivered: "delivered", cancelled: "cancelled", refunded: "pending" }[status]) ?? "draft"}`;

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Orders & Print Files</h1>
        <p className="page-header__subtitle">
          Manage all platform orders. Download print-ready design files for fulfilment.
        </p>
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: -6, right: -6, fontSize: "1.3rem", opacity: 0.5, width: 40, height: 40, borderRadius: "50%", background: "rgba(99,102,241,0.1)", display: "flex", alignItems: "center", justifyContent: "center" }}>📦</div>
          <div className="stat-card__label">Total Orders</div>
          <div className="stat-card__value">{orders.length}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: -6, right: -6, fontSize: "1.3rem", opacity: 0.5, width: 40, height: 40, borderRadius: "50%", background: "rgba(139,92,246,0.1)", display: "flex", alignItems: "center", justifyContent: "center" }}>💰</div>
          <div className="stat-card__label">Revenue</div>
          <div className="stat-card__value" style={{ color: "#8b5cf6" }}>R{totalRevenue.toFixed(2)}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: -6, right: -6, fontSize: "1.3rem", opacity: 0.5, width: 40, height: 40, borderRadius: "50%", background: "rgba(6,182,212,0.1)", display: "flex", alignItems: "center", justifyContent: "center" }}>🏦</div>
          <div className="stat-card__label">Platform Fees</div>
          <div className="stat-card__value" style={{ color: "#06b6d4" }}>R{totalFees.toFixed(2)}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: -6, right: -6, fontSize: "1.3rem", opacity: 0.5, width: 40, height: 40, borderRadius: "50%", background: "rgba(245,158,11,0.1)", display: "flex", alignItems: "center", justifyContent: "center" }}>🔔</div>
          <div className="stat-card__label">Needs Fulfilment</div>
          <div className="stat-card__value" style={{ color: "#f59e0b" }}>
            {orders.filter((o) => o.status === "paid").length}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div style={{
        display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-4)", flexWrap: "wrap",
        padding: "var(--space-2)", background: "rgba(255,255,255,0.3)", borderRadius: "var(--radius-lg)",
        backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
      }}>
        {["all", ...STATUSES].map((f) => (
          <button
            key={f}
            type="button"
            className={filter === f ? "btn btn-sm" : "btn-outline btn-sm"}
            onClick={() => setFilter(f)}
            style={{ textTransform: "capitalize", borderRadius: "var(--radius-md)" }}
          >
            {f.replace(/_/g, " ")}
          </button>
        ))}
      </div>

      {/* Table */}
      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
          <div className="spinner" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__icon">📦</div>
          <h3 className="empty-state__title">No orders {filter !== "all" ? `(${filter})` : ""}</h3>
        </div>
      ) : (
        <div className="card" style={{ overflow: "auto" }}>
          <table className="order-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Seller</th>
                <th>Product</th>
                <th>Color</th>
                <th>Customer</th>
                <th>Total</th>
                <th>Fee</th>
                <th>Status</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id}>
                  <td style={{ fontWeight: 600, fontFamily: "var(--font-mono)", fontSize: "0.78rem" }}>
                    {o.order_ref}
                  </td>
                  <td style={{ fontSize: "0.85rem" }}>{o.seller_name || o.store_slug || "—"}</td>
                  <td style={{ fontSize: "0.85rem" }}>{o.product_name || "—"}</td>
                  <td>
                    <span style={{
                      display: "inline-block", width: 20, height: 20, borderRadius: 4,
                      background: o.tshirt_color || "#fff",
                      border: "1px solid #ccc", verticalAlign: "middle",
                    }} title={o.tshirt_color === "#FFFFFF" ? "White" : o.tshirt_color === "#1A1A1A" ? "Black" : o.tshirt_color} />
                  </td>
                  <td style={{ fontSize: "0.85rem" }}>{o.buyer_email}</td>
                  <td style={{ fontWeight: 600 }}>R{(o.subtotal || 0).toFixed(2)}</td>
                  <td style={{ color: "var(--color-success)", fontSize: "0.85rem" }}>
                    R{(o.platform_fee || 0).toFixed(2)}
                  </td>
                  <td>
                    <span className={statusClass(o.status)}>{o.status}</span>
                  </td>
                  <td style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                    {new Date(o.created_at).toLocaleDateString("en-ZA")}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: "var(--space-1)", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn-sm btn-outline"
                        onClick={() => downloadMockup(o, "front")}
                        title="Download HD front mockup (no safezone)"
                        disabled={!o.mockup_image_url_front}
                      >
                        🖼 Mockup F
                      </button>
                      {o.mockup_image_url_back && (
                        <button
                          type="button"
                          className="btn-sm btn-outline"
                          onClick={() => downloadMockup(o, "back")}
                          title="Download HD back mockup (no safezone)"
                        >
                          🖼 Mockup B
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-sm btn-outline"
                        onClick={() => downloadPrintFile(o, "front")}
                        title="Download front A4 print-ready file (safezone content)"
                        disabled={!o.design_image_url}
                        style={{ background: "var(--color-primary)", color: "#fff", border: "none" }}
                      >
                        🖨️ Print F
                      </button>
                      {o.design_image_url_back && (
                        <button
                          type="button"
                          className="btn-sm btn-outline"
                          onClick={() => downloadPrintFile(o, "back")}
                          title="Download back A4 print-ready file (safezone content)"
                          style={{ background: "var(--color-primary)", color: "#fff", border: "none" }}
                        >
                          🖨️ Print B
                        </button>
                      )}
                      <select
                        className="btn-sm btn-outline"
                        value={o.status}
                        onChange={(e) => updateStatus(o.id, e.target.value)}
                        style={{ padding: "4px 8px", fontSize: "0.75rem", background: "transparent", color: "inherit", border: "1px solid var(--glass-border)", borderRadius: "var(--radius-sm)", cursor: "pointer" }}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
                        ))}
                      </select>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
