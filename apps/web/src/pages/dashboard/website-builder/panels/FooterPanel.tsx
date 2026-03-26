import type { ThemeData, SectionSettings } from "../types";
import { FOOTER_LAYOUTS } from "../constants";

interface FooterPanelProps {
  theme: ThemeData;
  sections: SectionSettings;
  updateTheme: <K extends keyof ThemeData>(key: K, value: ThemeData[K]) => void;
  updateSection: <K extends keyof SectionSettings>(section: K, data: Partial<SectionSettings[K]>) => void;
}

export function FooterPanel({ theme, sections, updateTheme, updateSection }: FooterPanelProps) {
  return (
    <div className="wb-panel">
      <h3 className="wb-panel__title">Footer</h3>

      <div className="wb-panel__group">
        <label>Footer Layout</label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
          {FOOTER_LAYOUTS.map((fl) => (
            <button key={fl.id} type="button" className={`wb-palette-btn ${theme.footerStyle === fl.id ? "wb-palette-btn--active" : ""}`} onClick={() => updateTheme("footerStyle", fl.id)} style={{ flexDirection: "column", alignItems: "flex-start", padding: "0.5rem" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{fl.label}</span>
              <span style={{ fontSize: "0.6rem", color: "var(--color-text-muted)" }}>{fl.desc}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="wb-panel__group">
        <label>Footer Tagline</label>
        <input type="text" value={theme.footerTagline || ""} onChange={(e) => updateTheme("footerTagline", e.target.value)} placeholder="Quality custom apparel designed with passion." />
      </div>
    </div>
  );
}
