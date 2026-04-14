import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useOnboardingWizard } from "./useOnboardingWizard";
import { useDashboard } from "../../../context/DashboardContext";
import { useToast } from "../../../components/Toast";
import { StoreIdentityStep } from "./steps/StoreIdentityStep";
import { ChooseStyleStep } from "./steps/ChooseStyleStep";
import { CreateDesignStep } from "./steps/CreateDesignStep";
import { SetPricingStep } from "./steps/SetPricingStep";
import { PublishShareStep } from "./steps/PublishShareStep";

const STEPS = [
  { num: 1, label: "Store setup",  short: "Setup" },
  { num: 2, label: "Choose style", short: "Style" },
  { num: 3, label: "Create product", short: "Product" },
  { num: 4, label: "Pricing",      short: "Price" },
  { num: 5, label: "Publish",      short: "Publish" },
] as const;

const ACCENT = "#7c3aed";

/**
 * Onboarding wizard shell.
 *
 * Step 3 ("Quick design") replaces the old open-the-full-design-tool
 * detour. Step 5 ("Publish") only marks onboarding complete once the
 * seller actually has a published product — see useOnboardingWizard
 * `requirePublished` option.
 *
 * Per-step small-win toasts ("Design saved ✓", "Product live ✓") fire
 * from the steps themselves so the wizard shell stays presentational.
 */
export function OnboardingWizard() {
  const navigate = useNavigate();
  const vm = useDashboard();
  const wizard = useOnboardingWizard();
  const { addToast } = useToast();

  // Whether the seller has a real published product. The completion gate
  // and the step-5 CTA both consume this.
  const hasPublishedProduct = useMemo(
    () => vm.products.some((p) => p.status === "published"),
    [vm.products],
  );

  // Redirect to /dashboard/products when wizard is completed (via
  // useEffect, not during render). The ?justOnboarded=1 flag is what
  // ProductsPage uses to show the welcome card above the products grid.
  useEffect(() => {
    if (!wizard.loading && wizard.completedAt) {
      navigate("/dashboard/products?justOnboarded=1", { replace: true });
    }
  }, [wizard.loading, wizard.completedAt, navigate]);

  if (wizard.loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh" }}>
        <div className="spinner" />
      </div>
    );
  }

  if (wizard.completedAt) return null;

  const handleDismiss = async () => {
    await wizard.dismissWizard();
    navigate("/dashboard", { replace: true });
  };

  // Pass a guarded next() into each step. For step 5 we additionally require
  // a published product before flipping completedAt.
  const handleNext = async (step: number) => {
    const ok = await wizard.completeStep(step, {
      requirePublished: step === 5,
      hasPublishedProduct,
    });
    if (!ok && step === 5) {
      addToast("Publish your product to finish onboarding", "warning");
    }
  };

  const stepProps = {
    wizard,
    vm,
    onNext: () => handleNext(wizard.currentStep),
    onSkip: wizard.skipStep,
  };

  const currentLabel = STEPS.find((s) => s.num === wizard.currentStep)?.label;

  return (
    <div className="onboarding-wizard" style={{ maxWidth: 720, margin: "0 auto", padding: "32px 20px" }}>
      {/* ── Header ──────────────────────────────────────────── */}
      <div style={{ textAlign: "center", marginBottom: 28 }}>
        <h1 style={{ fontSize: "1.8rem", fontWeight: 800, margin: "0 0 8px", color: "#111827", letterSpacing: "-0.01em" }}>
          Launch your store in 2 minutes
        </h1>
        <p style={{ color: "#6b7280", fontSize: "0.95rem", margin: 0 }}>
          Five quick steps to your first published product.
        </p>
      </div>

      {/* ── Compact mobile progress (under 640px) ──────────── */}
      <div className="onboarding-progress-mobile" style={{ display: "none", marginBottom: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 700, color: ACCENT }}>
            Step {wizard.currentStep} of {STEPS.length}
          </span>
          <span style={{ fontSize: "0.78rem", color: "#6b7280" }}>{currentLabel}</span>
        </div>
        <div style={{ height: 6, background: "#e5e7eb", borderRadius: 999, overflow: "hidden" }}>
          <div
            style={{
              width: `${(wizard.currentStep / STEPS.length) * 100}%`,
              height: "100%",
              background: `linear-gradient(90deg, ${ACCENT}, #6366f1)`,
              transition: "width 0.3s ease",
            }}
          />
        </div>
      </div>

      {/* ── Desktop progress bar (5 circles) ──────────────── */}
      <div className="onboarding-progress-desktop" style={{ display: "flex", alignItems: "center", gap: 0, marginBottom: 36, position: "relative" }}>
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
              <button
                type="button"
                onClick={() => wizard.goToStep(s.num)}
                aria-current={isCurrent ? "step" : undefined}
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
              <span style={{
                fontSize: "0.7rem", marginTop: 6, color: isCurrent ? ACCENT : "#9ca3af",
                fontWeight: isCurrent ? 700 : 500, whiteSpace: "nowrap",
              }}>
                {s.short}
              </span>
            </div>
          );
        })}
      </div>

      {/* ── Step content ──────────────────────────────────── */}
      <AnimatePresence mode="wait">
        <motion.div
          key={wizard.currentStep}
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30 }}
          transition={{ duration: 0.25 }}
        >
          {wizard.currentStep === 1 && <StoreIdentityStep {...stepProps} />}
          {wizard.currentStep === 2 && <ChooseStyleStep {...stepProps} />}
          {wizard.currentStep === 3 && <CreateDesignStep {...stepProps} />}
          {wizard.currentStep === 4 && <SetPricingStep {...stepProps} />}
          {wizard.currentStep === 5 && <PublishShareStep {...stepProps} hasPublishedProduct={hasPublishedProduct} />}
        </motion.div>
      </AnimatePresence>

      {/* ── Footer nav ────────────────────────────────────── */}
      <div
        className="onboarding-footer"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          marginTop: 28,
          paddingTop: 18,
          borderTop: "1px solid #f3f4f6",
        }}
      >
        <button
          type="button"
          onClick={() => wizard.currentStep > 1 ? wizard.goToStep(wizard.currentStep - 1) : navigate("/dashboard")}
          style={{
            padding: "9px 18px", borderRadius: 10, border: "1px solid rgba(15,23,42,0.08)",
            background: "#fff", color: "#4b5563", fontSize: "0.85rem", fontWeight: 600, cursor: "pointer",
          }}
        >
          {wizard.currentStep > 1 ? "\u2190 Back" : "Exit"}
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          style={{
            background: "transparent", border: "none", color: "#9ca3af",
            padding: "9px 14px", borderRadius: 10,
            fontSize: "0.82rem", cursor: "pointer", fontWeight: 500,
          }}
        >
          Skip setup
        </button>
      </div>

      {/* ── Mobile responsive rules (scoped to .onboarding-wizard) ── */}
      <style>{`
        .onboarding-progress-desktop { display: flex; }
        .onboarding-progress-mobile { display: none; }
        @media (max-width: 640px) {
          .onboarding-progress-desktop { display: none !important; }
          .onboarding-progress-mobile { display: block !important; }
          .onboarding-wizard { padding: 20px 14px !important; }
          .onboarding-footer { flex-wrap: wrap; }
        }
        @media (max-width: 520px) {
          .onboarding-mockup-row {
            grid-template-columns: 1fr !important;
          }
          .onboarding-grid-3 {
            grid-template-columns: 1fr !important;
          }
          .onboarding-grid-4 {
            grid-template-columns: repeat(2, 1fr) !important;
          }
        }
      `}</style>
    </div>
  );
}
