import { useState } from "react";
import type { useOnboardingWizard } from "../useOnboardingWizard";
import type { DashboardViewModel } from "../../../../hooks/dashboardViewModel.types";
import { cardStyle, stepTitle, stepSubtitle, primaryBtn, secondaryBtn, ONB_PURPLE } from "../styles";

type Props = {
  wizard: ReturnType<typeof useOnboardingWizard>;
  vm: DashboardViewModel;
  onNext: () => void;
  onSkip: () => void;
};

/* ------------------------------------------------------------------ *
 *  Step 2 — brand "vibe" picker.                                      *
 *                                                                     *
 *  The old step asked sellers to pick a storefront template theme. In *
 *  practice that slowed the flow (fresh installs had zero templates   *
 *  seeded, and power users wanted to tweak the theme later from the   *
 *  Website Builder anyway). The spec replaced it with 6 tight "vibe"  *
 *  cards (Streetwear / Minimal / Gym / Motivation / Faith / Funny)    *
 *  which double as creative prompts — each one seeds a template +     *
 *  default text in step 3 so the seller starts with a concrete idea   *
 *  rather than a blinking cursor.                                     *
 * ------------------------------------------------------------------ */

type Vibe = {
  id: string;
  label: string;
  tagline: string;
  /** Emoji used as the card hero. No image assets needed. */
  icon: string;
  /** Background gradient for the card when NOT selected. */
  gradient: string;
  /** Suggested starter template id consumed by step 3. */
  suggestedTemplate: "bigLogo" | "quote" | "monogram" | "custom";
  /** Seed text consumed by step 3 (unless the seller types their own). */
  seedText: string;
};

/* The six vibes — order matters for the 2×3 grid layout, not for any
 * ranking logic. Keep copy short; cards are skimmed, not read. */
export const VIBES: Vibe[] = [
  {
    id: "streetwear",
    label: "Streetwear",
    tagline: "Bold logos, drops, hype",
    icon: "\u{1F525}",
    gradient: "linear-gradient(135deg, #1f2937, #4b5563)",
    suggestedTemplate: "bigLogo",
    seedText: "UNLIMITED",
  },
  {
    id: "minimal",
    label: "Minimal",
    tagline: "Clean type, monograms",
    icon: "\u25A1",
    gradient: "linear-gradient(135deg, #f3f4f6, #d1d5db)",
    suggestedTemplate: "monogram",
    seedText: "Z",
  },
  {
    id: "gym",
    label: "Gym",
    tagline: "Built, strong, no days off",
    icon: "\u{1F4AA}",
    gradient: "linear-gradient(135deg, #991b1b, #ef4444)",
    suggestedTemplate: "quote",
    seedText: "NO DAYS\nOFF",
  },
  {
    id: "motivation",
    label: "Motivation",
    tagline: "Hustle, grind, rise",
    icon: "\u{1F680}",
    gradient: "linear-gradient(135deg, #b45309, #f59e0b)",
    suggestedTemplate: "quote",
    seedText: "HUSTLE\nHARDER",
  },
  {
    id: "faith",
    label: "Faith",
    tagline: "Blessed, purpose, grace",
    icon: "\u271D",
    gradient: "linear-gradient(135deg, #4338ca, #8b5cf6)",
    suggestedTemplate: "quote",
    seedText: "BLESSED\n& GRATEFUL",
  },
  {
    id: "funny",
    label: "Funny",
    tagline: "Memes, jokes, dad humour",
    icon: "\u{1F602}",
    gradient: "linear-gradient(135deg, #059669, #10b981)",
    suggestedTemplate: "bigLogo",
    seedText: "I'M ALREADY TIRED",
  },
];

export type { Vibe };

export function ChooseStyleStep({ wizard, onNext, onSkip }: Props) {
  const [selectedId, setSelectedId] = useState(wizard.draft.stylePreset || "");

  const handleNext = () => {
    if (!selectedId) { onSkip(); return; }
    wizard.updateDraft({ stylePreset: selectedId });
    onNext();
  };

  return (
    <div style={cardStyle}>
      <h2 style={stepTitle}>Choose your style</h2>
      <p style={stepSubtitle}>
        Pick the vibe that matches your brand. We'll use this to suggest
        a starter design on the next step — you can still tweak everything.
      </p>

      <div
        className="onboarding-vibe-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 12,
          marginBottom: 24,
        }}
      >
        {VIBES.map((v) => {
          const selected = v.id === selectedId;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setSelectedId(v.id)}
              aria-pressed={selected}
              style={{
                position: "relative",
                padding: 0,
                border: selected ? `2px solid ${ONB_PURPLE}` : "1px solid rgba(15,23,42,0.06)",
                borderRadius: 14,
                overflow: "hidden",
                cursor: "pointer",
                background: "#fff",
                transition: "transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease",
                boxShadow: selected
                  ? "0 12px 28px rgba(124,58,237,0.2)"
                  : "0 2px 8px rgba(15,23,42,0.04)",
                transform: selected ? "translateY(-2px)" : "none",
                textAlign: "left",
              }}
            >
              <div
                style={{
                  height: 84,
                  background: v.gradient,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "2rem",
                }}
              >
                <span aria-hidden>{v.icon}</span>
              </div>
              <div style={{ padding: "10px 12px 12px" }}>
                <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "#111827" }}>{v.label}</div>
                <div style={{ fontSize: "0.72rem", color: "#6b7280", marginTop: 2, lineHeight: 1.35 }}>
                  {v.tagline}
                </div>
              </div>
              {selected && (
                <span
                  aria-hidden
                  style={{
                    position: "absolute", top: 8, right: 8,
                    width: 22, height: 22, borderRadius: "50%",
                    background: ONB_PURPLE, color: "#fff",
                    fontSize: "0.72rem", fontWeight: 800,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    boxShadow: "0 2px 6px rgba(0,0,0,0.2)",
                  }}
                >
                  {"\u2713"}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div style={{ display: "flex", gap: 12 }}>
        <button type="button" onClick={handleNext} style={primaryBtn(false)}>
          {selectedId ? "Next \u2192" : "Skip for now"}
        </button>
        <button type="button" onClick={onSkip} style={secondaryBtn}>
          Skip
        </button>
      </div>

      <style>{`
        @media (max-width: 640px) {
          .onboarding-vibe-grid {
            grid-template-columns: repeat(2, 1fr) !important;
          }
        }
      `}</style>
    </div>
  );
}
