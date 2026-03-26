import { useState, useEffect, useCallback } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";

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

interface SandboxAnalytics {
  totalOrders: number;
  grossSales: number;
  sellerEarnings: number;
  totalProducts: number;
  avgOrdersPerProduct: number;
  totalViews: number;
  conversionRate: number;
  averageOrderValue: number;
}

interface SandboxFinances {
  availableBalance: number;
  pendingBalance: number;
  totalWithdrawn: number;
  lifetimeEarnings: number;
}

const DEFAULT_ANALYTICS: SandboxAnalytics = {
  totalOrders: 47,
  grossSales: 12450,
  sellerEarnings: 8715,
  totalProducts: 12,
  avgOrdersPerProduct: 3.9,
  totalViews: 2840,
  conversionRate: 1.65,
  averageOrderValue: 264.89,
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

  // Create form
  const [showCreate, setShowCreate] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createSlug, setCreateSlug] = useState("");
  const [creating, setCreating] = useState(false);

  // Edit form
  const [editingSeller, setEditingSeller] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<SandboxAnalytics>(DEFAULT_ANALYTICS);
  const [finances, setFinances] = useState<SandboxFinances>(DEFAULT_FINANCES);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const headers = getAuthHeaders(user);

  const fetchSellers = useCallback(async () => {
    try {
      const res = await fetch(`${API}/admin/sandbox`, { headers });
      const data = await res.json();
      setSellers(data.sellers ?? []);
    } catch { /* ignore */ }
    setLoading(false);
  }, [user]);

  useEffect(() => { fetchSellers(); }, [fetchSellers]);

  const handleCreate = async () => {
    if (!createName || !createEmail || !createPassword || !createSlug) return;
    setCreating(true);
    try {
      const res = await fetch(`${API}/admin/sandbox`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ name: createName, email: createEmail, password: createPassword, storeSlug: createSlug }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setShowCreate(false);
      setCreateName(""); setCreateEmail(""); setCreatePassword(""); setCreateSlug("");
      fetchSellers();
      setMessage("Sandbox seller created successfully!");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to create");
    }
    setCreating(false);
  };

  const startEditing = async (sellerId: string) => {
    setEditingSeller(sellerId);
    try {
      const res = await fetch(`${API}/admin/sandbox/${sellerId}`, { headers });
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
      await fetch(`${API}/admin/sandbox/${editingSeller}`, {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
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
      <div className="page-header">
        <h1 className="page-header__title">Sandbox / Demo Accounts</h1>
        <p className="page-header__subtitle">
          Create demo seller accounts with fake analytics for social media demos. These accounts don't affect real platform data.
        </p>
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
        <button type="button" className="btn" onClick={() => setShowCreate(!showCreate)}>
          {showCreate ? "Cancel" : "+ Create Sandbox Seller"}
        </button>
      </div>

      {/* Create form */}
      {showCreate && (
        <div className="card" style={{ marginBottom: "var(--space-6)", maxWidth: 500 }}>
          <h3 style={{ margin: "0 0 var(--space-4)" }}>New Sandbox Seller</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <div>
              <label className="form-label">Name</label>
              <input className="form-input" value={createName} onChange={(e) => setCreateName(e.target.value)} placeholder="Demo Store" />
            </div>
            <div>
              <label className="form-label">Email</label>
              <input className="form-input" type="email" value={createEmail} onChange={(e) => setCreateEmail(e.target.value)} placeholder="demo@zomieks.com" />
            </div>
            <div>
              <label className="form-label">Password</label>
              <input className="form-input" type="text" value={createPassword} onChange={(e) => setCreatePassword(e.target.value)} placeholder="DemoPass123!" />
            </div>
            <div>
              <label className="form-label">Store Slug</label>
              <input className="form-input" value={createSlug} onChange={(e) => setCreateSlug(e.target.value)} placeholder="demo-store" />
            </div>
            <button type="button" className="btn" onClick={handleCreate} disabled={creating}>
              {creating ? "Creating..." : "Create Sandbox Seller"}
            </button>
          </div>
        </div>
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
                      <button
                        type="button"
                        className="btn-outline"
                        style={{ fontSize: "0.78rem", padding: "4px 12px" }}
                        onClick={() => startEditing(s.id)}
                      >
                        Configure Demo Data
                      </button>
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
              width: "100%", maxWidth: 640, maxHeight: "90vh", overflowY: "auto",
              boxShadow: "0 20px 60px rgba(0,0,0,0.18)",
            }}
          >
            <h2 style={{ margin: "0 0 0.5rem", fontSize: "1.2rem" }}>
              Configure: {editingSel.name}
            </h2>
            <p style={{ margin: "0 0 1.5rem", fontSize: "0.82rem", color: "var(--color-text-muted)" }}>
              Set fake analytics and finance data. This will be shown when the sandbox seller logs in.
            </p>

            {/* Analytics section */}
            <h3 style={{ fontSize: "0.9rem", fontWeight: 700, margin: "0 0 var(--space-3)", color: "var(--color-primary)" }}>
              Analytics
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)", marginBottom: "var(--space-5)" }}>
              <NumField label="Total Orders" value={analytics.totalOrders} onChange={(v) => setAnalytics({ ...analytics, totalOrders: v })} />
              <NumField label="Gross Sales (R)" value={analytics.grossSales} onChange={(v) => setAnalytics({ ...analytics, grossSales: v })} />
              <NumField label="Seller Earnings (R)" value={analytics.sellerEarnings} onChange={(v) => setAnalytics({ ...analytics, sellerEarnings: v })} />
              <NumField label="Total Products" value={analytics.totalProducts} onChange={(v) => setAnalytics({ ...analytics, totalProducts: v })} />
              <NumField label="Total Views" value={analytics.totalViews} onChange={(v) => setAnalytics({ ...analytics, totalViews: v })} />
              <NumField label="Conversion Rate (%)" value={analytics.conversionRate} onChange={(v) => setAnalytics({ ...analytics, conversionRate: v })} step={0.01} />
              <NumField label="Avg Order Value (R)" value={analytics.averageOrderValue} onChange={(v) => setAnalytics({ ...analytics, averageOrderValue: v })} step={0.01} />
              <NumField label="Avg Orders/Product" value={analytics.avgOrdersPerProduct} onChange={(v) => setAnalytics({ ...analytics, avgOrdersPerProduct: v })} step={0.1} />
            </div>

            {/* Finances section */}
            <h3 style={{ fontSize: "0.9rem", fontWeight: 700, margin: "0 0 var(--space-3)", color: "#16a34a" }}>
              Finances
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)", marginBottom: "var(--space-5)" }}>
              <NumField label="Available Balance (R)" value={finances.availableBalance} onChange={(v) => setFinances({ ...finances, availableBalance: v })} />
              <NumField label="Pending Balance (R)" value={finances.pendingBalance} onChange={(v) => setFinances({ ...finances, pendingBalance: v })} />
              <NumField label="Total Withdrawn (R)" value={finances.totalWithdrawn} onChange={(v) => setFinances({ ...finances, totalWithdrawn: v })} />
              <NumField label="Lifetime Earnings (R)" value={finances.lifetimeEarnings} onChange={(v) => setFinances({ ...finances, lifetimeEarnings: v })} />
            </div>

            <div style={{ display: "flex", gap: "var(--space-3)" }}>
              <button type="button" className="btn" onClick={saveOverrides} disabled={saving} style={{ flex: 1 }}>
                {saving ? "Saving..." : "Save Demo Data"}
              </button>
              <button type="button" className="btn-outline" onClick={() => setEditingSeller(null)} style={{ flex: 0 }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function NumField({ label, value, onChange, step }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <div>
      <label className="form-label" style={{ fontSize: "0.78rem" }}>{label}</label>
      <input
        className="form-input"
        type="number"
        step={step || 1}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        style={{ fontSize: "0.88rem" }}
      />
    </div>
  );
}
