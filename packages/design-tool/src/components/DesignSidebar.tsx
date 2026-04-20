/* ------------------------------------------------------------------ *
 *  DesignSidebar — Left icon strip + floating sidebar panel            *
 * ------------------------------------------------------------------ */

import { useCallback, useRef, useState } from "react";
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
import { ClipartBrowser } from "../controls/ClipartBrowser";
import { MockupPreview } from "../preview/MockupPreview";
import { ProfitDisplay } from "./ProfitDisplay";
import { DESIGN_TEMPLATES, TEMPLATE_CATEGORIES } from "../templates/designTemplates";
// printValidation available via export but not used in sidebar UI
import { getViewportCopy, type EditorViewportMode } from "../viewModes";

const BRAND_COLOR = "#7b2cbf";

/* Sidebar tab types */
export type SidebarTab =
  | "colors" | "text" | "shapes" | "images" | "clipart"
  | "templates" | "layers" | "history" | "pricing" | "settings"
  | "preview" | "assets" | "palette"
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
  onRemoveBackground?: () => void;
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
  onRemoveBackground,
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
  isMobile = false,
}: DesignSidebarProps) {
  /* ---- Local state -------------------------------------------------- */
  const [templateCategory, setTemplateCategory] = useState<TemplateCategory | "all">("all");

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

  /* ---- Sidebar tab definitions --------------------------------------
     Trimmed to the five conversion-relevant tools. Removed tabs (colors,
     clipart, history, pricing, settings, assets, palette) are STILL
     valid SidebarTab values — the parent (DesignToolV2) opens some of
     them programmatically (e.g. mobile contextual colour picker, the
     floating Assets panel rendered outside this component). We just
     don't surface them in the icon strip anymore. */
  const SIDEBAR_TABS: Array<{ id: SidebarTab; icon: string; label: string }> = [
    { id: "templates", icon: "\u{1F4CB}", label: "Templates" },
    { id: "text", icon: "T", label: "Text" },
    { id: "images", icon: "\u{1F5BC}", label: "Images" },
    { id: "shapes", icon: "\u25C6", label: "Shapes" },
    { id: "layers", icon: "\u2630", label: "Layers" },
    // Pricing brought back from the seller-dashboard-only surface: sellers
    // asked to set their markup while designing so they can see earnings
    // live as they iterate, not only at publish time.
    { id: "pricing", icon: "\u{1F4B0}", label: "Pricing" },
  ];

  /* Default to Templates the first time the sidebar mounts so first-time
     designers land on a starting point, not a blank canvas. We only flip
     the parent's null → "templates" once; we don't fight the user once
     they've chosen a different tab. */
  const didDefaultTab = useRef(false);
  if (!didDefaultTab.current && activeTab === null) {
    didDefaultTab.current = true;
    onTabChange("templates");
  }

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
      {/* ========== LEFT ICON STRIP (72px, icon + label) — hidden on mobile ========== */}
      {!isMobile && (
      <div className="dt-icon-strip" style={{
        width: 72, flexShrink: 0,
        display: "flex", flexDirection: "column", alignItems: "center",
        padding: "10px 6px", gap: 4,
        background: "rgba(255,255,255,0.92)",
        backdropFilter: panelBlur,
        borderRight: "1px solid rgba(15,23,42,0.06)",
        zIndex: 30,
      }}>
        {/* Back button */}
        {onBack && (
          <button type="button" onClick={onBack} title="Back to Products"
            style={{
              width: 56, height: 36, borderRadius: 10, border: "none",
              background: "transparent", cursor: "pointer", fontSize: "0.95rem",
              display: "flex", alignItems: "center", justifyContent: "center",
              color: "#64748b", marginBottom: 6, transition: "all 0.15s",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(15,23,42,0.05)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
          >
            {"\u2190"}
          </button>
        )}

        {/* Tool tabs — icon stacked over label, 56px tall */}
        {SIDEBAR_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => toggleTab(tab.id)}
              title={tab.label}
              style={{
                width: 60, height: 56, borderRadius: 16,
                border: "none",
                background: isActive
                  ? "linear-gradient(135deg, #7c3aed, #a855f7)"
                  : "transparent",
                color: isActive ? "#fff" : "#475569",
                cursor: "pointer",
                display: "flex", flexDirection: "column",
                alignItems: "center", justifyContent: "center",
                gap: 4, padding: "8px 0",
                transition: "background 150ms ease, color 150ms ease, transform 150ms ease",
                boxShadow: isActive ? "0 6px 18px rgba(124,58,237,0.28)" : "none",
              }}
              onMouseEnter={(e) => { if (!isActive) { e.currentTarget.style.background = "rgba(124,58,237,0.08)"; } }}
              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = "transparent"; }}
            >
              <span style={{
                fontSize: tab.id === "text" ? "1.1rem" : "1.05rem",
                fontWeight: tab.id === "text" ? 800 : 500,
                lineHeight: 1,
              }}>
                {tab.icon}
              </span>
              <span style={{
                fontSize: "0.65rem",
                fontWeight: 600,
                letterSpacing: "0.01em",
                lineHeight: 1,
              }}>
                {tab.label}
              </span>
            </button>
          );
        })}

        {/* Spacer */}
        <div style={{ flex: 1 }} />

        {/* Publish button — large, labeled, green gradient. The primary
            outcome of the design tool, so it earns prominence at the bottom
            of the strip. */}
        <button type="button" onClick={onExport} disabled={exporting} title="Publish your design"
          style={{
            width: 60, height: 56, borderRadius: 16, border: "none",
            background: exporting
              ? "#94a3b8"
              : "linear-gradient(135deg, #16a34a, #22c55e)",
            color: "#fff", cursor: exporting ? "wait" : "pointer",
            display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center",
            gap: 3, padding: "8px 0",
            boxShadow: "0 8px 22px rgba(22,163,74,0.32)",
            transition: "transform 150ms ease, box-shadow 150ms ease",
          }}
          onMouseEnter={(e) => { if (!exporting) { e.currentTarget.style.transform = "translateY(-1px)"; } }}
          onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; }}
        >
          <span style={{ fontSize: "1.05rem", lineHeight: 1, fontWeight: 800 }}>{exporting ? "\u23F3" : "\u2713"}</span>
          <span style={{ fontSize: "0.65rem", fontWeight: 700, letterSpacing: "0.02em", lineHeight: 1 }}>
            {exporting ? "Saving" : "Publish"}
          </span>
        </button>
      </div>
      )}

      {/* ========== FLOATING LEFT PANEL (280px, overlays canvas) ========== */}
      {activeTab && (
        <div className="dt-left-panel" style={{
          position: isMobile ? "fixed" : "absolute",
          left: isMobile ? 0 : 72,
          right: isMobile ? 0 : "auto",
          top: isMobile ? "auto" : 0,
          // Reserve ~56px on desktop for the dt-bottom-bar. Used to be 110
          // while the bar carried a 4-row ProfitDisplay card; that shrank
          // to a single-row inline readout in DesignToolV2 (same day), so
          // the bar is now ~40px of content + 20px padding. Keeping a small
          // breathing margin above the border so the bar's top edge
          // doesn't kiss the panel's rounded bottom.
          bottom: isMobile ? 64 : 56,
          width: isMobile ? "auto" : 280,
          maxHeight: isMobile ? "70vh" : undefined,
          background: panelBg, backdropFilter: panelBlur,
          borderRight: isMobile ? "none" : panelBorder, boxShadow: panelShadow,
          zIndex: isMobile ? 50 : 25, overflowY: "auto", overflowX: "hidden",
          paddingTop: isMobile ? 12 : 16, paddingLeft: 14, paddingRight: 14,
          // Dropped from 120 → 24. The oversized padding created a huge
          // empty region at the bottom of every tab (most visible on
          // Templates with its tall card grid). 24px is enough to keep
          // the last card from kissing the rounded corner.
          paddingBottom: isMobile ? 14 : 24,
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

          {/* (palette panel removed — colour management now lives inside the
              colours tab, which is opened from the parent's mobile contextual
              UI rather than the icon strip.) */}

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
            <ImageUpload
              onAddImage={onAddImage}
              onRemoveBackground={onRemoveBackground}
              hasSelectedImage={selectedObject?.type === "image"}
            />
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

          {/* TEMPLATES PANEL — conversion-focused card grid */}
          {activeTab === "templates" && (() => {
            /* Mock sell price + profit by category. The template schema
               doesn't carry pricing today; using opinionated defaults keeps
               the seller's earnings visible inline without a backend
               round-trip. Matches the "you keep the profit" framing used
               on the landing page. */
            const PRICE_BY_CATEGORY: Record<string, { sell: number; base: number }> = {
              vintage:      { sell: 350, base: 180 },
              minimalist:   { sell: 320, base: 180 },
              bold:         { sell: 380, base: 180 },
              streetwear:   { sell: 399, base: 180 },
              motivational: { sell: 350, base: 180 },
              gym:          { sell: 380, base: 180 },
              quotes:       { sell: 320, base: 180 },
              graphic:      { sell: 380, base: 180 },
            };
            const profitFor = (categoryId: string) => {
              const p = PRICE_BY_CATEGORY[categoryId] ?? { sell: 350, base: 180 };
              const markup = p.sell - p.base;
              const fee = Math.round(markup * 0.15);
              return { sell: p.sell, earn: markup - fee };
            };

            /* The template-application math (font-load → measure → fit-to-
               safezone → reposition) is non-trivial — extracted here so the
               card surface and any future "Use template" button share one
               implementation. */
            const applyTemplate = async (template: typeof DESIGN_TEMPLATES[number]) => {
              if (!canvasHandle.current) return;
              const engine = canvasHandle.current.getEngine();
              if (!engine) return;
              const objs = template.objects;
              if (objs.length === 0) return;

              const fontFamilies = new Set<string>();
              for (const o of objs) {
                if (o.type === "text" && "fontFamily" in o) {
                  fontFamilies.add((o as any).fontFamily);
                }
              }
              if (typeof document !== "undefined" && document.fonts && fontFamilies.size > 0) {
                await Promise.all(
                  [...fontFamilies].map((f) => document.fonts.load(`16px ${f}`).catch(() => {})),
                );
              }

              const rawObjs = objs.map((o) => ({ ...o, id: o.id + "-" + Date.now() }));
              await canvasHandle.current.loadFromJSON(JSON.stringify({ objects: rawObjs }));
              engine.remeasureAllText();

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
              const scale = Math.min((sz.width - pad * 2) / bw, (sz.height - pad * 2) / bh, 1);
              const szCx = sz.x + sz.width / 2;
              const szCy = sz.y + sz.height / 2;
              const bCx = (minX + maxX) / 2;
              const bCy = (minY + maxY) / 2;
              for (const o of loaded) {
                o.x = szCx + (o.x - bCx) * scale;
                o.y = szCy + (o.y - bCy) * scale;
                o.scaleX *= scale;
                o.scaleY *= scale;
              }
              engine.markDirty();
              handleCanvasModified();

              /* Auto-close the templates panel after a successful pick. If
                 the template contains editable text, jump the user straight
                 to the text panel so their next move (renaming the headline)
                 is one tap away. */
              const hasText = objs.some((o) => o.type === "text");
              onTabChange(hasText ? "text" : null);
            };

            const filtered = DESIGN_TEMPLATES.filter((t) =>
              templateCategory === "all" || t.category === templateCategory,
            );

            return (
              <div style={{ display: "grid", gap: 12 }}>
                {/* Section header — "templates that already sell" framing */}
                <div>
                  <div style={{ fontSize: "1rem", fontWeight: 800, color: "#0f172a", lineHeight: 1.2 }}>
                    Templates
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#64748b", marginTop: 2 }}>
                    Start with a design that already sells.
                  </div>
                </div>

                {/* Pill category filters */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {[{ id: "all" as const, label: "All" }, ...TEMPLATE_CATEGORIES].map((cat) => {
                    const isActive = templateCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setTemplateCategory(cat.id as TemplateCategory | "all")}
                        style={{
                          padding: "5px 12px",
                          borderRadius: 999,
                          border: "1px solid",
                          borderColor: isActive ? "transparent" : "rgba(15,23,42,0.08)",
                          background: isActive
                            ? "linear-gradient(135deg, #7c3aed, #a855f7)"
                            : "#f1f5f9",
                          color: isActive ? "#fff" : "#475569",
                          cursor: "pointer",
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          letterSpacing: "0.01em",
                          transition: "background 150ms ease, color 150ms ease",
                        }}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                {/* Empty state when filter has no matches */}
                {filtered.length === 0 && (
                  <div style={{ padding: "16px 12px", textAlign: "center", fontSize: "0.78rem", color: "#94a3b8" }}>
                    No templates in this category yet.
                  </div>
                )}

                {/* 2-column card grid */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {filtered.map((template) => {
                    const profit = profitFor(template.category);
                    return (
                      <button
                        key={template.id}
                        type="button"
                        onClick={() => { void applyTemplate(template); }}
                        style={{
                          textAlign: "left",
                          padding: 12,
                          borderRadius: 16,
                          border: "1px solid rgba(15,23,42,0.06)",
                          background: "#ffffff",
                          cursor: "pointer",
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                          transition: "box-shadow 150ms ease, border-color 150ms ease, transform 150ms ease",
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.boxShadow = "0 8px 24px rgba(15,23,42,0.08)";
                          e.currentTarget.style.borderColor = "#7c3aed";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.boxShadow = "none";
                          e.currentTarget.style.borderColor = "rgba(15,23,42,0.06)";
                        }}
                      >
                        {/* Header row: shirt swatch + category pill */}
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span
                            aria-hidden
                            style={{
                              width: 18,
                              height: 18,
                              borderRadius: 6,
                              background: template.tshirtColor,
                              border: "1px solid rgba(15,23,42,0.1)",
                              flexShrink: 0,
                            }}
                          />
                          <span
                            style={{
                              fontSize: "0.6rem",
                              fontWeight: 700,
                              textTransform: "uppercase",
                              letterSpacing: "0.05em",
                              color: "#7c3aed",
                              background: "rgba(124,58,237,0.08)",
                              padding: "2px 6px",
                              borderRadius: 4,
                            }}
                          >
                            {template.category}
                          </span>
                        </div>

                        {/* Title + description */}
                        <div style={{ fontSize: "0.85rem", fontWeight: 800, color: "#0f172a", lineHeight: 1.25 }}>
                          {template.name}
                        </div>
                        <div
                          style={{
                            fontSize: "0.68rem",
                            color: "#64748b",
                            lineHeight: 1.4,
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical" as const,
                            overflow: "hidden",
                          }}
                        >
                          {template.description}
                        </div>

                        {/* Pricing strip — sell price + earn label */}
                        <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: "auto" }}>
                          <span style={{ fontSize: "0.85rem", fontWeight: 800, color: "#0f172a" }}>
                            R{profit.sell}
                          </span>
                          <span
                            style={{
                              fontSize: "0.65rem",
                              fontWeight: 700,
                              color: "#16a34a",
                              background: "rgba(22,163,74,0.08)",
                              padding: "2px 6px",
                              borderRadius: 4,
                            }}
                          >
                            Earn ~R{profit.earn}
                          </span>
                        </div>

                        {/* CTA pill — visual only; the whole card is the button. */}
                        <span
                          aria-hidden
                          style={{
                            display: "inline-flex",
                            alignSelf: "stretch",
                            justifyContent: "center",
                            padding: "6px 12px",
                            borderRadius: 10,
                            background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                            color: "#fff",
                            fontWeight: 700,
                            fontSize: "0.72rem",
                            boxShadow: "0 2px 6px rgba(124,58,237,0.25)",
                          }}
                        >
                          Use template
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* PRICING PANEL — restored after the sidebar trim. Lets the
              seller set their markup live while designing, so the
              ProfitDisplay below updates the moment they type or nudge.
              The markup + onMarkupChange props were kept on the sidebar
              even after the panel was removed, so no new wiring needed
              on the DesignToolV2 side. */}
          {activeTab === "pricing" && (
            <div style={{ padding: "0 2px", display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <div style={{
                  display: "flex", justifyContent: "space-between", alignItems: "baseline",
                  marginBottom: 8,
                }}>
                  <span style={{
                    fontSize: "0.78rem", fontWeight: 700, color: "#475569",
                    textTransform: "uppercase", letterSpacing: "0.04em",
                  }}>Your Markup</span>
                  <span style={{ fontSize: "0.7rem", color: "#94a3b8" }}>
                    Profit before fee
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "stretch", gap: 6, marginBottom: 10 }}>
                  <button
                    type="button"
                    aria-label="Decrease markup"
                    onClick={() => onMarkupChange(Math.max(0, markup - 10))}
                    style={{
                      width: 36, borderRadius: 10,
                      border: "2px solid #e2e8f0", background: "#fff",
                      color: "#475569", fontSize: "1.05rem", fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >–</button>
                  <div style={{
                    flex: 1, position: "relative",
                    display: "flex", alignItems: "center",
                  }}>
                    <span style={{
                      position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)",
                      color: "#64748b", fontWeight: 600, fontSize: "0.95rem", pointerEvents: "none",
                    }}>R</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={10}
                      value={markup}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        onMarkupChange(Number.isFinite(n) && n >= 0 ? n : 0);
                      }}
                      style={{
                        width: "100%", padding: "10px 12px 10px 28px",
                        borderRadius: 10, border: "2px solid #e2e8f0",
                        fontSize: "0.95rem", fontWeight: 700, color: "#1e293b",
                        outline: "none", background: "#fff",
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label="Increase markup"
                    onClick={() => onMarkupChange(markup + 10)}
                    style={{
                      width: 36, borderRadius: 10,
                      border: "2px solid #e2e8f0", background: "#fff",
                      color: "#475569", fontSize: "1.05rem", fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >+</button>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                  {[40, 60, 80, 100, 150, 200].map((v) => {
                    const selected = markup === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => onMarkupChange(v)}
                        style={{
                          padding: "4px 9px", borderRadius: 14, fontSize: "0.72rem", fontWeight: 600,
                          cursor: "pointer", transition: "all 0.15s",
                          border: selected ? "2px solid #7b2cbf" : "2px solid #e2e8f0",
                          background: selected ? "rgba(123,44,191,0.08)" : "#fff",
                          color: selected ? "#7b2cbf" : "#64748b",
                        }}
                      >R{v}</button>
                    );
                  })}
                </div>
              </div>

              <ProfitDisplay
                basePrice={basePrice}
                markup={markup}
                platformFeePercent={platformFeePercent}
                density="compact"
              />
            </div>
          )}

          {/* (HISTORY / SETTINGS panels still live outside the sidebar.
              History is reachable via keyboard (⌘Z / ⌘⇧Z) and the
              bottom-of-canvas history rail. Settings live in the canvas
              toolbar.) */}

          {/* Manual-design starting points — replaces the retired AI panel.
              Encourages first-time designers to begin from a template, type,
              or pre-built shape rather than a blank canvas. */}
          {activeTab === "templates" && DESIGN_TEMPLATES.length === 0 && (
            <div style={{ padding: "12px 2px", textAlign: "center", color: "#64748b" }}>
              <div style={{ fontSize: "1.4rem", marginBottom: 8 }}>{"\u{1F3A8}"}</div>
              <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "#0f172a" }}>
                Build your design manually
              </div>
              <p style={{ margin: "6px auto 12px", maxWidth: 240, fontSize: "0.78rem", lineHeight: 1.5 }}>
                Add text, shapes, your own image, or pick a starter template
                from the icon strip on the left.
              </p>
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

