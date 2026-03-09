/* ------------------------------------------------------------------ *
 *  DesignTool — Native Canvas 2D product design editor                *
 *                                                                      *
 *  Composes:  ColorPicker · DesignCanvas (Canvas2D) · TextControls    *
 *             ImageUpload · ToolBar · pricing preview                 *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TSHIRT_COLORS } from "./templates/tshirt";
import { DesignCanvas, type CanvasHandle } from "./canvas/DesignCanvasV2";
import type { DesignObject, TextObject, ImageObject, ShapeObject, ShapeType, ImageFilters, DesignState, DesignExportPayload } from "./engine/types";
import { isGradientFill } from "./engine/types";
import { ColorPicker } from "./controls/ColorPicker";
import { TextControls } from "./controls/TextControlsV2";
import { ImageUpload } from "./controls/ImageUpload";
import { ToolBar } from "./controls/ToolBar";
import { LayersPanel } from "./controls/LayersPanel";
import { ShapePicker } from "./controls/ShapePicker";
import { GradientPicker } from "./controls/GradientPicker";
import { ColorWheel } from "./controls/ColorWheel";
import { FilterPanel } from "./controls/FilterPanel";
import { ShortcutsOverlay } from "./controls/ShortcutsOverlay";
import { ClipartBrowser } from "./controls/ClipartBrowser";
import { HistoryPanel, type HistorySnapshot } from "./controls/HistoryPanel";
import { DESIGN_TEMPLATES, TEMPLATE_CATEGORIES, type TemplateCategory } from "./templates/designTemplates";
import type { ClipartItem } from "./clipart/clipartLibrary";
import { validateDesign } from "./engine/printValidation";
import { exportAsPDF } from "./export/exportPDF";
import { getViewportCopy, type EditorViewportMode } from "./viewModes";
import { StorefrontPreview } from "./preview/StorefrontPreview";
import { SplitViewPreview } from "./preview/SplitViewPreview";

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
  /** Called when user clicks back. */
  onBack?: () => void;
  /** Whether editing an existing product. */
  editMode?: boolean;
};

/* ------------------------------------------------------------------ *
 *  Constants                                                          *
 * ------------------------------------------------------------------ */

const MAX_HISTORY = 40;
const HISTORY_DEBOUNCE_MS = 300;

/* ------------------------------------------------------------------ *
 *  Component                                                          *
 * ------------------------------------------------------------------ */

/* Sidebar tab types */
type SidebarTab = "colors" | "text" | "shapes" | "images" | "clipart" | "templates" | "layers" | "history" | "pricing" | "settings" | "preview" | null;

