import type { ThemeData, SectionSettings } from "../types";
import { COLOR_PALETTES } from "../constants";

interface ColorsPanelProps {
  theme: ThemeData;
  sections: SectionSettings;
  updateTheme: <K extends keyof ThemeData>(key: K, value: ThemeData[K]) => void;
  debouncedUpdateTheme: <K extends keyof ThemeData>(key: K, value: ThemeData[K]) => void;
  updateSection: <K extends keyof SectionSettings>(section: K, data: Partial<SectionSettings[K]>) => void;
  debouncedUpdateSection: <K extends keyof SectionSettings>(section: K, data: Partial<SectionSettings[K]>) => void;
  applyPalette: (primary: string, secondary: string) => void;
}

export function ColorsPanel({
  theme,
  sections,
  updateTheme,
  debouncedUpdateTheme,
  updateSection,
  debouncedUpdateSection,
  applyPalette,
}: ColorsPanelProps) {
  return (
    <div className="wb-panel">
      <h3 className="wb-panel__title">Colors</h3>
      <div className="wb-panel__group">
        <label>Color Palettes</label>
        <div className="wb-palette-grid">
          {COLOR_PALETTES.map((p) => (
            <button key={p.name} type="button" className={`wb-palette-btn ${theme.primaryColor === p.primary && theme.secondaryColor === p.secondary ? "wb-palette-btn--active" : ""}`} onClick={() => applyPalette(p.primary, p.secondary)} title={p.name}>
              <span className="wb-palette-swatch" style={{ background: p.primary }} />
              <span className="wb-palette-swatch" style={{ background: p.secondary }} />
              <span className="wb-palette-label">{p.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="wb-panel__group">
        <label>Primary Color</label>
        <div className="wb-color-row">
          <input type="color" value={theme.primaryColor} onChange={(e) => debouncedUpdateTheme("primaryColor", e.target.value)} className="wb-color-input" />
          <input type="text" value={theme.primaryColor} onChange={(e) => updateTheme("primaryColor", e.target.value)} style={{ flex: 1 }} />
        </div>
      </div>
      <div className="wb-panel__group">
        <label>Secondary Color</label>
        <div className="wb-color-row">
          <input type="color" value={theme.secondaryColor} onChange={(e) => debouncedUpdateTheme("secondaryColor", e.target.value)} className="wb-color-input" />
          <input type="text" value={theme.secondaryColor} onChange={(e) => updateTheme("secondaryColor", e.target.value)} style={{ flex: 1 }} />
        </div>
      </div>
      <div className="wb-panel__group">
        <label className="wb-checkbox-label">
          <input type="checkbox" checked={theme.gradientEnabled} onChange={(e) => updateTheme("gradientEnabled", e.target.checked)} />
          Enable gradient backgrounds
        </label>
        {theme.gradientEnabled && (
          <div className="wb-gradient-preview" style={{ background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.secondaryColor})` }} />
        )}
      </div>
      <div style={{ height: '1px', background: 'var(--color-border)', margin: '1rem 0' }} />
      <div className="wb-panel__group">
        <label>Header & Footer Background</label>
        <div className="wb-color-row">
          <input type="color" value={sections.footer?.layoutBgColor && sections.footer.layoutBgColor.startsWith('#') ? sections.footer.layoutBgColor : '#111827'} onChange={(e) => debouncedUpdateSection("footer", { layoutBgColor: e.target.value })} className="wb-color-input" />
          <input type="text" value={sections.footer?.layoutBgColor || '#111827'} onChange={(e) => updateSection("footer", { layoutBgColor: e.target.value })} style={{ flex: 1 }} />
        </div>
      </div>
      <div className="wb-panel__group">
        <label>Header & Footer Text Color</label>
        <div className="wb-color-row">
          <input type="color" value={sections.footer?.layoutTextColor && sections.footer.layoutTextColor.startsWith('#') ? sections.footer.layoutTextColor : '#ffffff'} onChange={(e) => debouncedUpdateSection("footer", { layoutTextColor: e.target.value })} className="wb-color-input" />
          <input type="text" value={sections.footer?.layoutTextColor || '#ffffff'} onChange={(e) => updateSection("footer", { layoutTextColor: e.target.value })} style={{ flex: 1 }} />
        </div>
      </div>
    </div>
  );
}
