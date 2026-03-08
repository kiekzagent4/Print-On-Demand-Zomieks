import { useCallback, useEffect, useState } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";

interface PlatformSettings {
  hold_period_days: number;
  platform_fee_percent: number;
  withdrawal_min_zar: number;
  base_price_zar: number;
  shipping_flat_zar: number;
  vat_rate_percent: number;
}

export function AdminSettingsPage() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<PlatformSettings>({
    hold_period_days: 7,
    platform_fee_percent: 15,
    withdrawal_min_zar: 100,
    base_price_zar: 231,
    shipping_flat_zar: 100,
    vat_rate_percent: 15,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(() => {
    const headers = getAuthHeaders(user);
    fetch(`${API}/admin/settings`, { headers })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setSettings(data.settings || settings))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    setSaving(true);
    setMsg("");
    try {
      const headers = { ...getAuthHeaders(user), "Content-Type": "application/json" };
      const res = await fetch(`${API}/admin/settings`, {
        method: "PUT",
        headers,
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        setMsg("Settings saved successfully.");
      } else {
        const data = await res.json().catch(() => ({}));
        setMsg(data.error || "Failed to save settings.");
      }
    } catch {
      setMsg("Error saving settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
        <div className="spinner" />
      </div>
    );
  }

  const settingFields = [
    {
      icon: "👕",
      label: "Base Price (ZAR)",
      description: "Manufacturing cost + platform margin. This is the minimum price sellers can charge.",
      type: "number" as const,
      min: 100, max: 1000, step: 1,
      value: settings.base_price_zar,
      onChange: (v: number) => setSettings({ ...settings, base_price_zar: v }),
    },
    {
      icon: "🚚",
      label: "Shipping Flat Rate (ZAR)",
      description: "Flat shipping fee added at checkout. Buyer pays this separately.",
      type: "number" as const,
      min: 0, max: 500, step: 5,
      value: settings.shipping_flat_zar,
      onChange: (v: number) => setSettings({ ...settings, shipping_flat_zar: v }),
    },
    {
      icon: "💸",
      label: "Platform Fee (%)",
      description: "Percentage taken from seller's markup only (not total sale).",
      type: "number" as const,
      min: 0, max: 50, step: 0.5,
      value: settings.platform_fee_percent,
      onChange: (v: number) => setSettings({ ...settings, platform_fee_percent: v }),
    },
    {
      icon: "🧾",
      label: "VAT Rate (%)",
      description: "VAT percentage (inclusive). Displayed on checkout for transparency.",
      type: "number" as const,
      min: 0, max: 25, step: 0.5,
      value: settings.vat_rate_percent,
      onChange: (v: number) => setSettings({ ...settings, vat_rate_percent: v }),
    },
    {
      icon: "⏱️",
      label: "Hold Period (days)",
      description: "Number of days seller funds are held before becoming available for withdrawal.",
      type: "number" as const,
      min: 0, max: 90, integer: true,
      value: settings.hold_period_days,
      onChange: (v: number) => setSettings({ ...settings, hold_period_days: v }),
    },
    {
      icon: "🏦",
      label: "Minimum Withdrawal (ZAR)",
      description: "Minimum balance required before a seller can request a payout.",
      type: "number" as const,
      min: 0, max: 10000,
      value: settings.withdrawal_min_zar,
      onChange: (v: number) => setSettings({ ...settings, withdrawal_min_zar: v }),
    },
  ];

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Platform Settings</h1>
        <p className="page-header__subtitle">
          Configure platform-wide fees, hold periods, and withdrawal rules.
        </p>
      </div>

      <div className="card" style={{ maxWidth: 640 }}>
        {settingFields.map((field) => (
          <div key={field.label} className="form-group" style={{
            display: "flex", gap: "var(--space-4)", alignItems: "flex-start",
            padding: "var(--space-4) 0", borderBottom: "1px solid var(--color-border-light)",
          }}>
            <div style={{
              width: 44, height: 44, borderRadius: "var(--radius-md)", flexShrink: 0,
              background: "var(--color-primary-light)", display: "flex", alignItems: "center",
              justifyContent: "center", fontSize: "1.3rem",
            }}>{field.icon}</div>
            <div style={{ flex: 1 }}>
              <label className="form-label" style={{ margin: 0 }}>{field.label}</label>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.8rem", margin: "var(--space-1) 0 var(--space-2)" }}>
                {field.description}
              </p>
              <input
                type={field.type}
                className="form-input"
                min={field.min}
                max={field.max}
                step={field.step}
                value={field.value}
                onChange={(e) => field.onChange(
                  ("integer" in field && field.integer) ? (parseInt(e.target.value, 10) || 0) : (parseFloat(e.target.value) || 0)
                )}
                style={{ maxWidth: 200 }}
              />
            </div>
          </div>
        ))}

        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", marginTop: "var(--space-5)" }}>
          <button type="button" className="btn" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save Settings"}
          </button>
          {msg && (
            <span style={{
              fontSize: "0.85rem",
              color: msg.includes("success") ? "var(--color-success)" : "var(--color-danger)",
              display: "flex", alignItems: "center", gap: "var(--space-1)",
            }}>
              {msg.includes("success") ? "✓" : "⚠"} {msg}
            </span>
          )}
        </div>
      </div>

      {/* Info card */}
      <div className="card" style={{ marginTop: "var(--space-6)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
          <span style={{ fontSize: "1.2rem" }}>📋</span>
          <h3 style={{ margin: 0 }}>Policy Notes</h3>
        </div>
        <ul style={{ color: "var(--color-text-secondary)", fontSize: "0.88rem", lineHeight: 1.8, paddingLeft: "1.2rem" }}>
          <li><strong>No refunds</strong> — All sales are final. Customers are informed at checkout.</li>
          <li><strong>No marketplace</strong> — Each seller has their own storefront URL.</li>
          <li><strong>Print files</strong> — Only admin can download print-ready files per order.</li>
          <li><strong>Currency</strong> — ZAR only. All prices and payouts in South African Rand.</li>
        </ul>
      </div>
    </>
  );
}