export function DesignTool({
  basePrice,
  shippingFlat = 100,
  platformFeePercent = 15,
  onDesignExport,
  onFullExport,
  onMarkupChange,
  initialState,
  onBack,
  editMode,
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

  /* ---- F11: Shortcuts overlay / F13: History / F9: Templates ------- */
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [historySnapshots, setHistorySnapshots] = useState<HistorySnapshot[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const historyIdRef = useRef(0);
  const [templateCategory, setTemplateCategory] = useState<TemplateCategory | "all">("all");
  /* ---- F11: Copy/paste clipboard ----------------------------------- */
  const clipboardRef = useRef<string | null>(null);
  /* ---- F27/F29: Preview state --------------------------------------- */
  const [splitViewVisible, setSplitViewVisible] = useState(false);
  const [storefrontViewMode, setStorefrontViewMode] = useState<"card" | "pdp">("card");
  const [previewDesignUrl, setPreviewDesignUrl] = useState<string | null>(null);
  const previewTickRef = useRef(0);

  /* ---- Sidebar tab state ------------------------------------------ */
  const [activeTab, setActiveTab] = useState<SidebarTab>(null);
  const toggleTab = useCallback((tab: SidebarTab) => {
    setActiveTab((prev) => prev === tab ? null : tab);
  }, []);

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

      // F13: Record visual history snapshot
      const newId = ++historyIdRef.current;
      const snapshot: HistorySnapshot = {
        id: newId, timestamp: Date.now(), thumbnail: null, starred: false,
      };
      setHistorySnapshots((prev) => {
        const trimmed = prev.slice(0, historyIdx.current);
        const next = [...trimmed, snapshot];
        if (next.length > 100) next.shift();
        return next;
      });
      setHistoryIndex(historyIdx.current);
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
    // F29: Update preview URL for split-view (throttled in component)
    previewTickRef.current++;
    if (splitViewVisible || activeTab === "preview") {
      try {
        canvasHandle.current?.exportRealisticMockup?.()
          .then((blob: Blob) => {
            const url = URL.createObjectURL(blob);
            setPreviewDesignUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return url; });
          })
          .catch(() => {/* ignore export errors during editing */});
      } catch {/* ignore */}
    }
  }, [pushHistory, splitViewVisible, activeTab]);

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

  const onLayerToggleLock = useCallback((id: string) => {
    const engine = canvasHandle.current?.getEngine();
    if (!engine) return;
    const obj = engine.getObject(id);
    if (obj) {
      engine.updateObject(id, { locked: !obj.locked });
      syncLayers();
    }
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
      // F3: Select all
      if ((e.ctrlKey || e.metaKey) && e.key === "a") {
        e.preventDefault();
        const engine = canvasHandle.current?.getEngine();
        if (engine) engine.selectAll();
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (hasSelection) {
          e.preventDefault();
          onDelete();
        }
      }
      // F11: Escape — deselect
      if (e.key === "Escape") {
        const engine = canvasHandle.current?.getEngine();
        if (engine) { engine.clearSelection(); setSelectedObject(null); setHasSelection(false); }
        setShowShortcuts(false);
      }
      // F11: Copy (Ctrl+C)
      if ((e.ctrlKey || e.metaKey) && e.key === "c" && hasSelection && selectedObject) {
        e.preventDefault();
        clipboardRef.current = JSON.stringify(selectedObject);
      }
      // F11: Cut (Ctrl+X)
      if ((e.ctrlKey || e.metaKey) && e.key === "x" && hasSelection && selectedObject) {
        e.preventDefault();
        clipboardRef.current = JSON.stringify(selectedObject);
        onDelete();
      }
      // F11: Paste (Ctrl+V)
      if ((e.ctrlKey || e.metaKey) && e.key === "v" && clipboardRef.current) {
        e.preventDefault();
        const engine = canvasHandle.current?.getEngine();
        if (engine) {
          try {
            const obj = JSON.parse(clipboardRef.current);
            obj.id = Math.random().toString(36).slice(2, 10);
            obj.x += 15;
            obj.y += 15;
            engine.addObjectDirect(obj);
            handleCanvasModified();
          } catch { /* invalid clipboard */ }
        }
      }
      // F11: Tab / Shift+Tab — cycle through objects
      if (e.key === "Tab") {
        e.preventDefault();
        const engine = canvasHandle.current?.getEngine();
        if (engine) {
          const objs = engine.getObjects();
          if (objs.length === 0) return;
          const currentIdx = objs.findIndex((o) => o.id === selectedObject?.id);
          const nextIdx = e.shiftKey
            ? (currentIdx <= 0 ? objs.length - 1 : currentIdx - 1)
            : (currentIdx >= objs.length - 1 ? 0 : currentIdx + 1);
          engine.selectObject(objs[nextIdx].id);
        }
      }
      // F11: [ ] — layer ordering
      if (e.key === "[" && hasSelection) {
        e.preventDefault();
        onSendBackward();
      }
      if (e.key === "]" && hasSelection) {
        e.preventDefault();
        onBringForward();
      }
      // F11: + / - — zoom
      if (e.key === "=" || e.key === "+") {
        const engine = canvasHandle.current?.getEngine();
        if (engine) { engine.setZoom(Math.min(5, engine.getZoom() + 0.1)); }
      }
      if (e.key === "-") {
        const engine = canvasHandle.current?.getEngine();
        if (engine) { engine.setZoom(Math.max(0.2, engine.getZoom() - 0.1)); }
      }
      // F11: 0 — reset zoom
      if (e.key === "0" && !e.ctrlKey && !e.metaKey) {
        const engine = canvasHandle.current?.getEngine();
        if (engine) { engine.setZoom(1); }
      }
      // F11: ? — show shortcuts overlay
      if (e.key === "?" || (e.key === "/" && e.shiftKey)) {
        setShowShortcuts((prev) => !prev);
      }
      // F12: Ctrl+L — toggle lock
      if ((e.ctrlKey || e.metaKey) && e.key === "l" && hasSelection && selectedObject) {
        e.preventDefault();
        const engine = canvasHandle.current?.getEngine();
        if (engine) {
          engine.updateObject(selectedObject.id, { locked: !selectedObject.locked });
          const updated = engine.getObject(selectedObject.id);
          if (updated) setSelectedObject({ ...updated });
          handleCanvasModified();
        }
      }
      // E1: Arrow key nudging — 1px default, 10px with Shift
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) && hasSelection && selectedObject) {
        e.preventDefault();
        const engine = canvasHandle.current?.getEngine();
        if (!engine) return;
        const step = e.shiftKey ? 10 : 1;
        let dx = 0, dy = 0;
        if (e.key === "ArrowLeft") dx = -step;
        if (e.key === "ArrowRight") dx = step;
        if (e.key === "ArrowUp") dy = -step;
        if (e.key === "ArrowDown") dy = step;
        // Multi-select nudge
        if (engine.isMultiSelected()) {
          engine.moveSelectedObjects(dx, dy);
        } else {
          engine.updateObject(selectedObject.id, {
            x: selectedObject.x + dx,
            y: selectedObject.y + dy,
          });
        }
        handleCanvasModified();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onUndo, onRedo, onDelete, onDuplicate, onBringForward, onSendBackward, hasSelection, selectedObject, handleCanvasModified]);

  /* ---- Sidebar tab definitions ------------------------------------ */

  const SIDEBAR_TABS: Array<{ id: SidebarTab; icon: string; label: string }> = [
    { id: "colors", icon: "🎨", label: "Colors" },
    { id: "text", icon: "T", label: "Text" },
    { id: "shapes", icon: "◆", label: "Shapes" },
    { id: "images", icon: "🖼", label: "Images" },
    { id: "clipart", icon: "✿", label: "Clipart" },
    { id: "templates", icon: "📋", label: "Templates" },
    { id: "layers", icon: "☰", label: "Layers" },
    { id: "history", icon: "↻", label: "History" },
    { id: "pricing", icon: "💰", label: "Pricing" },
    { id: "settings", icon: "⚙", label: "Settings" },
    { id: "preview", icon: "👁", label: "Preview" },
  ];

  /* ---- Render ----------------------------------------------------- */

  const panelBg = "rgba(255,255,255,0.88)";
  const panelBorder = "1px solid rgba(0,0,0,0.06)";
  const panelShadow = "0 8px 32px rgba(0,0,0,0.08)";
  const panelBlur = "blur(20px) saturate(1.6)";
  const panelRadius = 16;

  return (
    <div style={{
      position: "relative",
      width: "100%",
      height: "calc(100vh - 64px)",
      display: "flex",
      overflow: "hidden",
      background: "linear-gradient(165deg, #f1f0fb 0%, #e8eaf6 30%, #f0f4f8 70%, #e3e8f0 100%)",
    }}>
      {/* Auto-save restore banner */}
      {showRestore && (
        <div style={{
          position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)", zIndex: 60,
          display: "flex", alignItems: "center", gap: 12,
          padding: "10px 18px", background: "rgba(254,243,199,0.95)", borderRadius: 14,
          border: "1px solid rgba(245,158,11,0.3)", fontSize: "0.82rem",
          backdropFilter: "blur(12px)", boxShadow: "0 4px 16px rgba(245,158,11,0.15)",
        }}>
          <span>Unsaved design found. Restore it?</span>
          <button type="button" onClick={restoreAutosave}
            style={{ background: "linear-gradient(135deg, #f59e0b, #fbbf24)", color: "#fff", border: "none", borderRadius: 10, padding: "6px 14px", cursor: "pointer", fontWeight: 600, fontSize: "0.78rem" }}>
            Restore
          </button>
          <button type="button" onClick={dismissAutosave}
            style={{ background: "rgba(255,255,255,0.6)", color: "#92400e", border: "1px solid rgba(245,158,11,0.3)", borderRadius: 10, padding: "6px 14px", cursor: "pointer", fontSize: "0.78rem" }}>
            Dismiss
          </button>
        </div>
      )}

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
            ←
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

        {/* Export buttons at bottom */}
        <button type="button" onClick={handleExport} disabled={exporting} title="Finish Design"
          style={{
            width: 42, height: 42, borderRadius: 12, border: "none",
            background: exporting ? "#94a3b8" : "linear-gradient(135deg, #16a34a, #22c55e)",
            color: "#fff", cursor: exporting ? "wait" : "pointer",
            fontSize: "0.85rem", fontWeight: 700,
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: "0 4px 12px rgba(22,163,74,0.25)",
          }}
        >
          ✓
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
            <button type="button" onClick={() => setActiveTab(null)}
              style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", fontSize: "1.1rem", padding: 4 }}>
              ×
            </button>
          </div>

          {/* COLORS PANEL */}
          {activeTab === "colors" && (
            <>
              <ColorPicker selectedColor={tshirtColor} onColorChange={handleColorChange} />
              <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "4px 0" }} />
              <div style={{ display: "grid", gap: 6 }}>
                <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Colors to Sell
                </label>
                {BUYER_COLORS.map((c) => (
                  <label key={c.hex} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.82rem", cursor: "pointer", padding: "4px 6px", borderRadius: 6 }}>
                    <input type="checkbox" checked={sellableColors.includes(c.hex)}
                      onChange={(e) => {
                        if (e.target.checked) setSellableColors((prev) => [...prev, c.hex]);
                        else if (sellableColors.length > 1) {
                          const next = sellableColors.filter((h) => h !== c.hex);
                          setSellableColors(next);
                          if (previewColor === c.hex) setPreviewColor(next[0]);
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
                      onChange={() => setPreviewColor(c.hex)} style={{ accentColor: BRAND_COLOR }} />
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
                      <span style={{ fontSize: "0.9rem" }}>⌒</span> Text Curve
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
              // Insert clipart as a shape with the SVG path stored in the id for identification
              engine.addShape("badge", { fill: "#475569", width: 100, height: 100 });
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
                      onClick={() => {
                        if (!canvasHandle.current) return;
                        canvasHandle.current.loadFromJSON({ objects: template.objects });
                        setTshirtColor(template.tshirtColor);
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
              onJumpTo={(i) => {
                if (i >= 0 && i < historyRef.current.length && canvasHandle.current) {
                  historyIdx.current = i;
                  const snap = historyRef.current[i];
                  canvasHandle.current.loadFromJSON(snap.json);
                  if (snap.tshirtColor) setTshirtColor(snap.tshirtColor);
                  setHistoryIndex(i);
                  forceRender((n) => n + 1);
                  syncLayers();
                }
              }}
              onStar={(i) => {
                setHistorySnapshots((prev) => prev.map((s, idx) =>
                  idx === i ? { ...s, starred: !s.starred } : s
                ));
              }}
              onLabel={(i, label) => {
                setHistorySnapshots((prev) => prev.map((s, idx) =>
                  idx === i ? { ...s, label } : s
                ));
              }}
            />
          )}

          {/* PRICING PANEL */}
          {activeTab === "pricing" && (
            <div style={{ display: "grid", gap: 10 }}>
              <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em", display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: "1rem" }}>💰</span> Markup (R)
              </label>
              <input type="number" min={0} value={markup}
                onChange={(e) => handleMarkupChange(Number(e.target.value))}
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
                    {editorMode === "focus" ? "🎯 Focus Mode" : "🔍 Full Mockup"}
                  </span>
                  <span style={{ padding: "3px 10px", borderRadius: 999, background: "rgba(0,0,0,0.04)", fontSize: "0.7rem", fontWeight: 700, color: "#64748b" }}>
                    {currentViewLabel} · {viewportCopy.badge}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: "0.78rem", color: "#64748b", lineHeight: 1.5 }}>{viewportCopy.helper}</p>
                <button type="button" onClick={toggleEditorMode}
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

              {/* Export options */}
              <button type="button" onClick={() => {
                if (!canvasHandle.current) return;
                const svg = canvasHandle.current.exportSVG();
                const blob = new Blob([svg], { type: "image/svg+xml" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a"); a.href = url; a.download = "design.svg"; a.click();
                URL.revokeObjectURL(url);
              }}
                style={{ background: "rgba(0,0,0,0.03)", border: "1px solid rgba(0,0,0,0.06)", borderRadius: 12, padding: "9px 14px", cursor: "pointer", fontWeight: 600, fontSize: "0.8rem", color: "#4f46e5", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                ⬇ Export SVG
              </button>

              <button type="button" onClick={async () => {
                if (!canvasHandle.current) return;
                try {
                  const blob = await canvasHandle.current.exportRealisticMockup();
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a"); a.href = url; a.download = "mockup-hd.png"; a.click();
                  URL.revokeObjectURL(url);
                } catch (err) { console.error("Mockup export failed:", err); }
              }}
                style={{ background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff", border: "none", borderRadius: 12, padding: "9px 14px", cursor: "pointer", fontWeight: 600, fontSize: "0.8rem", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, boxShadow: "0 4px 12px rgba(124,58,237,0.18)" }}>
                🎨 Download HD Mockup
              </button>

              {/* F18: PDF Export */}
              <button type="button" onClick={async () => {
                if (!canvasHandle.current) return;
                try {
                  const pngBlob = await canvasHandle.current.exportPrintArea(300);
                  const pdfBlob = await exportAsPDF(pngBlob, { dpi: 300, cropMarks: true, title: "Zomieks Design" });
                  const url = URL.createObjectURL(pdfBlob);
                  const a = document.createElement("a"); a.href = url; a.download = "design-print-ready.pdf"; a.click();
                  URL.revokeObjectURL(url);
                } catch (err) { console.error("PDF export failed:", err); }
              }}
                style={{ background: "rgba(0,0,0,0.03)", border: "1px solid rgba(0,0,0,0.06)", borderRadius: 12, padding: "9px 14px", cursor: "pointer", fontWeight: 600, fontSize: "0.8rem", color: "#dc2626", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                📄 Export PDF (Print-Ready)
              </button>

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
                ✓ Validate for Print
              </button>

              <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 10px", background: "rgba(22,163,74,0.05)", borderRadius: 10, fontSize: "0.7rem", color: "#166534" }}>
                <span>✨</span> <strong>HD Quality:</strong> 2000×2400px · 300 DPI
              </div>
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
                <button type="button" onClick={() => setSplitViewVisible((v) => !v)}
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
        </div>
      )}
      {/* ========== CENTER — Canvas area (fills remaining space) ========== */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", position: "relative", minWidth: 0 }}>

        {/* TOP FLOATING TOOLBAR */}
        <div style={{
          position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)",
          zIndex: 20, display: "flex", alignItems: "center", gap: 8,
          padding: "6px 10px",
          background: panelBg, backdropFilter: panelBlur,
          borderRadius: panelRadius, border: panelBorder, boxShadow: panelShadow,
        }}>
          {/* Front/Back toggle */}
          <div style={{ display: "flex", gap: 0, background: "rgba(0,0,0,0.03)", padding: 3, borderRadius: 10 }}>
            {(["front", "back"] as const).map((side) => (
              <button key={side} type="button" onClick={() => switchView(side)}
                style={{
                  padding: "6px 14px", borderRadius: 8, border: "none",
                  background: currentView === side ? "#fff" : "transparent",
                  fontWeight: currentView === side ? 700 : 500,
                  color: currentView === side ? "#1e293b" : "#94a3b8",
                  cursor: "pointer", fontSize: "0.78rem", transition: "all 0.2s",
                  boxShadow: currentView === side ? "0 1px 4px rgba(0,0,0,0.06)" : "none",
                  textTransform: "capitalize",
                }}>
                {side}
              </button>
            ))}
          </div>

          <div style={{ width: 1, height: 20, background: "rgba(0,0,0,0.06)" }} />

          {/* Toolbar buttons */}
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
        </div>

        {/* F29: Split-view live preview */}
        <SplitViewPreview
          designImageUrl={previewDesignUrl}
          tshirtColor={tshirtColor}
          sideView={currentView}
          visible={splitViewVisible}
          onToggle={() => setSplitViewVisible((v) => !v)}
          renderTick={previewTickRef.current}
        />

        {/* CANVAS — fills available space */}
        <div style={{
          flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
          padding: "48px 24px 24px",
          overflow: "hidden",
        }}
          onClick={(e) => {
            // Click on canvas background → close sidebar panel
            if (e.target === e.currentTarget) setActiveTab(null);
          }}
        >
          <DesignCanvas
            ref={canvasHandle}
            tshirtColor={tshirtColor}
            sideView={currentView}
            presentationMode={editorMode}
            maxDisplayWidth={(() => {
              // B3: Dynamic scaling — fill ~75% of viewport height
              const vh = window.innerHeight - 64; // subtract header
              const targetHeight = vh * 0.75;
              // Canvas aspect ratio is 5:6, so width = height * 5/6
              const widthFromHeight = targetHeight * (5 / 6);
              // Also constrain to available horizontal space (minus sidebars)
              const sidebarWidth = 56 + (activeTab ? 280 : 0) + (hasSelection ? 260 : 0);
              const availableWidth = window.innerWidth - sidebarWidth - 48;
              return Math.min(widthFromHeight, availableWidth, 1200);
            })()}
            onSelectionChange={handleSelectionChange}
            onModified={handleCanvasModified}
            onZoomChange={setZoomState}
          />
        </div>

        {/* BOTTOM BAR — pricing summary + finish */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "10px 20px",
          background: panelBg, backdropFilter: panelBlur,
          borderTop: panelBorder,
          gap: 16, flexWrap: "wrap",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: "0.8rem", color: "#64748b" }}>
            <span>Sale: <strong style={{ color: "#1e293b" }}>R{pricing.salePrice.toFixed(2)}</strong></span>
            <span>Profit: <strong style={{ color: "#16a34a" }}>R{pricing.profit.toFixed(2)}</strong></span>
            <span style={{ color: "#94a3b8" }}>+ R{pricing.shipping.toFixed(2)} shipping</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: "0.72rem", color: "#94a3b8", fontStyle: "italic" }}>
              {currentViewLabel} · {viewportCopy.badge}
            </span>
            <button type="button" onClick={handleExport} disabled={exporting}
              style={{
                background: exporting ? "#94a3b8" : "linear-gradient(135deg, #16a34a, #22c55e)",
                color: "#fff", border: "none", borderRadius: 12,
                padding: "9px 24px", cursor: exporting ? "wait" : "pointer",
                fontWeight: 700, fontSize: "0.85rem",
                boxShadow: exporting ? "none" : "0 4px 16px rgba(22,163,74,0.2)",
              }}>
              {exporting ? "Exporting..." : editMode ? "Save Design" : "Finish Design"}
            </button>
          </div>
        </div>
      </div>

      {/* ========== RIGHT CONTEXT PANEL (properties for selected object) ========== */}
      {hasSelection && selectedObject && (
        <div style={{
          width: 260, flexShrink: 0,
          background: panelBg, backdropFilter: panelBlur,
          borderLeft: panelBorder, boxShadow: panelShadow,
          overflowY: "auto", padding: "16px 14px",
          display: "flex", flexDirection: "column", gap: 12,
        }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontWeight: 700, fontSize: "0.85rem", color: "#1e293b" }}>
              {selectedObject.type === "text" ? "Text Properties" : selectedObject.type === "shape" ? "Shape Properties" : "Image Properties"}
            </span>
            <button type="button" onClick={() => {
              const engine = canvasHandle.current?.getEngine();
              if (engine) { engine.clearSelection(); setSelectedObject(null); setHasSelection(false); }
            }}
              style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", fontSize: "1rem" }}>
              ×
            </button>
          </div>

          {/* E1: Precision numeric inputs for position/size */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {[
              { label: "X", value: Math.round(selectedObject.x), onChange: (v: number) => {
                const engine = canvasHandle.current?.getEngine();
                if (engine) { engine.updateObject(selectedObject.id, { x: v }); handleCanvasModified(); }
              }},
              { label: "Y", value: Math.round(selectedObject.y), onChange: (v: number) => {
                const engine = canvasHandle.current?.getEngine();
                if (engine) { engine.updateObject(selectedObject.id, { y: v }); handleCanvasModified(); }
              }},
              { label: "W", value: Math.round(selectedObject.width * selectedObject.scaleX), onChange: (v: number) => {
                const engine = canvasHandle.current?.getEngine();
                if (engine && selectedObject.width > 0) {
                  engine.updateObject(selectedObject.id, { scaleX: v / selectedObject.width });
                  handleCanvasModified();
                }
              }},
              { label: "H", value: Math.round(selectedObject.height * selectedObject.scaleY), onChange: (v: number) => {
                const engine = canvasHandle.current?.getEngine();
                if (engine && selectedObject.height > 0) {
                  engine.updateObject(selectedObject.id, { scaleY: v / selectedObject.height });
                  handleCanvasModified();
                }
              }},
            ].map((field) => (
              <div key={field.label}>
                <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>{field.label}</label>
                <input type="number" value={field.value}
                  onChange={(e) => { const v = Number(e.target.value); if (isFinite(v)) field.onChange(v); }}
                  style={{
                    width: "100%", padding: "5px 8px", fontSize: "0.78rem", fontWeight: 600,
                    fontVariantNumeric: "tabular-nums", border: "1px solid rgba(0,0,0,0.08)",
                    borderRadius: 6, background: "#fff", color: "#1e293b", outline: "none",
                    boxSizing: "border-box",
                  }}
                  onFocus={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
                  onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
                />
              </div>
            ))}
          </div>

          <div>
            <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>Rotation</label>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input type="number" value={Math.round((selectedObject.rotation * 180) / Math.PI)}
                onChange={(e) => {
                  const deg = Number(e.target.value);
                  if (isFinite(deg)) {
                    const engine = canvasHandle.current?.getEngine();
                    if (engine) { engine.updateObject(selectedObject.id, { rotation: (deg * Math.PI) / 180 }); handleCanvasModified(); }
                  }
                }}
                style={{
                  width: "100%", padding: "5px 8px", fontSize: "0.78rem", fontWeight: 600,
                  fontVariantNumeric: "tabular-nums", border: "1px solid rgba(0,0,0,0.08)",
                  borderRadius: 6, background: "#fff", color: "#1e293b", outline: "none",
                  boxSizing: "border-box",
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
              />
              <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>°</span>
            </div>
          </div>

          {/* E3: Opacity slider */}
          <div>
            <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Opacity — {Math.round((selectedObject.opacity ?? 1) * 100)}%
            </label>
            <input type="range" min={0} max={100} step={1}
              value={Math.round((selectedObject.opacity ?? 1) * 100)}
              onChange={(e) => {
                const engine = canvasHandle.current?.getEngine();
                if (engine) { engine.updateObject(selectedObject.id, { opacity: Number(e.target.value) / 100 }); handleCanvasModified(); }
              }}
              style={{ width: "100%", accentColor: BRAND_COLOR }}
            />
          </div>

          {/* Blend mode (all object types) */}
          <div>
            <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Blend Mode
            </label>
            <select
              value={selectedObject.blendMode ?? "normal"}
              onChange={(e) => {
                const engine = canvasHandle.current?.getEngine();
                if (engine) { engine.updateObject(selectedObject.id, { blendMode: e.target.value as DesignObject["blendMode"] }); handleCanvasModified(); }
              }}
              style={{
                width: "100%", padding: "5px 8px", fontSize: "0.78rem",
                border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6,
                background: "#fff", color: "#1e293b", outline: "none",
                textTransform: "capitalize",
              }}
            >
              {(["normal", "multiply", "screen", "overlay", "darken", "lighten"] as const).map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "2px 0" }} />

          {/* Image filters (image objects only) */}
          {selectedObject.type === "image" && (() => {
            const imgObj = selectedObject as ImageObject;
            const filters = imgObj.filters ?? { brightness: 100, contrast: 100, saturation: 100, blur: 0, hueRotate: 0 };
            return (
              <div style={{ display: "grid", gap: 8 }}>
                <label style={{ fontSize: "0.68rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", display: "flex", alignItems: "center", gap: 5 }}>
                  Image Filters
                </label>
                <FilterPanel
                  filters={filters}
                  onFiltersChange={(newFilters: ImageFilters) => {
                    const engine = canvasHandle.current?.getEngine();
                    if (engine) { engine.updateObject(selectedObject.id, { filters: newFilters } as Partial<ImageObject>); handleCanvasModified(); }
                  }}
                />
                <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "2px 0" }} />
              </div>
            );
          })()}

          {/* Text-specific properties */}
          {selectedObject.type === "text" && (
            <TextControls
              selectedObject={selectedObject}
              onAddText={onAddText}
              onModified={handleCanvasModified}
              onUpdateText={onUpdateText}
            />
          )}

          {/* Text curve (if text selected) */}
          {selectedObject.type === "text" && (
            <div style={{ display: "grid", gap: 6 }}>
              <label style={{ fontSize: "0.68rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", display: "flex", alignItems: "center", gap: 5 }}>
                ⌒ Text Curve
              </label>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input type="range" min={-500} max={500} step={10}
                  value={(selectedObject as TextObject).arcRadius ?? 0}
                  onChange={(e) => { onUpdateText(selectedObject.id, { arcRadius: Number(e.target.value) }); handleCanvasModified(); }}
                  style={{ flex: 1, accentColor: BRAND_COLOR }}
                />
                <span style={{ fontSize: "0.7rem", color: "#64748b", minWidth: 30, textAlign: "right", fontWeight: 600 }}>
                  {(selectedObject as TextObject).arcRadius ?? 0}
                </span>
              </div>
            </div>
          )}

          {/* Shape-specific properties */}
          {selectedObject.type === "shape" && (() => {
            const shape = selectedObject as ShapeObject;
            const updateShape = (props: Partial<ShapeObject>) => {
              const engine = canvasHandle.current?.getEngine();
              if (engine) { engine.updateObject(shape.id, props); handleCanvasModified(); }
            };
            return (
              <div style={{ display: "grid", gap: 8 }}>
                <div>
                  <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>Fill</label>
                  <GradientPicker value={shape.fill} onChange={(fill) => updateShape({ fill })} />
                </div>
                <div>
                  <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>Stroke Color</label>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input type="color" value={shape.stroke || "#000000"}
                      onChange={(e) => updateShape({ stroke: e.target.value, strokeWidth: shape.strokeWidth || 2 })}
                      style={{ width: 40, height: 30, border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6, cursor: "pointer", padding: 2 }}
                    />
                    <input type="number" min={0} max={20} step={1} value={shape.strokeWidth}
                      onChange={(e) => updateShape({ strokeWidth: Number(e.target.value) })}
                      placeholder="Width"
                      style={{ flex: 1, padding: "5px 8px", fontSize: "0.78rem", fontWeight: 600, border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6, background: "#fff", color: "#1e293b", outline: "none", boxSizing: "border-box" }}
                    />
                    {shape.stroke && (
                      <button type="button" onClick={() => updateShape({ stroke: "", strokeWidth: 0 })}
                        style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid rgba(0,0,0,0.06)", background: "#fff", cursor: "pointer", fontSize: "0.65rem", color: "#94a3b8" }}>
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                {shape.shapeType === "rectangle" && (
                  <div>
                    <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      Corner Radius — {shape.cornerRadius}px
                    </label>
                    <input type="range" min={0} max={50} step={1} value={shape.cornerRadius}
                      onChange={(e) => updateShape({ cornerRadius: Number(e.target.value) })}
                      style={{ width: "100%", accentColor: BRAND_COLOR }}
                    />
                  </div>
                )}
                {shape.shapeType === "star" && (
                  <div>
                    <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      Points — {shape.points}
                    </label>
                    <input type="range" min={3} max={12} step={1} value={shape.points}
                      onChange={(e) => updateShape({ points: Number(e.target.value) })}
                      style={{ width: "100%", accentColor: BRAND_COLOR }}
                    />
                  </div>
                )}
                {(shape.shapeType === "arrow" || shape.shapeType === "line") && (
                  <div>
                    <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>Arrow Head</label>
                    <select value={shape.arrowHead}
                      onChange={(e) => updateShape({ arrowHead: e.target.value as ShapeObject["arrowHead"] })}
                      style={{ width: "100%", padding: "5px 8px", fontSize: "0.78rem", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6, background: "#fff", color: "#1e293b" }}>
                      <option value="none">None</option>
                      <option value="start">Start</option>
                      <option value="end">End</option>
                      <option value="both">Both</option>
                    </select>
                  </div>
                )}
              </div>
            );
          })()}

          <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "2px 0" }} />

          {/* E1: Alignment buttons */}
          <div>
            <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4, display: "block" }}>Align</label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 3 }}>
              {([
                { align: "left" as const, icon: "⇤", tip: "Align Left" },
                { align: "centerH" as const, icon: "⇔", tip: "Center H" },
                { align: "right" as const, icon: "⇥", tip: "Align Right" },
                { align: "top" as const, icon: "⇡", tip: "Align Top" },
                { align: "centerV" as const, icon: "⇕", tip: "Center V" },
                { align: "bottom" as const, icon: "⇣", tip: "Align Bottom" },
              ]).map((a) => (
                <button key={a.align} type="button" title={a.tip}
                  onClick={() => onAlign(a.align)}
                  style={{
                    padding: "5px 0", borderRadius: 6, border: "1px solid rgba(0,0,0,0.06)",
                    background: "#fff", cursor: "pointer", fontSize: "0.8rem", color: "#64748b",
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(123,44,191,0.06)"; e.currentTarget.style.color = BRAND_COLOR; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "#fff"; e.currentTarget.style.color = "#64748b"; }}
                >
                  {a.icon}
                </button>
              ))}
            </div>
          </div>

          {/* F4: Distribute buttons (visible when 3+ objects selected) */}
          {(() => {
            const engine = canvasHandle.current?.getEngine();
            if (engine && engine.isMultiSelected() && engine.getSelectedObjects().length >= 3) {
              return (
                <div>
                  <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4, display: "block" }}>Distribute</label>
                  <div style={{ display: "flex", gap: 4 }}>
                    <button type="button" title="Distribute Horizontally"
                      onClick={() => { engine.distributeObjects("horizontal"); handleCanvasModified(); }}
                      style={{ flex: 1, padding: "5px 0", borderRadius: 6, border: "1px solid rgba(0,0,0,0.06)", background: "#fff", cursor: "pointer", fontSize: "0.72rem", color: "#64748b" }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(123,44,191,0.06)"; e.currentTarget.style.color = BRAND_COLOR; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = "#fff"; e.currentTarget.style.color = "#64748b"; }}>
                      ⇔ Horizontal
                    </button>
                    <button type="button" title="Distribute Vertically"
                      onClick={() => { engine.distributeObjects("vertical"); handleCanvasModified(); }}
                      style={{ flex: 1, padding: "5px 0", borderRadius: 6, border: "1px solid rgba(0,0,0,0.06)", background: "#fff", cursor: "pointer", fontSize: "0.72rem", color: "#64748b" }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(123,44,191,0.06)"; e.currentTarget.style.color = BRAND_COLOR; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = "#fff"; e.currentTarget.style.color = "#64748b"; }}>
                      ⇕ Vertical
                    </button>
                  </div>
                </div>
              );
            }
            return null;
          })()}

          <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "2px 0" }} />

          {/* Quick actions */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <button type="button" onClick={onDuplicate} title="Duplicate"
              style={{ flex: 1, padding: "7px 10px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)", background: "#fff", cursor: "pointer", fontSize: "0.75rem", fontWeight: 600, color: "#475569" }}>
              Duplicate
            </button>
            <button type="button" onClick={onDelete} title="Delete"
              style={{ flex: 1, padding: "7px 10px", borderRadius: 8, border: "1px solid rgba(239,68,68,0.15)", background: "rgba(239,68,68,0.04)", cursor: "pointer", fontSize: "0.75rem", fontWeight: 600, color: "#ef4444" }}>
              Delete
            </button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <button type="button" onClick={onBringForward} title="Bring Forward"
              style={{ flex: 1, padding: "6px 8px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)", background: "#fff", cursor: "pointer", fontSize: "0.7rem", color: "#64748b" }}>
              ↑ Forward
            </button>
            <button type="button" onClick={onSendBackward} title="Send Backward"
              style={{ flex: 1, padding: "6px 8px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)", background: "#fff", cursor: "pointer", fontSize: "0.7rem", color: "#64748b" }}>
              ↓ Backward
            </button>
          </div>
        </div>
      )}

      {/* F11: Shortcuts overlay */}
      {showShortcuts && <ShortcutsOverlay onClose={() => setShowShortcuts(false)} />}

      {/* Close sidebar panel when clicking canvas */}
      <style>{`
        @media (max-width: 768px) {
          /* On mobile, panels take full width */
        }
      `}</style>
    </div>
  );
}
