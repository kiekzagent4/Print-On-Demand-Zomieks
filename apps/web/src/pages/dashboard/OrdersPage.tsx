import { useEffect, useState } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";
import { SkeletonOrders } from "../../components/Skeleton";

type OrderItem = {
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
};

type Order = {
  id: string;
  reference: string;
  buyer_email: string;
  status: string;
  total: number;
  seller_amount: number;
  created_at: string;
  items: OrderItem[];
};

export function OrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    const headers = getAuthHeaders(user);
    fetch(`${API}/seller/orders`, { headers })
      .then((r) => {
        if (!r.ok) throw new Error("Orders fetch failed");
        return r.json();
      })
      .then((data) => {
        const val = Array.isArray(data) ? data : data.orders ?? [];
        setOrders(val);
      })
      .catch((err) => {
        console.error("Orders fetch error:", err);
        setOrders([]);
      })
      .finally(() => setLoading(false));
  }, [user]);

  const filtered = filter === "all" ? orders : orders.filter((o) => o.status === filter);
  const totalRevenue = orders.reduce((s, o) => s + (o.total || 0), 0);
  const totalEarnings = orders.reduce((s, o) => s + (o.seller_amount || 0), 0);

  const statusClass = (status: string) =>
    `badge badge--${({ pending: "pending", paid: "paid", shipped: "shipped", delivered: "delivered", cancelled: "cancelled" }[status]) ?? "draft"}`;

  if (loading) return <SkeletonOrders />;

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Orders</h1>
        <p className="page-header__subtitle">
          Track incoming orders from your store.
        </p>
      </div>

      {/* Stats */}
      <div className="ana-kpi-grid">
        <div className="ana-kpi" style={{ borderLeftColor: "var(--color-primary)" }}>
          <div className="ana-kpi__label">Total Orders</div>
          <div className="ana-kpi__value">{orders.length}</div>
        </div>
        <div className="ana-kpi" style={{ borderLeftColor: "var(--color-success)" }}>
          <div className="ana-kpi__label">Total Revenue</div>
          <div className="ana-kpi__value">R{totalRevenue.toFixed(2)}</div>
        </div>
        <div className="ana-kpi" style={{ borderLeftColor: "var(--color-warning)" }}>
          <div className="ana-kpi__label">Your Earnings</div>
          <div className="ana-kpi__value">R{totalEarnings.toFixed(2)}</div>
        </div>
        <div className="ana-kpi" style={{ borderLeftColor: "var(--color-danger)" }}>
          <div className="ana-kpi__label">Pending Action</div>
          <div className="ana-kpi__value">
            {orders.filter((o) => o.status === "pending" || o.status === "paid").length}
          </div>
        </div>
      </div>

      {/* Filter tabs */}
      <div style={{ display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-4)", flexWrap: "wrap" }}>
        {["all", "pending", "paid", "shipped", "delivered", "cancelled"].map((f) => (
          <button
            key={f}
            type="button"
            className={filter === f ? "btn btn-sm" : "btn-outline btn-sm"}
            onClick={() => setFilter(f)}
            style={{ textTransform: "capitalize" }}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Orders table */}
      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
          <div className="spinner" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__icon">📦</div>
          <h3 className="empty-state__title">No orders {filter !== "all" ? `with status "${filter}"` : "yet"}</h3>
          <p className="empty-state__text">
            When customers purchase your products, orders will appear here.
          </p>
        </div>
      ) : (
        <div className="ana-card" style={{ overflow: "auto" }}>
          <h2 style={{ fontSize: "1.1rem", marginBottom: "var(--space-4)" }}>Order Log</h2>
          <table className="order-table" style={{ width: "100%", textAlign: "left", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                <th style={{ padding: "0.75rem", color: "var(--color-text-muted)", fontSize: "0.85rem", fontWeight: 600 }}>Reference</th>
                <th style={{ padding: "0.75rem", color: "var(--color-text-muted)", fontSize: "0.85rem", fontWeight: 600 }}>Customer</th>
                <th style={{ padding: "0.75rem", color: "var(--color-text-muted)", fontSize: "0.85rem", fontWeight: 600 }}>Items</th>
                <th style={{ padding: "0.75rem", color: "var(--color-text-muted)", fontSize: "0.85rem", fontWeight: 600 }}>Total</th>
                <th style={{ padding: "0.75rem", color: "var(--color-text-muted)", fontSize: "0.85rem", fontWeight: 600 }}>Your Earnings</th>
                <th style={{ padding: "0.75rem", color: "var(--color-text-muted)", fontSize: "0.85rem", fontWeight: 600 }}>Status</th>
                <th style={{ padding: "0.75rem", color: "var(--color-text-muted)", fontSize: "0.85rem", fontWeight: 600 }}>Date</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((order) => (
                <tr key={order.id} style={{ borderBottom: "1px solid var(--color-border)", transition: "background 0.2s" }} onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'var(--color-surface-hover)'} onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}>
                  <td style={{ padding: "1rem 0.75rem", fontWeight: 600, fontFamily: "var(--font-mono)", fontSize: "0.8rem" }}>
                    {order.reference}
                  </td>
                  <td style={{ padding: "1rem 0.75rem", fontSize: "0.85rem" }}>{order.buyer_email}</td>
                  <td style={{ padding: "1rem 0.75rem" }}>
                    {order.items?.map((item, i) => (
                      <div key={i} style={{ fontSize: "0.85rem" }}>
                        {item.product_name} <span style={{ color: "var(--color-text-muted)" }}>×{item.quantity}</span>
                      </div>
                    )) ?? "—"}
                  </td>
                  <td style={{ padding: "1rem 0.75rem", fontWeight: 600 }}>R{(order.total || 0).toFixed(2)}</td>
                  <td style={{ padding: "1rem 0.75rem", color: "var(--color-success)", fontWeight: 600 }}>R{(order.seller_amount || 0).toFixed(2)}</td>
                  <td style={{ padding: "1rem 0.75rem" }}>
                    <span className={statusClass(order.status)}>{order.status}</span>
                  </td>
                  <td style={{ padding: "1rem 0.75rem", fontSize: "0.8rem", color: "var(--color-text-muted)" }}>
                    {new Date(order.created_at).toLocaleDateString("en-ZA", { year: "numeric", month: "short", day: "numeric" })}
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
