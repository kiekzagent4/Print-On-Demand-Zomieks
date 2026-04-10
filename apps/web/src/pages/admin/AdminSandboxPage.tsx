import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../../context/AuthContext";
import { authFetch } from "../../lib/api";
import { API_BASE as API } from "../../lib/api";

type WizardScenario = "week1" | "month1" | "established";

interface WizardData {
  sellerName: string;
  email: string;
  storeSlug: string;
  password: string;
  productName: string;
  productPrice: number;
  scenario: WizardScenario | null;
}

const SCENARIOS: {
  key: WizardScenario;
  title: string;
  subtitle: string;
  description: string;
  orders: number;
  revenue: string;
  views: string;
  accent: string;
  icon: string;
}[] = [
  {
    key: "week1",
    title: "New Seller",
    subtitle: "Week 1",
    description: "Just launched their store, first few sales trickling in. Excited but still learning the ropes.",
    orders: 3,
    revenue: "R900",
    views: "120",
    accent: "#16a34a",
    icon: "\uD83C\uDF31",
  },
  {
    key: "month1",
    title: "Growing",
    subtitle: "Month 1",
    description: "Building momentum with consistent sales. Starting to understand what sells and optimizing listings.",
    orders: 25,
    revenue: "R7,500",
    views: "2,400",
    accent: "#3b82f6",
    icon: "\uD83D\uDCC8",
  },
  {
    key: "established",
    title: "Established",
    subtitle: "3+ months",
    description: "A proven store with loyal customers, strong reviews, and steady monthly revenue.",
    orders: 150,
    revenue: "R62,000",
    views: "18,000",
    accent: "#7c3aed",
    icon: "\uD83C\uDFC6",
  },
];

