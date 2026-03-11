import React, { useState, useEffect } from "react";
import { API_BASE } from "../../lib/api";

export function AdminEmailSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [settings, setSettings] = useState({
    smtp_host: "",
    smtp_port: "",
    smtp_user: "",
    smtp_pass: "",
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API_BASE}/admin/settings/email`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data) {
        setSettings({
          smtp_host: data.smtp_host || "",
          smtp_port: data.smtp_port || "",
          smtp_user: data.smtp_user || "",
          smtp_pass: data.smtp_pass || "",
        });
      }
    } catch (err) {
      console.error("Failed to load email settings", err);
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
      const res = await fetch(`${API_BASE}/admin/settings/email`, {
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
      console.error("Failed to save email settings", err);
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
    { icon: "🌐", key: "smtp_host" as const, label: "SMTP Host", placeholder: "e.g. smtpout.secureserver.net", type: "text" },
    { icon: "🔌", key: "smtp_port" as const, label: "SMTP Port", placeholder: "e.g. 465", type: "text" },
    { icon: "👤", key: "smtp_user" as const, label: "SMTP User", placeholder: "e.g. info@zomieks.com", type: "text" },
    { icon: "🔒", key: "smtp_pass" as const, label: "SMTP Password", placeholder: "Your email password", type: "password" },
  ];

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Email SMTP Settings</h1>
        <p className="page-header__subtitle">
          Configure SMTP credentials for transactional email delivery.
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
