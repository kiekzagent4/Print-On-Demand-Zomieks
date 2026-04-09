import React, { useState, useEffect, useRef, useCallback } from "react";
import { API_BASE, authFetch } from "../../lib/api";
import { BundleManager } from "../../components/admin/BundleManager";
import { ProductCreationWizard } from "../../components/admin/ProductCreationWizard";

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

type TemplateMockup = {
  id: string;
  template_id: string;
  view_name: string;
  color_id: string;
  mockup_url: string;
  created_at: string;
};

type ProductTemplate = {
  id: string;
  name: string;
  description: string | null;
  base_price_zar: number | null;
  created_at: string;
  views: ProductView[];
  colors: PaletteColor[];
  sizes: TemplateSize[];
  mockups: TemplateMockup[];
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
    // Only set crossOrigin for external URLs — same-origin proxy requests don't need it
    if (mockupUrl.startsWith("http") && !mockupUrl.includes(window.location.host)) {
      img.crossOrigin = "anonymous";
    }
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
    img.onerror = () => {
      ctx.clearRect(0, 0, canvasW, canvasH);
      ctx.fillStyle = "#f3f4f6";
      ctx.fillRect(0, 0, canvasW, canvasH);
      ctx.font = "bold 13px sans-serif";
      ctx.fillStyle = "#9ca3af";
      ctx.textAlign = "center";
      ctx.fillText("Image not found", canvasW / 2, canvasH / 2 - 8);
      ctx.fillText("Click 🔄 to re-upload", canvasW / 2, canvasH / 2 + 12);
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
 *  Add-View Modal with Draggable Safezone                             *
 * ------------------------------------------------------------------ */

const DEFAULT_SAFEZONE: Safezone = { x: 170, y: 110, width: 160, height: 226 };

/** Interactive canvas where you can drag + resize the safezone rectangle. */
function DraggableSafezoneCanvas({
  mockupUrl,
  safezone,
  onChange,
  canvasW = 500,
  canvasH = 600,
}: {
  mockupUrl: string;
  safezone: Safezone;
  onChange: (sz: Safezone) => void;
  canvasW?: number;
  canvasH?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    type: "move" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "e" | "w";
    startX: number;
    startY: number;
    startSz: Safezone;
  } | null>(null);

  // Display size — the canvas is rendered at a smaller CSS size
  const displayW = 400;
  const displayH = (displayW / canvasW) * canvasH;
  const scaleX = canvasW / displayW;
  const scaleY = canvasH / displayH;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvasW, canvasH);
    if (imgRef.current) {
      ctx.drawImage(imgRef.current, 0, 0, canvasW, canvasH);
    }

    // Dim area outside safezone
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.clearRect(safezone.x, safezone.y, safezone.width, safezone.height);
    ctx.restore();

    // Re-draw the mockup inside safezone (so it's bright)
    if (imgRef.current) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(safezone.x, safezone.y, safezone.width, safezone.height);
      ctx.clip();
      ctx.drawImage(imgRef.current, 0, 0, canvasW, canvasH);
      ctx.restore();
    }

    // Dashed safezone border
    ctx.save();
    ctx.strokeStyle = "#7c3aed";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(safezone.x, safezone.y, safezone.width, safezone.height);

    // Corner handles
    ctx.setLineDash([]);
    ctx.fillStyle = "#7c3aed";
    const hs = 7;
    const corners = [
      [safezone.x, safezone.y],
      [safezone.x + safezone.width, safezone.y],
      [safezone.x, safezone.y + safezone.height],
      [safezone.x + safezone.width, safezone.y + safezone.height],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
    }

    // Edge mid-handles
    ctx.fillStyle = "rgba(124,58,237,0.7)";
    const midH = 5;
    const midPoints = [
      [safezone.x + safezone.width / 2, safezone.y], // N
      [safezone.x + safezone.width / 2, safezone.y + safezone.height], // S
      [safezone.x, safezone.y + safezone.height / 2], // W
      [safezone.x + safezone.width, safezone.y + safezone.height / 2], // E
    ];
    for (const [mx, my] of midPoints) {
      ctx.fillRect(mx - midH / 2, my - midH / 2, midH, midH);
    }

    // Label
    ctx.font = "bold 12px sans-serif";
    ctx.fillStyle = "#7c3aed";
    ctx.textAlign = "center";
    ctx.fillText("PRINT AREA", safezone.x + safezone.width / 2, safezone.y - 8);
    ctx.font = "10px sans-serif";
    ctx.fillStyle = "rgba(124,58,237,0.7)";
    ctx.fillText(
      `${Math.round(safezone.width)}×${Math.round(safezone.height)}`,
      safezone.x + safezone.width / 2,
      safezone.y + safezone.height + 16,
    );
    ctx.restore();
  }, [safezone, canvasW, canvasH]);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => { imgRef.current = img; draw(); };
    img.src = mockupUrl;
  }, [mockupUrl, draw]);

  useEffect(() => { draw(); }, [draw]);

  const getHitType = (cx: number, cy: number): typeof dragRef.current extends null ? never : NonNullable<typeof dragRef.current>["type"] | null => {
    const margin = 12;
    const { x, y, width, height } = safezone;
    const r = x + width; const b = y + height;
    // Corners
    if (Math.abs(cx - x) < margin && Math.abs(cy - y) < margin) return "nw";
    if (Math.abs(cx - r) < margin && Math.abs(cy - y) < margin) return "ne";
    if (Math.abs(cx - x) < margin && Math.abs(cy - b) < margin) return "sw";
    if (Math.abs(cx - r) < margin && Math.abs(cy - b) < margin) return "se";
    // Edges
    if (Math.abs(cy - y) < margin && cx > x && cx < r) return "n";
    if (Math.abs(cy - b) < margin && cx > x && cx < r) return "s";
    if (Math.abs(cx - x) < margin && cy > y && cy < b) return "w";
    if (Math.abs(cx - r) < margin && cy > y && cy < b) return "e";
    // Inside = move
    if (cx >= x && cx <= r && cy >= y && cy <= b) return "move";
    return null;
  };

  const toCanvas = (e: React.MouseEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const { x, y } = toCanvas(e);
    const hitType = getHitType(x, y);
    if (!hitType) return;
    dragRef.current = { type: hitType, startX: x, startY: y, startSz: { ...safezone } };
    e.preventDefault();
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragRef.current) {
      // Update cursor
      const { x, y } = toCanvas(e);
      const hit = getHitType(x, y);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const cursorMap: Record<string, string> = {
        move: "move", nw: "nw-resize", ne: "ne-resize", sw: "sw-resize", se: "se-resize",
        n: "n-resize", s: "s-resize", e: "e-resize", w: "w-resize",
      };
      canvas.style.cursor = hit ? cursorMap[hit] : "default";
      return;
    }

    const { x, y } = toCanvas(e);
    const d = dragRef.current;
    const dx = x - d.startX;
    const dy = y - d.startY;
    const s = d.startSz;
    const minSize = 30;

    let newSz = { ...safezone };
    switch (d.type) {
      case "move":
        newSz = {
          ...s,
          x: Math.max(0, Math.min(canvasW - s.width, s.x + dx)),
          y: Math.max(0, Math.min(canvasH - s.height, s.y + dy)),
        };
        break;
      case "se":
        newSz = { ...s, width: Math.max(minSize, s.width + dx), height: Math.max(minSize, s.height + dy) };
        break;
      case "nw":
        newSz = { x: s.x + dx, y: s.y + dy, width: Math.max(minSize, s.width - dx), height: Math.max(minSize, s.height - dy) };
        break;
      case "ne":
        newSz = { ...s, y: s.y + dy, width: Math.max(minSize, s.width + dx), height: Math.max(minSize, s.height - dy) };
        break;
      case "sw":
        newSz = { ...s, x: s.x + dx, width: Math.max(minSize, s.width - dx), height: Math.max(minSize, s.height + dy) };
        break;
      case "n":
        newSz = { ...s, y: s.y + dy, height: Math.max(minSize, s.height - dy) };
        break;
      case "s":
        newSz = { ...s, height: Math.max(minSize, s.height + dy) };
        break;
      case "w":
        newSz = { ...s, x: s.x + dx, width: Math.max(minSize, s.width - dx) };
        break;
      case "e":
        newSz = { ...s, width: Math.max(minSize, s.width + dx) };
        break;
    }

    // Clamp to canvas bounds
    newSz.x = Math.max(0, newSz.x);
    newSz.y = Math.max(0, newSz.y);
    if (newSz.x + newSz.width > canvasW) newSz.width = canvasW - newSz.x;
    if (newSz.y + newSz.height > canvasH) newSz.height = canvasH - newSz.y;

    // Round values
    newSz = { x: Math.round(newSz.x), y: Math.round(newSz.y), width: Math.round(newSz.width), height: Math.round(newSz.height) };
    onChange(newSz);
  };

  const handleMouseUp = () => { dragRef.current = null; };

  return (
    <canvas
      ref={canvasRef}
      width={canvasW}
      height={canvasH}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      style={{
        width: displayW, height: displayH,
        border: "2px solid var(--color-border)", borderRadius: 8,
        cursor: "default", display: "block",
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/*  Safezone Editor Modal — full-screen drag editor                    */
/* ------------------------------------------------------------------ */
function SafezoneEditorModal({
  mockupUrl,
  viewName,
  safezone,
  onChange,
  onSave,
  onAutoApply,
  onClose,
  saving,
  applyingAll,
  zoneMsg,
}: {
  mockupUrl: string;
  viewName: string;
  safezone: Safezone;
  onChange: (sz: Safezone) => void;
  onSave: () => void;
  onAutoApply: () => void;
  onClose: () => void;
  saving: boolean;
  applyingAll: boolean;
  zoneMsg: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 9999,
        background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--color-surface, #fff)", borderRadius: 16,
          padding: "1.5rem", maxWidth: 740, width: "95vw",
          maxHeight: "92vh", overflow: "auto",
          boxShadow: "0 24px 48px rgba(0,0,0,0.3)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <h3 style={{ margin: 0, fontSize: "1.1rem" }}>
            ✏️ Edit Safezone — <span style={{ textTransform: "capitalize", color: "#7c3aed" }}>{viewName}</span>
          </h3>
          <button type="button" onClick={onClose} style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "var(--color-text-muted)" }}>✕</button>
        </div>

        <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap" }}>
          {/* Canvas */}
          <div style={{ flex: "1 1 400px" }}>
            <DraggableSafezoneCanvas
              mockupUrl={mockupUrl}
              safezone={safezone}
              onChange={onChange}
            />
            <p style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginTop: 8, textAlign: "center" }}>
              Drag to move · Drag corners/edges to resize
            </p>
          </div>

          {/* Controls */}
          <div style={{ flex: "0 0 200px", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <div>
              <label style={{ fontSize: "0.78rem", fontWeight: 600, display: "block", marginBottom: 4 }}>X Position</label>
              <input type="number" className="form-input" value={safezone.x} min={0} max={500}
                onChange={(e) => onChange({ ...safezone, x: Math.max(0, parseInt(e.target.value, 10) || 0) })} />
            </div>
            <div>
              <label style={{ fontSize: "0.78rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Y Position</label>
              <input type="number" className="form-input" value={safezone.y} min={0} max={600}
                onChange={(e) => onChange({ ...safezone, y: Math.max(0, parseInt(e.target.value, 10) || 0) })} />
            </div>
            <div>
              <label style={{ fontSize: "0.78rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Width</label>
              <input type="number" className="form-input" value={safezone.width} min={30} max={500}
                onChange={(e) => onChange({ ...safezone, width: Math.max(30, parseInt(e.target.value, 10) || 30) })} />
            </div>
            <div>
              <label style={{ fontSize: "0.78rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Height</label>
              <input type="number" className="form-input" value={safezone.height} min={30} max={600}
                onChange={(e) => onChange({ ...safezone, height: Math.max(30, parseInt(e.target.value, 10) || 30) })} />
            </div>

            <div style={{ fontSize: "0.72rem", fontFamily: "var(--font-mono)", color: "var(--color-text-muted)", padding: "6px 8px", background: "rgba(0,0,0,0.03)", borderRadius: 6, textAlign: "center" }}>
              x={safezone.x} y={safezone.y}<br/>w={safezone.width} h={safezone.height}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: "auto" }}>
              <button type="button" className="btn" onClick={onSave} disabled={saving}
                style={{ fontSize: "0.82rem", padding: "8px 12px" }}>
                {saving ? "Saving…" : "💾 Save Safezone"}
              </button>
              <button type="button" className="btn" onClick={onAutoApply} disabled={applyingAll}
                style={{ fontSize: "0.82rem", padding: "8px 12px", background: "#7c3aed", color: "#fff" }}>
                {applyingAll ? "Applying…" : `⚡ Apply to All ${viewName.charAt(0).toUpperCase() + viewName.slice(1)} Views`}
              </button>
              <button type="button" className="btn btn--ghost" onClick={onClose}
                style={{ fontSize: "0.82rem", padding: "8px 12px" }}>
                Cancel
              </button>
            </div>

            {zoneMsg && (
              <div style={{ fontSize: "0.78rem", textAlign: "center", padding: "6px", borderRadius: 6,
                color: zoneMsg.startsWith("✅") || zoneMsg.startsWith("⚡") ? "#059669" : "var(--color-danger)",
                background: zoneMsg.startsWith("✅") || zoneMsg.startsWith("⚡") ? "rgba(5,150,105,0.08)" : "rgba(239,68,68,0.08)",
              }}>
                {zoneMsg}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AddViewModal({
  templateId,
  existingViews,
  onClose,
  onAdded,
}: {
  templateId: string;
  existingViews: ProductView[];
  onClose: () => void;
  onAdded: () => void;
}) {
  const [viewName, setViewName] = useState("front");
  const [mockupUrl, setMockupUrl] = useState("");
  const [safezone, setSafezone] = useState<Safezone>({ ...DEFAULT_SAFEZONE });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [applyingAll, setApplyingAll] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await authFetch(`${API_BASE}/seller/assets`, {
        method: "POST",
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
      const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/views`, {
        method: "POST",
        body: JSON.stringify({ view_name: viewName, mockup_url: mockupUrl, safezone }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed to save view."); return; }
      onAdded();
    } finally {
      setSaving(false);
    }
  };

  /** Apply this safezone to all existing views with the same view_name */
  const handleAutoApply = async () => {
    // Only apply to views matching the current view_name (front→fronts, back→backs)
    const matchingViews = existingViews.filter((v) => v.view_name === viewName);
    if (matchingViews.length === 0) return;
    setApplyingAll(true);
    setError("");
    setSuccess("");
    try {
      let ok = 0;
      for (const v of matchingViews) {
        const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/views/${v.id}/safezone`, {
          method: "PUT",
          body: JSON.stringify({ safezone }),
        });
        if (res.ok) ok++;
      }
      setSuccess(`Safezone applied to ${ok} ${viewName} view${ok !== 1 ? "s" : ""}.`);
      // Refresh parent data after a short delay
      setTimeout(() => onAdded(), 800);
    } catch {
      setError("Failed to apply safezone to all views.");
    } finally {
      setApplyingAll(false);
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
      <div className="card" style={{ width: "min(95vw, 820px)", maxHeight: "95vh", overflowY: "auto", padding: "var(--space-6)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "var(--space-4)" }}>
          <h3 style={{ margin: 0 }}>➕ Add Product View</h3>
          <button type="button" onClick={onClose} style={{ background: "none", border: "none", fontSize: "1.4rem", cursor: "pointer" }}>✕</button>
        </div>

        {error && <div className="alert alert--error" style={{ marginBottom: "var(--space-3)" }}>{error}</div>}
        {success && <div className="alert alert--success" style={{ marginBottom: "var(--space-3)", background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.3)", borderRadius: "var(--radius-sm)", padding: "var(--space-2) var(--space-3)", color: "#059669", fontSize: "0.85rem" }}>{success}</div>}

        <div style={{ display: "grid", gridTemplateColumns: mockupUrl ? "1fr 1fr" : "1fr", gap: "var(--space-4)" }}>
          {/* Left column: form fields */}
          <div>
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
                  <span style={{ fontSize: "0.8rem", color: "#059669" }}>✅ Uploaded</span>
                )}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Safezone Coordinates</label>
              <p style={{ fontSize: "0.75rem", color: "var(--color-text-secondary)", marginBottom: "var(--space-2)" }}>
                Drag the purple rectangle on the preview, or type values below.
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "var(--space-2)" }}>
                {(["x", "y", "width", "height"] as const).map((field) => (
                  <div key={field} className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontSize: "0.7rem", textTransform: "uppercase" }}>{field}</label>
                    <input
                      type="number"
                      className="form-input"
                      value={safezone[field]}
                      onChange={(e) => updateSz(field, e.target.value)}
                      min={0}
                      max={field === "x" || field === "width" ? 500 : 600}
                      style={{ fontSize: "0.82rem" }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Auto-apply button */}
            {existingViews.length > 0 && (
              <div style={{
                marginTop: "var(--space-3)", padding: "var(--space-3)",
                background: "rgba(124,58,237,0.06)", borderRadius: "var(--radius-md)",
                border: "1px solid rgba(124,58,237,0.15)",
              }}>
                <p style={{ fontSize: "0.78rem", color: "var(--color-text-secondary)", margin: "0 0 var(--space-2) 0" }}>
                  Apply this safezone position to <strong>all {existingViews.length}</strong> existing view{existingViews.length !== 1 ? "s" : ""} of this product.
                </p>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={handleAutoApply}
                  disabled={applyingAll}
                  style={{ fontSize: "0.82rem" }}
                >
                  {applyingAll ? "Applying…" : "⚡ Auto Apply to All Views"}
                </button>
              </div>
            )}
          </div>

          {/* Right column: draggable canvas preview */}
          {mockupUrl && (
            <div>
              <label className="form-label" style={{ marginBottom: "var(--space-2)", display: "block" }}>
                Drag to Position Safezone
              </label>
              <DraggableSafezoneCanvas
                mockupUrl={mockupUrl}
                safezone={safezone}
                onChange={setSafezone}
              />
              <p style={{ fontSize: "0.7rem", color: "var(--color-text-muted)", marginTop: "var(--space-1)" }}>
                Drag corners/edges to resize • Drag inside to move
              </p>
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: "var(--space-2)", justifyContent: "flex-end", marginTop: "var(--space-4)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}>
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
      const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/sizes`, {
        method: "POST",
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
    await authFetch(`${API_BASE}/admin/templates/${templateId}/sizes/${sizeId}`, {
      method: "DELETE",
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
      const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/price`, {
        method: "PUT",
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
 *  Unified Product Views & Mockups Grid                                *
 *  Shows views as columns, reference mockups + per-color mockups      *
 *  with safezone overlay on every cell.                                *
 * ------------------------------------------------------------------ */

function parseSafezoneObj(json: string | null): Safezone | null {
  if (!json) return null;
  try { return JSON.parse(json); } catch { return null; }
}

function MockupGrid({
  templateId,
  views,
  colors,
  mockups,
  onRefresh,
  onAddView,
  onDeleteView,
}: {
  templateId: string;
  views: ProductView[];
  colors: PaletteColor[];
  mockups: TemplateMockup[];
  onRefresh: () => void;
  onAddView: () => void;
  onDeleteView: (viewId: string) => void;
}) {
  const [uploading, setUploading] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingCell, setPendingCell] = useState<{ colorId: string; viewName: string } | null>(null);

  // Safezone editor state
  const [editingViewId, setEditingViewId] = useState<string | null>(null);
  const [editSafezone, setEditSafezone] = useState<Safezone | null>(null);
  const [editMockupUrl, setEditMockupUrl] = useState<string | null>(null);
  const [savingZone, setSavingZone] = useState(false);
  const [applyingAll, setApplyingAll] = useState(false);
  const [zoneMsg, setZoneMsg] = useState("");

  const viewNames = views.map((v) => v.view_name);

  const getView = (viewName: string) => views.find((v) => v.view_name === viewName);

  const getMockup = (colorId: string, viewName: string) =>
    mockups.find((m) => m.color_id === colorId && m.view_name === viewName);

  const isLight = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 160;
  };

  const triggerUpload = (colorId: string, viewName: string) => {
    setPendingCell({ colorId, viewName });
    fileInputRef.current?.click();
  };

  /* Save safezone for a single view */
  const saveSafezone = async (viewId: string, sz: Safezone) => {
    setSavingZone(true);
    setZoneMsg("");
    try {
      const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/views/${viewId}/safezone`, {
        method: "PUT",
        body: JSON.stringify({ safezone: sz }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setZoneMsg((d as { error?: string }).error || "Failed to save safezone.");
        return;
      }
      setZoneMsg("✅ Saved!");
      onRefresh();
      setTimeout(() => {
        setEditingViewId(null);
        setEditSafezone(null);
        setEditMockupUrl(null);
        setZoneMsg("");
      }, 600);
    } catch {
      setZoneMsg("Network error saving safezone.");
    } finally {
      setSavingZone(false);
    }
  };

  /* Auto-apply safezone to all views with the SAME view_name (front→all fronts, back→all backs) */
  const autoApplyToAllViews = async (sz: Safezone) => {
    setApplyingAll(true);
    setZoneMsg("");
    try {
      // Determine which view_name we're editing (front or back)
      const editingView = views.find((v) => v.id === editingViewId);
      const editingViewName = editingView?.view_name || "";

      // Only apply to views with the same view_name
      const targetViews = views.filter((v) => v.view_name === editingViewName);
      let ok = 0;
      for (const v of targetViews) {
        const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/views/${v.id}/safezone`, {
          method: "PUT",
          body: JSON.stringify({ safezone: sz }),
        });
        if (res.ok) ok++;
      }
      setZoneMsg(`⚡ Applied to ${ok} ${editingViewName} view${ok !== 1 ? "s" : ""}!`);
      onRefresh();
      setTimeout(() => {
        setEditingViewId(null);
        setEditSafezone(null);
        setEditMockupUrl(null);
        setZoneMsg("");
      }, 600);
    } catch {
      setZoneMsg("Network error applying safezone.");
    } finally {
      setApplyingAll(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !pendingCell) return;
    e.target.value = "";

    const cellKey = `${pendingCell.colorId}-${pendingCell.viewName}`;
    setUploading(cellKey);

    try {
      const form = new FormData();
      form.append("file", file);
      const uploadRes = await authFetch(`${API_BASE}/seller/assets`, {
        method: "POST",
        body: form,
      });
      if (!uploadRes.ok) {
        const err = await uploadRes.json().catch(() => ({}));
        alert((err as { error?: string }).error || "Upload failed.");
        return;
      }
      const { assetUrl } = await uploadRes.json();

      const mockupRes = await authFetch(`${API_BASE}/admin/templates/${templateId}/mockups`, {
        method: "POST",
        body: JSON.stringify({
          view_name: pendingCell.viewName,
          color_id: pendingCell.colorId,
          mockup_url: assetUrl,
        }),
      });
      if (!mockupRes.ok) {
        const err = await mockupRes.json().catch(() => ({}));
        alert((err as { error?: string }).error || "Failed to save mockup.");
        return;
      }

      onRefresh();
    } finally {
      setUploading(null);
      setPendingCell(null);
    }
  };

  const handleDeleteMockup = async (mockupId: string) => {
    if (!confirm("Remove this mockup image?")) return;
    await authFetch(`${API_BASE}/admin/templates/${templateId}/mockups/${mockupId}`, {
      method: "DELETE",
    });
    onRefresh();
  };

  // --- Empty state: no views defined yet ---
  if (views.length === 0) {
    return (
      <div style={{ marginTop: "var(--space-4)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}>
        <h4 style={{ margin: "0 0 var(--space-3) 0", fontSize: "0.9rem" }}>👕 Product Views & Mockups</h4>
        <div style={{
          padding: "var(--space-6)",
          background: "var(--color-bg-secondary)",
          borderRadius: "var(--radius-md)",
          textAlign: "center",
        }}>
          <div style={{ fontSize: "2rem", marginBottom: "var(--space-2)" }}>📷</div>
          <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)", marginBottom: "var(--space-3)" }}>
            No views added yet. Add a view (front, back, etc.) with a mockup image and safezone definition.
          </p>
          <button type="button" className="btn btn--secondary" onClick={onAddView}>
            ➕ Add View
          </button>
        </div>
      </div>
    );
  }

  const colCount = viewNames.length;
  const gridCols = `140px repeat(${colCount}, 1fr)`;

  const totalColorSlots = colors.length * colCount;
  const filledColorSlots = mockups.length;

  return (
    <div style={{ marginTop: "var(--space-4)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}>
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        style={{ display: "none" }}
        onChange={handleFileSelected}
      />

      {/* Section header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-2)" }}>
        <h4 style={{ margin: 0, fontSize: "0.9rem" }}>👕 Product Views & Mockups</h4>
        <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
          {colors.length > 0 && (
            <span style={{
              fontSize: "0.75rem",
              color: filledColorSlots === totalColorSlots && totalColorSlots > 0 ? "#059669" : "var(--color-text-muted)",
              fontWeight: 500,
            }}>
              {filledColorSlots}/{totalColorSlots} color mockups
            </span>
          )}
          <button type="button" className="btn btn--secondary" onClick={onAddView} style={{ fontSize: "0.78rem", padding: "4px 10px" }}>
            ➕ Add View
          </button>
        </div>
      </div>
      <p style={{ fontSize: "0.78rem", color: "var(--color-text-secondary)", marginBottom: "var(--space-3)" }}>
        Each column is a product view (front, back, etc.). The reference row shows the base mockup with the safezone (print area) overlay.
        {colors.length > 0 && " Color rows below show per-color mockup variants — each needs a separate image."}
      </p>

      {/* Grid header: view name columns */}
      <div style={{ display: "grid", gridTemplateColumns: gridCols, gap: "var(--space-2)", marginBottom: "var(--space-2)" }}>
        <div /> {/* empty corner */}
        {viewNames.map((vn) => {
          const view = getView(vn)!;
          return (
            <div key={vn} style={{
              display: "flex", justifyContent: "center", alignItems: "center", gap: 6,
              padding: "var(--space-1) var(--space-2)",
              background: "rgba(124,58,237,0.06)", borderRadius: "var(--radius-sm)",
            }}>
              <span style={{ fontWeight: 600, fontSize: "0.82rem", textTransform: "capitalize" }}>{vn}</span>
              <button
                type="button"
                onClick={() => onDeleteView(view.id)}
                title={`Delete ${vn} view`}
                style={{
                  background: "none", border: "none", cursor: "pointer",
                  color: "var(--color-danger)", fontSize: "0.75rem", padding: "0 2px",
                  opacity: 0.6,
                }}
              >
                🗑
              </button>
            </div>
          );
        })}
      </div>

      {/* Divider before color rows */}
      {colors.length > 0 && (
        <div style={{ borderTop: "1px dashed var(--color-border)", marginBottom: "var(--space-3)", paddingTop: "var(--space-2)" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 500, color: "var(--color-text-secondary)" }}>
            Color Mockups — upload a mockup for each color × view · Click ✏️ to set the safezone print area
          </span>
        </div>
      )}

      {/* Color rows */}
      {colors.map((color) => (
        <div
          key={color.id}
          style={{
            display: "grid",
            gridTemplateColumns: gridCols,
            gap: "var(--space-2)",
            marginBottom: "var(--space-2)",
          }}
        >
          {/* Color label */}
          <div style={{
            display: "flex", alignItems: "center", gap: 6, padding: "var(--space-2)",
            borderRadius: "var(--radius-sm)", background: "var(--color-bg-secondary)",
          }}>
            <span style={{
              width: 18, height: 18, borderRadius: "50%", flexShrink: 0,
              background: color.hex_code,
              border: isLight(color.hex_code) ? "1px solid #d1d5db" : "1px solid rgba(0,0,0,0.15)",
            }} />
            <span style={{ fontSize: "0.8rem", fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {color.color_name}
            </span>
          </div>

          {/* Mockup cells per view */}
          {viewNames.map((viewName) => {
            const mockup = getMockup(color.id, viewName);
            const view = getView(viewName);
            const sz = view ? parseSafezoneObj(view.safezone_json) : null;
            const cellKey = `${color.id}-${viewName}`;
            const isUploading = uploading === cellKey;

            return (
              <div
                key={viewName}
                style={{
                  position: "relative",
                  border: "1px solid var(--color-border)",
                  borderRadius: "var(--radius-md)",
                  overflow: "hidden",
                  background: mockup ? "var(--color-bg-secondary)" : "var(--color-surface)",
                  minHeight: 120,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {mockup ? (
                  <>
                    {sz ? (
                      <div style={{ padding: 4, width: "100%" }}>
                        <SafezonePreview
                          mockupUrl={`${API_BASE}${mockup.mockup_url}`}
                          safezone={sz}
                        />
                      </div>
                    ) : (
                      <img
                        src={`${API_BASE}${mockup.mockup_url}`}
                        alt={`${color.color_name} ${viewName}`}
                        style={{ width: "100%", height: 140, objectFit: "contain", padding: 4 }}
                        onError={(e) => {
                          const el = e.currentTarget;
                          el.style.display = "none";
                          const placeholder = document.createElement("div");
                          placeholder.style.cssText = "width:100%;height:140px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#f3f4f6;border-radius:6px;gap:6px;";
                          placeholder.innerHTML = `<svg width="28" height="28" fill="none" stroke="#9ca3af" stroke-width="1.5" viewBox="0 0 24 24"><path d="M12 16v-4m0-4h.01M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14"/><rect x="3" y="3" width="18" height="18" rx="2"/></svg><span style="font-size:0.72rem;color:#9ca3af;font-weight:500;text-align:center;line-height:1.3">Image unavailable<br/>Re-upload</span>`;
                          el.parentElement?.appendChild(placeholder);
                        }}
                      />
                    )}
                    {/* Top-right: replace / delete */}
                    <div style={{
                      position: "absolute", top: 4, right: 4,
                      display: "flex", gap: 4,
                    }}>
                      <button
                        type="button"
                        onClick={() => triggerUpload(color.id, viewName)}
                        title="Replace image"
                        style={{
                          background: "rgba(255,255,255,0.9)", border: "1px solid var(--color-border)",
                          borderRadius: 4, cursor: "pointer", fontSize: "0.7rem", padding: "2px 6px",
                        }}
                      >
                        🔄
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMockup(mockup.id)}
                        title="Remove image"
                        style={{
                          background: "rgba(255,255,255,0.9)", border: "1px solid var(--color-border)",
                          borderRadius: 4, cursor: "pointer", fontSize: "0.7rem", padding: "2px 6px",
                          color: "var(--color-danger)",
                        }}
                      >
                        ✕
                      </button>
                    </div>
                    {/* Bottom: edit safezone button */}
                    <div style={{
                      position: "absolute", bottom: 4, left: 0, right: 0,
                      display: "flex", justifyContent: "center",
                    }}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!view) return;
                          setEditingViewId(view.id);
                          setEditSafezone(sz || DEFAULT_SAFEZONE);
                          setEditMockupUrl(`${API_BASE}${mockup.mockup_url}`);
                          setZoneMsg("");
                        }}
                        title="Edit safezone print area"
                        style={{
                          background: "rgba(124,58,237,0.9)", color: "#fff",
                          border: "none", borderRadius: 4, cursor: "pointer",
                          fontSize: "0.68rem", padding: "3px 8px", fontWeight: 600,
                        }}
                      >
                        ✏️ Safezone
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => triggerUpload(color.id, viewName)}
                    disabled={isUploading}
                    style={{
                      background: "none", border: "2px dashed var(--color-border)",
                      borderRadius: "var(--radius-sm)", cursor: "pointer",
                      width: "calc(100% - 16px)", height: "calc(100% - 16px)",
                      margin: 8,
                      display: "flex", flexDirection: "column",
                      alignItems: "center", justifyContent: "center", gap: 4,
                      color: "var(--color-text-muted)", fontSize: "0.78rem",
                    }}
                  >
                    {isUploading ? (
                      <span>Uploading…</span>
                    ) : (
                      <>
                        <span style={{ fontSize: "1.2rem" }}>📤</span>
                        <span>Upload</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ))}

      {/* Prompt to add colors if none exist */}
      {colors.length === 0 && (
        <div style={{
          padding: "var(--space-3)",
          background: "var(--color-warning-light)",
          borderRadius: "var(--radius-sm)",
          fontSize: "0.8rem",
          color: "var(--color-text-secondary)",
          marginTop: "var(--space-2)",
        }}>
          Add colors below to upload per-color mockup variants for each view.
        </div>
      )}

      {/* Safezone Editor Modal */}
      {editingViewId && editSafezone && editMockupUrl && (() => {
        const editView = views.find((v) => v.id === editingViewId);
        if (!editView) return null;
        return (
          <SafezoneEditorModal
            mockupUrl={editMockupUrl}
            viewName={editView.view_name}
            safezone={editSafezone}
            onChange={setEditSafezone}
            onSave={() => saveSafezone(editView.id, editSafezone)}
            onAutoApply={() => autoApplyToAllViews(editSafezone)}
            onClose={() => { setEditingViewId(null); setEditSafezone(null); setEditMockupUrl(null); setZoneMsg(""); }}
            saving={savingZone}
            applyingAll={applyingAll}
            zoneMsg={zoneMsg}
          />
        );
      })()}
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
  const [showWizard, setShowWizard] = useState(false);

  // Add-view modal
  const [addViewFor, setAddViewFor] = useState<string | null>(null);

  // Accordion expand/collapse
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const toggleExpand = (id: string) =>
    setExpandedIds((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const fetchTemplates = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await authFetch(`${API_BASE}/admin/templates`);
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
      const res = await authFetch(`${API_BASE}/admin/templates`, {
        method: "POST",
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed to create template."); return; }
      setNewName("");
      setNewDesc("");
      if (data.id) setExpandedIds((prev) => new Set(prev).add(data.id));
      fetchTemplates();
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm("Delete this product and all its views?")) return;
    await authFetch(`${API_BASE}/admin/templates/${id}`, {
      method: "DELETE",
    });
    fetchTemplates();
  };

  const handleDeleteView = async (templateId: string, viewId: string) => {
    if (!confirm("Delete this view?")) return;
    await authFetch(`${API_BASE}/admin/templates/${templateId}/views/${viewId}`, {
      method: "DELETE",
    });
    fetchTemplates();
  };

  const handleAddColor = async (templateId: string, colorName: string, hexCode: string) => {
    const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/colors`, {
      method: "POST",
      body: JSON.stringify({ colorName, hexCode }),
    });
    if (res.ok) fetchTemplates();
    else {
      const data = await res.json().catch(() => ({}));
      setError((data as { error?: string }).error || "Failed to add color.");
    }
  };

  const handleDeleteColor = async (templateId: string, colorId: string) => {
    await authFetch(`${API_BASE}/admin/templates/${templateId}/colors/${colorId}`, {
      method: "DELETE",
    });
    fetchTemplates();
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

      {/* AI-Assisted Wizard */}
      {showWizard && (
        <ProductCreationWizard
          onComplete={() => { setShowWizard(false); fetchTemplates(); }}
          onCancel={() => setShowWizard(false)}
        />
      )}

      {/* Create template */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "var(--space-4)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
            <span style={{ fontSize: "1.2rem" }}>➕</span>
            <h3 style={{ margin: 0 }}>Create New Product</h3>
          </div>
          <button type="button" onClick={() => setShowWizard(true)} className="btn" style={{ background: "linear-gradient(135deg, #7b2cbf, #6366f1)", fontSize: "0.85rem", padding: "8px 16px" }}>
            🪄 AI-Assisted Wizard
          </button>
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
        templates.map((tpl) => {
          const isOpen = expandedIds.has(tpl.id);
          const viewCount = tpl.views?.length ?? 0;
          const colorCount = tpl.colors?.length ?? 0;
          const sizeCount = tpl.sizes?.length ?? 0;
          const price = tpl.base_price_zar;
          return (
            <div key={tpl.id} className="card" style={{ marginBottom: "var(--space-4)", overflow: "hidden" }}>
              {/* Accordion Header */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  cursor: "pointer",
                  userSelect: "none",
                  gap: "var(--space-3)",
                }}
                onClick={() => toggleExpand(tpl.id)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", flex: 1, minWidth: 0 }}>
                  <span style={{ fontSize: "1.1rem", transition: "transform 0.2s", transform: isOpen ? "rotate(90deg)" : "rotate(0deg)" }}>▶</span>
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: "1rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tpl.name}</h3>
                    {tpl.description && (
                      <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--color-text-secondary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 320 }}>
                        {tpl.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Badges */}
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexShrink: 0 }}>
                  <span className="badge" style={{ fontSize: "0.75rem" }}>📐 {viewCount} view{viewCount !== 1 ? "s" : ""}</span>
                  <span className="badge" style={{ fontSize: "0.75rem" }}>🎨 {colorCount} color{colorCount !== 1 ? "s" : ""}</span>
                  <span className="badge" style={{ fontSize: "0.75rem" }}>📏 {sizeCount} size{sizeCount !== 1 ? "s" : ""}</span>
                  {price != null && (
                    <span className="badge badge--success" style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                      R{Number(price).toFixed(0)}
                    </span>
                  )}
                  <button
                    type="button"
                    className="btn btn--danger"
                    style={{ padding: "4px 10px", fontSize: "0.8rem" }}
                    onClick={(e) => { e.stopPropagation(); handleDeleteTemplate(tpl.id); }}
                  >
                    🗑
                  </button>
                </div>
              </div>

              {/* Accordion Body */}
              {isOpen && (
                <div style={{ marginTop: "var(--space-4)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}>
                  <p style={{ margin: "0 0 var(--space-3) 0", fontSize: "0.75rem", color: "var(--color-text-muted)", fontFamily: "var(--font-mono)" }}>
                    ID: {tpl.id}
                  </p>

                  {/* Unified Views & Mockups Grid */}
                  <MockupGrid
                    templateId={tpl.id}
                    views={tpl.views}
                    colors={tpl.colors}
                    mockups={tpl.mockups || []}
                    onRefresh={fetchTemplates}
                    onAddView={() => setAddViewFor(tpl.id)}
                    onDeleteView={(viewId) => handleDeleteView(tpl.id, viewId)}
                  />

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

                  {/* Mockup Bundle */}
                  <div style={{ marginTop: "var(--space-5)", paddingTop: "var(--space-4)", borderTop: "1px solid var(--color-border)" }}>
                    <BundleManager
                      templateId={tpl.id}
                      colors={(tpl.colors || []).map((c: { id: string; color_name: string; hex_code: string }) => ({ id: c.id, colorName: c.color_name, hexCode: c.hex_code }))}
                    />
                  </div>

                  {/* Base Price */}
                  <BasePriceSection
                    templateId={tpl.id}
                    currentPrice={tpl.base_price_zar ?? null}
                    onRefresh={fetchTemplates}
                  />
                </div>
              )}
            </div>
          );
        })
      )}

      {/* Mockup Generation Guidelines */}
      <MockupGuidelinesPanel />

      {/* Add-view modal */}
      {addViewFor && (() => {
        const tpl = templates.find((t) => t.id === addViewFor);
        return (
          <AddViewModal
            templateId={addViewFor}
            existingViews={tpl?.views || []}
            onClose={() => setAddViewFor(null)}
            onAdded={() => { setAddViewFor(null); fetchTemplates(); }}
          />
        );
      })()}
    </>
  );
}
