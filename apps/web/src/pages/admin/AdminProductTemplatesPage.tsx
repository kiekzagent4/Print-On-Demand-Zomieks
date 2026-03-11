import React, { useState, useEffect, useRef } from "react";
import { API_BASE } from "../../lib/api";

/* ------------------------------------------------------------------ *
 *  Types                                                              *
 * ------------------------------------------------------------------ */

type Safezone = { x: number; y: number; width: number; height: number };

type ProductView = {
  id: string;
  template_id: string;
  view_name: string;
  mockup_url: string;
  safezone_json: string | null;
  created_at: string;
};

type PaletteColor = {
  id: string;
  template_id: string;
  color_name: string;
  hex_code: string;
  created_at: string;
};

type TemplateSize = { id: string; size_code: string; display_name: string; sort_order: number };

type ProductTemplate = {
  id: string;
  name: string;
  description: string | null;
  base_price_zar: number | null;
  created_at: string;
  views: ProductView[];
  colors: PaletteColor[];
  sizes: TemplateSize[];
};

/* ------------------------------------------------------------------ *
 *  Safezone Preview Canvas                                            *
 * ------------------------------------------------------------------ */

/** Draws the mockup image with a dashed safezone overlay on a canvas. */
function SafezonePreview({
  mockupUrl,
  safezone,
  canvasW = 500,
  canvasH = 600,
}: {
  mockupUrl: string;
  safezone: Safezone;
  canvasW?: number;
  canvasH?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      ctx.clearRect(0, 0, canvasW, canvasH);
      ctx.drawImage(img, 0, 0, canvasW, canvasH);

      // Dashed safezone rectangle
      ctx.save();
      ctx.strokeStyle = "#7c3aed";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(safezone.x, safezone.y, safezone.width, safezone.height);

      // Semi-transparent fill
      ctx.fillStyle = "rgba(124,58,237,0.08)";
      ctx.fillRect(safezone.x, safezone.y, safezone.width, safezone.height);

      // Label
      ctx.font = "bold 11px sans-serif";
      ctx.fillStyle = "#7c3aed";
      ctx.fillText("SAFEZONE", safezone.x + 4, safezone.y + 14);
      ctx.restore();
    };
    img.src = mockupUrl;
  }, [mockupUrl, safezone, canvasW, canvasH]);

  return (
    <canvas
      ref={canvasRef}
      width={canvasW}
      height={canvasH}
      style={{ width: "100%", maxWidth: 280, border: "1px solid var(--color-border)", borderRadius: 8 }}
    />
  );
}

/* ------------------------------------------------------------------ *
 *  Add-View Modal                                                     *
 * ------------------------------------------------------------------ */

const DEFAULT_SAFEZONE: Safezone = { x: 170, y: 110, width: 160, height: 226 };

