/* ------------------------------------------------------------------ *
 *  DesignSidebar — Left icon strip + floating sidebar panel            *
 * ------------------------------------------------------------------ */

import { useCallback, useState } from "react";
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
import { ClipartBrowser } from "../controls/ClipartBrowser";
import { HistoryPanel } from "../controls/HistoryPanel";
import { StorefrontPreview } from "../preview/StorefrontPreview";
import { DESIGN_TEMPLATES, TEMPLATE_CATEGORIES } from "../templates/designTemplates";
import { validateDesign } from "../engine/printValidation";
import { getViewportCopy, type EditorViewportMode } from "../viewModes";

const BRAND_COLOR = "#7b2cbf";

/* Sidebar tab types */
export type SidebarTab =
  | "colors" | "text" | "shapes" | "images" | "clipart"
  | "templates" | "layers" | "history" | "pricing" | "settings"
  | "preview" | "ai"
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

  /* Export */
  exporting: boolean;
  onExport: () => void;
  editMode?: boolean;

  /* Navigation */
  onBack?: () => void;

  /* AI */
  aiApiBase?: string;
  aiAuthToken?: string;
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
  exporting,
  onExport,
  onBack,
  aiApiBase,
  aiAuthToken,
}: DesignSidebarProps) {
  /* ---- Local state -------------------------------------------------- */
  const [templateCategory, setTemplateCategory] = useState<TemplateCategory | "all">("all");
  const [storefrontViewMode, setStorefrontViewMode] = useState<"card" | "pdp">("card");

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
    ...(aiApiBase ? [{ id: "ai" as SidebarTab, icon: "\u2726", label: "AI Generate" }] : []),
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
      {/* ========== LEFT ICON STRIP (56px) ========== */}
      <div style={{
        width: 56, flexShrink: 0,
        display: "flex", flexDirection: "column", alignItems: "center",
        padding: "12px 0", gap: 4,
        background: "rgba(255,255,255,0.72)",
        backdropFilter: panelBlur,
        borderRight: "1px solid rgba(0,0,0,0.04)",
        zIndex: 30,
      }}>
        {/* Back button */}
        {onBack && (
          <button type="button" onClick={onBack} title="Back to Products"
            style={{
              width: 40, height: 40, borderRadius: 12, border: "none",
              background: "transparent", cursor: "pointer", fontSize: "1rem",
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
        {SIDEBAR_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => toggleTab(tab.id)}
            title={tab.label}
            style={{
              width: 42, height: 42, borderRadius: 12, border: "none",
              background: activeTab === tab.id ? "linear-gradient(135deg, #7c3aed, #a855f7)" : "transparent",
              color: activeTab === tab.id ? "#fff" : "#64748b",
              cursor: "pointer",
              fontSize: tab.id === "text" ? "1.1rem" : "1rem",
              fontWeight: tab.id === "text" ? 800 : 400,
              display: "flex", alignItems: "center", justifyContent: "center",
              transition: "all 0.2s ease",
              boxShadow: activeTab === tab.id ? "0 4px 12px rgba(124,58,237,0.3)" : "none",
            }}
            onMouseEnter={(e) => { if (activeTab !== tab.id) e.currentTarget.style.background = "rgba(0,0,0,0.05)"; }}
            onMouseLeave={(e) => { if (activeTab !== tab.id) e.currentTarget.style.background = "transparent"; }}
          >
            {tab.icon}
          </button>
        ))}

        {/* Spacer */}
        <div style={{ flex: 1 }} />

        {/* Export button at bottom */}
        <button type="button" onClick={onExport} disabled={exporting} title="Finish Design"
          style={{
            width: 42, height: 42, borderRadius: 12, border: "none",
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

      {/* ========== FLOATING LEFT PANEL (280px, overlays canvas) ========== */}
      {activeTab && (
        <div style={{
          position: "absolute", left: 56, top: 0, bottom: 0, width: 280,
          background: panelBg, backdropFilter: panelBlur,
          borderRight: panelBorder, boxShadow: panelShadow,
          zIndex: 25, overflowY: "auto", padding: "16px 14px",
          display: "flex", flexDirection: "column", gap: 12,
        }}>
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
                        const objs = template.objects;
                        if (objs.length === 0) return;
                        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                        for (const o of objs) {
                          const hw = (o.width * (o.scaleX ?? 1)) / 2;
                          const hh = (o.height * (o.scaleY ?? 1)) / 2;
                          minX = Math.min(minX, o.x - hw);
                          minY = Math.min(minY, o.y - hh);
                          maxX = Math.max(maxX, o.x + hw);
                          maxY = Math.max(maxY, o.y + hh);
                        }
                        const bw = maxX - minX;
                        const bh = maxY - minY;
                        const sz = FRONT_SAFEZONE;
                        const pad = 6;
                        const scale = Math.min((sz.width - pad * 2) / bw, (sz.height - pad * 2) / bh, 1);
                        const szCx = sz.x + sz.width / 2;
                        const szCy = sz.y + sz.height / 2;
                        const bCx = (minX + maxX) / 2;
                        const bCy = (minY + maxY) / 2;
                        const fitted = objs.map((o) => ({
                          ...o,
                          x: szCx + (o.x - bCx) * scale,
                          y: szCy + (o.y - bCy) * scale,
                          width: o.width * scale,
                          height: o.height * scale,
                          ...(o.type === "text" ? { fontSize: ((o as any).fontSize ?? 24) * scale } : {}),
                        }));
                        await canvasHandle.current.loadFromJSON(JSON.stringify({ objects: fitted }));
                        onColorChange(template.tshirtColor);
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
              <section style={{ display: "grid", gap: 8, padding: 14, borderRadius: 14, background: editorMode === "focus"
                ? "linear-gradient(145deg, rgba(123,44,191,0.12), rgba(255,255,255,0.5))"
                : "rgba(0,0,0,0.02)", border: "1px solid rgba(0,0,0,0.04)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    {editorMode === "focus" ? "\u{1F3AF} Focus Mode" : "\u{1F50D} Full Mockup"}
                  </span>
                  <span style={{ padding: "3px 10px", borderRadius: 999, background: "rgba(0,0,0,0.04)", fontSize: "0.7rem", fontWeight: 700, color: "#64748b" }}>
                    {currentViewLabel} {"\u00B7"} {viewportCopy.badge}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: "0.78rem", color: "#64748b", lineHeight: 1.5 }}>{viewportCopy.helper}</p>
                <button type="button" onClick={onToggleEditorMode}
                  style={{
                    padding: "10px 14px", borderRadius: 12, border: "none",
                    background: editorMode === "focus" ? "linear-gradient(135deg, #6d28d9, #9333ea)" : "linear-gradient(135deg, #f8fafc, #eef2ff)",
                    color: editorMode === "focus" ? "#fff" : "#4c1d95",
                    fontWeight: 700, fontSize: "0.82rem", cursor: "pointer",
                    boxShadow: editorMode === "focus" ? "0 4px 12px rgba(123,44,191,0.2)" : "0 2px 8px rgba(0,0,0,0.04)",
                  }}>
                  {editorMode === "focus" ? "Show Full Mockup" : "Focus Safe Zone"}
                </button>
              </section>

              <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.04)", margin: 0 }} />

              {/* F23: Print Validation */}
              <button type="button" onClick={() => {
                const engine = canvasHandle.current?.getEngine();
                if (!engine) return;
                const results = validateDesign(engine.getObjects(), currentView, tshirtColor);
                if (results.length === 0) {
                  alert("Design passes all print checks!");
                } else {
                  const msg = results.map((r) => `[${r.severity.toUpperCase()}] ${r.message}`).join("\n");
                  alert(`Print Validation Results:\n\n${msg}`);
                }
              }}
                style={{ background: "rgba(0,0,0,0.03)", border: "1px solid rgba(0,0,0,0.06)", borderRadius: 12, padding: "9px 14px", cursor: "pointer", fontWeight: 600, fontSize: "0.8rem", color: "#d97706", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                {"\u2713"} Validate for Print
              </button>
            </div>
          )}

          {/* PREVIEW PANEL (F27/F29) */}
          {activeTab === "preview" && (
            <div style={{ display: "grid", gap: 12 }}>
              {/* Storefront preview */}
              <div>
                <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 8, display: "block" }}>
                  Storefront Preview
                </label>
                <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
                  {(["card", "pdp"] as const).map((mode) => (
                    <button key={mode} type="button" onClick={() => setStorefrontViewMode(mode)}
                      style={{
                        flex: 1, padding: "6px 10px", borderRadius: 8, border: "none",
                        background: storefrontViewMode === mode ? BRAND_COLOR : "rgba(0,0,0,0.04)",
                        color: storefrontViewMode === mode ? "#fff" : "#64748b",
                        fontSize: "0.72rem", fontWeight: 600, cursor: "pointer",
                        textTransform: "uppercase",
                      }}>
                      {mode === "card" ? "Card" : "Full Page"}
                    </button>
                  ))}
                </div>
                <div style={{ display: "flex", justifyContent: "center" }}>
                  <StorefrontPreview
                    mockupUrl={previewDesignUrl}
                    title="My Product"
                    price={pricing.salePrice}
                    colorName={TSHIRT_COLORS.find((c) => c.hex === tshirtColor)?.name ?? "Custom"}
                    storeName="My Store"
                    themeColor={BRAND_COLOR}
                    viewMode={storefrontViewMode}
                  />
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
              onImageGenerated={(dataUrl: string) => {
                const engine = canvasHandle.current;
                if (engine) {
                  engine.addImage(dataUrl, "ai-generated.png");
                  handleCanvasModified();
                }
              }}
            />
          )}
        </div>
      )}
    </>
  );
}
