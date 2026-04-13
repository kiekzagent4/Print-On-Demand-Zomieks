import { useState } from "react";
import type { useOnboardingWizard } from "../useOnboardingWizard";
import type { DashboardViewModel } from "../../../../hooks/dashboardViewModel.types";

type Props = {
  wizard: ReturnType<typeof useOnboardingWizard>;
  vm: DashboardViewModel;
  onNext: () => void;
  onSkip: () => void;
};

const ACCENT = "#7b2cbf";

export function ChooseThemeStep({ wizard, vm, onNext, onSkip }: Props) {
  const [selectedId, setSelectedId] = useState(wizard.draft.themeId || "");
  const [applying, setApplying] = useState(false);

  const templates = vm.defaultTemplates || [];

  const handleNext = async () => {
    if (!selectedId) { onSkip(); return; }
    setApplying(true);
    try {
      await vm.applyTemplate(selectedId);
      wizard.updateDraft({ themeId: selectedId });
      onNext();
    } catch { /* ignore */ }
    setApplying(false);
  };

  return (
    <div style={{ background: "#fff", borderRadius: 16, padding: "32px 28px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
      <h2 style={{ margin: "0 0 4px", fontSize: "1.2rem", fontWeight: 700, color: "#111827" }}>
        Choose a store theme
      </h2>
      <p style={{ color: "#6b7280", fontSize: "0.85rem", margin: "0 0 6px" }}>
        Pick a look for your storefront. You can change this anytime — the
        default works great if you'd rather skip ahead.
      </p>
      <p style={{ color: "#9ca3af", fontSize: "0.78rem", margin: "0 0 24px" }}>
        Optional · Won't block you from publishing.
      </p>

      {templates.length === 0 ? (
        <div style={{ textAlign: "center", padding: "40px 0", color: "#9ca3af" }}>
          <p>No themes available yet. You can set one up later in Storefront settings.</p>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 16, marginBottom: 24 }}>
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedId(t.id)}
              style={{
                padding: 0, border: selectedId === t.id ? `3px solid ${ACCENT}` : "2px solid #e5e7eb",
                borderRadius: 12, overflow: "hidden", cursor: "pointer", background: "#fff",
                transition: "border-color 0.2s, box-shadow 0.2s",
                boxShadow: selectedId === t.id ? `0 0 0 3px ${ACCENT}22` : "none",
              }}
            >
              <div style={{
                height: 120, background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
                display: "flex", alignItems: "center", justifyContent: "center",
                color: "#fff", fontSize: "1.5rem", fontWeight: 800,
              }}>
                {(t.name || "Theme").charAt(0).toUpperCase()}
              </div>
              <div style={{ padding: "10px 12px", textAlign: "left" }}>
                <div style={{ fontWeight: 600, fontSize: "0.82rem", color: "#111827" }}>{t.name}</div>
                {selectedId === t.id && (
                  <span style={{ fontSize: "0.7rem", color: ACCENT, fontWeight: 600 }}>Selected</span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 12 }}>
        <button type="button" className="btn-primary" onClick={handleNext} disabled={applying}
          style={{
            flex: 1, padding: "12px", borderRadius: 10, border: "none",
            background: "linear-gradient(135deg, #7b2cbf, #6366f1)", color: "#fff",
            fontWeight: 700, fontSize: "0.9rem", cursor: applying ? "wait" : "pointer",
            opacity: applying ? 0.7 : 1,
          }}>
          {applying ? "Applying..." : selectedId ? "Apply & Next" : "Skip"}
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
