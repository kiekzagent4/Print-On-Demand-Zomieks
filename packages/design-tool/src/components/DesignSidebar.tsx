/* ------------------------------------------------------------------ *
 *  DesignSidebar — Left icon strip + floating sidebar panel            *
 * ------------------------------------------------------------------ */

import { useCallback, useRef, useState } from "react";
import { enhanceForPrint } from "../engine/aiQuality";
import type {
  DesignObject,
  TextObject,
  ImageObject,
  ShapeObject,
  ShapeType,
  ImageFilters,
} from "../engine/types";
import type { HistorySnapshot } from "../controls/HistoryPanel";
import type { ClipartItem } from "../clipart/clipartLibrary";
import type { TemplateCategory } from "../templates/designTemplates";
import type { CanvasHandle } from "../canvas/DesignCanvasV2";

import { TSHIRT_COLORS, FRONT_SAFEZONE } from "../templates/tshirt";
import { ColorPicker } from "../controls/ColorPicker";
import { TextControls } from "../controls/TextControlsV2";
import { ImageUpload } from "../controls/ImageUpload";
import { LayersPanel } from "../controls/LayersPanel";
import { ShapePicker } from "../controls/ShapePicker";
import { AiGeneratePanel } from "../controls/AiGeneratePanel";
// StockPhotosPanel removed — replaced by enhanced AI panel
import { ClipartBrowser } from "../controls/ClipartBrowser";
import { HistoryPanel } from "../controls/HistoryPanel";
import { MockupPreview } from "../preview/MockupPreview";
import { DESIGN_TEMPLATES, TEMPLATE_CATEGORIES } from "../templates/designTemplates";
// printValidation available via export but not used in sidebar UI
import { getViewportCopy, type EditorViewportMode } from "../viewModes";

const BRAND_COLOR = "#7b2cbf";

/* Sidebar tab types */
export type SidebarTab =
  | "colors" | "text" | "shapes" | "images" | "clipart"
  | "templates" | "layers" | "history" | "pricing" | "settings"
  | "preview" | "ai" | "comments" | "assets"
  | null;

/* ------------------------------------------------------------------ */

export type DesignSidebarProps = {
  /* Canvas */
  canvasHandle: React.RefObject<CanvasHandle>;

  /* Tab state (controlled) */
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;

  /* T-shirt color */
  tshirtColor: string;
  onColorChange: (hex: string) => void;
  availableColors?: Array<{ name: string; hex: string }>;

  /* Sellable / preview colors */
  sellableColors: string[];
  onSellableColorsChange: React.Dispatch<React.SetStateAction<string[]>>;
  previewColor: string;
  onPreviewColorChange: (hex: string) => void;

  /* Selection */
  selectedObject: DesignObject | null;
  hasSelection: boolean;

  /* Element actions */
  onAddText: () => void;
  onAddImage: (url: string, fileName: string) => Promise<void>;
  onUpdateText: (id: string, props: Partial<Omit<TextObject, "id" | "type">>) => void;
  handleCanvasModified: () => void;

  /* Layers */
  layerObjects: DesignObject[];
  onLayerSelect: (id: string) => void;
  onLayerReorder: (id: string, dir: "up" | "down" | "top" | "bottom") => void;
  onLayerToggleVisibility: (id: string) => void;
  onLayerToggleLock: (id: string) => void;
  onLayerDelete: (id: string) => void;
  onLayerUpdate?: (id: string, props: Partial<DesignObject>) => void;
  onSelectGroup?: (groupId: string) => void;

  /* History */
  historySnapshots: HistorySnapshot[];
  historyIndex: number;
  onHistoryJumpTo: (i: number) => void;
  onHistoryStar: (i: number) => void;
  onHistoryLabel: (i: number, label: string) => void;

  /* Pricing */
  basePrice: number;
  markup: number;
  onMarkupChange: (value: number) => void;
  pricing: { salePrice: number; profit: number; fee: number; shipping: number };
  platformFeePercent: number;

  /* Settings */
  editorMode: EditorViewportMode;
  onToggleEditorMode: () => void;
  currentView: "front" | "back";

  /* Preview (F27/F29) */
  previewDesignUrl: string | null;
  splitViewVisible: boolean;
  onSplitViewToggle: () => void;
  mockupImages?: Record<string, string> | null;
  safezones?: Record<string, { x: number; y: number; width: number; height: number }> | null;

  /* Export */
  exporting: boolean;
  onExport: () => void;
  editMode?: boolean;

  /* Navigation */
  onBack?: () => void;

  /* AI */
  aiApiBase?: string;
  aiAuthToken?: string;
  aiTokenRefresh?: () => Promise<string | null>;

  /* Mobile */
  isMobile?: boolean;
};

/* ------------------------------------------------------------------ */

