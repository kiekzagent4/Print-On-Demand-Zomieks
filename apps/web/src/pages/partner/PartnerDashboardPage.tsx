import { useState, useEffect, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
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
  assignedAt: string;
}

interface PartnerBalance {
  totalEarned: number;
  totalPaid: number;
  pendingWithdrawals: number;
  balanceOwed: number;
  availableForWithdrawal: number;
}

export function PartnerDashboardPage() {
  const navigate = useNavigate();
  const { partnerToken, getHeaders, logout, loading: authLoading } = usePartnerAuth();
  const [orders, setOrders] = useState<PartnerOrder[]>([]);
  const [balance, setBalance] = useState<PartnerBalance | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!partnerToken) { navigate("/partner/login"); return; }
  }, [navigate, partnerToken, authLoading]);

  const fetchData = useCallback(async () => {
    if (!partnerToken) return;
    try {
      const headers = getHeaders();
      const [ordersRes, balanceRes] = await Promise.all([
        fetch(`${API_BASE}/partner/orders`, { headers }),
        fetch(`${API_BASE}/partner/balance`, { headers }),
      ]);
      if (ordersRes.status === 401) { logout(); navigate("/partner/login"); return; }
      const [ordersData, balanceData] = await Promise.all([ordersRes.json(), balanceRes.json()]);
      setOrders(ordersData.orders || []);
      setBalance(balanceData);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [partnerToken, getHeaders, logout, navigate]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const pendingOrders = orders.filter((o) => o.status === "assigned").length;
  const activeOrders = orders.filter((o) => ["accepted", "printing"].includes(o.status)).length;
  const completedOrders = orders.filter((o) => o.status === "completed").length;
  const recentOrders = orders.filter((o) => ["assigned", "accepted", "printing"].includes(o.status)).slice(0, 5);

  if (loading) return <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>Loading...</div>;

  return (
    <div>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1f2937", marginBottom: "1.5rem" }}>Dashboard Overview</h1>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
        {[
          { label: "New Orders", value: pendingOrders, color: "#f59e0b" },
          { label: "In Progress", value: activeOrders, color: "#3b82f6" },
          { label: "Completed", value: completedOrders, color: "#10b981" },
          { label: "Balance Owed", value: `R${(balance?.balanceOwed || 0).toFixed(2)}`, color: "#7c3aed" },
        ].map((s) => (
          <div key={s.label} style={{ background: "white", borderRadius: 12, padding: "1.25rem", border: "1px solid #e5e7eb" }}>
            <div style={{ fontSize: "0.78rem", color: "#9ca3af", marginBottom: 4 }}>{s.label}</div>
            <div style={{ fontSize: "1.5rem", fontWeight: 800, color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
        {/* Recent orders needing attention */}
        <div style={{ background: "white", borderRadius: 12, padding: "1.5rem", border: "1px solid #e5e7eb" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
            <h2 style={{ fontSize: "1rem", fontWeight: 700, color: "#1f2937", margin: 0 }}>Orders Needing Attention</h2>
            <Link to="/partner/dashboard/orders" style={{ fontSize: "0.82rem", color: "#4338ca", fontWeight: 600, textDecoration: "none" }}>
              View All &rarr;
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <div style={{ padding: "2rem", textAlign: "center", color: "#9ca3af", fontSize: "0.88rem" }}>
              All caught up! No pending orders.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {recentOrders.map((order) => (
                <div key={order.id} onClick={() => navigate(`/partner/dashboard/orders/${order.id}`)}
                  style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                    padding: "10px 12px", borderRadius: 8, background: "#f9fafb", cursor: "pointer",
                    transition: "background 0.15s",
                  }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>{order.orderRef}</div>
                    <div style={{ fontSize: "0.78rem", color: "#6b7280" }}>
                      {order.productName} | Qty: {order.quantity}
                    </div>
                  </div>
                  <span style={{
                    padding: "3px 10px", borderRadius: 20, fontSize: "0.72rem", fontWeight: 600,
                    background: order.status === "assigned" ? "rgba(245,158,11,0.1)" : "rgba(59,130,246,0.1)",
                    color: order.status === "assigned" ? "#f59e0b" : "#3b82f6",
                  }}>
                    {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick links */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {/* Balance widget */}
          <div style={{ background: "linear-gradient(135deg, #4338ca, #6366f1)", borderRadius: 12, padding: "1.5rem", color: "white" }}>
            <div style={{ fontSize: "0.82rem", opacity: 0.8, marginBottom: 4 }}>Available for Withdrawal</div>
            <div style={{ fontSize: "2rem", fontWeight: 900, marginBottom: 8 }}>
              R{(balance?.availableForWithdrawal || 0).toFixed(2)}
            </div>
            <Link to="/partner/dashboard/finances" style={{
              display: "inline-block", padding: "8px 20px", borderRadius: 8,
              background: "rgba(255,255,255,0.2)", color: "white", fontWeight: 600,
              fontSize: "0.85rem", textDecoration: "none",
            }}>
              View Finances &rarr;
            </Link>
          </div>

          {/* Quick nav */}
          <div style={{ background: "white", borderRadius: 12, padding: "1.5rem", border: "1px solid #e5e7eb" }}>
            <h3 style={{ fontSize: "0.9rem", fontWeight: 700, color: "#1f2937", marginBottom: "1rem" }}>Quick Links</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {[
                { to: "/partner/dashboard/orders", label: "Manage Orders", desc: "Accept, print, and track orders" },
                { to: "/partner/dashboard/shipping", label: "Shipping", desc: "Add tracking and ship orders" },
                { to: "/partner/dashboard/analytics", label: "Analytics", desc: "View your performance stats" },
                { to: "/partner/dashboard/settings", label: "Settings", desc: "Update profile and banking details" },
              ].map((link) => (
                <Link key={link.to} to={link.to} style={{
                  display: "block", padding: "10px 12px", borderRadius: 8, background: "#f9fafb",
                  textDecoration: "none", transition: "background 0.15s",
                }}>
                  <div style={{ fontWeight: 600, fontSize: "0.88rem", color: "#1f2937" }}>{link.label}</div>
                  <div style={{ fontSize: "0.78rem", color: "#9ca3af" }}>{link.desc}</div>
                </Link>
              ))}
            </div>
          </div>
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
