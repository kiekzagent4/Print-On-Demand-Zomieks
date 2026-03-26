import type { ThemeData, PaidThemeConfig } from "../types";
import { TEMPLATES } from "../constants";

interface EffectsPanelProps {
  theme: ThemeData;
  paidThemeConfig: PaidThemeConfig;
  savePaidThemeConfig: (config: PaidThemeConfig) => void;
}

export function EffectsPanel({ theme, paidThemeConfig, savePaidThemeConfig }: EffectsPanelProps) {
  const activeTmpl = TEMPLATES.find((t) => t.id === theme.templateId);
  const features = activeTmpl?.features || [];

  return (
    <div className="wb-panel">
      <h3 className="wb-panel__title">Theme Effects</h3>
      <p style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginBottom: "1rem" }}>Configure premium elements for your {activeTmpl?.name} theme.</p>

      {/* Countdown Timer */}
      {(features.includes("countdown")) && (
        <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
          <label className="wb-checkbox-label">
            <input type="checkbox" checked={paidThemeConfig.countdownEnabled || false} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, countdownEnabled: e.target.checked })} />
            Countdown Timer
          </label>
          {paidThemeConfig.countdownEnabled && (
            <>
              <label style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>End Date & Time</label>
              <input type="datetime-local" value={paidThemeConfig.countdownEndDate || ""} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, countdownEndDate: e.target.value })} />
              <label style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>Label</label>
              <input type="text" value={paidThemeConfig.countdownLabel || ""} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, countdownLabel: e.target.value })} placeholder="Sale ends in:" />
            </>
          )}
        </div>
      )}

      {/* Conversion Bar */}
      {(features.includes("conversion-bar")) && (
        <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
          <label className="wb-checkbox-label">
            <input type="checkbox" checked={paidThemeConfig.conversionBarEnabled || false} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, conversionBarEnabled: e.target.checked })} />
            Conversion Bar
          </label>
          {paidThemeConfig.conversionBarEnabled && (
            <>
              <label style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>Bar Text</label>
              <input type="text" value={paidThemeConfig.conversionBarText || ""} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, conversionBarText: e.target.value })} placeholder="Limited time offer — don't miss out!" />
            </>
          )}
        </div>
      )}

      {/* Social Proof */}
      {(features.includes("social-toast")) && (
        <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
          <label className="wb-checkbox-label">
            <input type="checkbox" checked={paidThemeConfig.socialProofEnabled || false} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, socialProofEnabled: e.target.checked })} />
            Social Proof Toasts
          </label>
          {paidThemeConfig.socialProofEnabled && (
            <>
              <label style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>Interval (seconds)</label>
              <input type="number" min={5} max={60} value={paidThemeConfig.socialProofInterval || 15} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, socialProofInterval: parseInt(e.target.value) || 15 })} />
            </>
          )}
        </div>
      )}

      {/* Animation Style */}
      {(features.includes("scroll-animations")) && (
        <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
          <label>Animation Style</label>
          <select value={paidThemeConfig.animationStyle || "fadeUp"} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, animationStyle: e.target.value })}>
            <option value="fadeUp">Fade Up</option>
            <option value="scaleIn">Scale In</option>
            <option value="slideIn">Slide In</option>
          </select>
        </div>
      )}

      {/* Marquee Ticker */}
      {(features.includes("marquee")) && (
        <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
          <label>Marquee Text</label>
          <input type="text" value={paidThemeConfig.marqueeText || ""} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, marqueeText: e.target.value })} placeholder="NEW DROP ALERT \u2014 LIMITED EDITION" />
          <label style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>Speed</label>
          <input type="range" min={5} max={30} value={paidThemeConfig.marqueeSpeed || 15} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, marqueeSpeed: parseInt(e.target.value) })} />
        </div>
      )}

      {/* Particles */}
      {(features.includes("particles")) && (
        <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
          <label>Particle Type</label>
          <select value={paidThemeConfig.particleType || "snow"} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, particleType: e.target.value })}>
            <option value="snow">Snow</option>
            <option value="confetti">Confetti</option>
            <option value="leaves">Leaves</option>
          </select>
          <label style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>Density</label>
          <input type="range" min={10} max={60} value={paidThemeConfig.particleDensity || 30} onChange={(e) => savePaidThemeConfig({ ...paidThemeConfig, particleDensity: parseInt(e.target.value) })} />
        </div>
      )}

      {features.length === 0 && (
        <p style={{ fontSize: "0.8rem", color: "var(--color-text-muted)" }}>No configurable effects for this theme.</p>
      )}
    </div>
  );
}
