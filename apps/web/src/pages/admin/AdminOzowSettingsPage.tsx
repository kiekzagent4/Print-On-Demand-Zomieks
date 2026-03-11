import React, { useState, useEffect } from "react";
import { API_BASE } from "../../lib/api";

export function AdminOzowSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [settings, setSettings] = useState({
    ozow_site_code: "",
    ozow_private_key: "",
    ozow_api_key: "",
    ozow_is_test: true,
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API_BASE}/admin/settings/ozow`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data) {
        setSettings({
          ozow_site_code: data.ozow_site_code || "",
          ozow_private_key: data.ozow_private_key || "",
          ozow_api_key: data.ozow_api_key || "",
          ozow_is_test: data.ozow_is_test ?? true,
        });
      }
    } catch (err) {
      console.error("Failed to load Ozow settings", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API_BASE}/admin/settings/ozow`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(settings)
      });
      if (!res.ok) throw new Error("Failed to save");
      setMessage("Settings saved successfully.");
    } catch (err) {
      console.error("Failed to save Ozow settings", err);
      setMessage("Failed to save settings.");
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

  const fields = [
    { icon: "🏷️", key: "ozow_site_code" as const, label: "Site Code", placeholder: "e.g. TST-SIT-0000", type: "text" },
    { icon: "🔑", key: "ozow_private_key" as const, label: "Private Key", placeholder: "Your Ozow Private Key", type: "password" },
    { icon: "🔐", key: "ozow_api_key" as const, label: "API Key", placeholder: "Your Ozow API Key", type: "password" },
  ];

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Ozow Payment Settings</h1>
        <p className="page-header__subtitle">
          Configure Ozow payment gateway credentials for processing payments.
        </p>
      </div>

      {message && (
        <div style={{
          padding: "var(--space-3) var(--space-4)", marginBottom: "var(--space-4)",
          borderRadius: "var(--radius-md)", fontSize: "0.88rem", fontWeight: 500,
          background: message.includes("success") ? "var(--color-success-light)" : "var(--color-danger-light)",
          color: message.includes("success") ? "var(--color-success)" : "var(--color-danger)",
          display: "flex", alignItems: "center", gap: "var(--space-2)",
        }}>
          {message.includes("success") ? "✓" : "⚠"} {message}
        </div>
      )}

      <form onSubmit={handleSave}>
        <div className="card" style={{ maxWidth: 640 }}>
          {fields.map((field) => (
            <div key={field.key} className="form-group" style={{
              display: "flex", gap: "var(--space-4)", alignItems: "flex-start",
              padding: "var(--space-4) 0", borderBottom: "1px solid var(--color-border-light)",
            }}>
              <div style={{
                width: 40, height: 40, borderRadius: "var(--radius-md)", flexShrink: 0,
                background: "var(--color-primary-light)", display: "flex", alignItems: "center",
                justifyContent: "center", fontSize: "1.2rem",
              }}>{field.icon}</div>
              <div style={{ flex: 1 }}>
                <label className="form-label" style={{ margin: 0 }}>{field.label}</label>
                <input
                  type={field.type}
                  className="form-input"
                  value={settings[field.key]}
                  onChange={(e) => setSettings({ ...settings, [field.key]: e.target.value })}
                  placeholder={field.placeholder}
                  style={{ marginTop: "var(--space-2)" }}
                  autoComplete={field.type === "password" ? "new-password" : "off"}
                />
              </div>
            </div>
          ))}

          {/* Test Mode Toggle */}
          <div style={{
            display: "flex", gap: "var(--space-4)", alignItems: "center",
            padding: "var(--space-4) 0",
          }}>
            <div style={{
              width: 40, height: 40, borderRadius: "var(--radius-md)", flexShrink: 0,
              background: settings.ozow_is_test ? "var(--color-warning-light)" : "var(--color-success-light)",
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.2rem",
              transition: "background 0.2s",
            }}>{settings.ozow_is_test ? "🧪" : "🚀"}</div>
            <div style={{ flex: 1 }}>
              <label className="form-label" style={{ margin: 0, cursor: "pointer" }} htmlFor="ozow_is_test">
                Test Mode
              </label>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.8rem", margin: "var(--space-1) 0 0" }}>
                {settings.ozow_is_test
                  ? "Test mode is ON — no real payments will be processed."
                  : "Live mode is ON — real payments will be processed."}
              </p>
            </div>
            <label style={{
              position: "relative", display: "inline-flex", width: 44, height: 24, cursor: "pointer", flexShrink: 0,
            }}>
              <input
                type="checkbox"
                id="ozow_is_test"
                checked={settings.ozow_is_test}
                onChange={(e) => setSettings({ ...settings, ozow_is_test: e.target.checked })}
                style={{
                  appearance: "none", width: 44, height: 24, borderRadius: 12, cursor: "pointer",
                  background: settings.ozow_is_test ? "var(--color-warning)" : "var(--color-success)",
                  transition: "background 0.2s",
                }}
              />
            </label>
          </div>

          <div style={{ marginTop: "var(--space-5)" }}>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? "Saving…" : "Save Settings"}
            </button>
          </div>
        </div>
      </form>
    </>
  );
}