export function DesignSidebar({
  canvasHandle,
  activeTab,
  onTabChange,
  tshirtColor,
  onColorChange,
  availableColors,
  sellableColors,
  onSellableColorsChange,
  previewColor,
  onPreviewColorChange,
  selectedObject,
  hasSelection,
  onAddText,
  onAddImage,
  onUpdateText,
  handleCanvasModified,
  layerObjects,
  onLayerSelect,
  onLayerReorder,
  onLayerToggleVisibility,
  onLayerToggleLock,
  onLayerDelete,
  onLayerUpdate,
  onSelectGroup,
  historySnapshots,
  historyIndex,
  onHistoryJumpTo,
  onHistoryStar,
  onHistoryLabel,
  basePrice,
  markup,
  onMarkupChange,
  pricing,
  platformFeePercent,
  editorMode,
  onToggleEditorMode,
  currentView,
  previewDesignUrl,
  splitViewVisible,
  onSplitViewToggle,
  mockupImages,
  safezones,
  exporting,
  onExport,
  onBack,
  aiApiBase,
  aiAuthToken,
  aiTokenRefresh,
  isMobile = false,
}: DesignSidebarProps) {
  /* ---- Local state -------------------------------------------------- */
  const [templateCategory, setTemplateCategory] = useState<TemplateCategory | "all">("all");
  const [showAiGallery, setShowAiGallery] = useState(false);
  const [aiGalleryImages, setAiGalleryImages] = useState<Array<{ dataUrl: string; prompt: string }>>([]);

  const toggleTab = useCallback((tab: SidebarTab) => {
    onTabChange(activeTab === tab ? null : tab);
  }, [activeTab, onTabChange]);

  /* ---- Buyer colors ------------------------------------------------- */
  const BUYER_COLORS = (availableColors && availableColors.length > 0)
    ? availableColors
    : [
        { name: "White", hex: "#FFFFFF" },
        { name: "Black", hex: "#1A1A1A" },
      ];

  /* ---- Sidebar tab definitions -------------------------------------- */
  const SIDEBAR_TABS: Array<{ id: SidebarTab; icon: string; label: string }> = [
    { id: "ai", icon: "\u{1F9E0}", label: "AI Design" },
    { id: "colors", icon: "\u{1F3A8}", label: "Colors" },
    { id: "text", icon: "T", label: "Text" },
    { id: "shapes", icon: "\u25C6", label: "Shapes" },
    { id: "images", icon: "\u{1F5BC}", label: "Images" },
    { id: "clipart", icon: "\u273F", label: "Clipart" },
    { id: "templates", icon: "\u{1F4CB}", label: "Templates" },
    { id: "layers", icon: "\u2630", label: "Layers" },
    { id: "history", icon: "\u21BB", label: "History" },
    { id: "pricing", icon: "\u{1F4B0}", label: "Pricing" },
    { id: "settings", icon: "\u2699", label: "Settings" },
    { id: "preview", icon: "\u{1F441}", label: "Preview" },
    { id: "comments", icon: "\u{1F4AC}", label: "Comments" },
    { id: "assets", icon: "\u{1F4E6}", label: "My Assets" },
  ];

  /* ---- Styling constants -------------------------------------------- */
  const panelBg = "rgba(255,255,255,0.88)";
  const panelBorder = "1px solid rgba(0,0,0,0.06)";
  const panelShadow = "0 8px 32px rgba(0,0,0,0.08)";
  const panelBlur = "blur(20px) saturate(1.6)";

  const viewportCopy = getViewportCopy(editorMode);
  const currentViewLabel = currentView === "front" ? "Front" : "Back";

  /* ---- Render ------------------------------------------------------- */
  return (
    <>
      {/* ========== LEFT ICON STRIP (48px) — hidden on mobile ========== */}
      {!isMobile && (
      <div className="dt-icon-strip" style={{
        width: 48, flexShrink: 0,
        display: "flex", flexDirection: "column", alignItems: "center",
        padding: "8px 0", gap: 2,
        background: "rgba(255,255,255,0.82)",
        backdropFilter: panelBlur,
        borderRight: "1px solid rgba(0,0,0,0.04)",
        zIndex: 30,
      }}>
        {/* Back button */}
        {onBack && (
          <button type="button" onClick={onBack} title="Back to Products"
            style={{
              width: 34, height: 34, borderRadius: 10, border: "none",
              background: "transparent", cursor: "pointer", fontSize: "0.9rem",
              display: "flex", alignItems: "center", justifyContent: "center",
              color: "#64748b", marginBottom: 8, transition: "all 0.15s",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(0,0,0,0.05)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
          >
            {"\u2190"}
          </button>
        )}

        {/* Tool tabs */}
        {SIDEBAR_TABS.map((tab) => {
          const isAi = tab.id === "ai";
          const isActive = activeTab === tab.id;
          return (
          <button
            key={tab.id}
            type="button"
            onClick={() => toggleTab(tab.id)}
            title={tab.label}
            style={{
              width: isAi ? 40 : 36, height: isAi ? 40 : 36, borderRadius: 10,
              border: isAi && !isActive ? "1.5px solid rgba(124,58,237,0.3)" : "none",
              background: isActive
                ? "linear-gradient(135deg, #7c3aed, #a855f7)"
                : isAi ? "linear-gradient(135deg, rgba(124,58,237,0.08), rgba(168,85,247,0.12))" : "transparent",
              color: isActive ? "#fff" : isAi ? "#7c3aed" : "#64748b",
              cursor: "pointer",
              fontSize: isAi ? "1.1rem" : tab.id === "text" ? "1rem" : "0.9rem",
              fontWeight: tab.id === "text" ? 800 : isAi ? 600 : 400,
              display: "flex", alignItems: "center", justifyContent: "center",
              transition: "all 0.15s ease",
              boxShadow: isActive ? "0 2px 8px rgba(124,58,237,0.25)" : isAi ? "0 1px 4px rgba(124,58,237,0.12)" : "none",
              marginBottom: isAi ? 4 : 0,
            }}
            onMouseEnter={(e) => { if (!isActive) { e.currentTarget.style.background = isAi ? "linear-gradient(135deg, rgba(124,58,237,0.15), rgba(168,85,247,0.2))" : "rgba(123,44,191,0.08)"; } if (!activeTab) onTabChange(tab.id); }}
            onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = isAi ? "linear-gradient(135deg, rgba(124,58,237,0.08), rgba(168,85,247,0.12))" : "transparent"; }}
          >
            {tab.icon}
          </button>
          );
        })}

        {/* AI Gallery mini-button — removed, all AI images now in main AI Designs tab */}
        {false && aiGalleryImages.length > 0 && (
          <button type="button" onClick={() => setShowAiGallery(!showAiGallery)}
            title={`AI Gallery (${aiGalleryImages.length} designs)`}
            style={{
              width: 36, height: 36, borderRadius: 10, border: showAiGallery ? "2px solid #7c3aed" : "1px solid #e5e7eb",
              background: showAiGallery ? "#f5f3ff" : "#fff",
              color: "#7c3aed", cursor: "pointer",
              fontSize: "0.65rem", fontWeight: 700,
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
              position: "relative",
            }}
          >
            {"\u{1F5BC}"}
            <span style={{
              position: "absolute", top: -4, right: -4,
              width: 16, height: 16, borderRadius: "50%",
              background: "#7c3aed", color: "#fff",
              fontSize: "0.5rem", fontWeight: 800,
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              {aiGalleryImages.length}
            </span>
          </button>
        )}

        {/* Spacer */}
        <div style={{ flex: 1 }} />

        {/* Export button at bottom */}
        <button type="button" onClick={onExport} disabled={exporting} title="Finish Design"
          style={{
            width: 36, height: 36, borderRadius: 10, border: "none",
            background: exporting ? "#94a3b8" : "linear-gradient(135deg, #16a34a, #22c55e)",
            color: "#fff", cursor: exporting ? "wait" : "pointer",
            fontSize: "0.85rem", fontWeight: 700,
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: "0 4px 12px rgba(22,163,74,0.25)",
          }}
        >
          {"\u2713"}
        </button>
      </div>
      )}

      {/* ========== AI GALLERY POPUP — removed, all images in main AI tab ========== */}
      {false && showAiGallery && aiGalleryImages.length > 0 && (
        <div style={{
          position: "absolute", left: isMobile ? 0 : 48, top: isMobile ? "auto" : "50%",
          transform: isMobile ? "none" : "translateY(-50%)",
          bottom: isMobile ? 64 : "auto",
          width: isMobile ? "100%" : 200, maxHeight: 320, overflowY: "auto",
          background: "rgba(255,255,255,0.95)", backdropFilter: "blur(12px)",
          borderRadius: 12, border: "1px solid rgba(0,0,0,0.08)",
          boxShadow: "0 8px 32px rgba(0,0,0,0.12)", zIndex: 200,
          padding: 8,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569" }}>AI Designs ({aiGalleryImages.length})</span>
            <button type="button" onClick={() => setShowAiGallery(false)}
              style={{ border: "none", background: "transparent", fontSize: "1rem", cursor: "pointer", color: "#94a3b8" }}>
              {"\u00D7"}
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
            {aiGalleryImages.map((img, idx) => (
              <div key={idx} style={{ borderRadius: 6, overflow: "hidden", border: "1px solid #e5e7eb", cursor: "pointer" }}
                onClick={() => {
                  const engine = canvasHandle.current;
                  if (engine) {
                    engine.addImage(img.dataUrl, "ai-design.png").then(() => {
                      handleCanvasModified();
                    }).catch(() => {});
                  }
                }}
                title="Click to place on canvas"
              >
                <img src={img.dataUrl} alt={img.prompt} style={{ width: "100%", aspectRatio: "1", objectFit: "cover", display: "block" }} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========== FLOATING LEFT PANEL (280px, overlays canvas) ========== */}
      {activeTab && (
        <div className="dt-left-panel" style={{
            position: isMobile ? "fixed" : "absolute",
          left: isMobile ? 0 : 48,
          right: isMobile ? 0 : "auto",
          top: isMobile ? "auto" : 0,
          bottom: isMobile ? 64 : 0,
          width: isMobile ? "auto" : 280,
          maxHeight: isMobile ? "70vh" : "none",
          background: panelBg, backdropFilter: panelBlur,
          borderRight: isMobile ? "none" : panelBorder, boxShadow: panelShadow,
          zIndex: isMobile ? 50 : 25, overflowY: "auto", padding: isMobile ? "12px 14px" : "16px 14px",
          display: "flex", flexDirection: "column", gap: isMobile ? 8 : 12,
          borderRadius: isMobile ? "16px 16px 0 0" : undefined,
          borderTop: isMobile ? "1px solid rgba(0,0,0,0.08)" : undefined,
        }}>
          {/* Mobile drag handle */}
          {isMobile && (
            <div
              onClick={() => onTabChange(null)}
              style={{ display: "flex", justifyContent: "center", padding: "4px 0 8px", cursor: "pointer" }}
            >
              <div style={{ width: 36, height: 4, borderRadius: 2, background: "rgba(0,0,0,0.15)" }} />
            </div>
          )}

          {/* Panel header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
            <span style={{ fontWeight: 700, fontSize: "0.9rem", color: "#1e293b" }}>
              {SIDEBAR_TABS.find((t) => t.id === activeTab)?.label}
            </span>
            <button type="button" onClick={() => onTabChange(null)}
              style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", fontSize: "1.1rem", padding: 4 }}>
              {"\u00D7"}
            </button>
          </div>

          {/* COLORS PANEL */}
          {activeTab === "colors" && (
            <>
              <ColorPicker selectedColor={tshirtColor} onColorChange={onColorChange} availableColors={availableColors} />
              <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "4px 0" }} />
              <div style={{ display: "grid", gap: 6 }}>
                <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Colors to Sell
                </label>
                {BUYER_COLORS.map((c) => (
                  <label key={c.hex} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.82rem", cursor: "pointer", padding: "4px 6px", borderRadius: 6 }}>
                    <input type="checkbox" checked={sellableColors.includes(c.hex)}
                      onChange={(e) => {
                        if (e.target.checked) onSellableColorsChange((prev) => [...prev, c.hex]);
                        else if (sellableColors.length > 1) {
                          const next = sellableColors.filter((h) => h !== c.hex);
                          onSellableColorsChange(next);
                          if (previewColor === c.hex) onPreviewColorChange(next[0]);
                        }
                      }}
                      style={{ accentColor: BRAND_COLOR }}
                    />
                    <span style={{ width: 20, height: 20, borderRadius: 5, background: c.hex, border: "1.5px solid #cbd5e1", display: "inline-block" }} />
                    {c.name}
                  </label>
                ))}
              </div>
              <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "4px 0" }} />
              <div style={{ display: "grid", gap: 6 }}>
                <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Website Preview Color
                </label>
                {BUYER_COLORS.filter((c) => sellableColors.includes(c.hex)).map((c) => (
                  <label key={c.hex} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.82rem", cursor: "pointer", padding: "4px 6px", borderRadius: 6 }}>
                    <input type="radio" name="previewColor" checked={previewColor === c.hex}
                      onChange={() => onPreviewColorChange(c.hex)} style={{ accentColor: BRAND_COLOR }} />
                    <span style={{ width: 20, height: 20, borderRadius: 5, background: c.hex, border: "1.5px solid #cbd5e1", display: "inline-block" }} />
                    {c.name}
                  </label>
                ))}
              </div>
            </>
          )}

          {/* TEXT PANEL */}
          {activeTab === "text" && (
            <>
              <TextControls
                selectedObject={selectedObject}
                onAddText={onAddText}
                onModified={handleCanvasModified}
                onUpdateText={onUpdateText}
              />
              {selectedObject?.type === "text" && (
                <>
                  <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "4px 0" }} />
                  <div style={{ display: "grid", gap: 8 }}>
                    <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.06em", display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: "0.9rem" }}>{"\u2312"}</span> Text Curve
                    </label>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <input type="range" min={-500} max={500} step={10}
                        value={(selectedObject as TextObject).arcRadius ?? 0}
                        onChange={(e) => { onUpdateText(selectedObject.id, { arcRadius: Number(e.target.value) }); handleCanvasModified(); }}
                        style={{ flex: 1, cursor: "pointer", accentColor: BRAND_COLOR }}
                      />
                      <span style={{ fontSize: "0.72rem", color: "#475569", minWidth: 36, textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                        {(selectedObject as TextObject).arcRadius ?? 0}
                      </span>
                      {(selectedObject as TextObject).arcRadius !== 0 && (
                        <button type="button" onClick={() => { onUpdateText(selectedObject.id, { arcRadius: 0 }); handleCanvasModified(); }}
                          style={{ background: "rgba(0,0,0,0.04)", border: "none", borderRadius: 8, padding: "3px 10px", cursor: "pointer", fontSize: "0.7rem", color: "#64748b" }}>
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* SHAPES PANEL */}
          {activeTab === "shapes" && (
            <ShapePicker onAddShape={(shapeType: ShapeType) => {
              canvasHandle.current?.addShape(shapeType);
              handleCanvasModified();
            }} />
          )}

          {/* IMAGES PANEL */}
          {activeTab === "images" && (
            <ImageUpload onAddImage={onAddImage} />
          )}

          {/* LAYERS PANEL */}
          {activeTab === "layers" && (
            <LayersPanel
              objects={layerObjects}
              selectedId={selectedObject?.id ?? null}
              onSelect={onLayerSelect}
              onReorder={onLayerReorder}
              onToggleVisibility={onLayerToggleVisibility}
              onToggleLock={onLayerToggleLock}
              onDelete={onLayerDelete}
              onUpdate={onLayerUpdate}
              onSelectGroup={onSelectGroup}
            />
          )}

          {/* CLIPART PANEL */}
          {activeTab === "clipart" && (
            <ClipartBrowser onInsert={(item: ClipartItem) => {
              const engine = canvasHandle.current?.getEngine();
              if (!engine) return;
              engine.addShape("badge", { fill: "#475569", width: 100, height: 100, svgPath: item.svgPath });
              handleCanvasModified();
            }} />
          )}

          {/* TEMPLATES PANEL */}
          {activeTab === "templates" && (
            <div style={{ display: "grid", gap: 10 }}>
              {/* Category filters */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                <button type="button" onClick={() => setTemplateCategory("all")}
                  style={{ padding: "4px 10px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)", background: templateCategory === "all" ? BRAND_COLOR : "#fff", color: templateCategory === "all" ? "#fff" : "#64748b", cursor: "pointer", fontSize: "0.7rem", fontWeight: 600 }}>
                  All
                </button>
                {TEMPLATE_CATEGORIES.map((cat) => (
                  <button key={cat.id} type="button" onClick={() => setTemplateCategory(cat.id)}
                    style={{ padding: "4px 10px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)", background: templateCategory === cat.id ? BRAND_COLOR : "#fff", color: templateCategory === cat.id ? "#fff" : "#64748b", cursor: "pointer", fontSize: "0.7rem", fontWeight: 600 }}>
                    {cat.label}
                  </button>
                ))}
              </div>
              {/* Template grid */}
              <div style={{ display: "grid", gap: 6 }}>
                {DESIGN_TEMPLATES
                  .filter((t) => templateCategory === "all" || t.category === templateCategory)
                  .map((template) => (
                    <button key={template.id} type="button"
                      onClick={async () => {
                        if (!canvasHandle.current) return;
                        const engine = canvasHandle.current.getEngine();
                        if (!engine) return;
                        const objs = template.objects;
                        if (objs.length === 0) return;

                        // Step 0: Ensure template fonts are loaded before measuring
                        const fontFamilies = new Set<string>();
                        for (const o of objs) {
                          if (o.type === "text" && "fontFamily" in o) {
                            fontFamilies.add((o as any).fontFamily);
                          }
                        }
                        if (typeof document !== "undefined" && document.fonts && fontFamilies.size > 0) {
                          const fontLoads = [...fontFamilies].map((f) =>
                            document.fonts.load(`16px ${f}`).catch(() => {}),
                          );
                          await Promise.all(fontLoads);
                        }

                        // Step 1: Load raw template objects (text gets correctly measured by engine)
                        const rawObjs = objs.map((o) => ({ ...o, id: o.id + "-" + Date.now() }));
                        await canvasHandle.current.loadFromJSON(JSON.stringify({ objects: rawObjs }));

                        // Step 1b: Re-measure text now that fonts are loaded
                        engine.remeasureAllText();

                        // Step 2: Compute bounding box from *measured* objects (actual text widths)
                        const loaded = engine.getObjects();
                        if (loaded.length === 0) return;
                        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                        for (const o of loaded) {
                          const hw = (o.width * o.scaleX) / 2;
                          const hh = (o.height * o.scaleY) / 2;
                          minX = Math.min(minX, o.x - hw);
                          minY = Math.min(minY, o.y - hh);
                          maxX = Math.max(maxX, o.x + hw);
                          maxY = Math.max(maxY, o.y + hh);
                        }
                        const bw = maxX - minX || 1;
                        const bh = maxY - minY || 1;
                        const sz = FRONT_SAFEZONE;
                        const pad = 8;
                        // Scale to fit within safezone; never enlarge
                        const scale = Math.min((sz.width - pad * 2) / bw, (sz.height - pad * 2) / bh, 1);
                        const szCx = sz.x + sz.width / 2;
                        const szCy = sz.y + sz.height / 2;
                        const bCx = (minX + maxX) / 2;
                        const bCy = (minY + maxY) / 2;
                        // Step 3: Reposition & scale objects in place
                        for (const o of loaded) {
                          o.x = szCx + (o.x - bCx) * scale;
                          o.y = szCy + (o.y - bCy) * scale;
                          o.scaleX *= scale;
                          o.scaleY *= scale;
                        }
                        engine.markDirty();
                        handleCanvasModified();
                      }}
                      style={{
                        padding: "10px 12px", borderRadius: 10, border: "1px solid rgba(0,0,0,0.06)",
                        background: "#fff", cursor: "pointer", textAlign: "left",
                        display: "grid", gap: 2, transition: "all 0.15s ease",
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; e.currentTarget.style.background = "rgba(123,44,191,0.03)"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.06)"; e.currentTarget.style.background = "#fff"; }}
                    >
                      <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "#1e293b" }}>{template.name}</span>
                      <span style={{ fontSize: "0.68rem", color: "#94a3b8" }}>{template.description}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                        <span style={{ width: 14, height: 14, borderRadius: 3, background: template.tshirtColor, border: "1px solid rgba(0,0,0,0.1)", display: "inline-block" }} />
                        <span style={{ fontSize: "0.6rem", color: "#94a3b8", textTransform: "capitalize" }}>{template.category}</span>
                      </div>
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* HISTORY PANEL */}
          {activeTab === "history" && (
            <HistoryPanel
              snapshots={historySnapshots}
              currentIndex={historyIndex}
              onJumpTo={onHistoryJumpTo}
              onStar={onHistoryStar}
              onLabel={onHistoryLabel}
            />
          )}

          {/* PRICING PANEL */}
          {activeTab === "pricing" && (
            <div style={{ display: "grid", gap: 10 }}>
              <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em", display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: "1rem" }}>{"\u{1F4B0}"}</span> Markup (R)
              </label>
              <input type="number" min={0} value={markup}
                onChange={(e) => onMarkupChange(Number(e.target.value))}
                style={{ border: "1px solid rgba(0,0,0,0.08)", borderRadius: 12, padding: "10px 12px", fontSize: "0.85rem", width: "100%", boxSizing: "border-box", background: "#fff" }}
              />
              <div style={{ fontSize: "0.8rem", color: "#64748b", display: "grid", gap: 5, padding: "10px 12px", background: "rgba(0,0,0,0.02)", borderRadius: 12 }}>
                <span>Base cost: <strong>R{basePrice.toFixed(2)}</strong></span>
                <span>Sale price: <strong>R{pricing.salePrice.toFixed(2)}</strong></span>
                <span style={{ color: "#94a3b8", fontSize: "0.75rem" }}>+ R{pricing.shipping.toFixed(2)} shipping (buyer pays)</span>
                <span style={{ color: "#94a3b8", fontSize: "0.75rem" }}>Platform fee: R{pricing.fee.toFixed(2)} ({platformFeePercent}% of markup)</span>
                <span style={{ color: "#16a34a", fontWeight: 700, fontSize: "0.85rem", background: "rgba(22,163,74,0.06)", padding: "5px 10px", borderRadius: 10, marginTop: 2 }}>
                  Your profit: R{pricing.profit.toFixed(2)}
                </span>
              </div>
            </div>
          )}

          {/* SETTINGS PANEL */}
          {activeTab === "settings" && (
            <div style={{ display: "grid", gap: 12 }}>
              <div style={{ padding: "12px 14px", background: "rgba(124,58,237,0.04)", borderRadius: 10, border: "1px solid rgba(124,58,237,0.1)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <span style={{ fontSize: "1rem" }}>{editorMode === "focus" ? "\uD83C\uDFAF" : "\uD83D\uDD0D"}</span>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#475569", textTransform: "uppercase" }}>
                    {editorMode === "focus" ? "Focus Mode" : "Full Mockup"}
                  </span>
                  <span style={{ fontSize: "0.65rem", color: "#94a3b8", marginLeft: "auto" }}>
                    {currentViewLabel} · {viewportCopy.badge}
                  </span>
                </div>
                <p style={{ margin: "0 0 10px", fontSize: "0.72rem", color: "#64748b", lineHeight: 1.5 }}>
                  {viewportCopy.helper}
                </p>
                <button type="button" onClick={onToggleEditorMode}
                  style={{
                    width: "100%", padding: "8px 14px", borderRadius: 8, border: "none",
                    background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff",
                    fontWeight: 700, fontSize: "0.78rem", cursor: "pointer",
                    boxShadow: "0 2px 8px rgba(124,58,237,0.25)",
                  }}>
                  {viewportCopy.toggleLabel}
                </button>
              </div>
              <p style={{ margin: 0, fontSize: "0.68rem", color: "#94a3b8", lineHeight: 1.5, fontStyle: "italic" }}>
                Tip: You can also toggle this from the toolbar above the canvas.
              </p>
            </div>
          )}

          {/* PREVIEW PANEL (F27/F29) */}
          {activeTab === "preview" && (
            <div style={{ display: "grid", gap: 12 }}>
              {/* Storefront preview — live mockup */}
              <div>
                <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 8, display: "block" }}>
                  Storefront Preview
                </label>
                <div style={{
                  width: 220, margin: "0 auto", borderRadius: 14, overflow: "hidden",
                  border: "1px solid rgba(0,0,0,0.08)", background: "#fff",
                  boxShadow: "0 4px 16px rgba(0,0,0,0.06)",
                }}>
                  {/* Live mockup preview */}
                  <div style={{ display: "flex", justifyContent: "center", padding: 8, background: "#f8fafc" }}>
                    <MockupPreview
                      designImageUrl={previewDesignUrl}
                      tshirtColor={tshirtColor}
                      width={204}
                      sideView={currentView}
                      mockupImageUrl={mockupImages?.[`${currentView}|${tshirtColor.toLowerCase()}`] ?? null}
                      safezone={safezones?.[currentView] ?? null}
                    />
                  </div>
                  {/* Product info */}
                  <div style={{ padding: "10px 12px" }}>
                    <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#1e293b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      My Product
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                      <span style={{ fontSize: "0.85rem", fontWeight: 700, color: BRAND_COLOR }}>
                        R{pricing.salePrice.toFixed(2)}
                      </span>
                      <span style={{ fontSize: "0.6rem", color: "#94a3b8" }}>{TSHIRT_COLORS.find((c) => c.hex === tshirtColor)?.name ?? "Custom"}</span>
                    </div>
                  </div>
                </div>
              </div>

              <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.04)", margin: 0 }} />

              {/* Split-view toggle */}
              <div>
                <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 8, display: "block" }}>
                  Live Preview Panel
                </label>
                <button type="button" onClick={onSplitViewToggle}
                  style={{
                    width: "100%", padding: "10px 14px", borderRadius: 10, border: "none",
                    background: splitViewVisible ? "linear-gradient(135deg, #6d28d9, #9333ea)" : "rgba(0,0,0,0.04)",
                    color: splitViewVisible ? "#fff" : "#475569",
                    fontWeight: 600, fontSize: "0.8rem", cursor: "pointer",
                    boxShadow: splitViewVisible ? "0 4px 12px rgba(124,58,237,0.2)" : "none",
                  }}>
                  {splitViewVisible ? "Hide Live Preview" : "Show Live Preview"}
                </button>
                <p style={{ fontSize: "0.7rem", color: "#94a3b8", margin: "6px 0 0", lineHeight: 1.4 }}>
                  Shows a floating mockup that updates in real-time as you edit.
                </p>
              </div>
            </div>
          )}

          {/* AI GENERATE PANEL */}
          {activeTab === "ai" && aiApiBase && (
            <AiGeneratePanel
              apiBase={aiApiBase}
              authToken={aiAuthToken || ""}
              onTokenRefresh={aiTokenRefresh}
              onImageGenerated={async (dataUrl: string, placement?: { x: number; y: number; width: number; height: number }) => {
                const engine = canvasHandle.current;
                if (!engine) return;

                // Enhancement 1: Auto-enhance PNG AI images for print quality
                // SVG images don't need enhancement (already vector/print-ready)
                let finalDataUrl = dataUrl;
                if (!dataUrl.startsWith("data:image/svg")) {
                  try {
                    // Convert data URL / blob URL to blob for enhancement
                    const response = await fetch(dataUrl);
                    const originalBlob = await response.blob();
                    const result = await enhanceForPrint(originalBlob);
                    finalDataUrl = URL.createObjectURL(result.blob);
                    console.log(`[AI] Enhanced: ${result.originalDpi} DPI → ${result.finalDpi} DPI${result.upscaled ? " (upscaled 2x)" : ""}`);
                  } catch {
                    // Enhancement failed — use original image
                    finalDataUrl = dataUrl;
                  }
                }

                engine.addImage(finalDataUrl, "ai-generated.png").then(() => {
                  handleCanvasModified();
                }).catch(() => { /* ignore load errors */ });

                // Track in AI gallery for quick re-access
                setAiGalleryImages((prev) => {
                  if (prev.some((p) => p.dataUrl === dataUrl)) return prev;
                  return [{ dataUrl, prompt: "AI Generated" }, ...prev].slice(0, 20);
                });
              }}
            />
          )}

          {/* #19: Comments panel */}
          {activeTab === "comments" && (
            <div style={{ padding: "0 2px" }}>
              <div style={{ textAlign: "center", padding: 16, color: "#94a3b8", fontSize: "0.78rem" }}>
                Open the Comments panel from the sidebar to add and manage design comments.
                Comments are placed directly on the canvas.
              </div>
            </div>
          )}

          {/* #17: Asset Library / Saved Templates */}
          {activeTab === "assets" && (
            <div style={{ padding: "0 2px" }}>
              <div style={{ textAlign: "center", padding: 16, color: "#94a3b8", fontSize: "0.78rem" }}>
                Open the Asset Library from the sidebar to save and load design templates.
              </div>
            </div>
          )}


        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ *
 *  Design Hub — Marketplace panel (inline)                            *
 * ------------------------------------------------------------------ */

type MarketplaceItem = {
  id: string;
  name: string;
  description: string;
  category: string;
  previewImageUrl: string | null;
  price: number;
  salesCount: number;
  sellerName: string;
  createdAt: string;
};

function DesignHubPanel({ apiBase, authToken }: { apiBase: string; authToken: string }) {
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [sort, setSort] = useState("popular");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loaded, setLoaded] = useState(false);

  const fetchDesigns = useCallback(async (cursor: string | null, append: boolean) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ sort, limit: "20" });
      if (category) params.set("category", category);
      if (search.trim()) params.set("q", search.trim());
      if (cursor) params.set("cursor", cursor);

      const res = await fetch(`${apiBase}/marketplace/designs?${params}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items: MarketplaceItem[]; nextCursor: string | null; hasMore: boolean };
      setItems((prev) => (append ? [...prev, ...data.items] : data.items));
      setNextCursor(data.nextCursor);
      setHasMore(data.hasMore);
      setLoaded(true);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  }, [apiBase, authToken, sort, category, search]);

  // Load on mount and when filters change
  const prevFilters = useRef("");
  const filterKey = `${sort}:${category}:${search}`;
  if (filterKey !== prevFilters.current) {
    prevFilters.current = filterKey;
    // Reset and fetch
    if (loaded || !prevFilters.current) {
      // Schedule fetch after render
      setTimeout(() => fetchDesigns(null, false), 0);
    }
  }
  if (!loaded && prevFilters.current === filterKey) {
    // Initial load
    setTimeout(() => fetchDesigns(null, false), 0);
  }

  const handlePurchase = useCallback(async (item: MarketplaceItem) => {
    setPurchasing(item.id);
    setMessage("");
    try {
      const res = await fetch(`${apiBase}/marketplace/designs/${item.id}/purchase`, {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}`, "Content-Type": "application/json" },
        body: "{}",
      });
      const data = (await res.json()) as { product?: { id: string; name: string }; error?: string };
      if (!res.ok) {
        setMessage(data.error || "Purchase failed.");
      } else {
        setMessage(`"${item.name}" added to your Products!`);
        // Remove from list
        setItems((prev) => prev.filter((i) => i.id !== item.id));
      }
    } catch {
      setMessage("Network error. Please try again.");
    } finally {
      setPurchasing(null);
    }
  }, [apiBase, authToken]);

  const CATEGORIES = ["", "general", "vintage", "minimalist", "typography", "graphic", "retro", "sports", "streetwear", "nature", "motivational"];
  const BRAND = "#7b2cbf";

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {/* Search */}
      <input
        type="text" value={search} onChange={(e) => setSearch(e.target.value)}
        placeholder="Search designs..."
        style={{ width: "100%", padding: "8px 12px", borderRadius: 10, border: "1px solid rgba(0,0,0,0.08)", fontSize: "0.82rem", background: "#fff", boxSizing: "border-box" }}
      />

      {/* Sort */}
      <div style={{ display: "flex", gap: 4 }}>
        {(["popular", "newest", "price_asc", "price_desc"] as const).map((s) => (
          <button key={s} type="button" onClick={() => setSort(s)}
            style={{ flex: 1, padding: "4px 6px", borderRadius: 6, border: "none", background: sort === s ? BRAND : "rgba(0,0,0,0.04)", color: sort === s ? "#fff" : "#64748b", fontSize: "0.62rem", fontWeight: 600, cursor: "pointer" }}>
            {s === "popular" ? "Hot" : s === "newest" ? "New" : s === "price_asc" ? "R\u2191" : "R\u2193"}
          </button>
        ))}
      </div>

      {/* Categories */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
        {CATEGORIES.map((c) => (
          <button key={c || "all"} type="button" onClick={() => setCategory(c)}
            style={{ padding: "3px 8px", borderRadius: 6, border: "1px solid rgba(0,0,0,0.06)", background: category === c ? BRAND : "#fff", color: category === c ? "#fff" : "#64748b", fontSize: "0.62rem", fontWeight: 600, cursor: "pointer" }}>
            {c || "All"}
          </button>
        ))}
      </div>

      {/* Message */}
      {message && (
        <div style={{ fontSize: "0.75rem", padding: "6px 10px", borderRadius: 8, background: message.includes("added") ? "rgba(22,163,74,0.08)" : "rgba(220,38,38,0.06)", color: message.includes("added") ? "#16a34a" : "#dc2626" }}>
          {message}
        </div>
      )}

      {/* Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}>
        {items.map((item) => (
          <div key={item.id} style={{
            borderRadius: 10, border: "1px solid rgba(0,0,0,0.06)", background: "#fff", overflow: "hidden",
          }}>
            {/* Preview image */}
            {item.previewImageUrl && (
              <div style={{ width: "100%", aspectRatio: "1", background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                <img src={item.previewImageUrl.startsWith("http") ? item.previewImageUrl : `${apiBase}${item.previewImageUrl}`}
                  alt={item.name} loading="lazy"
                  style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>
            )}
            {/* Info */}
            <div style={{ padding: "8px 10px" }}>
              <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#1e293b", marginBottom: 2 }}>{item.name}</div>
              <div style={{ fontSize: "0.65rem", color: "#94a3b8", marginBottom: 4 }}>by {item.sellerName} · {item.salesCount} sold</div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontWeight: 700, color: BRAND, fontSize: "0.85rem" }}>
                  {item.price > 0 ? `R${(item.price / 100).toFixed(2)}` : "Free"}
                </span>
                <button type="button" onClick={() => handlePurchase(item)} disabled={purchasing === item.id}
                  style={{
                    padding: "5px 12px", borderRadius: 8, border: "none",
                    background: purchasing === item.id ? "#94a3b8" : "linear-gradient(135deg, #7c3aed, #a855f7)",
                    color: "#fff", fontWeight: 600, fontSize: "0.7rem", cursor: purchasing === item.id ? "wait" : "pointer",
                  }}>
                  {purchasing === item.id ? "..." : item.price > 0 ? "Buy" : "Get"}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ display: "flex", justifyContent: "center", padding: 16 }}>
          <div style={{ width: 22, height: 22, border: "2px solid #e5e7eb", borderTopColor: BRAND, borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
        </div>
      )}

      {/* Load more */}
      {hasMore && !loading && items.length > 0 && (
        <button type="button" onClick={() => fetchDesigns(nextCursor, true)}
          style={{ padding: "8px 14px", borderRadius: 8, border: "none", background: "rgba(0,0,0,0.04)", color: "#475569", fontWeight: 600, fontSize: "0.78rem", cursor: "pointer" }}>
          Load More
        </button>
      )}

      {/* Empty */}
      {!loading && loaded && items.length === 0 && (
        <div style={{ textAlign: "center", padding: 20, color: "#94a3b8", fontSize: "0.78rem" }}>
          No designs available yet. Be the first to sell on Design Hub!
        </div>
      )}
    </div>
  );
}

