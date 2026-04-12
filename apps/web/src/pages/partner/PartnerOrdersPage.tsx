import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../../lib/api";
import { usePartnerAuth } from "../../context/PartnerAuthContext";
import { QrScanner } from "../../components/QrScanner";

interface PartnerOrder {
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
  shippingAddress: string | null;
  fulfillmentStatus: string | null;
  trackingNumber: string | null;
  courier: string | null;
  printFileUrls: { front: string | null; back: string | null };
  mockupUrls: { front: string | null; back: string | null };
}

const COLOR_NAMES: Record<string, string> = {
  "#FFFFFF": "White", "#1A1A1A": "Black", "#2563EB": "Royal Blue",
  "#DC2626": "Red", "#16A34A": "Green", "#7C3AED": "Purple",
  "#F59E0B": "Gold", "#EC4899": "Pink", "#6B7280": "Grey", "#0891B2": "Teal",
};

const STATUS_COLORS: Record<string, { bg: string; color: string }> = {
  funds_clearing: { bg: "rgba(148,163,184,0.1)", color: "#94a3b8" },
  assigned: { bg: "rgba(245,158,11,0.1)", color: "#f59e0b" },
  accepted: { bg: "rgba(59,130,246,0.1)", color: "#3b82f6" },
  printing: { bg: "rgba(139,92,246,0.1)", color: "#8b5cf6" },
  completed: { bg: "rgba(16,185,129,0.1)", color: "#10b981" },
};

const STATUS_LABELS: Record<string, string> = {
  funds_clearing: "Awaiting Funds",
  assigned: "Assigned",
  accepted: "Accepted",
  printing: "Printing",
  completed: "Completed",
};

