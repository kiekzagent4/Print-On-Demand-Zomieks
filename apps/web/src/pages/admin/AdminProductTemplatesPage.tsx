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

type ProductTemplate = {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  views: ProductView[];
  colors: PaletteColor[];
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
    if (!confirm("Delete this product template and all its views?")) return;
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
        <h1 className="page-header__title">Product Templates</h1>
        <p className="page-header__subtitle">
          Create product templates with mockup images and define print safezones for the design tool.
        </p>
      </div>

      {error && <div className="alert alert--error" style={{ marginBottom: "var(--space-4)" }}>{error}</div>}

      {/* Create template */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
          <span style={{ fontSize: "1.2rem" }}>➕</span>
          <h3 style={{ margin: 0 }}>Create New Product Template</h3>
        </div>
        <p style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
          A product template defines the base product (e.g. a t-shirt) that sellers and buyers can add their designs to.
          After creating a template, add views (front, back, etc.) with mockup images and safezones.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr auto", gap: "var(--space-3)", alignItems: "end" }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" htmlFor="tpl-name">Template Name</label>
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
            {creating ? "Creating…" : "Create Template"}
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
          <h3 className="empty-state__title">No product templates yet</h3>
          <p className="empty-state__text">Create your first template above to get started.</p>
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
          </div>
        ))
      )}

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
