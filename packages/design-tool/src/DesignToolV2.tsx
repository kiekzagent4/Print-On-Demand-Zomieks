/* ------------------------------------------------------------------ *
 *  DesignTool — Native Canvas 2D product design editor                *
 *                                                                      *
 *  Composes:  ColorPicker · DesignCanvas (Canvas2D) · TextControls    *
 *             ImageUpload · ToolBar · pricing preview                 *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TSHIRT_COLORS } from "./templates/tshirt";
import { DesignCanvas, type CanvasHandle } from "./canvas/DesignCanvasV2";
import type { DesignObject, TextObject, DesignState, DesignExportPayload } from "./engine/types";
import { ColorPicker } from "./controls/ColorPicker";
import { TextControls } from "./controls/TextControlsV2";
import { ImageUpload } from "./controls/ImageUpload";
import { ToolBar } from "./controls/ToolBar";
import { LayersPanel } from "./controls/LayersPanel";
import { getViewportCopy, type EditorViewportMode } from "./viewModes";

const BRAND_COLOR = "#7b2cbf";

/* ------------------------------------------------------------------ *
 *  Public API                                                         *
 * ------------------------------------------------------------------ */

export type DesignToolProps = {
  basePrice: number;
  /** Flat shipping fee shown in pricing breakdown. */
  shippingFlat?: number;
  /** Platform fee percentage applied to seller markup. */
  platformFeePercent?: number;
  /** Called when the user clicks "Finish Design". Receives full export payload. */
  onDesignExport?: (blob: Blob, state: DesignState) => void;
  /** Enhanced export callback with front/back print areas + HD mockups. */
  onFullExport?: (payload: DesignExportPayload) => void;
  /** Called whenever the markup value changes. */
  onMarkupChange?: (markup: number) => void;
  /** Load a previously-saved design state. */
  initialState?: DesignState;
};

/* ------------------------------------------------------------------ *
 *  Constants                                                          *
 * ------------------------------------------------------------------ */

const MAX_HISTORY = 40;
const HISTORY_DEBOUNCE_MS = 300;

/* ------------------------------------------------------------------ *
 *  Component                                                          *
 * ------------------------------------------------------------------ */