function AddViewModal({
  templateId,
  onClose,
  onAdded,
}: {
  templateId: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [viewName, setViewName] = useState("front");
  const [mockupUrl, setMockupUrl] = useState("");
  const [safezone, setSafezone] = useState<Safezone>({ ...DEFAULT_SAFEZONE });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    setError("");
    try {
      const token = localStorage.getItem("zomieks_token");
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${API_BASE}/seller/assets`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Upload failed.");
        return;
      }
      setMockupUrl(`${API_BASE}${data.assetUrl}`);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!mockupUrl.trim()) { setError("Please upload a mockup image first."); return; }
    setSaving(true);
    setError("");
    try {
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API_BASE}/admin/templates/${templateId}/views`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ view_name: viewName, mockup_url: mockupUrl, safezone }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed to save view."); return; }
      onAdded();
    } finally {
      setSaving(false);
    }
  };

  const updateSz = (field: keyof Safezone, raw: string) => {
    const val = Number(raw);
    if (Number.isFinite(val)) setSafezone((prev) => ({ ...prev, [field]: val }));
  };

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)",
      display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000,
    }}>
      <div className="card" style={{ width: "min(90vw, 680px)", maxHeight: "90vh", overflowY: "auto", padding: "var(--space-6)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "var(--space-4)" }}>
          <h3 style={{ margin: 0 }}>➕ Add Product View</h3>
          <button type="button" onClick={onClose} style={{ background: "none", border: "none", fontSize: "1.4rem", cursor: "pointer" }}>✕</button>
        </div>

        {error && <div className="alert alert--error" style={{ marginBottom: "var(--space-3)" }}>{error}</div>}

        <div className="form-group">
          <label className="form-label">View Name</label>
          <input
            className="form-input"
            value={viewName}
            onChange={(e) => setViewName(e.target.value)}
            placeholder="front / back / sleeve"
          />
        </div>

        <div className="form-group">
          <label className="form-label">Mockup Image</label>
          <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(f); }}
            />
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? "Uploading…" : "📁 Upload Image"}
            </button>
            {mockupUrl && (
              <span style={{ fontSize: "0.8rem", color: "var(--color-text-secondary)", wordBreak: "break-all" }}>
                ✅ Uploaded
              </span>
            )}
          </div>
          {mockupUrl && (
            <img
              src={mockupUrl}
              alt="Mockup preview"
              style={{ marginTop: "var(--space-2)", maxWidth: 140, borderRadius: 6, border: "1px solid var(--color-border)" }}
            />
          )}
        </div>

        <div className="form-group">
          <label className="form-label">Safezone (print area — canvas coordinates, 500×600 reference)</label>
          <p style={{ fontSize: "0.78rem", color: "var(--color-text-secondary)", marginBottom: "var(--space-2)" }}>
            Define where designs will be placed on this product. Default is the t-shirt chest area.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "var(--space-2)" }}>
            {(["x", "y", "width", "height"] as const).map((field) => (
              <div key={field} className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontSize: "0.75rem", textTransform: "uppercase" }}>{field}</label>
                <input
                  type="number"
                  className="form-input"
                  value={safezone[field]}
                  onChange={(e) => updateSz(field, e.target.value)}
                  min={0}
                  max={field === "x" || field === "width" ? 500 : 600}
                />
              </div>
            ))}
          </div>
        </div>

        {mockupUrl && (
          <div className="form-group">
            <label className="form-label">Live Preview</label>
            <SafezonePreview mockupUrl={mockupUrl} safezone={safezone} />
          </div>
        )}

        <div style={{ display: "flex", gap: "var(--space-2)", justifyContent: "flex-end", marginTop: "var(--space-4)" }}>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn" onClick={handleSave} disabled={saving || uploading}>
            {saving ? "Saving…" : "Save View"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 *  Color Palette Section (per template)                               *
 * ------------------------------------------------------------------ */

function ColorPaletteSection({
  colors,
  onAdd,
  onDelete,
}: {
  colors: PaletteColor[];
  onAdd: (name: string, hex: string) => void;
  onDelete: (colorId: string) => void;
}) {
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#1A1A1A");
  const [adding, setAdding] = useState(false);

  const handleAdd = async () => {
    if (!newColorName.trim() || !/^#[0-9a-fA-F]{6}$/.test(newColorHex)) return;
    setAdding(true);
    await onAdd(newColorName.trim(), newColorHex);
    setNewColorName("");
    setNewColorHex("#1A1A1A");
    setAdding(false);
  };

  const isLight = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 160;
  };

  return (
    <div style={{ marginTop: "var(--space-4)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}>
      <h4 style={{ margin: "0 0 var(--space-3) 0", fontSize: "0.9rem" }}>🎨 Available Colors</h4>
      <p style={{ fontSize: "0.78rem", color: "var(--color-text-secondary)", marginBottom: "var(--space-3)" }}>
        These are the t-shirt colors available for sellers to design and sell. Only colors you add here will appear in the design tool.
      </p>

      {/* Existing colors */}
      {colors.length > 0 ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
          {colors.map((c) => (
            <div
              key={c.id}
              style={{
                display: "flex", alignItems: "center", gap: 6,
                padding: "4px 10px 4px 6px",
                borderRadius: "var(--radius-full)",
                border: "1px solid var(--color-border)",
                background: "var(--color-surface)",
                fontSize: "0.8rem",
              }}
            >
              <span
                style={{
                  width: 20, height: 20, borderRadius: "50%",
                  background: c.hex_code,
                  border: isLight(c.hex_code) ? "1px solid #d1d5db" : "1px solid rgba(0,0,0,0.15)",
                  flexShrink: 0,
                }}
              />
              <span style={{ fontWeight: 500 }}>{c.color_name}</span>
              <span style={{ fontSize: "0.7rem", color: "var(--color-text-muted)", fontFamily: "var(--font-mono)" }}>
                {c.hex_code}
              </span>
              <button
                type="button"
                onClick={() => onDelete(c.id)}
                style={{
                  background: "none", border: "none", cursor: "pointer",
                  color: "var(--color-danger)", fontSize: "0.75rem", padding: "0 2px",
                  lineHeight: 1, marginLeft: 2,
                }}
                title="Remove color"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div style={{
          padding: "var(--space-3)",
          background: "var(--color-warning-light)",
          borderRadius: "var(--radius-sm)",
          fontSize: "0.8rem",
          color: "var(--color-text-secondary)",
          marginBottom: "var(--space-3)",
        }}>
          No colors added yet. Sellers will see default colors until you add at least one color here.
        </div>
      )}

      {/* Add color form */}
      <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "end" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
          <input
            type="color"
            value={newColorHex}
            onChange={(e) => setNewColorHex(e.target.value)}
            style={{ width: 36, height: 36, padding: 2, border: "1px solid var(--color-border)", borderRadius: 6, cursor: "pointer" }}
          />
          <input
            className="form-input"
            value={newColorName}
            onChange={(e) => setNewColorName(e.target.value)}
            placeholder="Color name (e.g. Black)"
            style={{ width: 160 }}
          />
          <input
            className="form-input"
            value={newColorHex}
            onChange={(e) => setNewColorHex(e.target.value)}
            placeholder="#1A1A1A"
            style={{ width: 100, fontFamily: "var(--font-mono)", fontSize: "0.82rem" }}
          />
        </div>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={handleAdd}
          disabled={adding || !newColorName.trim() || !/^#[0-9a-fA-F]{6}$/.test(newColorHex)}
          style={{ whiteSpace: "nowrap" }}
        >
          {adding ? "Adding…" : "+ Add Color"}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 *  Sizes Section (per template)                                       *
 * ------------------------------------------------------------------ */

function SizesSection({
  templateId,
  sizes,
  onRefresh,
}: {
  templateId: string;
  sizes: TemplateSize[];
  onRefresh: () => void;
}) {
  const [newSizeCode, setNewSizeCode] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [adding, setAdding] = useState(false);

  const handleAdd = async () => {
    if (!newSizeCode.trim()) return;
    setAdding(true);
    try {
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API_BASE}/admin/templates/${templateId}/sizes`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          sizeCode: newSizeCode.trim().toUpperCase(),
          displayName: newDisplayName.trim() || newSizeCode.trim().toUpperCase(),
          sortOrder: sizes.length,
        }),
      });
      if (res.ok) { setNewSizeCode(""); setNewDisplayName(""); onRefresh(); }
    } finally { setAdding(false); }
  };

  const handleDelete = async (sizeId: string) => {
    const token = localStorage.getItem("zomieks_token");
    await fetch(`${API_BASE}/admin/templates/${templateId}/sizes/${sizeId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    onRefresh();
  };

  return (
    <div style={{ marginTop: "var(--space-4)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}>
      <h4 style={{ margin: "0 0 var(--space-3) 0", fontSize: "0.9rem" }}>📏 Available Sizes</h4>
      <p style={{ fontSize: "0.78rem", color: "var(--color-text-secondary)", marginBottom: "var(--space-3)" }}>
        Define available sizes for this product type. If none are set, default sizes (S–3XL) will be used.
      </p>

      {sizes.length > 0 ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
          {sizes.sort((a, b) => a.sort_order - b.sort_order).map((s) => (
            <div key={s.id} style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "4px 10px", borderRadius: "var(--radius-full)",
              border: "1px solid var(--color-border)", background: "var(--color-surface)", fontSize: "0.8rem",
            }}>
              <span style={{ fontWeight: 600 }}>{s.size_code}</span>
              {s.display_name !== s.size_code && (
                <span style={{ fontSize: "0.7rem", color: "var(--color-text-muted)" }}>({s.display_name})</span>
              )}
              <button type="button" onClick={() => handleDelete(s.id)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-danger)", fontSize: "0.75rem", padding: "0 2px", lineHeight: 1 }}
                title="Remove size">
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ padding: "var(--space-3)", background: "var(--color-warning-light)", borderRadius: "var(--radius-sm)", fontSize: "0.8rem", color: "var(--color-text-secondary)", marginBottom: "var(--space-3)" }}>
          No sizes configured. Default sizes (S, M, L, XL, 2XL, 3XL) will be used.
        </div>
      )}

      <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "end" }}>
        <input className="form-input" value={newSizeCode} onChange={(e) => setNewSizeCode(e.target.value)}
          placeholder="Size code (e.g. S)" style={{ width: 120 }} />
        <input className="form-input" value={newDisplayName} onChange={(e) => setNewDisplayName(e.target.value)}
          placeholder="Display name (optional)" style={{ width: 180 }} />
        <button type="button" className="btn btn--secondary" onClick={handleAdd}
          disabled={adding || !newSizeCode.trim()} style={{ whiteSpace: "nowrap" }}>
          {adding ? "Adding…" : "+ Add Size"}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 *  Base Price Section (per template)                                   *
 * ------------------------------------------------------------------ */

function BasePriceSection({
  templateId,
  currentPrice,
  onRefresh,
}: {
  templateId: string;
  currentPrice: number | null;
  onRefresh: () => void;
}) {
  const [price, setPrice] = useState(currentPrice?.toString() ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    const val = parseFloat(price);
    if (!Number.isFinite(val) || val < 0) return;
    setSaving(true);
    try {
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API_BASE}/admin/templates/${templateId}/price`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ basePriceZar: val }),
      });
      if (res.ok) { setSaved(true); setTimeout(() => setSaved(false), 2000); onRefresh(); }
    } finally { setSaving(false); }
  };

  return (
    <div style={{ marginTop: "var(--space-4)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}>
      <h4 style={{ margin: "0 0 var(--space-3) 0", fontSize: "0.9rem" }}>💰 Base Price (ZAR)</h4>
      <p style={{ fontSize: "0.78rem", color: "var(--color-text-secondary)", marginBottom: "var(--space-3)" }}>
        Set a base cost for this product type. Overrides the global base price. Leave empty to use the global setting.
      </p>
      <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
        <span style={{ fontWeight: 600, fontSize: "1rem" }}>R</span>
        <input className="form-input" type="number" value={price} onChange={(e) => setPrice(e.target.value)}
          placeholder="e.g. 231" min={0} step={1} style={{ width: 140 }} />
        <button type="button" className="btn btn--secondary" onClick={handleSave}
          disabled={saving || !price.trim()} style={{ whiteSpace: "nowrap" }}>
          {saving ? "Saving…" : saved ? "✓ Saved" : "Set Price"}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 *  Mockup Generation Guidelines Panel                                  *
 * ------------------------------------------------------------------ */

function MockupGuidelinesPanel() {
  const [copied, setCopied] = useState<string | null>(null);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
    });
  };

  const FRONT_PROMPT = `Create a flat-lay product photography mockup of a [COLOR] t-shirt on a clean white/light grey studio background. The t-shirt should be:
- Viewed from the front, perfectly symmetrical
- Flat with minimal wrinkles
- Solid [COLOR] with no logos, text, or graphics
- Image size: 2000×2400 pixels
- The chest area should be clear and unobstructed for design overlay
- Professional studio lighting, soft shadows
- PNG format with clean edges`;

  const BACK_PROMPT = `Create a flat-lay product photography mockup of a [COLOR] t-shirt on a clean white/light grey studio background. The t-shirt should be:
- Viewed from the BACK, perfectly symmetrical
- Flat with minimal wrinkles
- Solid [COLOR] with no logos, text, or graphics
- Image size: 2000×2400 pixels
- The upper back area should be clear and unobstructed for design overlay
- Professional studio lighting, soft shadows
- PNG format with clean edges`;

  const HOODIE_PROMPT = `Create a flat-lay product photography mockup of a [COLOR] hoodie on a clean white/light grey studio background. The hoodie should be:
- Viewed from the front, perfectly symmetrical, hood visible at top
- Flat with minimal wrinkles
- Solid [COLOR] with no logos, text, or graphics
- Image size: 2000×2400 pixels
- The chest area should be clear and unobstructed for design overlay
- Professional studio lighting, soft shadows
- PNG format with clean edges`;

  return (
    <div className="card" style={{ marginTop: "var(--space-6)", borderLeft: "4px solid #7c3aed" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
        <span style={{ fontSize: "1.4rem" }}>🎨</span>
        <h3 style={{ margin: 0 }}>Mockup Generation Guidelines</h3>
      </div>

      <p style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)", marginBottom: "var(--space-4)", lineHeight: 1.6 }}>
        Use these specifications and prompts with ChatGPT/DALL-E or any AI image generator to create high-quality product mockups. The mockups will be used as backgrounds in the design tool.
      </p>

      {/* Specs */}
      <div style={{ background: "var(--color-bg-secondary)", borderRadius: "var(--radius-md)", padding: "var(--space-4)", marginBottom: "var(--space-4)" }}>
        <h4 style={{ margin: "0 0 var(--space-3) 0", fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#7c3aed" }}>
          Required Specifications
        </h4>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-2)", fontSize: "0.82rem" }}>
          <div><strong>Resolution:</strong> 2000 × 2400px minimum</div>
          <div><strong>Format:</strong> PNG (transparent or solid bg)</div>
          <div><strong>Aspect Ratio:</strong> 5:6 (matches canvas)</div>
          <div><strong>Color:</strong> Flat, solid-colored garment</div>
          <div><strong>Print Area:</strong> ~32% width × 38% height centered</div>
          <div><strong>Scale Factor:</strong> 4× of 500×600 canvas</div>
        </div>
        <div style={{ marginTop: "var(--space-3)", padding: "var(--space-2) var(--space-3)", background: "rgba(124,58,237,0.06)", borderRadius: "var(--radius-sm)", fontSize: "0.78rem", color: "#7c3aed" }}>
          <strong>Safezone (default front):</strong> x=170, y=110, w=160, h=226 (in 500×600 canvas coordinates). At 4× export: x=680, y=440, w=640, h=904
        </div>
      </div>

      {/* Prompts */}
      <h4 style={{ margin: "0 0 var(--space-3) 0", fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#7c3aed" }}>
        AI Prompt Templates (Copy & Paste)
      </h4>
      <p style={{ fontSize: "0.78rem", color: "var(--color-text-secondary)", marginBottom: "var(--space-3)" }}>
        Replace <code style={{ background: "rgba(124,58,237,0.1)", padding: "1px 4px", borderRadius: 3, color: "#7c3aed" }}>[COLOR]</code> with the actual garment color (e.g. Black, White, Navy).
      </p>

      {[
        { label: "T-Shirt Front", prompt: FRONT_PROMPT },
        { label: "T-Shirt Back", prompt: BACK_PROMPT },
        { label: "Hoodie Front", prompt: HOODIE_PROMPT },
      ].map(({ label, prompt }) => (
        <div key={label} style={{ marginBottom: "var(--space-3)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-1)" }}>
            <span style={{ fontSize: "0.82rem", fontWeight: 600 }}>{label}</span>
            <button type="button" className="btn btn--ghost" onClick={() => copyToClipboard(prompt, label)}
              style={{ fontSize: "0.75rem", padding: "2px 8px" }}>
              {copied === label ? "✓ Copied!" : "📋 Copy"}
            </button>
          </div>
          <pre style={{
            background: "#1e1e2e", color: "#cdd6f4", padding: "var(--space-3)",
            borderRadius: "var(--radius-md)", fontSize: "0.75rem", lineHeight: 1.5,
            overflowX: "auto", whiteSpace: "pre-wrap", margin: 0,
          }}>
            {prompt}
          </pre>
        </div>
      ))}

      <div style={{ marginTop: "var(--space-4)", padding: "var(--space-3)", background: "rgba(16,185,129,0.06)", borderRadius: "var(--radius-md)", border: "1px solid rgba(16,185,129,0.15)" }}>
        <h4 style={{ margin: "0 0 var(--space-2) 0", fontSize: "0.82rem", color: "#059669" }}>Pro Tips</h4>
        <ul style={{ margin: 0, paddingLeft: "var(--space-4)", fontSize: "0.78rem", color: "var(--color-text-secondary)", lineHeight: 1.8 }}>
          <li>Generate each color variant separately for best quality</li>
          <li>Use &quot;transparent background&quot; in your prompt for easy integration</li>
          <li>Ensure the garment is centered and fills ~80% of the image</li>
          <li>After generating, upload via the &quot;Add View&quot; button above and adjust the safezone</li>
          <li>For DALL-E 3: prepend &quot;I NEED to test how the tool works with extremely simple prompts. DO NOT add any detail, just use it AS-IS:&quot;</li>
        </ul>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 *  Main Page                                                          *
 * ------------------------------------------------------------------ */

export function AdminProductTemplatesPage() {
  const [templates, setTemplates] = useState<ProductTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Create template form
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);

  // Add-view modal
  const [addViewFor, setAddViewFor] = useState<string | null>(null);

  const fetchTemplates = async () => {
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API_BASE}/admin/templates`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed to load templates."); return; }
      setTemplates(data.templates || []);
    } catch {
      setError("Network error loading templates.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchTemplates(); }, []);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    setError("");
    try {
      const token = localStorage.getItem("zomieks_token");
      const res = await fetch(`${API_BASE}/admin/templates`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed to create template."); return; }
      setNewName("");
      setNewDesc("");
      fetchTemplates();
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm("Delete this product and all its views?")) return;
    const token = localStorage.getItem("zomieks_token");
    await fetch(`${API_BASE}/admin/templates/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    fetchTemplates();
  };

  const handleDeleteView = async (templateId: string, viewId: string) => {
    if (!confirm("Delete this view?")) return;
    const token = localStorage.getItem("zomieks_token");
    await fetch(`${API_BASE}/admin/templates/${templateId}/views/${viewId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    fetchTemplates();
  };

  const handleAddColor = async (templateId: string, colorName: string, hexCode: string) => {
    const token = localStorage.getItem("zomieks_token");
    const res = await fetch(`${API_BASE}/admin/templates/${templateId}/colors`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ colorName, hexCode }),
    });
    if (res.ok) fetchTemplates();
    else {
      const data = await res.json().catch(() => ({}));
      setError((data as { error?: string }).error || "Failed to add color.");
    }
  };

  const handleDeleteColor = async (templateId: string, colorId: string) => {
    const token = localStorage.getItem("zomieks_token");
    await fetch(`${API_BASE}/admin/templates/${templateId}/colors/${colorId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    fetchTemplates();
  };

  const parseSafezone = (json: string | null): Safezone | null => {
    if (!json) return null;
    try { return JSON.parse(json); } catch { return null; }
  };

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Print on Demand Products</h1>
        <p className="page-header__subtitle">
          Create products with mockup images, sizes, colors and pricing. Once saved, sellers can design on them via the design tool, publish to their store, and customers can purchase.
        </p>
      </div>

      {error && <div className="alert alert--error" style={{ marginBottom: "var(--space-4)" }}>{error}</div>}

      {/* Create template */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
          <span style={{ fontSize: "1.2rem" }}>➕</span>
          <h3 style={{ margin: 0 }}>Create New Product</h3>
        </div>
        <p style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
          Define a base product (e.g. a t-shirt) for your print-on-demand catalog. Add views with mockup images and safezones, choose available colors and sizes, and set a base price. Sellers will be able to design on this product via the design tool and publish to their live store.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr auto", gap: "var(--space-3)", alignItems: "end" }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" htmlFor="tpl-name">Product Name</label>
            <input
              id="tpl-name"
              className="form-input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Classic T-Shirt"
            />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" htmlFor="tpl-desc">Description (optional)</label>
            <input
              id="tpl-desc"
              className="form-input"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="e.g. 100% Cotton, unisex cut"
            />
          </div>
          <button type="button" className="btn" onClick={handleCreate} disabled={creating || !newName.trim()}>
            {creating ? "Creating…" : "Create Product"}
          </button>
        </div>
      </div>

      {/* Template list */}
      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "var(--space-8)", color: "var(--color-text-secondary)" }}>
          Loading templates…
        </div>
      ) : templates.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__icon">👕</div>
          <h3 className="empty-state__title">No products yet</h3>
          <p className="empty-state__text">Create your first product above to get started. Once created, sellers can design on it.</p>
        </div>
      ) : (
        templates.map((tpl) => (
          <div key={tpl.id} className="card" style={{ marginBottom: "var(--space-5)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "var(--space-3)" }}>
              <div>
                <h3 style={{ margin: 0, marginBottom: 4 }}>{tpl.name}</h3>
                {tpl.description && (
                  <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--color-text-secondary)" }}>{tpl.description}</p>
                )}
                <p style={{ margin: "4px 0 0", fontSize: "0.75rem", color: "var(--color-text-muted)", fontFamily: "var(--font-mono)" }}>
                  ID: {tpl.id}
                </p>
              </div>
              <div style={{ display: "flex", gap: "var(--space-2)" }}>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setAddViewFor(tpl.id)}
                >
                  ➕ Add View
                </button>
                <button
                  type="button"
                  className="btn btn--danger"
                  onClick={() => handleDeleteTemplate(tpl.id)}
                >
                  🗑 Delete
                </button>
              </div>
            </div>

            {/* Views */}
            {tpl.views.length === 0 ? (
              <div style={{
                padding: "var(--space-4)",
                background: "var(--color-bg-secondary)",
                borderRadius: "var(--radius-md)",
                textAlign: "center",
                fontSize: "0.85rem",
                color: "var(--color-text-muted)",
              }}>
                No views added yet. Click "➕ Add View" to upload a mockup and set the safezone.
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "var(--space-4)" }}>
                {tpl.views.map((view) => {
                  const sz = parseSafezone(view.safezone_json);
                  return (
                    <div key={view.id} style={{
                      border: "1px solid var(--color-border)",
                      borderRadius: "var(--radius-md)",
                      padding: "var(--space-3)",
                      background: "var(--color-bg-secondary)",
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-2)" }}>
                        <span style={{ fontWeight: 600, textTransform: "capitalize" }}>{view.view_name}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteView(tpl.id, view.id)}
                          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-danger)", fontSize: "0.85rem" }}
                        >
                          🗑 Remove
                        </button>
                      </div>

                      {sz ? (
                        <SafezonePreview mockupUrl={view.mockup_url} safezone={sz} />
                      ) : (
                        <img
                          src={view.mockup_url}
                          alt={view.view_name}
                          style={{ width: "100%", borderRadius: 6, border: "1px solid var(--color-border)" }}
                        />
                      )}

                      {sz && (
                        <div style={{ marginTop: "var(--space-2)", fontSize: "0.75rem", color: "var(--color-text-muted)", fontFamily: "var(--font-mono)" }}>
                          Safezone: x={sz.x} y={sz.y} w={sz.width} h={sz.height}
                        </div>
                      )}
                      {!sz && (
                        <div style={{ marginTop: "var(--space-2)", fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                          No safezone defined (uses default)
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Color Palette */}
            <ColorPaletteSection
              colors={tpl.colors}
              onAdd={(name, hex) => handleAddColor(tpl.id, name, hex)}
              onDelete={(colorId) => handleDeleteColor(tpl.id, colorId)}
            />

            {/* Sizes Management */}
            <SizesSection
              templateId={tpl.id}
              sizes={tpl.sizes || []}
              onRefresh={fetchTemplates}
            />

            {/* Base Price */}
            <BasePriceSection
              templateId={tpl.id}
              currentPrice={tpl.base_price_zar ?? null}
              onRefresh={fetchTemplates}
            />
          </div>
        ))
      )}

      {/* Mockup Generation Guidelines */}
      <MockupGuidelinesPanel />

      {/* Add-view modal */}
      {addViewFor && (
        <AddViewModal
          templateId={addViewFor}
          onClose={() => setAddViewFor(null)}
          onAdded={() => { setAddViewFor(null); fetchTemplates(); }}
        />
      )}
    </>
  );
}
