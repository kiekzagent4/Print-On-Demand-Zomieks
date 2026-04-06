import { type FormEvent, useState, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { API_BASE } from "../../lib/api";

interface TimelineEvent {
  event_type: string;
  created_at: string;
}

interface TrackingItem {
  name: string;
  mockupUrl: string | null;
  color: string | null;
  size: string | null;
  quantity: number;
}

interface TrackingSeller {
  name: string | null;
  slug: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
}

interface RefundRequestInfo {
  id: string;
  status: string;
  reason: string;
  adminNotes: string | null;
  submittedAt: string;
  updatedAt: string;
}

interface TrackingResult {
  reference: string;
  status: string;
  fulfillmentStatus: string;
  trackingNumber: string | null;
  courier: string | null;
  etaBusinessDays: string;
  estimatedDelivery: string | null;
  updatedAt: string;
  timeline: TimelineEvent[];
  seller?: TrackingSeller;
  items?: TrackingItem[];
  refundRequest?: RefundRequestInfo | null;
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; icon: string }> = {
  // Payment statuses
  pending_payment: { label: "Awaiting Payment", color: "#f59e0b", bg: "#fef3c7", icon: "⏳" },
  paid: { label: "Payment Confirmed", color: "#3b82f6", bg: "#dbeafe", icon: "💳" },
  payment_failed: { label: "Payment Failed", color: "#ef4444", bg: "#fee2e2", icon: "✕" },
  // Fulfillment statuses (canonical progression)
  awaiting_payment: { label: "Awaiting Payment", color: "#f59e0b", bg: "#fef3c7", icon: "⏳" },
  processing: { label: "Processing", color: "#3b82f6", bg: "#dbeafe", icon: "⚙" },
  submitted: { label: "Printing", color: "#8b5cf6", bg: "#ede9fe", icon: "🖨" },
  shipped: { label: "Shipped", color: "#06b6d4", bg: "#cffafe", icon: "🚚" },
  delivered: { label: "Delivered", color: "#22c55e", bg: "#dcfce7", icon: "✅" },
  refunded: { label: "Refunded", color: "#ef4444", bg: "#fee2e2", icon: "↩" },
  cancelled: { label: "Cancelled", color: "#6b7280", bg: "#f3f4f6", icon: "✕" },
};

const STEP_ICONS = ["💳", "⚙", "🖨", "🚚", "📦"];
const FULFILLMENT_STEPS = ["awaiting_payment", "processing", "submitted", "shipped", "delivered"];
const STEP_LABELS: Record<string, string> = {
  awaiting_payment: "Awaiting Payment",
  processing: "Processing",
  submitted: "Printing",
  shipped: "Shipped",
  delivered: "Delivered",
};

function getStatusConfig(status: string) {
  return STATUS_CONFIG[status] || { label: status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), color: "#6b7280", bg: "#f3f4f6", icon: "•" };
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatEventType(type: string) {
  const map: Record<string, string> = {
    order_placed: "Order Placed",
    payment_received: "Payment Received",
    sent_to_printing: "Sent to Printing",
    printing_started: "Printing Started",
    shipped: "Shipped",
    delivered: "Delivered",
    refund_initiated: "Refund Initiated",
    status_update: "Status Update",
  };
  return map[type] || type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function TrackOrderPage() {
  const [params] = useSearchParams();
  const [orderRef, setOrderRef] = useState(params.get("ref") || "");
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const fetchTracking = async (ref: string) => {
    if (!ref.trim()) return;
    setLoading(true);
    setResult(null);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/orders/track/${encodeURIComponent(ref.trim())}`);
      if (!res.ok) {
        setError("Order not found. Please check the reference number.");
        return;
      }
      const data = await res.json();
      setResult(data as TrackingResult);
    } catch {
      setError("Failed to look up the order. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const refParam = params.get("ref");
    if (refParam) {
      fetchTracking(refParam);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTrack = async (e: FormEvent) => {
    e.preventDefault();
    fetchTracking(orderRef);
  };

  const stepIndex = result ? FULFILLMENT_STEPS.indexOf(result.fulfillmentStatus || result.status) : -1;
  // Use seller slug from tracking result, or fall back to ?store= query param
  const storeParam = params.get("store");
  const sellerSlug = result?.seller?.slug || storeParam;
  const accentColor = result?.seller?.primaryColor || "#7b2cbf";
  const backUrl = sellerSlug ? `/store/${sellerSlug}` : "/";
  const backLabel = sellerSlug ? `\u2190 Back to ${result?.seller?.name || "Store"}` : "\u2190 Back to Home";

  return (
    <div style={{ maxWidth: 640, margin: "0 auto", padding: "var(--space-12) var(--space-4)" }}>
      <div style={{ marginBottom: "var(--space-4)" }}>
        <Link
          to={backUrl}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: "0.88rem",
            color: "var(--color-text-secondary)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          {backLabel}
        </Link>
      </div>
      <div style={{ textAlign: "center", marginBottom: "var(--space-8)" }}>
        <div style={{ fontSize: "3rem", marginBottom: "var(--space-4)" }}>📦</div>
        <h1>Track Your Order</h1>
        <p style={{ color: "var(--color-text-secondary)" }}>
          Enter your order reference number to see its current status.
        </p>
      </div>

      <form onSubmit={handleTrack} style={{ display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-6)" }}>
        <input
          type="text"
          value={orderRef}
          onChange={(e) => setOrderRef(e.target.value)}
          placeholder="e.g. ZOM-ABC123D-WXYZ"
          style={{ flex: 1 }}
          autoFocus
        />
        <button type="submit" disabled={loading}>
          {loading ? "Searching\u2026" : "Track"}
        </button>
      </form>

      {error && (
        <div className="card" style={{ textAlign: "center", color: "#ef4444", padding: "var(--space-6)" }}>
          {error}
        </div>
      )}

      {result && (() => {
        const cfg = getStatusConfig(result.status);
        const seller = result.seller;
        const item = result.items?.[0];

        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            {/* Seller Branding Header */}
            {seller?.name && (
              <div className="card" style={{ padding: "var(--space-4)", display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                {seller.logoUrl ? (
                  <img
                    src={seller.logoUrl}
                    alt={seller.name}
                    style={{ width: 40, height: 40, borderRadius: 8, objectFit: "cover" }}
                  />
                ) : (
                  <div style={{
                    width: 40, height: 40, borderRadius: 8,
                    background: `linear-gradient(135deg, ${accentColor}, #c084fc)`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: "#fff", fontWeight: 700, fontSize: "1.1rem",
                  }}>
                    {seller.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: "1rem" }}>{seller.name}</div>
                  <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>Order from this store</div>
                </div>
                {seller.slug && (
                  <Link
                    to={`/store/${seller.slug}`}
                    style={{
                      fontSize: "0.82rem", fontWeight: 600, color: accentColor,
                      textDecoration: "none", padding: "0.4rem 0.8rem",
                      borderRadius: 6, background: `${accentColor}10`,
                    }}
                  >
                    Visit Store
                  </Link>
                )}
              </div>
            )}

            {/* Status Card */}
            <div className="card" style={{ textAlign: "center", padding: "var(--space-6)" }}>
              <div style={{ fontSize: "2rem", marginBottom: "var(--space-2)" }}>{cfg.icon}</div>
              <div style={{
                display: "inline-block",
                padding: "0.4rem 1.2rem",
                borderRadius: "999px",
                background: cfg.bg,
                color: cfg.color,
                fontWeight: 700,
                fontSize: "1.1rem",
                marginBottom: "var(--space-3)",
              }}>
                {cfg.label}
              </div>
              <div style={{ color: "var(--color-text-secondary)", fontSize: "0.85rem" }}>
                Order <strong>{result.reference}</strong>
              </div>
              <div style={{ color: "var(--color-text-muted)", fontSize: "0.8rem", marginTop: "var(--space-1)" }}>
                Last updated: {formatDate(result.updatedAt)}
              </div>
              {result.estimatedDelivery && result.status !== "delivered" && result.status !== "refunded" && result.status !== "cancelled" && (
                <div style={{ marginTop: "var(--space-2)", fontSize: "0.85rem", color: "#059669", fontWeight: 600 }}>
                  Estimated delivery: {new Date(result.estimatedDelivery).toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric" })}
                </div>
              )}
            </div>

            {/* Product Card */}
            {item && (
              <div className="card" style={{ padding: "var(--space-4)", display: "flex", gap: "var(--space-4)", alignItems: "center" }}>
                {item.mockupUrl && (
                  <img
                    src={item.mockupUrl}
                    alt={item.name}
                    style={{ width: 80, height: 80, borderRadius: 8, objectFit: "cover", background: "#f3f4f6" }}
                  />
                )}
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.95rem", marginBottom: 4 }}>{item.name}</div>
                  <div style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
                    {item.color && (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <span style={{ width: 10, height: 10, borderRadius: "50%", background: item.color, border: "1px solid #e5e7eb", display: "inline-block" }} />
                        {item.color}
                      </span>
                    )}
                    {item.size && <span>Size: {item.size.toUpperCase()}</span>}
                    {item.quantity > 1 && <span>Qty: {item.quantity}</span>}
                  </div>
                </div>
              </div>
            )}

            {/* Progress Steps */}
            {result.status !== "refunded" && result.status !== "cancelled" && (
              <div className="card" style={{ padding: "var(--space-5)" }}>
                <h3 style={{ marginBottom: "var(--space-4)", fontSize: "0.95rem" }}>Order Progress</h3>
                <div style={{ display: "flex", alignItems: "center", gap: 0 }}>
                  {FULFILLMENT_STEPS.map((step, i) => {
                    const isComplete = i <= stepIndex;
                    const isCurrent = i === stepIndex;
                    const stepCfg = getStatusConfig(step);
                    return (
                      <div key={step} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
                        {i > 0 && (
                          <div style={{
                            position: "absolute",
                            top: 16,
                            right: "50%",
                            width: "100%",
                            height: 3,
                            background: isComplete ? accentColor : "var(--color-border)",
                            zIndex: 0,
                          }} />
                        )}
                        <div style={{
                          width: 34,
                          height: 34,
                          borderRadius: "50%",
                          background: isComplete ? accentColor : "#f3f4f6",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: isComplete ? "1rem" : "0.85rem",
                          zIndex: 1,
                          position: "relative",
                          border: isCurrent ? `3px solid #c084fc` : "none",
                          boxSizing: "border-box",
                          transition: "all 0.3s ease",
                        }}>
                          {isComplete ? (
                            <span style={{ filter: "grayscale(0)" }}>{STEP_ICONS[i]}</span>
                          ) : (
                            <span style={{ color: "var(--color-text-muted)", fontSize: "0.7rem", fontWeight: 700 }}>{i + 1}</span>
                          )}
                        </div>
                        <div style={{
                          fontSize: "0.62rem",
                          marginTop: "var(--space-1)",
                          textAlign: "center",
                          color: isCurrent ? stepCfg.color : "var(--color-text-muted)",
                          fontWeight: isCurrent ? 700 : 400,
                          lineHeight: 1.2,
                        }}>
                          {stepCfg.label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tracking Number */}
            {result.trackingNumber && (
              <div className="card" style={{ padding: "var(--space-5)" }}>
                <h3 style={{ marginBottom: "var(--space-3)", fontSize: "0.95rem" }}>Shipping Details</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
                  {result.courier && (
                    <div>
                      <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginBottom: 2 }}>Courier</div>
                      <div style={{ fontWeight: 600 }}>{result.courier}</div>
                    </div>
                  )}
                  <div>
                    <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginBottom: 2 }}>Tracking Number</div>
                    <div style={{ fontWeight: 600, fontFamily: "var(--font-mono)", letterSpacing: "0.05em" }}>{result.trackingNumber}</div>
                  </div>
                </div>
                <div style={{ marginTop: "var(--space-3)", fontSize: "0.8rem", color: "var(--color-text-secondary)" }}>
                  Estimated delivery: {result.etaBusinessDays} business days
                </div>
              </div>
            )}

            {/* Timeline */}
            {result.timeline.length > 0 && (
              <div className="card" style={{ padding: "var(--space-5)" }}>
                <h3 style={{ marginBottom: "var(--space-4)", fontSize: "0.95rem" }}>Timeline</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
                  {result.timeline.map((event, i) => (
                    <div key={`${event.event_type}-${event.created_at}`} style={{ display: "flex", gap: "var(--space-3)", position: "relative" }}>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 16 }}>
                        <div style={{
                          width: 10,
                          height: 10,
                          borderRadius: "50%",
                          background: i === result.timeline.length - 1 ? accentColor : "var(--color-border)",
                          flexShrink: 0,
                          marginTop: 4,
                        }} />
                        {i < result.timeline.length - 1 && (
                          <div style={{ width: 2, flex: 1, background: "var(--color-border)", minHeight: 24 }} />
                        )}
                      </div>
                      <div style={{ paddingBottom: "var(--space-3)" }}>
                        <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>{formatEventType(event.event_type)}</div>
                        <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>{formatDate(event.created_at)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Refund Request Status */}
            {result.refundRequest && (
              <div className="card" style={{ padding: "var(--space-5)", border: "1px solid #fca5a5" }}>
                <h3 style={{ marginBottom: "var(--space-3)", fontSize: "0.95rem", display: "flex", alignItems: "center", gap: 8 }}>
                  ↩️ Refund Request
                  {(() => {
                    const rr = result.refundRequest;
                    const colors: Record<string, { bg: string; color: string }> = {
                      pending: { bg: "#fef3c7", color: "#d97706" },
                      approved: { bg: "#dbeafe", color: "#2563eb" },
                      rejected: { bg: "#fee2e2", color: "#dc2626" },
                      refunded: { bg: "#ecfdf5", color: "#059669" },
                    };
                    const c = colors[rr.status] || colors.pending;
                    return (
                      <span style={{ padding: "3px 12px", borderRadius: 12, fontSize: "0.78rem", fontWeight: 600, background: c.bg, color: c.color }}>
                        {rr.status.charAt(0).toUpperCase() + rr.status.slice(1)}
                      </span>
                    );
                  })()}
                </h3>
                <div style={{ fontSize: "0.85rem", lineHeight: 1.7, color: "var(--color-text-secondary)" }}>
                  <div><strong>Submitted:</strong> {formatDate(result.refundRequest.submittedAt)}</div>
                  <div style={{ marginTop: 4 }}><strong>Reason:</strong> {result.refundRequest.reason}</div>
                  {result.refundRequest.adminNotes && (
                    <div style={{ marginTop: 8, padding: "10px 14px", background: "#f9fafb", borderRadius: 8, border: "1px solid #e5e7eb" }}>
                      <strong>Response:</strong> {result.refundRequest.adminNotes}
                    </div>
                  )}
                  {result.refundRequest.status === "pending" && (
                    <div style={{ marginTop: 8, padding: "10px 14px", background: "#fef3c7", borderRadius: 8, fontSize: "0.82rem", color: "#92400e" }}>
                      Your refund request is being reviewed. We typically respond within 3 business days.
                    </div>
                  )}
                  {result.refundRequest.status === "refunded" && (
                    <div style={{ marginTop: 8, padding: "10px 14px", background: "#ecfdf5", borderRadius: 8, fontSize: "0.82rem", color: "#065f46" }}>
                      Your refund has been processed. Please allow 3-7 business days for the funds to reflect in your account.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
