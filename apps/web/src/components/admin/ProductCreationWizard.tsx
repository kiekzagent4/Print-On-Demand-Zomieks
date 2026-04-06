/**
 * ProductCreationWizard (P13)
 *
 * Guided step-by-step flow for creating POD product templates:
 * 1. Product basics (name, category, description, base price)
 * 2. Colors (define available colors)
 * 3. Source images (generate via AI or upload for front/back)
 * 4. Bundle generation (auto-generate technical layers)
 * 5. Safezone review (accept or adjust auto-detected safezones)
 * 6. Publish (create immutable version)
 */

import { useState, useCallback } from "react";
import { API_BASE, authFetch } from "../../lib/api";

type WizardStep = "basics" | "colors" | "sources" | "review" | "publish";

interface Color {
  name: string;
  hex: string;
}

interface Props {
  onComplete: () => void;
  onCancel: () => void;
}

const STEPS: { key: WizardStep; label: string; icon: string }[] = [
  { key: "basics", label: "Product Details", icon: "📋" },
  { key: "colors", label: "Colors", icon: "🎨" },
  { key: "sources", label: "Source Images", icon: "🖼️" },
  { key: "review", label: "Review", icon: "👁" },
  { key: "publish", label: "Publish", icon: "🚀" },
];

const CATEGORIES = [
  { value: "tshirt", label: "T-Shirt", views: ["front", "back"], icon: "👕" },
  { value: "hoodie", label: "Hoodie", views: ["front", "back"], icon: "🧥" },
  { value: "longsleeve", label: "Long Sleeve", views: ["front", "back"], icon: "👔" },
  { value: "tanktop", label: "Tank Top", views: ["front", "back"], icon: "🎽" },
  { value: "polo", label: "Polo", views: ["front", "back"], icon: "👕" },
  { value: "mug", label: "Mug", views: ["front"], icon: "☕" },
  { value: "cap", label: "Cap", views: ["front"], icon: "🧢" },
  { value: "totebag", label: "Tote Bag", views: ["front", "back"], icon: "👜" },
] as const;

const DEFAULT_COLORS: Color[] = [
  { name: "Black", hex: "#1A1A1A" },
  { name: "White", hex: "#FFFFFF" },
  { name: "Navy", hex: "#1B2A4A" },
  { name: "Red", hex: "#DC2626" },
  { name: "Royal Blue", hex: "#2563EB" },
];

