import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../../lib/api";
import { usePartnerAuth } from "../../context/PartnerAuthContext";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts";

interface AnalyticsSummary {
  totalOrders: number;
  completedOrders: number;
  pendingOrders: number;
  activeOrders: number;
  totalEarned: number;
  avgFulfillmentHours: number;
  completionRate: number;
}

interface MonthlyEarning {
  month: string;
  totalEarned: number;
  orderCount: number;
}

export function PartnerAnalyticsPage() {
  const navigate = useNavigate();
  const { partnerToken, getHeaders, logout } = usePartnerAuth();
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [monthly, setMonthly] = useState<MonthlyEarning[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = useCallback(async () => {
    if (!partnerToken) return;
    try {
      const res = await fetch(`${API_BASE}/partner/analytics`, { headers: getHeaders() });
      if (res.status === 401) { logout(); navigate("/partner/login"); return; }
      const data = await res.json();
      setSummary(data.summary);
      setMonthly(data.monthlyEarnings || []);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [partnerToken, getHeaders, logout, navigate]);

  useEffect(() => { fetchAnalytics(); }, [fetchAnalytics]);

  if (loading) return <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>Loading analytics...</div>;

  return (
    <div>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1f2937", marginBottom: "1.5rem" }}>Analytics</h1>

      {/* KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
        {[
          { label: "Total Earned", value: `R${(summary?.totalEarned || 0).toFixed(2)}`, color: "#10b981" },
          { label: "Completion Rate", value: `${(summary?.completionRate || 0).toFixed(1)}%`, color: "#4338ca" },
          { label: "Avg Fulfillment", value: `${(summary?.avgFulfillmentHours || 0).toFixed(1)}h`, color: "#f59e0b" },
          { label: "Total Orders", value: `${summary?.totalOrders || 0}`, color: "#6b7280" },
          { label: "Completed", value: `${summary?.completedOrders || 0}`, color: "#10b981" },
          { label: "In Progress", value: `${summary?.activeOrders || 0}`, color: "#3b82f6" },
        ].map((s) => (
          <div key={s.label} style={{ background: "white", borderRadius: 12, padding: "1.25rem", border: "1px solid #e5e7eb" }}>
            <div style={{ fontSize: "0.78rem", color: "#9ca3af", marginBottom: 4 }}>{s.label}</div>
            <div style={{ fontSize: "1.5rem", fontWeight: 800, color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Monthly Earnings Chart */}
      {monthly.length > 0 && (
        <div style={{ background: "white", borderRadius: 12, padding: "1.5rem", border: "1px solid #e5e7eb", marginBottom: "1.5rem" }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "#1f2937", marginBottom: "1rem" }}>Monthly Earnings</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#6b7280" }} />
              <YAxis tick={{ fontSize: 12, fill: "#6b7280" }} tickFormatter={(v: number) => `R${v}`} />
              <Tooltip formatter={(value: number) => [`R${value.toFixed(2)}`, "Earned"]}
                contentStyle={{ borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.85rem" }} />
              <Bar dataKey="totalEarned" fill="#4338ca" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Monthly Order Count Chart */}
      {monthly.length > 0 && (
        <div style={{ background: "white", borderRadius: 12, padding: "1.5rem", border: "1px solid #e5e7eb" }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "#1f2937", marginBottom: "1rem" }}>Orders per Month</h3>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#6b7280" }} />
              <YAxis tick={{ fontSize: 12, fill: "#6b7280" }} />
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.85rem" }} />
              <Line type="monotone" dataKey="orderCount" stroke="#10b981" strokeWidth={2} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {monthly.length === 0 && (
        <div style={{ background: "white", borderRadius: 12, padding: "3rem", textAlign: "center", color: "#9ca3af", border: "1px solid #e5e7eb" }}>
          No analytics data yet. Complete some orders to see your performance charts.
        </div>
      )}
    </div>
  );
}
