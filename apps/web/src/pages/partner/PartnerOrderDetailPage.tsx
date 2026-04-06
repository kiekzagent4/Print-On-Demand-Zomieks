import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { API_BASE } from "../../lib/api";
import { usePartnerAuth } from "../../context/PartnerAuthContext";

interface OrderDetail {
  id: string;
  orderId: string;
  orderRef: string;
  productName: string;
  tshirtColor: string | null;
  tshirtSize: string | null;
  quantity: number;
  partnerPrice: number;
  shippingReimbursement?: number;
  totalEarning?: number;
  status: string;
  assignedAt: string;
  acceptedAt: string | null;
  completedAt: string | null;
  buyerName: string | null;
  buyerPhone: string | null;
  shippingAddress: string | null;
  fulfillmentStatus: string | null;
  trackingNumber: string | null;
  courier: string | null;
  designJson: string | null;
  printFileUrls: { front: string | null; back: string | null };
  mockupUrls: { front: string | null; back: string | null };
}

const COURIERS = ["The Courier Guy", "DHL", "Pargo", "Fastway", "RAM Hand to Hand", "Aramex", "PostNet", "Other"];

const COLOR_NAMES: Record<string, string> = {
  "#FFFFFF": "White", "#1A1A1A": "Black", "#2563EB": "Royal Blue",
  "#DC2626": "Red", "#16A34A": "Green", "#7C3AED": "Purple",
  "#F59E0B": "Gold", "#EC4899": "Pink", "#6B7280": "Grey", "#0891B2": "Teal",
};

