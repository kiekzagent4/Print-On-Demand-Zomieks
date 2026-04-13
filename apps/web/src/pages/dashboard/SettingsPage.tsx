import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useDashboard } from "../../context/DashboardContext";
import { API_BASE, authFetch } from "../../lib/api";
import { PasswordStrengthMeter } from "../../components/PasswordStrengthMeter";
import { ProFeatureGate } from "../../components/ProFeatureGate";

type Tab = "profile" | "security" | "store" | "billing";
const VALID_TABS: Tab[] = ["profile", "security", "store", "billing"];

export function SettingsPage() {
  const { user } = useAuth();
  const { planCode, currentPeriodEnd, subscriptionStatus } = useDashboard();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = VALID_TABS.includes(searchParams.get("tab") as Tab) ? (searchParams.get("tab") as Tab) : "profile";
  const [activeTab, setActiveTab] = useState<Tab>(initialTab);
  const [name, setName] = useState(user?.name || "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<"success" | "cancelled" | "error" | null>(null);
  const [proMonthly, setProMonthly] = useState(499);
  const proYearly = proMonthly * 10;

  useEffect(() => {
    fetch(`${API_BASE}/pricing-settings`).then((r) => r.ok ? r.json() : null)
      .then((d) => { if (d?.proMonthly) setProMonthly(Number(d.proMonthly)); })
      .catch(() => {});
  }, []);

  // Detect payment redirect from Ozow and show appropriate banner
  useEffect(() => {
    const payment = searchParams.get("payment") as "success" | "cancelled" | "error" | null;
    if (payment) {
      setPaymentStatus(payment);
      setActiveTab("billing");
      // Clear payment param from URL without reload
      const next = new URLSearchParams(searchParams);
      next.delete("payment");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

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
    authFetch(`${API_BASE}/seller/profile`)
      .then((r) => r.json())
      .then((data) => { if (data.profile?.name) setName(data.profile.name); })
      .catch((err) => console.error("[SettingsPage] profile fetch failed:", err));
    // Load custom domain
    authFetch(`${API_BASE}/seller/custom-domain`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data?.customDomain) setCustomDomain(data.customDomain); })
      .catch((err) => console.error("[SettingsPage] custom domain fetch failed:", err));
  }, [user]);

  const saveProfile = async () => {
    if (!user) return;
    setSaving(true);
    setMessage("");
    try {
      const res = await authFetch(`${API_BASE}/seller/profile`, {
        method: "PUT",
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
      const res = await authFetch(`${API_BASE}/seller/change-password`, {
        method: "PUT",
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
      <div style={{ display: "flex", gap: "0.25rem", marginBottom: "var(--space-6)", borderBottom: "1px solid var(--color-border)", paddingBottom: 0, overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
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

          {/* Custom Domain — hidden (not yet available) */}
        </div>
      )}

      {/* Billing Tab */}
      {activeTab === "billing" && (
        <div className="card">
          <h3 style={{ marginBottom: "var(--space-4)" }}>Billing & Subscription</h3>

          {/* Payment redirect banners */}
          {paymentStatus === "success" && (
            <div style={{
              padding: "1.25rem 1.5rem", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)",
              background: "linear-gradient(135deg, rgba(16, 185, 129, 0.1), rgba(59, 130, 246, 0.1))",
              border: "1px solid rgba(16, 185, 129, 0.3)",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.5rem" }}>
                <span style={{ fontSize: "1.5rem" }}>&#x1F389;</span>
                <span style={{ fontWeight: 800, fontSize: "1.1rem", color: "#059669" }}>
                  Welcome to Pro!
                </span>
              </div>
              <p style={{ color: "#065f46", fontSize: "0.88rem", lineHeight: 1.5, margin: 0 }}>
                Your payment was successful. Your Pro plan is now active. You now have access to 200 product listings, premium themes, HD exports, advanced analytics, and more.
              </p>
              <button type="button" onClick={() => setPaymentStatus(null)} style={{
                marginTop: "0.75rem", padding: "0.25rem 0.75rem", borderRadius: 6,
                border: "1px solid rgba(16, 185, 129, 0.3)", background: "transparent",
                color: "#059669", fontSize: "0.75rem", cursor: "pointer",
              }}>Dismiss</button>
            </div>
          )}
          {paymentStatus === "cancelled" && (
            <div style={{
              padding: "1rem 1.5rem", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)",
              background: "rgba(245, 158, 11, 0.08)", border: "1px solid rgba(245, 158, 11, 0.3)",
            }}>
              <div style={{ fontWeight: 700, color: "#92400e", marginBottom: "0.25rem" }}>Payment Cancelled</div>
              <p style={{ color: "#78350f", fontSize: "0.85rem", margin: 0 }}>
                Your payment was cancelled. No charges were made. You can try again when you're ready.
              </p>
              <button type="button" onClick={() => setPaymentStatus(null)} style={{
                marginTop: "0.5rem", padding: "0.25rem 0.75rem", borderRadius: 6,
                border: "1px solid rgba(245, 158, 11, 0.3)", background: "transparent",
                color: "#92400e", fontSize: "0.75rem", cursor: "pointer",
              }}>Dismiss</button>
            </div>
          )}
          {paymentStatus === "error" && (
            <div style={{
              padding: "1rem 1.5rem", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)",
              background: "rgba(220, 38, 38, 0.08)", border: "1px solid rgba(220, 38, 38, 0.3)",
            }}>
              <div style={{ fontWeight: 700, color: "#dc2626", marginBottom: "0.25rem" }}>Payment Error</div>
              <p style={{ color: "#991b1b", fontSize: "0.85rem", margin: 0 }}>
                Something went wrong with your payment. Please try again or contact support if the issue persists.
              </p>
              <button type="button" onClick={() => setPaymentStatus(null)} style={{
                marginTop: "0.5rem", padding: "0.25rem 0.75rem", borderRadius: 6,
                border: "1px solid rgba(220, 38, 38, 0.3)", background: "transparent",
                color: "#dc2626", fontSize: "0.75rem", cursor: "pointer",
              }}>Dismiss</button>
            </div>
          )}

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
                      const res = await authFetch(`${API_BASE}/seller/subscription/renew`, {
                        method: "POST",
                        body: JSON.stringify({ billingCycle: "monthly" }),
                      });
                      const data = await res.json().catch(() => ({})) as Record<string, unknown>;
                      const checkout = data.checkout as { method?: string; action?: string; fields?: Record<string, string>; redirectUrl?: string } | undefined;
                      if (checkout?.method === "redirect" && checkout.redirectUrl) { window.location.href = checkout.redirectUrl; return; }
                      if (checkout?.method === "form_post" && checkout.action && checkout.fields) {
                        const action = checkout.action;
                        if (!action.startsWith("https://pay.ozow.com") && !action.startsWith("https://paytest.ozow.com")) {
                          setMessage("Invalid payment URL."); return;
                        }
                        const form = document.createElement("form");
                        form.method = "POST"; form.action = action; form.style.display = "none";
                        for (const [k, v] of Object.entries(checkout.fields)) {
                          const inp = document.createElement("input");
                          inp.type = "hidden"; inp.name = k; inp.value = v;
                          form.appendChild(inp);
                        }
                        document.body.appendChild(form);
                        form.submit();
                        return;
                      }
                      if (data.ok) { setMessage("Renewed! Reloading..."); window.location.reload(); }
                      else setMessage((data as { error?: string }).error || "Renewal failed.");
                    } catch { setMessage("Network error."); }
                    finally { setSaving(false); }
                  }}
                  disabled={saving}
                >
                  Renew Monthly (R{proMonthly})
                </button>
                <button type="button" className="btn-outline" style={{ fontWeight: 600 }}
                  onClick={async () => {
                    if (!user) return;
                    setSaving(true); setMessage("");
                    try {
                      const res = await authFetch(`${API_BASE}/seller/subscription/renew`, {
                        method: "POST",
                        body: JSON.stringify({ billingCycle: "yearly" }),
                      });
                      const data = await res.json().catch(() => ({})) as Record<string, unknown>;
                      const checkout = data.checkout as { method?: string; action?: string; fields?: Record<string, string>; redirectUrl?: string } | undefined;
                      if (checkout?.method === "redirect" && checkout.redirectUrl) { window.location.href = checkout.redirectUrl; return; }
                      if (checkout?.method === "form_post" && checkout.action && checkout.fields) {
                        const action = checkout.action;
                        if (!action.startsWith("https://pay.ozow.com") && !action.startsWith("https://paytest.ozow.com")) {
                          setMessage("Invalid payment URL."); return;
                        }
                        const form = document.createElement("form");
                        form.method = "POST"; form.action = action; form.style.display = "none";
                        for (const [k, v] of Object.entries(checkout.fields)) {
                          const inp = document.createElement("input");
                          inp.type = "hidden"; inp.name = k; inp.value = v;
                          form.appendChild(inp);
                        }
                        document.body.appendChild(form);
                        form.submit();
                        return;
                      }
                      if (data.ok) { setMessage("Renewed! Reloading..."); window.location.reload(); }
                      else setMessage((data as { error?: string }).error || "Renewal failed.");
                    } catch { setMessage("Network error."); }
                    finally { setSaving(false); }
                  }}
                  disabled={saving}
                >
                  Renew Yearly (R{proYearly})
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Current plan */}
              <div style={{
                padding: "1.25rem 1.5rem", borderRadius: "var(--radius-md)",
                background: "linear-gradient(135deg, rgba(123, 44, 191, 0.04), rgba(99, 102, 241, 0.04))",
                border: "1px solid rgba(123, 44, 191, 0.1)", marginBottom: "var(--space-4)",
                display: "flex", alignItems: "center", justifyContent: "space-between",
              }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: "1rem" }}>Free Plan</div>
                  <div style={{ color: "var(--color-text-muted)", fontSize: "0.82rem" }}>5 products max · Zomieks branding</div>
                </div>
                <span style={{ background: "var(--color-border, #e2e5ea)", color: "var(--color-text-muted)", fontSize: "0.7rem", fontWeight: 700, padding: "3px 10px", borderRadius: 100, textTransform: "uppercase" as const, letterSpacing: "0.5px" }}>Current</span>
              </div>

              {/* Pro upgrade card */}
              <div style={{
                background: "linear-gradient(145deg, #7b2cbf 0%, #6366f1 50%, #8131d2 100%)", borderRadius: "16px",
                padding: "2rem", color: "#fff", marginBottom: "var(--space-4)",
                position: "relative", overflow: "hidden",
              }}>
                {/* Decorative circles */}
                <div style={{ position: "absolute", top: -30, right: -30, width: 120, height: 120, borderRadius: "50%", background: "rgba(255,255,255,0.08)", pointerEvents: "none" }} />
                <div style={{ position: "absolute", bottom: -20, left: -20, width: 80, height: 80, borderRadius: "50%", background: "rgba(255,255,255,0.05)", pointerEvents: "none" }} />

                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
                  <span style={{ fontSize: "1.5rem" }}>⚡</span>
                  <h4 style={{ margin: 0, fontWeight: 800, fontSize: "1.25rem" }}>Upgrade to Pro</h4>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem 1.5rem", marginBottom: "1.5rem" }}>
                  {[
                    "200 products & designs",
                    "Premium theme library",
                    "Remove Zomieks branding",
                    "Advanced analytics & growth tools",
                    "500 products & designs",
                    "SEO & OG image tools",
                    "Campaign tracker & ROI tools",
                  ].map((f) => (
                    <div key={f} style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.82rem", padding: "0.2rem 0" }}>
                      <span style={{ color: "#a5f3fc", fontSize: "0.75rem" }}>✓</span> {f}
                    </div>
                  ))}
                </div>

                <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                  <button type="button" style={{
                    background: "#fff", color: "#7b2cbf", fontWeight: 800, fontSize: "0.9rem",
                    padding: "0.75rem 1.5rem", borderRadius: 12, border: "none", cursor: "pointer",
                    boxShadow: "0 4px 16px rgba(0,0,0,0.15)",
                  }}
                    onClick={async () => {
                      if (!user) return;
                      setSaving(true); setMessage("");
                      try {
                        const res = await authFetch(`${API_BASE}/seller/subscription/upgrade`, {
                          method: "POST",
                          body: JSON.stringify({ planCode: "pro", billingCycle: "monthly" }),
                        });
                        const data = await res.json().catch(() => ({})) as Record<string, unknown>;
                        const checkout = data.checkout as { method?: string; action?: string; fields?: Record<string, string>; redirectUrl?: string } | undefined;
                      if (checkout?.method === "redirect" && checkout.redirectUrl) { window.location.href = checkout.redirectUrl; return; }
                        if (checkout?.method === "form_post" && checkout.action && checkout.fields) {
                          const action = checkout.action;
                          if (!action.startsWith("https://pay.ozow.com") && !action.startsWith("https://paytest.ozow.com")) {
                            setMessage("Invalid payment URL."); return;
                          }
                          const form = document.createElement("form");
                          form.method = "POST"; form.action = action; form.style.display = "none";
                          for (const [k, v] of Object.entries(checkout.fields)) {
                            const inp = document.createElement("input");
                            inp.type = "hidden"; inp.name = k; inp.value = v;
                            form.appendChild(inp);
                          }
                          document.body.appendChild(form);
                          form.submit();
                          return;
                        }
                        if (data.ok) { setMessage("Upgraded to Pro! Reload to see changes."); window.location.reload(); }
                        else setMessage((data as { error?: string }).error || "Upgrade failed.");
                      } catch { setMessage("Network error."); }
                      finally { setSaving(false); }
                    }}
                    disabled={saving}
                  >
                    R{proMonthly}/month
                  </button>
                  <button type="button" style={{
                    background: "rgba(255,255,255,0.15)", color: "#fff", fontWeight: 700, fontSize: "0.9rem",
                    padding: "0.75rem 1.5rem", borderRadius: 12, border: "1px solid rgba(255,255,255,0.25)", cursor: "pointer",
                  }}
                    onClick={async () => {
                      if (!user) return;
                      setSaving(true); setMessage("");
                      try {
                        const res = await authFetch(`${API_BASE}/seller/subscription/upgrade`, {
                          method: "POST",
                          body: JSON.stringify({ planCode: "pro", billingCycle: "yearly" }),
                        });
                        const data = await res.json().catch(() => ({})) as Record<string, unknown>;
                        const checkout = data.checkout as { method?: string; action?: string; fields?: Record<string, string>; redirectUrl?: string } | undefined;
                      if (checkout?.method === "redirect" && checkout.redirectUrl) { window.location.href = checkout.redirectUrl; return; }
                        if (checkout?.method === "form_post" && checkout.action && checkout.fields) {
                          const action = checkout.action;
                          if (!action.startsWith("https://pay.ozow.com") && !action.startsWith("https://paytest.ozow.com")) {
                            setMessage("Invalid payment URL."); return;
                          }
                          const form = document.createElement("form");
                          form.method = "POST"; form.action = action; form.style.display = "none";
                          for (const [k, v] of Object.entries(checkout.fields)) {
                            const inp = document.createElement("input");
                            inp.type = "hidden"; inp.name = k; inp.value = v;
                            form.appendChild(inp);
                          }
                          document.body.appendChild(form);
                          form.submit();
                          return;
                        }
                        if (data.ok) { setMessage("Upgraded to Pro! Reload to see changes."); window.location.reload(); }
                        else setMessage((data as { error?: string }).error || "Upgrade failed.");
                      } catch { setMessage("Network error."); }
                      finally { setSaving(false); }
                    }}
                    disabled={saving}
                  >
                    R{proYearly}/year <span style={{ background: "rgba(255,255,255,0.2)", padding: "2px 8px", borderRadius: 6, fontSize: "0.7rem", marginLeft: 6, fontWeight: 800 }}>SAVE 17%</span>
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
