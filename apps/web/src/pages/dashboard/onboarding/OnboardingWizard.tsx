import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useOnboardingWizard } from "./useOnboardingWizard";
import { useDashboard } from "../../../context/DashboardContext";
import { StoreIdentityStep } from "./steps/StoreIdentityStep";
import { ChooseThemeStep } from "./steps/ChooseThemeStep";
import { CreateDesignStep } from "./steps/CreateDesignStep";
import { SetPricingStep } from "./steps/SetPricingStep";
import { PublishShareStep } from "./steps/PublishShareStep";

const STEPS = [
  { num: 1, label: "Store Identity" },
  { num: 2, label: "Choose Theme" },
  { num: 3, label: "First Design" },
  { num: 4, label: "Set Pricing" },
  { num: 5, label: "Publish & Share" },
];

const ACCENT = "#7b2cbf";

export function OnboardingWizard() {
  const navigate = useNavigate();
  const vm = useDashboard();
  const wizard = useOnboardingWizard();

  // Redirect to dashboard when wizard is completed (via useEffect, not during render)
  useEffect(() => {
    if (!wizard.loading && wizard.completedAt) {
      navigate("/dashboard", { replace: true });
    }
  }, [wizard.loading, wizard.completedAt, navigate]);

  if (wizard.loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh" }}>
        <div className="spinner" />
      </div>
    );
  }

  // Don't render wizard content if completed (will redirect via useEffect)
  if (wizard.completedAt) return null;

  const handleDismiss = async () => {
    await wizard.dismissWizard();
    navigate("/dashboard", { replace: true });
  };

  const stepProps = {
    wizard,
    vm,
    onNext: () => wizard.completeStep(wizard.currentStep),
    onSkip: wizard.skipStep,
  };

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "32px 20px" }}>
      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <h1 style={{ fontSize: "1.6rem", fontWeight: 800, margin: "0 0 6px", color: "#111827" }}>
          Set Up Your Store
        </h1>
        <p style={{ color: "#6b7280", fontSize: "0.9rem", margin: 0 }}>
          5 quick steps to get your first product live
        </p>
      </div>

      {/* Progress bar */}
      <div style={{ display: "flex", alignItems: "center", gap: 0, marginBottom: 40, position: "relative" }}>
        {STEPS.map((s, i) => {
          const isCompleted = wizard.currentStep > s.num;
          const isCurrent = wizard.currentStep === s.num;
          return (
            <div key={s.num} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
              {/* Connector line */}
              {i > 0 && (
                <div style={{
                  position: "absolute", top: 15, right: "50%", width: "100%", height: 3,
                  background: isCompleted ? ACCENT : "#e5e7eb", zIndex: 0,
                  transition: "background 0.3s",
                }} />
              )}
              {/* Circle */}
              <button
                type="button"
                className="btn-ghost"
                onClick={() => wizard.goToStep(s.num)}
                style={{
                  width: 32, height: 32, borderRadius: "50%", border: "none",
                  background: isCompleted ? ACCENT : isCurrent ? ACCENT : "#e5e7eb",
                  color: (isCompleted || isCurrent) ? "#fff" : "#9ca3af",
                  fontWeight: 700, fontSize: "0.8rem", cursor: "pointer",
                  position: "relative", zIndex: 1, padding: 0,
                  transition: "all 0.3s",
                  boxShadow: isCurrent ? `0 0 0 4px ${ACCENT}33` : "none",
                }}
              >
                {isCompleted ? "\u2713" : s.num}
              </button>
              {/* Label */}
              <span style={{
                fontSize: "0.68rem", marginTop: 6, color: isCurrent ? ACCENT : "#9ca3af",
                fontWeight: isCurrent ? 700 : 500, whiteSpace: "nowrap",
              }}>
                {s.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Step content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={wizard.currentStep}
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30 }}
          transition={{ duration: 0.25 }}
        >
          {wizard.currentStep === 1 && <StoreIdentityStep {...stepProps} />}
          {wizard.currentStep === 2 && <ChooseThemeStep {...stepProps} />}
          {wizard.currentStep === 3 && <CreateDesignStep {...stepProps} />}
          {wizard.currentStep === 4 && <SetPricingStep {...stepProps} />}
          {wizard.currentStep === 5 && <PublishShareStep {...stepProps} />}
        </motion.div>
      </AnimatePresence>

      {/* Footer nav */}
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        marginTop: 32, paddingTop: 20, borderTop: "1px solid #f3f4f6",
      }}>
        <button
          type="button"
          className="btn-outline"
          onClick={() => wizard.currentStep > 1 ? wizard.goToStep(wizard.currentStep - 1) : navigate("/dashboard")}
          style={{
            padding: "8px 20px", borderRadius: 8, border: "1px solid #d1d5db",
            background: "#fff", color: "#6b7280", fontSize: "0.85rem", cursor: "pointer",
          }}
        >
          {wizard.currentStep > 1 ? "Back" : "Exit"}
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={handleDismiss}
          style={{
            background: "none", border: "1px solid #d1d5db", color: "#6b7280",
            padding: "8px 20px", borderRadius: 8,
            fontSize: "0.82rem", cursor: "pointer",
          }}
        >
          Skip setup entirely
        </button>
      </div>
    </div>
  );
}