export function DesignTool({
  basePrice,
  shippingFlat = 100,
  platformFeePercent = 15,
  onDesignExport,
  onFullExport,
  onMarkupChange,
  initialState,
}: DesignToolProps) {
  /* ---- Refs ------------------------------------------------------- */

  const canvasHandle = useRef<CanvasHandle>(null!);

  /* ---- View / Side state ------------------------------------------ */
  const [currentView, setCurrentView] = useState<"front" | "back">("front");
  
  // Store objects for multi-page/multi-view design.
  const viewsRef = useRef<Record<"front" | "back", string>>({
    front: `{"objects":[]}`,
    back: `{"objects":[]}`,
  });

  /* ---- Core state ------------------------------------------------- */

  const [tshirtColor, setTshirtColor] = useState(
    initialState?.tshirtColor ?? TSHIRT_COLORS[0].hex,
  );
  const [markup, setMarkup] = useState(60);
  const [exporting, setExporting] = useState(false);
  const [showGrid, setShowGrid] = useState(false); // C14
  const [zoom, setZoomState] = useState(1); // C13
  const [editorMode, setEditorMode] = useState<EditorViewportMode>("mockup");

  /* ---- Sellable / preview color state ----------------------------- */
  const BUYER_COLORS = [
    { name: "White", hex: "#FFFFFF" },
    { name: "Black", hex: "#1A1A1A" },
  ] as const;

  const [sellableColors, setSellableColors] = useState<string[]>(
    initialState?.sellableColors ?? ["#FFFFFF", "#1A1A1A"],
  );
  const [previewColor, setPreviewColor] = useState(
    initialState?.previewColor ?? TSHIRT_COLORS[0].hex,
  );

  /* ---- Auto-save to localStorage ---------------------------------- */
  const AUTOSAVE_KEY = "zomieks-design-autosave";
  const [showRestore, setShowRestore] = useState(false);

  // Check for autosave on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(AUTOSAVE_KEY);
      if (saved && !initialState) setShowRestore(true);
    } catch { /* ignore */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const restoreAutosave = useCallback(() => {
    try {
      const saved = localStorage.getItem(AUTOSAVE_KEY);
      if (!saved || !canvasHandle.current) return;
      const data = JSON.parse(saved);
      if (data.canvasJson) canvasHandle.current.loadFromJSON(data.canvasJson);
      if (data.tshirtColor) setTshirtColor(data.tshirtColor);
      if (data.markup) setMarkup(data.markup);
      if (data.sellableColors) setSellableColors(data.sellableColors);
      if (data.previewColor) setPreviewColor(data.previewColor);
    } catch { /* ignore */ }
    setShowRestore(false);
  }, []);

  const dismissAutosave = useCallback(() => {
    setShowRestore(false);
    try { localStorage.removeItem(AUTOSAVE_KEY); } catch { /* ignore */ }
  }, []);

  // Auto-save every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      if (!canvasHandle.current) return;
      try {
        const canvasJson = canvasHandle.current.toJSON();
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({
          canvasJson, tshirtColor, markup, sellableColors, previewColor,
        }));
      } catch { /* quota exceeded — ignore */ }
    }, 30_000);
    return () => clearInterval(interval);
  }, [tshirtColor, markup, sellableColors, previewColor]);

  /** Currently-selected design object. */
  const [selectedObject, setSelectedObject] = useState<DesignObject | null>(null);
  const [hasSelection, setHasSelection] = useState(false);

  /* ---- History (undo / redo via JSON snapshots with debounce) ----- */

  type Snapshot = { json: string; tshirtColor: string };

  const historyRef = useRef<Snapshot[]>([]);
  const historyIdx = useRef(-1);
  const [, forceRender] = useState(0);
  const historyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Take a snapshot of current canvas state and push to history, debounced. */
  const pushHistory = useCallback(() => {
    // Debounce — wait for user to stop making rapid changes (PERF-9)
    if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
    historyTimerRef.current = setTimeout(() => {
      if (!canvasHandle.current) return;
      const json = canvasHandle.current.toJSON();
      const snap: Snapshot = { json, tshirtColor };

      // Trim future states
      historyRef.current = historyRef.current.slice(0, historyIdx.current + 1);
      historyRef.current.push(snap);
      if (historyRef.current.length > MAX_HISTORY) historyRef.current.shift();
      historyIdx.current = historyRef.current.length - 1;
      forceRender((n) => n + 1);
    }, HISTORY_DEBOUNCE_MS);
  }, [tshirtColor]);

  /** Seed initial snapshot once canvas is ready. */
  const initialSnapshotTaken = useRef(false);
  useEffect(() => {
    if (initialSnapshotTaken.current) return;
    const t = setTimeout(() => {
      if (canvasHandle.current) {
        // Immediate (no debounce) for the initial snapshot
        const json = canvasHandle.current.toJSON();
        historyRef.current = [{ json, tshirtColor }];
        historyIdx.current = 0;
        initialSnapshotTaken.current = true;
        forceRender((n) => n + 1);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [tshirtColor]);

  const canUndo = historyIdx.current > 0;
  const canRedo = historyIdx.current < historyRef.current.length - 1;

  const onUndo = useCallback(async () => {
    if (historyIdx.current <= 0 || !canvasHandle.current) return;
    historyIdx.current--;
    const snap = historyRef.current[historyIdx.current];
    setTshirtColor(snap.tshirtColor);
    await canvasHandle.current.loadFromJSON(snap.json);
    setSelectedObject(null);
    setHasSelection(false);
    forceRender((n) => n + 1);
  }, []);

  const onRedo = useCallback(async () => {
    if (historyIdx.current >= historyRef.current.length - 1 || !canvasHandle.current)
      return;
    historyIdx.current++;
    const snap = historyRef.current[historyIdx.current];
    setTshirtColor(snap.tshirtColor);
    await canvasHandle.current.loadFromJSON(snap.json);
    setSelectedObject(null);
    setHasSelection(false);
    forceRender((n) => n + 1);
  }, []);

  /* ---- Load initial design if provided ---------------------------- */

  useEffect(() => {
    if (!initialState || !canvasHandle.current) return;
    
    // Parse the new format (objects array) or try legacy canvasJson
    const stateStrBack = JSON.stringify({ objects: initialState.objects_back ?? [] });
    viewsRef.current.back = stateStrBack;
    
    const stateStr = (initialState as any).canvasJson ?? JSON.stringify({ objects: initialState.objects ?? [] });
    viewsRef.current.front = stateStr;

    // Load active view
    canvasHandle.current.loadFromJSON(viewsRef.current[currentView]);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- Selection tracking from canvas ----------------------------- */

  const handleSelectionChange = useCallback(
    (_has: boolean, obj: DesignObject | null) => {
      setHasSelection(_has);
      setSelectedObject(obj);
    },
    [],
  );

  const handleCanvasModified = useCallback(() => {
    pushHistory();
    // Sync layers panel
    const engine = canvasHandle.current?.getEngine();
    if (engine) setLayerObjects([...engine.getObjects()]);
  }, [pushHistory]);

  /* ---- Element actions -------------------------------------------- */

  const onAddText = useCallback(() => {
    if (!canvasHandle.current) return;
    canvasHandle.current.addText();
    pushHistory();
  }, [pushHistory]);

  const onAddImage = useCallback(
    async (url: string, fileName: string) => {
      if (!canvasHandle.current) return;
      await canvasHandle.current.addImage(url, fileName);
      pushHistory();
    },
    [pushHistory],
  );

  const onDelete = useCallback(() => {
    if (!canvasHandle.current) return;
    canvasHandle.current.deleteSelected();
    setSelectedObject(null);
    setHasSelection(false);
    pushHistory();
  }, [pushHistory]);

  const onBringForward = useCallback(() => {
    if (!canvasHandle.current) return;
    canvasHandle.current.bringForward();
    pushHistory();
  }, [pushHistory]);

  const onSendBackward = useCallback(() => {
    if (!canvasHandle.current) return;
    canvasHandle.current.sendBackward();
    pushHistory();
  }, [pushHistory]);

  /* ---- C11: Alignment --------------------------------------------- */

  const onAlign = useCallback(
    (alignment: "left" | "centerH" | "right" | "top" | "centerV" | "bottom") => {
      if (!canvasHandle.current) return;
      canvasHandle.current.alignObject(alignment);
      pushHistory();
    },
    [pushHistory],
  );

  /* ---- C12: Duplicate --------------------------------------------- */

  const onDuplicate = useCallback(() => {
    if (!canvasHandle.current) return;
    canvasHandle.current.duplicateSelected();
    pushHistory();
  }, [pushHistory]);

  /* ---- C13: Zoom reset ------------------------------------------- */

  const onResetZoom = useCallback(() => {
    if (!canvasHandle.current) return;
    canvasHandle.current.resetView();
    setZoomState(1);
  }, []);

  /* ---- C14: Grid toggle ------------------------------------------ */

  const onToggleGrid = useCallback(() => {
    if (!canvasHandle.current) return;
    const next = !showGrid;
    setShowGrid(next);
    canvasHandle.current.setShowGrid(next);
  }, [showGrid]);

  const toggleEditorMode = useCallback(() => {
    setEditorMode((mode) => mode === "mockup" ? "focus" : "mockup");
  }, []);

  /* ---- View / Shirt side switcher --------------------------------- */

  const switchView = useCallback((newView: "front" | "back") => {
    if (!canvasHandle.current || newView === currentView) return;
    
    // Save current view
    viewsRef.current[currentView] = canvasHandle.current.toJSON();
    
    // Switch state
    setCurrentView(newView);
    setSelectedObject(null);
    setHasSelection(false);
    
    // Restore new view (wrap in await just in case, but usually fast)
    Promise.resolve(canvasHandle.current.loadFromJSON(viewsRef.current[newView] || `{"objects":[]}`));
  }, [currentView]);

  /* ---- Text property updates ------------------------------------- */

  const onUpdateText = useCallback(
    (id: string, props: Partial<Omit<TextObject, "id" | "type">>) => {
      const engine = canvasHandle.current?.getEngine();
      if (!engine) return;
      engine.updateTextProps(id, props);
      // Re-fetch selected object for React state
      const updated = engine.getObject(id);
      if (updated) setSelectedObject({ ...updated });
    },
    [],
  );

  /* ---- Layers panel callbacks ------------------------------------- */

  const [layerObjects, setLayerObjects] = useState<DesignObject[]>([]);

  // DT-4: Debounced layer sync to avoid cloning objects array on every rapid modification
  const layerSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncLayers = useCallback(() => {
    if (layerSyncTimerRef.current) clearTimeout(layerSyncTimerRef.current);
    layerSyncTimerRef.current = setTimeout(() => {
      const engine = canvasHandle.current?.getEngine();
      if (!engine) return;
      setLayerObjects([...engine.getObjects()]);
    }, 50);
  }, []);

  // DT-4: Clean up layer sync timer on unmount
  useEffect(() => () => { if (layerSyncTimerRef.current) clearTimeout(layerSyncTimerRef.current); }, []);

  // Refresh layers after any modification
  const handleCanvasModifiedWithLayers = useCallback(() => {
    pushHistory();
    syncLayers();
  }, [pushHistory, syncLayers]);

  const onLayerSelect = useCallback((id: string) => {
    const engine = canvasHandle.current?.getEngine();
    if (!engine) return;
    engine.selectObject(id);
    const obj = engine.getObject(id);
    setSelectedObject(obj ?? null);
    setHasSelection(!!obj);
  }, []);

  const onLayerReorder = useCallback((id: string, direction: "up" | "down" | "top" | "bottom") => {
    const engine = canvasHandle.current?.getEngine();
    if (!engine) return;
    // Temporarily select the target
    engine.selectObject(id);
    switch (direction) {
      case "up": engine.bringForward(); break;
      case "down": engine.sendBackward(); break;
      case "top": engine.bringToFront(); break;
      case "bottom": engine.sendToBack(); break;
    }
    syncLayers();
    pushHistory();
  }, [syncLayers, pushHistory]);

  const onLayerToggleVisibility = useCallback((id: string) => {
    const engine = canvasHandle.current?.getEngine();
    if (!engine) return;
    engine.toggleVisibility(id);
    syncLayers();
  }, [syncLayers]);

  const onLayerDelete = useCallback((id: string) => {
    const engine = canvasHandle.current?.getEngine();
    if (!engine) return;
    engine.deleteById(id);
    if (selectedObject?.id === id) {
      setSelectedObject(null);
      setHasSelection(false);
    }
    syncLayers();
    pushHistory();
  }, [selectedObject, syncLayers, pushHistory]);

  // Initial sync + after view switch
  useEffect(() => {
    const t = setTimeout(syncLayers, 300);
    return () => clearTimeout(t);
  }, [currentView, syncLayers]);

  /* ---- Color change ----------------------------------------------- */

  const handleColorChange = useCallback(
    (hex: string) => {
      setTshirtColor(hex);
      requestAnimationFrame(() => pushHistory());
    },
    [pushHistory],
  );

  /* ---- Pricing ---------------------------------------------------- */

  const pricing = useMemo(() => {
    const salePrice = basePrice + markup;
    const fee = markup * (platformFeePercent / 100);
    const profit = markup - fee;
    return { salePrice, profit, fee, shipping: shippingFlat };
  }, [basePrice, markup, platformFeePercent, shippingFlat]);

  const viewportCopy = useMemo(() => getViewportCopy(editorMode), [editorMode]);
  const currentViewLabel = currentView === "front" ? "Front" : "Back";

  const handleMarkupChange = useCallback(
    (value: number) => {
      setMarkup(value);
      onMarkupChange?.(value);
    },
    [onMarkupChange],
  );

  /* ---- Export ----------------------------------------------------- */

  const handleExport = useCallback(async () => {
    if (!canvasHandle.current) return;
    setExporting(true);
    try {
      // Save current view state
      viewsRef.current[currentView] = canvasHandle.current.toJSON();

      const frontJson = viewsRef.current["front"];
      const backJson = viewsRef.current["back"];
      const frontObjects = JSON.parse(frontJson).objects ?? [];
      const backObjects = JSON.parse(backJson).objects ?? [];
      const hasBackDesign = backObjects.length > 0;

      const state: DesignState = {
        objects: frontObjects,
        objects_back: backObjects,
        tshirtColor,
        sellableColors,
        previewColor,
      };

      // If enhanced export callback is provided, generate full payload
      if (onFullExport) {
        // Switch to front view to export front assets
        if (currentView !== "front") {
          await canvasHandle.current.loadFromJSON(frontJson);
        }

        // Export front print area and mockup in parallel
        const [frontPrintArea, frontMockup] = await Promise.all([
          canvasHandle.current.exportPrintArea(300),
          canvasHandle.current.exportFullMockup(),
        ]);

        let backPrintArea: Blob | null = null;
        let backMockup: Blob | null = null;

        if (hasBackDesign) {
          // Switch to back view
          const engine = canvasHandle.current.getEngine();
          if (engine) engine.setSideView("back");
          await canvasHandle.current.loadFromJSON(backJson);

          [backPrintArea, backMockup] = await Promise.all([
            canvasHandle.current.exportPrintArea(300),
            canvasHandle.current.exportFullMockup(),
          ]);

          // Restore original view
          if (engine) engine.setSideView(currentView);
          await canvasHandle.current.loadFromJSON(viewsRef.current[currentView]);
        }

        onFullExport({
          frontPrintArea,
          backPrintArea,
          frontMockup,
          backMockup,
          state,
        });
      } else if (onDesignExport) {
        // Legacy path: export front print area only
        if (currentView !== "front") {
          await canvasHandle.current.loadFromJSON(frontJson);
        }
        const blob = await canvasHandle.current.exportPrintArea(300);
        if (currentView !== "front") {
          await canvasHandle.current.loadFromJSON(viewsRef.current[currentView]);
        }
        onDesignExport(blob, state);
      }

      // Clear auto-save on successful export
      try { localStorage.removeItem("zomieks-design-autosave"); } catch { /* ignore */ }
    } catch (err) {
      console.error("Design export failed:", err);
    } finally {
      setExporting(false);
    }
  }, [currentView, tshirtColor, sellableColors, previewColor, onDesignExport, onFullExport]);

  /* ---- Keyboard shortcuts ----------------------------------------- */

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        onUndo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
        e.preventDefault();
        onRedo();
      }
      // C12: Duplicate shortcut
      if ((e.ctrlKey || e.metaKey) && e.key === "d") {
        e.preventDefault();
        onDuplicate();
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (hasSelection) {
          e.preventDefault();
          onDelete();
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onUndo, onRedo, onDelete, onDuplicate, hasSelection]);

  /* ---- Render ----------------------------------------------------- */

  return (
    <div style={{ display: "grid", gap: 16, width: "100%" }}>
      {/* Auto-save restore banner */}
      {showRestore && (
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "12px 18px", background: "rgba(254,243,199,0.7)", borderRadius: 16,
          border: "1px solid rgba(245,158,11,0.3)", fontSize: "0.82rem",
          backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
          boxShadow: "0 2px 12px rgba(245,158,11,0.1)",
        }}>
          <span>📝 Unsaved design found. Restore it?</span>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={restoreAutosave}
              style={{ background: "linear-gradient(135deg, #f59e0b, #fbbf24)", color: "#fff", border: "none", borderRadius: 12, padding: "7px 16px", cursor: "pointer", fontWeight: 600, fontSize: "0.8rem", boxShadow: "0 2px 8px rgba(245,158,11,0.2)" }}>
              Restore
            </button>
            <button type="button" onClick={dismissAutosave}
              style={{ background: "rgba(255,255,255,0.6)", color: "#92400e", border: "1px solid rgba(245,158,11,0.3)", borderRadius: 12, padding: "7px 16px", cursor: "pointer", fontSize: "0.8rem", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)" }}>
              Dismiss
            </button>
          </div>
        </div>
      )}

    <div
      style={{
        display: "grid",
        gap: 16,
        width: "100%",
        gridTemplateColumns: "clamp(300px, 24vw, 340px) minmax(0, 1fr)",
        alignItems: "start",
      }}
    >
      {/* LEFT PANEL — controls */}
      <div
        style={{
          display: "grid",
          gap: 14,
          padding: 18,
          background: "rgba(255, 255, 255, 0.65)",
          backdropFilter: "blur(28px) saturate(1.5)",
          WebkitBackdropFilter: "blur(28px) saturate(1.5)",
          borderRadius: 22,
          border: "1px solid rgba(255, 255, 255, 0.5)",
          maxHeight: "calc(100vh - 180px)",
          overflowY: "auto",
          boxShadow: "0 8px 32px rgba(0,0,0,0.06), inset 0 1px 0 rgba(255,255,255,0.7)",
          position: "sticky",
          top: 12,
          transition: "box-shadow 0.3s ease",
        }}
      >
        <ColorPicker selectedColor={tshirtColor} onColorChange={handleColorChange} />

        <section
          aria-label="Viewport controls"
          style={{
            display: "grid",
            gap: 10,
            padding: 16,
            borderRadius: 20,
            background: editorMode === "focus"
              ? "linear-gradient(145deg, rgba(123,44,191,0.18), rgba(168,85,247,0.1), rgba(255,255,255,0.58))"
              : "linear-gradient(145deg, rgba(255,255,255,0.88), rgba(236,242,255,0.74))",
            border: editorMode === "focus"
              ? "1px solid rgba(123,44,191,0.28)"
              : "1px solid rgba(148,163,184,0.18)",
            boxShadow: editorMode === "focus"
              ? "0 18px 38px rgba(123,44,191,0.14)"
              : "0 14px 28px rgba(15,23,42,0.06)",
          }}
        >
          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                fontSize: "0.78rem",
                fontWeight: 800,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: editorMode === "focus" ? "#6b21a8" : "#475569",
              }}>
                <span style={{ fontSize: "1rem" }}>{editorMode === "focus" ? "🎯" : "🔍"}</span>
                Precision View
              </span>
              <span style={{
                padding: "5px 10px",
                borderRadius: 999,
                background: editorMode === "focus" ? "rgba(255,255,255,0.72)" : "rgba(123,44,191,0.08)",
                color: editorMode === "focus" ? "#7b2cbf" : "#5b21b6",
                fontSize: "0.72rem",
                fontWeight: 800,
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.5)",
              }}>
                {currentViewLabel} · {viewportCopy.badge}
              </span>
            </div>
            <p style={{
              margin: 0,
              fontSize: "0.8rem",
              lineHeight: 1.55,
              color: "#475569",
            }}>
              {viewportCopy.helper}
            </p>
          </div>

          <button
            type="button"
            onClick={toggleEditorMode}
            style={{
              width: "100%",
              padding: "13px 16px",
              borderRadius: 16,
              border: editorMode === "focus" ? "1px solid rgba(255,255,255,0.22)" : "1px solid rgba(123,44,191,0.14)",
              background: editorMode === "focus"
                ? "linear-gradient(135deg, #6d28d9, #9333ea)"
                : "linear-gradient(135deg, #ffffff, #eef2ff)",
              color: editorMode === "focus" ? "#fff" : "#4c1d95",
              boxShadow: editorMode === "focus"
                ? "0 16px 30px rgba(123,44,191,0.22)"
                : "0 12px 24px rgba(79,70,229,0.12)",
              fontWeight: 800,
              fontSize: "0.88rem",
              letterSpacing: "0.01em",
            }}
          >
            {editorMode === "focus" ? "🪄 Show Full Mockup" : "🔎 Focus Safe Zone"}
          </button>
        </section>

        <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.04)", margin: 0 }} />

        <TextControls
          selectedObject={selectedObject}
          onAddText={onAddText}
          onModified={handleCanvasModified}
          onUpdateText={onUpdateText}
        />

        <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.04)", margin: 0 }} />

        <ImageUpload onAddImage={onAddImage} />

        <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.04)", margin: 0 }} />

        {/* Markup / pricing */}
        <div style={{ display: "grid", gap: 8 }}>
          <label style={{
            fontSize: "0.75rem",
            fontWeight: 700,
            color: "#475569",
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}>
            <span style={{ fontSize: "1rem" }}>💰</span> Markup (R)
          </label>
          <input
            type="number"
            min={0}
            value={markup}
            onChange={(e) => handleMarkupChange(Number(e.target.value))}
            style={{
              border: "1px solid rgba(0,0,0,0.06)",
              borderRadius: 14,
              padding: "10px 12px",
              fontSize: "0.85rem",
              width: "100%",
              boxSizing: "border-box",
              background: "rgba(255,255,255,0.7)",
              backdropFilter: "blur(8px)",
              WebkitBackdropFilter: "blur(8px)",
              transition: "all 0.2s ease",
            }}
          />
          <div style={{
            fontSize: "0.8rem",
            color: "#64748b",
            display: "grid",
            gap: 5,
            padding: "10px 12px",
            background: "rgba(255,255,255,0.5)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
            borderRadius: 14,
            border: "1px solid rgba(255,255,255,0.4)",
          }}>
            <span>Base cost: <strong>R{basePrice.toFixed(2)}</strong></span>
            <span>Sale price: <strong>R{pricing.salePrice.toFixed(2)}</strong></span>
            <span style={{ color: "#94a3b8", fontSize: "0.75rem" }}>
              + R{pricing.shipping.toFixed(2)} shipping (buyer pays)
            </span>
            <span style={{ color: "#94a3b8", fontSize: "0.75rem" }}>
              Platform fee: R{pricing.fee.toFixed(2)} ({platformFeePercent}% of markup)
            </span>
            <span style={{
              color: "#16a34a",
              fontWeight: 700,
              fontSize: "0.85rem",
              background: "rgba(22,163,74,0.06)",
              padding: "5px 10px",
              borderRadius: 10,
              marginTop: 2,
            }}>
              Your profit: R{pricing.profit.toFixed(2)}
            </span>
          </div>
        </div>

        <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.04)", margin: 0 }} />

        {/* Sellable colors */}
        <div style={{ display: "grid", gap: 6 }}>
          <label style={{
            fontSize: "0.75rem",
            fontWeight: 700,
            color: "#475569",
            textTransform: "uppercase",
            letterSpacing: "0.04em",
          }}>
            Colors to Sell
          </label>
          {BUYER_COLORS.map((c) => (
            <label key={c.hex} style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: "0.82rem",
              cursor: "pointer",
              padding: "4px 6px",
              borderRadius: 6,
              transition: "background 0.15s ease",
            }}>
              <input
                type="checkbox"
                checked={sellableColors.includes(c.hex)}
                onChange={(e) => {
                  if (e.target.checked) {
                    setSellableColors((prev) => [...prev, c.hex]);
                  } else {
                    // Must keep at least one
                    if (sellableColors.length > 1) {
                      const next = sellableColors.filter((h) => h !== c.hex);
                      setSellableColors(next);
                      // If preview color was removed, switch to the remaining one
                      if (previewColor === c.hex) setPreviewColor(next[0]);
                    }
                  }
                }}
                style={{ accentColor: BRAND_COLOR }}
              />
              <span style={{
                width: 20, height: 20, borderRadius: 5,
                background: c.hex, border: "1.5px solid #cbd5e1",
                display: "inline-block",
                boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
              }} />
              {c.name}
            </label>
          ))}
        </div>

        {/* Preview color */}
        <div style={{ display: "grid", gap: 6 }}>
          <label style={{
            fontSize: "0.75rem",
            fontWeight: 700,
            color: "#475569",
            textTransform: "uppercase",
            letterSpacing: "0.04em",
          }}>
            Website Preview Color
          </label>
          {BUYER_COLORS.filter((c) => sellableColors.includes(c.hex)).map((c) => (
            <label key={c.hex} style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: "0.82rem",
              cursor: "pointer",
              padding: "4px 6px",
              borderRadius: 6,
              transition: "background 0.15s ease",
            }}>
              <input
                type="radio"
                name="previewColor"
                checked={previewColor === c.hex}
                onChange={() => setPreviewColor(c.hex)}
                style={{ accentColor: BRAND_COLOR }}
              />
              <span style={{
                width: 20, height: 20, borderRadius: 5,
                background: c.hex, border: "1.5px solid #cbd5e1",
                display: "inline-block",
                boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
              }} />
              {c.name}
            </label>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={exporting}
          style={{
            background: exporting ? "#94a3b8" : "linear-gradient(135deg, #16a34a, #22c55e)",
            color: "#fff",
            border: "none",
            borderRadius: 16,
            padding: "14px 18px",
            cursor: exporting ? "wait" : "pointer",
            fontWeight: 700,
            fontSize: "0.92rem",
            boxShadow: exporting ? "none" : "0 8px 24px rgba(22,163,74,0.22)",
            transition: "all 0.3s cubic-bezier(0.22, 1, 0.36, 1)",
            letterSpacing: "0.01em",
            position: "relative",
            overflow: "hidden",
            transform: exporting ? "none" : "translateY(0)",
          }}
          onMouseEnter={(e) => { if (!exporting) { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 12px 32px rgba(22,163,74,0.28)"; } }}
          onMouseLeave={(e) => { e.currentTarget.style.transform = ""; e.currentTarget.style.boxShadow = exporting ? "none" : "0 8px 24px rgba(22,163,74,0.22)"; }}
        >
          {exporting ? "Exporting..." : "Finish Design"}
        </button>

        <button
          type="button"
          onClick={() => {
            if (!canvasHandle.current) return;
            const svg = canvasHandle.current.exportSVG();
            const blob = new Blob([svg], { type: "image/svg+xml" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "design.svg";
            a.click();
            URL.revokeObjectURL(url);
          }}
          style={{
            background: "rgba(255,255,255,0.6)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
            color: "#4f46e5",
            border: "1px solid rgba(79,70,229,0.15)",
            borderRadius: 14,
            padding: "9px 16px",
            cursor: "pointer",
            fontWeight: 600,
            fontSize: "0.82rem",
            transition: "all 0.2s ease",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
        >
          ⬇ Export SVG
        </button>

        <button
          type="button"
          onClick={async () => {
            if (!canvasHandle.current) return;
            try {
              const blob = await canvasHandle.current.exportRealisticMockup();
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "mockup-hd.png";
              a.click();
              URL.revokeObjectURL(url);
            } catch (err) {
              console.error("Mockup export failed:", err);
            }
          }}
          style={{
            background: "linear-gradient(135deg, #7c3aed, #a855f7)",
            color: "#fff",
            border: "none",
            borderRadius: 14,
            padding: "9px 16px",
            cursor: "pointer",
            fontWeight: 600,
            fontSize: "0.82rem",
            transition: "all 0.25s ease",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            boxShadow: "0 4px 16px rgba(124,58,237,0.18)",
          }}
        >
          🎨 Download HD Mockup
        </button>

        {/* Quality indicator */}
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "9px 12px",
          background: "rgba(240,253,244,0.7)",
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
          borderRadius: 12,
          border: "1px solid rgba(187,247,208,0.5)",
          fontSize: "0.72rem",
          color: "#166534",
        }}>
          <span style={{ fontSize: "0.9rem" }}>✨</span>
          <span><strong>HD Quality:</strong> 2000×2400px · 300 DPI · Print-ready PNG</span>
        </div>
      </div>

      {/* RIGHT PANEL — canvas + toolbar */}
      <div style={{ display: "grid", gap: 12, minWidth: 0 }}>
        
        <div style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "flex-start",
          gap: 12,
          padding: "12px 14px",
          background: "rgba(255,255,255,0.48)",
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
          borderRadius: 18,
          border: "1px solid rgba(255,255,255,0.45)",
          boxShadow: "0 4px 18px rgba(15,23,42,0.05)",
        }}>
          <div style={{
            display: "flex",
            gap: 0,
            background: "rgba(255,255,255,0.55)",
            backdropFilter: "blur(16px)",
            WebkitBackdropFilter: "blur(16px)",
            padding: "5px",
            borderRadius: 16,
            border: "1px solid rgba(255,255,255,0.45)",
            boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
            minWidth: 260,
          }}>
            <button
              type="button"
              onClick={() => switchView("front")}
              style={{
                flex: 1,
                padding: "9px 14px",
                borderRadius: 12,
                border: "none",
                background: currentView === "front" ? "rgba(255,255,255,0.88)" : "transparent",
                fontWeight: currentView === "front" ? 700 : 500,
                color: currentView === "front" ? "#1e293b" : "#64748b",
                cursor: "pointer",
                transition: "all 0.25s ease",
                boxShadow: currentView === "front" ? "0 2px 8px rgba(0,0,0,0.06)" : "none",
                fontSize: "0.85rem",
              }}
            >
              👕 Front View
            </button>
            <button
              type="button"
              onClick={() => switchView("back")}
              style={{
                flex: 1,
                padding: "9px 14px",
                borderRadius: 12,
                border: "none",
                background: currentView === "back" ? "rgba(255,255,255,0.88)" : "transparent",
                fontWeight: currentView === "back" ? 700 : 500,
                color: currentView === "back" ? "#1e293b" : "#64748b",
                cursor: "pointer",
                transition: "all 0.25s ease",
                boxShadow: currentView === "back" ? "0 2px 8px rgba(0,0,0,0.06)" : "none",
                fontSize: "0.85rem",
              }}
            >
              👕 Back View
            </button>
          </div>

        </div>

        <ToolBar
          hasSelection={hasSelection}
          canUndo={canUndo}
          canRedo={canRedo}
          onDelete={onDelete}
          onUndo={onUndo}
          onRedo={onRedo}
          onBringForward={onBringForward}
          onSendBackward={onSendBackward}
          onAlign={onAlign}
          onDuplicate={onDuplicate}
          showGrid={showGrid}
          onToggleGrid={onToggleGrid}
          zoom={zoom}
          onResetZoom={onResetZoom}
        />

        <DesignCanvas
          ref={canvasHandle}
          tshirtColor={tshirtColor}
          sideView={currentView}
          presentationMode={editorMode}
          maxDisplayWidth={viewportCopy.canvasMaxWidth}
          onSelectionChange={handleSelectionChange}
          onModified={handleCanvasModified}
          onZoomChange={setZoomState}
        />

        <p
          style={{
            fontSize: "0.72rem",
            color: "#94a3b8",
            textAlign: "center",
            margin: 0,
            padding: "4px 0",
            fontStyle: "italic",
          }}
        >
          Click to select · Drag to move · Corner handles to resize · Rotate via handle ·
          Double-click text to edit · Ctrl+D to duplicate · Ctrl+Scroll to zoom
        </p>

        {/* Layers Panel */}
        <LayersPanel
          objects={layerObjects}
          selectedId={selectedObject?.id ?? null}
          onSelect={onLayerSelect}
          onReorder={onLayerReorder}
          onToggleVisibility={onLayerToggleVisibility}
          onDelete={onLayerDelete}
        />

        {/* Arc / Curved Text Control */}
        {selectedObject?.type === "text" && (
          <div style={{
            background: "rgba(255,255,255,0.55)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            border: "1px solid rgba(255,255,255,0.45)",
            borderRadius: 16,
            padding: "14px 16px",
            display: "grid",
            gap: 8,
            boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
          }}>
            <label style={{
              fontSize: "0.72rem",
              fontWeight: 700,
              color: "#475569",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}>
              <span style={{ fontSize: "0.9rem" }}>⌒</span> Text Curve
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <input
                type="range"
                min={-500}
                max={500}
                step={10}
                value={(selectedObject as TextObject).arcRadius ?? 0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onUpdateText(selectedObject.id, { arcRadius: val });
                  handleCanvasModified();
                }}
                style={{ flex: 1, cursor: "pointer", accentColor: BRAND_COLOR }}
                title="Curve text along an arc"
              />
              <span style={{
                fontSize: "0.72rem",
                color: "#475569",
                minWidth: 36,
                textAlign: "right",
                fontWeight: 600,
                fontVariantNumeric: "tabular-nums",
              }}>
                {(selectedObject as TextObject).arcRadius ?? 0}
              </span>
              {(selectedObject as TextObject).arcRadius !== 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateText(selectedObject.id, { arcRadius: 0 });
                    handleCanvasModified();
                  }}
                  style={{
                    background: "rgba(255,255,255,0.6)",
                    border: "1px solid rgba(0,0,0,0.06)",
                    borderRadius: 8,
                    padding: "3px 10px",
                    cursor: "pointer",
                    fontSize: "0.7rem",
                    color: "#64748b",
                    backdropFilter: "blur(8px)",
                    WebkitBackdropFilter: "blur(8px)",
                  }}
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
    </div>
  );
}
