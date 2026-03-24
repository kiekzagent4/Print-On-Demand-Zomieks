import { useState, useEffect } from "react";
import { API_BASE } from "../../lib/api";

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

interface PartnerPrice {
  id: string;
  product_type: string;
  price_zar: number;
}

export function AdminPartnersPage() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingPrices, setEditingPrices] = useState<string | null>(null);
  const [prices, setPrices] = useState<PartnerPrice[]>([]);
  const [message, setMessage] = useState("");

  // Create form
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newCompany, setNewCompany] = useState("");
  const [newPhone, setNewPhone] = useState("");

  // Price form
  const [newProductType, setNewProductType] = useState("tshirt");
  const [newPrice, setNewPrice] = useState("");

  const getHeaders = () => {
    const token = localStorage.getItem("zomieks_token");
    return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  };

  useEffect(() => {
    fetchPartners();
  }, []);

  const fetchPartners = async () => {
    try {
      const res = await fetch(`${API_BASE}/admin/partners`, { headers: getHeaders() });
      if (res.status === 403) {
        setMessage("Session expired or wrong account. Please log out and log in again via the Admin login page.");
        return;
      }
      const data = await res.json();
      setPartners(data.partners || []);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  };

  const createPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    try {
      const res = await fetch(`${API_BASE}/admin/partners`, {
        method: "POST",
        headers: getHeaders(),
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
      setMessage("Partner created successfully.");
      setShowCreateForm(false);
      setNewName(""); setNewEmail(""); setNewPassword(""); setNewCompany(""); setNewPhone("");
      fetchPartners();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed");
    }
  };

  const toggleActive = async (partner: Partner) => {
    try {
      await fetch(`${API_BASE}/admin/partners/${partner.id}`, {
        method: "PUT",
        headers: getHeaders(),
        body: JSON.stringify({ is_active: partner.is_active ? 0 : 1 }),
      });
      fetchPartners();
    } catch { /* ignore */ }
  };

  const loadPrices = async (partnerId: string) => {
    try {
      const res = await fetch(`${API_BASE}/admin/partners/${partnerId}/prices`, { headers: getHeaders() });
      const data = await res.json();
      setPrices(data.prices || []);
      setEditingPrices(partnerId);
    } catch { /* ignore */ }
  };

  const addPrice = async (partnerId: string) => {
    if (!newPrice || isNaN(Number(newPrice))) return;
    try {
      await fetch(`${API_BASE}/admin/partners/${partnerId}/prices`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ product_type: newProductType, price_zar: Number(newPrice) }),
      });
      setNewPrice("");
      loadPrices(partnerId);
    } catch { /* ignore */ }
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
          Manage printing partners, set prices, and track payments.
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
                                <option value="tshirt">T-Shirt</option>
                                <option value="hoodie">Hoodie</option>
                                <option value="cap">Cap</option>
                                <option value="mug">Mug</option>
                                <option value="poster">Poster</option>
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
  );
}