export function PartnerOrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const { getHeaders, logout } = usePartnerAuth();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewSide, setPreviewSide] = useState<"front" | "back">("front");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [courier, setCourier] = useState("");
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingSuccess, setShippingSuccess] = useState(false);

  const fetchOrder = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = await fetch(`${API_BASE}/partner/orders/${orderId}`, { headers: getHeaders() });
      if (res.status === 401) { logout(); navigate("/partner/login"); return; }
      if (!res.ok) { navigate("/partner/dashboard/orders"); return; }
      const data = await res.json();
      setOrder(data.order);
      if (data.order.trackingNumber) setTrackingNumber(data.order.trackingNumber);
      if (data.order.courier) setCourier(data.order.courier);
    } catch { navigate("/partner/dashboard/orders"); }
    finally { setLoading(false); }
  }, [orderId, getHeaders, logout, navigate]);

  useEffect(() => { fetchOrder(); }, [fetchOrder]);

  const updateStatus = async (status: string) => {
    if (!order) return;
    await fetch(`${API_BASE}/partner/orders/${order.id}/status`, {
      method: "PUT", headers: getHeaders(), body: JSON.stringify({ status }),
    });
    setOrder({ ...order, status });
  };

  const submitShipping = async () => {
    if (!order || !trackingNumber || !courier) return;
    setShippingLoading(true);
    try {
      const res = await fetch(`${API_BASE}/partner/orders/${order.id}/shipping`, {
        method: "PUT", headers: getHeaders(),
        body: JSON.stringify({ trackingNumber, courier }),
      });
      if (res.ok) {
        setOrder({ ...order, trackingNumber, courier, fulfillmentStatus: "shipped", status: "completed" });
        setShippingSuccess(true);
      }
    } catch { /* silent */ }
    finally { setShippingLoading(false); }
  };

  const downloadFile = async (url: string, filename: string) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch { alert("Download failed."); }
  };

  const printPackingSlip = () => {
    if (!order) return;
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(`<!DOCTYPE html><html><head><title>Packing Slip - ${order.orderRef}</title>
      <style>
        body { font-family: -apple-system, sans-serif; padding: 40px; max-width: 600px; margin: 0 auto; color: #1f2937; }
        h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 14px; color: #6b7280; margin: 0 0 24px; font-weight: 500; }
        .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #f3f4f6; font-size: 14px; }
        .label { color: #6b7280; font-weight: 600; } .value { font-weight: 700; color: #1f2937; }
        .section { margin: 20px 0; } .section-title { font-size: 13px; font-weight: 700; color: #4338ca; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px; }
        .address { background: #f9fafb; padding: 16px; border-radius: 8px; border: 1px solid #e5e7eb; font-size: 14px; line-height: 1.6; }
        .brand { font-size: 28px; font-weight: 900; color: #4338ca; margin-bottom: 8px; }
        @media print { body { padding: 20px; } }
      </style></head><body>
      <div class="brand">Zomieks</div>
      <h1>Packing Slip</h1>
      <h2>Order: ${order.orderRef}</h2>
      <div class="section">
        <div class="section-title">Ship To</div>
        <div class="address">
          <strong>${order.buyerName || "Customer"}</strong><br/>
          ${order.shippingAddress || "Address not provided"}<br/>
          ${order.buyerPhone ? `Phone: ${order.buyerPhone}` : ""}
        </div>
      </div>
      <div class="section">
        <div class="section-title">Order Details</div>
        <div class="row"><span class="label">Product</span><span class="value">${order.productName}</span></div>
        <div class="row"><span class="label">Color</span><span class="value">${COLOR_NAMES[order.tshirtColor?.toUpperCase() || ""] || order.tshirtColor || "N/A"}</span></div>
        <div class="row"><span class="label">Size</span><span class="value">${order.tshirtSize || "N/A"}</span></div>
        <div class="row"><span class="label">Quantity</span><span class="value">${order.quantity}</span></div>
        <div class="row"><span class="label">Date</span><span class="value">${new Date(order.assignedAt).toLocaleDateString("en-ZA")}</span></div>
      </div>
      <script>window.print();<\/script></body></html>`);
    win.document.close();
  };

  if (loading) return <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>Loading...</div>;
  if (!order) return <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>Order not found.</div>;

  const statusSteps = ["assigned", "accepted", "printing", "completed"];
  const currentStep = statusSteps.indexOf(order.status);

  return (
    <div>
      {/* Back button */}
      <button type="button" onClick={() => navigate("/partner/dashboard/orders")}
        style={{ marginBottom: "1rem", padding: "6px 14px", borderRadius: 8, background: "white", border: "1px solid #e5e7eb", color: "#6b7280", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
        &larr; Back to Orders
      </button>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: 12 }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1f2937", margin: 0 }}>
          Order {order.orderRef}
        </h1>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: "1.2rem", fontWeight: 800, color: "#4338ca" }}>
            R{(order.totalEarning || (order.partnerPrice * order.quantity)).toFixed(2)}
          </div>
          {(order.shippingReimbursement || 0) > 0 && (
            <div style={{ fontSize: "0.75rem", color: "#6b7280" }}>
              Print: R{order.partnerPrice.toFixed(2)} + Ship: R{(order.shippingReimbursement || 0).toFixed(2)}
            </div>
          )}
        </div>
      </div>

      {/* Status timeline */}
      <div style={{ background: "white", borderRadius: 12, padding: "1.25rem", border: "1px solid #e5e7eb", marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", position: "relative" }}>
          {statusSteps.map((step, i) => (
            <div key={step} style={{ textAlign: "center", flex: 1, position: "relative", zIndex: 1 }}>
              <div style={{
                width: 32, height: 32, borderRadius: "50%", margin: "0 auto 6px",
                display: "flex", alignItems: "center", justifyContent: "center",
                background: i <= currentStep ? "#4338ca" : "#e5e7eb",
                color: i <= currentStep ? "white" : "#9ca3af",
                fontWeight: 700, fontSize: "0.75rem",
              }}>
                {i <= currentStep ? "✓" : i + 1}
              </div>
              <div style={{ fontSize: "0.72rem", fontWeight: 600, color: i <= currentStep ? "#4338ca" : "#9ca3af", textTransform: "capitalize" }}>
                {step}
              </div>
            </div>
          ))}
          {/* Progress bar behind */}
          <div style={{ position: "absolute", top: 15, left: "12%", right: "12%", height: 3, background: "#e5e7eb", zIndex: 0 }}>
            <div style={{ width: `${(currentStep / (statusSteps.length - 1)) * 100}%`, height: "100%", background: "#4338ca", transition: "width 0.3s" }} />
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
        {/* Left: Mockup preview */}
        <div style={{ background: "white", borderRadius: 12, padding: "1.25rem", border: "1px solid #e5e7eb" }}>
          <div style={{ display: "flex", gap: 8, marginBottom: "1rem" }}>
            {(["front", "back"] as const).map((side) => (
              <button key={side} type="button" onClick={() => setPreviewSide(side)} style={{
                padding: "6px 16px", borderRadius: 8, border: "1px solid #e5e7eb",
                background: previewSide === side ? "#4338ca" : "white",
                color: previewSide === side ? "white" : "#6b7280",
                fontWeight: 600, fontSize: "0.82rem", cursor: "pointer", textTransform: "capitalize",
              }}>
                {side}
              </button>
            ))}
          </div>

          {/* Preview image */}
          {(() => {
            const url = previewSide === "front"
              ? (order.mockupUrls.front || order.printFileUrls.front)
              : (order.mockupUrls.back || order.printFileUrls.back);
            return url ? (
              <img src={url} alt={`${previewSide} preview`}
                style={{ width: "100%", borderRadius: 8, border: "1px solid #e5e7eb", background: "#f9fafb" }} />
            ) : (
              <div style={{ padding: "4rem", textAlign: "center", color: "#9ca3af", background: "#f9fafb", borderRadius: 8 }}>
                No {previewSide} image available
              </div>
            );
          })()}

          {/* Download buttons */}
          <div style={{ display: "flex", gap: 8, marginTop: "1rem", flexWrap: "wrap" }}>
            {order.printFileUrls.front && (
              <button type="button" onClick={() => downloadFile(order.printFileUrls.front!, `${order.orderRef}-print-front.png`)}
                style={{ padding: "8px 16px", borderRadius: 8, background: "#4338ca", color: "white", border: "none", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                Download Print (Front)
              </button>
            )}
            {order.printFileUrls.back && (
              <button type="button" onClick={() => downloadFile(order.printFileUrls.back!, `${order.orderRef}-print-back.png`)}
                style={{ padding: "8px 16px", borderRadius: 8, background: "#4338ca", color: "white", border: "none", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                Download Print (Back)
              </button>
            )}
            {order.mockupUrls.front && (
              <button type="button" onClick={() => downloadFile(order.mockupUrls.front!, `${order.orderRef}-mockup-front.png`)}
                style={{ padding: "8px 16px", borderRadius: 8, background: "white", color: "#4338ca", border: "1px solid #4338ca", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                Mockup (Front)
              </button>
            )}
            {order.mockupUrls.back && (
              <button type="button" onClick={() => downloadFile(order.mockupUrls.back!, `${order.orderRef}-mockup-back.png`)}
                style={{ padding: "8px 16px", borderRadius: 8, background: "white", color: "#4338ca", border: "1px solid #4338ca", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                Mockup (Back)
              </button>
            )}
          </div>
        </div>

        {/* Right: Order details + shipping */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {/* Order info */}
          <div style={{ background: "white", borderRadius: 12, padding: "1.25rem", border: "1px solid #e5e7eb" }}>
            <h3 style={{ fontSize: "0.9rem", fontWeight: 700, color: "#1f2937", marginBottom: "1rem" }}>Order Details</h3>
            {[
              ["Product", order.productName],
              ["Color", COLOR_NAMES[order.tshirtColor?.toUpperCase() || ""] || order.tshirtColor || "N/A"],
              ["Size", order.tshirtSize || "N/A"],
              ["Quantity", `${order.quantity}`],
              ["Print cost", `R${order.partnerPrice.toFixed(2)}`],
              ...((order.shippingReimbursement || 0) > 0 ? [["Shipping reimbursement", `R${(order.shippingReimbursement || 0).toFixed(2)}`]] : []),
              ["Total earning", `R${(order.totalEarning || (order.partnerPrice * order.quantity)).toFixed(2)}`],
            ].map(([label, value]) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid #f3f4f6", fontSize: "0.85rem" }}>
                <span style={{ color: "#6b7280" }}>{label}</span>
                <span style={{ fontWeight: 600, color: "#1f2937" }}>{value}</span>
              </div>
            ))}

            {/* Actions */}
            <div style={{ display: "flex", gap: 8, marginTop: "1rem", flexWrap: "wrap" }}>
              {order.status === "assigned" && (
                <button type="button" onClick={() => updateStatus("accepted")}
                  style={{ padding: "8px 20px", borderRadius: 8, background: "#3b82f6", color: "white", border: "none", fontWeight: 600, fontSize: "0.85rem", cursor: "pointer" }}>
                  Accept Order
                </button>
              )}
              {order.status === "accepted" && (
                <button type="button" onClick={() => updateStatus("printing")}
                  style={{ padding: "8px 20px", borderRadius: 8, background: "#8b5cf6", color: "white", border: "none", fontWeight: 600, fontSize: "0.85rem", cursor: "pointer" }}>
                  Start Printing
                </button>
              )}
              {order.status === "printing" && (
                <button type="button" onClick={() => updateStatus("completed")}
                  style={{ padding: "8px 20px", borderRadius: 8, background: "#10b981", color: "white", border: "none", fontWeight: 600, fontSize: "0.85rem", cursor: "pointer" }}>
                  Mark Completed
                </button>
              )}
              <button type="button" onClick={printPackingSlip}
                style={{ padding: "8px 20px", borderRadius: 8, background: "white", color: "#6b7280", border: "1px solid #e5e7eb", fontWeight: 600, fontSize: "0.85rem", cursor: "pointer" }}>
                Print Packing Slip
              </button>
            </div>
          </div>

          {/* Shipping address */}
          <div style={{ background: "white", borderRadius: 12, padding: "1.25rem", border: "1px solid #e5e7eb" }}>
            <h3 style={{ fontSize: "0.9rem", fontWeight: 700, color: "#1f2937", marginBottom: "0.75rem" }}>Shipping Address</h3>
            <div style={{ background: "#f9fafb", padding: "1rem", borderRadius: 8, fontSize: "0.88rem", lineHeight: 1.6 }}>
              <strong>{order.buyerName || "Customer"}</strong><br />
              {order.shippingAddress || "Address not provided"}<br />
              {order.buyerPhone && <>Phone: {order.buyerPhone}</>}
            </div>
            {order.shippingAddress && (
              <button type="button" onClick={() => navigator.clipboard.writeText(order.shippingAddress || "")}
                style={{ marginTop: 8, padding: "4px 12px", borderRadius: 6, background: "white", border: "1px solid #e5e7eb", color: "#6b7280", fontSize: "0.78rem", cursor: "pointer", fontWeight: 600 }}>
                Copy Address
              </button>
            )}
          </div>

          {/* Shipping form */}
          {(order.status === "completed" || order.status === "printing") && !order.trackingNumber && !shippingSuccess && (
            <div style={{ background: "white", borderRadius: 12, padding: "1.25rem", border: "1px solid #e5e7eb" }}>
              <h3 style={{ fontSize: "0.9rem", fontWeight: 700, color: "#1f2937", marginBottom: "0.75rem" }}>Ship Order</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div>
                  <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 }}>Courier</label>
                  <select value={courier} onChange={(e) => setCourier(e.target.value)} style={{
                    width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.88rem",
                  }}>
                    <option value="">Select courier...</option>
                    {COURIERS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 }}>Tracking Number</label>
                  <input type="text" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="Enter tracking number"
                    style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.88rem" }} />
                </div>
                <button type="button" onClick={submitShipping}
                  disabled={!trackingNumber || !courier || shippingLoading}
                  style={{
                    padding: "10px 20px", borderRadius: 8, background: "#10b981", color: "white",
                    border: "none", fontWeight: 700, fontSize: "0.88rem", cursor: "pointer",
                    opacity: (!trackingNumber || !courier || shippingLoading) ? 0.5 : 1,
                  }}>
                  {shippingLoading ? "Shipping..." : "Mark as Shipped"}
                </button>
              </div>
            </div>
          )}

          {/* Shipped confirmation */}
          {(order.trackingNumber || shippingSuccess) && (
            <div style={{ background: "rgba(16,185,129,0.06)", borderRadius: 12, padding: "1.25rem", border: "1px solid rgba(16,185,129,0.2)" }}>
              <h3 style={{ fontSize: "0.9rem", fontWeight: 700, color: "#10b981", marginBottom: "0.5rem" }}>Shipped</h3>
              <div style={{ fontSize: "0.85rem", color: "#065f46" }}>
                Courier: <strong>{order.courier || courier}</strong><br />
                Tracking: <strong>{order.trackingNumber || trackingNumber}</strong>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Responsive */}
      <style>{`
        @media (max-width: 768px) {
          div[style*="grid-template-columns: 1fr 1fr"] { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
