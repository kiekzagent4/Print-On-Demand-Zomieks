import { useMemo, useState } from "react";
import { API_BASE, authFetch } from "../../../../lib/api";
import { useAuth } from "../../../../context/AuthContext";
import { useToast } from "../../../../components/Toast";
import type { useOnboardingWizard } from "../useOnboardingWizard";
import type { DashboardViewModel } from "../../../../hooks/dashboardViewModel.types";
import { cardStyle, stepTitle, stepSubtitle, primaryBtn, secondaryBtn, inputStyle } from "../styles";

type Props = {
  wizard: ReturnType<typeof useOnboardingWizard>;
  vm: DashboardViewModel;
  onNext: () => void;
  onSkip: () => void;
};

/** Slug-ify a display name into a url-safe handle. Exported so Step 3
 *  can reuse it if the seller skips this step and we want to fall back
 *  to something sane. */
function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export function StoreIdentityStep({ wizard, onNext, onSkip }: Props) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [name, setName] = useState(wizard.draft.storeName || "");
  /* ---- Store URL (subdomain-style handle) ------------------------- *
   * The old step collected a tagline. Sellers found the tagline field
   * optional enough to ignore, and later wanted to customise their
   * public /store/<slug> URL. Replaced with a store URL input that
   * auto-derives from the store name but stays editable. */
  const [storeUrl, setStoreUrl] = useState(
    wizard.draft.storeUrl || (user?.storeSlug ?? ""),
  );
  const [urlTouched, setUrlTouched] = useState(!!wizard.draft.storeUrl);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  /* Live-derive the URL from the name until the user edits it manually. */
  const derivedUrl = useMemo(() => slugify(name), [name]);
  const effectiveUrl = urlTouched ? storeUrl : derivedUrl;
  const origin = typeof window !== "undefined" ? window.location.origin : "https://zomieks.com";

  const handleNext = async () => {
    if (!name.trim()) { setError("Store name is required"); return; }
    const finalUrl = slugify(effectiveUrl);
    if (!finalUrl) { setError("Pick a URL with at least one letter"); return; }
    setSaving(true);
    setError("");
    try {
      /* Persist best-effort — don't block onboarding on server failure. */
      authFetch(`${API_BASE}/seller/profile`, {
        method: "PUT",
        body: JSON.stringify({ name: name.trim(), storeSlug: finalUrl }),
      }).catch(() => {});
      wizard.updateDraft({ storeName: name.trim(), storeUrl: finalUrl });
      addToast(`Welcome, ${name.trim()} \u2728`, "success");
      onNext();
    } catch {
      setError("Network error");
      setSaving(false);
    }
  };

  return (
    <div style={cardStyle}>
      <h2 style={stepTitle}>Store setup</h2>
      <p style={stepSubtitle}>
        Pick a name and your public store URL. You can change both later.
      </p>

      <div style={{ marginBottom: 18 }}>
        <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: 6, color: "#374151" }}>
          Store name
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => { setName(e.target.value); setError(""); }}
          placeholder="e.g. Fresh Prints SA"
          maxLength={100}
          style={{ ...inputStyle, borderColor: error ? "#ef4444" : "#d1d5db", borderWidth: error ? 2 : 1 }}
        />
      </div>

      <div style={{ marginBottom: 22 }}>
        <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: 6, color: "#374151" }}>
          Store URL
        </label>
        <div
          style={{
            display: "flex",
            alignItems: "stretch",
            border: "1px solid #d1d5db",
            borderRadius: 10,
            overflow: "hidden",
            background: "#fff",
          }}
        >
          <span
            style={{
              display: "flex", alignItems: "center",
              padding: "0 12px",
              background: "#f9fafb",
              color: "#6b7280",
              fontSize: "0.82rem",
              fontWeight: 500,
              whiteSpace: "nowrap",
              borderRight: "1px solid #e5e7eb",
            }}
          >
            {origin.replace(/^https?:\/\//, "")}/store/
          </span>
          <input
            type="text"
            value={effectiveUrl}
            onChange={(e) => { setUrlTouched(true); setStoreUrl(slugify(e.target.value)); }}
            placeholder="fresh-prints-sa"
            maxLength={40}
            style={{
              flex: 1, padding: "10px 12px", border: "none",
              fontSize: "0.9rem", outline: "none",
              background: "transparent",
            }}
          />
        </div>
        <p style={{ margin: "6px 2px 0", fontSize: "0.72rem", color: "#9ca3af" }}>
          Only lowercase letters, numbers, and hyphens.
        </p>
        {error && <p style={{ color: "#ef4444", fontSize: "0.78rem", marginTop: 6 }}>{error}</p>}
      </div>

      <div style={{ display: "flex", gap: 12 }}>
        <button type="button" onClick={handleNext} disabled={saving} style={primaryBtn(saving)}>
          {saving ? "Saving..." : "Next \u2192"}
        </button>
        <button type="button" onClick={onSkip} style={secondaryBtn}>
          Skip
        </button>
      </div>
    </div>
  );
}
