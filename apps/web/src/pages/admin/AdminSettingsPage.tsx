import { useCallback, useEffect, useState } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";

interface PlatformSettings {
  hold_period_days: number;
  platform_fee_percent: number;
  withdrawal_min_zar: number;
}

export function AdminSettingsPage() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<PlatformSettings>({
    hold_period_days: 7,
    platform_fee_percent: 15,
    withdrawal_min_zar: 100,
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
        setMsg("Failed to save settings.");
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

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Platform Settings</h1>
        <p className="page-header__subtitle">
          Configure platform-wide fees, hold periods, and withdrawal rules.
        </p>
      </div>

      <div className="card" style={{ maxWidth: 600 }}>
        <div className="form-group">
          <label className="form-label">Hold Period (days)</label>
          <p style={{ color: "var(--color-text-muted)", fontSize: "0.8rem", marginBottom: "var(--space-2)" }}>
            Number of days seller funds are held before becoming available for withdrawal.
          </p>
          <input
            type="number"
            className="form-input"
            min={0}
            max={90}
            value={settings.hold_period_days}
            onChange={(e) => setSettings({ ...settings, hold_period_days: parseInt(e.target.value) || 0 })}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Platform Fee (%)</label>
          <p style={{ color: "var(--color-text-muted)", fontSize: "0.8rem", marginBottom: "var(--space-2)" }}>
            Percentage taken from each sale as platform fee.
          </p>
          <input
            type="number"
            className="form-input"
            min={0}
            max={50}
            step={0.5}
            value={settings.platform_fee_percent}
            onChange={(e) => setSettings({ ...settings, platform_fee_percent: parseFloat(e.target.value) || 0 })}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Minimum Withdrawal (ZAR)</label>
          <p style={{ color: "var(--color-text-muted)", fontSize: "0.8rem", marginBottom: "var(--space-2)" }}>
            Minimum balance required before a seller can request a payout.
          </p>
          <input
            type="number"
            className="form-input"
            min={0}
            value={settings.withdrawal_min_zar}
            onChange={(e) => setSettings({ ...settings, withdrawal_min_zar: parseFloat(e.target.value) || 0 })}
          />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", marginTop: "var(--space-4)" }}>
          <button type="button" className="btn" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save Settings"}
          </button>
          {msg && (
            <span style={{ fontSize: "0.85rem", color: msg.includes("success") ? "var(--color-success)" : "var(--color-danger)" }}>
              {msg}
            </span>
          )}
        </div>
      </div>

      {/* Info card */}
      <div className="card" style={{ marginTop: "var(--space-6)" }}>
        <h3 style={{ marginBottom: "var(--space-2)" }}>Policy Notes</h3>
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
