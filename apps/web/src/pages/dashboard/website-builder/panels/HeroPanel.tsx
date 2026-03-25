import React, { useRef } from "react";
import type { ThemeData, SectionSettings } from "../types";
import { TEMPLATES, MENU_STYLES, FIXED_NAV_LINKS } from "../constants";

interface HeroPanelProps {
  theme: ThemeData;
  sections: SectionSettings;
  uploadingBanner: boolean;
  updateTheme: <K extends keyof ThemeData>(key: K, value: ThemeData[K]) => void;
  debouncedUpdateTheme: <K extends keyof ThemeData>(key: K, value: ThemeData[K]) => void;
  updateSection: <K extends keyof SectionSettings>(section: K, data: Partial<SectionSettings[K]>) => void;
  setSections: React.Dispatch<React.SetStateAction<SectionSettings>>;
  handleBannerUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function HeroPanel({
  theme,
  sections,
  uploadingBanner,
  updateTheme,
  debouncedUpdateTheme,
  updateSection,
  setSections,
  handleBannerUpload,
}: HeroPanelProps) {
  const bannerRef = useRef<HTMLInputElement>(null);
  const heroType = sections.banner?.heroType || "banner";
  const activeTmpl = TEMPLATES.find((t) => t.id === theme.templateId);
  const themeIsPaid = activeTmpl ? !activeTmpl.isFree : false;

  return (
    <div className="wb-panel">
      <h3 className="wb-panel__title">Hero Banner</h3>

      {/* Announcement Bar */}
      <div className="wb-panel__group" style={{ borderBottom: "1px solid var(--color-border)", paddingBottom: "1rem" }}>
        <label className="wb-checkbox-label">
          <input type="checkbox" checked={sections.announcement?.enabled || false} onChange={(e) => setSections((prev) => ({ ...prev, announcement: { ...prev.announcement || { text: "", link: "" }, enabled: e.target.checked } }))} />
          Announcement Bar
        </label>
        {sections.announcement?.enabled && (
          <>
            <input type="text" value={sections.announcement?.text || ""} onChange={(e) => setSections((prev) => ({ ...prev, announcement: { ...prev.announcement || { enabled: true, link: "" }, text: e.target.value } }))} placeholder="Free shipping on orders over R500!" style={{ marginTop: "0.5rem" }} />
            <input type="text" value={sections.announcement?.link || ""} onChange={(e) => setSections((prev) => ({ ...prev, announcement: { ...prev.announcement || { enabled: true, text: "" }, link: e.target.value } }))} placeholder="Link URL (optional)" style={{ marginTop: "0.25rem" }} />
          </>
        )}
      </div>

      <div className="wb-panel__group">
        <label>Hero Type</label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
          {([
            { id: "banner", label: "Banner", desc: "Image or gradient", paid: false },
            { id: "video", label: "Video", desc: "Video background", paid: true },
            { id: "gradient", label: "Gradient", desc: "Gradient only", paid: false },
            { id: "slideshow", label: "Slideshow", desc: "Image slideshow", paid: true },
          ] as const).map((ht) => (
            <button key={ht.id} type="button" className={`wb-palette-btn ${heroType === ht.id ? "wb-palette-btn--active" : ""}`} onClick={() => updateSection("banner", { heroType: ht.id })} style={{ flexDirection: "column", alignItems: "flex-start", padding: "0.5rem", position: "relative" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{ht.label}</span>
              <span style={{ fontSize: "0.6rem", color: "var(--color-text-muted)" }}>{ht.desc}</span>
              {ht.paid && <span style={{ position: "absolute", top: 4, right: 4, background: "#f59e0b", color: "#fff", fontSize: "0.5rem", fontWeight: 700, padding: "1px 4px", borderRadius: 6 }}>PRO</span>}
            </button>
          ))}
        </div>
        {(heroType === "video" || heroType === "slideshow") && !themeIsPaid && (
          <div style={{ marginTop: "0.5rem", padding: "0.75rem", background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.3)", borderRadius: 8, fontSize: "0.8rem", color: "#92400e" }}>
            Paid theme required for {heroType} hero. Select a premium theme to use this feature.
          </div>
        )}
      </div>

      <div className="wb-panel__group">
        <label>Heading</label>
        <input type="text" value={sections.banner?.heading || ""} onChange={(e) => updateSection("banner", { heading: e.target.value })} placeholder="Welcome to our store!" />
      </div>
      <div className="wb-panel__group">
        <label>Subtitle</label>
        <input type="text" value={theme.heroSubtitle} onChange={(e) => updateTheme("heroSubtitle", e.target.value)} placeholder="Discover unique designs crafted with care" />
      </div>
      <div className="wb-panel__group">
        <label>CTA Button Text</label>
        <input type="text" value={theme.heroCtaText} onChange={(e) => updateTheme("heroCtaText", e.target.value)} placeholder="Shop Now" />
      </div>

      <div style={{ height: '1px', background: 'var(--color-border)', margin: '0.75rem 0' }} />
      <div className="wb-panel__group">
        <label>Secondary CTA Button</label>
        <input type="text" value={theme.heroCtaText2 || ""} onChange={(e) => updateTheme("heroCtaText2", e.target.value)} placeholder="Learn More" />
      </div>
      <div className="wb-panel__group">
        <label>Secondary CTA Link</label>
        <input type="text" value={theme.heroCtaLink2 || ""} onChange={(e) => updateTheme("heroCtaLink2", e.target.value)} placeholder="/about or #products-section" />
      </div>
      <div style={{ height: '1px', background: 'var(--color-border)', margin: '0.75rem 0' }} />

      {heroType === "video" && (
        <div className="wb-panel__group">
          <label>Video URL</label>
          <input type="text" value={sections.banner?.videoUrl || ""} onChange={(e) => updateSection("banner", { videoUrl: e.target.value })} placeholder="https://youtube.com/watch?v=... or .mp4 URL" />
          <small style={{ color: "var(--color-text-muted)", fontSize: "0.7rem" }}>YouTube or direct video URL. Autoplay, muted, loop.</small>
        </div>
      )}

      {heroType !== "gradient" && heroType !== "video" && (
        <div className="wb-panel__group">
          <label>Banner Image</label>
          <input ref={bannerRef} type="file" accept="image/*" hidden onChange={handleBannerUpload} />
          <button type="button" className="btn-outline btn-sm" onClick={() => bannerRef.current?.click()} disabled={uploadingBanner}>
            {uploadingBanner ? "Uploading\u2026" : sections.banner?.imageUrl ? "Change Image" : "Upload Banner"}
          </button>
          {sections.banner?.imageUrl && (
            <>
              <img src={sections.banner.imageUrl} alt="Banner" style={{ width: "100%", borderRadius: 8, maxHeight: 120, objectFit: "cover", marginTop: "0.5rem" }} />
              <button type="button" className="btn-ghost btn-sm" style={{ marginTop: "0.25rem" }} onClick={() => updateSection("banner", { imageUrl: null })}>Remove Image</button>
            </>
          )}
        </div>
      )}

      <div className="wb-panel__group">
        <label>Banner Overlay</label>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <input type="range" min="0" max="0.7" step="0.05" value={theme.bannerOverlay} onChange={(e) => debouncedUpdateTheme("bannerOverlay", parseFloat(e.target.value))} style={{ flex: 1 }} />
          <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", minWidth: 32 }}>{Math.round(theme.bannerOverlay * 100)}%</span>
        </div>
      </div>

      <div className="wb-panel__group">
        <label>Menu Style</label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
          {MENU_STYLES.map((ms) => (
            <button key={ms.id} type="button" className={`wb-palette-btn ${theme.menuStyle === ms.id ? "wb-palette-btn--active" : ""}`} onClick={() => updateTheme("menuStyle", ms.id)} style={{ flexDirection: "column", alignItems: "flex-start", padding: "0.5rem" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{ms.label}</span>
              <span style={{ fontSize: "0.6rem", color: "var(--color-text-muted)" }}>{ms.desc}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="wb-panel__group">
        <label>Navigation Links</label>
        {FIXED_NAV_LINKS.map((link, i) => (
          <div key={i} style={{ display: "flex", gap: "0.25rem", marginBottom: "0.25rem" }}>
            <input type="text" value={link} disabled style={{ flex: 1, opacity: 0.6, cursor: "not-allowed" }} />
          </div>
        ))}
      </div>
    </div>
  );
}
