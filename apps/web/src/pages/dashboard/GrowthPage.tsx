import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useDashboard } from "../../context/DashboardContext";
import { API_BASE } from "../../lib/api";
import { getAuthHeaders } from "../../context/AuthContext";

/* ---- Types -------------------------------------------------------- */

type ReferredCommission = {
  orderRef: string;
  saleAmount: number;
  commission: number;
  date: string;
};

type ReferredSeller = {
  id: string;
  name: string;
  storeSlug: string;
  joinedAt: string;
  rewardWindowEnds: string;
  isActive: boolean;
  daysRemaining: number;
  totalSales: number;
  totalEarnings: number;
  recentCommissions: ReferredCommission[];
};

type ReferralDetails = {
  referralCode: string | null;
  lifetimeEarnings: number;
  activeReferrals: number;
  totalReferredSales: number;
  referredSellers: ReferredSeller[];
};

/* ---- Helpers ------------------------------------------------------ */

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? "1 month ago" : `${months} months ago`;
}

function getInitial(name: string): string {
  return (name || "?")[0].toUpperCase();
}

const GRADIENT_PAIRS = [
  ["#7c3aed", "#c084fc"],
  ["#ec4899", "#f9a8d4"],
  ["#3b82f6", "#93c5fd"],
  ["#10b981", "#6ee7b7"],
  ["#f59e0b", "#fcd34d"],
];

/* ---- Component ---------------------------------------------------- */

