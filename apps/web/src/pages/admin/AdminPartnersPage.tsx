import { useState, useEffect, useCallback } from "react";
import { API_BASE, authFetch } from "../../lib/api";

interface Partner {
  id: string;
  name: string;
  email: string;
  company_name: string | null;
  phone: string | null;
  is_active: number;
  contract_signed_at: string | null;
  created_at: string;
  total_earned?: number;
  total_paid?: number;
  balance_owed?: number;
}

/** Normalize API camelCase partner response to snake_case interface */
function normalizePartner(p: Record<string, unknown>): Partner {
  return {
    id: String(p.id || ""),
    name: String(p.name || ""),
    email: String(p.email || ""),
    company_name: p.companyName != null ? String(p.companyName) : p.company_name != null ? String(p.company_name) : null,
    phone: p.phone != null ? String(p.phone) : null,
    is_active: p.isActive != null ? (p.isActive ? 1 : 0) : Number(p.is_active || 0),
    contract_signed_at: p.contractSignedAt != null ? String(p.contractSignedAt) : p.contract_signed_at != null ? String(p.contract_signed_at) : null,
    created_at: String(p.createdAt || p.created_at || ""),
    total_earned: Number(p.totalEarned ?? p.total_earned ?? 0),
    total_paid: Number(p.totalPaid ?? p.total_paid ?? 0),
    balance_owed: Number(p.balanceOwed ?? p.balance_owed ?? 0),
  };
}

interface PartnerPrice {
  id: string;
  product_type: string;
  price_zar: number;
}

interface MarkupConfig {
  [productType: string]: number;
}

const PRODUCT_TYPES = [
  { key: "tshirt", label: "T-Shirt", icon: "👕" },
  { key: "hoodie", label: "Hoodie", icon: "🧥" },
  { key: "cap", label: "Cap", icon: "🧢" },
  { key: "mug", label: "Mug", icon: "☕" },
  { key: "poster", label: "Poster", icon: "🖼️" },
  { key: "tote_bag", label: "Tote Bag", icon: "👜" },
];

