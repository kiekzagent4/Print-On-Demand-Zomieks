import { useState, useEffect } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE } from "../../lib/api";
import { PasswordStrengthMeter } from "../../components/PasswordStrengthMeter";

type Tab = "profile" | "security" | "store" | "billing";

export function SettingsPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("profile");
  const [name, setName] = useState(user?.name || "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  // Security tab
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");

  useEffect(() => {
    if (!user) return;
    fetch(`${API_BASE}/seller/profile`, { headers: getAuthHeaders(user) })
      .then((r) => r.json())
      .then((data) => { if (data.profile?.name) setName(data.profile.name); })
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
          <a href="/dashboard/storefront" className="btn" style={{ textDecoration: "none", display: "inline-block" }}>
            Go to Website Builder
          </a>
        </div>
      )}

      {/* Billing Tab */}
      {activeTab === "billing" && (
        <div className="card">
          <h3 style={{ marginBottom: "var(--space-4)" }}>Billing & Subscription</h3>
          <div style={{
            padding: "1.5rem", borderRadius: "var(--radius-md)",
            background: "linear-gradient(135deg, rgba(123, 44, 191, 0.05), rgba(99, 102, 241, 0.05))",
            border: "1px solid rgba(123, 44, 191, 0.1)", marginBottom: "var(--space-4)",
          }}>
            <div style={{ fontWeight: 700, fontSize: "1.1rem", marginBottom: "0.25rem" }}>Free Plan</div>
            <div style={{ color: "var(--color-text-muted)", fontSize: "0.88rem" }}>
              You're on the free plan. All core features are available.
            </div>
          </div>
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
