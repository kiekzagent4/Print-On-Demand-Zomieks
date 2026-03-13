import React, { useState, useEffect } from "react";
import { API_BASE } from "../../lib/api";

export function AdminEmailSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [message, setMessage] = useState("");
  const [settings, setSettings] = useState({
    from_email: "Zomieks <info@zomieks.com>",
    api_key: "",
    api_key_set: false,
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
          from_email: data.from_email || "Zomieks <info@zomieks.com>",
          api_key: data.api_key_masked || "",
          api_key_set: data.api_key_set || false,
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
        body: JSON.stringify({
          from_email: settings.from_email,
          api_key: settings.api_key,
        })
      });
      if (!res.ok) throw new Error("Failed to save");
      setMessage("Settings saved successfully. API key will be pushed to Cloudflare on next deploy if CF credentials are set.");
      fetchSettings();
    } catch (err) {
      console.error("Failed to save email settings", err);
      setMessage("Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const handlePushToCF = async () => {
    if (settings.api_key === "••••••••" || !settings.api_key) {
      setMessage("Enter a new API key first (not the masked value).");
      return;
    }
    setPushing(true);
    setMessage("");
    try {
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API_BASE}/admin/settings/push-secrets`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          secrets: [{ name: "RESEND_API_KEY", value: settings.api_key }]
        })
      });
      const data = await res.json();
      if (data.ok) {
        setMessage("API key pushed to Cloudflare successfully.");
      } else {
        const firstErr = data.results?.[0]?.error || "Unknown error";
        setMessage(`Push failed: ${firstErr}`);
      }
    } catch {
      setMessage("Network error pushing to Cloudflare.");
    } finally {
      setPushing(false);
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
        <h1 className="page-header__title">Email Settings</h1>
        <p className="page-header__subtitle">
          Configure Resend API for transactional email delivery (order confirmations, password resets, etc.).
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
          {/* Status indicator */}
          <div style={{
            display: "flex", alignItems: "center", gap: "var(--space-2)",
            padding: "var(--space-3)", marginBottom: "var(--space-4)",
            borderRadius: "var(--radius-md)",
            background: settings.api_key_set ? "rgba(5,150,105,0.08)" : "rgba(220,38,38,0.08)",
            border: `1px solid ${settings.api_key_set ? "rgba(5,150,105,0.2)" : "rgba(220,38,38,0.2)"}`,
          }}>
            <span style={{ fontSize: "1.1rem" }}>{settings.api_key_set ? "✅" : "❌"}</span>
            <span style={{ fontSize: "0.85rem", fontWeight: 500 }}>
              {settings.api_key_set ? "Resend API key is configured" : "Resend API key not configured — emails will be logged to console only"}
            </span>
          </div>

          {/* From Email */}
          <div className="form-group" style={{
            display: "flex", gap: "var(--space-4)", alignItems: "flex-start",
            padding: "var(--space-4) 0", borderBottom: "1px solid var(--color-border-light)",
          }}>
            <div style={{
              width: 40, height: 40, borderRadius: "var(--radius-md)", flexShrink: 0,
              background: "var(--color-primary-light)", display: "flex", alignItems: "center",
              justifyContent: "center", fontSize: "1.2rem",
            }}>📧</div>
            <div style={{ flex: 1 }}>
              <label className="form-label" style={{ margin: 0 }}>From Email</label>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.8rem", margin: "var(--space-1) 0 var(--space-2)" }}>
                Sender name and email for all transactional emails. Format: Name &lt;email@domain.com&gt;
              </p>
              <input
                type="text"
                className="form-input"
                value={settings.from_email}
                onChange={(e) => setSettings({ ...settings, from_email: e.target.value })}
                placeholder="Zomieks <info@zomieks.com>"
                style={{ marginTop: "var(--space-2)" }}
              />
            </div>
          </div>

          {/* API Key */}
          <div className="form-group" style={{
            display: "flex", gap: "var(--space-4)", alignItems: "flex-start",
            padding: "var(--space-4) 0",
          }}>
            <div style={{
              width: 40, height: 40, borderRadius: "var(--radius-md)", flexShrink: 0,
              background: "var(--color-primary-light)", display: "flex", alignItems: "center",
              justifyContent: "center", fontSize: "1.2rem",
            }}>🔑</div>
            <div style={{ flex: 1 }}>
              <label className="form-label" style={{ margin: 0 }}>Resend API Key</label>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.8rem", margin: "var(--space-1) 0 var(--space-2)" }}>
                Get your API key from <a href="https://resend.com/api-keys" target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-primary)" }}>resend.com/api-keys</a>. 
                Saved to DB and pushed to Cloudflare worker secrets.
              </p>
              <input
                type="password"
                className="form-input"
                value={settings.api_key}
                onChange={(e) => setSettings({ ...settings, api_key: e.target.value })}
                placeholder="re_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                style={{ marginTop: "var(--space-2)" }}
                autoComplete="new-password"
              />
            </div>
          </div>

          <div style={{ display: "flex", gap: "var(--space-3)", marginTop: "var(--space-5)", flexWrap: "wrap" }}>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? "Saving…" : "Save Settings"}
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              disabled={pushing || !settings.api_key || settings.api_key === "••••••••"}
              onClick={handlePushToCF}
            >
              {pushing ? "Pushing…" : "🚀 Push to Cloudflare"}
            </button>
          </div>
          <p style={{ color: "var(--color-text-muted)", fontSize: "0.75rem", marginTop: "var(--space-2)" }}>
            "Save" stores the key in the database and auto-pushes to Cloudflare if CF credentials are configured. 
            Use "Push to Cloudflare" to manually push the key as a worker secret.
          </p>
        </div>
      </form>
    </>
  );
}