function SandboxWizard({
  onClose,
  onCreated,
  apiBase,
  headers,
}: {
  onClose: () => void;
  onCreated: () => void;
  apiBase: string;
  headers: Record<string, string>;
}) {
  const [step, setStep] = useState(1);
  const [data, setData] = useState<WizardData>(() => ({
    sellerName: "",
    email: `demo-${Date.now()}@sandbox.zomieks.com`,
    storeSlug: "",
    password: "demo123",
    productName: "Custom Street Tee",
    productPrice: 350,
    scenario: null,
  }));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const autoSlug = (name: string) => name.toLowerCase().replace(/\s+/g, "-");
  const autoEmail = (name: string) => {
    const base = name.toLowerCase().replace(/\s+/g, "-");
    return base ? `${base}@sandbox.zomieks.com` : `demo-${Date.now()}@sandbox.zomieks.com`;
  };

  const updateName = (name: string) => {
    const slug = autoSlug(name);
    const email = autoEmail(name);
    setData((d) => {
      const prevAutoEmail = autoEmail(d.sellerName);
      const isAutoEmail = d.email === prevAutoEmail || (d.email.startsWith("demo-") && d.email.endsWith("@sandbox.zomieks.com"));
      return {
        ...d,
        sellerName: name,
        storeSlug: d.storeSlug === autoSlug(d.sellerName) || !d.storeSlug ? slug : d.storeSlug,
        email: isAutoEmail ? email : d.email,
      };
    });
  };

  const canNext1 = data.sellerName.trim() && data.email.trim() && data.storeSlug.trim() && data.password.trim() && data.productName.trim() && data.productPrice > 0;
  const canNext2 = data.scenario !== null;

  const handleLaunch = async (openDashboard: boolean) => {
    setLoading(true);
    setError("");
    try {
      // Step 1: Create the seller
      const createRes = await fetch(`${apiBase}/admin/sandbox`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: data.sellerName,
          email: data.email,
          password: data.password,
          storeSlug: data.storeSlug,
          product: { name: data.productName, price: data.productPrice },
        }),
      });
      const createData = await createRes.json() as { seller?: { id: string }; error?: string };
      if (!createRes.ok) throw new Error(createData.error || "Failed to create seller");
      const sellerId = createData.seller?.id;
      if (!sellerId) throw new Error("No seller ID returned");

      // Step 2: Generate story with scenario
      if (data.scenario) {
        const storyRes = await fetch(`${apiBase}/admin/sandbox/${sellerId}/generate-story`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ scenario: data.scenario }),
        });
        if (!storyRes.ok) {
          const storyData = await storyRes.json().catch(() => ({})) as { error?: string };
          console.warn("Story generation failed:", storyData.error);
        }
      }

      // Step 3: Optionally impersonate and open dashboard
      if (openDashboard) {
        const impRes = await fetch(`${apiBase}/admin/sandbox/${sellerId}/impersonate`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          credentials: "include",
        });
        if (impRes.ok) {
          window.open("/dashboard", "_blank");
        }
      }

      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
    setLoading(false);
  };

  const overlayStyle: React.CSSProperties = {
    position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)",
    display: "flex", alignItems: "center", justifyContent: "center",
    zIndex: 300, backdropFilter: "blur(4px)",
  };

  const modalStyle: React.CSSProperties = {
    background: "#fff", borderRadius: 16, padding: 0,
    width: "100%", maxWidth: 680, maxHeight: "90vh", overflowY: "auto",
    boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
  };

  const headerStyle: React.CSSProperties = {
    background: "linear-gradient(135deg, #7c3aed, #6366f1)",
    borderRadius: "16px 16px 0 0", padding: "20px 28px",
    display: "flex", justifyContent: "space-between", alignItems: "center",
  };

  const bodyStyle: React.CSSProperties = { padding: "24px 28px" };

  const stepIndicatorStyle: React.CSSProperties = {
    display: "flex", justifyContent: "center", gap: 8, marginBottom: 24,
  };

  const stepDot = (n: number): React.CSSProperties => ({
    width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
    fontSize: "0.78rem", fontWeight: 700,
    background: step === n ? "#7c3aed" : step > n ? "#a78bfa" : "#e5e7eb",
    color: step >= n ? "#fff" : "#9ca3af",
    transition: "all 0.2s",
  });

  const stepLine: React.CSSProperties = {
    width: 40, height: 2, alignSelf: "center",
    background: step > 1 ? "#a78bfa" : "#e5e7eb",
    borderRadius: 1,
  };

  const stepLine2: React.CSSProperties = {
    width: 40, height: 2, alignSelf: "center",
    background: step > 2 ? "#a78bfa" : "#e5e7eb",
    borderRadius: 1,
  };

  const labelStyle: React.CSSProperties = { fontSize: "0.78rem", fontWeight: 600, color: "#374151", marginBottom: 4, display: "block" };
  const inputStyle: React.CSSProperties = {
    width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db",
    fontSize: "0.88rem", outline: "none", boxSizing: "border-box",
    transition: "border-color 0.15s",
  };

  const btnPrimary: React.CSSProperties = {
    padding: "10px 24px", borderRadius: 10, border: "none", background: "#7c3aed",
    color: "#fff", fontWeight: 700, fontSize: "0.88rem", cursor: "pointer",
    opacity: 1, transition: "all 0.15s",
  };

  const btnOutline: React.CSSProperties = {
    padding: "10px 24px", borderRadius: 10, border: "1px solid #d1d5db", background: "#fff",
    color: "#374151", fontWeight: 600, fontSize: "0.88rem", cursor: "pointer",
    transition: "all 0.15s",
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={headerStyle}>
          <div>
            <div style={{ color: "#fff", fontSize: "1.1rem", fontWeight: 800 }}>Create Demo Seller</div>
            <div style={{ color: "rgba(255,255,255,0.7)", fontSize: "0.78rem" }}>
              Step {step} of 3 — {step === 1 ? "Seller & Product" : step === 2 ? "Pick Scenario" : "Preview & Launch"}
            </div>
          </div>
          <button type="button" onClick={onClose} style={{ background: "rgba(255,255,255,0.2)", border: "none", borderRadius: 8, color: "#fff", padding: "6px 16px", cursor: "pointer", fontWeight: 600, fontSize: "0.82rem" }}>
            Close
          </button>
        </div>

        <div style={bodyStyle}>
          {/* Step indicators */}
          <div style={stepIndicatorStyle}>
            <div style={stepDot(1)}>1</div>
            <div style={stepLine} />
            <div style={stepDot(2)}>2</div>
            <div style={stepLine2} />
            <div style={stepDot(3)}>3</div>
          </div>

          {error && (
            <div style={{ padding: "10px 14px", marginBottom: 16, borderRadius: 8, background: "#fee2e2", color: "#dc2626", fontSize: "0.85rem", fontWeight: 500 }}>
              {error}
              <button type="button" onClick={() => setError("")} style={{ float: "right", background: "none", border: "none", cursor: "pointer", fontWeight: 700, color: "#dc2626" }}>x</button>
            </div>
          )}

          {/* Step 1: Seller + Product */}
          {step === 1 && (
            <div>
              <h3 style={{ margin: "0 0 16px", fontSize: "1rem", fontWeight: 700, color: "#111827" }}>Seller Details</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
                <div>
                  <label style={labelStyle}>Seller Name</label>
                  <input
                    style={inputStyle}
                    value={data.sellerName}
                    onChange={(e) => updateName(e.target.value)}
                    placeholder="e.g. Thabo's Streetwear"
                    onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = "#d1d5db"; }}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Email</label>
                  <input
                    style={inputStyle}
                    type="email"
                    value={data.email}
                    onChange={(e) => setData((d) => ({ ...d, email: e.target.value }))}
                    placeholder="demo@sandbox.zomieks.com"
                    onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = "#d1d5db"; }}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Store URL Slug</label>
                  <input
                    style={inputStyle}
                    value={data.storeSlug}
                    onChange={(e) => setData((d) => ({ ...d, storeSlug: e.target.value }))}
                    placeholder="thabos-streetwear"
                    onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = "#d1d5db"; }}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Password</label>
                  <input
                    style={inputStyle}
                    type="text"
                    value={data.password}
                    onChange={(e) => setData((d) => ({ ...d, password: e.target.value }))}
                    placeholder="demo123"
                    onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = "#d1d5db"; }}
                  />
                </div>
              </div>

              <h3 style={{ margin: "20px 0 12px", fontSize: "1rem", fontWeight: 700, color: "#111827" }}>Product Details</h3>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 14 }}>
                <div>
                  <label style={labelStyle}>Product Name</label>
                  <input
                    style={inputStyle}
                    value={data.productName}
                    onChange={(e) => setData((d) => ({ ...d, productName: e.target.value }))}
                    placeholder="Custom Street Tee"
                    onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = "#d1d5db"; }}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Price (ZAR)</label>
                  <input
                    style={inputStyle}
                    type="number"
                    min={0}
                    value={data.productPrice}
                    onChange={(e) => setData((d) => ({ ...d, productPrice: Number(e.target.value) || 0 }))}
                    placeholder="350"
                    onFocus={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = "#d1d5db"; }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 24 }}>
                <button
                  type="button"
                  disabled={!canNext1}
                  onClick={() => setStep(2)}
                  style={{ ...btnPrimary, opacity: canNext1 ? 1 : 0.5, cursor: canNext1 ? "pointer" : "not-allowed" }}
                >
                  Next: Pick Scenario
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Pick Scenario */}
          {step === 2 && (
            <div>
              <h3 style={{ margin: "0 0 6px", fontSize: "1rem", fontWeight: 700, color: "#111827" }}>Pick a Scenario</h3>
              <p style={{ margin: "0 0 20px", fontSize: "0.82rem", color: "#6b7280" }}>
                Choose the story that best fits your demo. This determines the analytics data, sales history, and dashboard metrics.
              </p>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, marginBottom: 24 }}>
                {SCENARIOS.map((sc) => {
                  const selected = data.scenario === sc.key;
                  return (
                    <button
                      key={sc.key}
                      type="button"
                      onClick={() => setData((d) => ({ ...d, scenario: sc.key }))}
                      style={{
                        padding: "18px 16px", borderRadius: 14,
                        border: `2px solid ${selected ? sc.accent : `${sc.accent}30`}`,
                        background: selected ? `${sc.accent}10` : `${sc.accent}05`,
                        cursor: "pointer", textAlign: "left", transition: "all 0.2s",
                        transform: selected ? "translateY(-2px)" : "none",
                        boxShadow: selected ? `0 4px 16px ${sc.accent}25` : "none",
                      }}
                      onMouseEnter={(e) => {
                        if (!selected) {
                          e.currentTarget.style.borderColor = `${sc.accent}80`;
                          e.currentTarget.style.transform = "translateY(-2px)";
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!selected) {
                          e.currentTarget.style.borderColor = `${sc.accent}30`;
                          e.currentTarget.style.transform = "none";
                        }
                      }}
                    >
                      <div style={{ fontSize: "1.8rem", marginBottom: 8 }}>{sc.icon}</div>
                      <div style={{ fontWeight: 800, fontSize: "0.92rem", color: "#111827", marginBottom: 2 }}>{sc.title}</div>
                      <div style={{ fontSize: "0.72rem", fontWeight: 600, color: sc.accent, marginBottom: 8 }}>{sc.subtitle}</div>
                      <div style={{ fontSize: "0.75rem", color: "#6b7280", lineHeight: 1.45, marginBottom: 12 }}>{sc.description}</div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.72rem" }}>
                          <span style={{ color: "#9ca3af" }}>Orders</span>
                          <span style={{ fontWeight: 700, color: "#374151" }}>{sc.orders}</span>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.72rem" }}>
                          <span style={{ color: "#9ca3af" }}>Revenue</span>
                          <span style={{ fontWeight: 700, color: "#374151" }}>{sc.revenue}</span>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.72rem" }}>
                          <span style={{ color: "#9ca3af" }}>Views</span>
                          <span style={{ fontWeight: 700, color: "#374151" }}>{sc.views}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <button type="button" onClick={() => setStep(1)} style={btnOutline}>
                  Back
                </button>
                <button
                  type="button"
                  disabled={!canNext2}
                  onClick={() => setStep(3)}
                  style={{ ...btnPrimary, opacity: canNext2 ? 1 : 0.5, cursor: canNext2 ? "pointer" : "not-allowed" }}
                >
                  Next: Preview
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Preview + Launch */}
          {step === 3 && (
            <div>
              <h3 style={{ margin: "0 0 6px", fontSize: "1rem", fontWeight: 700, color: "#111827" }}>Review & Launch</h3>
              <p style={{ margin: "0 0 20px", fontSize: "0.82rem", color: "#6b7280" }}>
                Everything looks good? Hit launch to create the demo seller.
              </p>

              <div style={{ background: "#f8f9fb", borderRadius: 12, border: "1px solid #e5e7eb", padding: "20px 24px", marginBottom: 20 }}>
                {/* Seller summary */}
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>Seller</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                    <div>
                      <div style={{ fontSize: "0.72rem", color: "#6b7280" }}>Name</div>
                      <div style={{ fontSize: "0.88rem", fontWeight: 600, color: "#111827" }}>{data.sellerName}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: "0.72rem", color: "#6b7280" }}>Email</div>
                      <div style={{ fontSize: "0.88rem", fontWeight: 600, color: "#111827", wordBreak: "break-all" }}>{data.email}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: "0.72rem", color: "#6b7280" }}>Store Slug</div>
                      <div style={{ fontSize: "0.88rem", fontWeight: 600, color: "#7c3aed", fontFamily: "monospace" }}>/{data.storeSlug}</div>
                    </div>
                  </div>
                </div>

                {/* Product summary */}
                <div style={{ marginBottom: 16, paddingTop: 16, borderTop: "1px solid #e5e7eb" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>Product</div>
                  <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10 }}>
                    <div>
                      <div style={{ fontSize: "0.72rem", color: "#6b7280" }}>Name</div>
                      <div style={{ fontSize: "0.88rem", fontWeight: 600, color: "#111827" }}>{data.productName}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: "0.72rem", color: "#6b7280" }}>Price</div>
                      <div style={{ fontSize: "0.88rem", fontWeight: 600, color: "#111827" }}>R{data.productPrice.toLocaleString()}</div>
                    </div>
                  </div>
                </div>

                {/* Scenario summary */}
                {data.scenario && (() => {
                  const sc = SCENARIOS.find((s) => s.key === data.scenario);
                  if (!sc) return null;
                  return (
                    <div style={{ paddingTop: 16, borderTop: "1px solid #e5e7eb" }}>
                      <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>Scenario</div>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <div style={{ fontSize: "2rem" }}>{sc.icon}</div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 700, fontSize: "0.92rem", color: "#111827" }}>{sc.title} <span style={{ fontSize: "0.75rem", fontWeight: 500, color: sc.accent }}>({sc.subtitle})</span></div>
                          <div style={{ fontSize: "0.78rem", color: "#6b7280", marginTop: 2 }}>{sc.description}</div>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 16, marginTop: 12 }}>
                        <div style={{ textAlign: "center" }}>
                          <div style={{ fontSize: "1.1rem", fontWeight: 800, color: sc.accent }}>{sc.orders}</div>
                          <div style={{ fontSize: "0.68rem", color: "#9ca3af" }}>Orders</div>
                        </div>
                        <div style={{ textAlign: "center" }}>
                          <div style={{ fontSize: "1.1rem", fontWeight: 800, color: sc.accent }}>{sc.revenue}</div>
                          <div style={{ fontSize: "0.68rem", color: "#9ca3af" }}>Revenue</div>
                        </div>
                        <div style={{ textAlign: "center" }}>
                          <div style={{ fontSize: "1.1rem", fontWeight: 800, color: sc.accent }}>{sc.views}</div>
                          <div style={{ fontSize: "0.68rem", color: "#9ca3af" }}>Views</div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                <button type="button" onClick={() => setStep(2)} disabled={loading} style={{ ...btnOutline, opacity: loading ? 0.5 : 1 }}>
                  Back
                </button>
                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleLaunch(false)}
                    style={{ ...btnOutline, opacity: loading ? 0.5 : 1 }}
                  >
                    {loading ? "Creating..." : "Create Only"}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleLaunch(true)}
                    style={{ ...btnPrimary, opacity: loading ? 0.5 : 1 }}
                  >
                    {loading ? "Creating..." : "Create & Open Dashboard"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface SandboxSeller {
  id: string;
  name: string;
  email: string;
  store_slug: string;
  kyc_status: string;
  created_at: string;
  analytics_json: string | null;
  finances_json: string | null;
}

/** Matches the real /seller/analytics API response shape exactly */
interface SandboxAnalytics {
  totalRevenue: number;
  totalEarnings: number;
  totalOrders: number;
  totalProducts: number;
  averageOrderValue: number;
  conversionRate: number;
  topProducts: { name: string; sales: number; revenue: number }[];
  revenueOverTime: { date: string; revenue: number; orders: number }[];
  ordersByStatus: { status: string; count: number }[];
}

interface SandboxFinances {
  availableBalance: number;
  pendingBalance: number;
  totalWithdrawn: number;
  lifetimeEarnings: number;
}

const DEFAULT_ANALYTICS: SandboxAnalytics = {
  totalRevenue: 18650,
  totalEarnings: 8715,
  totalOrders: 47,
  totalProducts: 12,
  averageOrderValue: 396.81,
  conversionRate: 2.4,
  topProducts: [
    { name: "Badass Bikers Tee", sales: 18, revenue: 5580 },
    { name: "Forex Robot Tee", sales: 12, revenue: 4440 },
    { name: "Sunset Vibes", sales: 9, revenue: 2790 },
  ],
  revenueOverTime: [
    { date: "2026-03-28", revenue: 1240, orders: 4 },
    { date: "2026-03-29", revenue: 2100, orders: 6 },
    { date: "2026-03-30", revenue: 1860, orders: 5 },
    { date: "2026-03-31", revenue: 3200, orders: 9 },
    { date: "2026-04-01", revenue: 2450, orders: 7 },
    { date: "2026-04-02", revenue: 4100, orders: 10 },
    { date: "2026-04-03", revenue: 3700, orders: 6 },
  ],
  ordersByStatus: [
    { status: "paid", count: 12 },
    { status: "processing", count: 8 },
    { status: "shipped", count: 15 },
    { status: "delivered", count: 10 },
    { status: "cancelled", count: 2 },
  ],
};

const DEFAULT_FINANCES: SandboxFinances = {
  availableBalance: 4250,
  pendingBalance: 1380,
  totalWithdrawn: 3085,
  lifetimeEarnings: 8715,
};

export function AdminSandboxPage() {
  const { user } = useAuth();
  const [sellers, setSellers] = useState<SandboxSeller[]>([]);
  const [loading, setLoading] = useState(true);

  // Wizard
  const [showWizard, setShowWizard] = useState(false);

  // Edit form
  const [editingSeller, setEditingSeller] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<SandboxAnalytics>(DEFAULT_ANALYTICS);
  const [finances, setFinances] = useState<SandboxFinances>(DEFAULT_FINANCES);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [previewTab, setPreviewTab] = useState<"overview" | "analytics" | "finances">("overview");

  // Dashboard preview
  const [previewSeller, setPreviewSeller] = useState<SandboxSeller | null>(null);
  const [previewAnalytics, setPreviewAnalytics] = useState<SandboxAnalytics | null>(null);
  const [previewFinances, setPreviewFinances] = useState<SandboxFinances | null>(null);

  // Auth handled by authFetch cookies — headers kept as empty for compat with inline fetch calls
  const headers: Record<string, string> = {};

  const fetchSellers = useCallback(async () => {
    try {
      const res = await authFetch(`${API}/admin/sandbox`, { headers, credentials: "include" });
      const data = await res.json();
      setSellers(data.sellers ?? []);
    } catch { /* ignore */ }
    setLoading(false);
  }, [user]);

  useEffect(() => { fetchSellers(); }, [fetchSellers]);

  const openDashboardPreview = async (seller: SandboxSeller) => {
    try {
      const res = await authFetch(`${API}/admin/sandbox/${seller.id}`, { headers, credentials: "include" });
      const data = await res.json() as { analytics?: SandboxAnalytics; finances?: SandboxFinances };
      const a = (data.analytics || {}) as Partial<SandboxAnalytics>;
      setPreviewAnalytics({
        ...DEFAULT_ANALYTICS,
        ...a,
        topProducts: Array.isArray(a.topProducts) ? a.topProducts : DEFAULT_ANALYTICS.topProducts,
        revenueOverTime: Array.isArray(a.revenueOverTime) ? a.revenueOverTime : DEFAULT_ANALYTICS.revenueOverTime,
        ordersByStatus: Array.isArray(a.ordersByStatus) ? a.ordersByStatus : DEFAULT_ANALYTICS.ordersByStatus,
      } as SandboxAnalytics);
      setPreviewFinances({ ...DEFAULT_FINANCES, ...(data.finances || {}) });
      setPreviewSeller(seller);
    } catch {
      setMessage("Failed to load dashboard data.");
    }
  };

  const startEditing = async (sellerId: string) => {
    setEditingSeller(sellerId);
    try {
      const res = await authFetch(`${API}/admin/sandbox/${sellerId}`, { headers, credentials: "include" });
      const data = await res.json();
      setAnalytics({ ...DEFAULT_ANALYTICS, ...(data.analytics || {}) });
      setFinances({ ...DEFAULT_FINANCES, ...(data.finances || {}) });
    } catch {
      setAnalytics(DEFAULT_ANALYTICS);
      setFinances(DEFAULT_FINANCES);
    }
  };

  const saveOverrides = async () => {
    if (!editingSeller) return;
    setSaving(true);
    try {
      await authFetch(`${API}/admin/sandbox/${editingSeller}`, {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ analytics, finances }),
      });
      setMessage("Sandbox data saved!");
      fetchSellers();
    } catch {
      setMessage("Failed to save.");
    }
    setSaving(false);
  };

  const editingSel = sellers.find((s) => s.id === editingSeller);

  return (
    <>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 className="page-header__title">Sandbox / Demo Accounts</h1>
          <p className="page-header__subtitle">
            Create demo seller accounts with fake analytics for course recordings. These accounts don't affect real platform data.
          </p>
        </div>
        {/* Quick Switch */}
        {sellers.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "#6b7280", whiteSpace: "nowrap" }}>Quick Switch:</label>
            <select
              style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: "0.82rem", cursor: "pointer" }}
              value=""
              onChange={async (e) => {
                const sel = sellers.find((s) => s.id === e.target.value);
                if (!sel) return;
                try {
                  const res = await authFetch(`${API}/admin/sandbox/${sel.id}/impersonate`, {
                    method: "POST", headers: { ...headers, "Content-Type": "application/json" },
                    credentials: "include",
                  });
                  if (res.ok) window.open(`/dashboard`, "_blank");
                  else setMessage("Failed to switch");
                } catch { setMessage("Failed to switch"); }
              }}
            >
              <option value="">Open dashboard as...</option>
              {sellers.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.store_slug})</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {message && (
        <div style={{
          padding: "var(--space-3) var(--space-4)", marginBottom: "var(--space-4)",
          borderRadius: "var(--radius-md)", fontSize: "0.88rem", fontWeight: 500,
          background: message.includes("success") || message.includes("saved") ? "var(--color-success-light)" : "var(--color-danger-light)",
          color: message.includes("success") || message.includes("saved") ? "var(--color-success)" : "var(--color-danger)",
        }}>
          {message}
          <button type="button" onClick={() => setMessage("")} style={{ float: "right", background: "none", border: "none", cursor: "pointer", fontWeight: 700 }}>x</button>
        </div>
      )}

      {/* Create button */}
      <div style={{ marginBottom: "var(--space-4)" }}>
        <button type="button" className="btn" onClick={() => setShowWizard(true)}>
          + Create Demo Seller
        </button>
      </div>

      {/* Sandbox Wizard */}
      {showWizard && (
        <SandboxWizard
          onClose={() => setShowWizard(false)}
          onCreated={() => { fetchSellers(); setMessage("Sandbox seller created successfully!"); }}
          apiBase={API}
          headers={headers}
        />
      )}

      {/* Sandbox sellers list */}
      <div className="card">
        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-8)" }}>
            <div className="spinner" />
          </div>
        ) : sellers.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state__icon">🧪</div>
            <h3 className="empty-state__title">No sandbox accounts</h3>
            <p className="empty-state__text">Create a sandbox seller to demo the platform.</p>
          </div>
        ) : (
          <div className="table-container">
            <table className="order-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Store</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sellers.map((s) => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 600 }}>{s.name}</td>
                    <td style={{ fontSize: "0.85rem" }}>{s.email}</td>
                    <td>
                      <span style={{
                        fontFamily: "var(--font-mono)", fontSize: "0.8rem",
                        padding: "2px 8px", borderRadius: "var(--radius-sm)",
                        background: "var(--color-primary-light)", color: "var(--color-primary)",
                      }}>
                        {s.store_slug}
                      </span>
                    </td>
                    <td style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>
                      {new Date(s.created_at).toLocaleDateString("en-ZA")}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button type="button" className="btn-outline" style={{ fontSize: "0.72rem", padding: "3px 10px" }} onClick={() => startEditing(s.id)}>
                          Configure
                        </button>
                        <button type="button" style={{ fontSize: "0.72rem", padding: "3px 10px", borderRadius: 6, border: "1px solid #7c3aed", background: "#7c3aed", color: "#fff", cursor: "pointer" }}
                          onClick={async () => {
                            try {
                              const res = await authFetch(`${API}/admin/sandbox/${s.id}/impersonate`, {
                                method: "POST",
                                headers: { ...headers, "Content-Type": "application/json" },
                                credentials: "include",
                              });
                              const data = await res.json() as { token?: string; user?: Record<string, unknown>; error?: string };
                              if (!res.ok || !data.token) { setMessage(data.error || `Failed (${res.status})`); return; }
                              // Cookie is set by the API response — open dashboard directly
                              window.open(`/dashboard`, "_blank");
                            } catch (err) { setMessage(`Failed: ${err instanceof Error ? err.message : "network error"}`); }
                          }}>
                          Open Dashboard
                        </button>
                        <a href={`/store/${s.store_slug}`} target="_blank" rel="noopener noreferrer"
                          style={{ fontSize: "0.72rem", padding: "3px 10px", borderRadius: 6, border: "1px solid #e5e7eb", background: "#fff", color: "#374151", textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
                          View Store
                        </a>
                        <button type="button" style={{ fontSize: "0.72rem", padding: "3px 10px", borderRadius: 6, border: "1px solid #e5e7eb", background: "#fff", color: "#6366f1", cursor: "pointer" }}
                          onClick={async () => {
                            try {
                              const res = await authFetch(`${API}/admin/sandbox/${s.id}/duplicate`, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, credentials: "include" });
                              if (res.ok) { setMessage("Seller duplicated!"); fetchSellers(); } else { const d = await res.json().catch(() => ({})); setMessage((d as {error?:string}).error || "Failed"); }
                            } catch { setMessage("Failed to duplicate."); }
                          }}>
                          Duplicate
                        </button>
                        <button type="button" style={{ fontSize: "0.72rem", padding: "3px 10px", borderRadius: 6, border: "1px solid #fecaca", background: "#fff", color: "#dc2626", cursor: "pointer" }}
                          onClick={async () => {
                            if (!window.confirm(`Delete sandbox seller "${s.name}"? This cannot be undone.`)) return;
                            try {
                              await authFetch(`${API}/admin/sandbox/${s.id}`, { method: "DELETE", headers, credentials: "include" });
                              setMessage("Seller deleted."); fetchSellers();
                            } catch { setMessage("Failed to delete."); }
                          }}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit sandbox overrides dialog */}
      {editingSeller && editingSel && (
        <div
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)",
            display: "flex", alignItems: "center", justifyContent: "center",
            zIndex: 300, backdropFilter: "blur(4px)",
          }}
          onClick={() => setEditingSeller(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff", borderRadius: 16, padding: "2rem",
              width: "100%", maxWidth: 820, maxHeight: "90vh", overflowY: "auto",
              boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
            }}
          >
            <h2 style={{ margin: "0 0 0.5rem", fontSize: "1.2rem" }}>
              Configure: {editingSel.name}
            </h2>
            <p style={{ margin: "0 0 1.5rem", fontSize: "0.82rem", color: "var(--color-text-muted)" }}>
              Choose a scenario to generate realistic demo data, or customize settings below.
            </p>

            {/* One-Click Story Scenarios */}
            <h3 style={{ fontSize: "0.9rem", fontWeight: 700, margin: "0 0 var(--space-3)", color: "#6366f1" }}>
              📖 Choose a Scenario
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: "var(--space-5)" }}>
              {[
                { key: "week1", emoji: "🌱", label: "Week 1 Seller", desc: "Just started — 3 sales, first excitement", color: "#10b981" },
                { key: "month1", emoji: "📈", label: "Month 1 Growth", desc: "25 sales, growing momentum, first withdrawal", color: "#6366f1" },
                { key: "established", emoji: "🏆", label: "Established Store", desc: "150 sales over 3 months, consistent revenue", color: "#f59e0b" },
              ].map((sc) => (
                <button key={sc.key} type="button" onClick={async () => {
                  setMessage("Generating story...");
                  try {
                    const res = await authFetch(`${API}/admin/sandbox/${editingSel.id}/generate-story`, {
                      method: "POST", headers: { ...headers, "Content-Type": "application/json" },
                      credentials: "include",
                      body: JSON.stringify({ scenario: sc.key }),
                    });
                    const data = await res.json() as { ok?: boolean; analytics?: Record<string, unknown>; finances?: Record<string, number>; description?: string };
                    if (data.ok && data.analytics) {
                      setAnalytics(data.analytics as unknown as typeof analytics);
                      if (data.finances) setFinances(data.finances as unknown as typeof finances);
                      setMessage(`✅ ${sc.label}: ${data.description || "Generated!"}`);
                    } else {
                      setMessage("Failed to generate story.");
                    }
                  } catch { setMessage("Error generating story."); }
                }}
                  style={{
                    padding: "16px 14px", borderRadius: 12, border: `2px solid ${sc.color}30`,
                    background: `${sc.color}08`, cursor: "pointer", textAlign: "left", transition: "all 0.15s",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = sc.color; e.currentTarget.style.transform = "translateY(-2px)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = `${sc.color}30`; e.currentTarget.style.transform = ""; }}
                >
                  <div style={{ fontSize: "1.5rem", marginBottom: 6 }}>{sc.emoji}</div>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#1f2937", marginBottom: 4 }}>{sc.label}</div>
                  <div style={{ fontSize: "0.75rem", color: "#6b7280", lineHeight: 1.4 }}>{sc.desc}</div>
                </button>
              ))}
            </div>

            {/* Seller Settings */}
            <h3 style={{ fontSize: "0.9rem", fontWeight: 700, margin: "0 0 var(--space-3)", color: "#374151" }}>
              Seller Settings
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)", marginBottom: "var(--space-3)" }}>
              <div>
                <label className="form-label" style={{ fontSize: "0.78rem" }}>Plan</label>
                <select className="form-input" style={{ fontSize: "0.88rem" }}
                  defaultValue="pro"
                  onChange={async (e) => {
                    if (!editingSel) return;
                    await authFetch(`${API}/admin/sandbox/${editingSel.id}/settings`, {
                      method: "PUT", headers: { ...headers, "Content-Type": "application/json" },
                      credentials: "include",
                      body: JSON.stringify({ plan: e.target.value }),
                    });
                    setMessage("Plan updated.");
                  }}>
                  <option value="free">Free</option>
                  <option value="starter">Starter</option>
                  <option value="pro">Pro</option>
                </select>
              </div>
              <div>
                <label className="form-label" style={{ fontSize: "0.78rem" }}>AI Credits</label>
                <input className="form-input" type="number" defaultValue={100} style={{ fontSize: "0.88rem" }}
                  onBlur={async (e) => {
                    if (!editingSel) return;
                    await authFetch(`${API}/admin/sandbox/${editingSel.id}/settings`, {
                      method: "PUT", headers: { ...headers, "Content-Type": "application/json" },
                      credentials: "include",
                      body: JSON.stringify({ aiCredits: Number(e.target.value) || 0 }),
                    });
                  }} />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input type="checkbox" defaultChecked id="sb-email-verified"
                  onChange={async (e) => {
                    if (!editingSel) return;
                    await authFetch(`${API}/admin/sandbox/${editingSel.id}/settings`, {
                      method: "PUT", headers: { ...headers, "Content-Type": "application/json" },
                      credentials: "include",
                      body: JSON.stringify({ emailVerified: e.target.checked }),
                    });
                  }} />
                <label htmlFor="sb-email-verified" style={{ fontSize: "0.82rem" }}>Email Verified</label>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input type="checkbox" defaultChecked id="sb-kyc-verified"
                  onChange={async (e) => {
                    if (!editingSel) return;
                    await authFetch(`${API}/admin/sandbox/${editingSel.id}/settings`, {
                      method: "PUT", headers: { ...headers, "Content-Type": "application/json" },
                      credentials: "include",
                      body: JSON.stringify({ kycStatus: e.target.checked ? "approved" : "pending" }),
                    });
                  }} />
                <label htmlFor="sb-kyc-verified" style={{ fontSize: "0.82rem" }}>KYC Approved</label>
              </div>
            </div>

            {/* Store Age / Date Control */}
            <div style={{ marginBottom: "var(--space-4)" }}>
              <label className="form-label" style={{ fontSize: "0.78rem" }}>Store Age (adjusts all dates in charts)</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {[
                  { label: "1 week", days: 7 },
                  { label: "1 month", days: 30 },
                  { label: "3 months", days: 90 },
                  { label: "6 months", days: 180 },
                  { label: "1 year", days: 365 },
                ].map((age) => (
                  <button key={age.label} type="button"
                    className="btn-outline" style={{ fontSize: "0.72rem", padding: "4px 10px" }}
                    onClick={() => {
                      // Regenerate revenueOverTime with dates spanning the store age
                      const days = age.days;
                      const dataPoints = Math.min(days, 30); // max 30 data points
                      const step = Math.max(1, Math.floor(days / dataPoints));
                      const totalOrders = analytics.totalOrders || 47;
                      const totalRevenue = analytics.totalRevenue || 18650;
                      const avgRevPerDay = totalRevenue / dataPoints;
                      const avgOrdPerDay = totalOrders / dataPoints;
                      const rot = Array.from({ length: dataPoints }, (_, i) => {
                        const d = new Date();
                        d.setDate(d.getDate() - (dataPoints - 1 - i) * step);
                        const jitter = 0.6 + Math.random() * 0.8;
                        return {
                          date: d.toISOString().slice(0, 10),
                          revenue: Math.round(avgRevPerDay * jitter),
                          orders: Math.max(1, Math.round(avgOrdPerDay * jitter)),
                        };
                      });
                      setAnalytics((prev) => ({ ...prev, revenueOverTime: rot }));
                      setMessage(`Chart dates set to last ${age.label}.`);
                    }}>
                    {age.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Actions */}
            <div style={{ display: "flex", gap: 8, marginBottom: "var(--space-5)", flexWrap: "wrap" }}>
              <button type="button" className="btn" style={{ fontSize: "0.78rem", padding: "6px 14px", background: "#10b981" }}
                onClick={async () => {
                  if (!editingSel) return;
                  setMessage("Seeding products, orders & notifications...");
                  const res = await authFetch(`${API}/admin/sandbox/${editingSel.id}/seed`, {
                    method: "POST", headers: { ...headers, "Content-Type": "application/json" },
                    credentials: "include",
                  });
                  const data = await res.json() as { results?: string[] };
                  setMessage(data.results?.join(" · ") || "Seeded!");
                }}>
                🌱 Seed Products & Orders
              </button>
              <button type="button" className="btn" style={{ fontSize: "0.78rem", padding: "6px 14px", background: "#f59e0b" }}
                onClick={async () => {
                  if (!editingSel || !confirm("Reset all sandbox data to defaults?")) return;
                  await authFetch(`${API}/admin/sandbox/${editingSel.id}/reset`, {
                    method: "POST", headers: { ...headers, "Content-Type": "application/json" },
                    credentials: "include",
                  });
                  setMessage("Sandbox data reset to defaults.");
                  startEditing(editingSel.id);
                }}>
                🔄 Reset to Defaults
              </button>
              <button type="button" className="btn-outline" style={{ fontSize: "0.78rem", padding: "6px 14px" }}
                onClick={() => {
                  const blob = new Blob([JSON.stringify({ analytics, finances }, null, 2)], { type: "application/json" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a"); a.href = url; a.download = `sandbox-${editingSel?.store_slug || "config"}.json`; a.click();
                  URL.revokeObjectURL(url);
                }}>
                📥 Export Config
              </button>
              <label className="btn-outline" style={{ fontSize: "0.78rem", padding: "6px 14px", cursor: "pointer", display: "inline-flex", alignItems: "center" }}>
                📤 Import Config
                <input type="file" accept=".json" style={{ display: "none" }} onChange={async (e) => {
                  const file = e.target.files?.[0]; if (!file || !editingSel) return;
                  try {
                    const text = await file.text();
                    const data = JSON.parse(text);
                    if (data.analytics) setAnalytics(data.analytics);
                    if (data.finances) setFinances(data.finances);
                    setMessage("Config imported. Click Save to apply.");
                  } catch { setMessage("Invalid JSON file."); }
                  e.target.value = "";
                }} />
              </label>
              <button type="button" className="btn-outline" style={{ fontSize: "0.78rem", padding: "6px 14px" }}
                onClick={() => {
                  if (!editingSel) return;
                  // Open mobile-sized preview
                  const w = window.open(`/store/${editingSel.store_slug}`, "_blank",
                    "width=375,height=812,menubar=no,toolbar=no,location=no,status=no");
                  if (w) w.document.title = `Mobile Preview — ${editingSel.name}`;
                }}>
                📱 Mobile Preview
              </button>
            </div>

            {/* Smart Sales Dragger */}
            <h3 style={{ fontSize: "0.9rem", fontWeight: 700, margin: "0 0 var(--space-3)", color: "#6366f1" }}>
              Sales Simulator
            </h3>
            <div style={{ marginBottom: "var(--space-5)", background: "#f8f7ff", borderRadius: 12, padding: "16px 20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "#6b7280" }}>Drag to simulate sales</span>
                <span style={{ fontSize: "1.3rem", fontWeight: 900, color: "#7c3aed" }}>{analytics.totalOrders} sales</span>
              </div>
              <input type="range" min={0} max={500} step={1} value={analytics.totalOrders}
                onChange={(e) => {
                  const orders = Number(e.target.value);
                  const avgPrice = 310;
                  const markup = 85;
                  const fee = markup * 0.15;
                  const rev = orders * avgPrice;
                  const earn = Math.round(orders * (markup - fee));
                  const views = Math.round(orders * 42);
                  const days = 30;
                  const perDay = Math.max(0.5, orders / days);
                  const rot = Array.from({ length: days }, (_, i) => {
                    const d = new Date(); d.setDate(d.getDate() - (days - 1 - i));
                    const trend = 0.5 + (i / days) * 1.0; // upward trend
                    const jitter = 0.6 + Math.sin(i * 0.8) * 0.3 + Math.random() * 0.2;
                    return { date: d.toISOString().slice(0, 10), revenue: Math.round(perDay * avgPrice * jitter * trend), orders: Math.max(0, Math.round(perDay * jitter * trend)) };
                  });
                  setAnalytics({
                    ...analytics,
                    totalRevenue: rev, totalEarnings: earn, totalOrders: orders,
                    totalProducts: Math.min(Math.max(Math.round(orders / 4), 1), 50),
                    averageOrderValue: avgPrice,
                    conversionRate: views > 0 ? Math.round((orders / views) * 10000) / 100 : 0,
                    revenueOverTime: rot,
                    topProducts: orders > 0 ? [
                      { name: "Badass Bikers Tee", sales: Math.round(orders * 0.35), revenue: Math.round(rev * 0.35) },
                      { name: "Forex Robot Tee", sales: Math.round(orders * 0.25), revenue: Math.round(rev * 0.25) },
                      { name: "Sunset Vibes", sales: Math.round(orders * 0.2), revenue: Math.round(rev * 0.2) },
                      { name: "SA Heritage", sales: Math.round(orders * 0.12), revenue: Math.round(rev * 0.12) },
                      { name: "Streetwear Logo", sales: Math.round(orders * 0.08), revenue: Math.round(rev * 0.08) },
                    ] : [],
                    ordersByStatus: orders > 0 ? [
                      { status: "delivered", count: Math.round(orders * 0.45) },
                      { status: "shipped", count: Math.round(orders * 0.2) },
                      { status: "paid", count: Math.round(orders * 0.15) },
                      { status: "processing", count: Math.round(orders * 0.12) },
                      { status: "cancelled", count: Math.round(orders * 0.08) },
                    ] : [],
                  });
                  setFinances({
                    availableBalance: Math.round(earn * 0.45),
                    pendingBalance: Math.round(earn * 0.2),
                    totalWithdrawn: Math.round(earn * 0.35),
                    lifetimeEarnings: earn,
                  });
                }}
                style={{ width: "100%", accentColor: "#7c3aed", height: 8, cursor: "pointer" }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.65rem", color: "#9ca3af", marginTop: 4 }}>
                <span>0</span><span>50</span><span>100</span><span>200</span><span>500</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 12 }}>
                <div style={{ textAlign: "center", padding: "6px 0" }}>
                  <div style={{ fontSize: "0.65rem", color: "#6b7280" }}>Revenue</div>
                  <div style={{ fontSize: "0.95rem", fontWeight: 800, color: "#7c3aed" }}>R{analytics.totalRevenue.toLocaleString()}</div>
                </div>
                <div style={{ textAlign: "center", padding: "6px 0" }}>
                  <div style={{ fontSize: "0.65rem", color: "#6b7280" }}>Earnings</div>
                  <div style={{ fontSize: "0.95rem", fontWeight: 800, color: "#22c55e" }}>R{analytics.totalEarnings.toLocaleString()}</div>
                </div>
                <div style={{ textAlign: "center", padding: "6px 0" }}>
                  <div style={{ fontSize: "0.65rem", color: "#6b7280" }}>Page Views</div>
                  <div style={{ fontSize: "0.95rem", fontWeight: 800, color: "#f59e0b" }}>{Math.round(analytics.totalOrders * 42).toLocaleString()}</div>
                </div>
              </div>
            </div>

            {/* Quick Presets */}
            <h3 style={{ fontSize: "0.9rem", fontWeight: 700, margin: "0 0 var(--space-3)", color: "#6366f1" }}>
              Quick Presets
            </h3>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: "var(--space-4)" }}>
              {[
                { label: "🌱 New Seller", orders: 0 },
                { label: "Starter (10)", orders: 10 },
                { label: "Growing (30)", orders: 30 },
                { label: "Popular (50)", orders: 50 },
                { label: "⭐ Established (100)", orders: 100 },
                { label: "🏆 Top Seller (150)", orders: 150 },
                { label: "💎 Star (500)", orders: 500 },
              ].map((p) => {
                const avgPrice = 310;
                const markup = 85;
                const fee = markup * 0.15;
                const rev = p.orders * avgPrice;
                const earn = p.orders * (markup - fee);
                const views = Math.round(p.orders * 42);
                const days = 30;
                const perDay = Math.max(1, Math.round(p.orders / days));
                const rot = Array.from({ length: days }, (_, i) => {
                  const d = new Date(); d.setDate(d.getDate() - (days - 1 - i));
                  const jitter = 0.7 + Math.random() * 0.6;
                  return { date: d.toISOString().slice(0, 10), revenue: Math.round(perDay * avgPrice * jitter), orders: Math.round(perDay * jitter) };
                });
                return (
                  <button key={p.label} type="button" onClick={() => {
                    setAnalytics({
                      ...analytics,
                      totalRevenue: rev, totalEarnings: earn, totalOrders: p.orders,
                      totalProducts: Math.min(p.orders, 12), averageOrderValue: avgPrice,
                      conversionRate: Math.round((p.orders / views) * 10000) / 100,
                      revenueOverTime: rot,
                      topProducts: [
                        { name: "Badass Bikers Tee", sales: Math.round(p.orders * 0.35), revenue: Math.round(rev * 0.35) },
                        { name: "Forex Robot Tee", sales: Math.round(p.orders * 0.25), revenue: Math.round(rev * 0.25) },
                        { name: "Sunset Vibes", sales: Math.round(p.orders * 0.2), revenue: Math.round(rev * 0.2) },
                      ],
                      ordersByStatus: [
                        { status: "delivered", count: Math.round(p.orders * 0.5) },
                        { status: "shipped", count: Math.round(p.orders * 0.2) },
                        { status: "paid", count: Math.round(p.orders * 0.15) },
                        { status: "processing", count: Math.round(p.orders * 0.1) },
                        { status: "cancelled", count: Math.round(p.orders * 0.05) },
                      ],
                    });
                    setFinances({ availableBalance: Math.round(earn * 0.45), pendingBalance: Math.round(earn * 0.2), totalWithdrawn: Math.round(earn * 0.35), lifetimeEarnings: earn });
                  }}
                    style={{ padding: "6px 14px", borderRadius: 8, border: "1px solid #e5e7eb", background: "#fff", color: "#374151", fontSize: "0.75rem", fontWeight: 600, cursor: "pointer", transition: "all 0.15s" }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "#f5f3ff"; e.currentTarget.style.borderColor = "#7c3aed"; e.currentTarget.style.color = "#4c1d95"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "#fff"; e.currentTarget.style.borderColor = "#e5e7eb"; e.currentTarget.style.color = "#374151"; }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Visual Editor — 3 tabs showing exactly what the seller sees */}
            <h3 style={{ fontSize: "0.9rem", fontWeight: 700, margin: "0 0 var(--space-2)", color: "#6366f1" }}>
              👁️ Dashboard Preview
            </h3>
            {/* Tab selector */}
            <div style={{ display: "flex", gap: 0, marginBottom: 16, borderBottom: "2px solid #e5e7eb" }}>
              {(["overview", "analytics", "finances"] as const).map((t) => (
                <button key={t} type="button" onClick={() => setPreviewTab(t)}
                  style={{
                    padding: "8px 20px", border: "none", cursor: "pointer", fontSize: "0.82rem", fontWeight: 600,
                    background: "none", color: previewTab === t ? "#6366f1" : "#6b7280",
                    borderBottom: previewTab === t ? "2px solid #6366f1" : "2px solid transparent",
                    marginBottom: -2, textTransform: "capitalize",
                  }}>
                  {t === "overview" ? "📊 Overview" : t === "analytics" ? "📈 Analytics" : "💰 Finances"}
                </button>
              ))}
            </div>

            {/* Preview content */}
            {(() => {
              const R = (n: number) => `R${n.toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
              const rot = Array.isArray(analytics.revenueOverTime) ? analytics.revenueOverTime : [];
              const maxRev = Math.max(...rot.map((d: Record<string, unknown>) => Number(d.revenue || 0)), 1);
              const cardStyle = (label: string, value: string, color: string) => (
                <div key={label} style={{ background: "#fff", borderRadius: 10, padding: "12px 14px", border: "1px solid #f3f4f6" }}>
                  <div style={{ fontSize: "0.68rem", color: "#9ca3af", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.03em" }}>{label}</div>
                  <div style={{ fontSize: "1rem", fontWeight: 700, color, marginTop: 2 }}>{value}</div>
                </div>
              );

              if (previewTab === "overview") return (
                <div style={{ background: "#f8f9fb", borderRadius: 12, border: "1px solid #e5e7eb", padding: 16, marginBottom: 16 }}>
                  <div style={{ fontSize: "0.72rem", color: "#9ca3af", marginBottom: 10 }}>This is what the seller sees on their Overview page</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 14 }}>
                    {cardStyle("Page Views (30d)", String(Math.round(analytics.totalOrders * 40)), "#ec4899")}
                    {cardStyle("Orders (30d)", String(analytics.totalOrders), "#14b8a6")}
                    {cardStyle("Revenue (30d)", R(analytics.totalRevenue), "#7c3aed")}
                    {cardStyle("Earnings (30d)", R(analytics.totalEarnings), "#f59e0b")}
                    {cardStyle("Total Orders", String(analytics.totalOrders), "#3b82f6")}
                    {cardStyle("Products Listed", String(analytics.totalProducts), "#6366f1")}
                  </div>
                  {rot.length > 0 && (
                    <>
                      <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#374151", marginBottom: 6 }}>Revenue & Orders — Last 30 Days</div>
                      <div style={{ height: 70, display: "flex", alignItems: "flex-end", gap: 1, marginBottom: 4 }}>
                        {rot.slice(-30).map((d: Record<string, unknown>, i: number) => (
                          <div key={i} title={`${d.date}: ${R(Number(d.revenue || 0))} (${d.orders} orders)`}
                            style={{ flex: 1, height: `${Math.max((Number(d.revenue || 0) / maxRev) * 100, 3)}%`, background: "linear-gradient(180deg, #8b5cf6, #6366f1)", borderRadius: "2px 2px 0 0", minWidth: 2 }} />
                        ))}
                      </div>
                      <div style={{ fontSize: "0.62rem", color: "#9ca3af", textAlign: "center" }}>Daily revenue</div>
                    </>
                  )}
                </div>
              );

              if (previewTab === "analytics") return (
                <div style={{ background: "#f8f9fb", borderRadius: 12, border: "1px solid #e5e7eb", padding: 16, marginBottom: 16 }}>
                  <div style={{ fontSize: "0.72rem", color: "#9ca3af", marginBottom: 10 }}>This is what the seller sees on their Analytics page</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 14 }}>
                    {cardStyle("Total Revenue", R(analytics.totalRevenue), "#7c3aed")}
                    {cardStyle("Total Earnings", R(analytics.totalEarnings), "#22c55e")}
                    {cardStyle("Total Orders", String(analytics.totalOrders), "#6366f1")}
                    {cardStyle("Avg Order Value", R(analytics.averageOrderValue), "#f59e0b")}
                    {cardStyle("Conversion Rate", `${analytics.conversionRate}%`, "#06b6d4")}
                    {cardStyle("Products", String(analytics.totalProducts), "#8b5cf6")}
                  </div>
                  {/* Top products */}
                  {Array.isArray(analytics.topProducts) && analytics.topProducts.length > 0 && (
                    <div style={{ marginBottom: 12 }}>
                      <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#374151", marginBottom: 6 }}>Top Products</div>
                      {(analytics.topProducts as Array<Record<string, unknown>>).map((p, i) => (
                        <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: "0.82rem", borderBottom: "1px solid #f3f4f6" }}>
                          <span>{String(p.name)}</span>
                          <span style={{ fontWeight: 600, color: "#059669" }}>{Number(p.sales)} sales · {R(Number(p.revenue))}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* Orders by status */}
                  {Array.isArray(analytics.ordersByStatus) && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {(analytics.ordersByStatus as Array<Record<string, unknown>>).map((s, i) => (
                        <span key={i} style={{ padding: "3px 10px", borderRadius: 12, fontSize: "0.72rem", fontWeight: 600, background: "#f3f4f6", color: "#374151" }}>
                          {String(s.status)}: {Number(s.count)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );

              // Finances tab
              return (
                <div style={{ background: "#f8f9fb", borderRadius: 12, border: "1px solid #e5e7eb", padding: 16, marginBottom: 16 }}>
                  <div style={{ fontSize: "0.72rem", color: "#9ca3af", marginBottom: 10 }}>This is what the seller sees on their Finances page</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 14 }}>
                    {cardStyle("Available Balance", R(finances.availableBalance), "#10b981")}
                    {cardStyle("Pending Balance", R(finances.pendingBalance), "#f59e0b")}
                    {cardStyle("Total Earnings", R(finances.lifetimeEarnings), "#7c3aed")}
                  </div>
                  <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#374151", marginBottom: 6 }}>Monthly Summary</div>
                  {(() => {
                    // Build monthly from revenueOverTime
                    const monthMap: Record<string, { orders: number; rev: number }> = {};
                    for (const d of rot) {
                      const m = String((d as Record<string, unknown>).date || "").slice(0, 7);
                      if (!m) continue;
                      if (!monthMap[m]) monthMap[m] = { orders: 0, rev: 0 };
                      monthMap[m].orders += Number((d as Record<string, unknown>).orders || 0);
                      monthMap[m].rev += Number((d as Record<string, unknown>).revenue || 0);
                    }
                    const months = Object.entries(monthMap).sort((a, b) => b[0].localeCompare(a[0]));
                    return months.length > 0 ? (
                      <table style={{ width: "100%", fontSize: "0.78rem", borderCollapse: "collapse" }}>
                        <thead><tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                          <th style={{ textAlign: "left", padding: 4 }}>Month</th>
                          <th style={{ textAlign: "right", padding: 4 }}>Orders</th>
                          <th style={{ textAlign: "right", padding: 4 }}>Revenue</th>
                          <th style={{ textAlign: "right", padding: 4 }}>Earnings</th>
                        </tr></thead>
                        <tbody>{months.map(([m, d]) => (
                          <tr key={m} style={{ borderBottom: "1px solid #f3f4f6" }}>
                            <td style={{ padding: 4 }}>{m}</td>
                            <td style={{ textAlign: "right", padding: 4 }}>{d.orders}</td>
                            <td style={{ textAlign: "right", padding: 4 }}>{R(d.rev)}</td>
                            <td style={{ textAlign: "right", padding: 4, color: "#059669", fontWeight: 600 }}>{R(Math.round(d.rev * 0.47))}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    ) : <div style={{ color: "#9ca3af", fontSize: "0.82rem" }}>No data — select a scenario above</div>;
                  })()}
                </div>
              );
            })()}

            <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
              <button type="button" className="btn" onClick={saveOverrides} disabled={saving} style={{ flex: 1 }}>
                {saving ? "Saving..." : "Save Demo Data"}
              </button>
              <button type="button" className="btn-outline" onClick={() => {
                setAnalytics({ ...DEFAULT_ANALYTICS });
                setFinances({ ...DEFAULT_FINANCES });
                setMessage("Reset to defaults — click Save to apply.");
              }} style={{ fontSize: "0.78rem" }}>
                Reset Defaults
              </button>
              <button type="button" className="btn-outline" onClick={() => {
                const blob = new Blob([JSON.stringify({ analytics, finances }, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a"); a.href = url; a.download = `sandbox-${editingSel?.store_slug || "config"}.json`; a.click();
                URL.revokeObjectURL(url);
              }} style={{ fontSize: "0.78rem" }}>
                Export JSON
              </button>
              <button type="button" className="btn-outline" onClick={() => setEditingSeller(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====== Dashboard Preview ====== */}
      {previewSeller && previewAnalytics && previewFinances && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center", backdropFilter: "blur(4px)" }}
          onClick={() => setPreviewSeller(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#f8f9fb", borderRadius: 20, width: "95vw", maxWidth: 900, maxHeight: "90vh", overflowY: "auto", boxShadow: "0 24px 80px rgba(0,0,0,0.25)" }}>
            {/* Header bar */}
            <div style={{ background: "linear-gradient(135deg, #7c3aed, #6366f1)", borderRadius: "20px 20px 0 0", padding: "20px 28px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ color: "#fff", fontSize: "1.2rem", fontWeight: 800 }}>{previewSeller.name}</div>
                <div style={{ color: "rgba(255,255,255,0.7)", fontSize: "0.78rem" }}>/store/{previewSeller.store_slug} &middot; Sandbox Dashboard Preview</div>
              </div>
              <button type="button" onClick={() => setPreviewSeller(null)} style={{ background: "rgba(255,255,255,0.2)", border: "none", borderRadius: 8, color: "#fff", padding: "6px 16px", cursor: "pointer", fontWeight: 600, fontSize: "0.82rem" }}>Close</button>
            </div>

            <div style={{ padding: "24px 28px" }}>
              {/* KPI Cards */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, marginBottom: 24 }}>
                {[
                  { label: "Total Sales", value: `R${previewAnalytics.totalRevenue.toLocaleString()}`, color: "#7c3aed" },
                  { label: "Total Profit", value: `R${previewAnalytics.totalEarnings.toLocaleString()}`, color: "#22c55e" },
                  { label: "Total Orders", value: String(previewAnalytics.totalOrders), color: "#6366f1" },
                  { label: "Products", value: String(previewAnalytics.totalProducts), color: "#06b6d4" },
                  { label: "Avg Order Value", value: `R${previewAnalytics.averageOrderValue.toFixed(2)}`, color: "#f59e0b" },
                  { label: "Conversion", value: `${previewAnalytics.conversionRate.toFixed(1)}%`, color: "#22c55e" },
                ].map((k) => (
                  <div key={k.label} style={{ background: "#fff", borderRadius: 14, padding: "16px 18px", boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }}>
                    <div style={{ fontSize: "0.68rem", color: "#6b7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>{k.label}</div>
                    <div style={{ fontSize: "1.3rem", fontWeight: 800, color: k.color }}>{k.value}</div>
                  </div>
                ))}
              </div>

              {/* Revenue chart placeholder */}
              {previewAnalytics.revenueOverTime.length > 0 && (
                <div style={{ background: "#fff", borderRadius: 14, padding: "20px 24px", marginBottom: 20, boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }}>
                  <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#111827", marginBottom: 12 }}>Revenue Over Time</div>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 120 }}>
                    {(() => {
                      const maxRev = Math.max(...previewAnalytics.revenueOverTime.map((d) => d.revenue), 1);
                      return previewAnalytics.revenueOverTime.map((d) => (
                        <div key={d.date} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                          <div style={{ fontSize: "0.6rem", color: "#6b7280", fontWeight: 600 }}>R{d.revenue}</div>
                          <div style={{ width: "100%", background: "linear-gradient(to top, #7c3aed, #a78bfa)", borderRadius: "6px 6px 2px 2px", height: `${(d.revenue / maxRev) * 90}px`, minHeight: 4 }} />
                          <div style={{ fontSize: "0.55rem", color: "#9ca3af" }}>{d.date.slice(5)}</div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              )}

              {/* Top Products + Finances side by side */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                {/* Top Products */}
                {previewAnalytics.topProducts.length > 0 && (
                  <div style={{ background: "#fff", borderRadius: 14, padding: "20px 24px", boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }}>
                    <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#111827", marginBottom: 12 }}>Top Products</div>
                    {previewAnalytics.topProducts.map((p, i) => (
                      <div key={p.name} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: i < previewAnalytics.topProducts.length - 1 ? "1px solid #f3f4f6" : "none" }}>
                        <span style={{ fontSize: "0.82rem", fontWeight: 500 }}>{p.name}</span>
                        <span style={{ fontSize: "0.78rem", color: "#7c3aed", fontWeight: 700 }}>R{p.revenue.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Finances */}
                <div style={{ background: "#fff", borderRadius: 14, padding: "20px 24px", boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }}>
                  <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#111827", marginBottom: 12 }}>Finances</div>
                  {[
                    { label: "Available Balance", value: `R${previewFinances.availableBalance.toLocaleString()}`, color: "#22c55e" },
                    { label: "Pending Balance", value: `R${previewFinances.pendingBalance.toLocaleString()}`, color: "#f59e0b" },
                    { label: "Total Withdrawn", value: `R${previewFinances.totalWithdrawn.toLocaleString()}`, color: "#6366f1" },
                    { label: "Lifetime Earnings", value: `R${previewFinances.lifetimeEarnings.toLocaleString()}`, color: "#7c3aed" },
                  ].map((f) => (
                    <div key={f.label} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #f3f4f6" }}>
                      <span style={{ fontSize: "0.82rem", color: "#6b7280" }}>{f.label}</span>
                      <span style={{ fontSize: "0.88rem", fontWeight: 700, color: f.color }}>{f.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Order Status */}
              {previewAnalytics.ordersByStatus.length > 0 && (
                <div style={{ background: "#fff", borderRadius: 14, padding: "20px 24px", marginTop: 16, boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }}>
                  <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#111827", marginBottom: 12 }}>Orders by Status</div>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    {previewAnalytics.ordersByStatus.map((s) => (
                      <div key={s.status} style={{ padding: "6px 14px", borderRadius: 20, background: s.status === "delivered" ? "#dcfce7" : s.status === "shipped" ? "#cffafe" : s.status === "cancelled" ? "#fee2e2" : "#ede9fe", fontSize: "0.78rem", fontWeight: 600, color: s.status === "delivered" ? "#166534" : s.status === "shipped" ? "#0e7490" : s.status === "cancelled" ? "#991b1b" : "#5b21b6" }}>
                        {s.status}: {s.count}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function NumField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  const [text, setText] = useState(String(value));
  // Sync external value changes
  useEffect(() => { setText(String(value)); }, [value]);
  return (
    <div>
      <label className="form-label" style={{ fontSize: "0.78rem" }}>{label}</label>
      <input
        className="form-input"
        type="text"
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          const raw = e.target.value.replace(",", ".");
          setText(raw);
          const num = parseFloat(raw);
          if (!isNaN(num)) onChange(num);
        }}
        onBlur={() => {
          const num = parseFloat(text.replace(",", "."));
          if (!isNaN(num)) { onChange(num); setText(String(num)); }
        }}
        style={{ fontSize: "0.88rem" }}
      />
    </div>
  );
}
