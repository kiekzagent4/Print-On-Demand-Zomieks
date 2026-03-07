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

const STATUSES = ["pending", "paid", "processing", "shipped", "delivered", "cancelled"];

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

  const downloadPrintFile = async (order: AdminOrder) => {
    if (!order.design_image_url) {
      alert("No design file available for this product.");
      return;
    }
    try {
      const res = await fetch(order.design_image_url);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `print-${order.order_ref}-${(order.product_name || "design").replace(/\s+/g, "-")}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      alert("Failed to download print file.");
    }
  };

  /** Print-ready A4 download: composites buyer's color + design at 300 DPI */
  const downloadA4PrintFile = async (order: AdminOrder) => {
    if (!order.design_image_url) {
      alert("No design file available for this product.");
      return;
    }
    try {
      // A4 at 300 DPI = 2480 × 3508 px
      const A4_W = 2480;
      const A4_H = 3508;
      const canvas = document.createElement("canvas");
      canvas.width = A4_W;
      canvas.height = A4_H;
      const ctx = canvas.getContext("2d")!;

      // Fill with buyer's t-shirt color
      ctx.fillStyle = order.tshirt_color || "#FFFFFF";
      ctx.fillRect(0, 0, A4_W, A4_H);

      // Load the transparent design image
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = order.design_image_url!;
      });

      // Draw design centered on A4, maintaining aspect ratio
      // Use 80% of width for margin
      const maxW = A4_W * 0.8;
      const maxH = A4_H * 0.8;
      const imgRatio = img.naturalWidth / img.naturalHeight;
      const areaRatio = maxW / maxH;
      let drawW: number, drawH: number;
      if (imgRatio > areaRatio) {
        drawW = maxW;
        drawH = maxW / imgRatio;
      } else {
        drawH = maxH;
        drawW = maxH * imgRatio;
      }
      const dx = (A4_W - drawW) / 2;
      const dy = (A4_H - drawH) / 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);

      // Export as PNG
      canvas.toBlob((blob) => {
        if (!blob) { alert("Export failed."); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `A4-print-${order.order_ref}-${(order.product_name || "design").replace(/\s+/g, "-")}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, "image/png", 1.0);
    } catch {
      alert("Failed to generate A4 print file.");
    }
  };

  const filtered = filter === "all" ? orders : orders.filter((o) => o.status === filter);
  const totalRevenue = orders.reduce((s, o) => s + (o.subtotal || 0), 0);
  const totalFees = orders.reduce((s, o) => s + (o.platform_fee || 0), 0);

  const statusClass = (status: string) =>
    `badge badge--${({ pending: "pending", paid: "paid", processing: "published", shipped: "shipped", delivered: "delivered", cancelled: "cancelled" }[status]) ?? "draft"}`;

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
            {f}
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
                        onClick={() => downloadPrintFile(o)}
                        title="Download raw design"
                        disabled={!o.design_image_url}
                      >
                        ⬇ Raw
                      </button>
                      <button
                        type="button"
                        className="btn-sm btn-outline"
                        onClick={() => downloadA4PrintFile(o)}
                        title="Download A4 print-ready file with t-shirt color"
                        disabled={!o.design_image_url}
                        style={{ background: "var(--color-primary)", color: "#fff", border: "none" }}
                      >
                        🖨️ A4 Print
                      </button>
                      <select
                        className="btn-sm btn-outline"
                        value={o.status}
                        onChange={(e) => updateStatus(o.id, e.target.value)}
                        style={{ padding: "4px 8px", fontSize: "0.75rem", background: "transparent", color: "inherit", border: "1px solid var(--glass-border)", borderRadius: "var(--radius-sm)", cursor: "pointer" }}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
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
