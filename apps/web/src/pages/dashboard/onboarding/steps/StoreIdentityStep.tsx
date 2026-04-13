import { useState } from "react";
import { API_BASE, authFetch } from "../../../../lib/api";
import { useAuth } from "../../../../context/AuthContext";
import { useToast } from "../../../../components/Toast";
import type { useOnboardingWizard } from "../useOnboardingWizard";
import type { DashboardViewModel } from "../../../../hooks/dashboardViewModel.types";

type Props = {
  wizard: ReturnType<typeof useOnboardingWizard>;
  vm: DashboardViewModel;
  onNext: () => void;
  onSkip: () => void;
};

export function StoreIdentityStep({ wizard, onNext, onSkip }: Props) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [name, setName] = useState(wizard.draft.storeName || "");
  const [tagline, setTagline] = useState(wizard.draft.tagline || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleNext = async () => {
    if (!name.trim()) { setError("Store name is required"); return; }
    setSaving(true);
    setError("");
    try {
      // Save name to profile (best effort)
      authFetch(`${API_BASE}/seller/profile`, {
        method: "PUT",
        body: JSON.stringify({ name: name.trim() }),
      }).catch(() => {});
      wizard.updateDraft({ storeName: name.trim(), tagline: tagline.trim() });
      addToast(`Welcome, ${name.trim()} \u2728`, "success");
      onNext();
    } catch {
      setError("Network error");
      setSaving(false);
    }
  };

  return (
    <div style={{ background: "#fff", borderRadius: 16, padding: "32px 28px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
      <h2 style={{ margin: "0 0 4px", fontSize: "1.2rem", fontWeight: 700, color: "#111827" }}>
        Name Your Store
      </h2>
      <p style={{ color: "#6b7280", fontSize: "0.85rem", margin: "0 0 24px" }}>
        This is what customers will see when they visit your store.
      </p>

      <div style={{ marginBottom: 20 }}>
        <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: 6, color: "#374151" }}>
          Store Name *
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => { setName(e.target.value); setError(""); }}
          placeholder="e.g. Fresh Prints SA"
          maxLength={100}
          style={{
            width: "100%", padding: "10px 14px", borderRadius: 10,
            border: error ? "2px solid #ef4444" : "1px solid #d1d5db",
            fontSize: "0.9rem", outline: "none", boxSizing: "border-box",
          }}
        />
        {error && <p style={{ color: "#ef4444", fontSize: "0.78rem", marginTop: 4 }}>{error}</p>}
      </div>

      <div style={{ marginBottom: 24 }}>
        <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: 6, color: "#374151" }}>
          Tagline (optional)
        </label>
        <input
          type="text"
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          placeholder="e.g. Custom tees with attitude"
          maxLength={150}
          style={{
            width: "100%", padding: "10px 14px", borderRadius: 10,
            border: "1px solid #d1d5db", fontSize: "0.9rem", outline: "none", boxSizing: "border-box",
          }}
        />
      </div>

      {user?.storeSlug && (
        <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, padding: "10px 14px", marginBottom: 24, fontSize: "0.82rem" }}>
          Your store URL: <strong>{window.location.origin}/store/{user.storeSlug}</strong>
        </div>
      )}

      <div style={{ display: "flex", gap: 12 }}>
        <button type="button" className="btn-primary" onClick={handleNext} disabled={saving}
          style={{
            flex: 1, padding: "12px", borderRadius: 10, border: "none",
            background: "linear-gradient(135deg, #7b2cbf, #6366f1)", color: "#fff",
            fontWeight: 700, fontSize: "0.9rem", cursor: saving ? "wait" : "pointer",
            opacity: saving ? 0.7 : 1,
          }}>
          {saving ? "Saving..." : "Next: Choose Theme"}
        </button>
        <button type="button" className="btn-outline" onClick={onSkip}
          style={{
            padding: "12px 20px", borderRadius: 10, border: "1px solid #d1d5db",
            background: "#fff", color: "#6b7280", fontSize: "0.85rem", cursor: "pointer",
          }}>
          Skip
        </button>
      </div>
    </div>
  );
}
