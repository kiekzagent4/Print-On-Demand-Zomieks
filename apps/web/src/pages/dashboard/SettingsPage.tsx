import { useState, useEffect } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { useDashboard } from "../../context/DashboardContext";
import { API_BASE } from "../../lib/api";
import { PasswordStrengthMeter } from "../../components/PasswordStrengthMeter";

type Tab = "profile" | "security" | "store" | "billing";

export function SettingsPage() {
  const { user } = useAuth();
  const { planCode, currentPeriodEnd, subscriptionStatus } = useDashboard();
  const [activeTab, setActiveTab] = useState<Tab>("profile");
  const [name, setName] = useState(user?.name || "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  // Security tab
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");

  // Custom domain
  const [customDomain, setCustomDomain] = useState("");
  const [domainSaving, setDomainSaving] = useState(false);
  const [domainMessage, setDomainMessage] = useState("");

  useEffect(() => {
    if (!user) return;
    fetch(`${API_BASE}/seller/profile`, { headers: getAuthHeaders(user) })
      .then((r) => r.json())
      .then((data) => { if (data.profile?.name) setName(data.profile.name); })
      .catch(() => {});
    // Load custom domain
    fetch(`${API_BASE}/seller/custom-domain`, { headers: getAuthHeaders(user) })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data?.customDomain) setCustomDomain(data.customDomain); })
      .catch(() => {});
  }, [user]);

  const saveProfile = async () => {
    if (!user) return;
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch(`${API_BASE}/seller/profile`, {
        method: "PUT",
        headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (res.ok) setMessage("Profile updated successfully.");
      else setMessage("Failed to update profile.");
    } catch {
      setMessage("Network error.");
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async () => {
    if (!user) return;
    if (newPw !== confirmPw) { setMessage("Passwords don't match."); return; }
    if (newPw.length < 8) { setMessage("Password must be at least 8 characters."); return; }
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch(`${API_BASE}/seller/change-password`, {
        method: "PUT",
        headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage("Password changed successfully.");
        setCurrentPw(""); setNewPw(""); setConfirmPw("");
      } else {
        setMessage(data.error || "Failed to change password.");
      }
    } catch {
      setMessage("Network error.");
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "profile", label: "Profile" },
    { id: "security", label: "Security" },
    { id: "store", label: "Store" },
    { id: "billing", label: "Billing" },
  ];

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Settings</h1>
        <p className="page-header__subtitle">Manage your account and preferences.</p>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "0.25rem", marginBottom: "var(--space-6)", borderBottom: "1px solid var(--color-border)", paddingBottom: 0 }}>
        {tabs.map((tab) => (
          <button key={tab.id} type="button" onClick={() => { setActiveTab(tab.id); setMessage(""); }}
            style={{
              padding: "0.65rem 1.25rem", border: "none", background: "none",
              fontWeight: activeTab === tab.id ? 700 : 500,
              color: activeTab === tab.id ? "var(--color-primary)" : "var(--color-text-muted)",
              borderBottom: activeTab === tab.id ? "2px solid var(--color-primary)" : "2px solid transparent",
              cursor: "pointer", fontSize: "0.88rem", transition: "all 0.2s",
              marginBottom: -1,
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {message && (
        <div style={{
          padding: "0.75rem 1rem", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)",
          background: message.includes("success") ? "rgba(34, 197, 94, 0.1)" : "rgba(248, 113, 113, 0.1)",
          color: message.includes("success") ? "#22c55e" : "#f87171",
          border: `1px solid ${message.includes("success") ? "rgba(34, 197, 94, 0.2)" : "rgba(248, 113, 113, 0.2)"}`,
          fontSize: "0.88rem",
        }}>
          {message}
        </div>
      )}

      {/* Profile Tab */}
      {activeTab === "profile" && (
        <div className="card">
          <h3 style={{ marginBottom: "var(--space-4)" }}>Profile Information</h3>
          <div className="form-group">
            <label className="form-label">Display Name</label>
            <input type="text" className="form-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
          </div>
          <div className="form-group">
            <label className="form-label">Email</label>
            <input type="email" className="form-input" value={user?.email || ""} disabled
              style={{ opacity: 0.6, cursor: "not-allowed" }} />
            <p style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginTop: 4 }}>
              Email cannot be changed. Contact support if needed.
            </p>
          </div>
          <div className="form-group">
            <label className="form-label">Role</label>
            <input type="text" className="form-input" value={user?.role || ""} disabled
              style={{ opacity: 0.6, cursor: "not-allowed", textTransform: "capitalize" }} />
          </div>
          <button type="button" className="btn" onClick={saveProfile} disabled={saving}
            style={{ marginTop: "var(--space-4)" }}>
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      )}

      {/* Security Tab */}
      {activeTab === "security" && (
        <div className="card">
          <h3 style={{ marginBottom: "var(--space-4)" }}>Change Password</h3>
          <div className="form-group">
            <label className="form-label">Current Password</label>
            <input type="password" className="form-input" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">New Password</label>
            <input type="password" className="form-input" value={newPw} onChange={(e) => setNewPw(e.target.value)}
              placeholder="At least 8 characters" />
            <PasswordStrengthMeter password={newPw} />
          </div>
          <div className="form-group">
            <label className="form-label">Confirm New Password</label>
            <input type="password" className="form-input" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} />
          </div>
          <button type="button" className="btn" onClick={changePassword} disabled={saving}
            style={{ marginTop: "var(--space-4)" }}>
            {saving ? "Changing..." : "Change Password"}
          </button>
        </div>
      )}

      {/* Store Tab */}
      {activeTab === "store" && (
        <div className="card">
          <h3 style={{ marginBottom: "var(--space-4)" }}>Store Settings</h3>
          <div className="form-group">
            <label className="form-label">Store URL</label>
            <input type="text" className="form-input" value={user?.storeSlug ? `/store/${user.storeSlug}` : "Not set"} disabled
              style={{ opacity: 0.6, cursor: "not-allowed" }} />
          </div>
          <p style={{ color: "var(--color-text-muted)", fontSize: "0.88rem", marginBottom: "var(--space-4)" }}>
            Customize your store's appearance, theme, and layout in the Website Builder.
          </p>
          <a href="/dashboard/storefront" className="btn" style={{ textDecoration: "none", display: "inline-block", marginBottom: "var(--space-6)" }}>
            Go to Website Builder
          </a>

          {/* Custom Domain (Pro only) */}
          <div style={{ borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-5)", marginTop: "var(--space-5)" }}>
            <h4 style={{ marginBottom: "var(--space-3)", fontWeight: 700, display: "flex", alignItems: "center", gap: "0.5rem" }}>
              Custom Domain
              {planCode === "pro" && <span style={{ background: "#7c3aed", color: "#fff", fontSize: "0.65rem", padding: "2px 6px", borderRadius: "4px", fontWeight: 600 }}>PRO</span>}
            </h4>
            {planCode !== "pro" ? (
              <div style={{
                padding: "1.5rem", borderRadius: "var(--radius-md)",
                background: "linear-gradient(135deg, rgba(123,44,191,0.05), rgba(99,102,241,0.05))",
                border: "1px solid rgba(123,44,191,0.1)",
                textAlign: "center",
              }}>
                <p style={{ color: "var(--color-text-muted)", fontSize: "0.88rem", marginBottom: "var(--space-3)" }}>
                  Upgrade to Pro to use your own custom domain for your store.
                </p>
                <a href="/dashboard/settings" className="btn-outline" style={{ textDecoration: "none", display: "inline-block" }}
                  onClick={(e) => { e.preventDefault(); setActiveTab("billing"); }}>
                  View Pro Plan
                </a>
              </div>
            ) : (
              <>
                <div className="form-group">
                  <label className="form-label">Domain Name</label>
                  <input
                    type="text"
                    className="form-input"
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value.toLowerCase().trim())}
                    placeholder="mystore.com"
                  />
                  <small style={{ color: "var(--color-text-muted)", display: "block", marginTop: "0.25rem" }}>
                    Enter your domain without http:// or www.
                  </small>
                </div>
                <div style={{
                  background: "var(--color-surface-alt, #f8f9fa)", padding: "1rem", borderRadius: "var(--radius-md)",
                  fontSize: "0.8rem", color: "var(--color-text-muted)", marginBottom: "var(--space-4)",
                  lineHeight: 1.6,
                }}>
                  <strong style={{ color: "var(--color-text)" }}>DNS Setup Instructions:</strong><br />
                  1. Go to your domain registrar's DNS settings<br />
                  2. Add a CNAME record pointing to <code style={{ background: "rgba(0,0,0,0.05)", padding: "1px 4px", borderRadius: "3px" }}>zomieks.co.za</code><br />
                  3. Save the domain here and allow up to 24 hours for propagation
                </div>
                <button
                  type="button"
                  className="btn"
                  disabled={domainSaving}
                  onClick={async () => {
                    if (!user) return;
                    setDomainSaving(true);
                    setDomainMessage("");
                    try {
                      const res = await fetch(`${API_BASE}/seller/custom-domain`, {
                        method: "PUT",
                        headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
                        body: JSON.stringify({ customDomain: customDomain || null }),
                      });
                      const data = await res.json() as { ok?: boolean; error?: string };
                      if (res.ok) setDomainMessage("Custom domain saved successfully.");
                      else setDomainMessage(data.error || "Failed to save domain.");
                    } catch {
                      setDomainMessage("Network error.");
                    } finally {
                      setDomainSaving(false);
                    }
                  }}
                >
                  {domainSaving ? "Saving..." : "Save Domain"}
                </button>
                {customDomain && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ marginLeft: "0.5rem" }}
                    onClick={async () => {
                      if (!user) return;
                      setDomainSaving(true);
                      try {
                        const res = await fetch(`${API_BASE}/seller/custom-domain`, {
                          method: "PUT",
                          headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
                          body: JSON.stringify({ customDomain: null }),
                        });
                        if (res.ok) { setCustomDomain(""); setDomainMessage("Domain removed."); }
                      } catch { /* silent */ }
                      finally { setDomainSaving(false); }
                    }}
                  >
                    Remove Domain
                  </button>
                )}
                {domainMessage && <p style={{ color: domainMessage.includes("success") ? "var(--color-success)" : "var(--color-danger)", fontSize: "0.85rem", marginTop: "var(--space-2)" }}>{domainMessage}</p>}
              </>
            )}
          </div>
        </div>
      )}

      {/* Billing Tab */}
      {activeTab === "billing" && (
        <div className="card">
          <h3 style={{ marginBottom: "var(--space-4)" }}>Billing & Subscription</h3>
          {planCode === "pro" ? (
            <div style={{ marginBottom: "var(--space-4)" }}>
              <div style={{
                padding: "1.5rem", borderRadius: "var(--radius-md)",
                background: subscriptionStatus === "expired"
                  ? "linear-gradient(135deg, rgba(220, 38, 38, 0.08), rgba(239, 68, 68, 0.08))"
                  : "linear-gradient(135deg, rgba(16, 185, 129, 0.08), rgba(59, 130, 246, 0.08))",
                border: subscriptionStatus === "expired"
                  ? "1px solid rgba(220, 38, 38, 0.2)"
                  : "1px solid rgba(16, 185, 129, 0.2)",
                marginBottom: "var(--space-3)",
              }}>
                <div style={{ fontWeight: 700, fontSize: "1.1rem", marginBottom: "0.25rem", color: subscriptionStatus === "expired" ? "#dc2626" : "#10b981" }}>
                  Pro Plan {subscriptionStatus === "expired" ? "(Expired)" : ""}
                </div>
                {currentPeriodEnd && (
                  <div style={{ color: "var(--color-text-muted)", fontSize: "0.88rem", marginBottom: "0.5rem" }}>
                    {subscriptionStatus === "expired"
                      ? `Expired on: ${new Date(currentPeriodEnd).toLocaleDateString()}`
                      : `Renews: ${new Date(currentPeriodEnd).toLocaleDateString()}`}
                    {subscriptionStatus !== "expired" && (() => {
                      const days = Math.ceil((new Date(currentPeriodEnd).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                      return days <= 7 ? ` (${days} day${days !== 1 ? "s" : ""} remaining)` : "";
                    })()}
                  </div>
                )}
                <div style={{ color: "var(--color-text-muted)", fontSize: "0.88rem" }}>
                  {subscriptionStatus === "expired"
                    ? "Your Pro features have been limited. Renew to restore them."
                    : "All premium features unlocked."}
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.75rem" }}>
                <button type="button" className="btn" style={{ background: "#7c3aed", color: "#fff", fontWeight: 700 }}
                  onClick={async () => {
                    if (!user) return;
                    setSaving(true); setMessage("");
                    try {
                      const res = await fetch(`${API_BASE}/seller/subscription/renew`, {
                        method: "POST",
                        headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
                        body: JSON.stringify({ billingCycle: "monthly" }),
                      });
                      if (res.ok) { setMessage("Renewed! Reloading..."); window.location.reload(); }
                      else { const d = await res.json().catch(() => ({})); setMessage((d as { error?: string }).error || "Renewal failed."); }
                    } catch { setMessage("Network error."); }
                    finally { setSaving(false); }
                  }}
                  disabled={saving}
                >
                  Renew Monthly (R299)
                </button>
                <button type="button" className="btn-outline" style={{ fontWeight: 600 }}
                  onClick={async () => {
                    if (!user) return;
                    setSaving(true); setMessage("");
                    try {
                      const res = await fetch(`${API_BASE}/seller/subscription/renew`, {
                        method: "POST",
                        headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
                        body: JSON.stringify({ billingCycle: "yearly" }),
                      });
                      if (res.ok) { setMessage("Renewed! Reloading..."); window.location.reload(); }
                      else { const d = await res.json().catch(() => ({})); setMessage((d as { error?: string }).error || "Renewal failed."); }
                    } catch { setMessage("Network error."); }
                    finally { setSaving(false); }
                  }}
                  disabled={saving}
                >
                  Renew Yearly (R2990)
                </button>
              </div>
            </div>
          ) : (
            <>
              <div style={{
                padding: "1.5rem", borderRadius: "var(--radius-md)",
                background: "linear-gradient(135deg, rgba(123, 44, 191, 0.05), rgba(99, 102, 241, 0.05))",
                border: "1px solid rgba(123, 44, 191, 0.1)", marginBottom: "var(--space-4)",
              }}>
                <div style={{ fontWeight: 700, fontSize: "1.1rem", marginBottom: "0.25rem" }}>Free Plan</div>
                <div style={{ color: "var(--color-text-muted)", fontSize: "0.88rem" }}>
                  You're on the free plan. Upgrade to unlock Pro features.
                </div>
              </div>

              <div style={{
                background: "linear-gradient(135deg, #7c3aed, #6366f1)", borderRadius: "var(--radius-md)",
                padding: "1.5rem", color: "#fff", marginBottom: "var(--space-4)",
              }}>
                <h4 style={{ margin: "0 0 0.75rem", fontWeight: 700, fontSize: "1.1rem" }}>Upgrade to Pro</h4>
                <ul style={{ margin: "0 0 1rem", paddingLeft: "1.25rem", fontSize: "0.85rem", lineHeight: 2 }}>
                  <li>Up to 200 products & designs</li>
                  <li>Remove "Powered by Zomieks" branding</li>
                  <li>SEO tools (meta, favicon, OG images)</li>
                  <li>Enhanced analytics dashboard</li>
                  <li>Email notifications for new orders</li>
                  <li>Custom domain support</li>
                  <li>200 free AI image generation credits/month</li>
                </ul>
                <div style={{ display: "flex", gap: "0.75rem" }}>
                  <button type="button" className="btn" style={{ background: "#fff", color: "#7c3aed", fontWeight: 700 }}
                    onClick={async () => {
                      if (!user) return;
                      setSaving(true);
                      setMessage("");
                      try {
                        const res = await fetch(`${API_BASE}/seller/subscription/upgrade`, {
                          method: "POST",
                          headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
                          body: JSON.stringify({ planCode: "pro", billingCycle: "monthly" }),
                        });
                        if (res.ok) { setMessage("Upgraded to Pro! Reload to see changes."); window.location.reload(); }
                        else setMessage("Upgrade failed.");
                      } catch { setMessage("Network error."); }
                      finally { setSaving(false); }
                    }}
                    disabled={saving}
                  >
                    R299/month
                  </button>
                  <button type="button" className="btn" style={{ background: "rgba(255,255,255,0.15)", color: "#fff", border: "1px solid rgba(255,255,255,0.3)", fontWeight: 600 }}
                    onClick={async () => {
                      if (!user) return;
                      setSaving(true);
                      setMessage("");
                      try {
                        const res = await fetch(`${API_BASE}/seller/subscription/upgrade`, {
                          method: "POST",
                          headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
                          body: JSON.stringify({ planCode: "pro", billingCycle: "yearly" }),
                        });
                        if (res.ok) { setMessage("Upgraded to Pro! Reload to see changes."); window.location.reload(); }
                        else setMessage("Upgrade failed.");
                      } catch { setMessage("Network error."); }
                      finally { setSaving(false); }
                    }}
                    disabled={saving}
                  >
                    R2990/year (save 17%)
                  </button>
                </div>
              </div>
            </>
          )}
          <p style={{ color: "var(--color-text-muted)", fontSize: "0.88rem" }}>
            Premium themes can be purchased from the Website Builder.
            Manage your finances and withdrawals on the Finances page.
          </p>
          <a href="/dashboard/finances" className="btn-ghost" style={{ textDecoration: "none", display: "inline-block", marginTop: "var(--space-3)" }}>
            Go to Finances
          </a>
        </div>
      )}
    </>
  );
}
