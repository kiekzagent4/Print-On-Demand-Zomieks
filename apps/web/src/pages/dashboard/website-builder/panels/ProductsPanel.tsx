import type { ThemeData, SectionSettings } from "../types";
import { CARD_STYLES, CARD_SHADOWS, getCardRadius, getCardShadowCSS } from "../constants";

interface ProductsPanelProps {
  theme: ThemeData;
  sections: SectionSettings;
  updateTheme: <K extends keyof ThemeData>(key: K, value: ThemeData[K]) => void;
  updateSection: <K extends keyof SectionSettings>(section: K, data: Partial<SectionSettings[K]>) => void;
}

export function ProductsPanel({ theme, sections, updateTheme, updateSection }: ProductsPanelProps) {
  const cardRadius = getCardRadius(theme.cardStyle);
  const cardShadowCss = getCardShadowCSS(theme.cardShadow);

  return (
    <div className="wb-panel">
      <h3 className="wb-panel__title">Products Section</h3>
      <div className="wb-panel__group">
        <label>Section Title</label>
        <input type="text" value={theme.productsTitle} onChange={(e) => updateTheme("productsTitle", e.target.value)} placeholder="Our Products" />
      </div>
      <div className="wb-panel__group">
        <label>Layout</label>
        <select value={sections.products?.layout || "grid"} onChange={(e) => updateSection("products", { layout: e.target.value })}>
          <option value="grid">Grid (2 columns)</option>
          <option value="list">List (1 column)</option>
          <option value="carousel">Carousel</option>
        </select>
      </div>
      <div style={{ height: '1px', background: 'var(--color-border)', margin: '1rem 0' }} />
      <div className="wb-panel__group">
        <label>Card Style</label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.4rem" }}>
          {CARD_STYLES.map((cs) => (
            <button key={cs.id} type="button" className={`wb-palette-btn ${theme.cardStyle === cs.id ? "wb-palette-btn--active" : ""}`} onClick={() => updateTheme("cardStyle", cs.id)} style={{ justifyContent: "center", padding: "0.5rem 0.25rem" }}>
              <span style={{ fontSize: "0.7rem", fontWeight: 600 }}>{cs.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="wb-panel__group">
        <label>Card Shadow</label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
          {CARD_SHADOWS.map((cs) => (
            <button key={cs.id} type="button" className={`wb-palette-btn ${theme.cardShadow === cs.id ? "wb-palette-btn--active" : ""}`} onClick={() => updateTheme("cardShadow", cs.id)} style={{ justifyContent: "center", padding: "0.5rem 0.25rem" }}>
              <span style={{ fontSize: "0.7rem", fontWeight: 600 }}>{cs.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="wb-panel__group">
        <label>Preview</label>
        <div style={{ background: "#f8f9fa", borderRadius: cardRadius, boxShadow: cardShadowCss, padding: "1rem", border: "1px solid var(--color-border)", transition: "all 0.2s" }}>
          <div style={{ background: "linear-gradient(135deg, #e2e8f0, #f1f5f9)", borderRadius: `calc(${cardRadius} - 4px)`, height: 60, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.5rem", marginBottom: "0.5rem" }}>{"\uD83D\uDC55"}</div>
          <div style={{ fontSize: "0.8rem", fontWeight: 700 }}>Sample Product</div>
          <div style={{ fontSize: "0.75rem", color: theme.primaryColor, fontWeight: 700 }}>R299.00</div>
        </div>
      </div>
    </div>
  );
}
