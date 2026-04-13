import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { API_BASE, authFetch } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";

type AffiliateStats = {
  referralCode: string;
  referralLink: string;
  totalReferred: number;
  totalSubscribed: number;
  totalEarnings: number;
  commissionFlat: number;
  recentCommissions: Array<{ id: string; referredName: string; amount: number; date: string }>;
};

export function AffiliatePage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<AffiliateStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    authFetch(`${API_BASE}/seller/affiliate/stats`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data) setStats(data); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const copyLink = useCallback(() => {
    if (!stats) return;
    navigator.clipboard.writeText(stats.referralLink).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [stats]);

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "4rem" }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!stats) {
    return (
      <div style={{ textAlign: "center", padding: "4rem", color: "#9ca3af" }}>
        <p>Unable to load affiliate data. Please try again.</p>
      </div>
    );
  }

  const conversionRate = stats.totalReferred > 0
    ? Math.round((stats.totalSubscribed / stats.totalReferred) * 100)
    : 0;

  return (
    <>
      {/* Hero */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="card"
        style={{
          marginBottom: "var(--space-6)",
          background: "linear-gradient(135deg, #7c3aed, #6366f1)",
          color: "#fff",
          padding: "2rem",
          borderRadius: 16,
        }}
      >
        <h2 style={{ margin: "0 0 8px", fontSize: "1.4rem", fontWeight: 800 }}>Affiliate Program</h2>
        <p style={{ margin: "0 0 20px", fontSize: "0.9rem", opacity: 0.9 }}>
          Earn <strong>R{stats.commissionFlat}/month</strong> for every seller you refer who subscribes to Pro.
          Recurring passive income — you earn every month they stay subscribed.
        </p>

        {/* Referral link */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input type="text" readOnly value={stats.referralLink}
            style={{
              flex: 1, minWidth: 200, padding: "10px 14px", borderRadius: 10,
              border: "1px solid rgba(255,255,255,0.3)", fontSize: "0.85rem",
              background: "rgba(255,255,255,0.15)", color: "#fff",
            }} />
          <button type="button" onClick={copyLink}
            style={{
              padding: "10px 20px", borderRadius: 10, border: "none",
              background: copied ? "#10b981" : "#fff", color: copied ? "#fff" : "#7c3aed",
              fontWeight: 700, fontSize: "0.85rem", cursor: "pointer",
              transition: "all 0.2s",
            }}>
            {copied ? "Copied!" : "Copy Link"}
          </button>
        </div>
      </motion.div>

      {/* Stats Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16, marginBottom: "var(--space-6)" }}>
        {[
          { label: "People Referred", value: String(stats.totalReferred), color: "#6366f1", icon: "👥" },
          { label: "Pro Subscriptions", value: String(stats.totalSubscribed), color: "#10b981", icon: "👑" },
          { label: "Total Earned", value: `R${stats.totalEarnings.toFixed(2)}`, color: "#10b981", icon: "💰" },
          { label: "Monthly Per Referral", value: `R${stats.commissionFlat}`, color: "#7c3aed", icon: "🔄" },
          { label: "Conversion Rate", value: `${conversionRate}%`, color: "#f59e0b", icon: "📈" },
        ].map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + i * 0.05 }}
            className="card"
            style={{ textAlign: "center", padding: "1.5rem" }}
          >
            <div style={{ fontSize: "1.5rem", marginBottom: 8 }}>{s.icon}</div>
            <div style={{ fontSize: "1.5rem", fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: "0.78rem", color: "#6b7280", marginTop: 4 }}>{s.label}</div>
          </motion.div>
        ))}
      </div>

      {/* How it works */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="card"
        style={{ marginBottom: "var(--space-6)" }}
      >
        <h3 style={{ margin: "0 0 16px", fontSize: "1rem", fontWeight: 700 }}>How It Works</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
          {[
            { step: "1", title: "Share Your Link", desc: "Send your referral link to other sellers or entrepreneurs" },
            { step: "2", title: "They Sign Up", desc: "When they register using your link, they're linked to you" },
            { step: "3", title: "They Go Pro", desc: "When they subscribe to the Pro plan, you earn commission" },
            { step: "4", title: "Earn Monthly", desc: `You receive R${stats.commissionFlat} every month they stay on Pro` },
          ].map((s) => (
            <div key={s.step} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <div style={{
                width: 32, height: 32, borderRadius: "50%", flexShrink: 0,
                background: "linear-gradient(135deg, #7c3aed, #6366f1)",
                color: "#fff", fontWeight: 800, fontSize: "0.85rem",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>{s.step}</div>
              <div>
                <div style={{ fontWeight: 600, fontSize: "0.88rem", marginBottom: 2 }}>{s.title}</div>
                <div style={{ fontSize: "0.78rem", color: "#6b7280", lineHeight: 1.4 }}>{s.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Share buttons */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="card"
        style={{ marginBottom: "var(--space-6)" }}
      >
        <h3 style={{ margin: "0 0 12px", fontSize: "1rem", fontWeight: 700 }}>Share Your Link</h3>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {(() => {
            const text = encodeURIComponent(`Join Zomieks and start your own t-shirt business! Use my link: ${stats.referralLink}`);
            return (
              <>
                <a href={`https://wa.me/?text=${text}`} target="_blank" rel="noopener noreferrer"
                  style={{ padding: "8px 18px", borderRadius: 8, background: "#25D366", color: "#fff", fontWeight: 600, fontSize: "0.82rem", textDecoration: "none" }}>
                  WhatsApp
                </a>
                <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(stats.referralLink)}`} target="_blank" rel="noopener noreferrer"
                  style={{ padding: "8px 18px", borderRadius: 8, background: "#1877F2", color: "#fff", fontWeight: 600, fontSize: "0.82rem", textDecoration: "none" }}>
                  Facebook
                </a>
                <a href={`https://twitter.com/intent/tweet?text=${text}`} target="_blank" rel="noopener noreferrer"
                  style={{ padding: "8px 18px", borderRadius: 8, background: "#1DA1F2", color: "#fff", fontWeight: 600, fontSize: "0.82rem", textDecoration: "none" }}>
                  Twitter
                </a>
              </>
            );
          })()}
        </div>
      </motion.div>

      {/* Recent commissions */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
        className="card"
      >
        <h3 style={{ margin: "0 0 16px", fontSize: "1rem", fontWeight: 700 }}>Commission History</h3>
        {stats.recentCommissions.length > 0 ? (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                  <th style={{ textAlign: "left", padding: "8px 12px", fontWeight: 600, color: "#6b7280", fontSize: "0.75rem", textTransform: "uppercase" }}>Seller</th>
                  <th style={{ textAlign: "right", padding: "8px 12px", fontWeight: 600, color: "#6b7280", fontSize: "0.75rem", textTransform: "uppercase" }}>Amount</th>
                  <th style={{ textAlign: "right", padding: "8px 12px", fontWeight: 600, color: "#6b7280", fontSize: "0.75rem", textTransform: "uppercase" }}>Date</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentCommissions.map((c) => (
                  <tr key={c.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "10px 12px" }}>{c.referredName}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 600, color: "#10b981" }}>+R{c.amount.toFixed(2)}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", color: "#9ca3af" }}>{new Date(c.date).toLocaleDateString("en-ZA")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ textAlign: "center", padding: "2rem", color: "#9ca3af" }}>
            <div style={{ fontSize: "2rem", marginBottom: 8 }}>💸</div>
            <p style={{ fontSize: "0.88rem" }}>No commissions yet. Share your link to start earning!</p>
          </div>
        )}
      </motion.div>
    </>
  );
}
