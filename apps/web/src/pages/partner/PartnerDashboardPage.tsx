import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../../lib/api";

interface PartnerOrder {
  id: string;
  order_ref: string;
  product_name: string;
  tshirt_color: string;
  tshirt_size: string;
  quantity: number;
  partner_price: number;
  status: string;
  assigned_at: string;
  print_front_url?: string;
  print_back_url?: string;
}

interface PartnerBalance {
  totalEarned: number;
  totalPaid: number;
  balanceOwed: number;
}

interface PartnerPayment {
  id: string;
  amount: number;
  status: string;
  reference: string | null;
  created_at: string;
  paid_at: string | null;
}

const COLOR_NAMES: Record<string, string> = {
  "#FFFFFF": "White", "#1A1A1A": "Black", "#2563EB": "Royal Blue",
  "#DC2626": "Red", "#16A34A": "Green", "#7C3AED": "Purple",
  "#F59E0B": "Gold", "#EC4899": "Pink", "#6B7280": "Grey", "#0891B2": "Teal",
};

function getPartnerHeaders() {
  const token = localStorage.getItem("partner_token");
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

export function PartnerDashboardPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<PartnerOrder[]>([]);
  const [balance, setBalance] = useState<PartnerBalance | null>(null);
  const [payments, setPayments] = useState<PartnerPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"orders" | "payments">("orders");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const partnerName = localStorage.getItem("partner_name") || "Partner";

  useEffect(() => {
    const token = localStorage.getItem("partner_token");
    if (!token) {
      navigate("/partner/login");
      return;
    }
    fetchData();
  }, [navigate]);

  const fetchData = async () => {
    try {
      const headers = getPartnerHeaders();
      const [ordersRes, balanceRes, paymentsRes] = await Promise.all([
        fetch(`${API_BASE}/partner/orders`, { headers }),
        fetch(`${API_BASE}/partner/balance`, { headers }),
        fetch(`${API_BASE}/partner/payments`, { headers }),
      ]);

      if (ordersRes.status === 401 || balanceRes.status === 401) {
        localStorage.removeItem("partner_token");
        navigate("/partner/login");
        return;
      }

      const ordersData = await ordersRes.json();
      const balanceData = await balanceRes.json();
      const paymentsData = await paymentsRes.json();

      setOrders(ordersData.orders || []);
      setBalance(balanceData);
      setPayments(paymentsData.payments || []);
    } catch {
      // handle silently
    } finally {
      setLoading(false);
    }
  };

  const updateOrderStatus = async (orderId: string, status: string) => {
    try {
      await fetch(`${API_BASE}/partner/orders/${orderId}/status`, {
        method: "PUT",
        headers: getPartnerHeaders(),
        body: JSON.stringify({ status }),
      });
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status } : o))
      );
    } catch {
      // handle silently
    }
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
    } catch {
      // handle silently
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("partner_token");
    localStorage.removeItem("partner_name");
    localStorage.removeItem("partner_id");
    navigate("/partner/login");
  };

  const filteredOrders = statusFilter === "all"
    ? orders
    : orders.filter((o) => o.status === statusFilter);

  const pendingOrders = orders.filter((o) => o.status === "assigned").length;
  const activeOrders = orders.filter((o) => ["accepted", "printing"].includes(o.status)).length;
  const completedOrders = orders.filter((o) => o.status === "completed").length;

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f9fafb" }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#f9fafb" }}>
      {/* Header */}
      <header style={{
        background: "white", borderBottom: "1px solid #e5e7eb",
        padding: "1rem 2rem", display: "flex", alignItems: "center", justifyContent: "space-between",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: "1.3rem", fontWeight: 800, background: "linear-gradient(135deg, #4338ca, #7c3aed)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Zomieks
          </span>
          <span style={{ fontSize: "0.82rem", color: "#9ca3af", borderLeft: "1px solid #e5e7eb", paddingLeft: 12 }}>
            Partner Portal
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: "0.88rem", color: "#6b7280" }}>
            Welcome, <strong>{partnerName}</strong>
          </span>
          <button type="button" onClick={handleLogout} style={{
            padding: "6px 16px", borderRadius: 8, background: "none",
            border: "1px solid #e5e7eb", color: "#6b7280", fontSize: "0.82rem",
            cursor: "pointer", fontWeight: 600,
          }}>
            Sign Out
          </button>
        </div>
      </header>

      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "2rem" }}>
        {/* Stats */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
          <div style={{ background: "white", borderRadius: 14, padding: "1.25rem", boxShadow: "0 1px 3px rgba(0,0,0,0.04)", border: "1px solid #e5e7eb" }}>
            <div style={{ fontSize: "0.82rem", color: "#9ca3af", marginBottom: 4 }}>New Orders</div>
            <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "#f59e0b" }}>{pendingOrders}</div>
          </div>
          <div style={{ background: "white", borderRadius: 14, padding: "1.25rem", boxShadow: "0 1px 3px rgba(0,0,0,0.04)", border: "1px solid #e5e7eb" }}>
            <div style={{ fontSize: "0.82rem", color: "#9ca3af", marginBottom: 4 }}>In Progress</div>
            <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "#3b82f6" }}>{activeOrders}</div>
          </div>
          <div style={{ background: "white", borderRadius: 14, padding: "1.25rem", boxShadow: "0 1px 3px rgba(0,0,0,0.04)", border: "1px solid #e5e7eb" }}>
            <div style={{ fontSize: "0.82rem", color: "#9ca3af", marginBottom: 4 }}>Completed</div>
            <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "#10b981" }}>{completedOrders}</div>
          </div>
          <div style={{ background: "white", borderRadius: 14, padding: "1.25rem", boxShadow: "0 1px 3px rgba(0,0,0,0.04)", border: "1px solid #e5e7eb" }}>
            <div style={{ fontSize: "0.82rem", color: "#9ca3af", marginBottom: 4 }}>Balance Owed</div>
            <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "#7c3aed" }}>
              R{(balance?.balanceOwed || 0).toFixed(2)}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 4, marginBottom: "1.5rem", background: "white", borderRadius: 12, padding: 4, border: "1px solid #e5e7eb", width: "fit-content" }}>
          {(["orders", "payments"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              style={{
                padding: "8px 20px", borderRadius: 8, border: "none",
                background: activeTab === tab ? "#4338ca" : "transparent",
                color: activeTab === tab ? "white" : "#6b7280",
                fontWeight: 600, fontSize: "0.85rem", cursor: "pointer",
                transition: "all 0.2s",
              }}
            >
              {tab === "orders" ? "Orders" : "Payments"}
            </button>
          ))}
        </div>

        {activeTab === "orders" && (
          <>
            {/* Filter */}
            <div style={{ display: "flex", gap: 8, marginBottom: "1rem", flexWrap: "wrap" }}>
              {["all", "assigned", "accepted", "printing", "completed"].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStatusFilter(f)}
                  style={{
                    padding: "6px 14px", borderRadius: 20, border: "1px solid #e5e7eb",
                    background: statusFilter === f ? "#4338ca" : "white",
                    color: statusFilter === f ? "white" : "#6b7280",
                    fontSize: "0.8rem", fontWeight: 600, cursor: "pointer",
                  }}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>

            {/* Orders List */}
            {filteredOrders.length === 0 ? (
              <div style={{ background: "white", borderRadius: 14, padding: "3rem", textAlign: "center", color: "#9ca3af", border: "1px solid #e5e7eb" }}>
                No orders found.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {filteredOrders.map((order) => (
                  <div key={order.id} style={{
                    background: "white", borderRadius: 14, padding: "1.25rem",
                    border: "1px solid #e5e7eb", boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "0.95rem", marginBottom: 4 }}>
                          {order.order_ref}
                        </div>
                        <div style={{ fontSize: "0.85rem", color: "#6b7280" }}>
                          {order.product_name} |
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, marginLeft: 4 }}>
                            <span style={{ width: 12, height: 12, borderRadius: 3, background: order.tshirt_color, border: "1px solid #ccc", display: "inline-block" }} />
                            {COLOR_NAMES[order.tshirt_color?.toUpperCase()] || order.tshirt_color}
                          </span>
                          {" "}| Size: {order.tshirt_size} | Qty: {order.quantity}
                        </div>
                        <div style={{ fontSize: "0.82rem", color: "#9ca3af", marginTop: 4 }}>
                          Assigned: {new Date(order.assigned_at).toLocaleDateString("en-ZA")}
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "#4338ca" }}>
                          R{(order.partner_price * order.quantity).toFixed(2)}
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "#9ca3af" }}>
                          R{order.partner_price.toFixed(2)} each
                        </div>
                        <span style={{
                          display: "inline-block", marginTop: 4, padding: "3px 10px",
                          borderRadius: 20, fontSize: "0.75rem", fontWeight: 600,
                          background: order.status === "completed" ? "rgba(16,185,129,0.1)" :
                                     order.status === "assigned" ? "rgba(245,158,11,0.1)" :
                                     "rgba(59,130,246,0.1)",
                          color: order.status === "completed" ? "#10b981" :
                                 order.status === "assigned" ? "#f59e0b" : "#3b82f6",
                        }}>
                          {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                        </span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div style={{ display: "flex", gap: 8, marginTop: "1rem", flexWrap: "wrap" }}>
                      {order.status === "assigned" && (
                        <button type="button" onClick={() => updateOrderStatus(order.id, "accepted")}
                          style={{ padding: "6px 16px", borderRadius: 8, background: "#3b82f6", color: "white", border: "none", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                          Accept Order
                        </button>
                      )}
                      {order.status === "accepted" && (
                        <button type="button" onClick={() => updateOrderStatus(order.id, "printing")}
                          style={{ padding: "6px 16px", borderRadius: 8, background: "#8b5cf6", color: "white", border: "none", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                          Start Printing
                        </button>
                      )}
                      {order.status === "printing" && (
                        <button type="button" onClick={() => updateOrderStatus(order.id, "completed")}
                          style={{ padding: "6px 16px", borderRadius: 8, background: "#10b981", color: "white", border: "none", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                          Mark Completed
                        </button>
                      )}
                      {order.print_front_url && (
                        <button type="button" onClick={() => downloadFile(order.print_front_url!, `${order.order_ref}-front.png`)}
                          style={{ padding: "6px 16px", borderRadius: 8, background: "white", color: "#4338ca", border: "1px solid #4338ca", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                          Download Front
                        </button>
                      )}
                      {order.print_back_url && (
                        <button type="button" onClick={() => downloadFile(order.print_back_url!, `${order.order_ref}-back.png`)}
                          style={{ padding: "6px 16px", borderRadius: 8, background: "white", color: "#4338ca", border: "1px solid #4338ca", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                          Download Back
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === "payments" && (
          <div style={{ background: "white", borderRadius: 14, border: "1px solid #e5e7eb", overflow: "hidden" }}>
            {/* Balance Summary */}
            <div style={{ padding: "1.5rem", borderBottom: "1px solid #e5e7eb", display: "flex", gap: "2rem", flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: "0.82rem", color: "#9ca3af" }}>Total Earned</div>
                <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#10b981" }}>R{(balance?.totalEarned || 0).toFixed(2)}</div>
              </div>
              <div>
                <div style={{ fontSize: "0.82rem", color: "#9ca3af" }}>Total Paid</div>
                <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#3b82f6" }}>R{(balance?.totalPaid || 0).toFixed(2)}</div>
              </div>
              <div>
                <div style={{ fontSize: "0.82rem", color: "#9ca3af" }}>Outstanding Balance</div>
                <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#7c3aed" }}>R{(balance?.balanceOwed || 0).toFixed(2)}</div>
              </div>
            </div>

            {/* Payments List */}
            {payments.length === 0 ? (
              <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>
                No payments recorded yet.
              </div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#f9fafb" }}>
                    <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Date</th>
                    <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Amount</th>
                    <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Reference</th>
                    <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id} style={{ borderTop: "1px solid #f3f4f6" }}>
                      <td style={{ padding: "0.75rem 1rem", fontSize: "0.85rem" }}>
                        {new Date(p.created_at).toLocaleDateString("en-ZA")}
                      </td>
                      <td style={{ padding: "0.75rem 1rem", fontSize: "0.85rem", fontWeight: 700 }}>
                        R{p.amount.toFixed(2)}
                      </td>
                      <td style={{ padding: "0.75rem 1rem", fontSize: "0.85rem", color: "#6b7280" }}>
                        {p.reference || "-"}
                      </td>
                      <td style={{ padding: "0.75rem 1rem" }}>
                        <span style={{
                          padding: "3px 10px", borderRadius: 20, fontSize: "0.75rem", fontWeight: 600,
                          background: p.status === "paid" ? "rgba(16,185,129,0.1)" : "rgba(245,158,11,0.1)",
                          color: p.status === "paid" ? "#10b981" : "#f59e0b",
                        }}>
                          {p.status.charAt(0).toUpperCase() + p.status.slice(1)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