export function GrowthPage() {
  const vm = useDashboard();
  const [details, setDetails] = useState<ReferralDetails | null>(null);
  const [referralSharePercent, setReferralSharePercent] = useState(40);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const fetchDetails = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/seller/referrals/details`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setDetails(data as ReferralDetails);
      }
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchDetails(); }, [fetchDetails]);

  useEffect(() => {
    fetch(`${API_BASE}/pricing-settings`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data?.referralSharePercent !== undefined) {
          setReferralSharePercent(Number(data.referralSharePercent) || 40);
        }
      })
      .catch(() => {});
  }, []);

  const referralLink = details?.referralCode
    ? `${window.location.origin}/register?ref=${details.referralCode}`
    : null;

  const storeRefLink = details?.referralCode
    ? `${window.location.origin}/store/${vm.session.id}?ref=${details.referralCode}`
    : null;

  const handleCopy = async () => {
    if (!referralLink) return;
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* fallback */ }
  };

  const handleWhatsApp = () => {
    if (!referralLink) return;
    const text = `Join Zomieks and start selling custom t-shirts! Use my referral link: ${referralLink}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      // Referral system removed
      await fetchDetails();
    } catch { /* silent */ }
    finally { setGenerating(false); }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "4rem" }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Referral Program</h1>
        <p className="page-header__subtitle">
          Earn {referralSharePercent}% of platform fee on referred seller orders for 2 months after they join.
        </p>
      </div>

      {/* Stats Row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-4)", marginBottom: "var(--space-6)" }}>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0 }}
          className="card"
          style={{ padding: "var(--space-5)", borderLeft: "4px solid #10b981" }}
        >
          <div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", fontWeight: 500, marginBottom: "var(--space-2)" }}>
            Total Referral Earnings
          </div>
          <div style={{ fontSize: "1.75rem", fontWeight: 800, color: "#10b981" }}>
            R{(details?.lifetimeEarnings || 0).toFixed(2)}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="card"
          style={{ padding: "var(--space-5)", borderLeft: "4px solid #7c3aed" }}
        >
          <div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", fontWeight: 500, marginBottom: "var(--space-2)" }}>
            Active Referrals
          </div>
          <div style={{ fontSize: "1.75rem", fontWeight: 800, color: "#7c3aed" }}>
            {details?.activeReferrals || 0}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="card"
          style={{ padding: "var(--space-5)", borderLeft: "4px solid #0ea5e9" }}
        >
          <div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", fontWeight: 500, marginBottom: "var(--space-2)" }}>
            Total Referred Sales
          </div>
          <div style={{ fontSize: "1.75rem", fontWeight: 800, color: "#0ea5e9" }}>
            {details?.totalReferredSales || 0}
          </div>
        </motion.div>
      </div>

      {/* Referral Link Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="card"
        style={{ padding: "var(--space-5)", marginBottom: "var(--space-6)" }}
      >
        <h3 style={{ marginBottom: "var(--space-3)", fontSize: "1.1rem" }}>Your Referral Link</h3>

        {details?.referralCode ? (
          <>
            <div style={{
              background: "var(--color-surface-alt, rgba(124,58,237,0.06))",
              borderRadius: "var(--radius-md)",
              padding: "var(--space-3) var(--space-4)",
              fontFamily: "var(--font-mono)",
              fontSize: "0.85rem",
              color: "var(--color-text-primary)",
              wordBreak: "break-all",
              marginBottom: "var(--space-3)",
              border: "1px solid rgba(124,58,237,0.15)",
            }}>
              {referralLink}
            </div>

            <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", marginBottom: "var(--space-3)" }}>
              <button
                type="button"
                className="btn"
                onClick={handleCopy}
                style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "var(--space-2) var(--space-4)" }}
              >
                {copied ? "Copied!" : "Copy Link"}
              </button>
              <button
                type="button"
                className="btn"
                onClick={handleWhatsApp}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  padding: "var(--space-2) var(--space-4)",
                  background: "#25D366", borderColor: "#25D366",
                }}
              >
                Share via WhatsApp
              </button>
            </div>

            <p style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", margin: 0 }}>
              Earn <strong>{referralSharePercent}% of platform fee</strong> for <strong>2 months</strong> when someone registers with your link.
            </p>

            {storeRefLink && (
              <div style={{ marginTop: "var(--space-3)" }}>
                <p style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", margin: 0 }}>
                  Store referral link: <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.78rem" }}>{storeRefLink}</span>
                </p>
              </div>
            )}
          </>
        ) : (
          <div style={{ textAlign: "center", padding: "var(--space-6) var(--space-4)" }}>
            <div style={{ fontSize: "2.5rem", marginBottom: "var(--space-3)" }}>🔗</div>
            <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
              Generate a referral code to start earning from referred sellers.
            </p>
            <button
              type="button"
              className="btn"
              onClick={handleGenerate}
              disabled={generating}
            >
              {generating ? "Generating..." : "Generate Referral Code"}
            </button>
          </div>
        )}
      </motion.div>

      {/* Referred Sellers */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <h3 style={{ marginBottom: "var(--space-4)", fontSize: "1.1rem" }}>Referred Sellers</h3>

        {(!details?.referredSellers || details.referredSellers.length === 0) ? (
          <div className="card" style={{ textAlign: "center", padding: "var(--space-8) var(--space-4)" }}>
            <div style={{ fontSize: "3rem", marginBottom: "var(--space-3)" }}>👥</div>
            <h4 style={{ marginBottom: "var(--space-2)" }}>No referrals yet</h4>
            <p style={{ color: "var(--color-text-secondary)", maxWidth: 400, margin: "0 auto", fontSize: "0.9rem" }}>
              Share your referral link and earn {referralSharePercent}% of platform fee on referred seller orders for 2 months.
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            {details.referredSellers.map((seller, idx) => {
              const gradient = GRADIENT_PAIRS[idx % GRADIENT_PAIRS.length];
              const isExpanded = expandedId === seller.id;
              const windowDays = 60;
              const progressPct = seller.isActive
                ? Math.round(((windowDays - seller.daysRemaining) / windowDays) * 100)
                : 100;

              return (
                <motion.div
                  key={seller.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 * idx }}
                  className="card"
                  style={{ padding: "var(--space-4)", overflow: "hidden" }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)" }}>
                    {/* Avatar */}
                    <div style={{
                      width: 48, height: 48, borderRadius: "50%",
                      background: `linear-gradient(135deg, ${gradient[0]}, ${gradient[1]})`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      color: "#fff", fontWeight: 800, fontSize: "1.1rem", flexShrink: 0,
                    }}>
                      {getInitial(seller.name)}
                    </div>

                    {/* Info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
                        <span style={{ fontWeight: 700, fontSize: "1rem" }}>{seller.name}</span>
                        <span style={{
                          display: "inline-block",
                          padding: "2px 10px",
                          borderRadius: 20,
                          fontSize: "0.7rem",
                          fontWeight: 700,
                          background: seller.isActive ? "rgba(16, 185, 129, 0.15)" : "rgba(148, 163, 184, 0.15)",
                          color: seller.isActive ? "#10b981" : "#94a3b8",
                          ...(seller.isActive ? { animation: "pulse-glow 2s ease-in-out infinite" } : {}),
                        }}>
                          {seller.isActive ? "Active" : "Expired"}
                        </span>
                      </div>
                      {seller.storeSlug && (
                        <div style={{ color: "var(--color-text-muted)", fontSize: "0.8rem" }}>
                          /{seller.storeSlug}
                        </div>
                      )}
                      <div style={{ color: "var(--color-text-muted)", fontSize: "0.78rem", marginTop: 2 }}>
                        Joined {timeAgo(seller.joinedAt)}
                      </div>
                    </div>

                    {/* Earnings */}
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: "1.1rem", color: "#10b981" }}>
                        R{seller.totalEarnings.toFixed(2)}
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                        from {seller.totalSales} sale{seller.totalSales !== 1 ? "s" : ""}
                      </div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div style={{ marginTop: "var(--space-3)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                      <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>Reward window</span>
                      <span style={{ fontSize: "0.75rem", color: seller.isActive ? "#10b981" : "var(--color-text-muted)" }}>
                        {seller.isActive ? `${seller.daysRemaining} days left` : "Expired"}
                      </span>
                    </div>
                    <div style={{ height: 6, background: "rgba(148, 163, 184, 0.15)", borderRadius: 3, overflow: "hidden" }}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${progressPct}%` }}
                        transition={{ duration: 0.8, delay: 0.2 * idx }}
                        style={{
                          height: "100%",
                          borderRadius: 3,
                          background: seller.isActive
                            ? `linear-gradient(90deg, ${gradient[0]}, ${gradient[1]})`
                            : "#94a3b8",
                        }}
                      />
                    </div>
                  </div>

                  {/* Expandable commissions */}
                  {seller.recentCommissions.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : seller.id)}
                        style={{
                          background: "none", border: "none", cursor: "pointer",
                          color: "var(--color-text-muted)", fontSize: "0.8rem",
                          marginTop: "var(--space-3)", padding: 0, fontWeight: 600,
                        }}
                      >
                        {isExpanded ? "Hide" : "View"} commissions ({seller.recentCommissions.length})
                      </button>

                      <AnimatePresence>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.25 }}
                            style={{ overflow: "hidden" }}
                          >
                            <div style={{
                              marginTop: "var(--space-3)",
                              background: "rgba(148, 163, 184, 0.06)",
                              borderRadius: "var(--radius-md)",
                              padding: "var(--space-3)",
                            }}>
                              {seller.recentCommissions.map((c, ci) => (
                                <div
                                  key={ci}
                                  style={{
                                    display: "flex", justifyContent: "space-between", alignItems: "center",
                                    padding: "var(--space-2) 0",
                                    borderBottom: ci < seller.recentCommissions.length - 1 ? "1px solid rgba(148,163,184,0.1)" : "none",
                                    fontSize: "0.82rem",
                                  }}
                                >
                                  <div>
                                    <span style={{ fontWeight: 600 }}>{c.orderRef}</span>
                                    <span style={{ color: "var(--color-text-muted)", marginLeft: 8 }}>
                                      R{c.saleAmount.toFixed(2)} sale
                                    </span>
                                  </div>
                                  <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                                    <span style={{ fontWeight: 700, color: "#10b981" }}>
                                      +R{c.commission.toFixed(2)}
                                    </span>
                                    <span style={{ color: "var(--color-text-muted)", fontSize: "0.75rem" }}>
                                      {new Date(c.date).toLocaleDateString()}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </motion.div>

      {/* ---- Pro Analytics Section ---- */}
      <ProAnalyticsSection planCode={vm.planCode} />

      <style>{`
        @keyframes pulse-glow {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.6; }
        }
      `}</style>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Pro Analytics — gated behind Pro subscription                      */
/* ------------------------------------------------------------------ */

type TopProduct = { name: string; orderCount: number; totalQuantity: number; totalRevenue: number };
type RevenueDay = { day: string; revenue: number; orders: number };
type StatusEntry = { status: string; count: number };
type EnhancedAnalytics = {
  topProducts: TopProduct[];
  revenueByDay: RevenueDay[];
  statusBreakdown: StatusEntry[];
};

function ProAnalyticsSection({ planCode }: { planCode: string }) {
  const [data, setData] = useState<EnhancedAnalytics | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (planCode !== "pro") return;
    setLoading(true);
    fetch(`${API_BASE}/seller/analytics/enhanced`, { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setData(d as EnhancedAnalytics); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [planCode]);

  if (planCode !== "pro") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="card"
        style={{ padding: "2.5rem", textAlign: "center", marginTop: "var(--space-6)" }}
      >
        <div style={{ fontSize: "2.5rem", marginBottom: "1rem" }}>📊</div>
        <h3 style={{ margin: "0 0 0.5rem", fontWeight: 700, fontSize: "1.25rem" }}>Pro Analytics</h3>
        <p style={{ color: "var(--color-text-muted)", fontSize: "0.9rem", marginBottom: "1.5rem", maxWidth: "400px", marginLeft: "auto", marginRight: "auto", lineHeight: 1.6 }}>
          Upgrade to Pro to unlock top-selling products, daily revenue trends, and order status breakdowns.
        </p>
        <a href="/dashboard/settings" className="btn" style={{ textDecoration: "none", display: "inline-block" }}>
          Upgrade to Pro — R200/mo
        </a>
      </motion.div>
    );
  }

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "2rem", marginTop: "var(--space-6)" }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!data) return null;

  const maxRevenue = Math.max(...data.revenueByDay.map((d) => d.revenue), 1);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      style={{ marginTop: "var(--space-6)" }}
    >
      <div className="page-header" style={{ marginBottom: "var(--space-4)" }}>
        <h2 className="page-header__title" style={{ fontSize: "1.25rem" }}>Pro Analytics</h2>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "var(--space-4)" }}>
        {/* Top Products */}
        <div className="card" style={{ padding: "var(--space-5)" }}>
          <h4 style={{ marginBottom: "var(--space-4)", fontWeight: 700 }}>Top Selling Products</h4>
          {data.topProducts.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem" }}>No sales data yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {data.topProducts.map((p, i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem 0", borderBottom: "1px solid var(--color-border)" }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>{p.name}</div>
                    <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>{p.totalQuantity} units sold</div>
                  </div>
                  <div style={{ fontWeight: 700, color: "#10b981" }}>R{p.totalRevenue.toFixed(0)}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Revenue Chart (simple bar chart) */}
        <div className="card" style={{ padding: "var(--space-5)" }}>
          <h4 style={{ marginBottom: "var(--space-4)", fontWeight: 700 }}>Revenue (Last 30 Days)</h4>
          {data.revenueByDay.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem" }}>No revenue data yet.</p>
          ) : (
            <div style={{ display: "flex", alignItems: "flex-end", gap: "2px", height: "120px" }}>
              {data.revenueByDay.map((d, i) => (
                <div
                  key={i}
                  title={`${d.day}: R${d.revenue.toFixed(0)} (${d.orders} orders)`}
                  style={{
                    flex: 1,
                    height: `${Math.max((d.revenue / maxRevenue) * 100, 4)}%`,
                    background: "linear-gradient(to top, #7c3aed, #a78bfa)",
                    borderRadius: "2px 2px 0 0",
                    cursor: "pointer",
                    transition: "opacity 0.2s",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.7")}
                  onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
                />
              ))}
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.5rem", fontSize: "0.7rem", color: "var(--color-text-muted)" }}>
            <span>{data.revenueByDay[0]?.day || ""}</span>
            <span>{data.revenueByDay[data.revenueByDay.length - 1]?.day || ""}</span>
          </div>
        </div>

        {/* Order Status Breakdown */}
        <div className="card" style={{ padding: "var(--space-5)" }}>
          <h4 style={{ marginBottom: "var(--space-4)", fontWeight: 700 }}>Order Status</h4>
          {data.statusBreakdown.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem" }}>No orders yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {data.statusBreakdown.map((s, i) => {
                const colors: Record<string, string> = { paid: "#10b981", completed: "#3b82f6", pending: "#f59e0b", cancelled: "#ef4444", refunded: "#8b5cf6" };
                return (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <div style={{ width: 8, height: 8, borderRadius: "50%", background: colors[s.status] || "#94a3b8" }} />
                      <span style={{ fontSize: "0.85rem", textTransform: "capitalize" }}>{s.status}</span>
                    </div>
                    <span style={{ fontWeight: 700, fontSize: "0.9rem" }}>{s.count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
