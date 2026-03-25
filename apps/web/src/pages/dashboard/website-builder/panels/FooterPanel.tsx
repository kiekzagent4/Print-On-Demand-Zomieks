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

      <div style={{ height: "1px", background: "var(--color-border)", margin: "0.75rem 0" }} />

      {/* Newsletter toggle */}
      <div className="wb-panel__group">
        <label className="wb-checkbox-label">
          <input type="checkbox" checked={sections.footer?.newsletterEnabled || false} onChange={(e) => updateSection("footer", { newsletterEnabled: e.target.checked })} />
          Newsletter Signup
        </label>
        <small style={{ color: "var(--color-text-muted)" }}>Show email subscription form in footer</small>
      </div>

      <div style={{ height: "1px", background: "var(--color-border)", margin: "0.75rem 0" }} />

      {/* Social Media Links */}
      <div className="wb-panel__group">
        <label style={{ fontWeight: 600, marginBottom: "0.5rem", display: "block" }}>Social Media Links</label>
        {(["instagram", "tiktok", "twitter", "facebook"] as const).map((platform) => (
          <div key={platform} style={{ marginBottom: "0.35rem" }}>
            <input
              type="url"
              value={sections.footer.socialMediaLinks?.[platform] || ""}
              onChange={(e) => updateSection("footer", { socialMediaLinks: { ...(sections.footer.socialMediaLinks || {}), [platform]: e.target.value } })}
              placeholder={`${platform.charAt(0).toUpperCase() + platform.slice(1)} URL`}
              style={{ width: "100%" }}
            />
          </div>
        ))}
      </div>

      <div style={{ height: "1px", background: "var(--color-border)", margin: "0.75rem 0" }} />

      {/* Custom Footer Columns */}
      <div className="wb-panel__group">
        <label style={{ fontWeight: 600, marginBottom: "0.5rem", display: "block" }}>Custom Footer Columns</label>
        {(sections.footer.footerColumns || []).map((col, ci) => (
          <div key={ci} style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: "0.5rem", marginBottom: "0.5rem" }}>
            <div style={{ display: "flex", gap: "0.25rem", alignItems: "center", marginBottom: "0.35rem" }}>
              <input type="text" value={col.title} onChange={(e) => {
                const cols = [...(sections.footer.footerColumns || [])];
                cols[ci] = { ...cols[ci], title: e.target.value };
                updateSection("footer", { footerColumns: cols });
              }} placeholder="Column title" style={{ flex: 1, fontWeight: 600 }} />
              <button type="button" className="btn-ghost btn-sm" onClick={() => {
                const cols = (sections.footer.footerColumns || []).filter((_, i) => i !== ci);
                updateSection("footer", { footerColumns: cols });
              }} style={{ fontSize: "0.8rem", padding: "2px 6px" }}>{"\u2715"}</button>
            </div>
            {(col.links || []).map((link, li) => (
              <div key={li} style={{ display: "flex", gap: "0.25rem", marginBottom: "0.2rem" }}>
                <input type="text" value={link.label} onChange={(e) => {
                  const cols = [...(sections.footer.footerColumns || [])];
                  const links = [...(cols[ci].links || [])];
                  links[li] = { ...links[li], label: e.target.value };
                  cols[ci] = { ...cols[ci], links };
                  updateSection("footer", { footerColumns: cols });
                }} placeholder="Label" style={{ flex: 1, fontSize: "0.8rem" }} />
                <input type="text" value={link.url} onChange={(e) => {
                  const cols = [...(sections.footer.footerColumns || [])];
                  const links = [...(cols[ci].links || [])];
                  links[li] = { ...links[li], url: e.target.value };
                  cols[ci] = { ...cols[ci], links };
                  updateSection("footer", { footerColumns: cols });
                }} placeholder="URL" style={{ flex: 1, fontSize: "0.8rem" }} />
                <button type="button" className="btn-ghost btn-sm" onClick={() => {
                  const cols = [...(sections.footer.footerColumns || [])];
                  cols[ci] = { ...cols[ci], links: (cols[ci].links || []).filter((_, i) => i !== li) };
                  updateSection("footer", { footerColumns: cols });
                }} style={{ fontSize: "0.7rem", padding: "2px 4px" }}>{"\u2715"}</button>
              </div>
            ))}
            <button type="button" className="btn-ghost btn-sm" onClick={() => {
              const cols = [...(sections.footer.footerColumns || [])];
              cols[ci] = { ...cols[ci], links: [...(cols[ci].links || []), { label: "", url: "" }] };
              updateSection("footer", { footerColumns: cols });
            }} style={{ fontSize: "0.75rem" }}>+ Add Link</button>
          </div>
        ))}
        <button type="button" className="btn-outline btn-sm" onClick={() => {
          const cols = [...(sections.footer.footerColumns || []), { title: "Links", links: [{ label: "", url: "" }] }];
          updateSection("footer", { footerColumns: cols });
        }}>+ Add Column</button>
      </div>
    </div>
  );
}
