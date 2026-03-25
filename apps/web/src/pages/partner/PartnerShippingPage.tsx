import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../../lib/api";
import { usePartnerAuth } from "../../context/PartnerAuthContext";

interface PartnerOrder {
  id: string;
  orderRef: string;
  productName: string;
  tshirtColor: string | null;
  tshirtSize: string | null;
  quantity: number;
  partnerPrice: number;
  status: string;
  buyerName: string | null;
  shippingAddress: string | null;
  fulfillmentStatus: string | null;
  trackingNumber: string | null;
  courier: string | null;
}

const COURIERS = ["The Courier Guy", "DHL", "Pargo", "Fastway", "RAM Hand to Hand", "Aramex", "PostNet", "Other"];

export function PartnerShippingPage() {
  const navigate = useNavigate();
  const { partnerToken, getHeaders, logout } = usePartnerAuth();
  const [orders, setOrders] = useState<PartnerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [shippingData, setShippingData] = useState<Record<string, { tracking: string; courier: string }>>({});
  const [shippingLoading, setShippingLoading] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
    if (!partnerToken) return;
    try {
      const res = await fetch(`${API_BASE}/partner/orders`, { headers: getHeaders() });
      if (res.status === 401) { logout(); navigate("/partner/login"); return; }
      const data = await res.json();
      setOrders(data.orders || []);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [partnerToken, getHeaders, logout, navigate]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const submitShipping = async (orderId: string) => {
    const data = shippingData[orderId];
    if (!data?.tracking || !data?.courier) return;
    setShippingLoading(orderId);
    try {
      const res = await fetch(`${API_BASE}/partner/orders/${orderId}/shipping`, {
        method: "PUT", headers: getHeaders(),
        body: JSON.stringify({ trackingNumber: data.tracking, courier: data.courier }),
      });
      if (res.ok) {
        setOrders((prev) => prev.map((o) =>
          o.id === orderId ? { ...o, trackingNumber: data.tracking, courier: data.courier, fulfillmentStatus: "shipped", status: "completed" } : o
        ));
      }
    } catch { /* silent */ }
    finally { setShippingLoading(null); }
  };

  const updateField = (orderId: string, field: "tracking" | "courier", value: string) => {
    setShippingData((prev) => ({
      ...prev,
      [orderId]: { ...prev[orderId], [field]: value },
    }));
  };

  const readyToShip = orders.filter((o) => ["completed", "printing"].includes(o.status) && !o.trackingNumber);
  const recentlyShipped = orders.filter((o) => o.trackingNumber);

  if (loading) return <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>Loading...</div>;

  return (
    <div>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1f2937", marginBottom: "1.5rem" }}>Shipping</h1>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "1rem", marginBottom: "1.5rem" }}>
        <div style={{ background: "white", borderRadius: 12, padding: "1rem", border: "1px solid #e5e7eb" }}>
          <div style={{ fontSize: "0.78rem", color: "#9ca3af", marginBottom: 4 }}>Ready to Ship</div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#f59e0b" }}>{readyToShip.length}</div>
        </div>
        <div style={{ background: "white", borderRadius: 12, padding: "1rem", border: "1px solid #e5e7eb" }}>
          <div style={{ fontSize: "0.78rem", color: "#9ca3af", marginBottom: 4 }}>Shipped</div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#10b981" }}>{recentlyShipped.length}</div>
        </div>
      </div>

      {/* Ready to Ship */}
      <h2 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#1f2937", marginBottom: "1rem" }}>Ready to Ship</h2>
      {readyToShip.length === 0 ? (
        <div style={{ background: "white", borderRadius: 12, padding: "2rem", textAlign: "center", color: "#9ca3af", border: "1px solid #e5e7eb", marginBottom: "2rem" }}>
          No orders ready to ship.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginBottom: "2rem" }}>
          {readyToShip.map((order) => (
            <div key={order.id} style={{ background: "white", borderRadius: 12, padding: "1.25rem", border: "1px solid #e5e7eb" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem", marginBottom: "1rem" }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: "0.95rem", marginBottom: 4, cursor: "pointer", color: "#4338ca" }}
                    onClick={() => navigate(`/partner/dashboard/orders/${order.id}`)}>
                    {order.orderRef}
                  </div>
                  <div style={{ fontSize: "0.85rem", color: "#6b7280" }}>
                    {order.productName} | {order.tshirtSize} | Qty: {order.quantity}
                  </div>
                </div>
                <div style={{ fontWeight: 700, color: "#4338ca" }}>R{(order.partnerPrice * order.quantity).toFixed(2)}</div>
              </div>

              {/* Shipping address */}
              <div style={{ background: "#f9fafb", padding: "0.75rem", borderRadius: 8, fontSize: "0.85rem", marginBottom: "1rem", lineHeight: 1.5 }}>
                <strong>{order.buyerName || "Customer"}</strong><br />
                {order.shippingAddress || "No address"}
              </div>

              {/* Shipping form */}
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: 140 }}>
                  <label style={{ fontSize: "0.75rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 2 }}>Courier</label>
                  <select value={shippingData[order.id]?.courier || ""} onChange={(e) => updateField(order.id, "courier", e.target.value)}
                    style={{ width: "100%", padding: "6px 10px", borderRadius: 6, border: "1px solid #e5e7eb", fontSize: "0.85rem" }}>
                    <option value="">Select...</option>
                    {COURIERS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div style={{ flex: 1, minWidth: 160 }}>
                  <label style={{ fontSize: "0.75rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 2 }}>Tracking Number</label>
                  <input type="text" value={shippingData[order.id]?.tracking || ""} onChange={(e) => updateField(order.id, "tracking", e.target.value)}
                    placeholder="Enter tracking #" style={{ width: "100%", padding: "6px 10px", borderRadius: 6, border: "1px solid #e5e7eb", fontSize: "0.85rem" }} />
                </div>
                <button type="button" onClick={() => submitShipping(order.id)}
                  disabled={!shippingData[order.id]?.tracking || !shippingData[order.id]?.courier || shippingLoading === order.id}
                  style={{
                    padding: "7px 16px", borderRadius: 6, background: "#10b981", color: "white", border: "none",
                    fontWeight: 600, fontSize: "0.85rem", cursor: "pointer", whiteSpace: "nowrap",
                    opacity: (!shippingData[order.id]?.tracking || !shippingData[order.id]?.courier || shippingLoading === order.id) ? 0.5 : 1,
                  }}>
                  {shippingLoading === order.id ? "..." : "Ship"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Recently Shipped */}
      {recentlyShipped.length > 0 && (
        <>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#1f2937", marginBottom: "1rem" }}>Recently Shipped</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {recentlyShipped.slice(0, 20).map((order) => (
              <div key={order.id} style={{
                background: "white", borderRadius: 10, padding: "1rem", border: "1px solid #e5e7eb",
                display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8,
              }}>
                <div>
                  <span style={{ fontWeight: 700, fontSize: "0.9rem", marginRight: 8 }}>{order.orderRef}</span>
                  <span style={{ fontSize: "0.82rem", color: "#6b7280" }}>{order.productName} | Qty: {order.quantity}</span>
                </div>
                <div style={{ fontSize: "0.82rem", color: "#10b981", fontWeight: 600 }}>
                  {order.courier} — {order.trackingNumber}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
