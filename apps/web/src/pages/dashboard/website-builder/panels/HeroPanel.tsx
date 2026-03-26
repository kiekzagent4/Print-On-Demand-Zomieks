import React, { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { ThemeData, SectionSettings } from "../types";
import { TEMPLATES, MENU_STYLES, FIXED_NAV_LINKS } from "../constants";
import { API_BASE, authFetch } from "../../../../lib/api";

interface HeroPanelProps {
  theme: ThemeData;
  sections: SectionSettings;
  uploadingBanner: boolean;
  planCode: string;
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
  planCode,
  updateTheme,
  debouncedUpdateTheme,
  updateSection,
  setSections,
  handleBannerUpload,
}: HeroPanelProps) {
  const bannerRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const heroType = sections.banner?.heroType || "banner";
  const activeTmpl = TEMPLATES.find((t) => t.id === theme.templateId);
  const themeIsPaid = activeTmpl ? !activeTmpl.isFree : false;

  const [showProModal, setShowProModal] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoUploadError, setVideoUploadError] = useState("");

  const isPro = planCode === "pro";

  const handleHeroTypeClick = (id: string, paid: boolean) => {
    if (paid && !isPro) {
      setShowProModal(true);
      return;
    }
    updateSection("banner", { heroType: id });
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoUploadError("");

    const MAX_SIZE = 200 * 1024 * 1024; // 200MB
    if (file.size > MAX_SIZE) {
      setVideoUploadError("File too large. Maximum size is 200MB.");
      return;
    }
    if (!file.type.startsWith("video/")) {
      setVideoUploadError("Only video files are allowed.");
      return;
    }

    setUploadingVideo(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await authFetch(`${API_BASE}/seller/assets`, {
        method: "POST",
        body: fd,
      });
      if (res.ok) {
        const data = (await res.json()) as { assetUrl: string };
        updateSection("banner", { videoUrl: `${API_BASE}${data.assetUrl}` });
      } else {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setVideoUploadError(errData.error || `Upload failed (HTTP ${res.status})`);
      }
    } catch {
      setVideoUploadError("Upload failed — check your connection.");
    } finally {
      setUploadingVideo(false);
    }
  };

  // Toggle defaults
  const showHeading = sections.banner?.showHeading !== false;
  const showSubtitle = sections.banner?.showSubtitle !== false;
  const showCta = sections.banner?.showCta !== false;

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
            <input type="text" value={sections.announcement?.text || ""} onChange={(e) => setSections((prev) => ({ ...prev, announcement: { ...prev.announcement || { enabled: true, link: "" }, text: e.target.value } }))} placeholder="Enter announcement text" style={{ marginTop: "0.5rem" }} />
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
            <button key={ht.id} type="button" className={`wb-palette-btn ${heroType === ht.id ? "wb-palette-btn--active" : ""}`} onClick={() => handleHeroTypeClick(ht.id, ht.paid)} style={{ flexDirection: "column", alignItems: "flex-start", padding: "0.5rem", position: "relative" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>{ht.label}</span>
              <span style={{ fontSize: "0.6rem", color: "var(--color-text-muted)" }}>{ht.desc}</span>
              {ht.paid && <span style={{ position: "absolute", top: 4, right: 4, background: "#f59e0b", color: "#fff", fontSize: "0.5rem", fontWeight: 700, padding: "1px 4px", borderRadius: 6 }}>PRO</span>}
            </button>
          ))}
        </div>
        {(heroType === "video" || heroType === "slideshow") && !themeIsPaid && !isPro && (
          <div style={{ marginTop: "0.5rem", padding: "0.75rem", background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.3)", borderRadius: 8, fontSize: "0.8rem", color: "#92400e" }}>
            Paid theme required for {heroType} hero. Select a premium theme to use this feature.
          </div>
        )}
      </div>

      {/* Heading with toggle */}
      <div className="wb-panel__group">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <label>Heading</label>
          <label className="wb-checkbox-label" style={{ fontSize: "0.75rem", gap: "0.25rem" }}>
            <input type="checkbox" checked={showHeading} onChange={(e) => updateSection("banner", { showHeading: e.target.checked })} />
            Show
          </label>
        </div>
        {showHeading && (
          <input type="text" value={sections.banner?.heading || ""} onChange={(e) => updateSection("banner", { heading: e.target.value })} placeholder="Welcome to our store!" />
        )}
      </div>

      {/* Subtitle with toggle */}
      <div className="wb-panel__group">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <label>Subtitle</label>
          <label className="wb-checkbox-label" style={{ fontSize: "0.75rem", gap: "0.25rem" }}>
            <input type="checkbox" checked={showSubtitle} onChange={(e) => updateSection("banner", { showSubtitle: e.target.checked })} />
            Show
          </label>
        </div>
        {showSubtitle && (
          <input type="text" value={theme.heroSubtitle} onChange={(e) => updateTheme("heroSubtitle", e.target.value)} placeholder="Discover unique designs crafted with care" />
        )}
      </div>

      {/* CTA Button with toggle */}
      <div className="wb-panel__group">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <label>CTA Button Text</label>
          <label className="wb-checkbox-label" style={{ fontSize: "0.75rem", gap: "0.25rem" }}>
            <input type="checkbox" checked={showCta} onChange={(e) => updateSection("banner", { showCta: e.target.checked })} />
            Show
          </label>
        </div>
        {showCta && (
          <input type="text" value={theme.heroCtaText} onChange={(e) => updateTheme("heroCtaText", e.target.value)} placeholder="Shop Now" />
        )}
      </div>

      <div style={{ height: '1px', background: 'var(--color-border)', margin: '0.75rem 0' }} />

      {heroType === "video" && (
        <div className="wb-panel__group">
          <label>Upload Video</label>
          <input ref={videoRef} type="file" accept="video/*" hidden onChange={handleVideoUpload} />
          <button type="button" className="btn-outline btn-sm" onClick={() => videoRef.current?.click()} disabled={uploadingVideo}>
            {uploadingVideo ? "Uploading\u2026" : sections.banner?.videoUrl ? "Change Video" : "Upload Video"}
          </button>
          <small style={{ color: "var(--color-text-muted)", fontSize: "0.7rem", display: "block", marginTop: "0.25rem" }}>Max 200MB. MP4, WebM, etc. Autoplay, muted, loop.</small>
          {videoUploadError && (
            <small style={{ color: "var(--color-danger)", fontSize: "0.7rem", display: "block", marginTop: "0.25rem" }}>{videoUploadError}</small>
          )}
          {sections.banner?.videoUrl && (
            <div style={{ marginTop: "0.5rem" }}>
              <small style={{ color: "var(--color-text-muted)", fontSize: "0.7rem", wordBreak: "break-all" }}>Current: {sections.banner.videoUrl.split('/').pop()}</small>
              <button type="button" className="btn-ghost btn-sm" style={{ marginTop: "0.25rem" }} onClick={() => updateSection("banner", { videoUrl: "" })}>Remove Video</button>
            </div>
          )}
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

      {/* Upgrade to Pro modal */}
      <AnimatePresence>
        {showProModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
            }}
            onClick={() => setShowProModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#fff",
                borderRadius: 16,
                padding: "2rem",
                maxWidth: 400,
                width: "90%",
                textAlign: "center",
                boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
              }}
            >
              <div style={{ fontSize: "2.5rem", marginBottom: "0.75rem" }}>&#x1F680;</div>
              <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.25rem", fontWeight: 700 }}>Upgrade to Pro</h3>
              <p style={{ color: "#64748b", fontSize: "0.9rem", lineHeight: 1.6, marginBottom: "1.5rem" }}>
                Video backgrounds and slideshow banners are available on the Pro plan. Upgrade to unlock premium hero styles and more.
              </p>
              <a
                href="/dashboard/plans"
                style={{
                  display: "inline-block",
                  background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                  color: "#fff",
                  padding: "0.75rem 2rem",
                  borderRadius: 30,
                  fontWeight: 700,
                  fontSize: "1rem",
                  textDecoration: "none",
                  boxShadow: "0 4px 16px rgba(124,58,237,0.3)",
                  transition: "transform 0.15s",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.transform = "scale(1.05)")}
                onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
              >
                View Plans
              </a>
              <div style={{ marginTop: "1rem" }}>
                <button
                  type="button"
                  onClick={() => setShowProModal(false)}
                  style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: "0.85rem" }}
                >
                  Maybe later
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
