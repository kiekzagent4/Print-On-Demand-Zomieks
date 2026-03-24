import React, { useState, useEffect } from "react";
import { API_BASE } from "../../lib/api";

interface KeySet {
  site_code: string;
  private_key: string;
  api_key: string;
}

const DEFAULT_TEST_KEYS: KeySet = {
  site_code: "TSTSTE0001",
  private_key: "REDACTED_OZOW_SANDBOX_PRIVATE_KEY",
  api_key: "REDACTED_OZOW_SANDBOX_API_KEY",
};

const EMPTY_KEYS: KeySet = { site_code: "", private_key: "", api_key: "" };

const FIELDS: { icon: string; key: keyof KeySet; label: string; placeholder: string; type: string }[] = [
  { icon: "\uD83C\uDFF7\uFE0F", key: "site_code", label: "Site Code", placeholder: "e.g. TST-SIT-0000", type: "text" },
  { icon: "\uD83D\uDD11", key: "private_key", label: "Private Key", placeholder: "Your Ozow Private Key", type: "password" },
  { icon: "\uD83D\uDD10", key: "api_key", label: "API Key", placeholder: "Your Ozow API Key", type: "password" },
];

export function AdminOzowSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [message, setMessage] = useState("");
  const [isTestMode, setIsTestMode] = useState(true);
  const [testKeys, setTestKeys] = useState<KeySet>({ ...DEFAULT_TEST_KEYS });
  const [liveKeys, setLiveKeys] = useState<KeySet>({ ...EMPTY_KEYS });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API_BASE}/admin/settings/ozow`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data) {
        setIsTestMode(data.ozow_is_test ?? true);
        setTestKeys({
          site_code: data.ozow_test_site_code || DEFAULT_TEST_KEYS.site_code,
          private_key: data.ozow_test_private_key || DEFAULT_TEST_KEYS.private_key,
          api_key: data.ozow_test_api_key || DEFAULT_TEST_KEYS.api_key,
        });
        setLiveKeys({
          site_code: data.ozow_live_site_code || "",
          private_key: data.ozow_live_private_key || "",
          api_key: data.ozow_live_api_key || "",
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
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ozow_is_test: isTestMode,
          ozow_test_site_code: testKeys.site_code,
          ozow_test_private_key: testKeys.private_key,
          ozow_test_api_key: testKeys.api_key,
          ozow_live_site_code: liveKeys.site_code,
          ozow_live_private_key: liveKeys.private_key,
          ozow_live_api_key: liveKeys.api_key,
        }),
      });
      if (!res.ok) throw new Error("Failed to save");
      setMessage("Settings saved successfully.");
      fetchSettings();
    } catch (err) {
      console.error("Failed to save Ozow settings", err);
      setMessage("Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const handlePushToCF = async () => {
    const activeKeys = isTestMode ? testKeys : liveKeys;
    const modeLabel = isTestMode ? "test" : "live";
    const secrets: { name: string; value: string }[] = [];

    if (activeKeys.site_code && activeKeys.site_code !== "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022")
      secrets.push({ name: "OZOW_SITE_CODE", value: activeKeys.site_code });
    if (activeKeys.private_key && activeKeys.private_key !== "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022")
      secrets.push({ name: "OZOW_PRIVATE_KEY", value: activeKeys.private_key });
    if (activeKeys.api_key && activeKeys.api_key !== "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022")
      secrets.push({ name: "OZOW_API_KEY", value: activeKeys.api_key });
    secrets.push({ name: "OZOW_IS_TEST", value: isTestMode ? "true" : "false" });

    if (secrets.length <= 1) {
      setMessage("Enter real key values first (not masked).");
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
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ secrets }),
      });
      const data = await res.json();
      if (data.ok) {
        setMessage(
          `Pushed ${secrets.length} ${modeLabel} secret(s) to Cloudflare successfully.`
        );
      } else {
        const errors = (data.results || [])
          .filter((r: { ok: boolean }) => !r.ok)
          .map((r: { name: string; error?: string }) => `${r.name}: ${r.error}`)
          .join("; ");
        setMessage(`Push issues: ${errors || "Unknown error"}`);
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

  const activeKeys = isTestMode ? testKeys : liveKeys;
  const keysConfigured = !!(activeKeys.site_code && activeKeys.private_key && activeKeys.api_key);
  const modeLabel = isTestMode ? "test" : "live";

  const renderKeySection = (
    title: string,
    keys: KeySet,
    setKeys: React.Dispatch<React.SetStateAction<KeySet>>,
    isActive: boolean,
    badge: { label: string; bg: string; color: string }
  ) => (
    <div
      className="card"
      style={{
        maxWidth: 640,
        marginBottom: "var(--space-4)",
        border: isActive ? "2px solid var(--color-primary)" : "1px solid var(--color-border-light)",
        opacity: isActive ? 1 : 0.75,
        transition: "border 0.2s, opacity 0.2s",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
        <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 600 }}>{title}</h3>
        <span
          style={{
            fontSize: "0.7rem",
            fontWeight: 600,
            padding: "2px 8px",
            borderRadius: "var(--radius-full, 9999px)",
            background: badge.bg,
            color: badge.color,
            textTransform: "uppercase",
            letterSpacing: "0.03em",
          }}
        >
          {badge.label}
        </span>
        {isActive && (
          <span
            style={{
              fontSize: "0.7rem",
              fontWeight: 600,
              padding: "2px 8px",
              borderRadius: "var(--radius-full, 9999px)",
              background: "var(--color-primary-light)",
              color: "var(--color-primary)",
              textTransform: "uppercase",
              letterSpacing: "0.03em",
            }}
          >
            Active
          </span>
        )}
      </div>

      {FIELDS.map((field) => (
        <div
          key={field.key}
          className="form-group"
          style={{
            display: "flex",
            gap: "var(--space-4)",
            alignItems: "flex-start",
            padding: "var(--space-4) 0",
            borderBottom: "1px solid var(--color-border-light)",
          }}
        >
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: "var(--radius-md)",
              flexShrink: 0,
              background: "var(--color-primary-light)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.2rem",
            }}
          >
            {field.icon}
          </div>
          <div style={{ flex: 1 }}>
            <label className="form-label" style={{ margin: 0 }}>
              {field.label}
            </label>
            <input
              type={field.type}
              className="form-input"
              value={keys[field.key]}
              onChange={(e) => setKeys((prev) => ({ ...prev, [field.key]: e.target.value }))}
              placeholder={field.placeholder}
              style={{ marginTop: "var(--space-2)" }}
              autoComplete={field.type === "password" ? "new-password" : "off"}
            />
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Ozow Payment Settings</h1>
        <p className="page-header__subtitle">
          Configure Ozow payment gateway credentials for processing payments.
        </p>
      </div>

      {message && (
        <div
          style={{
            padding: "var(--space-3) var(--space-4)",
            marginBottom: "var(--space-4)",
            borderRadius: "var(--radius-md)",
            fontSize: "0.88rem",
            fontWeight: 500,
            background: message.includes("success")
              ? "var(--color-success-light)"
              : "var(--color-danger-light)",
            color: message.includes("success")
              ? "var(--color-success)"
              : "var(--color-danger)",
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2)",
          }}
        >
          {message.includes("success") ? "\u2713" : "\u26A0"} {message}
        </div>
      )}

      <form onSubmit={handleSave}>
        {/* Status + Mode Toggle Card */}
        <div
          className="card"
          style={{
            maxWidth: 640,
            marginBottom: "var(--space-4)",
          }}
        >
          {/* Credential status indicator */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2)",
              padding: "var(--space-3)",
              marginBottom: "var(--space-4)",
              borderRadius: "var(--radius-md)",
              background: keysConfigured ? "rgba(5,150,105,0.08)" : "rgba(220,38,38,0.08)",
              border: `1px solid ${keysConfigured ? "rgba(5,150,105,0.2)" : "rgba(220,38,38,0.2)"}`,
            }}
          >
            <span style={{ fontSize: "1.1rem" }}>{keysConfigured ? "\u2705" : "\u274C"}</span>
            <span style={{ fontSize: "0.85rem", fontWeight: 500 }}>
              {keysConfigured
                ? `Ozow ${modeLabel} credentials are configured`
                : `Missing Ozow ${modeLabel} credentials \u2014 payments will not process`}
            </span>
          </div>

          {/* Test / Live mode toggle */}
          <div
            style={{
              display: "flex",
              gap: "var(--space-4)",
              alignItems: "center",
              padding: "var(--space-4) 0",
            }}
          >
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: "var(--radius-md)",
                flexShrink: 0,
                background: isTestMode
                  ? "var(--color-warning-light)"
                  : "var(--color-success-light)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.2rem",
                transition: "background 0.2s",
              }}
            >
              {isTestMode ? "\uD83E\uDDEA" : "\uD83D\uDE80"}
            </div>
            <div style={{ flex: 1 }}>
              <label
                className="form-label"
                style={{ margin: 0, cursor: "pointer" }}
                htmlFor="ozow_mode_toggle"
              >
                {isTestMode ? "Test Mode" : "Live Mode"}
              </label>
              <p
                style={{
                  color: "var(--color-text-muted)",
                  fontSize: "0.8rem",
                  margin: "var(--space-1) 0 0",
                }}
              >
                {isTestMode
                  ? "Test mode is ON \u2014 using test keys, no real payments will be processed."
                  : "Live mode is ON \u2014 using live keys, real payments will be processed."}
              </p>
            </div>

            {/* Toggle switch with visible thumb */}
            <button
              type="button"
              id="ozow_mode_toggle"
              role="switch"
              aria-checked={!isTestMode}
              aria-label={isTestMode ? "Switch to live mode" : "Switch to test mode"}
              onClick={() => setIsTestMode((prev) => !prev)}
              style={{
                position: "relative",
                display: "inline-flex",
                alignItems: "center",
                width: 52,
                height: 28,
                borderRadius: 14,
                border: "none",
                cursor: "pointer",
                flexShrink: 0,
                padding: 0,
                background: isTestMode
                  ? "var(--color-warning)"
                  : "var(--color-success)",
                transition: "background 0.2s",
              }}
            >
              {/* Track labels */}
              <span
                style={{
                  position: "absolute",
                  left: 6,
                  fontSize: "0.5rem",
                  fontWeight: 700,
                  color: "rgba(255,255,255,0.9)",
                  pointerEvents: "none",
                  opacity: isTestMode ? 0 : 1,
                  transition: "opacity 0.2s",
                  textTransform: "uppercase",
                }}
              >
                ON
              </span>
              <span
                style={{
                  position: "absolute",
                  right: 6,
                  fontSize: "0.5rem",
                  fontWeight: 700,
                  color: "rgba(255,255,255,0.9)",
                  pointerEvents: "none",
                  opacity: isTestMode ? 1 : 0,
                  transition: "opacity 0.2s",
                  textTransform: "uppercase",
                }}
              >
                TST
              </span>
              {/* Thumb */}
              <span
                style={{
                  position: "absolute",
                  top: 3,
                  left: isTestMode ? 3 : 27,
                  width: 22,
                  height: 22,
                  borderRadius: "50%",
                  background: "#fff",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                  transition: "left 0.2s",
                }}
              />
            </button>
          </div>
        </div>

        {/* Test Keys Section */}
        {renderKeySection("Test Keys", testKeys, setTestKeys, isTestMode, {
          label: "Sandbox",
          bg: "var(--color-warning-light)",
          color: "var(--color-warning)",
        })}

        {/* Live Keys Section */}
        {renderKeySection("Live Keys", liveKeys, setLiveKeys, !isTestMode, {
          label: "Production",
          bg: "var(--color-success-light)",
          color: "var(--color-success)",
        })}

        {/* Action Buttons */}
        <div style={{ maxWidth: 640 }}>
          <div
            style={{
              display: "flex",
              gap: "var(--space-3)",
              marginTop: "var(--space-3)",
              flexWrap: "wrap",
            }}
          >
            <button type="submit" className="btn" disabled={saving}>
              {saving ? "Saving\u2026" : "Save All Settings"}
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              disabled={pushing}
              onClick={handlePushToCF}
            >
              {pushing
                ? "Pushing\u2026"
                : `\uD83D\uDE80 Push ${isTestMode ? "Test" : "Live"} Keys to Cloudflare`}
            </button>
          </div>
          <p
            style={{
              color: "var(--color-text-muted)",
              fontSize: "0.75rem",
              marginTop: "var(--space-2)",
            }}
          >
            "Save All Settings" stores both test and live keys in the database.
            "Push to Cloudflare" pushes only the <strong>{modeLabel}</strong> keys
            (the currently active set) to Cloudflare worker secrets.
          </p>
        </div>
      </form>
    </>
  );
}
