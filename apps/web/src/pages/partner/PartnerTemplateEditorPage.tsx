import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { API_BASE } from "../../lib/api";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface Safezone { x: number; y: number; width: number; height: number }

interface TemplateView {
  id: string;
  viewName: string;
  mockupUrl: string;
  safezoneJson: Safezone | null;
  garmentOutlineJson: string | null;
  sortOrder: number;
}

interface TemplateColor {
  id: string;
  colorName: string;
  hexCode: string;
}

interface TemplateSize {
  id: string;
  sizeCode: string;
  displayName: string;
  priceAdjustment: number;
}

interface TemplateData {
  id: string;
  name: string;
  description: string | null;
  category: string;
  partnerPrice: number;
  shippingPrice: number;
  estimatedDays: number;
  canvasWidth: number;
  canvasHeight: number;
}

/* ------------------------------------------------------------------ */
/* Interactive Safezone Canvas                                         */
/* Supports: drag-to-move, corner/edge resize handles                  */
/* ------------------------------------------------------------------ */

function SafezoneEditor({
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

  const displayW = 420;
  const displayH = (displayW / canvasW) * canvasH;
  const scaleX = canvasW / displayW;
  const scaleY = canvasH / displayH;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvasW, canvasH);
    if (imgRef.current) ctx.drawImage(imgRef.current, 0, 0, canvasW, canvasH);

    // Dim outside safezone
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.clearRect(safezone.x, safezone.y, safezone.width, safezone.height);
    ctx.restore();

    // Bright area inside safezone
    if (imgRef.current) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(safezone.x, safezone.y, safezone.width, safezone.height);
      ctx.clip();
      ctx.drawImage(imgRef.current, 0, 0, canvasW, canvasH);
      ctx.restore();
    }

    // Safezone border
    ctx.save();
    ctx.strokeStyle = "#7c3aed";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(safezone.x, safezone.y, safezone.width, safezone.height);

    // Resize handles (corners + edges)
    ctx.setLineDash([]);
    ctx.fillStyle = "#7c3aed";
    const hs = 8;
    const handles = [
      [safezone.x, safezone.y],
      [safezone.x + safezone.width, safezone.y],
      [safezone.x, safezone.y + safezone.height],
      [safezone.x + safezone.width, safezone.y + safezone.height],
      [safezone.x + safezone.width / 2, safezone.y],
      [safezone.x + safezone.width / 2, safezone.y + safezone.height],
      [safezone.x, safezone.y + safezone.height / 2],
      [safezone.x + safezone.width, safezone.y + safezone.height / 2],
    ];
    for (const [hx, hy] of handles) {
      ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
    }

    // Label
    ctx.fillStyle = "#7c3aed";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PRINT AREA", safezone.x + safezone.width / 2, safezone.y + safezone.height / 2);
    ctx.font = "11px sans-serif";
    ctx.fillText(
      `${Math.round(safezone.width)} x ${Math.round(safezone.height)}`,
      safezone.x + safezone.width / 2,
      safezone.y + safezone.height / 2 + 16
    );
    ctx.restore();
  }, [safezone, canvasW, canvasH]);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => { imgRef.current = img; draw(); };
    img.src = mockupUrl.startsWith("http") || mockupUrl.startsWith("data:") ? mockupUrl : `${API_BASE}${mockupUrl}`;
  }, [mockupUrl, draw]);

  useEffect(() => { draw(); }, [draw]);

  const getHandle = (cx: number, cy: number): string | null => {
    const t = 12;
    const { x, y, width: w, height: h } = safezone;
    if (Math.abs(cx - x) < t && Math.abs(cy - y) < t) return "nw";
    if (Math.abs(cx - (x + w)) < t && Math.abs(cy - y) < t) return "ne";
    if (Math.abs(cx - x) < t && Math.abs(cy - (y + h)) < t) return "sw";
    if (Math.abs(cx - (x + w)) < t && Math.abs(cy - (y + h)) < t) return "se";
    if (Math.abs(cy - y) < t && cx > x && cx < x + w) return "n";
    if (Math.abs(cy - (y + h)) < t && cx > x && cx < x + w) return "s";
    if (Math.abs(cx - x) < t && cy > y && cy < y + h) return "w";
    if (Math.abs(cx - (x + w)) < t && cy > y && cy < y + h) return "e";
    if (cx > x && cx < x + w && cy > y && cy < y + h) return "move";
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;
    const handle = getHandle(cx, cy);
    if (!handle) return;
    dragRef.current = { type: handle as typeof dragRef.current extends null ? never : NonNullable<typeof dragRef.current>["type"], startX: cx, startY: cy, startSz: { ...safezone } };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;
    const dx = cx - dragRef.current.startX;
    const dy = cy - dragRef.current.startY;
    const s = dragRef.current.startSz;
    let newSz = { ...s };

    switch (dragRef.current.type) {
      case "move":
        newSz = { ...s, x: Math.max(0, Math.min(s.x + dx, canvasW - s.width)), y: Math.max(0, Math.min(s.y + dy, canvasH - s.height)) };
        break;
      case "nw":
        newSz = { x: s.x + dx, y: s.y + dy, width: s.width - dx, height: s.height - dy };
        break;
      case "ne":
        newSz = { x: s.x, y: s.y + dy, width: s.width + dx, height: s.height - dy };
        break;
      case "sw":
        newSz = { x: s.x + dx, y: s.y, width: s.width - dx, height: s.height + dy };
        break;
      case "se":
        newSz = { x: s.x, y: s.y, width: s.width + dx, height: s.height + dy };
        break;
      case "n":
        newSz = { ...s, y: s.y + dy, height: s.height - dy };
        break;
      case "s":
        newSz = { ...s, height: s.height + dy };
        break;
      case "w":
        newSz = { ...s, x: s.x + dx, width: s.width - dx };
        break;
      case "e":
        newSz = { ...s, width: s.width + dx };
        break;
    }

    // Clamp
    newSz.width = Math.max(30, newSz.width);
    newSz.height = Math.max(30, newSz.height);
    newSz.x = Math.max(0, Math.min(newSz.x, canvasW - 30));
    newSz.y = Math.max(0, Math.min(newSz.y, canvasH - 30));

    onChange(newSz);
  };

  const handlePointerUp = () => { dragRef.current = null; };

  return (
    <canvas
      ref={canvasRef}
      width={canvasW}
      height={canvasH}
      style={{ width: displayW, height: displayH, borderRadius: 8, border: "2px solid #e2e8f0", cursor: "crosshair" }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Main Editor Page                                                    */
/* ------------------------------------------------------------------ */

export default function PartnerTemplateEditorPage() {
  const { templateId } = useParams<{ templateId: string }>();
  const navigate = useNavigate();

  const [template, setTemplate] = useState<TemplateData | null>(null);
  const [views, setViews] = useState<TemplateView[]>([]);
  const [colors, setColors] = useState<TemplateColor[]>([]);
  const [sizes, setSizes] = useState<TemplateSize[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  // Add view form
  const [showAddView, setShowAddView] = useState(false);
  const [newViewName, setNewViewName] = useState("front");
  const [newViewMockupUrl, setNewViewMockupUrl] = useState("");
  const [newViewSafezone, setNewViewSafezone] = useState<Safezone>({ x: 150, y: 100, width: 200, height: 280 });
  const [uploadingMockup, setUploadingMockup] = useState(false);

  // Editing safezone for existing view
  const [editingViewId, setEditingViewId] = useState<string | null>(null);
  const [editingSafezone, setEditingSafezone] = useState<Safezone | null>(null);

  // Add color/size forms
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#000000");
  const [newSizeCode, setNewSizeCode] = useState("");
  const [newSizeDisplay, setNewSizeDisplay] = useState("");
  const [newSizeAdj, setNewSizeAdj] = useState("0");

  // AI generation
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!templateId) return;
    try {
      // Fetch template details + views/colors/sizes
      const [tplRes, viewsRes, colorsRes, sizesRes] = await Promise.all([
        fetch(`${API_BASE}/partner/templates`, { credentials: "include" }),
        fetch(`${API_BASE}/partner/templates`, { credentials: "include" }), // Reuse - views come from marketplace endpoint
        Promise.resolve(null),
        Promise.resolve(null),
      ]);

      // Use the marketplace endpoint for full data
      const fullRes = await fetch(`${API_BASE}/seller/marketplace/partner-template/${templateId}`, { credentials: "include" });
      if (fullRes.ok) {
        const data = await fullRes.json();
        const pt = data.partnerTemplate;
        setTemplate({
          id: pt.id,
          name: pt.name,
          description: pt.description,
          category: pt.category,
          partnerPrice: pt.partnerPrice,
          shippingPrice: pt.shippingPrice,
          estimatedDays: pt.estimatedDays,
          canvasWidth: pt.canvasWidth || 500,
          canvasHeight: pt.canvasHeight || 600,
        });
        setViews(data.views || []);
        setColors(data.colors || []);
        setSizes(data.sizes || []);
      } else {
        // Template might not be approved yet - fetch from partner templates list
        if (tplRes.ok) {
          const tplData = await tplRes.json();
          const match = (tplData.templates || []).find((t: { id: string }) => t.id === templateId);
          if (match) {
            setTemplate({
              id: match.id,
              name: match.name,
              description: match.description,
              category: match.category,
              partnerPrice: match.partnerPrice,
              shippingPrice: match.shippingPrice,
              estimatedDays: match.estimatedDays,
              canvasWidth: 500,
              canvasHeight: 600,
            });
          }
        }
      }
    } catch (err) {
      console.error("Failed to load template:", err);
    } finally {
      setLoading(false);
    }
  }, [templateId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  /* ---- Mockup Upload ---- */
  const handleMockupUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMockup(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${API_BASE}/partner/assets`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        setNewViewMockupUrl(data.url);
      }
    } catch (err) {
      console.error("Upload failed:", err);
    } finally {
      setUploadingMockup(false);
    }
  };

  /* ---- Add View ---- */
  const handleAddView = async () => {
    if (!templateId || !newViewName || !newViewMockupUrl) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/partner/templates/${templateId}/views`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          viewName: newViewName,
          mockupUrl: newViewMockupUrl,
          safezoneJson: newViewSafezone,
          sortOrder: views.length,
        }),
      });
      if (res.ok) {
        setShowAddView(false);
        setNewViewMockupUrl("");
        setNewViewSafezone({ x: 150, y: 100, width: 200, height: 280 });
        await fetchData();
        setStatusMsg("View added!");
      }
    } catch (err) {
      console.error("Add view failed:", err);
    } finally {
      setSaving(false);
    }
  };

  /* ---- Save Safezone ---- */
  const handleSaveSafezone = async (viewId: string) => {
    if (!templateId || !editingSafezone) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/partner/templates/${templateId}/views/${viewId}/safezone`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ safezoneJson: editingSafezone }),
      });
      if (res.ok) {
        setEditingViewId(null);
        setEditingSafezone(null);
        await fetchData();
        setStatusMsg("Safezone updated!");
      }
    } catch (err) {
      console.error("Safezone save failed:", err);
    } finally {
      setSaving(false);
    }
  };

  /* ---- Delete View ---- */
  const handleDeleteView = async (viewId: string) => {
    if (!templateId || !confirm("Remove this view?")) return;
    await fetch(`${API_BASE}/partner/templates/${templateId}/views/${viewId}`, {
      method: "DELETE",
      credentials: "include",
    });
    await fetchData();
  };

  /* ---- Add Color ---- */
  const handleAddColor = async () => {
    if (!templateId || !newColorName || !newColorHex) return;
    await fetch(`${API_BASE}/partner/templates/${templateId}/colors`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ colorName: newColorName, hexCode: newColorHex }),
    });
    setNewColorName("");
    setNewColorHex("#000000");
    await fetchData();
  };

  /* ---- Delete Color ---- */
  const handleDeleteColor = async (colorId: string) => {
    if (!templateId) return;
    await fetch(`${API_BASE}/partner/templates/${templateId}/colors/${colorId}`, {
      method: "DELETE",
      credentials: "include",
    });
    await fetchData();
  };

  /* ---- Add Size ---- */
  const handleAddSize = async () => {
    if (!templateId || !newSizeCode || !newSizeDisplay) return;
    await fetch(`${API_BASE}/partner/templates/${templateId}/sizes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        sizeCode: newSizeCode,
        displayName: newSizeDisplay,
        priceAdjustment: parseFloat(newSizeAdj) || 0,
      }),
    });
    setNewSizeCode("");
    setNewSizeDisplay("");
    setNewSizeAdj("0");
    await fetchData();
  };

  /* ---- Delete Size ---- */
  const handleDeleteSize = async (sizeId: string) => {
    if (!templateId) return;
    await fetch(`${API_BASE}/partner/templates/${templateId}/sizes/${sizeId}`, {
      method: "DELETE",
      credentials: "include",
    });
    await fetchData();
  };

  /* ---- AI Generation ---- */
  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) return;
    setAiGenerating(true);
    setAiResult(null);
    try {
      const res = await fetch(`${API_BASE}/partner/ai/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          prompt: aiPrompt,
          transparentBg: true,
          modelId: "gpt-image-mini",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setAiResult(data.image);
      } else {
        const err = await res.json();
        alert(err.error || "AI generation failed");
      }
    } catch {
      alert("AI generation failed");
    } finally {
      setAiGenerating(false);
    }
  };

  const handleUseAiImage = async () => {
    if (!aiResult) return;
    // Convert data URL to blob and upload
    const resp = await fetch(aiResult);
    const blob = await resp.blob();
    const formData = new FormData();
    formData.append("file", blob, "ai-generated.png");

    const uploadRes = await fetch(`${API_BASE}/partner/assets`, {
      method: "POST",
      credentials: "include",
      body: formData,
    });
    if (uploadRes.ok) {
      const data = await uploadRes.json();
      setNewViewMockupUrl(data.url);
      setShowAiPanel(false);
      setAiResult(null);
      setStatusMsg("AI image set as mockup!");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  if (!template) {
    return (
      <div className="text-center py-16">
        <p className="text-gray-500">Template not found.</p>
        <button onClick={() => navigate("/partner/dashboard/templates")} className="mt-3 text-indigo-600">Back to Templates</button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <button onClick={() => navigate("/partner/dashboard/templates")} className="text-sm text-indigo-600 hover:text-indigo-800 mb-1">&larr; Back to Templates</button>
          <h1 className="text-2xl font-bold text-gray-900">{template.name}</h1>
          <p className="text-gray-500 text-sm">
            {template.category} &middot; R{template.partnerPrice} + R{template.shippingPrice} shipping &middot; {template.estimatedDays} day delivery
          </p>
        </div>
      </div>

      {statusMsg && (
        <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-2 rounded-lg text-sm">{statusMsg}</div>
      )}

      {/* ---- Views Section ---- */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Views ({views.length})</h2>
          <div className="flex gap-2">
            <button
              onClick={() => setShowAiPanel(!showAiPanel)}
              className="bg-purple-600 hover:bg-purple-700 text-white text-sm px-3 py-1.5 rounded-lg"
            >
              AI Generate
            </button>
            <button
              onClick={() => setShowAddView(!showAddView)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm px-3 py-1.5 rounded-lg"
            >
              + Add View
            </button>
          </div>
        </div>

        {/* AI Generation Panel */}
        {showAiPanel && (
          <div className="mb-6 p-4 bg-purple-50 rounded-lg border border-purple-200">
            <h3 className="font-medium text-purple-900 mb-2">AI Mockup Generator</h3>
            <p className="text-xs text-purple-600 mb-3">Generate garment mockup images using AI. Describe the garment you want to create.</p>
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g. White unisex hoodie, front view, flat lay photography, clean background"
                className="flex-1 border border-purple-300 rounded-lg px-3 py-2 text-sm"
              />
              <button
                onClick={handleAiGenerate}
                disabled={aiGenerating || !aiPrompt.trim()}
                className="bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 text-white text-sm px-4 py-2 rounded-lg whitespace-nowrap"
              >
                {aiGenerating ? "Generating..." : "Generate"}
              </button>
            </div>
            {aiResult && (
              <div className="flex items-start gap-4">
                <img src={aiResult} alt="AI Generated" className="w-48 h-48 object-contain rounded-lg border" />
                <div>
                  <p className="text-sm text-gray-600 mb-2">Use this image as a mockup for a view:</p>
                  <button onClick={handleUseAiImage} className="bg-purple-600 hover:bg-purple-700 text-white text-sm px-4 py-2 rounded-lg">
                    Use as Mockup Image
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Add View Form */}
        {showAddView && (
          <div className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200 space-y-4">
            <h3 className="font-medium text-gray-900">Add New View</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">View Name</label>
                <select value={newViewName} onChange={(e) => setNewViewName(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                  <option value="front">Front</option>
                  <option value="back">Back</option>
                  <option value="left_sleeve">Left Sleeve</option>
                  <option value="right_sleeve">Right Sleeve</option>
                  <option value="hood">Hood</option>
                  <option value="pocket">Pocket</option>
                  <option value="collar">Collar</option>
                  <option value="inside_label">Inside Label</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Mockup Image</label>
                <label className={`block cursor-pointer border-2 border-dashed rounded-lg px-3 py-2 text-sm text-center ${newViewMockupUrl ? "border-green-400 bg-green-50" : "border-gray-300 hover:border-indigo-400"}`}>
                  {uploadingMockup ? "Uploading..." : newViewMockupUrl ? "Image uploaded" : "Upload mockup image"}
                  <input type="file" accept="image/*" onChange={handleMockupUpload} className="hidden" />
                </label>
              </div>
            </div>

            {newViewMockupUrl && (
              <div>
                <p className="text-sm font-medium text-gray-700 mb-2">Set Print Area (drag to move, drag corners to resize):</p>
                <SafezoneEditor
                  mockupUrl={newViewMockupUrl}
                  safezone={newViewSafezone}
                  onChange={setNewViewSafezone}
                  canvasW={template.canvasWidth}
                  canvasH={template.canvasHeight}
                />
                <div className="flex gap-4 mt-2 text-xs text-gray-500">
                  <span>X: {Math.round(newViewSafezone.x)}</span>
                  <span>Y: {Math.round(newViewSafezone.y)}</span>
                  <span>W: {Math.round(newViewSafezone.width)}</span>
                  <span>H: {Math.round(newViewSafezone.height)}</span>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button onClick={handleAddView} disabled={saving || !newViewMockupUrl}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-sm px-4 py-2 rounded-lg">
                {saving ? "Adding..." : "Add View"}
              </button>
              <button onClick={() => setShowAddView(false)} className="text-gray-500 text-sm px-4 py-2">Cancel</button>
            </div>
          </div>
        )}

        {/* Existing Views */}
        {views.length === 0 ? (
          <p className="text-gray-400 text-sm">No views yet. Add your first view with a mockup image.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {views.map((v) => (
              <div key={v.id} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h4 className="font-medium text-gray-900 capitalize">{v.viewName.replace("_", " ")}</h4>
                    {v.safezoneJson && (
                      <p className="text-xs text-gray-400">
                        Safezone: {Math.round(v.safezoneJson.width)} x {Math.round(v.safezoneJson.height)}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        setEditingViewId(v.id);
                        setEditingSafezone(v.safezoneJson || { x: 150, y: 100, width: 200, height: 280 });
                      }}
                      className="text-indigo-600 hover:text-indigo-800 text-xs px-2 py-1 rounded border border-indigo-200"
                    >
                      Edit Safezone
                    </button>
                    <button onClick={() => handleDeleteView(v.id)} className="text-red-500 hover:text-red-700 text-xs px-2 py-1 rounded border border-red-200">
                      Remove
                    </button>
                  </div>
                </div>

                {editingViewId === v.id && editingSafezone ? (
                  <div className="mt-2">
                    <SafezoneEditor
                      mockupUrl={v.mockupUrl}
                      safezone={editingSafezone}
                      onChange={setEditingSafezone}
                      canvasW={template.canvasWidth}
                      canvasH={template.canvasHeight}
                    />
                    <div className="flex gap-2 mt-2">
                      <button onClick={() => handleSaveSafezone(v.id)} disabled={saving}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-3 py-1 rounded-lg">
                        {saving ? "Saving..." : "Save Safezone"}
                      </button>
                      <button onClick={() => { setEditingViewId(null); setEditingSafezone(null); }}
                        className="text-gray-500 text-xs px-3 py-1">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="bg-gray-50 rounded-lg overflow-hidden" style={{ height: 180 }}>
                    <img
                      src={v.mockupUrl.startsWith("http") || v.mockupUrl.startsWith("data:") ? v.mockupUrl : `${API_BASE}${v.mockupUrl}`}
                      alt={v.viewName}
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ---- Colors Section ---- */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Colors ({colors.length})</h2>
        <div className="flex flex-wrap gap-3 mb-4">
          {colors.map((c) => (
            <div key={c.id} className="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-2 border">
              <div className="w-6 h-6 rounded-full border" style={{ background: c.hexCode }} />
              <span className="text-sm">{c.colorName}</span>
              <button onClick={() => handleDeleteColor(c.id)} className="text-red-400 hover:text-red-600 text-xs ml-1">&times;</button>
            </div>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Color Name</label>
            <input type="text" value={newColorName} onChange={(e) => setNewColorName(e.target.value)} placeholder="e.g. Navy Blue" className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm w-40" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Hex</label>
            <input type="color" value={newColorHex} onChange={(e) => setNewColorHex(e.target.value)} className="w-10 h-9 rounded border" />
          </div>
          <button onClick={handleAddColor} disabled={!newColorName} className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-sm px-4 py-1.5 rounded-lg">Add</button>
        </div>
      </div>

      {/* ---- Sizes Section ---- */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Sizes ({sizes.length})</h2>
        <div className="flex flex-wrap gap-2 mb-4">
          {sizes.map((s) => (
            <div key={s.id} className="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-2 border text-sm">
              <span className="font-medium">{s.sizeCode}</span>
              <span className="text-gray-400">{s.displayName}</span>
              {s.priceAdjustment > 0 && <span className="text-green-600">+R{s.priceAdjustment}</span>}
              <button onClick={() => handleDeleteSize(s.id)} className="text-red-400 hover:text-red-600 text-xs ml-1">&times;</button>
            </div>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Code</label>
            <input type="text" value={newSizeCode} onChange={(e) => setNewSizeCode(e.target.value)} placeholder="XL" className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm w-20" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Display Name</label>
            <input type="text" value={newSizeDisplay} onChange={(e) => setNewSizeDisplay(e.target.value)} placeholder="Extra Large" className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm w-40" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Price Adj.</label>
            <input type="number" value={newSizeAdj} onChange={(e) => setNewSizeAdj(e.target.value)} placeholder="0" className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm w-20" />
          </div>
          <button onClick={handleAddSize} disabled={!newSizeCode || !newSizeDisplay} className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-sm px-4 py-1.5 rounded-lg">Add</button>
        </div>
      </div>
    </div>
  );
}
