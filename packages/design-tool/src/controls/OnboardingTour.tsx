/* ------------------------------------------------------------------ *
 *  OnboardingTour — 5-step overlay highlighting key editor areas       *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useCallback } from "react";

const STORAGE_KEY = "zomieks_design_tour_done";
const BRAND_COLOR = "#7b2cbf";

interface TourStep {
  title: string;
  description: string;
  selector: string; // CSS selector to highlight
  position: "top" | "bottom" | "left" | "right";
}

const TOUR_STEPS: TourStep[] = [
  {
    title: "Canvas Area",
    description: "This is your design canvas. Add text, images, and shapes here. The dashed border shows the printable area.",
    selector: ".dt-canvas-area",
    position: "right",
  },
  {
    title: "Toolbar",
    description: "Use the toolbar to undo/redo, toggle grid, switch views (front/back), and zoom in/out.",
    selector: ".dt-top-toolbar",
    position: "bottom",
  },
  {
    title: "Side Panel",
    description: "Access colors, text, images, shapes, layers, clipart, and templates from the sidebar icons.",
    selector: ".dt-icon-strip",
    position: "right",
  },
  {
    title: "Layers",
    description: "Click the layers icon to manage layer ordering, visibility, and locking for your design elements.",
    selector: ".dt-icon-strip",
    position: "right",
  },
  {
    title: "Export & Finish",
    description: "When your design is ready, click 'Finish Design' to run a print quality check and export your work.",
    selector: ".dt-bottom-bar",
    position: "top",
  },
];

type OnboardingTourProps = {
  /** Force-show the tour (e.g. from a Help button). */
  forceShow?: boolean;
  onClose?: () => void;
};

