import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import type { useOnboardingWizard } from "../useOnboardingWizard";
import type { DashboardViewModel } from "../../../../hooks/dashboardViewModel.types";

type Props = {
  wizard: ReturnType<typeof useOnboardingWizard>;
  vm: DashboardViewModel;
  onNext: () => void;
  onSkip: () => void;
};

export function CreateDesignStep({ wizard, vm, onNext, onSkip }: Props) {
  const navigate = useNavigate();

  // Auto-complete if seller already has products (e.g. returned from design tool)
  useEffect(() => {
    if (vm.products.length > 0) {
      onNext();
    }
  }, [vm.products.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{ background: "#fff", borderRadius: 16, padding: "32px 28px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", textAlign: "center" }}>
      <div style={{ fontSize: "3.5rem", marginBottom: 16 }}>&#127912;</div>
      <h2 style={{ margin: "0 0 8px", fontSize: "1.2rem", fontWeight: 700, color: "#111827" }}>
        Create Your First Design
      </h2>
      <p style={{ color: "#6b7280", fontSize: "0.88rem", margin: "0 0 8px", maxWidth: 400, marginLeft: "auto", marginRight: "auto" }}>
        Use our design tool to create a custom t-shirt. Pick a color, add your artwork or text, and save it.
      </p>
      <p style={{ color: "#9ca3af", fontSize: "0.78rem", margin: "0 0 28px" }}>
        You'll be brought back here when you're done.
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 300, margin: "0 auto" }}>
        <button
          type="button"
          className="btn-primary"
          onClick={() => navigate("/dashboard/products/design?onboarding=1")}
          style={{
            padding: "14px 24px", borderRadius: 12, border: "none",
            background: "linear-gradient(135deg, #7b2cbf, #6366f1)", color: "#fff",
            fontWeight: 700, fontSize: "1rem", cursor: "pointer",
            boxShadow: "0 4px 16px rgba(123,44,191,0.3)",
          }}
        >
          Open Design Tool
        </button>
        <button type="button" className="btn-outline" onClick={onSkip}
          style={{
            padding: "10px 20px", borderRadius: 10, border: "1px solid #d1d5db",
            background: "#fff", color: "#6b7280", fontSize: "0.85rem", cursor: "pointer",
          }}>
          Skip for now
        </button>
      </div>
    </div>
  );
}