export function AdminPartnersPage() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingPrices, setEditingPrices] = useState<string | null>(null);
  const [prices, setPrices] = useState<PartnerPrice[]>([]);
  const [message, setMessage] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeTab, setActiveTab] = useState<"partners" | "markup" | "margin">("partners");

  // Create form
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newCompany, setNewCompany] = useState("");
  const [newPhone, setNewPhone] = useState("");

  // Price form
  const [newProductType, setNewProductType] = useState("tshirt");
  const [newPrice, setNewPrice] = useState("");

  // Platform markup
  const [markupConfig, setMarkupConfig] = useState<MarkupConfig>({});
  const [markupDirty, setMarkupDirty] = useState(false);
  const [savingMarkup, setSavingMarkup] = useState(false);

  // Margin overview
  const [marginData, setMarginData] = useState<Array<{
    product_type: string;
    cheapest_partner_cost: number;
    partner_name: string;
    platform_markup: number;
    base_price: number;
  }>>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState("");

  useEffect(() => {
    fetchPartners();
    fetchMarkup();
    fetchMarginOverview();
  }, []);

  const fetchPartners = async () => {
    try {
      const res = await authFetch(`${API_BASE}/admin/partners`);
      if (res.status === 403) {
        setMessage("Session expired or wrong account. Please log out and log in again via the Admin login page.");
        return;
      }
      const data = await res.json();
      setPartners((data.partners || []).map((p: Record<string, unknown>) => normalizePartner(p)));
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  };

  const fetchMarkup = async () => {
    try {
      const res = await authFetch(`${API_BASE}/admin/platform-markup`);
      if (res.ok) {
        const data = await res.json();
        setMarkupConfig(data.markup || {});
      }
    } catch { /* ignore */ }
  };

  const fetchMarginOverview = useCallback(async () => {
    try {
      const res = await authFetch(`${API_BASE}/admin/pricing/margin-overview`);
      if (res.ok) {
        const data = await res.json();
        setMarginData(data.products || []);
      }
    } catch { /* ignore */ }
  }, []);

  const syncBasePrices = async () => {
    setSyncing(true);
    setSyncResult("");
    try {
      const res = await authFetch(`${API_BASE}/admin/pricing/sync-base-prices`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setSyncResult(data.message || "Sync complete.");
        fetchMarginOverview();
      } else {
        const err = await res.json().catch(() => ({ error: "Unknown error" }));
        setSyncResult((err as { error?: string }).error || "Sync failed.");
      }
    } catch {
      setSyncResult("Sync failed.");
    } finally {
      setSyncing(false);
    }
  };

  const saveMarkup = async () => {
    setSavingMarkup(true);
    try {
      const res = await authFetch(`${API_BASE}/admin/platform-markup`, {
        method: "PUT",
        body: JSON.stringify({ markup: markupConfig }),
      });
      if (res.ok) {
        setMessage("Platform markup saved successfully.");
        setMarkupDirty(false);
        fetchMarginOverview();
      } else {
        const err = await res.json().catch(() => ({ error: "Unknown error" }));
        setMessage((err as { error?: string }).error || "Failed to save markup");
      }
    } catch {
      setMessage("Failed to save markup");
    } finally {
      setSavingMarkup(false);
    }
  };

  const createPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    try {
      const res = await authFetch(`${API_BASE}/admin/partners`, {
        method: "POST",
        body: JSON.stringify({
          name: newName, email: newEmail, password: newPassword,
          company_name: newCompany || undefined, phone: newPhone || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Unknown error" }));
        if (res.status === 403) {
          throw new Error("Session expired or wrong account. Please log out and log in again via the Admin login page.");
        }
        throw new Error(err.error || "Failed to create partner");
      }
      setMessage("Partner created successfully. Share the login link below with the partner.");
      setShowCreateForm(false);
      setNewName(""); setNewEmail(""); setNewPassword(""); setNewCompany(""); setNewPhone("");
      fetchPartners();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed");
    }
  };

  const toggleActive = async (partner: Partner) => {
    try {
      await authFetch(`${API_BASE}/admin/partners/${partner.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_active: partner.is_active ? 0 : 1 }),
      });
      fetchPartners();
    } catch { /* ignore */ }
  };

  const loadPrices = async (partnerId: string) => {
    try {
      const res = await authFetch(`${API_BASE}/admin/partners/${partnerId}/prices`);
      const data = await res.json();
      // Normalize API camelCase response to snake_case used by interface
      setPrices((data.prices || []).map((p: Record<string, unknown>) => ({
        id: String(p.id || ""),
        product_type: String(p.productType || p.product_type || ""),
        price_zar: Number(p.priceZar ?? p.price_zar ?? 0),
      })));
      setEditingPrices(partnerId);
    } catch { /* ignore */ }
  };

  const addPrice = async (partnerId: string) => {
    if (!newPrice || isNaN(Number(newPrice))) return;
    try {
      await authFetch(`${API_BASE}/admin/partners/${partnerId}/prices`, {
        method: "POST",
        body: JSON.stringify({ product_type: newProductType, price_zar: Number(newPrice) }),
      });
      setNewPrice("");
      loadPrices(partnerId);
    } catch { /* ignore */ }
  };

  const partnerLoginUrl = `${window.location.origin}/partner/login`;

  const copyLoginLink = () => {
    navigator.clipboard.writeText(partnerLoginUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Printing Partners</h1>
        <p className="page-header__subtitle">
          Manage printing partners, set prices, configure platform markup, and track margins.
        </p>
      </div>

      {message && (
        <div style={{
          padding: "var(--space-3) var(--space-4)", marginBottom: "var(--space-4)",
          borderRadius: "var(--radius-md)", fontSize: "0.88rem", fontWeight: 500,
          background: message.includes("success") ? "var(--color-success-light)" : "var(--color-danger-light)",
          color: message.includes("success") ? "var(--color-success)" : "var(--color-danger)",
        }}>
          {message}
        </div>
      )}

      {/* Partner Login Link Banner */}
      <div style={{
        padding: "14px 20px", marginBottom: "var(--space-4)",
        borderRadius: "var(--radius-md)", background: "#f5f3ff",
        border: "1px solid #c4b5fd", display: "flex", alignItems: "center",
        justifyContent: "space-between", flexWrap: "wrap", gap: 12,
      }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#4c1d95", marginBottom: 2 }}>
            Partner Login URL
          </div>
          <div style={{ fontSize: "0.82rem", color: "#6d28d9", fontFamily: "monospace", wordBreak: "break-all" }}>
            {partnerLoginUrl}
          </div>
        </div>
        <button type="button" onClick={copyLoginLink}
          style={{
            padding: "8px 16px", borderRadius: 8, border: "1px solid #8b5cf6",
            background: copiedLink ? "#8b5cf6" : "white", color: copiedLink ? "white" : "#7c3aed",
            fontWeight: 600, fontSize: "0.82rem", cursor: "pointer", transition: "all 0.15s",
            whiteSpace: "nowrap",
          }}>
          {copiedLink ? "✓ Copied!" : "📋 Copy Link"}
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 4, marginBottom: "var(--space-4)", borderBottom: "2px solid #e5e7eb", paddingBottom: 0 }}>
        {([
          { key: "partners" as const, label: "Partners" },
          { key: "markup" as const, label: "Platform Markup" },
          { key: "margin" as const, label: "Margin Overview" },
        ]).map((t) => (
          <button key={t.key} type="button" onClick={() => setActiveTab(t.key)}
            style={{
              padding: "10px 20px", border: "none", borderBottom: activeTab === t.key ? "2px solid #6366f1" : "2px solid transparent",
              background: "none", color: activeTab === t.key ? "#4338ca" : "#6b7280",
              fontWeight: activeTab === t.key ? 700 : 500, fontSize: "0.88rem", cursor: "pointer",
              marginBottom: -2, transition: "all 0.15s",
            }}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Partners Tab */}
      {activeTab === "partners" && (
        <>
          <div style={{ marginBottom: "var(--space-4)" }}>
            <button type="button" className="btn" onClick={() => setShowCreateForm(!showCreateForm)}>
              {showCreateForm ? "Cancel" : "+ Add Partner"}
            </button>
          </div>

          {showCreateForm && (
            <div className="card" style={{ maxWidth: 560, marginBottom: "var(--space-6)" }}>
              <h3 style={{ marginBottom: "var(--space-4)" }}>Create New Partner</h3>
              <form onSubmit={createPartner}>
                <div className="form-group" style={{ marginBottom: "var(--space-3)" }}>
                  <label className="form-label">Name *</label>
                  <input className="form-input" value={newName} onChange={(e) => setNewName(e.target.value)} required placeholder="Partner name" />
                </div>
                <div className="form-group" style={{ marginBottom: "var(--space-3)" }}>
                  <label className="form-label">Email *</label>
                  <input className="form-input" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required placeholder="partner@company.com" />
                </div>
                <div className="form-group" style={{ marginBottom: "var(--space-3)" }}>
                  <label className="form-label">Password *</label>
                  <input className="form-input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required placeholder="Set initial password" />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)", marginBottom: "var(--space-3)" }}>
                  <div className="form-group">
                    <label className="form-label">Company</label>
                    <input className="form-input" value={newCompany} onChange={(e) => setNewCompany(e.target.value)} placeholder="Company name" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Phone</label>
                    <input className="form-input" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="Phone number" />
                  </div>
                </div>
                <button type="submit" className="btn">Create Partner</button>
              </form>

              <div style={{ marginTop: 16, padding: 12, background: "#f5f3ff", borderRadius: 8, fontSize: "0.82rem", color: "#6d28d9" }}>
                After creating the partner, share the login URL above. They will need to sign the contract and set their prices on first login.
              </div>
            </div>
          )}

          {/* Partners List */}
          <div className="card">
            {partners.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state__icon">🖨️</div>
                <h3 className="empty-state__title">No partners yet</h3>
                <p className="empty-state__text">Add your first printing partner to get started.</p>
              </div>
            ) : (
              <div className="table-container">
                <table className="order-table">
                  <thead>
                    <tr>
                      <th>Partner</th>
                      <th>Email</th>
                      <th>Contract</th>
                      <th>Status</th>
                      <th>Balance</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {partners.map((p) => (
                      <>
                        <tr key={p.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{p.name}</div>
                            {p.company_name && (
                              <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>{p.company_name}</div>
                            )}
                          </td>
                          <td style={{ fontSize: "0.85rem" }}>{p.email}</td>
                          <td>
                            {p.contract_signed_at ? (
                              <span style={{ color: "var(--color-success)", fontSize: "0.82rem", fontWeight: 600 }}>
                                ✓ Signed {new Date(p.contract_signed_at).toLocaleDateString("en-ZA")}
                              </span>
                            ) : (
                              <span style={{ color: "var(--color-warning)", fontSize: "0.82rem" }}>Unsigned</span>
                            )}
                          </td>
                          <td>
                            <span className={`badge badge--${p.is_active ? "published" : "draft"}`}>
                              {p.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td>
                            <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                              R{(p.balance_owed || 0).toFixed(2)}
                            </div>
                            <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                              owed
                            </div>
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: "var(--space-2)" }}>
                              <button type="button" className="btn-outline" style={{ fontSize: "0.75rem", padding: "4px 10px" }}
                                onClick={() => editingPrices === p.id ? setEditingPrices(null) : loadPrices(p.id)}>
                                {editingPrices === p.id ? "Hide Prices" : "Prices"}
                              </button>
                              <button type="button" className="btn-outline" style={{ fontSize: "0.75rem", padding: "4px 10px" }}
                                onClick={() => toggleActive(p)}>
                                {p.is_active ? "Deactivate" : "Activate"}
                              </button>
                            </div>
                          </td>
                        </tr>
                        {editingPrices === p.id && (
                          <tr key={`${p.id}-prices`}>
                            <td colSpan={6} style={{ background: "var(--color-bg-secondary)", padding: "var(--space-4)" }}>
                              <h4 style={{ margin: "0 0 var(--space-3)" }}>Product Prices for {p.name}</h4>
                              {prices.length > 0 && (
                                <div style={{ marginBottom: "var(--space-3)" }}>
                                  {prices.map((pr) => (
                                    <div key={pr.id} style={{ display: "flex", justifyContent: "space-between", padding: "var(--space-2) 0", borderBottom: "1px solid var(--color-border-light)" }}>
                                      <span style={{ fontWeight: 600, textTransform: "capitalize" }}>{pr.product_type}</span>
                                      <span style={{ fontWeight: 700 }}>R{pr.price_zar.toFixed(2)}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                              <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-end" }}>
                                <div>
                                  <label className="form-label" style={{ fontSize: "0.78rem" }}>Product Type</label>
                                  <select className="form-input" value={newProductType} onChange={(e) => setNewProductType(e.target.value)}
                                    style={{ fontSize: "0.85rem", padding: "6px 10px" }}>
                                    {PRODUCT_TYPES.map((pt) => (
                                      <option key={pt.key} value={pt.key}>{pt.label}</option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="form-label" style={{ fontSize: "0.78rem" }}>Price (ZAR)</label>
                                  <input className="form-input" type="number" step="0.01" value={newPrice}
                                    onChange={(e) => setNewPrice(e.target.value)} placeholder="0.00"
                                    style={{ fontSize: "0.85rem", padding: "6px 10px", width: 120 }} />
                                </div>
                                <button type="button" className="btn" style={{ fontSize: "0.78rem", padding: "7px 14px" }}
                                  onClick={() => addPrice(p.id)}>
                                  Set Price
                                </button>
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Platform Markup Tab */}
      {activeTab === "markup" && (
        <div className="card">
          <h3 style={{ marginBottom: 4 }}>Platform Markup per Product Type</h3>
          <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)", marginBottom: "var(--space-4)" }}>
            Set the platform markup added on top of each partner's print cost. Base price = Partner cost + Platform markup.
            Sellers then add their own markup on top of the base price.
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16, marginBottom: 20 }}>
            {PRODUCT_TYPES.map((pt) => (
              <div key={pt.key} style={{
                border: "1px solid #e5e7eb", borderRadius: 12, padding: "16px 18px",
                background: markupConfig[pt.key] ? "#eef2ff" : "#fafafa",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <span style={{ fontSize: "1.2rem" }}>{pt.icon}</span>
                  <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>{pt.label}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontWeight: 600, color: "#6b7280", fontSize: "0.9rem" }}>R</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={markupConfig[pt.key] || ""}
                    onChange={(e) => {
                      setMarkupConfig((prev) => ({ ...prev, [pt.key]: Number(e.target.value) || 0 }));
                      setMarkupDirty(true);
                    }}
                    placeholder="0.00"
                    style={{
                      flex: 1, padding: "8px 10px", borderRadius: 8,
                      border: "1px solid #d1d5db", fontSize: "0.95rem", fontWeight: 600,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <button type="button" className="btn" onClick={saveMarkup} disabled={!markupDirty || savingMarkup}>
            {savingMarkup ? "Saving..." : "Save Markup"}
          </button>
        </div>
      )}

      {/* Margin Overview Tab */}
      {activeTab === "margin" && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12, marginBottom: "var(--space-4)" }}>
            <div>
              <h3 style={{ marginBottom: 4 }}>Pricing & Margin Overview</h3>
              <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>
                Shows the cheapest partner cost per product type, platform markup, and resulting base price.
              </p>
            </div>
            <button type="button" className="btn" onClick={syncBasePrices} disabled={syncing}
              style={{ whiteSpace: "nowrap", fontSize: "0.82rem" }}>
              {syncing ? "Syncing..." : "🔄 Sync Base Prices"}
            </button>
          </div>
          {syncResult && (
            <div style={{
              padding: "10px 14px", marginBottom: "var(--space-3)", borderRadius: 8,
              background: syncResult.includes("fail") ? "#fef2f2" : "#ecfdf5",
              color: syncResult.includes("fail") ? "#dc2626" : "#059669",
              fontSize: "0.85rem", fontWeight: 500,
            }}>
              {syncResult}
            </div>
          )}

          {marginData.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state__icon">📊</div>
              <h3 className="empty-state__title">No pricing data yet</h3>
              <p className="empty-state__text">Partners need to set their prices and you need to configure platform markup.</p>
            </div>
          ) : (
            <div className="table-container">
              <table className="order-table">
                <thead>
                  <tr>
                    <th>Product Type</th>
                    <th>Cheapest Partner Cost</th>
                    <th>Partner</th>
                    <th>Platform Markup</th>
                    <th>Base Price</th>
                    <th>Platform Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {marginData.map((row) => {
                    const margin = row.base_price > 0 ? ((row.platform_markup / row.base_price) * 100) : 0;
                    return (
                      <tr key={row.product_type}>
                        <td>
                          <span style={{ fontWeight: 600, textTransform: "capitalize" }}>
                            {PRODUCT_TYPES.find((pt) => pt.key === row.product_type)?.icon || ""}{" "}
                            {row.product_type.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td style={{ fontWeight: 600 }}>R{row.cheapest_partner_cost.toFixed(2)}</td>
                        <td style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>{row.partner_name}</td>
                        <td style={{ fontWeight: 600, color: "#059669" }}>R{row.platform_markup.toFixed(2)}</td>
                        <td style={{ fontWeight: 700, color: "#4338ca" }}>R{row.base_price.toFixed(2)}</td>
                        <td>
                          <span style={{
                            padding: "4px 10px", borderRadius: 6, fontSize: "0.82rem", fontWeight: 600,
                            background: margin > 30 ? "#ecfdf5" : margin > 15 ? "#fef3c7" : "#fef2f2",
                            color: margin > 30 ? "#059669" : margin > 15 ? "#d97706" : "#dc2626",
                          }}>
                            {margin.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
