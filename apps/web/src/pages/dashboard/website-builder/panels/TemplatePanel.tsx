import React, { useRef } from "react";
import type { ThemeData, SectionSettings } from "../types";
import { TEMPLATES, FONTS, BG_PATTERNS } from "../constants";

interface TemplatePanelProps {
  theme: ThemeData;
  purchasedThemes: Set<string>;
  previewingPaidTheme: string | null;
  planCode: string;
  uploadingLogo: boolean;
  setUploadingLogo: (v: boolean) => void;
  updateTheme: <K extends keyof ThemeData>(key: K, value: ThemeData[K]) => void;
  applyTemplate: (templateId: string) => void;
  handleFileUpload: (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "logoUrl" | "faviconUrl" | "ogImageUrl",
    setUploading: (v: boolean) => void,
  ) => void;
}

export function TemplatePanel({
  theme,
  purchasedThemes,
  previewingPaidTheme,
  planCode,
  uploadingLogo,
  setUploadingLogo,
  updateTheme,
  applyTemplate,
  handleFileUpload,
}: TemplatePanelProps) {
  const logoRef = useRef<HTMLInputElement>(null);

  return (
    <div className="wb-panel">
      <h3 className="wb-panel__title">Template &amp; Font</h3>
      <div className="wb-templates">
        {TEMPLATES.map((t) => {
          const owned = t.isFree || purchasedThemes.has(t.id);
          const isPreviewing = previewingPaidTheme === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`wb-template-card ${theme.templateId === t.id ? "wb-template-card--selected" : ""}`}
              onClick={() => applyTemplate(t.id)}
            >
              <div className="wb-template-card__preview" style={{ background: t.preview, position: "relative" }}>
                <span style={{
                  position: "absolute", top: 4, right: 4,
                  background: isPreviewing ? "#8b5cf6" : t.isFree ? "#10b981" : owned ? "#3b82f6" : planCode !== "pro" && !t.isFree ? "#6b7581" : "#f59e0b",
                  color: "#fff", fontSize: "0.6rem", fontWeight: 700,
                  padding: "2px 6px", borderRadius: 8,
                }}>
                  {isPreviewing ? "PREVIEWING" : t.isFree ? "FREE" : owned ? "OWNED" : planCode !== "pro" ? "PRO" : `R${t.priceZar}`}
                </span>
                {!t.isFree && planCode !== "pro" && (
                  <span style={{
                    position: "absolute", bottom: 4, left: 4,
                    background: "rgba(0,0,0,0.7)", color: "#fbbf24",
                    fontSize: "0.55rem", fontWeight: 700,
                    padding: "2px 6px", borderRadius: 6,
                  }}>
                    🔒 R{t.priceZar} · Pro Plan
                  </span>
                )}
              </div>
              <div className="wb-template-card__name">{t.name}</div>
              <div className="wb-template-card__desc">{t.description}</div>
            </button>
          );
        })}
      </div>

      <div className="wb-panel__group">
        <label>Font Family</label>
        <select value={theme.fontFamily} onChange={(e) => updateTheme("fontFamily", e.target.value)} style={{ fontFamily: theme.fontFamily }}>
          {FONTS.map((f) => (
            <option key={f.id} value={f.id} style={{ fontFamily: f.id }}>{f.label}</option>
          ))}
        </select>
      </div>

      <div className="wb-panel__group">
        <label>Store Name</label>
        <input type="text" value={theme.storeName} onChange={(e) => updateTheme("storeName", e.target.value)} placeholder="My Store" />
      </div>

      <div className="wb-panel__group">
        <label>Logo</label>
        <input ref={logoRef} type="file" accept="image/*" hidden onChange={(e) => handleFileUpload(e, "logoUrl", setUploadingLogo)} />
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          {theme.logoUrl && <img src={theme.logoUrl} alt="Logo" style={{ height: 36, borderRadius: 6, background: "rgba(255,255,255,0.1)", padding: 2 }} />}
          <button type="button" className="btn-outline btn-sm" onClick={() => logoRef.current?.click()} disabled={uploadingLogo}>
            {uploadingLogo ? "Uploading\u2026" : theme.logoUrl ? "Change" : "Upload Logo"}
          </button>
          {theme.logoUrl && <button type="button" className="btn-ghost btn-sm" onClick={() => updateTheme("logoUrl", null)}>\u2715</button>}
        </div>
      </div>

      <div className="wb-panel__group">
        <label>Background Pattern</label>
        <div className="wb-pattern-grid">
          {BG_PATTERNS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`wb-pattern-btn ${theme.backgroundPattern === p.id ? "wb-pattern-btn--active" : ""}`}
              onClick={() => updateTheme("backgroundPattern", p.id)}
              style={{ backgroundImage: p.css !== "none" ? p.css : undefined, backgroundSize: p.id === "dots" ? "12px 12px" : p.id === "grid" ? "20px 20px" : undefined, backgroundColor: "#f8f9fa" }}
            >
              <span className="wb-pattern-btn__label">{p.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
