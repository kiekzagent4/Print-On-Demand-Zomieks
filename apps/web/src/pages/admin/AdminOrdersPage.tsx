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
  tracking_number: string | null;
  courier: string | null;
  created_at: string;
  seller_name: string;
  store_slug: string;
};

type OrderNote = {
  id: string;
  note: string;
  created_at: string;
  admin_name: string | null;
};

type OrderEvent = {
  id: string;
  event_type: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
  actor_name: string | null;
};

const STATUSES = ["pending_payment", "paid", "payment_failed", "completed", "shipped", "delivered", "cancelled", "refunded"];
const FULFILLMENT_STATUSES = ["awaiting_payment", "processing", "submitted", "printing", "shipped", "delivered", "cancelled"];

export function AdminOrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [activeTab, setActiveTab] = useState<"orders" | "print-queue">("orders");

  // Batch selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchStatus, setBatchStatus] = useState("");
  const [batchFulfillment, setBatchFulfillment] = useState("");

  // Tracking inputs
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(null);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [courierName, setCourierName] = useState("");

  // Notes modal
  const [notesOrderId, setNotesOrderId] = useState<string | null>(null);
  const [notes, setNotes] = useState<OrderNote[]>([]);
  const [newNote, setNewNote] = useState("");
  const [notesLoading, setNotesLoading] = useState(false);

  // Timeline modal
  const [timelineOrderId, setTimelineOrderId] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<OrderEvent[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(false);

  // Refund modal
  const [refundOrderId, setRefundOrderId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState("");

  const headers = useCallback(() => getAuthHeaders(user), [user]);
  const jsonHeaders = useCallback(() => ({ ...getAuthHeaders(user), "Content-Type": "application/json" }), [user]);

  const load = useCallback(() => {
    setLoading(true);
    fetch(`${API}/admin/orders`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setOrders(data.orders || []))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, [headers]);

  useEffect(() => { load(); }, [load]);

  // ---- Actions ----

  const updateStatus = async (orderId: string, status: string, fulfillmentStatus?: string, tracking?: { trackingNumber?: string; courier?: string }) => {
    await fetch(`${API}/admin/orders/${orderId}/status`, {
      method: "PUT",
      headers: jsonHeaders(),
      body: JSON.stringify({ status, fulfillmentStatus, ...tracking }),
    });
    load();
  };

  const batchUpdate = async () => {
    if (selectedIds.size === 0) return;
    await fetch(`${API}/admin/orders/batch-status`, {
      method: "PUT",
      headers: jsonHeaders(),
      body: JSON.stringify({
        orderIds: [...selectedIds],
        status: batchStatus || undefined,
        fulfillmentStatus: batchFulfillment || undefined,
      }),
    });
    setSelectedIds(new Set());
    setBatchStatus("");
    setBatchFulfillment("");
    load();
  };

  const loadNotes = async (orderId: string) => {
    setNotesOrderId(orderId);
    setNotesLoading(true);
    try {
      const res = await fetch(`${API}/admin/orders/${orderId}/notes`, { headers: headers() });
      const data = await res.json();
      setNotes(data.notes || []);
    } catch { setNotes([]); }
    setNotesLoading(false);
  };

  const addNote = async () => {
    if (!notesOrderId || !newNote.trim()) return;
    await fetch(`${API}/admin/orders/${notesOrderId}/notes`, {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({ note: newNote.trim() }),
    });
    setNewNote("");
    loadNotes(notesOrderId);
  };

  const loadTimeline = async (orderId: string) => {
    setTimelineOrderId(orderId);
    setTimelineLoading(true);
    try {
      const res = await fetch(`${API}/admin/orders/${orderId}/timeline`, { headers: headers() });
      const data = await res.json();
      setTimeline(data.events || []);
    } catch { setTimeline([]); }
    setTimelineLoading(false);
  };

  const refundOrder = async () => {
    if (!refundOrderId || !refundReason.trim()) return;
    await fetch(`${API}/admin/orders/${refundOrderId}/refund`, {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({ reason: refundReason.trim() }),
    });
    setRefundOrderId(null);
    setRefundReason("");
    load();
  };

  /** Download a file via the authenticated admin download endpoint */
  const downloadFileAuth = async (orderId: string, type: string, _fallbackFilename: string) => {
    try {
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API}/admin/orders/${orderId}/download/${type}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert((data as { error?: string }).error || "Download failed.");
        return;
      }
      const data = await res.json() as { url: string; filename: string };
      // Fetch the actual file and download with print-ready filename
      const fileRes = await fetch(data.url);
      if (!fileRes.ok) { alert("Failed to fetch file."); return; }
      const blob = await fileRes.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = data.filename || _fallbackFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      alert("Failed to download file.");
    }
  };

  /** Batch download all print files for selected orders */
  const downloadBatchPrintFiles = async () => {
    if (selectedIds.size === 0) return;
    try {
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API}/admin/orders/download-batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderIds: [...selectedIds] }),
      });
      if (!res.ok) { alert("Batch download failed."); return; }
      const data = await res.json() as { orders: Array<{ files: Record<string, { url: string; filename: string } | null> }> };
      // Download each file sequentially
      for (const order of data.orders) {
        for (const [, file] of Object.entries(order.files)) {
          if (!file) continue;
          try {
            const fileRes = await fetch(file.url);
            if (!fileRes.ok) continue;
            const blob = await fileRes.blob();
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = blobUrl;
            a.download = file.filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(blobUrl);
            await new Promise(r => setTimeout(r, 300)); // Small delay between downloads
          } catch { /* skip failed file */ }
        }
      }
    } catch { alert("Batch download failed."); }
  };

  const downloadMockup = (order: AdminOrder, side: "front" | "back") => {
    const url = side === "front" ? order.mockup_image_url_front : order.mockup_image_url_back;
    if (!url) { alert(`No ${side} mockup available.`); return; }
    const slug = (order.product_name || "design").replace(/\s+/g, "-");
    downloadFileAuth(order.id, `mockup-${side}`, `mockup-${side}-${order.order_ref}-${slug}.png`);
  };

  const downloadPrintFile = (order: AdminOrder, side: "front" | "back") => {
    const url = side === "front" ? order.design_image_url : order.design_image_url_back;
    if (!url) { alert(`No ${side} print file available.`); return; }
    const slug = (order.product_name || "design").replace(/\s+/g, "-");
    downloadFileAuth(order.id, `print-${side}`, `print-A4-${side}-${order.order_ref}-${slug}.png`);
  };

  // ---- Derived data ----
  const filtered = filter === "all" ? orders : orders.filter((o) => o.status === filter);
  const confirmedOrders = orders.filter((o) => o.status !== "pending_payment" && o.status !== "payment_failed");
  const totalRevenue = confirmedOrders.reduce((s, o) => s + (o.subtotal || 0), 0);
  const totalFees = confirmedOrders.reduce((s, o) => s + (o.platform_fee || 0), 0);

  // Print queue: orders in processing/submitted/printing
  const printQueue = orders
    .filter((o) => ["processing", "submitted", "printing"].includes(o.fulfillment_status))
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const processingCount = printQueue.filter((o) => o.fulfillment_status === "processing").length;
  const printingCount = printQueue.filter((o) => o.fulfillment_status === "printing").length;
  const submittedCount = printQueue.filter((o) => o.fulfillment_status === "submitted").length;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const displayedOrders = activeTab === "print-queue" ? printQueue : filtered;
    if (selectedIds.size === displayedOrders.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(displayedOrders.map((o) => o.id)));
    }
  };

  const statusClass = (status: string) =>
    `badge badge--${({ pending_payment: "pending", paid: "paid", payment_failed: "cancelled", completed: "published", shipped: "shipped", delivered: "delivered", cancelled: "cancelled", refunded: "pending" }[status]) ?? "draft"}`;

  const fulfillmentClass = (status: string) =>
    `badge badge--${({ awaiting_payment: "pending", processing: "pending", submitted: "draft", printing: "paid", shipped: "shipped", delivered: "delivered", cancelled: "cancelled" }[status]) ?? "draft"}`;

  const eventIcon = (type: string) => {
    switch (type) {
      case "status_change": return "S";
      case "fulfillment_change": return "F";
      case "tracking_added": return "T";
      case "note_added": return "N";
      case "refund": return "R";
      default: return "E";
    }
  };

  const eventLabel = (e: OrderEvent) => {
    switch (e.event_type) {
      case "status_change":
        return `Status changed from "${e.old_value}" to "${e.new_value}"`;
      case "fulfillment_change":
        return `Fulfillment changed from "${e.old_value}" to "${e.new_value}"`;
      case "tracking_added":
        return `Tracking added: ${e.new_value}`;
      case "note_added":
        return `Note: ${e.new_value}`;
      case "refund":
        return `Order refunded (was "${e.old_value}")`;
      default:
        return e.event_type;
    }
  };

  // ---- Modal backdrop helper ----
  const Modal = ({ onClose, title, children }: { onClose: () => void; title: string; children: React.ReactNode }) => (
    <div style={{ position: "fixed", inset: 0, zIndex: 400, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)", zIndex: 200 }} onClick={onClose} />
      <div style={{
        position: "relative", background: "var(--color-bg, white)", borderRadius: "var(--radius-lg)", padding: "24px",
        maxWidth: 560, width: "90%", maxHeight: "80vh", overflow: "auto",
        boxShadow: "0 16px 48px rgba(0,0,0,0.15)",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: "1.1rem" }}>{title}</h3>
          <button type="button" onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.2rem", color: "var(--color-text-muted)" }}>X</button>
        </div>
        {children}
      </div>
    </div>
  );

  const displayedOrders = activeTab === "print-queue" ? printQueue : filtered;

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
          <div className="stat-card__label">Total Orders</div>
          <div className="stat-card__value">{confirmedOrders.length}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Revenue</div>
          <div className="stat-card__value" style={{ color: "#8b5cf6" }}>R{totalRevenue.toFixed(2)}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: -6, right: -6, fontSize: "1.3rem", opacity: 0.5, width: 40, height: 40, borderRadius: "50%", background: "rgba(6,182,212,0.1)", display: "flex", alignItems: "center", justifyContent: "center" }}>🏦</div>
          <div className="stat-card__label">Platform Fee Revenue</div>
          <div className="stat-card__value" style={{ color: "#06b6d4" }}>R{totalFees.toFixed(2)}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Needs Fulfilment</div>
          <div className="stat-card__value" style={{ color: "#f59e0b" }}>
            {orders.filter((o) => o.status === "paid").length}
          </div>
        </div>
      </div>

      {/* Tab switcher */}
      <div style={{
        display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-4)",
        borderBottom: "2px solid var(--glass-border, #e5e7eb)",
      }}>
        <button
          type="button"
          onClick={() => { setActiveTab("orders"); setSelectedIds(new Set()); }}
          style={{
            padding: "8px 16px", border: "none", cursor: "pointer", fontSize: "0.85rem", fontWeight: 600,
            background: "none", color: activeTab === "orders" ? "var(--color-primary)" : "var(--color-text-muted)",
            borderBottom: activeTab === "orders" ? "2px solid var(--color-primary)" : "2px solid transparent",
            marginBottom: -2,
          }}
        >
          All Orders
        </button>
        <button
          type="button"
          onClick={() => { setActiveTab("print-queue"); setSelectedIds(new Set()); }}
          style={{
            padding: "8px 16px", border: "none", cursor: "pointer", fontSize: "0.85rem", fontWeight: 600,
            background: "none", color: activeTab === "print-queue" ? "var(--color-primary)" : "var(--color-text-muted)",
            borderBottom: activeTab === "print-queue" ? "2px solid var(--color-primary)" : "2px solid transparent",
            marginBottom: -2,
          }}
        >
          Print Queue ({printQueue.length})
        </button>
      </div>

      {/* Print Queue Progress Bar */}
      {activeTab === "print-queue" && printQueue.length > 0 && (
        <div style={{
          display: "flex", gap: "var(--space-3)", marginBottom: "var(--space-4)",
          padding: "12px 16px", background: "rgba(255,255,255,0.5)", borderRadius: "var(--radius-md)",
          border: "1px solid var(--glass-border, #e5e7eb)",
        }}>
          <span style={{ fontSize: "0.82rem", color: "#f59e0b", fontWeight: 600 }}>{processingCount} Processing</span>
          <span style={{ fontSize: "0.82rem", color: "#8b5cf6", fontWeight: 600 }}>{submittedCount} Submitted</span>
          <span style={{ fontSize: "0.82rem", color: "#06b6d4", fontWeight: 600 }}>{printingCount} Printing</span>
          <div style={{ flex: 1, height: 8, borderRadius: 4, background: "#e5e7eb", overflow: "hidden", alignSelf: "center" }}>
            {printQueue.length > 0 && (
              <div style={{
                display: "flex", height: "100%",
              }}>
                <div style={{ width: `${(processingCount / printQueue.length) * 100}%`, background: "#f59e0b" }} />
                <div style={{ width: `${(submittedCount / printQueue.length) * 100}%`, background: "#8b5cf6" }} />
                <div style={{ width: `${(printingCount / printQueue.length) * 100}%`, background: "#06b6d4" }} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filters (only for All Orders tab) */}
      {activeTab === "orders" && (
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
      )}

      {/* Batch action bar */}
      {selectedIds.size > 0 && (
        <div style={{
          display: "flex", alignItems: "center", gap: "var(--space-3)", padding: "10px 16px",
          marginBottom: "var(--space-3)", background: "var(--color-primary)", borderRadius: "var(--radius-md)",
          color: "white", fontSize: "0.85rem", flexWrap: "wrap" as const,
        }}>
          <strong>{selectedIds.size} selected</strong>
          <select value={batchStatus} onChange={(e) => setBatchStatus(e.target.value)}
            style={{ padding: "4px 8px", borderRadius: 4, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.15)", color: "white", fontSize: "0.8rem" }}>
            <option value="">Order status...</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
          </select>
          <select value={batchFulfillment} onChange={(e) => setBatchFulfillment(e.target.value)}
            style={{ padding: "4px 8px", borderRadius: 4, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.15)", color: "white", fontSize: "0.8rem" }}>
            <option value="">Fulfillment...</option>
            {FULFILLMENT_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
          </select>
          <button type="button" onClick={batchUpdate}
            disabled={!batchStatus && !batchFulfillment}
            style={{ padding: "4px 12px", borderRadius: 4, border: "1px solid white", background: "white", color: "var(--color-primary)", fontWeight: 600, cursor: "pointer", fontSize: "0.8rem" }}>
            Apply
          </button>
          <button type="button" onClick={downloadBatchPrintFiles}
            style={{ padding: "4px 12px", borderRadius: 4, border: "1px solid rgba(255,255,255,0.5)", background: "rgba(255,255,255,0.15)", color: "white", fontWeight: 600, cursor: "pointer", fontSize: "0.8rem" }}>
            Download All Print Files
          </button>
          <button type="button" onClick={() => setSelectedIds(new Set())}
            style={{ marginLeft: "auto", background: "none", border: "none", color: "rgba(255,255,255,0.8)", cursor: "pointer", fontSize: "0.8rem" }}>
            Clear
          </button>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
          <div className="spinner" />
        </div>
      ) : displayedOrders.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__icon">{activeTab === "print-queue" ? "🖨️" : "📦"}</div>
          <h3 className="empty-state__title">
            {activeTab === "print-queue" ? "Print queue is empty" : `No orders ${filter !== "all" ? `(${filter})` : ""}`}
          </h3>
        </div>
      ) : (
        <div className="card" style={{ overflow: "auto" }}>
          <table className="order-table responsive-table">
            <thead>
              <tr>
                <th style={{ width: 36 }}>
                  <input type="checkbox" checked={selectedIds.size === displayedOrders.length && displayedOrders.length > 0} onChange={toggleSelectAll} />
                </th>
                <th>Reference</th>
                <th>Seller</th>
                <th>Product</th>
                <th>Color</th>
                <th>Customer</th>
                <th>Total</th>
                <th>Status</th>
                <th>Fulfillment</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {displayedOrders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <input type="checkbox" checked={selectedIds.has(o.id)} onChange={() => toggleSelect(o.id)} />
                  </td>
                  <td data-label="Ref" style={{ fontWeight: 600, fontFamily: "var(--font-mono)", fontSize: "0.78rem" }}>
                    {o.order_ref}
                  </td>
                  <td data-label="Seller" style={{ fontSize: "0.85rem" }}>{o.seller_name || o.store_slug || "—"}</td>
                  <td data-label="Product" style={{ fontSize: "0.85rem" }}>{o.product_name || "—"}</td>
                  <td data-label="Color">
                    <span style={{
                      display: "inline-block", width: 20, height: 20, borderRadius: 4,
                      background: o.tshirt_color || "#fff",
                      border: "1px solid #ccc", verticalAlign: "middle",
                    }} title={o.tshirt_color} />
                  </td>
                  <td data-label="Customer" style={{ fontSize: "0.85rem" }}>{o.buyer_email}</td>
                  <td data-label="Total" style={{ fontWeight: 600 }}>R{(o.subtotal || 0).toFixed(2)}</td>
                  <td data-label="Status"><span className={statusClass(o.status)}>{o.status.replace(/_/g, " ")}</span></td>
                  <td data-label="Fulfillment"><span className={fulfillmentClass(o.fulfillment_status)}>{o.fulfillment_status.replace(/_/g, " ")}</span></td>
                  <td data-label="Date" style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                    {new Date(o.created_at).toLocaleDateString("en-ZA")}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: "var(--space-1)", flexWrap: "wrap", alignItems: "center" }}>
                      {/* Print file buttons */}
                      <button type="button" className="btn-sm btn-outline" onClick={() => downloadMockup(o, "front")} disabled={!o.mockup_image_url_front} title="Download front mockup">
                        Mockup F
                      </button>
                      {o.mockup_image_url_back && (
                        <button type="button" className="btn-sm btn-outline" onClick={() => downloadMockup(o, "back")} title="Download back mockup">
                          Mockup B
                        </button>
                      )}
                      <button type="button" className="btn-sm btn-outline" onClick={() => downloadPrintFile(o, "front")} disabled={!o.design_image_url}
                        style={{ background: "var(--color-primary)", color: "#fff", border: "none" }} title="Download front print file">
                        Print F
                      </button>
                      {o.design_image_url_back && (
                        <button type="button" className="btn-sm btn-outline" onClick={() => downloadPrintFile(o, "back")}
                          style={{ background: "var(--color-primary)", color: "#fff", border: "none" }} title="Download back print file">
                          Print B
                        </button>
                      )}

                      {/* Print queue quick actions */}
                      {activeTab === "print-queue" && o.fulfillment_status === "processing" && (
                        <button type="button" className="btn-sm" onClick={() => updateStatus(o.id, o.status, "printing")}
                          style={{ background: "#8b5cf6", color: "white", border: "none" }}>
                          Start Printing
                        </button>
                      )}
                      {activeTab === "print-queue" && o.fulfillment_status === "printing" && (
                        <button type="button" className="btn-sm" onClick={() => setTrackingOrderId(o.id)}
                          style={{ background: "#06b6d4", color: "white", border: "none" }}>
                          Mark Shipped
                        </button>
                      )}

                      {/* Status dropdown */}
                      <select
                        className="btn-sm btn-outline"
                        value={o.status}
                        onChange={(e) => updateStatus(o.id, e.target.value)}
                        style={{ padding: "4px 8px", fontSize: "0.75rem", background: "transparent", color: "inherit", border: "1px solid var(--glass-border)", borderRadius: "var(--radius-sm)", cursor: "pointer" }}
                      >
                        {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                      </select>

                      {/* Fulfillment dropdown */}
                      <select
                        className="btn-sm btn-outline"
                        value={o.fulfillment_status}
                        onChange={(e) => {
                          if (e.target.value === "shipped") {
                            setTrackingOrderId(o.id);
                          } else {
                            updateStatus(o.id, o.status, e.target.value);
                          }
                        }}
                        style={{ padding: "4px 8px", fontSize: "0.75rem", background: "transparent", color: "inherit", border: "1px solid var(--glass-border)", borderRadius: "var(--radius-sm)", cursor: "pointer" }}
                      >
                        {FULFILLMENT_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                      </select>

                      {/* Tracking info display */}
                      {o.tracking_number && (
                        <span style={{ fontSize: "0.7rem", color: "var(--color-text-muted)", background: "rgba(6,182,212,0.1)", padding: "2px 6px", borderRadius: 4 }}>
                          {o.courier ? `${o.courier}: ` : ""}{o.tracking_number}
                        </span>
                      )}

                      {/* Notes button */}
                      <button type="button" className="btn-sm btn-outline" onClick={() => loadNotes(o.id)} title="Notes"
                        style={{ fontSize: "0.75rem" }}>
                        Notes
                      </button>

                      {/* Timeline button */}
                      <button type="button" className="btn-sm btn-outline" onClick={() => loadTimeline(o.id)} title="Timeline"
                        style={{ fontSize: "0.75rem" }}>
                        Timeline
                      </button>

                      {/* Refund button */}
                      {["paid", "completed", "shipped", "delivered"].includes(o.status) && o.status !== "refunded" && (
                        <button type="button" className="btn-sm" onClick={() => { setRefundOrderId(o.id); setRefundReason(""); }}
                          style={{ background: "#ef4444", color: "white", border: "none", fontSize: "0.75rem" }}>
                          Refund
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tracking Input Modal */}
      {trackingOrderId && (
        <Modal title="Shipping Details" onClose={() => setTrackingOrderId(null)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>Courier Name</label>
            <input type="text" value={courierName} onChange={(e) => setCourierName(e.target.value)} placeholder="e.g. The Courier Guy, Aramex"
              style={{ padding: "8px 12px", borderRadius: 6, border: "1px solid var(--glass-border, #d1d5db)", fontSize: "0.9rem" }} />
            <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>Tracking Number</label>
            <input type="text" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} placeholder="e.g. TCG123456789"
              style={{ padding: "8px 12px", borderRadius: 6, border: "1px solid var(--glass-border, #d1d5db)", fontSize: "0.9rem" }} />
            <button type="button" className="btn" onClick={() => {
              updateStatus(trackingOrderId, "shipped", "shipped", {
                trackingNumber: trackingNumber || undefined,
                courier: courierName || undefined,
              });
              setTrackingOrderId(null);
              setTrackingNumber("");
              setCourierName("");
            }} style={{ marginTop: 8 }}>
              Mark as Shipped
            </button>
          </div>
        </Modal>
      )}

      {/* Notes Modal */}
      {notesOrderId && (
        <Modal title="Order Notes" onClose={() => setNotesOrderId(null)}>
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            <input type="text" value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="Add a note..."
              style={{ flex: 1, padding: "8px 12px", borderRadius: 6, border: "1px solid var(--glass-border, #d1d5db)", fontSize: "0.85rem" }}
              onKeyDown={(e) => { if (e.key === "Enter") addNote(); }} />
            <button type="button" className="btn btn-sm" onClick={addNote} disabled={!newNote.trim()}>Add</button>
          </div>
          {notesLoading ? (
            <div style={{ textAlign: "center", padding: 16 }}><div className="spinner" /></div>
          ) : notes.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", textAlign: "center" }}>No notes yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {notes.map((n) => (
                <div key={n.id} style={{ padding: "8px 12px", background: "rgba(0,0,0,0.03)", borderRadius: 6, fontSize: "0.85rem" }}>
                  <div style={{ fontWeight: 600, fontSize: "0.78rem", color: "var(--color-text-muted)", marginBottom: 4 }}>
                    {n.admin_name || "Admin"} &middot; {new Date(n.created_at).toLocaleString("en-ZA")}
                  </div>
                  <div>{n.note}</div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {/* Timeline Modal */}
      {timelineOrderId && (
        <Modal title="Order Timeline" onClose={() => setTimelineOrderId(null)}>
          {timelineLoading ? (
            <div style={{ textAlign: "center", padding: 16 }}><div className="spinner" /></div>
          ) : timeline.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", textAlign: "center" }}>No events yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 0, position: "relative" }}>
              {/* Vertical line */}
              <div style={{ position: "absolute", left: 14, top: 12, bottom: 12, width: 2, background: "var(--glass-border, #e5e7eb)" }} />
              {timeline.map((e) => (
                <div key={e.id} style={{
                  display: "flex", gap: 12, padding: "8px 0", position: "relative",
                  color: e.event_type === "refund" ? "#ef4444" : "inherit",
                }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: "0.7rem", fontWeight: 700, flexShrink: 0, zIndex: 1,
                    background: e.event_type === "refund" ? "#fef2f2" : e.event_type === "note_added" ? "#fffbeb" : "rgba(99,102,241,0.1)",
                    color: e.event_type === "refund" ? "#ef4444" : e.event_type === "note_added" ? "#f59e0b" : "#6366f1",
                    border: `2px solid ${e.event_type === "refund" ? "#fecaca" : e.event_type === "note_added" ? "#fde68a" : "#c7d2fe"}`,
                  }}>
                    {eventIcon(e.event_type)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "0.85rem" }}>{eventLabel(e)}</div>
                    <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", marginTop: 2 }}>
                      {e.actor_name || "System"} &middot; {new Date(e.created_at).toLocaleString("en-ZA")}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {/* Refund Modal */}
      {refundOrderId && (
        <Modal title="Refund Order" onClose={() => setRefundOrderId(null)}>
          <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", marginBottom: 12 }}>
            This will refund the order, deduct from the seller's balance, and notify the buyer.
          </p>
          <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Reason for refund</label>
          <textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Enter refund reason..."
            rows={3} style={{ width: "100%", padding: "8px 12px", borderRadius: 6, border: "1px solid var(--glass-border, #d1d5db)", fontSize: "0.85rem", resize: "vertical" }} />
          <div style={{ display: "flex", gap: 8, marginTop: 16, justifyContent: "flex-end" }}>
            <button type="button" className="btn-outline btn-sm" onClick={() => setRefundOrderId(null)}>Cancel</button>
            <button type="button" className="btn btn-sm" onClick={refundOrder} disabled={!refundReason.trim()}
              style={{ background: "#ef4444", color: "white" }}>
              Confirm Refund
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
