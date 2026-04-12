import { useState } from "react";
import { useParams } from "react-router-dom";
import { API_BASE } from "../../lib/api";

interface OrderStatus {
  orderRef: string;
  status: string;
  fulfillmentStatus: string;
  productName: string;
  quantity: number;
  createdAt: string;
  paidAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  trackingNumber: string | null;
  courierName: string | null;
}

const STEPS = [
  { key: "paid", label: "Payment Confirmed", icon: "\u2713" },
  { key: "printing", label: "Being Printed", icon: "\uD83D\uDDA8\uFE0F" },
  { key: "shipped", label: "Shipped", icon: "\uD83D\uDE9A" },
  { key: "delivered", label: "Delivered", icon: "\uD83D\uDCE6" },
];

function getStepIndex(status: string, fulfillment: string): number {
  if (fulfillment === "delivered" || status === "delivered") return 3;
  if (fulfillment === "shipped" || status === "shipped") return 2;
  if (["printing", "processing", "submitted"].includes(fulfillment)) return 1;
  if (status === "paid") return 0;
  return -1;
}

export function OrderTrackingPage() {
  const { orderRef: paramRef } = useParams<{ orderRef?: string }>();
  const [ref, setRef] = useState(paramRef || "");
  const [order, setOrder] = useState<OrderStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(!!paramRef);

  const search = async (searchRef?: string) => {
    const r = (searchRef || ref).trim();
    if (!r) return;
    setLoading(true);
    setError("");
    setOrder(null);
    try {
      const res = await fetch(`${API_BASE}/public/order-status/${encodeURIComponent(r)}`);
      if (res.ok) {
        const data = await res.json();
        setOrder(data.order);
      } else {
        setError("Order not found. Check your order reference and try again.");
      }
    } catch {
      setError("Unable to check order status. Please try again.");
    } finally {
      setLoading(false);
      setSearched(true);
    }
  };

  // Auto-search if URL param provided
  if (paramRef && !searched) {
    search(paramRef);
  }

  const stepIndex = order ? getStepIndex(order.status, order.fulfillmentStatus) : -1;

  return (
    <div style={{
      minHeight: "100vh", background: "#0f1117",
      fontFamily: "'Inter', system-ui, sans-serif", color: "#e2e5ea",
      padding: "clamp(1rem, 4vw, 2rem)",
    }}>
      <div style={{ maxWidth: 560, margin: "0 auto", paddingTop: "clamp(2rem, 6vw, 4rem)" }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, background: "linear-gradient(135deg, #7c3aed, #c084fc)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Zomieks
          </div>
          <h1 style={{ fontSize: "1.3rem", fontWeight: 700, marginTop: 8, color: "#f1f5f9" }}>Track Your Order</h1>
        </div>

        {/* Search */}
        <div style={{ display: "flex", gap: 8, marginBottom: "2rem" }}>
          <input
            type="text"
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && search()}
            placeholder="Enter order reference (e.g. ZOM-ABC123)"
            style={{
              flex: 1, padding: "12px 16px", borderRadius: 12,
              border: "1.5px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)",
              color: "#f1f5f9", fontSize: "0.95rem", outline: "none",
            }}
          />
          <button
            onClick={() => search()}
            disabled={loading}
            style={{
              padding: "12px 24px", borderRadius: 12, border: "none",
              background: "linear-gradient(135deg, #7c3aed, #a855f7)",
              color: "white", fontWeight: 700, fontSize: "0.9rem", cursor: "pointer",
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? "..." : "Track"}
          </button>
        </div>

        {error && (
          <div style={{ padding: "12px 16px", borderRadius: 12, background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", color: "#fca5a5", fontSize: "0.88rem", marginBottom: "1.5rem" }}>
            {error}
          </div>
        )}

        {/* Timeline */}
        {order && (
          <div style={{ background: "rgba(255,255,255,0.03)", borderRadius: 20, border: "1px solid rgba(255,255,255,0.06)", padding: "1.5rem" }}>
            <div style={{ marginBottom: "1.5rem" }}>
              <div style={{ fontSize: "0.78rem", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>Order</div>
              <div style={{ fontSize: "1.2rem", fontWeight: 800, color: "#f1f5f9" }}>{order.orderRef}</div>
              <div style={{ fontSize: "0.85rem", color: "#94a3b8", marginTop: 4 }}>
                {order.productName} &times; {order.quantity}
              </div>
            </div>

            {/* Steps */}
            <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
              {STEPS.map((step, i) => {
                const isComplete = i <= stepIndex;
                const isCurrent = i === stepIndex;
                return (
                  <div key={step.key} style={{ display: "flex", gap: 16 }}>
                    {/* Line + dot */}
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 32 }}>
                      <div style={{
                        width: 28, height: 28, borderRadius: "50%",
                        background: isComplete ? "#7c3aed" : "rgba(255,255,255,0.06)",
                        border: isCurrent ? "2px solid #a78bfa" : "2px solid transparent",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: "0.85rem", color: isComplete ? "white" : "#64748b",
                        flexShrink: 0,
                      }}>
                        {isComplete ? step.icon : (i + 1)}
                      </div>
                      {i < STEPS.length - 1 && (
                        <div style={{ width: 2, height: 32, background: i < stepIndex ? "#7c3aed" : "rgba(255,255,255,0.08)" }} />
                      )}
                    </div>
                    {/* Label */}
                    <div style={{ paddingBottom: i < STEPS.length - 1 ? 16 : 0, paddingTop: 4 }}>
                      <div style={{ fontWeight: isCurrent ? 700 : 500, fontSize: "0.92rem", color: isComplete ? "#f1f5f9" : "#64748b" }}>
                        {step.label}
                      </div>
                      {step.key === "shipped" && order.trackingNumber && (
                        <div style={{ fontSize: "0.8rem", color: "#a78bfa", marginTop: 4 }}>
                          Tracking: {order.trackingNumber}
                          {order.courierName && ` (${order.courierName})`}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
