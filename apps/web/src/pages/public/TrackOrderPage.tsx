import { type FormEvent, useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { API_BASE } from "../../lib/api";

interface TimelineEvent {
  event_type: string;
  created_at: string;
}

interface TrackingResult {
  reference: string;
  status: string;
  fulfillmentStatus: string;
  trackingNumber: string | null;
  courier: string | null;
  etaBusinessDays: string;
  updatedAt: string;
  timeline: TimelineEvent[];
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  pending_payment: { label: "Awaiting Payment", color: "#f59e0b", bg: "#fef3c7" },
  paid: { label: "Payment Confirmed", color: "#3b82f6", bg: "#dbeafe" },
  printing: { label: "Being Printed", color: "#8b5cf6", bg: "#ede9fe" },
  shipped: { label: "Shipped", color: "#06b6d4", bg: "#cffafe" },
  delivered: { label: "Delivered", color: "#22c55e", bg: "#dcfce7" },
  refunded: { label: "Refunded", color: "#ef4444", bg: "#fee2e2" },
  cancelled: { label: "Cancelled", color: "#6b7280", bg: "#f3f4f6" },
};

const FULFILLMENT_STEPS = ["pending_payment", "paid", "printing", "shipped", "delivered"];

function getStatusConfig(status: string) {
  return STATUS_CONFIG[status] || { label: status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), color: "#6b7280", bg: "#f3f4f6" };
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

  const apiBase = API_BASE;

  const fetchTracking = async (ref: string) => {
    if (!ref.trim()) return;
    setLoading(true);
    setResult(null);
    setError("");
    try {
      const res = await fetch(`${apiBase}/orders/track/${encodeURIComponent(ref.trim())}`);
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

  // Auto-track if ref is provided via URL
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

  const stepIndex = result ? FULFILLMENT_STEPS.indexOf(result.status) : -1;

  return (
    <div style={{ maxWidth: 640, margin: "0 auto", padding: "var(--space-12) var(--space-4)" }}>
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
          {loading ? "Searching…" : "Track"}
        </button>
      </form>

      {error && (
        <div className="card" style={{ textAlign: "center", color: "#ef4444", padding: "var(--space-6)" }}>
          {error}
        </div>
      )}

      {result && (() => {
        const cfg = getStatusConfig(result.status);
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            {/* Status Card */}
            <div className="card" style={{ textAlign: "center", padding: "var(--space-6)" }}>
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
            </div>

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
                            top: 12,
                            right: "50%",
                            width: "100%",
                            height: 3,
                            background: isComplete ? "#7b2cbf" : "var(--color-border)",
                            zIndex: 0,
                          }} />
                        )}
                        <div style={{
                          width: 26,
                          height: 26,
                          borderRadius: "50%",
                          background: isComplete ? "#7b2cbf" : "var(--color-border)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: isComplete ? "#fff" : "var(--color-text-muted)",
                          fontWeight: 700,
                          fontSize: "0.7rem",
                          zIndex: 1,
                          position: "relative",
                          border: isCurrent ? "3px solid #c084fc" : "none",
                          boxSizing: "border-box",
                        }}>
                          {isComplete ? "✓" : i + 1}
                        </div>
                        <div style={{
                          fontSize: "0.65rem",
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
                      {/* Dot + line */}
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 16 }}>
                        <div style={{
                          width: 10,
                          height: 10,
                          borderRadius: "50%",
                          background: i === result.timeline.length - 1 ? "#7b2cbf" : "var(--color-border)",
                          flexShrink: 0,
                          marginTop: 4,
                        }} />
                        {i < result.timeline.length - 1 && (
                          <div style={{ width: 2, flex: 1, background: "var(--color-border)", minHeight: 24 }} />
                        )}
                      </div>
                      {/* Content */}
                      <div style={{ paddingBottom: "var(--space-3)" }}>
                        <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>{formatEventType(event.event_type)}</div>
                        <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>{formatDate(event.created_at)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