export function OnboardingTour({ forceShow, onClose }: OnboardingTourProps) {
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);

  // Check if tour has been done
  useEffect(() => {
    if (forceShow) {
      setVisible(true);
      setStep(0);
      return;
    }
    try {
      if (!localStorage.getItem(STORAGE_KEY)) {
        // Delay to let the editor fully render
        const timer = setTimeout(() => setVisible(true), 1500);
        return () => clearTimeout(timer);
      }
    } catch {
      // localStorage not available — skip
    }
  }, [forceShow]);

  // Find and measure the target element
  useEffect(() => {
    if (!visible) return;
    const currentStep = TOUR_STEPS[step];
    if (!currentStep) return;

    const measure = () => {
      const el = document.querySelector(currentStep.selector);
      if (el) {
        setTargetRect(el.getBoundingClientRect());
      } else {
        setTargetRect(null);
      }
    };

    measure();
    // Re-measure on resize
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [visible, step]);

  const handleNext = useCallback(() => {
    if (step < TOUR_STEPS.length - 1) {
      setStep((s) => s + 1);
    } else {
      handleFinish();
    }
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFinish = useCallback(() => {
    setVisible(false);
    try {
      localStorage.setItem(STORAGE_KEY, "true");
    } catch {
      // ignore
    }
    onClose?.();
  }, [onClose]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!visible) return;
      if (e.key === "Escape") handleFinish();
      if (e.key === "ArrowRight" || e.key === "Enter") handleNext();
    },
    [visible, handleFinish, handleNext],
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  if (!visible) return null;

  const currentStep = TOUR_STEPS[step];
  const pad = 8;

  // Compute tooltip position
  let tooltipStyle: React.CSSProperties = {
    position: "fixed",
    zIndex: 100001,
    background: "#fff",
    borderRadius: 16,
    padding: "20px 24px",
    maxWidth: 320,
    boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
    fontFamily: "Inter, system-ui, sans-serif",
  };

  if (targetRect) {
    switch (currentStep.position) {
      case "bottom":
        tooltipStyle = {
          ...tooltipStyle,
          left: targetRect.left + targetRect.width / 2 - 160,
          top: targetRect.bottom + 16,
        };
        break;
      case "top":
        tooltipStyle = {
          ...tooltipStyle,
          left: targetRect.left + targetRect.width / 2 - 160,
          bottom: window.innerHeight - targetRect.top + 16,
        };
        break;
      case "right":
        tooltipStyle = {
          ...tooltipStyle,
          left: targetRect.right + 16,
          top: targetRect.top + targetRect.height / 2 - 60,
        };
        break;
      case "left":
        tooltipStyle = {
          ...tooltipStyle,
          right: window.innerWidth - targetRect.left + 16,
          top: targetRect.top + targetRect.height / 2 - 60,
        };
        break;
    }
  } else {
    // Fallback: center
    tooltipStyle = {
      ...tooltipStyle,
      left: "50%",
      top: "50%",
      transform: "translate(-50%, -50%)",
    };
  }

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 100000 }}>
      {/* Dark overlay with cutout for target */}
      <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
        <defs>
          <mask id="tour-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left - pad}
                y={targetRect.top - pad}
                width={targetRect.width + pad * 2}
                height={targetRect.height + pad * 2}
                rx={12}
                ry={12}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(0,0,0,0.5)"
          mask="url(#tour-mask)"
        />
      </svg>

      {/* Highlight border around target */}
      {targetRect && (
        <div
          style={{
            position: "fixed",
            left: targetRect.left - pad,
            top: targetRect.top - pad,
            width: targetRect.width + pad * 2,
            height: targetRect.height + pad * 2,
            border: `2px solid ${BRAND_COLOR}`,
            borderRadius: 12,
            pointerEvents: "none",
            boxShadow: `0 0 0 4px rgba(123,44,191,0.2)`,
          }}
        />
      )}

      {/* Tooltip */}
      <div style={tooltipStyle}>
        {/* Step indicator */}
        <div style={{ display: "flex", gap: 4, marginBottom: 12 }}>
          {TOUR_STEPS.map((_, i) => (
            <div
              key={i}
              style={{
                width: i === step ? 20 : 8,
                height: 4,
                borderRadius: 2,
                background: i === step ? BRAND_COLOR : "#e2e8f0",
                transition: "all 0.3s ease",
              }}
            />
          ))}
        </div>

        <h3 style={{ margin: "0 0 6px", fontSize: "1rem", fontWeight: 700, color: "#1e293b" }}>
          {currentStep.title}
        </h3>
        <p style={{ margin: "0 0 16px", fontSize: "0.85rem", color: "#64748b", lineHeight: 1.5 }}>
          {currentStep.description}
        </p>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button
            type="button"
            onClick={handleFinish}
            style={{
              background: "none",
              border: "none",
              color: "#94a3b8",
              fontSize: "0.78rem",
              cursor: "pointer",
              fontWeight: 500,
            }}
          >
            Skip tour
          </button>
          <button
            type="button"
            onClick={handleNext}
            style={{
              padding: "8px 20px",
              borderRadius: 10,
              border: "none",
              background: `linear-gradient(135deg, ${BRAND_COLOR}, #6366f1)`,
              color: "#fff",
              fontWeight: 700,
              fontSize: "0.85rem",
              cursor: "pointer",
              boxShadow: "0 4px 12px rgba(123,44,191,0.3)",
            }}
          >
            {step < TOUR_STEPS.length - 1 ? "Next" : "Get Started"}
          </button>
        </div>

        <div style={{ fontSize: "0.68rem", color: "#cbd5e1", marginTop: 8, textAlign: "center" }}>
          Step {step + 1} of {TOUR_STEPS.length}
        </div>
      </div>
    </div>
  );
}

/** Small "Help" button to trigger the tour from the toolbar. */
export function TourHelpButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      title="Start onboarding tour"
      onClick={onClick}
      style={{
        padding: "4px 10px",
        borderRadius: 6,
        border: "none",
        background: "rgba(0,0,0,0.04)",
        color: "#64748b",
        cursor: "pointer",
        fontSize: "0.68rem",
        fontWeight: 700,
        whiteSpace: "nowrap",
        display: "flex",
        alignItems: "center",
        gap: 4,
        transition: "all 0.15s",
      }}
    >
      <span style={{ fontSize: "0.8rem" }}>?</span>
      Help
    </button>
  );
}