export function ProductCreationWizard({ onComplete, onCancel }: Props) {
  const [step, setStep] = useState<WizardStep>("basics");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Step 1: Basics
  const [name, setName] = useState("");
  const [category, setCategory] = useState("tshirt");
  const [description, setDescription] = useState("");
  const [basePrice, setBasePrice] = useState(199);

  // Step 2: Colors + Sizes
  const [colors, setColors] = useState<Color[]>(DEFAULT_COLORS.slice(0, 3));
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#000000");
  const ALL_SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL"] as const;
  const [selectedSizes, setSelectedSizes] = useState<Set<string>>(new Set(["S", "M", "L", "XL"]));

  // Created template
  const [templateId, setTemplateId] = useState<string | null>(null);

  // Step 3: Source generation
  const [generatingView, setGeneratingView] = useState<string | null>(null);
  const [frontSourceUrl, setFrontSourceUrl] = useState<string | null>(null);
  const [backSourceUrl, setBackSourceUrl] = useState<string | null>(null);
  const [frontR2Key, setFrontR2Key] = useState<string | null>(null);
  const [backR2Key, setBackR2Key] = useState<string | null>(null);

  // Step 4: Color variant images
  const [colorImages, setColorImages] = useState<Record<string, string>>({});
  const [colorGenProgress, setColorGenProgress] = useState<string | null>(null);

  const currentStepIndex = STEPS.findIndex((s) => s.key === step);

  // Step 1: Create template
  const handleCreateTemplate = useCallback(async () => {
    if (!name.trim()) { setError("Product name is required."); return; }
    setLoading(true);
    setError("");
    try {
      // Create template
      const res = await authFetch(`${API_BASE}/admin/templates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), description: description.trim() }),
      });
      const data = await res.json() as { id?: string; error?: string };
      if (!res.ok || !data.id) { setError(data.error || "Failed to create template."); return; }

      setTemplateId(data.id);

      // Set base price (separate PUT endpoint)
      await authFetch(`${API_BASE}/admin/templates/${data.id}/price`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ basePriceZar: basePrice }),
      });

      // Add colors (API expects camelCase)
      for (const color of colors) {
        await authFetch(`${API_BASE}/admin/templates/${data.id}/colors`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ colorName: color.name, hexCode: color.hex }),
        });
      }

      // Add sizes (API expects camelCase)
      const sizesArray = Array.from(selectedSizes);
      for (let i = 0; i < sizesArray.length; i++) {
        await authFetch(`${API_BASE}/admin/templates/${data.id}/sizes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sizeCode: sizesArray[i], displayName: sizesArray[i], sortOrder: i }),
        });
      }

      setStep("colors");
    } catch { setError("Network error."); } finally { setLoading(false); }
  }, [name, description, basePrice, colors, selectedSizes]);

  // Step 3: Generate source
  const handleGenerateSource = useCallback(async (view: "front" | "back") => {
    if (!templateId) return;
    setGeneratingView(view);
    setError("");
    try {
      const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/generate-source`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          view,
          colorName: colors[0]?.name || "Black",
          colorHex: colors[0]?.hex || "#1A1A1A",
          productType: category,
        }),
      });
      const data = await res.json() as { ok?: boolean; imageUrl?: string; r2Key?: string; error?: string };
      if (!res.ok || !data.ok) { setError(data.error || "Generation failed."); return; }

      // Use our R2-served URL (not the temporary DALL-E URL)
      const r2Url = data.r2Key ? `${API_BASE}/bundle-assets/${data.r2Key}` : data.imageUrl || null;
      if (view === "front") {
        setFrontSourceUrl(r2Url);
        setFrontR2Key(data.r2Key || null);
        // Mark the first color as already having an image (it's the base source)
        if (r2Url && colors.length > 0) {
          setColorImages((prev) => ({ ...prev, [colors[0].hex]: r2Url }));
        }
      } else {
        setBackSourceUrl(r2Url);
        setBackR2Key(data.r2Key || null);
      }
    } catch { setError("Network error during generation."); } finally { setGeneratingView(null); }
  }, [templateId, colors, category]);

  // Step 3: Accept source into bundle + auto-generate technical layers
  const [bundleProgress, setBundleProgress] = useState<Record<string, string>>({});

  const handleAcceptSource = useCallback(async (view: "front" | "back") => {
    if (!templateId) return;
    const r2Key = view === "front" ? frontR2Key : backR2Key;
    if (!r2Key) return;
    setLoading(true);
    setBundleProgress((p) => ({ ...p, [view]: "Accepting source..." }));
    try {
      // Step 1: Accept source into bundle assets
      await authFetch(`${API_BASE}/admin/templates/${templateId}/accept-source`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceR2Key: r2Key, viewName: view }),
      });

      // Step 1b: Create/update the product_view with the mockup URL so admin page shows it
      const mockupPath = `/bundle-assets/${r2Key}`;
      setBundleProgress((p) => ({ ...p, [view]: "Setting up view..." }));
      await authFetch(`${API_BASE}/admin/templates/${templateId}/views`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ view_name: view, mockup_url: mockupPath }),
      });

      // Step 1c: Link as template_mockup for the first/base color
      try {
        const tplRes = await authFetch(`${API_BASE}/admin/templates`);
        if (tplRes.ok) {
          const tplData = await tplRes.json() as { templates?: Array<{ id: string; colors?: Array<{ id: string; hex_code: string }> }> };
          const tpl = tplData.templates?.find((t) => t.id === templateId);
          // Find the first color (the one used for source generation)
          const baseColor = tpl?.colors?.[0];
          if (baseColor) {
            await authFetch(`${API_BASE}/admin/templates/${templateId}/mockups`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ view_name: view, color_id: baseColor.id, mockup_url: mockupPath }),
            });
          }
        }
      } catch { /* non-critical */ }

      // Step 2: Auto-generate technical layers (alpha, print mask, shadow, highlight)
      setBundleProgress((p) => ({ ...p, [view]: "Generating bundle layers..." }));
      const jobRes = await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ viewName: view }),
      });
      const jobData = await jobRes.json() as { ok?: boolean; jobId?: string; sourceR2Key?: string; error?: string };

      if (jobRes.ok && jobData.jobId && jobData.sourceR2Key) {
        // Load source and derive layers client-side
        setBundleProgress((p) => ({ ...p, [view]: "Deriving alpha mask..." }));
        const sourceUrl = `${API_BASE}/bundle-assets/${jobData.sourceR2Key}`;
        const img = await loadImg(sourceUrl);
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

        // Derive and upload each layer
        const layers = [
          { type: "alpha_mask", label: "alpha mask", fn: deriveAlphaMask },
          { type: "print_mask", label: "print mask", fn: derivePrintMask },
          { type: "shadow", label: "shadow layer", fn: deriveShadowLayer },
          { type: "highlight", label: "highlight layer", fn: deriveHighlightLayer },
        ];

        for (const layer of layers) {
          setBundleProgress((p) => ({ ...p, [view]: `Deriving ${layer.label}...` }));
          const layerCanvas = layer.fn(imageData);
          const blob = await canvasToBlob(layerCanvas);
          const fd = new FormData();
          fd.append("file", blob, `${layer.type}.png`);
          fd.append("asset_type", layer.type);
          await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/generate/${jobData.jobId}/upload-derived`, { method: "POST", body: fd });
        }

        // Mark job complete
        await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/generate/${jobData.jobId}/complete`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}),
        });

        setBundleProgress((p) => ({ ...p, [view]: "✅ Bundle complete!" }));
      } else {
        setBundleProgress((p) => ({ ...p, [view]: "⚠️ Source accepted (bundle generation skipped)" }));
      }
    } catch (err) {
      setError(`Failed: ${(err as Error).message}`);
      setBundleProgress((p) => ({ ...p, [view]: "❌ Failed" }));
    } finally { setLoading(false); }
  }, [templateId, frontR2Key, backR2Key]);

  // Step 4: Generate AI images for each color variant
  const handleGenerateAllColors = useCallback(async () => {
    if (!templateId) return;
    setError("");

    const catConfig = CATEGORIES.find((c) => c.value === category);
    const views = catConfig?.views || ["front"];

    for (const color of colors) {
      // Skip the base color if already generated
      if (colorImages[color.hex]) continue;

      for (const view of views) {
        setColorGenProgress(`${color.name} (${view})`);
        try {
          const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/generate-source`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              view,
              colorName: color.name,
              colorHex: color.hex,
              productType: category,
            }),
          });
          const data = await res.json() as { ok?: boolean; r2Key?: string; imageUrl?: string; error?: string };
          if (res.ok && data.ok) {
            // Display URL (with /api prefix for proxy) vs storage path (without, for DB)
            const displayUrl = data.r2Key ? `${API_BASE}/bundle-assets/${data.r2Key}` : data.imageUrl || "";
            const storagePath = data.r2Key ? `/bundle-assets/${data.r2Key}` : data.imageUrl || "";

            if (view === "front") {
              setColorImages((prev) => ({ ...prev, [color.hex]: displayUrl }));
            }

            // Link as template_mockup so storefront + admin page can use it
            try {
              const tplRes = await authFetch(`${API_BASE}/admin/templates`);
              if (tplRes.ok) {
                const tplData = await tplRes.json() as { templates?: Array<{ id: string; colors?: Array<{ id: string; color_name: string; hex_code: string }> }> };
                const tpl = tplData.templates?.find((t) => t.id === templateId);
                const colorEntry = tpl?.colors?.find((c) => c.hex_code?.toUpperCase() === color.hex.toUpperCase());
                if (colorEntry) {
                  await authFetch(`${API_BASE}/admin/templates/${templateId}/mockups`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ view_name: view, color_id: colorEntry.id, mockup_url: storagePath }),
                  });
                }
              }
            } catch { /* non-critical — mockup linking */ }
          }
          if (!res.ok) {
            console.warn(`[wizard] ${color.name} ${view} generation failed:`, data.error);
          }
        } catch {
          console.warn(`[wizard] Network error generating ${color.name} ${view}`);
        }
      }
    }
    setColorGenProgress(null);
  }, [templateId, colors, category, colorImages]);

  // Step 6: Publish
  const handlePublish = useCallback(async () => {
    if (!templateId) return;
    setLoading(true);
    setError("");
    try {
      const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json() as { ok?: boolean; version?: number; error?: string };
      if (!res.ok || !data.ok) { setError(data.error || "Publish failed."); return; }
      onComplete();
    } catch { setError("Network error."); } finally { setLoading(false); }
  }, [templateId, onComplete]);

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 9999,
      background: "rgba(0,0,0,0.5)", backdropFilter: "blur(8px)",
      display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
    }}>
      <div style={{
        background: "#fff", borderRadius: 16, maxWidth: 700, width: "100%",
        maxHeight: "90vh", overflow: "auto", boxShadow: "0 24px 48px rgba(0,0,0,0.2)",
      }}>
        {/* Header */}
        <div style={{
          padding: "20px 24px", borderBottom: "1px solid #e2e8f0",
          display: "flex", justifyContent: "space-between", alignItems: "center",
        }}>
          <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 700 }}>Create Product Template</h2>
          <button type="button" onClick={onCancel} style={{
            background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "#94a3b8",
          }}>✕</button>
        </div>

        {/* Step indicator */}
        <div style={{ display: "flex", padding: "16px 24px", gap: 4, borderBottom: "1px solid #f1f5f9" }}>
          {STEPS.map((s, i) => (
            <div key={s.key} style={{
              flex: 1, textAlign: "center", fontSize: "0.7rem", fontWeight: 600,
              color: i <= currentStepIndex ? "#7b2cbf" : "#94a3b8",
              borderBottom: i <= currentStepIndex ? "3px solid #7b2cbf" : "3px solid #e2e8f0",
              paddingBottom: 8,
            }}>
              {s.icon} {s.label}
            </div>
          ))}
        </div>

        {/* Content */}
        <div style={{ padding: 24 }}>
          {error && (
            <div style={{ background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: 8, padding: "8px 12px", marginBottom: 16, color: "#dc2626", fontSize: "0.85rem" }}>
              {error}
            </div>
          )}

          {/* Step 1: Basics */}
          {step === "basics" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Product Name *</label>
                <input value={name} onChange={(e) => setName(e.target.value)} className="form-input" placeholder="e.g. Classic T-Shirt" />
              </div>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Category</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="form-input">
                  {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Description</label>
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="form-input" rows={3} placeholder="Product description..." />
              </div>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Base Price (ZAR)</label>
                <input type="number" value={basePrice} onChange={(e) => setBasePrice(Number(e.target.value))} className="form-input" min={0} />
              </div>

              <h4 style={{ margin: "8px 0 4px", fontSize: "0.9rem" }}>Colors</h4>

              {/* Current colors */}
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                {colors.map((c, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 8px", background: "#f8fafc", borderRadius: 8, fontSize: "0.8rem", border: "1px solid #e2e8f0" }}>
                    <div style={{ width: 16, height: 16, borderRadius: "50%", background: c.hex, border: "1px solid #d1d5db" }} />
                    {c.name}
                    <button type="button" onClick={() => setColors(colors.filter((_, j) => j !== i))} style={{ background: "none", border: "none", cursor: "pointer", color: "#ef4444", fontSize: "0.7rem" }}>✕</button>
                  </div>
                ))}
              </div>

              {/* Add custom color */}
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end", marginBottom: 8 }}>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: "0.75rem", color: "#64748b", display: "block", marginBottom: 2 }}>Color Name</label>
                  <input value={newColorName} onChange={(e) => setNewColorName(e.target.value)} className="form-input" placeholder="e.g. Forest Green" style={{ fontSize: "0.85rem", padding: "6px 10px" }} />
                </div>
                <div>
                  <label style={{ fontSize: "0.75rem", color: "#64748b", display: "block", marginBottom: 2 }}>Hex</label>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <input type="color" value={newColorHex} onChange={(e) => setNewColorHex(e.target.value)} style={{ width: 36, height: 32, border: "1px solid #d1d5db", borderRadius: 6, padding: 0, cursor: "pointer" }} />
                    <input value={newColorHex} onChange={(e) => setNewColorHex(e.target.value)} className="form-input" style={{ width: 80, fontSize: "0.8rem", padding: "6px 8px" }} />
                  </div>
                </div>
                <button type="button" onClick={() => {
                  if (newColorName.trim()) {
                    setColors([...colors, { name: newColorName.trim(), hex: newColorHex }]);
                    setNewColorName("");
                    setNewColorHex("#000000");
                  }
                }} disabled={!newColorName.trim()} className="btn" style={{ fontSize: "0.8rem", padding: "6px 14px", whiteSpace: "nowrap" }}>
                  + Add
                </button>
              </div>

              {/* Quick add preset colors */}
              <div style={{ fontSize: "0.75rem", color: "#94a3b8", marginBottom: 4 }}>Quick add:</div>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 12 }}>
                {DEFAULT_COLORS.filter((dc) => !colors.some((c) => c.hex === dc.hex)).map((dc) => (
                  <button key={dc.hex} type="button" onClick={() => setColors([...colors, dc])} style={{
                    display: "flex", alignItems: "center", gap: 4, padding: "3px 8px", borderRadius: 6,
                    background: "#f8fafc", border: "1px solid #e2e8f0", cursor: "pointer", fontSize: "0.72rem",
                  }}>
                    <div style={{ width: 12, height: 12, borderRadius: "50%", background: dc.hex, border: `1px solid ${dc.hex === "#FFFFFF" ? "#d1d5db" : "transparent"}` }} />
                    {dc.name}
                  </button>
                ))}
              </div>

              {/* Sizes */}
              <h4 style={{ margin: "12px 0 4px", fontSize: "0.9rem" }}>Sizes</h4>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
                {ALL_SIZES.map((size) => {
                  const isSelected = selectedSizes.has(size);
                  return (
                    <button key={size} type="button" onClick={() => {
                      setSelectedSizes((prev) => {
                        const next = new Set(prev);
                        if (next.has(size)) next.delete(size); else next.add(size);
                        return next;
                      });
                    }} style={{
                      padding: "5px 14px", borderRadius: 8, fontSize: "0.82rem", fontWeight: 600,
                      border: isSelected ? "2px solid #7b2cbf" : "1px solid #e2e8f0",
                      background: isSelected ? "#f3e8ff" : "#fff",
                      color: isSelected ? "#7b2cbf" : "#6b7280",
                      cursor: "pointer",
                    }}>
                      {size}
                    </button>
                  );
                })}
              </div>

              <button type="button" onClick={handleCreateTemplate} disabled={loading || !name.trim() || colors.length === 0 || selectedSizes.size === 0} className="btn" style={{ marginTop: 4 }}>
                {loading ? "Creating..." : "Create & Continue"}
              </button>
              {colors.length === 0 && <p style={{ color: "#ef4444", fontSize: "0.8rem", margin: "4px 0 0" }}>Add at least one color.</p>}
              {selectedSizes.size === 0 && <p style={{ color: "#ef4444", fontSize: "0.8rem", margin: "4px 0 0" }}>Select at least one size.</p>}
            </div>
          )}

          {/* Step 2: Colors (confirmation) */}
          {step === "colors" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <p style={{ color: "#64748b", fontSize: "0.9rem" }}>
                Template created with {colors.length} colors. You can add more colors later in the template settings.
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {colors.map((c, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", background: "#f0fdf4", borderRadius: 8, border: "1px solid #86efac" }}>
                    <div style={{ width: 20, height: 20, borderRadius: "50%", background: c.hex, border: "1px solid #d1d5db" }} />
                    <span style={{ fontSize: "0.85rem", fontWeight: 500 }}>{c.name}</span>
                  </div>
                ))}
              </div>
              <button type="button" onClick={() => setStep("sources")} className="btn">Continue to Source Images</button>
            </div>
          )}

          {/* Step 3: Source images */}
          {step === "sources" && (() => {
            const catConfig = CATEGORIES.find((c) => c.value === category);
            const requiredViews = catConfig?.views || ["front"];
            const isSingleView = requiredViews.length === 1;

            return (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <p style={{ color: "#64748b", fontSize: "0.9rem" }}>
                  {isSingleView
                    ? `Generate or upload a blank ${catConfig?.label || "product"} image.`
                    : `Generate or upload blank ${catConfig?.label || "garment"} images for ${requiredViews.join(" and ")} views.`}
                </p>

                {isSingleView && (
                  <div style={{ background: "#f0fdf4", border: "1px solid #86efac", borderRadius: 8, padding: "8px 12px", fontSize: "0.82rem", color: "#166534" }}>
                    {catConfig?.icon} {catConfig?.label} only requires a single view — back view is not needed.
                  </div>
                )}

                {requiredViews.map((view) => {
                  const url = view === "front" ? frontSourceUrl : backSourceUrl;
                  const isGenerating = generatingView === view;
                  return (
                    <div key={view} style={{ border: "1px solid #e2e8f0", borderRadius: 12, padding: 16 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                        <span style={{ fontSize: "1.2rem" }}>{catConfig?.icon || "📦"}</span>
                        <h4 style={{ margin: 0, textTransform: "capitalize" }}>{view} View</h4>
                        {url && <span style={{ fontSize: "0.7rem", color: "#10b981", fontWeight: 600 }}>✓ Generated</span>}
                      </div>
                      {url && (
                        <img src={url} alt={`${view} source`} style={{ width: 200, height: 200, objectFit: "contain", borderRadius: 8, background: "#f1f5f9", marginBottom: 8 }} crossOrigin="anonymous" />
                      )}
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button type="button" onClick={() => handleGenerateSource(view as "front" | "back")} disabled={isGenerating} className="btn" style={{ fontSize: "0.85rem" }}>
                          {isGenerating ? "Generating..." : url ? "Regenerate" : "Generate with AI"}
                        </button>
                        {url && (
                          <button type="button" onClick={() => handleAcceptSource(view as "front" | "back")} className="btn btn-secondary" style={{ fontSize: "0.85rem" }}>
                            Accept & Use
                          </button>
                        )}
                        {/* Manual upload alternative */}
                        <label style={{
                          display: "inline-flex", alignItems: "center", gap: 4,
                          padding: "6px 14px", borderRadius: 8, cursor: "pointer",
                          background: "#f8fafc", border: "1px solid #e2e8f0",
                          fontSize: "0.82rem", color: "#64748b", fontWeight: 500,
                        }}>
                          📁 Upload instead
                          <input type="file" accept="image/png" style={{ display: "none" }}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file || !templateId) return;
                              setGeneratingView(view);
                              try {
                                const formData = new FormData();
                                formData.append("file", file);
                                formData.append("view_name", view);
                                formData.append("asset_type", "source");
                                const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/assets`, { method: "POST", body: formData });
                                if (res.ok) {
                                  const data = await res.json() as { asset?: { r2Key?: string } };
                                  const r2Key = data.asset?.r2Key || "";
                                  const uploadUrl = r2Key ? `${API_BASE}/bundle-assets/${r2Key}` : "";
                                  if (view === "front") { setFrontSourceUrl(uploadUrl); setFrontR2Key(r2Key); }
                                  else { setBackSourceUrl(uploadUrl); setBackR2Key(r2Key); }
                                }
                              } catch { setError("Upload failed"); } finally { setGeneratingView(null); }
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                      {/* Bundle generation progress */}
                      {bundleProgress[view] && (
                        <div style={{ marginTop: 8, fontSize: "0.82rem", color: bundleProgress[view].startsWith("✅") ? "#16a34a" : bundleProgress[view].startsWith("❌") ? "#dc2626" : "#7b2cbf", fontWeight: 500 }}>
                          {bundleProgress[view]}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Color variant info */}
                {colors.length > 1 && (frontSourceUrl || backSourceUrl) && (
                  <div style={{ border: "1px solid #e0e7ff", borderRadius: 12, padding: 16, background: "#f5f3ff" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                      <span style={{ fontSize: "1.1rem" }}>🎨</span>
                      <h4 style={{ margin: 0, fontSize: "0.95rem" }}>Color Variants</h4>
                    </div>
                    <p style={{ fontSize: "0.82rem", color: "#4c1d95", margin: "0 0 10px", lineHeight: 1.5 }}>
                      Your {colors.length} colors will work automatically via runtime color tinting from the base source.
                      For best results on very different colors (e.g. black → white), you can generate dedicated source images per color later in the template settings.
                    </p>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {colors.map((c, i) => (
                        <div key={i} style={{
                          display: "flex", alignItems: "center", gap: 4,
                          padding: "4px 10px", borderRadius: 8, fontSize: "0.75rem",
                          background: "#fff", border: "1px solid #d8b4fe",
                        }}>
                          <div style={{ width: 14, height: 14, borderRadius: "50%", background: c.hex, border: `1px solid ${c.hex === "#FFFFFF" ? "#d1d5db" : "transparent"}` }} />
                          <span>{c.name}</span>
                          <span style={{ color: "#a78bfa", fontSize: "0.65rem" }}>tinted</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <button type="button" onClick={() => setStep("review")} className="btn" style={{ marginTop: 8 }}>
                  Continue to Review
                </button>
              </div>
            );
          })()}

          {/* Step 4: Review with color previews */}
          {step === "review" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <h3 style={{ margin: 0, fontSize: "1rem" }}>Review Product Template</h3>
              <div style={{ background: "#f8fafc", borderRadius: 10, padding: 16, fontSize: "0.9rem" }}>
                <p><strong>Name:</strong> {name}</p>
                <p><strong>Category:</strong> {CATEGORIES.find((c) => c.value === category)?.label}</p>
                <p><strong>Base Price:</strong> R{basePrice}</p>
                <p><strong>Colors:</strong> {colors.length}</p>
                <p><strong>Sizes:</strong> {Array.from(selectedSizes).join(", ")}</p>
              </div>

              {/* Source image previews */}
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                {(CATEGORIES.find((c) => c.value === category)?.views || ["front"]).map((v) => {
                  const url = v === "front" ? frontSourceUrl : backSourceUrl;
                  return (
                    <div key={v} style={{ textAlign: "center" }}>
                      <div style={{ fontSize: "0.75rem", fontWeight: 600, textTransform: "capitalize", marginBottom: 4, color: "#475569" }}>{v}</div>
                      {url ? (
                        <img src={url} alt={`${v} view`} style={{ width: 140, height: 168, objectFit: "contain", borderRadius: 8, background: "#e5e7eb" }} crossOrigin="anonymous" />
                      ) : (
                        <div style={{ width: 140, height: 168, borderRadius: 8, background: "#fee2e2", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.75rem", color: "#dc2626" }}>Not set</div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Color variant generation */}
              {templateId && colors.length > 0 && (() => {
                const allGenerated = colors.every((c) => colorImages[c.hex]);
                const generatingColor = colorGenProgress;
                return (
                  <div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                      <h4 style={{ margin: 0, fontSize: "0.9rem", color: "#1e293b" }}>Color Variants</h4>
                      {!allGenerated && (
                        <button
                          type="button"
                          onClick={handleGenerateAllColors}
                          disabled={!!generatingColor}
                          className="btn"
                          style={{ fontSize: "0.8rem", padding: "6px 14px" }}
                        >
                          {generatingColor ? `Generating ${generatingColor}...` : "Generate All Colors"}
                        </button>
                      )}
                    </div>
                    <p style={{ fontSize: "0.75rem", color: "#94a3b8", margin: "0 0 10px" }}>
                      {allGenerated
                        ? "All color variants generated with AI — each is a unique product shot."
                        : "Click 'Generate All Colors' to create AI-generated images for each color variant."}
                    </p>
                    <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                      {colors.map((c) => {
                        const imgUrl = colorImages[c.hex];
                        const isGenerating = generatingColor === c.name;
                        return (
                          <div key={c.hex} style={{ textAlign: "center" }}>
                            <div style={{
                              width: 100, height: 120, borderRadius: 8, overflow: "hidden",
                              background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center",
                              border: imgUrl ? "2px solid #10b981" : "2px dashed #d1d5db",
                            }}>
                              {imgUrl ? (
                                <img src={imgUrl} alt={c.name} style={{ width: "100%", height: "100%", objectFit: "contain" }} crossOrigin="anonymous" />
                              ) : isGenerating ? (
                                <div style={{ fontSize: "0.7rem", color: "#7b2cbf", fontWeight: 500 }}>Generating...</div>
                              ) : (
                                <div style={{ width: 24, height: 24, borderRadius: "50%", background: c.hex, border: `1px solid ${c.hex === "#FFFFFF" ? "#d1d5db" : "transparent"}` }} />
                              )}
                            </div>
                            <div style={{ fontSize: "0.7rem", fontWeight: 600, marginTop: 4, color: "#374151" }}>{c.name}</div>
                            <div style={{ fontSize: "0.6rem", color: imgUrl ? "#10b981" : "#9ca3af" }}>{imgUrl ? "✓ Generated" : c.hex}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <button type="button" onClick={() => setStep("publish")} className="btn">Continue to Publish</button>
            </div>
          )}

          {/* Step 5: Publish */}
          {step === "publish" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16, textAlign: "center" }}>
              <div style={{ fontSize: "3rem" }}>🚀</div>
              <h3 style={{ margin: 0 }}>Ready to Publish</h3>
              <p style={{ color: "#64748b", fontSize: "0.9rem" }}>
                Publishing creates an immutable version of this template. Sellers will be able to use it in the design tool.
              </p>
              <button type="button" onClick={handlePublish} disabled={loading} className="btn" style={{ fontSize: "1rem", padding: "12px 32px" }}>
                {loading ? "Publishing..." : "Publish Template v1"}
              </button>
            </div>
          )}
        </div>

        {/* Footer nav */}
        <div style={{ padding: "12px 24px", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between" }}>
          <button type="button" onClick={currentStepIndex > 0 ? () => setStep(STEPS[currentStepIndex - 1].key) : onCancel} style={{
            background: "none", border: "1px solid #e2e8f0", borderRadius: 8, padding: "6px 16px", cursor: "pointer", fontSize: "0.85rem",
          }}>
            {currentStepIndex > 0 ? "← Back" : "Cancel"}
          </button>
          <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
            Step {currentStepIndex + 1} of {STEPS.length}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Image helpers for client-side bundle derivation                    */
/* ------------------------------------------------------------------ */

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => b ? resolve(b) : reject(new Error("Blob failed")), "image/png", 1.0);
  });
}

function deriveAlphaMask(imageData: ImageData): HTMLCanvasElement {
  const { width, height, data } = imageData;
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const out = ctx.createImageData(width, height);
  for (let i = 0; i < data.length; i += 4) {
    const v = data[i + 3] > 20 ? 255 : 0;
    out.data[i] = v; out.data[i+1] = v; out.data[i+2] = v; out.data[i+3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

function derivePrintMask(imageData: ImageData): HTMLCanvasElement {
  const { width, height, data } = imageData;
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  let minX = width, maxX = 0, minY = height, maxY = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > 30) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
  const gw = maxX - minX, gh = maxY - minY;
  const px = minX + Math.round(gw * 0.18), py = minY + Math.round(gh * 0.12);
  const pw = Math.round(gw * 0.64), ph = Math.round(gh * 0.70);
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#fff";
  const r = Math.round(pw * 0.05);
  ctx.beginPath();
  ctx.moveTo(px+r, py); ctx.lineTo(px+pw-r, py);
  ctx.quadraticCurveTo(px+pw, py, px+pw, py+r);
  ctx.lineTo(px+pw, py+ph-r); ctx.quadraticCurveTo(px+pw, py+ph, px+pw-r, py+ph);
  ctx.lineTo(px+r, py+ph); ctx.quadraticCurveTo(px, py+ph, px, py+ph-r);
  ctx.lineTo(px, py+r); ctx.quadraticCurveTo(px, py, px+r, py);
  ctx.fill();
  return canvas;
}

function deriveShadowLayer(imageData: ImageData): HTMLCanvasElement {
  const { width, height, data } = imageData;
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const out = ctx.createImageData(width, height);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i+3] < 20) { out.data[i+3] = 0; continue; }
    const lum = (data[i]*0.299 + data[i+1]*0.587 + data[i+2]*0.114) / 255;
    out.data[i] = 0; out.data[i+1] = 0; out.data[i+2] = 0;
    out.data[i+3] = lum < 0.5 ? Math.round((0.5 - lum) * 2 * 80) : 0;
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

function deriveHighlightLayer(imageData: ImageData): HTMLCanvasElement {
  const { width, height, data } = imageData;
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const out = ctx.createImageData(width, height);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i+3] < 20) { out.data[i+3] = 0; continue; }
    const lum = (data[i]*0.299 + data[i+1]*0.587 + data[i+2]*0.114) / 255;
    out.data[i] = 255; out.data[i+1] = 255; out.data[i+2] = 255;
    out.data[i+3] = lum > 0.6 ? Math.round((lum - 0.6) * 2.5 * 80) : 0;
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}
