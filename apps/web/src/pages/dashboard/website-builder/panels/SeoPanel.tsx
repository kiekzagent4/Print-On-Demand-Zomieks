import React, { useRef } from "react";
import type { ThemeData } from "../types";

interface SeoPanelProps {
  theme: ThemeData;
  planCode: string;
  uploadingOg: boolean;
  uploadingFavicon: boolean;
  setUploadingOg: (v: boolean) => void;
  setUploadingFavicon: (v: boolean) => void;
  updateTheme: <K extends keyof ThemeData>(key: K, value: ThemeData[K]) => void;
  handleFileUpload: (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "logoUrl" | "faviconUrl" | "ogImageUrl",
    setUploading: (v: boolean) => void,
  ) => void;
}

export function SeoPanel({
  theme,
  planCode,
  uploadingOg,
  uploadingFavicon,
  setUploadingOg,
  setUploadingFavicon,
  updateTheme,
  handleFileUpload,
}: SeoPanelProps) {
  const ogRef = useRef<HTMLInputElement>(null);
  const faviconRef = useRef<HTMLInputElement>(null);

  return (
    <div className="wb-panel">
      <h3 className="wb-panel__title">SEO &amp; Meta</h3>
      {planCode !== "pro" ? (
        <div style={{
          padding: "2rem 1.5rem",
          textAlign: "center",
          background: "linear-gradient(135deg, rgba(123,44,191,0.05), rgba(99,102,241,0.05))",
          borderRadius: "12px",
          border: "1px solid rgba(123,44,191,0.1)",
        }}>
          <div style={{ fontSize: "2rem", marginBottom: "0.75rem" }}>{"\uD83D\uDD0D"}</div>
          <h4 style={{ margin: "0 0 0.5rem", fontWeight: 700 }}>Unlock SEO Tools</h4>
          <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", marginBottom: "1rem", lineHeight: 1.5 }}>
            Upgrade to Pro to customize meta descriptions, OG images for social sharing, and favicons to boost your store's visibility.
          </p>
          <a href="/dashboard/settings" className="btn" style={{ textDecoration: "none", display: "inline-block" }}>
            Upgrade to Pro
          </a>
        </div>
      ) : (
        <>
          <div className="wb-panel__group">
            <label>Meta Description</label>
            <textarea value={theme.seoDescription} onChange={(e) => updateTheme("seoDescription", e.target.value)} placeholder="A short description of your store for search engines\u2026" rows={3} style={{ resize: "vertical" }} />
            <small style={{ color: "var(--color-text-muted)" }}>{(theme.seoDescription || "").length}/160 characters</small>
          </div>
          <div className="wb-panel__group">
            <label>OG Image (social sharing)</label>
            <input ref={ogRef} type="file" accept="image/*" hidden onChange={(e) => handleFileUpload(e, "ogImageUrl", setUploadingOg)} />
            <button type="button" className="btn-outline btn-sm" onClick={() => ogRef.current?.click()} disabled={uploadingOg}>
              {uploadingOg ? "Uploading\u2026" : theme.ogImageUrl ? "Change OG Image" : "Upload OG Image"}
            </button>
            {theme.ogImageUrl && (
              <>
                <img src={theme.ogImageUrl} alt="OG preview" style={{ width: "100%", borderRadius: 8, maxHeight: 100, objectFit: "cover", marginTop: "0.5rem" }} />
                <button type="button" className="btn-ghost btn-sm" style={{ marginTop: "0.25rem" }} onClick={() => updateTheme("ogImageUrl", null)}>Remove</button>
              </>
            )}
          </div>
          <div className="wb-panel__group">
            <label>Favicon</label>
            <input ref={faviconRef} type="file" accept="image/*" hidden onChange={(e) => handleFileUpload(e, "faviconUrl", setUploadingFavicon)} />
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
              {theme.faviconUrl && <img src={theme.faviconUrl} alt="Favicon" style={{ width: 24, height: 24, borderRadius: 4 }} />}
              <button type="button" className="btn-outline btn-sm" onClick={() => faviconRef.current?.click()} disabled={uploadingFavicon}>
                {uploadingFavicon ? "Uploading\u2026" : theme.faviconUrl ? "Change" : "Upload Favicon"}
              </button>
              {theme.faviconUrl && <button type="button" className="btn-ghost btn-sm" onClick={() => updateTheme("faviconUrl", null)}>{"\u2715"}</button>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
