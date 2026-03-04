import { useState, useEffect, useCallback } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";

interface Policies {
  privacy_policy: string;
  terms_conditions: string;
  refund_policy: string;
}

type Tab = "privacy" | "terms" | "refund";

const TABS: { key: Tab; label: string; field: keyof Policies }[] = [
  { key: "privacy", label: "Privacy Policy", field: "privacy_policy" },
  { key: "terms", label: "Terms & Conditions", field: "terms_conditions" },
  { key: "refund", label: "Refund Policy", field: "refund_policy" },
];

export function AdminPoliciesPage() {
  const { user } = useAuth();
  const [policies, setPolicies] = useState<Policies>({ privacy_policy: "", terms_conditions: "", refund_policy: "" });
  const [activeTab, setActiveTab] = useState<Tab>("privacy");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`${API}/admin/policies`, { headers: getAuthHeaders(user) });
        if (res.ok) {
          const data = await res.json() as { policies: Policies };
          if (data.policies) setPolicies(data.policies);
        }
      } catch { /* empty */ }
      setLoading(false);
    }
    load();
  }, [user]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch(`${API}/admin/policies`, {
        method: "PUT",
        headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
        body: JSON.stringify(policies),
      });
      if (res.ok) setSaved(true);
    } catch { /* empty */ }
    setSaving(false);
  }, [user, policies]);

  const currentTab = TABS.find((t) => t.key === activeTab)!;

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "3rem" }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
        <div>
          <h2 style={{ margin: 0 }}>Platform Policies</h2>
          <p style={{ margin: "0.25rem 0 0", color: "var(--color-text-muted)", fontSize: "0.85rem" }}>
            Manage privacy, terms, and refund policies displayed on all stores.
          </p>
        </div>
        <button
          className="btn"
          onClick={handleSave}
          disabled={saving}
          style={{ minWidth: 120 }}
        >
          {saving ? "Saving…" : saved ? "✓ Saved" : "Save Policies"}
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`btn-ghost btn-sm${activeTab === tab.key ? " btn-ghost--active" : ""}`}
            onClick={() => setActiveTab(tab.key)}
            style={{
              padding: "0.5rem 1rem",
              borderRadius: "var(--radius-md)",
              background: activeTab === tab.key ? "var(--color-primary)" : "var(--glass-bg)",
              color: activeTab === tab.key ? "#fff" : "var(--color-text-secondary)",
              border: "1px solid var(--glass-border)",
              cursor: "pointer",
              transition: "all 0.2s",
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Editor */}
      <div className="glass-card" style={{ padding: "1.5rem" }}>
        <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: 600 }}>
          {currentTab.label}
        </label>
        <p style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", marginBottom: "0.75rem" }}>
          Plain text. Line breaks will be preserved when displayed to customers.
        </p>
        <textarea
          value={policies[currentTab.field] || ""}
          onChange={(e) =>
            setPolicies((prev) => ({ ...prev, [currentTab.field]: e.target.value }))
          }
          rows={18}
          style={{
            width: "100%",
            background: "var(--glass-bg)",
            border: "1px solid var(--glass-border)",
            borderRadius: "var(--radius-md)",
            padding: "0.75rem",
            color: "var(--color-text)",
            fontFamily: "inherit",
            fontSize: "0.9rem",
            lineHeight: 1.7,
            resize: "vertical",
          }}
          placeholder={`Enter your ${currentTab.label.toLowerCase()} here…`}
        />
        <div style={{ marginTop: "0.5rem", fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
          {(policies[currentTab.field] || "").length} characters
        </div>
      </div>
    </div>
  );
}