export function PartnerOrdersPage() {
  const navigate = useNavigate();
  const { partnerToken, getHeaders, logout } = usePartnerAuth();
  const [orders, setOrders] = useState<PartnerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);
  const [showQrScanner, setShowQrScanner] = useState(false);

  const fetchOrders = useCallback(async () => {
    if (!partnerToken) return;
    try {
      const res = await fetch(`${API_BASE}/partner/orders`, { headers: getHeaders() });
      if (res.status === 401) { logout(); navigate("/partner/login"); return; }
      const data = await res.json();
      setOrders(data.orders || []);
    } catch (err) { console.error("[partner] orders fetch failed:", err); }
    finally { setLoading(false); }
  }, [partnerToken, getHeaders, logout, navigate]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const updateStatus = async (orderId: string, status: string) => {
    try {
      const res = await fetch(`${API_BASE}/partner/orders/${orderId}/status`, {
        method: "PUT", headers: getHeaders(), body: JSON.stringify({ status }),
        credentials: "include",
      });
      if (res.status === 401) { logout(); navigate("/partner/login"); return; }
      if (!res.ok) { console.error("[partner] status update failed:", res.status); return; }
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
    } catch (err) { console.error("[partner] status update error:", err); }
  };

  const bulkAccept = async () => {
    if (selectedIds.size === 0) return;
    setBulkLoading(true);
    try {
      const res = await fetch(`${API_BASE}/partner/orders/bulk-accept`, {
        method: "PUT", headers: getHeaders(),
        body: JSON.stringify({ orderIds: Array.from(selectedIds) }),
        credentials: "include",
      });
      if (res.status === 401) { logout(); navigate("/partner/login"); return; }
      if (!res.ok) { console.error("[partner] bulk accept failed:", res.status); return; }
      setOrders((prev) => prev.map((o) =>
        selectedIds.has(o.id) && o.status === "assigned" ? { ...o, status: "accepted" } : o
      ));
      setSelectedIds(new Set());
    } catch (err) { console.error("[partner] bulk accept error:", err); }
    finally { setBulkLoading(false); }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const filtered = statusFilter === "all" ? orders : orders.filter((o) => o.status === statusFilter);
  const assignedIds = orders.filter((o) => o.status === "assigned").map((o) => o.id);

  const pendingOrders = orders.filter((o) => o.status === "assigned").length;
  const activeOrders = orders.filter((o) => ["accepted", "printing"].includes(o.status)).length;
  const completedOrders = orders.filter((o) => o.status === "completed").length;

  if (loading) return <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>Loading orders...</div>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1f2937", margin: 0 }}>Orders</h1>
        <button
          type="button"
          onClick={() => setShowQrScanner(true)}
          style={{
            padding: "8px 16px", borderRadius: 10, border: "1px solid #e5e7eb",
            background: "white", color: "#374151", fontWeight: 600, fontSize: "0.82rem",
            cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
          }}
        >
          <span style={{ fontSize: "1.1rem" }}>&#128247;</span> Scan QR
        </button>
      </div>

      {showQrScanner && (
        <QrScanner
          onScan={(value) => {
            setShowQrScanner(false);
            // QR code contains order ref — find matching order and navigate
            const match = orders.find((o) => o.orderRef === value || o.orderId === value);
            if (match) {
              navigate(`/partner/dashboard/orders/${match.orderId}`);
            } else {
              navigate(`/partner/dashboard/orders?search=${encodeURIComponent(value)}`);
            }
          }}
          onClose={() => setShowQrScanner(false)}
        />
      )}

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "1rem", marginBottom: "1.5rem" }}>
        {[
          { label: "New", value: pendingOrders, color: "#f59e0b" },
          { label: "In Progress", value: activeOrders, color: "#3b82f6" },
          { label: "Completed", value: completedOrders, color: "#10b981" },
          { label: "Total", value: orders.length, color: "#6b7280" },
        ].map((s) => (
          <div key={s.label} style={{ background: "white", borderRadius: 12, padding: "1rem", border: "1px solid #e5e7eb" }}>
            <div style={{ fontSize: "0.78rem", color: "#9ca3af", marginBottom: 4 }}>{s.label}</div>
            <div style={{ fontSize: "1.5rem", fontWeight: 800, color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Filters + bulk actions */}
      <div style={{ display: "flex", gap: 8, marginBottom: "1rem", flexWrap: "wrap", alignItems: "center" }}>
        {["all", "funds_clearing", "assigned", "accepted", "printing", "completed"].map((f) => (
          <button key={f} type="button" onClick={() => setStatusFilter(f)} style={{
            padding: "6px 14px", borderRadius: 20, border: "1px solid #e5e7eb",
            background: statusFilter === f ? "#4338ca" : "white",
            color: statusFilter === f ? "white" : "#6b7280",
            fontSize: "0.8rem", fontWeight: 600, cursor: "pointer",
          }}>
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}

        {selectedIds.size > 0 && (
          <button type="button" onClick={bulkAccept} disabled={bulkLoading} style={{
            marginLeft: "auto", padding: "6px 16px", borderRadius: 8,
            background: "#3b82f6", color: "white", border: "none",
            fontWeight: 600, fontSize: "0.82rem", cursor: "pointer",
            opacity: bulkLoading ? 0.6 : 1,
          }}>
            {bulkLoading ? "Accepting..." : `Accept Selected (${selectedIds.size})`}
          </button>
        )}
        {statusFilter === "assigned" && assignedIds.length > 0 && selectedIds.size === 0 && (
          <button type="button" onClick={() => setSelectedIds(new Set(assignedIds))} style={{
            marginLeft: "auto", padding: "6px 14px", borderRadius: 8,
            background: "white", color: "#4338ca", border: "1px solid #4338ca",
            fontWeight: 600, fontSize: "0.8rem", cursor: "pointer",
          }}>
            Select All ({assignedIds.length})
          </button>
        )}
      </div>

      {/* Orders list */}
      {filtered.length === 0 ? (
        <div style={{ background: "white", borderRadius: 12, padding: "3rem", textAlign: "center", color: "#9ca3af", border: "1px solid #e5e7eb" }}>
          No orders found.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {filtered.map((order) => {
            const sc = STATUS_COLORS[order.status] || STATUS_COLORS.assigned;
            return (
              <div key={order.id} style={{
                background: "white", borderRadius: 12, padding: "1.25rem",
                border: selectedIds.has(order.id) ? "2px solid #4338ca" : "1px solid #e5e7eb",
                cursor: "pointer", transition: "border-color 0.15s",
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
                  <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    {order.status === "assigned" && (
                      <input type="checkbox" checked={selectedIds.has(order.id)}
                        onChange={() => toggleSelect(order.id)}
                        style={{ marginTop: 4, width: 18, height: 18, accentColor: "#4338ca" }} />
                    )}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "0.95rem", marginBottom: 4, cursor: "pointer" }}
                        onClick={() => navigate(`/partner/dashboard/orders/${order.id}`)}>
                        {order.orderRef}
                      </div>
                      <div style={{ fontSize: "0.85rem", color: "#6b7280" }}>
                        {order.productName} |{" "}
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <span style={{ width: 12, height: 12, borderRadius: 3, background: order.tshirtColor || "#ccc", border: "1px solid #ccc", display: "inline-block" }} />
                          {COLOR_NAMES[order.tshirtColor?.toUpperCase() || ""] || order.tshirtColor}
                        </span>
                        {" "}| Size: {order.tshirtSize} | Qty: {order.quantity}
                      </div>
                      {order.buyerName && (
                        <div style={{ fontSize: "0.82rem", color: "#9ca3af", marginTop: 4 }}>
                          Ship to: {order.buyerName}{order.shippingAddress ? ` — ${order.shippingAddress.slice(0, 60)}...` : ""}
                        </div>
                      )}
                      <div style={{ fontSize: "0.78rem", color: "#9ca3af", marginTop: 2 }}>
                        Assigned: {new Date(order.assignedAt).toLocaleDateString("en-ZA")}
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "#4338ca" }}>
                      R{(order.totalEarning || (order.partnerPrice * order.quantity)).toFixed(2)}
                    </div>
                    {(order.shippingReimbursement || 0) > 0 && (
                      <div style={{ fontSize: "0.72rem", color: "#6b7280", marginTop: 1 }}>
                        Print: R{order.partnerPrice.toFixed(2)} + Ship: R{(order.shippingReimbursement || 0).toFixed(2)}
                      </div>
                    )}
                    <span style={{
                      display: "inline-block", marginTop: 4, padding: "3px 10px",
                      borderRadius: 20, fontSize: "0.75rem", fontWeight: 600,
                      background: sc.bg, color: sc.color,
                    }}>
                      {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: "flex", gap: 8, marginTop: "1rem", flexWrap: "wrap" }}>
                  {order.status === "assigned" && (
                    <button type="button" onClick={() => updateStatus(order.id, "accepted")}
                      style={{ padding: "6px 16px", borderRadius: 8, background: "#3b82f6", color: "white", border: "none", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                      Accept
                    </button>
                  )}
                  {order.status === "accepted" && (
                    <button type="button" onClick={() => updateStatus(order.id, "printing")}
                      style={{ padding: "6px 16px", borderRadius: 8, background: "#8b5cf6", color: "white", border: "none", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                      Start Printing
                    </button>
                  )}
                  {order.status === "printing" && (
                    <button type="button" onClick={() => updateStatus(order.id, "completed")}
                      style={{ padding: "6px 16px", borderRadius: 8, background: "#10b981", color: "white", border: "none", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                      Mark Completed
                    </button>
                  )}
                  <button type="button" onClick={() => navigate(`/partner/dashboard/orders/${order.id}`)}
                    style={{ padding: "6px 16px", borderRadius: 8, background: "white", color: "#4338ca", border: "1px solid #4338ca", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                    View Details
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
