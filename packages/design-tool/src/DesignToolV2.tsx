/* ------------------------------------------------------------------ *
 *  DesignTool — Native Canvas 2D product design editor                *
 *                                                                      *
 *  Composes:  ColorPicker · DesignCanvas (Canvas2D) · TextControls    *
 *             ImageUpload · ToolBar · pricing preview                 *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TSHIRT_COLORS, FRONT_SAFEZONE, type Rect } from "./templates/tshirt";
import { DesignCanvas, type CanvasHandle } from "./canvas/DesignCanvasV2";
import type { DesignObject, TextObject, ImageObject, ShapeObject, ShapeType, ImageFilters, DesignState, DesignExportPayload } from "./engine/types";
import { isGradientFill } from "./engine/types";
import { validateDesign, computePreflightScore } from "./engine/printValidation";
import { GradientPicker } from "./controls/GradientPicker";
import { FilterPanel } from "./controls/FilterPanel";
import { TextControls } from "./controls/TextControlsV2";
import { ShortcutsOverlay } from "./controls/ShortcutsOverlay";
import { TransformPanel } from "./controls/TransformPanel";
import { RulerOverlay } from "./controls/RulerOverlay";
import { SplitViewPreview } from "./preview/SplitViewPreview";
import { getViewportCopy, type EditorViewportMode } from "./viewModes";

import { useDesignHistory } from "./hooks/useDesignHistory";
import { useAutoSave, clearAutoSave } from "./hooks/useAutoSave";
import { DesignSidebar, type SidebarTab } from "./components/DesignSidebar";
import { DesignToolbar } from "./components/DesignToolbar";
import { RadialMenu, type RadialMenuItem } from "./components/RadialMenu";
import { MobileQuickActions } from "./components/MobileBottomSheet";
import { DesignToolErrorBoundary } from "./components/ErrorBoundary";
import { OnboardingTour, TourHelpButton } from "./controls/OnboardingTour";
import { MeasureTool } from "./controls/MeasureTool";
import { EyedropperTool } from "./controls/EyedropperTool";
import { ContextMenu, type ContextMenuAction } from "./controls/ContextMenu";
import { CommentsPanel, createComment } from "./controls/CommentsPanel";
import { AssetLibrary } from "./controls/AssetLibrary";
import type { DesignComment } from "./engine/types";

import { BRAND_COLOR } from "./tokens";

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
  /** Admin-configured available t-shirt colours. */
  availableColors?: Array<{ name: string; hex: string }>;
  /** Custom safezones per view (e.g. { front: { x, y, width, height }, back: { ... } }). Overrides defaults when provided. */
  safezones?: Record<string, Rect> | null;
  /** Mockup images keyed by "viewName|#hexcolor" e.g. { "front|#ffffff": "https://..." } */
  mockupImages?: Record<string, string> | null;
  /** Bundle manifest for structured mockup layers (takes precedence over mockupImages/safezones when provided) */
  bundleManifest?: import("./engine/BundleCompositor").BundleManifest | null;
  /** Seller's store URL to display at the top of the editor. */
  storeUrl?: string | null;
};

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
  onBack,
  editMode,
  availableColors,
  safezones,
  mockupImages,
  bundleManifest,
  storeUrl,
}: DesignToolProps) {
  /* ---- Bundle manifest → effective safezones/mockupImages ---------- */
  const effectiveSafezones = useMemo(() => {
    if (bundleManifest?.safezones && Object.keys(bundleManifest.safezones).length > 0) {
      return bundleManifest.safezones as Record<string, Rect>;
    }
    return safezones ?? null;
  }, [bundleManifest, safezones]);

  const effectiveMockupImages = useMemo(() => {
    if (bundleManifest?.views) {
      // Build flat mockupImages map from bundle manifest source URLs
      const images: Record<string, string> = {};
      for (const [viewName, layers] of Object.entries(bundleManifest.views)) {
        if (layers.source) {
          // Default source for all colors
          images[`${viewName}|default`] = layers.source;
          // Color-specific variants
          if (layers.colorVariants) {
            for (const [hex, variant] of Object.entries(layers.colorVariants)) {
              images[`${viewName}|${hex.toLowerCase()}`] = variant.source;
            }
          }
        }
      }
      // Merge with explicit mockupImages (explicit takes precedence)
      if (mockupImages) Object.assign(images, mockupImages);
      return Object.keys(images).length > 0 ? images : mockupImages ?? null;
    }
    return mockupImages ?? null;
  }, [bundleManifest, mockupImages]);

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
    initialState?.tshirtColor ?? (availableColors?.length ? availableColors[0].hex : TSHIRT_COLORS[0].hex),
  );
  const [markup, setMarkup] = useState(60);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState("");
  const [exportPercent, setExportPercent] = useState(0);
  const exportCancelledRef = useRef(false);
  const [printPreviewUrl, setPrintPreviewUrl] = useState<string | null>(null);
  const [showGrid, setShowGrid] = useState(false); // C14
  const [showRulers, setShowRulers] = useState(false); // F14: Ruler overlay
  const [rulerGuides, setRulerGuides] = useState<Array<{ axis: "x" | "y"; position: number }>>(initialState?.guides ?? []);

  // Preflight modal state
  const [preflightData, setPreflightData] = useState<{
    score: number;
    errors: Array<{ message: string; suggestion?: string }>;
    warnings: Array<{ message: string; suggestion?: string }>;
    infos: Array<{ message: string; suggestion?: string }>;
  } | null>(null);
  const preflightResolve = useRef<((proceed: boolean) => void) | null>(null);
  const [cmykPreview, setCmykPreview] = useState(false);
  const [zoom, setZoomStateRaw] = useState(1); // C13
  const [editorMode, setEditorMode] = useState<EditorViewportMode>("mockup");

  /* ---- F11: Shortcuts overlay --------------------------------------- */
  const [showShortcuts, setShowShortcuts] = useState(false);
  /* ---- F11: Copy/paste clipboard ----------------------------------- */
  const clipboardRef = useRef<string | null>(null);
  /* ---- #14: Eraser mode ---------------------------------------------- */
  const [eraserMode, setEraserMode] = useState(false);
  /* ---- #11: Measure tool --------------------------------------------- */
  const [measureActive, setMeasureActive] = useState(false);
  /* ---- #1: Eyedropper tool ------------------------------------------- */
  const [eyedropperActive, setEyedropperActive] = useState(false);
  /* ---- #20: Onboarding tour ------------------------------------------ */
  const [showTour, setShowTour] = useState(false);
  /* ---- F27/F29: Preview state --------------------------------------- */
  const [splitViewVisible, setSplitViewVisible] = useState(false);
  const [previewDesignUrl, setPreviewDesignUrl] = useState<string | null>(null);
  const previewTickRef = useRef(0);

  /* ---- #16: Context menu state -------------------------------------- */
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);

  /* ---- #19: Comments state ------------------------------------------ */
  const [comments, setComments] = useState<DesignComment[]>(initialState?.comments ?? []);
  const [commentPlacing, setCommentPlacing] = useState(false);

  /* ---- #13: Freehand draw mode ------------------------------------- */
  const [drawMode, setDrawMode] = useState(false);

  /* ---- Mobile detection ------------------------------------------- */
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.innerWidth <= 768);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(max-width: 768px)");
    const handler = (e: MediaQueryListEvent | MediaQueryList) => setIsMobile(e.matches);
    handler(mql); // sync on mount
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, []);

  /* ---- Mobile warning banner ---------------------------------------- */
  const [mobileWarningDismissed, setMobileWarningDismissed] = useState(false);

  /* ---- Mobile properties panel collapse state ----------------------- */
  const [propsCollapsed, setPropsCollapsed] = useState(false);
  const propsTouchStartY = useRef<number | null>(null);

  /* ---- Export DPI setting ------------------------------------------ */
  const [exportDpi, setExportDpi] = useState(300);

  /* ---- Mobile FAB (floating action button) state ------------------- */
  const [fabOpen, setFabOpen] = useState(false);

  /* ---- Mobile swipe-to-switch-view state -------------------------- */
  const canvasSwipeStartX = useRef<number | null>(null);
  const canvasSwipeStartY = useRef<number | null>(null);

  /* ---- Mobile two-finger undo/redo gesture state ------------------ */
  const twoFingerSwipeStartX = useRef<number | null>(null);

  /* ---- Mobile toast state ----------------------------------------- */
  const [mobileToast, setMobileToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((msg: string) => {
    setMobileToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setMobileToast(null), 1500);
  }, []);

  const setZoomState = useCallback((z: number) => {
    setZoomStateRaw(z);
    if (isMobile) showToast(`${Math.round(z * 100)}%`);
  }, [isMobile, showToast]);

  /* ---- Toast timer cleanup on unmount -------------------------------- */
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  /* ---- Radial context menu for long-press (mobile) ------------------- */
  const [radialMenu, setRadialMenu] = useState<{ x: number; y: number } | null>(null);

  // Listen for long-press custom event from pointer interaction
  useEffect(() => {
    if (!isMobile) return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail) {
        setRadialMenu({ x: detail.clientX, y: detail.clientY });
      }
    };
    // We need the canvas element — find it after mount
    const timer = setTimeout(() => {
      const canvas = document.querySelector(".dt-canvas-area canvas:last-child");
      canvas?.addEventListener("dt-longpress", handler);
    }, 500);
    return () => {
      clearTimeout(timer);
      const canvas = document.querySelector(".dt-canvas-area canvas:last-child");
      canvas?.removeEventListener("dt-longpress", handler);
    };
  }, [isMobile]);

  /* ---- Sidebar tab state ------------------------------------------ */
  const [activeTab, setActiveTab] = useState<SidebarTab>(null);

  /* ---- Sellable / preview color state ----------------------------- */
  const [sellableColors, setSellableColors] = useState<string[]>(
    initialState?.sellableColors ?? ["#FFFFFF", "#1A1A1A"],
  );
  const [previewColor, setPreviewColor] = useState(
    initialState?.previewColor ?? TSHIRT_COLORS[0].hex,
  );

  /** Currently-selected design object. */
  const [selectedObject, setSelectedObject] = useState<DesignObject | null>(null);
  const [hasSelection, setHasSelection] = useState(false);

  /* ---- Canvas JSON helper ----------------------------------------- */
  const getCanvasJSON = useCallback((): string | null => {
    return canvasHandle.current?.toJSON() ?? null;
  }, []);

  /* ---- History (extracted hook) ----------------------------------- */

  const {
    pushHistory,
    onUndo: historyOnUndo,
    onRedo: historyOnRedo,
    canUndo,
    canRedo,
    historySnapshots,
    setHistorySnapshots,
    historyIndex,
    setHistoryIndex,
    historyRef,
    historyIdx,
    seedInitialSnapshot,
    forceRender,
  } = useDesignHistory(getCanvasJSON, tshirtColor);

  /** Seed initial snapshot once canvas is ready. */
  useEffect(() => {
    const t = setTimeout(() => {
      if (canvasHandle.current) {
        const json = canvasHandle.current.toJSON();
        seedInitialSnapshot(json, tshirtColor);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [tshirtColor, seedInitialSnapshot]);

  /** Wrap undo to also restore canvas + clear selection. */
  const onUndo = useCallback(async () => {
    const snap = await historyOnUndo();
    if (!snap || !canvasHandle.current) return;
    setTshirtColor(snap.tshirtColor);
    await canvasHandle.current.loadFromJSON(snap.json);
    setSelectedObject(null);
    setHasSelection(false);
  }, [historyOnUndo]);

  /** Wrap redo to also restore canvas + clear selection. */
  const onRedo = useCallback(async () => {
    const snap = await historyOnRedo();
    if (!snap || !canvasHandle.current) return;
    setTshirtColor(snap.tshirtColor);
    await canvasHandle.current.loadFromJSON(snap.json);
    setSelectedObject(null);
    setHasSelection(false);
  }, [historyOnRedo]);

  /* ---- Auto-save (extracted hook) --------------------------------- */

  const autoSave = useAutoSave(
    getCanvasJSON,
    { tshirtColor, markup, sellableColors, previewColor },
    !!initialState,
  );

  const restoreAutosave = useCallback(() => {
    const data = autoSave.restoreAutosave();
    if (!data || !canvasHandle.current) return;
    if (data.canvasJson) canvasHandle.current.loadFromJSON(data.canvasJson);
    if (data.tshirtColor) setTshirtColor(data.tshirtColor);
    if (data.markup) setMarkup(data.markup);
    if (data.sellableColors) setSellableColors(data.sellableColors);
    if (data.previewColor) setPreviewColor(data.previewColor);
  }, [autoSave]);

  /* ---- Load initial design if provided ---------------------------- */
  const initialStateLoadedRef = useRef(false);

  useEffect(() => {
    if (!initialState || !canvasHandle.current || initialStateLoadedRef.current) return;
    initialStateLoadedRef.current = true;

    // Parse the new format (objects array) or try legacy canvasJson
    const stateStrBack = JSON.stringify({ objects: initialState.objects_back ?? [] });
    viewsRef.current.back = stateStrBack;

    const stateStr = (initialState as any).canvasJson ?? JSON.stringify({ objects: initialState.objects ?? [] });
    viewsRef.current.front = stateStr;

    // Load active view
    canvasHandle.current.loadFromJSON(viewsRef.current[currentView]);
  }, [initialState]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- Selection tracking from canvas ----------------------------- */

  const handleSelectionChange = useCallback(
    (_has: boolean, obj: DesignObject | null) => {
      // #14: Eraser mode — clicking an object deletes it immediately
      if (eraserMode && _has && obj) {
        const engine = canvasHandle.current?.getEngine();
        if (engine) {
          engine.deleteById(obj.id);
          pushHistory();
        }
        setHasSelection(false);
        setSelectedObject(null);
        return;
      }
      setHasSelection(_has);
      setSelectedObject(obj);
      // UX: On mobile, close sidebar panel when an object is selected to avoid overlap
      if (_has && obj && isMobile) {
        setActiveTab(null);
        try { navigator.vibrate?.(10); } catch {}
      }
    },
    [isMobile, eraserMode, pushHistory],
  );

  const handleCanvasModified = useCallback(() => {
    pushHistory();
    // #15: Propagate symbol master changes to instances (after any canvas modification)
    {
      const engine = canvasHandle.current?.getEngine();
      if (engine) {
        const sel = engine.getSelectedObject();
        if (sel?.isSymbolMaster && sel.symbolId) {
          engine.updateSymbolInstances(sel.id);
        }
      }
    }
    // Sync layers panel (only when visible to avoid unnecessary re-renders)
    if (activeTab === "layers") {
      const engine = canvasHandle.current?.getEngine();
      if (engine) setLayerObjects([...engine.getObjects()]);
    }
    // F29: Update preview URL for split-view (throttled in component)
    previewTickRef.current++;
    if (splitViewVisible || activeTab === "preview") {
      try {
        // Use low-DPI print area export (fast) instead of realistic mockup (slow)
        canvasHandle.current?.exportPrintArea?.(72)
          .then((blob: Blob) => {
            const url = URL.createObjectURL(blob);
            setPreviewDesignUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return url; });
          })
          .catch(() => {/* ignore export errors during editing */});
      } catch {/* ignore */}
    }
  }, [pushHistory, splitViewVisible, activeTab]);

  // Generate preview when preview tab opens or view changes (front/back)
  useEffect(() => {
    if ((activeTab === "preview" || splitViewVisible) && canvasHandle.current) {
      canvasHandle.current.exportPrintArea?.(72)
        .then((blob: Blob) => {
          const url = URL.createObjectURL(blob);
          setPreviewDesignUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return url; });
        })
        .catch(() => {/* ignore */});
    }
  }, [activeTab, splitViewVisible, currentView]);

  // Revoke preview Blob URL on unmount to prevent memory leak
  useEffect(() => () => {
    if (previewDesignUrl) URL.revokeObjectURL(previewDesignUrl);
  }, [previewDesignUrl]);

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

  /* ---- C4: Smart distribute ---------------------------------------- */

  const onDistribute = useCallback(
    (axis: "horizontal" | "vertical") => {
      const eng = canvasHandle.current?.getEngine();
      if (!eng) return;
      eng.distributeObjects(axis);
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

  /* ---- F14: Ruler toggle ------------------------------------------ */
  const onToggleRulers = useCallback(() => {
    setShowRulers((v) => !v);
  }, []);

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
      // #15: Propagate changes to symbol instances if this is a master
      const obj = engine.getObject(id);
      if (obj?.isSymbolMaster && obj.symbolId) {
        engine.updateSymbolInstances(id);
      }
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

  const onLayerUpdate = useCallback((id: string, props: Partial<DesignObject>) => {
    const engine = canvasHandle.current?.getEngine();
    if (!engine) return;
    engine.updateObject(id, props);
    syncLayers();
  }, [syncLayers]);

  /* ---- Group / Ungroup -------------------------------------------- */

  const canGroup = useMemo(() => {
    const engine = canvasHandle.current?.getEngine();
    return !!(engine && engine.isMultiSelected() && engine.getSelectedIds().size >= 2);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedObject, hasSelection, layerObjects]);

  const canUngroup = useMemo(() => {
    return !!(selectedObject && selectedObject.groupId);
  }, [selectedObject]);

  const onGroup = useCallback(() => {
    const engine = canvasHandle.current?.getEngine();
    if (!engine || !engine.isMultiSelected()) return;
    engine.groupSelected();
    handleCanvasModified();
    syncLayers();
  }, [handleCanvasModified, syncLayers]);

  const onUngroup = useCallback(() => {
    const engine = canvasHandle.current?.getEngine();
    if (!engine) return;
    engine.ungroupSelected();
    handleCanvasModified();
    syncLayers();
  }, [handleCanvasModified, syncLayers]);

  const onSelectGroup = useCallback((groupId: string) => {
    const engine = canvasHandle.current?.getEngine();
    if (!engine) return;
    // Find the first object in the group and use selectGroup
    const obj = engine.getObjects().find((o) => o.groupId === groupId);
    if (obj) {
      engine.selectGroup(obj.id);
      setSelectedObject({ ...obj });
      setHasSelection(true);
    }
  }, []);

  /* ---- #15: Symbols (Smart Objects) -------------------------------- */

  const canCreateSymbol = useMemo(() => {
    return !!(selectedObject && !selectedObject.symbolId && hasSelection);
  }, [selectedObject, hasSelection]);

  const canAddInstance = useMemo(() => {
    return !!(selectedObject && selectedObject.symbolId && selectedObject.isSymbolMaster);
  }, [selectedObject]);

  const onCreateSymbol = useCallback(() => {
    const engine = canvasHandle.current?.getEngine();
    if (!engine || !selectedObject) return;
    engine.createSymbol(selectedObject.id);
    const updated = engine.getObject(selectedObject.id);
    if (updated) setSelectedObject({ ...updated });
    handleCanvasModified();
    syncLayers();
  }, [selectedObject, handleCanvasModified, syncLayers]);

  const onAddInstance = useCallback(() => {
    const engine = canvasHandle.current?.getEngine();
    if (!engine || !selectedObject?.symbolId) return;
    engine.createInstance(selectedObject.symbolId);
    handleCanvasModified();
    syncLayers();
  }, [selectedObject, handleCanvasModified, syncLayers]);

  // Initial sync + after view switch
  useEffect(() => {
    const t = setTimeout(syncLayers, 300);
    return () => clearTimeout(t);
  }, [currentView, syncLayers]);

  // #8: Sync ruler guides to engine
  useEffect(() => {
    const eng = canvasHandle.current?.getEngine();
    if (eng) eng.setRulerGuides(rulerGuides);
  }, [rulerGuides]);

  // #19: Sync comments to engine
  useEffect(() => {
    const eng = canvasHandle.current?.getEngine();
    if (eng) eng.setComments(comments);
  }, [comments]);

  // #13: Sync draw mode to engine
  useEffect(() => {
    const eng = canvasHandle.current?.getEngine();
    if (eng) eng.setToolMode(drawMode ? "draw" : "select");
  }, [drawMode]);

  // #16: Context menu action handler
  const handleCtxAction = useCallback((action: ContextMenuAction) => {
    const eng = canvasHandle.current?.getEngine();
    if (!eng) return;
    if (action === "cut" && selectedObject) { clipboardRef.current = JSON.stringify(selectedObject); onDelete(); }
    else if (action === "copy" && selectedObject) { clipboardRef.current = JSON.stringify(selectedObject); }
    else if (action === "paste" && clipboardRef.current) {
      try { const o = JSON.parse(clipboardRef.current); o.id = Math.random().toString(36).slice(2, 10); o.x += 15; o.y += 15; eng.addObjectDirect(o); handleCanvasModified(); } catch { /* noop */ }
    }
    else if (action === "duplicate") { onDuplicate(); }
    else if (action === "delete") { onDelete(); }
    else if (action === "group") { onGroup(); }
    else if (action === "ungroup") { onUngroup(); }
    else if (action === "bringToFront" && selectedObject) { eng.bringToFront(); handleCanvasModified(); }
    else if (action === "sendToBack" && selectedObject) { eng.sendToBack(); handleCanvasModified(); }
    else if ((action === "lock" || action === "unlock") && selectedObject) { eng.updateObject(selectedObject.id, { locked: !selectedObject.locked }); const u = eng.getObject(selectedObject.id); if (u) setSelectedObject({ ...u }); handleCanvasModified(); }
    else if (action === "flipH" && selectedObject) { eng.updateObject(selectedObject.id, { scaleX: -selectedObject.scaleX }); handleCanvasModified(); }
    else if (action === "flipV" && selectedObject) { eng.updateObject(selectedObject.id, { scaleY: -selectedObject.scaleY }); handleCanvasModified(); }
    else if (action === "clipToShape" && selectedObject?.type === "image") {
      // C5: Clip image to the first available shape
      const shapes = eng.getAvailableClipShapes();
      if (shapes.length > 0) {
        eng.setClipMask(selectedObject.id, shapes[0].id);
        const u = eng.getObject(selectedObject.id);
        if (u) setSelectedObject({ ...u });
        handleCanvasModified();
      }
    }
    else if (action === "releaseClip" && selectedObject?.type === "image") {
      eng.removeClipMask(selectedObject.id);
      const u = eng.getObject(selectedObject.id);
      if (u) setSelectedObject({ ...u });
      handleCanvasModified();
    }
    else if (action === "boolUnion") { eng.booleanOperation("union"); handleCanvasModified(); }
    else if (action === "boolSubtract") { eng.booleanOperation("subtract"); handleCanvasModified(); }
    else if (action === "boolIntersect") { eng.booleanOperation("intersect"); handleCanvasModified(); }
    else if (action === "textToPath") { eng.textToPath().then(() => handleCanvasModified()); }
    else if (action === "convertToCurves") { eng.convertShapeToCurves(); handleCanvasModified(); }
    else if (action === "stepRepeat") {
      const input = prompt("Step and Repeat — copies,offsetX,offsetY,rotationDeg", "5,20,0,0");
      if (input) {
        const parts = input.split(",").map((p) => Number(p.trim()));
        if (parts.length >= 3 && parts.every((n) => !isNaN(n))) {
          eng.stepAndRepeat(parts[0], parts[1], parts[2], parts[3] || 0);
          handleCanvasModified();
        }
      }
    }
    else if (action === "zoomFit") { eng.zoomToFitAll(); setZoomState(eng.getZoom()); }
    else if (action === "zoomFitSelection") { eng.zoomToFitSelection(); setZoomState(eng.getZoom()); }
  }, [selectedObject, onDelete, onDuplicate, onGroup, onUngroup, handleCanvasModified]);

  // #19: Comment placement handler
  const handleCanvasClickForComment = useCallback((e: React.MouseEvent) => {
    if (!commentPlacing) return;
    const eng = canvasHandle.current?.getEngine();
    if (!eng) return;
    const [cx, cy] = eng.canvasCoord(e.clientX, e.clientY);
    const text = prompt("Enter comment:");
    if (!text?.trim()) { setCommentPlacing(false); return; }
    setComments((prev) => [...prev, createComment(cx, cy, text.trim(), "Designer")]);
    setCommentPlacing(false);
  }, [commentPlacing]);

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

    // Preflight validation — check both sides
    const engineForValidation = canvasHandle.current?.getEngine();
    if (engineForValidation) {
      // Save current canvas state to viewsRef first so we validate the LIVE state
      viewsRef.current[currentView] = canvasHandle.current.toJSON();
      const frontJson = currentView === "front"
        ? canvasHandle.current.toJSON() // Always use live canvas for active view
        : (viewsRef.current["front"] || '{"objects":[]}');
      const backJson = currentView === "back"
        ? canvasHandle.current.toJSON()
        : viewsRef.current["back"];
      const frontObjs = (JSON.parse(frontJson).objects ?? []) as import("./engine/types").DesignObject[];
      const backObjs = backJson ? ((JSON.parse(backJson).objects ?? []) as import("./engine/types").DesignObject[]) : [];
      const sz = engineForValidation.getSafezone();

      const frontResults = validateDesign(frontObjs, "front", tshirtColor, sz);
      const backResults = backObjs.length > 0 ? validateDesign(backObjs, "back", tshirtColor, sz) : [];
      const allResults = [...frontResults, ...backResults];

      const errors = allResults.filter((r) => r.severity === "error");
      const warnings = allResults.filter((r) => r.severity === "warning");
      const infos = allResults.filter((r) => r.severity === "info");
      const score = computePreflightScore(allResults);

      if (errors.length > 0 || warnings.length > 0 || infos.length > 0) {
        // Show preflight modal and wait for user decision
        const proceed = await new Promise<boolean>((resolve) => {
          preflightResolve.current = resolve;
          setPreflightData({ score, errors, warnings, infos });
        });
        preflightResolve.current = null;
        setPreflightData(null);
        if (!proceed) return;
      }
    }

    setExporting(true);
    setExportPercent(0);
    exportCancelledRef.current = false;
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
        comments: comments.length > 0 ? comments : undefined,
        guides: rulerGuides.length > 0 ? rulerGuides : undefined,
      };

      // If enhanced export callback is provided, generate full payload
      if (onFullExport) {
        // E4: Export with progress tracking + cancel checks
        setExportProgress("Rendering front...");
        setExportPercent(10);
        if (currentView !== "front") {
          await canvasHandle.current.loadFromJSON(frontJson);
        }
        if (exportCancelledRef.current) throw new Error("cancelled");

        // Export front print area and mockup in parallel
        setExportPercent(20);
        const [frontPrintArea, frontMockup] = await Promise.all([
          canvasHandle.current.exportPrintArea(exportDpi),
          canvasHandle.current.exportFullMockup(),
        ]);
        setExportPercent(50);
        if (exportCancelledRef.current) throw new Error("cancelled");

        let backPrintArea: Blob | null = null;
        let backMockup: Blob | null = null;

        if (hasBackDesign) {
          setExportProgress("Rendering back...");
          setExportPercent(55);
          const engine = canvasHandle.current.getEngine();
          if (engine) engine.setSideView("back");
          await canvasHandle.current.loadFromJSON(backJson);
          if (exportCancelledRef.current) throw new Error("cancelled");

          setExportPercent(65);
          [backPrintArea, backMockup] = await Promise.all([
            canvasHandle.current.exportPrintArea(exportDpi),
            canvasHandle.current.exportFullMockup(),
          ]);
          setExportPercent(85);

          // Restore original view
          if (engine) engine.setSideView(currentView);
          await canvasHandle.current.loadFromJSON(viewsRef.current[currentView]);
        }
        if (exportCancelledRef.current) throw new Error("cancelled");

        setExportProgress("Finalizing...");
        setExportPercent(90);
        onFullExport({
          frontPrintArea,
          backPrintArea,
          frontMockup,
          backMockup,
          state,
        });
      } else if (onDesignExport) {
        // Legacy path: export front print area only
        setExportProgress("Rendering front...");
        if (currentView !== "front") {
          await canvasHandle.current.loadFromJSON(frontJson);
        }
        const blob = await canvasHandle.current.exportPrintArea(exportDpi);
        if (currentView !== "front") {
          await canvasHandle.current.loadFromJSON(viewsRef.current[currentView]);
        }
        setExportProgress("Finalizing...");
        onDesignExport(blob, state);
      }

      // Clear auto-save on successful export
      clearAutoSave();
    } catch (err) {
      if (err instanceof Error && err.message === "cancelled") {
        // E4: User cancelled export — silent cleanup
      } else {
        console.error("Design export failed:", err);
      }
    } finally {
      setExportProgress("");
      setExportPercent(0);
      setExporting(false);
      exportCancelledRef.current = false;
    }
  }, [currentView, tshirtColor, sellableColors, previewColor, onDesignExport, onFullExport, exportDpi]);

  /* ---- E6: Print quality preview ----------------------------------- */

  const handlePrintPreview = useCallback(async () => {
    if (!canvasHandle.current) return;
    try {
      const blob = await canvasHandle.current.exportPrintArea(72); // quick low-res preview
      const url = URL.createObjectURL(blob);
      setPrintPreviewUrl(url);
    } catch { /* noop */ }
  }, []);

  /* ---- C8: Background removal ------------------------------------- */

  const handleRemoveBackground = useCallback(async () => {
    const eng = canvasHandle.current?.getEngine();
    if (!eng) return;
    await eng.removeBackground();
    pushHistory();
  }, [pushHistory]);

  /* ---- Pro Package Download (Phase 1 items 1-5) ------------------- */

  const handleProDownload = useCallback(async () => {
    if (!canvasHandle.current) return;
    const engine = canvasHandle.current.getEngine();
    if (!engine) return;

    setExporting(true);
    setExportProgress("Rendering front...");
    setExportPercent(5);

    try {
      // Save current view state
      viewsRef.current[currentView] = canvasHandle.current.toJSON();
      const frontJson = viewsRef.current["front"];
      const backJson = viewsRef.current["back"];
      const hasBack = backJson && JSON.parse(backJson).objects?.length > 0;

      // Switch to front
      if (currentView !== "front") {
        await canvasHandle.current.loadFromJSON(frontJson);
      }
      setExportPercent(15);

      const [frontPrintArea, frontMockup, transparentFront] = await Promise.all([
        canvasHandle.current.exportPrintArea(exportDpi),
        canvasHandle.current.exportFullMockup(),
        engine.exportTransparentMockup(6),
      ]);
      setExportPercent(35);

      // CMYK (use the helper already in ExportManager)
      let cmykFront: Blob | null = null;
      try {
        setExportProgress("Creating CMYK version...");
        const mod = await import("./engine/ExportManager");
        cmykFront = await mod.exportPrintAreaCMYK(
          engine.getObjects(),
          engine.getSafezone(),
          (ctx, obj) => {
            // basic image renderer — CMYK export uses engine's renderImage
            const drawable = obj.imageElement || (obj.bitmap as unknown as CanvasImageSource);
            if (drawable) ctx.drawImage(drawable, -obj.width / 2, -obj.height / 2, obj.width, obj.height);
          },
          exportDpi,
        );
      } catch { /* CMYK generation failed — omit from package */ }
      setExportPercent(50);

      // PDF (already has Phase 1 fixes)
      let pdfFront: Blob | null = null;
      try {
        const pdfMod = await import("./export/exportPDF");
        pdfFront = await pdfMod.exportAsPDF(frontPrintArea, {
          dpi: exportDpi,
          cropMarks: true,
          registrationMarks: true,
          title: "Front Design",
        });
      } catch { /* omit PDF */ }
      setExportPercent(65);

      // Back side (if exists)
      let backPrintArea: Blob | null = null;
      let backMockup: Blob | null = null;
      let transparentBack: Blob | null = null;
      let cmykBack: Blob | null = null;
      let pdfBack: Blob | null = null;

      if (hasBack) {
        setExportProgress("Rendering back...");
        engine.setSideView("back");
        await canvasHandle.current.loadFromJSON(backJson);

        [backPrintArea, backMockup, transparentBack] = await Promise.all([
          canvasHandle.current.exportPrintArea(exportDpi),
          canvasHandle.current.exportFullMockup(),
          engine.exportTransparentMockup(6),
        ]);

        try {
          const pdfMod = await import("./export/exportPDF");
          pdfBack = await pdfMod.exportAsPDF(backPrintArea, {
            dpi: exportDpi,
            cropMarks: true,
            registrationMarks: true,
            title: "Back Design",
          });
        } catch { /* noop */ }

        // Restore view
        engine.setSideView(currentView);
        await canvasHandle.current.loadFromJSON(viewsRef.current[currentView]);
      }
      setExportPercent(85);

      // Collect placed image originals for source bundle
      const placedImages: Array<{ src: string; filename: string }> = [];
      const seenSrcs = new Set<string>();
      const allObjects = [...(JSON.parse(frontJson).objects || []), ...(hasBack ? JSON.parse(backJson!).objects || [] : [])];
      for (const o of allObjects) {
        if (o.type === "image" && o.src && !seenSrcs.has(o.src)) {
          seenSrcs.add(o.src);
          const ext = o.src.includes("image/png") ? "png" :
                      o.src.includes("image/jpeg") ? "jpg" :
                      o.src.includes("image/webp") ? "webp" : "png";
          placedImages.push({ src: o.src, filename: `placed-image-${placedImages.length + 1}.${ext}` });
        }
      }

      setExportProgress("Packaging ZIP...");
      setExportPercent(95);

      // Build the Pro Package
      const proMod = await import("./export/proPackage");
      await proMod.downloadProPackage({
        productName: "design",
        frontPrintArea,
        backPrintArea,
        frontMockup,
        backMockup,
        transparentFront,
        transparentBack,
        cmykFront,
        cmykBack,
        pdfFront,
        pdfBack,
        designJson: frontJson,
        designJsonBack: hasBack ? backJson : null,
        placedImages,
        tshirtColor,
        dpi: exportDpi,
      });
      setExportPercent(100);
    } catch (err) {
      console.error("Pro download failed:", err);
    } finally {
      setExportProgress("");
      setExportPercent(0);
      setExporting(false);
    }
  }, [currentView, tshirtColor, exportDpi]);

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
      // F11: Escape — deselect + cancel modes
      if (e.key === "Escape") {
        const engine = canvasHandle.current?.getEngine();
        if (engine) { engine.clearSelection(); setSelectedObject(null); setHasSelection(false); }
        setShowShortcuts(false);
        setEraserMode(false);
        setMeasureActive(false);
        setEyedropperActive(false);
        setDrawMode(false);
        setCommentPlacing(false);
        setContextMenu(null);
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
      // Item 11: I key — toggle eyedropper tool
      if (e.key === "i" && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        const engine = canvasHandle.current?.getEngine();
        if (engine) {
          const current = engine.getToolMode();
          engine.setToolMode(current === "eyedropper" ? "select" : "eyedropper");
        }
      }
      // Items 1-4: N key — toggle bezier node edit mode for selected shape
      if (e.key === "n" && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        const engine = canvasHandle.current?.getEngine();
        if (engine && selectedObject?.type === "shape") {
          if (engine.isInNodeEditMode()) {
            engine.exitNodeEditMode();
          } else {
            engine.enterNodeEditMode();
          }
        }
      }
      // Item 28: Ctrl+Shift+E — zoom to fit all objects
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        const engine = canvasHandle.current?.getEngine();
        if (engine) {
          engine.zoomToFitAll();
          setZoomState(engine.getZoom());
        }
      }
      // Item 28: Ctrl+Shift+F — zoom to fit selection
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        const engine = canvasHandle.current?.getEngine();
        if (engine) {
          engine.zoomToFitSelection();
          setZoomState(engine.getZoom());
        }
      }
      // Item 19: Ctrl+Shift+D — step and repeat with 10px/10px default
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        const engine = canvasHandle.current?.getEngine();
        if (engine) {
          const input = prompt("Step and Repeat — enter: copies,offsetX,offsetY,rotationDeg\nExample: 5,20,0,0", "5,20,0,0");
          if (input) {
            const parts = input.split(",").map((p) => Number(p.trim()));
            if (parts.length >= 3 && parts.every((n) => !isNaN(n))) {
              engine.stepAndRepeat(parts[0], parts[1], parts[2], parts[3] || 0);
              handleCanvasModified();
            }
          }
        }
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
      // Group: Ctrl+G
      if ((e.ctrlKey || e.metaKey) && e.key === "g" && !e.shiftKey) {
        e.preventDefault();
        const engine = canvasHandle.current?.getEngine();
        if (engine && engine.isMultiSelected()) {
          engine.groupSelected();
          handleCanvasModified();
          if (isMobile) showToast("Grouped");
        }
      }
      // Ungroup: Ctrl+Shift+G
      if ((e.ctrlKey || e.metaKey) && e.key === "g" && e.shiftKey) {
        e.preventDefault();
        const engine = canvasHandle.current?.getEngine();
        if (engine) {
          engine.ungroupSelected();
          handleCanvasModified();
          if (isMobile) showToast("Ungrouped");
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

  // #13: Freehand draw pointer handlers
  useEffect(() => {
    if (!drawMode) return;
    const canvasEl = document.querySelector(".dt-canvas-area canvas:last-child") as HTMLCanvasElement | null;
    if (!canvasEl) return;
    const engine = canvasHandle.current?.getEngine();
    if (!engine) return;

    const onDown = (e: PointerEvent) => {
      if (engine.getToolMode() !== "draw") return;
      const [cx, cy] = engine.canvasCoord(e.clientX, e.clientY);
      engine.startDraw(cx, cy);
      canvasEl.setPointerCapture(e.pointerId);
      e.preventDefault();
      e.stopPropagation();
    };
    const onMove = (e: PointerEvent) => {
      if (!engine.isDrawing()) return;
      const [cx, cy] = engine.canvasCoord(e.clientX, e.clientY);
      engine.continueDraw(cx, cy);
      e.preventDefault();
      e.stopPropagation();
    };
    const onUp = (e: PointerEvent) => {
      if (!engine.isDrawing()) return;
      const result = engine.endDraw();
      canvasEl.releasePointerCapture(e.pointerId);
      if (result) {
        pushHistory();
        setDrawMode(false);
        engine.setToolMode("select");
      }
      e.preventDefault();
      e.stopPropagation();
    };

    canvasEl.addEventListener("pointerdown", onDown, { capture: true });
    canvasEl.addEventListener("pointermove", onMove, { capture: true });
    canvasEl.addEventListener("pointerup", onUp, { capture: true });
    return () => {
      canvasEl.removeEventListener("pointerdown", onDown, { capture: true } as EventListenerOptions);
      canvasEl.removeEventListener("pointermove", onMove, { capture: true } as EventListenerOptions);
      canvasEl.removeEventListener("pointerup", onUp, { capture: true } as EventListenerOptions);
    };
  }, [drawMode, pushHistory]);

  /* ---- History panel callbacks ------------------------------------ */

  const onHistoryJumpTo = useCallback((i: number) => {
    if (i >= 0 && i < historyRef.current.length && canvasHandle.current) {
      historyIdx.current = i;
      const snap = historyRef.current[i];
      canvasHandle.current.loadFromJSON(snap.json);
      if (snap.tshirtColor) setTshirtColor(snap.tshirtColor);
      setHistoryIndex(i);
      forceRender((n) => n + 1);
      syncLayers();
    }
  }, [historyRef, historyIdx, setHistoryIndex, forceRender, syncLayers]);

  const onHistoryStar = useCallback((i: number) => {
    setHistorySnapshots((prev) => prev.map((s, idx) =>
      idx === i ? { ...s, starred: !s.starred } : s
    ));
  }, [setHistorySnapshots]);

  const onHistoryLabel = useCallback((i: number, label: string) => {
    setHistorySnapshots((prev) => prev.map((s, idx) =>
      idx === i ? { ...s, label } : s
    ));
  }, [setHistorySnapshots]);

  /* ---- Render ----------------------------------------------------- */

  const panelBg = "rgba(255,255,255,0.88)";
  const panelBorder = "1px solid rgba(0,0,0,0.06)";
  const panelShadow = "0 8px 32px rgba(0,0,0,0.08)";
  const panelBlur = "blur(20px) saturate(1.6)";
  const panelRadius = 16;

  return (
    <>
      {/* Mobile warning popup */}
      {isMobile && !mobileWarningDismissed && (
        <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ background: "#fff", borderRadius: 16, padding: "28px 24px", maxWidth: 340, textAlign: "center", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
            <div style={{ fontSize: "2.5rem", marginBottom: 12 }}>💻</div>
            <h3 style={{ margin: "0 0 8px", fontSize: "1.1rem", fontWeight: 800, color: "#111827" }}>Use Desktop for Best Experience</h3>
            <p style={{ margin: "0 0 20px", fontSize: "0.85rem", color: "#6b7280", lineHeight: 1.5 }}>
              The design tool works best on desktop. Mobile may have limited functionality and some features might be buggy.
            </p>
            <button type="button" onClick={() => setMobileWarningDismissed(true)}
              style={{ width: "100%", padding: "12px", borderRadius: 10, border: "none", background: "linear-gradient(135deg, #7c3aed, #6366f1)", color: "#fff", fontWeight: 700, fontSize: "0.9rem", cursor: "pointer" }}>
              Continue Anyway
            </button>
          </div>
        </div>
      )}
    <div className="dt-root" style={{
      height: "100%",
      display: "flex",
      overflow: "hidden",
      touchAction: isMobile ? "none" : undefined,
      overscrollBehavior: "none",
      background: "#edeff1",
    }}>
      {/* Auto-save restore banner */}
      {autoSave.showRestore && (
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
          <button type="button" onClick={autoSave.dismissAutosave}
            style={{ background: "rgba(255,255,255,0.6)", color: "#92400e", border: "1px solid rgba(245,158,11,0.3)", borderRadius: 10, padding: "6px 14px", cursor: "pointer", fontSize: "0.78rem" }}>
            Dismiss
          </button>
        </div>
      )}

      {/* Store URL link — top-left floating badge */}
      {storeUrl && (
        <a
          href={storeUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            position: "absolute", top: 10, left: 56, zIndex: 50,
            display: "inline-flex", alignItems: "center", gap: 6,
            padding: "5px 14px", borderRadius: 20,
            background: "rgba(255,255,255,0.85)", backdropFilter: "blur(12px)",
            border: "1px solid rgba(124,58,237,0.15)",
            color: "#7c3aed", fontSize: "0.72rem", fontWeight: 600,
            textDecoration: "none", whiteSpace: "nowrap",
            boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
            transition: "background 0.15s, box-shadow 0.15s",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(124,58,237,0.08)"; e.currentTarget.style.boxShadow = "0 4px 16px rgba(124,58,237,0.15)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.85)"; e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.06)"; }}
        >
          <span style={{ fontSize: "0.8rem" }}>&#128279;</span>
          {storeUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")}
        </a>
      )}

      {/* ========== LEFT SIDEBAR (icon strip + panel) ========== */}
      <DesignSidebar
        canvasHandle={canvasHandle}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        tshirtColor={tshirtColor}
        onColorChange={handleColorChange}
        availableColors={availableColors}
        sellableColors={sellableColors}
        onSellableColorsChange={setSellableColors}
        previewColor={previewColor}
        onPreviewColorChange={setPreviewColor}
        selectedObject={selectedObject}
        hasSelection={hasSelection}
        onAddText={onAddText}
        onAddImage={onAddImage}
        onUpdateText={onUpdateText}
        onRemoveBackground={handleRemoveBackground}
        handleCanvasModified={handleCanvasModified}
        layerObjects={layerObjects}
        onLayerSelect={onLayerSelect}
        onLayerReorder={onLayerReorder}
        onLayerToggleVisibility={onLayerToggleVisibility}
        onLayerToggleLock={onLayerToggleLock}
        onLayerDelete={onLayerDelete}
        onLayerUpdate={onLayerUpdate}
        onSelectGroup={onSelectGroup}
        historySnapshots={historySnapshots}
        historyIndex={historyIndex}
        onHistoryJumpTo={onHistoryJumpTo}
        onHistoryStar={onHistoryStar}
        onHistoryLabel={onHistoryLabel}
        basePrice={basePrice}
        markup={markup}
        onMarkupChange={handleMarkupChange}
        pricing={pricing}
        platformFeePercent={platformFeePercent}
        editorMode={editorMode}
        onToggleEditorMode={toggleEditorMode}
        currentView={currentView}
        previewDesignUrl={previewDesignUrl}
        splitViewVisible={splitViewVisible}
        onSplitViewToggle={() => setSplitViewVisible((v) => !v)}
        exporting={exporting}
        onExport={handleExport}
        editMode={editMode}
        onBack={onBack}
        mockupImages={effectiveMockupImages}
        isMobile={isMobile}
      />

      {/* #19: Comments floating panel */}
      {activeTab === "comments" && !isMobile && (
        <div style={{
          position: "absolute", left: 340, top: 44, bottom: 40, width: 280, zIndex: 30,
          background: "rgba(255,255,255,0.95)", backdropFilter: "blur(20px)",
          borderRadius: 14, border: "1px solid rgba(0,0,0,0.06)",
          boxShadow: "0 8px 32px rgba(0,0,0,0.1)", overflowY: "auto", padding: 14,
        }}>
          <h3 style={{ fontSize: "0.85rem", fontWeight: 700, color: "#1e293b", marginTop: 0, marginBottom: 12 }}>Comments</h3>
          <CommentsPanel
            comments={comments}
            onCommentsChange={setComments}
            isPlacing={commentPlacing}
            onStartPlacing={() => setCommentPlacing(true)}
            onCancelPlacing={() => setCommentPlacing(false)}
          />
        </div>
      )}

      {/* #17: Asset Library floating panel */}
      {activeTab === "assets" && !isMobile && (
        <div style={{
          position: "absolute", left: 340, top: 44, bottom: 40, width: 280, zIndex: 30,
          background: "rgba(255,255,255,0.95)", backdropFilter: "blur(20px)",
          borderRadius: 14, border: "1px solid rgba(0,0,0,0.06)",
          boxShadow: "0 8px 32px rgba(0,0,0,0.1)", overflowY: "auto", padding: 14,
        }}>
          <h3 style={{ fontSize: "0.85rem", fontWeight: 700, color: "#1e293b", marginTop: 0, marginBottom: 12 }}>My Design Templates</h3>
          <AssetLibrary
            getCurrentState={() => {
              if (!canvasHandle.current) return null;
              viewsRef.current[currentView] = canvasHandle.current.toJSON();
              const frontJson = viewsRef.current["front"];
              const backJson = viewsRef.current["back"];
              const frontObjects = JSON.parse(frontJson).objects ?? [];
              const backObjects = JSON.parse(backJson).objects ?? [];
              return {
                objects: frontObjects,
                objects_back: backObjects,
                tshirtColor,
                sellableColors,
                previewColor,
                comments: comments.length > 0 ? comments : undefined,
                guides: rulerGuides.length > 0 ? rulerGuides : undefined,
              };
            }}
            onLoadTemplate={(state) => {
              if (!canvasHandle.current) return;
              const stateStr = JSON.stringify({ objects: state.objects ?? [] });
              canvasHandle.current.loadFromJSON(stateStr);
              if (state.tshirtColor) setTshirtColor(state.tshirtColor);
              if (state.comments) setComments(state.comments);
              if (state.guides) setRulerGuides(state.guides);
              pushHistory();
            }}
          />
        </div>
      )}

      {/* ========== CENTER — Canvas area (fills remaining space) ========== */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", position: "relative", minWidth: 0 }}>

        {/* TOP FLOATING TOOLBAR */}
        <DesignToolbar
          currentView={currentView}
          onSwitchView={switchView}
          editorMode={editorMode}
          onToggleEditorMode={toggleEditorMode}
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
          showRulers={showRulers}
          onToggleRulers={onToggleRulers}
          cmykPreview={cmykPreview}
          onToggleCmyk={() => setCmykPreview((v) => !v)}
          zoom={zoom}
          onResetZoom={onResetZoom}
          canGroup={canGroup}
          canUngroup={canUngroup}
          onGroup={onGroup}
          onUngroup={onUngroup}
          onDistribute={onDistribute}
          canDistribute={(canvasHandle.current?.getEngine()?.getSelectedObjects()?.length ?? 0) >= 3}
          canCreateSymbol={canCreateSymbol}
          canAddInstance={canAddInstance}
          onCreateSymbol={onCreateSymbol}
          onAddInstance={onAddInstance}
          designObjects={layerObjects}
          panelBg={panelBg}
          panelBlur={panelBlur}
          panelRadius={panelRadius}
          panelBorder={panelBorder}
          panelShadow={panelShadow}
        />

        {/* #14/#11/#1/#20: Floating tools bar — eraser, measure, eyedropper, help */}
        {!isMobile && (
          <div style={{
            position: "absolute", top: 48, right: 12, zIndex: 20,
            display: "flex", gap: 4, alignItems: "center",
            padding: "3px 6px",
            background: panelBg, backdropFilter: panelBlur,
            borderRadius: 10, border: panelBorder, boxShadow: panelShadow,
          }}>
            {/* #14: Eraser mode toggle */}
            <button
              type="button"
              title={eraserMode ? "Eraser active — click objects to delete (ESC to cancel)" : "Eraser tool — click to delete objects"}
              aria-pressed={eraserMode}
              onClick={() => { setEraserMode((v) => !v); setMeasureActive(false); setEyedropperActive(false); }}
              style={{
                padding: "4px 10px", borderRadius: 6, border: "none",
                background: eraserMode ? "rgba(239,68,68,0.15)" : "rgba(0,0,0,0.04)",
                color: eraserMode ? "#dc2626" : "#64748b",
                cursor: "pointer", fontSize: "0.68rem", fontWeight: 700,
                whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 4,
                transition: "all 0.15s",
              }}
            >
              <span style={{ fontSize: "0.8rem" }}>&#10060;</span>
              Eraser
            </button>
            {/* #11: Measure tool */}
            <MeasureTool
              active={measureActive}
              onToggle={() => { setMeasureActive((v) => !v); setEraserMode(false); setEyedropperActive(false); }}
            />
            {/* #1: Eyedropper tool */}
            <EyedropperTool
              active={eyedropperActive}
              onToggle={() => { setEyedropperActive((v) => !v); setEraserMode(false); setMeasureActive(false); }}
              onColorPicked={(hex) => {
                // Apply picked color to selected object
                const engine = canvasHandle.current?.getEngine();
                if (engine && selectedObject) {
                  if (selectedObject.type === "text") {
                    engine.updateTextProps(selectedObject.id, { fill: hex });
                  } else if (selectedObject.type === "shape") {
                    engine.updateObject(selectedObject.id, { fill: hex });
                  }
                  handleCanvasModified();
                  const updated = engine.getObject(selectedObject.id);
                  if (updated) setSelectedObject({ ...updated });
                }
              }}
            />
            {/* #13: Draw tool toggle */}
            <button
              type="button"
              title={drawMode ? "Drawing mode active (ESC to cancel)" : "Freehand draw tool"}
              aria-pressed={drawMode}
              onClick={() => { setDrawMode((v) => !v); setEraserMode(false); setMeasureActive(false); setEyedropperActive(false); }}
              style={{
                padding: "4px 10px", borderRadius: 6, border: "none",
                background: drawMode ? "rgba(79,70,229,0.15)" : "rgba(0,0,0,0.04)",
                color: drawMode ? "#4f46e5" : "#64748b",
                cursor: "pointer", fontSize: "0.68rem", fontWeight: 700,
                whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 4,
                transition: "all 0.15s",
              }}
            >
              <span style={{ fontSize: "0.8rem" }}>&#9998;</span>
              Draw
            </button>
            {/* #20: Help / Shortcuts button */}
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setShowShortcuts(true)}
              title="Keyboard shortcuts (?)"
              style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "5px 10px", borderRadius: 8, border: "none", background: "rgba(0,0,0,0.04)", cursor: "pointer", fontSize: "0.72rem", color: "#64748b", fontWeight: 600 }}
            >
              ? Help
            </button>
          </div>
        )}

        {/* F29: Split-view live preview */}
        <SplitViewPreview
          designImageUrl={previewDesignUrl}
          tshirtColor={tshirtColor}
          sideView={currentView}
          visible={splitViewVisible}
          onToggle={() => setSplitViewVisible((v) => !v)}
          renderTick={previewTickRef.current}
          mockupImageUrl={mockupImages?.[`${currentView}|${tshirtColor.toLowerCase()}`] ?? null}
        />

        {/* CANVAS — fills available space */}
        <div className="dt-canvas-area" role="application" aria-label="Design canvas"
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          style={{
          flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
          padding: isMobile ? "0" : "4px 4px 4px",
          overflow: "hidden",
          minHeight: 0,
          position: "relative",
          touchAction: isMobile ? "none" : undefined,
          cursor: drawMode ? "crosshair" : commentPlacing ? "crosshair" : eraserMode ? "not-allowed" : undefined,
          filter: cmykPreview ? "saturate(0.82) contrast(0.93) brightness(0.96) hue-rotate(-3deg)" : undefined,
          transition: "filter 0.3s ease",
          userSelect: "none",
        }}
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu({ x: e.clientX, y: e.clientY });
          }}
          onClick={(e) => {
            // #19: Comment placement
            if (commentPlacing) { handleCanvasClickForComment(e); return; }
            // Click on canvas background → close sidebar panel + close FAB
            if (e.target === e.currentTarget) { setActiveTab(null); setFabOpen(false); }
            // Close context menu on click
            if (contextMenu) setContextMenu(null);
          }}
          onTouchStart={(e) => {
            if (!isMobile) return;
            // UX #5: Swipe between front/back views (single finger on canvas background)
            if (e.touches.length === 1 && e.target === e.currentTarget) {
              canvasSwipeStartX.current = e.touches[0].clientX;
              canvasSwipeStartY.current = e.touches[0].clientY;
            }
            // UX #11: Two-finger swipe for undo/redo
            if (e.touches.length === 2) {
              twoFingerSwipeStartX.current = (e.touches[0].clientX + e.touches[1].clientX) / 2;
            }
          }}
          onTouchEnd={(e) => {
            if (!isMobile) return;
            // UX #5: Swipe left/right to switch views
            if (canvasSwipeStartX.current !== null && canvasSwipeStartY.current !== null && e.changedTouches.length === 1) {
              const dx = e.changedTouches[0].clientX - canvasSwipeStartX.current;
              const dy = e.changedTouches[0].clientY - canvasSwipeStartY.current;
              if (Math.abs(dx) > 80 && Math.abs(dx) > Math.abs(dy) * 2) {
                if (dx < 0 && currentView === "front") {
                  switchView("back");
                  showToast("Back view");
                  try { navigator.vibrate?.(15); } catch {}
                } else if (dx > 0 && currentView === "back") {
                  switchView("front");
                  showToast("Front view");
                  try { navigator.vibrate?.(15); } catch {}
                }
              }
            }
            canvasSwipeStartX.current = null;
            canvasSwipeStartY.current = null;
            // UX #11: Two-finger swipe undo/redo
            if (twoFingerSwipeStartX.current !== null && e.changedTouches.length >= 1) {
              const endX = e.changedTouches[0].clientX;
              const dx = endX - twoFingerSwipeStartX.current;
              if (Math.abs(dx) > 50) {
                if (dx < 0) { onUndo(); showToast("Undo"); }
                else { onRedo(); showToast("Redo"); }
              }
              twoFingerSwipeStartX.current = null;
            }
          }}
        >
          <DesignCanvas
            ref={canvasHandle}
            tshirtColor={tshirtColor}
            sideView={currentView}
            presentationMode={editorMode}
            safezones={effectiveSafezones}
            mockupImages={effectiveMockupImages}
            maxDisplayWidth={(() => {
              // Dynamic scaling — fill available space, making canvas as large as possible
              const vh = window.innerHeight - 64; // subtract header
              const toolbarHeight = 36;
              const bottomBarHeight = isMobile ? 64 : 36;
              const canvasPadding = isMobile ? 0 : 16;
              const available = vh - toolbarHeight - bottomBarHeight - canvasPadding;
              const targetHeight = isMobile ? available * 0.98 : available * 0.98;
              // Canvas aspect ratio is 5:6, so width = height * 5/6
              const widthFromHeight = targetHeight * (5 / 6);
              // On mobile, sidebars are overlays, so full width is available
              // Note: properties panel (260px) overlaps the canvas — don't include in sidebarWidth
              // to prevent canvas resizing/jumping when an element is selected
              const sidebarWidth = isMobile ? 0 : (72 + (activeTab ? 280 : 0));
              const availableWidth = window.innerWidth - sidebarWidth - (isMobile ? 0 : 8);
              return Math.min(widthFromHeight, availableWidth, isMobile ? window.innerWidth : 2400);
            })()}
            onSelectionChange={handleSelectionChange}
            onModified={handleCanvasModified}
            onZoomChange={setZoomState}
          />

          {/* F14: Ruler overlay — pixel measurement rulers along canvas edges */}
          {!isMobile && (
            <RulerOverlay
              canvasWidth={(() => {
                const el = document.querySelector(".dt-canvas-area");
                return el ? el.clientWidth : 800;
              })()}
              canvasHeight={(() => {
                const el = document.querySelector(".dt-canvas-area");
                return el ? el.clientHeight : 600;
              })()}
              zoom={zoom}
              panX={canvasHandle.current?.getEngine()?.getPan?.()?.x ?? 0}
              panY={canvasHandle.current?.getEngine()?.getPan?.()?.y ?? 0}
              visible={showRulers}
              guides={rulerGuides}
              onAddGuide={(axis, position) => {
                setRulerGuides((prev) => [...prev, { axis, position }]);
              }}
              onRemoveGuide={(index) => {
                setRulerGuides((prev) => prev.filter((_, i) => i !== index));
              }}
            />
          )}
        </div>

        {/* BOTTOM BAR — three cost cards + a dominant "Publish Product"
            button. Replaces the previous pipe-separated readout so the
            seller's eye lands on the two numbers that matter (selling
            price, your profit) instead of parsing a row of text. The
            Preview / Pro ZIP / Rm BG actions move to a secondary kebab
            since they're expert-only; the Publish button becomes the
            single conversion target. */}
        {!isMobile && (
        <div className="dt-bottom-bar" style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "10px 20px",
          background: panelBg, backdropFilter: panelBlur,
          borderTop: panelBorder,
          gap: 16, flexShrink: 0,
        }}>
          {/* LEFT — three pricing cards */}
          <div style={{ display: "flex", alignItems: "stretch", gap: 10 }}>
            <CostCard label="Base cost" value={`R${basePrice.toFixed(0)}`} tone="muted" />
            <CostCard label="Selling price" value={`R${pricing.salePrice.toFixed(0)}`} tone="primary" />
            <CostCard label="Your profit" value={`R${pricing.profit.toFixed(0)}`} tone="success" subtitle={`after R${pricing.fee.toFixed(0)} fee`} />
          </div>

          {/* MIDDLE — subtle viewport / export-DPI context (kept but
              shrunk; this was cluttering the old bar) */}
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.68rem", color: "#94a3b8" }}>
            <span style={{ fontStyle: "italic" }}>{currentViewLabel} · {viewportCopy.badge}</span>
            <select
              value={exportDpi}
              onChange={(e) => setExportDpi(Number(e.target.value))}
              style={{
                background: "#1e293b", color: "#cbd5e1", border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 6, padding: "2px 4px", fontSize: "0.68rem", cursor: "pointer",
              }}
              title="Export DPI (higher = larger file, sharper print)"
            >
              <option value={150}>150 DPI</option>
              <option value={300}>300 DPI</option>
              <option value={600}>600 DPI</option>
            </select>
          </div>

          {/* RIGHT — export cluster: in-flight progress OR publish + kebab */}
          {exporting ? (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div style={{ position: "relative", width: 120, height: 24, background: "#334155", borderRadius: 12, overflow: "hidden" }}>
                <div style={{
                  position: "absolute", left: 0, top: 0, bottom: 0,
                  width: `${exportPercent}%`, background: "linear-gradient(90deg, #16a34a, #22c55e)",
                  borderRadius: 12, transition: "width 0.3s ease",
                }} />
                <span style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "center", height: "100%", fontSize: "0.65rem", fontWeight: 700, color: "#fff" }}>
                  {exportProgress || `${exportPercent}%`}
                </span>
              </div>
              <button type="button" onClick={() => { exportCancelledRef.current = true; }}
                style={{ background: "#ef4444", color: "#fff", border: "none", borderRadius: 8, padding: "4px 8px", cursor: "pointer", fontSize: "0.68rem", fontWeight: 700 }}
                title="Cancel export">
                Cancel
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {/* Primary CTA — "Publish Product" replaces the old green
                  "Finish Design" label. Larger hit area + explicit verb
                  so the seller's next step is unmistakable. */}
              <button type="button" onClick={handleExport}
                style={{
                  background: "linear-gradient(135deg, #16a34a, #22c55e)",
                  color: "#fff", border: "none", borderRadius: 12,
                  padding: "10px 22px", cursor: "pointer",
                  fontWeight: 800, fontSize: "0.88rem",
                  boxShadow: "0 6px 20px rgba(22,163,74,0.32)",
                  transition: "transform 120ms ease, box-shadow 120ms ease",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.boxShadow = "0 10px 26px rgba(22,163,74,0.4)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = ""; e.currentTarget.style.boxShadow = "0 6px 20px rgba(22,163,74,0.32)"; }}>
                {editMode ? "Save changes" : "Publish product"}
              </button>
              {/* Secondary actions (Preview / Pro ZIP / Remove BG) kept
                  reachable via a small kebab. Expert-only, doesn't need
                  primary real estate. */}
              <details style={{ position: "relative" }}>
                <summary
                  style={{
                    listStyle: "none", cursor: "pointer",
                    width: 32, height: 32, borderRadius: 10,
                    border: "1px solid rgba(15,23,42,0.08)", background: "rgba(255,255,255,0.6)",
                    color: "#64748b",
                    display: "inline-flex", alignItems: "center", justifyContent: "center",
                    fontSize: "1rem", fontWeight: 700,
                  }}
                  title="More actions"
                >⋯</summary>
                <div style={{
                  position: "absolute", right: 0, bottom: "calc(100% + 6px)",
                  background: "#fff", border: "1px solid rgba(15,23,42,0.08)", borderRadius: 12,
                  boxShadow: "0 12px 32px rgba(15,23,42,0.12)",
                  padding: 6, display: "flex", flexDirection: "column", gap: 2,
                  minWidth: 160, zIndex: 50,
                }}>
                  <button type="button" onClick={handlePrintPreview}
                    style={{
                      background: "transparent", border: "none", borderRadius: 8,
                      padding: "8px 12px", cursor: "pointer", textAlign: "left",
                      fontSize: "0.82rem", color: "#334155",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(124,58,237,0.06)"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                    Preview print quality
                  </button>
                  {selectedObject?.type === "image" && (
                    <button type="button" onClick={handleRemoveBackground}
                      style={{
                        background: "transparent", border: "none", borderRadius: 8,
                        padding: "8px 12px", cursor: "pointer", textAlign: "left",
                        fontSize: "0.82rem", color: "#334155",
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(124,58,237,0.06)"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                      Remove background
                    </button>
                  )}
                  <button type="button" onClick={handleProDownload}
                    style={{
                      background: "transparent", border: "none", borderRadius: 8,
                      padding: "8px 12px", cursor: "pointer", textAlign: "left",
                      fontSize: "0.82rem", color: "#334155",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(124,58,237,0.06)"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                    Download pro ZIP
                  </button>
                </div>
              </details>
            </div>
          )}
        </div>
        )}
      </div>

      {/* Mobile bottom bar — compact pricing + finish */}
      {isMobile && (
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "6px 12px", background: panelBg, backdropFilter: panelBlur,
          borderTop: panelBorder, flexShrink: 0, gap: 8,
        }}>
          <div style={{ fontSize: "0.68rem", color: "#64748b", display: "flex", gap: 6 }}>
            <span>Sale: <strong>R{pricing.salePrice.toFixed(0)}</strong></span>
            <span>Profit: <strong style={{ color: "#16a34a" }}>R{pricing.profit.toFixed(0)}</strong></span>
          </div>
          <button type="button" className="btn-primary" onClick={handleExport} disabled={exporting}
            style={{ padding: "6px 14px", borderRadius: 8, border: "none", background: "linear-gradient(135deg, #dc2626, #ef4444)", color: "#fff", fontWeight: 700, fontSize: "0.75rem", cursor: "pointer" }}>
            {exporting ? "..." : "Finish"}
          </button>
        </div>
      )}

      {/* ========== RIGHT CONTEXT PANEL (properties for selected object) ========== */}
      {hasSelection && selectedObject && (
        <div className="dt-right-panel" role="region" aria-label="Object properties" style={{
          width: isMobile ? "100%" : 260,
          // On desktop, overlay the canvas instead of pushing it — prevents canvas resize/jumping
          position: isMobile ? undefined : "absolute",
          right: isMobile ? undefined : 0,
          top: isMobile ? undefined : 36,
          bottom: isMobile ? undefined : 36,
          zIndex: isMobile ? undefined : 20,
          background: panelBg, backdropFilter: panelBlur,
          borderLeft: isMobile ? "none" : panelBorder, boxShadow: panelShadow,
          overflowY: isMobile && propsCollapsed ? "hidden" : "auto",
          padding: isMobile && propsCollapsed ? "0 14px" : isMobile ? "8px 14px" : "16px 14px",
          display: "flex", flexDirection: "column", gap: propsCollapsed ? 0 : isMobile ? 8 : 12,
          ...(isMobile ? {
            position: "fixed" as const, left: 0, right: 0, bottom: 64, top: "auto",
            maxHeight: propsCollapsed ? "44px" : "28vh", borderTop: "1px solid rgba(0,0,0,0.08)",
            borderRadius: "16px 16px 0 0", zIndex: 45,
            transition: "max-height 0.25s cubic-bezier(0.22, 1, 0.36, 1)",
            fontSize: "0.85em",
          } : {}),
        }}
          onTouchStart={(e) => { if (isMobile) propsTouchStartY.current = e.touches[0].clientY; }}
          onTouchEnd={(e) => {
            if (!isMobile || propsTouchStartY.current === null) return;
            const dy = e.changedTouches[0].clientY - propsTouchStartY.current;
            propsTouchStartY.current = null;
            if (dy > 60) {
              // Swipe down — dismiss properties panel
              const engine = canvasHandle.current?.getEngine();
              if (engine) { engine.clearSelection(); setSelectedObject(null); setHasSelection(false); }
            } else if (dy < -40 && propsCollapsed) {
              setPropsCollapsed(false);
            } else if (dy > 30 && !propsCollapsed) {
              setPropsCollapsed(true);
            }
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: isMobile ? 40 : "auto" }}>
            <span style={{ fontWeight: 700, fontSize: "0.85rem", color: "#1e293b" }}>
              {selectedObject.type === "text" ? "Text Properties" : selectedObject.type === "shape" ? "Shape Properties" : "Image Properties"}
            </span>
            <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
              {isMobile && (
                <button type="button" onClick={() => setPropsCollapsed((c) => !c)}
                  style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", fontSize: "1rem", padding: "4px 6px" }}>
                  {propsCollapsed ? "▲" : "▼"}
                </button>
              )}
              <button type="button" onClick={() => {
                const engine = canvasHandle.current?.getEngine();
                if (engine) { engine.clearSelection(); setSelectedObject(null); setHasSelection(false); }
              }}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", fontSize: "1rem", padding: "4px 6px" }}>
                ×
              </button>
            </div>
          </div>

          {/* Collapsible content on mobile */}
          <div style={{ display: isMobile && propsCollapsed ? "none" : "flex", flexDirection: "column", gap: isMobile ? 6 : 12 }}>

          {/* E1: Precision numeric transform panel (X, Y, W, H, Rotation, Opacity with aspect ratio lock) */}
          <TransformPanel
            selectedObject={selectedObject}
            onUpdate={(id, props) => {
              const engine = canvasHandle.current?.getEngine();
              if (engine) { engine.updateObject(id, props); handleCanvasModified(); }
            }}
          />

          {/* Rotation + Opacity — 2-col on mobile to save space */}
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "1fr", gap: isMobile ? 4 : 8 }}>
          <div>
            <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>Rotation</label>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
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
              Opacity {Math.round((selectedObject.opacity ?? 1) * 100)}%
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
          </div>

          {/* Blend mode (all object types) — hidden on mobile to save space */}
          {!isMobile && <div>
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
          </div>}

          <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "2px 0" }} />

          {/* Image filters (image objects only) */}
          {selectedObject.type === "image" && (() => {
            const imgObj = selectedObject as ImageObject;
            const filters: ImageFilters = imgObj.filters ?? { brightness: 100, contrast: 100, saturation: 100, blur: 0, hueRotate: 0, pixelate: 0, posterize: 0, invert: false, noise: 0, emboss: 0 };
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
                  /* AI background-removal removed — feature retired. The
                     FilterPanel falls back to gracefully hiding the button
                     when onRemoveBackground is undefined. */
                />
                <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "2px 0" }} />

                {/* Quick crop */}
                <div style={{ display: "grid", gap: 4 }}>
                  <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>Quick Crop</label>
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                    {[
                      { label: "Square", ratio: 1 },
                      { label: "4:3", ratio: 4/3 },
                      { label: "16:9", ratio: 16/9 },
                      { label: "3:4", ratio: 3/4 },
                    ].map((crop) => (
                      <button key={crop.label} type="button"
                        onClick={() => {
                          const engine = canvasHandle.current?.getEngine();
                          if (!engine) return;
                          const img = selectedObject as ImageObject;
                          const currentW = img.width * img.scaleX;
                          const currentH = img.height * img.scaleY;
                          const currentRatio = currentW / currentH;
                          let newW = currentW, newH = currentH;
                          if (crop.ratio > currentRatio) {
                            newH = currentW / crop.ratio;
                          } else {
                            newW = currentH * crop.ratio;
                          }
                          engine.updateObject(img.id, {
                            width: newW / img.scaleX,
                            height: newH / img.scaleY,
                          } as Partial<ImageObject>);
                          handleCanvasModified();
                        }}
                        style={{
                          padding: "5px 10px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)",
                          background: "#fff", cursor: "pointer", fontSize: "0.72rem", fontWeight: 600, color: "#475569",
                        }}
                      >
                        {crop.label}
                      </button>
                    ))}
                  </div>
                </div>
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
                    {shape.stroke && (
                      <select value={shape.strokeDash ?? "solid"}
                        onChange={(e) => updateShape({ strokeDash: e.target.value as ShapeObject["strokeDash"] })}
                        style={{ padding: "5px 8px", fontSize: "0.72rem", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6, background: "#fff", color: "#1e293b" }}>
                        <option value="solid">Solid</option>
                        <option value="dashed">Dashed</option>
                        <option value="dotted">Dotted</option>
                      </select>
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
                {/* Shape shadow */}
                <details style={{ fontSize: "0.78rem" }}>
                  <summary style={{ cursor: "pointer", color: "#475569", fontWeight: 600, userSelect: "none", padding: "4px 0", listStyleType: "none", display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: "0.85rem" }}>💫</span> Shadow
                  </summary>
                  <div style={{ display: "grid", gap: 6, marginTop: 6, padding: 10, background: "rgba(255,255,255,0.5)", borderRadius: 12, border: "1px solid rgba(255,255,255,0.4)" }}>
                    <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.75rem", color: "#475569", cursor: "pointer" }}>
                      <input type="checkbox" checked={!!shape.shadow}
                        onChange={(e) => updateShape({ shadow: e.target.checked ? { offsetX: 3, offsetY: 3, blur: 6, color: "rgba(0,0,0,0.3)" } : null } as any)}
                        style={{ accentColor: "#7b2cbf" }}
                      />
                      Enable Shadow
                    </label>
                    {shape.shadow && (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, fontSize: "0.72rem" }}>
                        <div>
                          <label style={{ color: "#94a3b8", fontWeight: 500 }}>Blur — {shape.shadow.blur}</label>
                          <input type="range" min={0} max={30} value={shape.shadow.blur}
                            onChange={(e) => updateShape({ shadow: { ...shape.shadow!, blur: Number(e.target.value) } } as any)}
                            style={{ width: "100%", accentColor: "#7b2cbf" }}
                          />
                        </div>
                        <div>
                          <label style={{ color: "#94a3b8", fontWeight: 500 }}>Colour</label>
                          <input type="color" value={shape.shadow.color.startsWith("rgba") ? "#000000" : shape.shadow.color}
                            onChange={(e) => updateShape({ shadow: { ...shape.shadow!, color: e.target.value } } as any)}
                            style={{ width: 28, height: 22, border: "2px solid #e2e8f0", borderRadius: 4, cursor: "pointer" }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </details>
              </div>
            );
          })()}

          {/* F16: Universal drop shadow + #4: Inner shadow & Glow */}
          <FilterPanel
            dropShadow={selectedObject.dropShadow}
            onDropShadowChange={(shadow) => {
              const engine = canvasHandle.current?.getEngine();
              if (engine) { engine.updateObject(selectedObject.id, { dropShadow: shadow } as Partial<DesignObject>); handleCanvasModified(); }
            }}
            innerShadow={selectedObject.innerShadow}
            onInnerShadowChange={(innerSh) => {
              const engine = canvasHandle.current?.getEngine();
              if (engine) { engine.updateObject(selectedObject.id, { innerShadow: innerSh } as Partial<DesignObject>); handleCanvasModified(); }
            }}
            glowEffect={selectedObject.glowEffect}
            onGlowEffectChange={(glow) => {
              const engine = canvasHandle.current?.getEngine();
              if (engine) { engine.updateObject(selectedObject.id, { glowEffect: glow } as Partial<DesignObject>); handleCanvasModified(); }
            }}
            elementType={selectedObject.type}
          />

          {/* #6: Clip Mask (image + shape) */}
          {selectedObject.type === "image" && (() => {
            const imgObj = selectedObject as ImageObject;
            const eng = canvasHandle.current?.getEngine();
            if (imgObj.clipMaskId) {
              return (
                <button type="button" onClick={() => {
                  if (eng) { eng.updateObject(imgObj.id, { clipMaskId: undefined } as unknown as Partial<ImageObject>); handleCanvasModified(); }
                }} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid rgba(239,68,68,0.2)", background: "rgba(239,68,68,0.05)", cursor: "pointer", fontSize: "0.72rem", fontWeight: 600, color: "#ef4444" }}>
                  Release Mask
                </button>
              );
            }
            const shapes = eng?.getObjects().filter(o => o.type === "shape") ?? [];
            if (shapes.length > 0) {
              return (
                <div style={{ display: "grid", gap: 4 }}>
                  <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>Clip Mask</label>
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                    {shapes.map(sh => (
                      <button key={sh.id} type="button" onClick={() => {
                        if (eng) { eng.updateObject(imgObj.id, { clipMaskId: sh.id } as unknown as Partial<ImageObject>); handleCanvasModified(); }
                      }} style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid rgba(79,70,229,0.15)", background: "rgba(79,70,229,0.04)", cursor: "pointer", fontSize: "0.68rem", fontWeight: 600, color: "#4f46e5" }}>
                        Mask to {(sh as ShapeObject).shapeType}
                      </button>
                    ))}
                  </div>
                </div>
              );
            }
            return null;
          })()}

          {!isMobile && <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "2px 0" }} />}

          {/* E1: Alignment buttons — hidden on mobile (available via long-press radial menu) */}
          {!isMobile && <div>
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
          </div>}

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

          {/* Quick actions — single row on mobile */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: isMobile ? 4 : 6 }}>
            <button type="button" onClick={onDuplicate} title="Duplicate"
              style={{ flex: 1, padding: isMobile ? "5px 6px" : "7px 10px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)", background: "#fff", cursor: "pointer", fontSize: isMobile ? "0.65rem" : "0.75rem", fontWeight: 600, color: "#475569" }}>
              {isMobile ? "Copy" : "Duplicate"}
            </button>
            <button type="button" onClick={onBringForward} title="Bring Forward"
              style={{ flex: 1, padding: isMobile ? "5px 6px" : "6px 8px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)", background: "#fff", cursor: "pointer", fontSize: isMobile ? "0.65rem" : "0.7rem", color: "#64748b" }}>
              ↑ Fwd
            </button>
            <button type="button" onClick={onSendBackward} title="Send Backward"
              style={{ flex: 1, padding: isMobile ? "5px 6px" : "6px 8px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)", background: "#fff", cursor: "pointer", fontSize: isMobile ? "0.65rem" : "0.7rem", color: "#64748b" }}>
              ↓ Bwd
            </button>
            <button type="button" onClick={onDelete} title="Delete"
              style={{ flex: 1, padding: isMobile ? "5px 6px" : "7px 10px", borderRadius: 8, border: "1px solid rgba(239,68,68,0.15)", background: "rgba(239,68,68,0.04)", cursor: "pointer", fontSize: isMobile ? "0.65rem" : "0.75rem", fontWeight: 600, color: "#ef4444" }}>
              {isMobile ? "Del" : "Delete"}
            </button>
          </div>
          {/* Close collapsible content wrapper */}
          </div>
        </div>
      )}

      {/* ========== MOBILE BOTTOM ACTION BAR — contextual + native-feel ========== */}
      {/* ========== MOBILE FAB — quick add text/image/shape ========== */}
      {isMobile && !hasSelection && !activeTab && (
        <div style={{ position: "fixed", bottom: 80, right: 16, zIndex: 90, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
          {fabOpen && (
            <>
              <button type="button" onClick={() => { onAddText(); setFabOpen(false); }}
                style={{
                  width: 48, height: 48, borderRadius: "50%", border: "none", cursor: "pointer",
                  background: "linear-gradient(135deg, #4f46e5, #6366f1)", color: "#fff",
                  fontSize: "1.1rem", fontWeight: 800, boxShadow: "0 4px 16px rgba(79,70,229,0.35)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  animation: "dtFabPop 0.2s cubic-bezier(0.22, 1, 0.36, 1)",
                }}>T</button>
              <button type="button" onClick={() => { setActiveTab("images"); setFabOpen(false); }}
                style={{
                  width: 48, height: 48, borderRadius: "50%", border: "none", cursor: "pointer",
                  background: "linear-gradient(135deg, #0891b2, #06b6d4)", color: "#fff",
                  fontSize: "1rem", boxShadow: "0 4px 16px rgba(8,145,178,0.35)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  animation: "dtFabPop 0.2s cubic-bezier(0.22, 1, 0.36, 1) 0.05s both",
                }}>🖼</button>
              <button type="button" onClick={() => { canvasHandle.current?.addShape("rectangle"); pushHistory(); setFabOpen(false); }}
                style={{
                  width: 48, height: 48, borderRadius: "50%", border: "none", cursor: "pointer",
                  background: "linear-gradient(135deg, #d946ef, #a855f7)", color: "#fff",
                  fontSize: "1rem", boxShadow: "0 4px 16px rgba(168,85,247,0.35)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  animation: "dtFabPop 0.2s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both",
                }}>◇</button>
            </>
          )}
          <button type="button" onClick={() => setFabOpen((o) => !o)}
            style={{
              width: 56, height: 56, borderRadius: "50%", border: "none", cursor: "pointer",
              background: fabOpen ? "linear-gradient(135deg, #ef4444, #f87171)" : "linear-gradient(135deg, #7c3aed, #a855f7)",
              color: "#fff", fontSize: "1.5rem", fontWeight: 300,
              boxShadow: "0 6px 24px rgba(124,58,237,0.4)",
              display: "flex", alignItems: "center", justifyContent: "center",
              transform: fabOpen ? "rotate(45deg)" : "none",
              transition: "transform 0.2s, background 0.2s",
            }}>+</button>
        </div>
      )}

      {/* Mobile Quick Actions — floating bar for undo/redo/delete/duplicate */}
      <MobileQuickActions
        hasSelection={hasSelection}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={onUndo}
        onRedo={onRedo}
        onDelete={onDelete}
        onDuplicate={onDuplicate}
        onBringForward={onBringForward}
        onSendBackward={onSendBackward}
        isMobile={isMobile}
      />

      {isMobile && (
      <div className="dt-mobile-bar" style={{
        display: "flex",
        position: "fixed", bottom: 0, left: 0, right: 0, height: 64,
        background: "rgba(255,255,255,0.97)", backdropFilter: panelBlur,
        WebkitBackdropFilter: panelBlur,
        borderTop: "1px solid rgba(0,0,0,0.06)", boxShadow: "0 -4px 20px rgba(0,0,0,0.06)",
        alignItems: "center", justifyContent: "space-around", zIndex: 100,
        padding: "0 4px",
        paddingBottom: "env(safe-area-inset-bottom, 0)",
      }}>
        {/* Contextual tabs: adapt based on selected object type */}
        {(() => {
          // When an object is selected, show contextual actions
          const contextualTabs: Array<{ icon: string; label: string; tab: SidebarTab }> = (() => {
            if (hasSelection && selectedObject) {
              switch (selectedObject.type) {
                case "text":
                  return [
                    { icon: "T", label: "Text", tab: "text" as SidebarTab },
                    { icon: "🎨", label: "Color", tab: "colors" as SidebarTab },
                    { icon: "☰", label: "Layers", tab: "layers" as SidebarTab },
                  ];
                case "image":
                  return [
                    { icon: "🖼", label: "Image", tab: "images" as SidebarTab },
                    { icon: "🎨", label: "Color", tab: "colors" as SidebarTab },
                    { icon: "☰", label: "Layers", tab: "layers" as SidebarTab },
                  ];
                case "shape":
                  return [
                    { icon: "◇", label: "Shape", tab: "shapes" as SidebarTab },
                    { icon: "🎨", label: "Color", tab: "colors" as SidebarTab },
                    { icon: "☰", label: "Layers", tab: "layers" as SidebarTab },
                  ];
                default:
                  break;
              }
            }
            // Default tabs (nothing selected)
            return [
              { icon: "🎨", label: "Colors", tab: "colors" as SidebarTab },
              { icon: "T", label: "Text", tab: "text" as SidebarTab },
              { icon: "🖼", label: "Images", tab: "images" as SidebarTab },
              { icon: "◇", label: "Shapes", tab: "shapes" as SidebarTab },
              { icon: "☰", label: "Layers", tab: "layers" as SidebarTab },
            ];
          })();

          return contextualTabs.map((item) => (
            <button
              key={item.label + item.tab}
              type="button"
              onClick={() => {
                // UX: "Text" button adds text directly when nothing is selected (no panel needed)
                if (item.tab === "text" && !hasSelection && activeTab !== "text") {
                  onAddText();
                  return;
                }
                const newTab = activeTab === item.tab ? null : item.tab;
                setActiveTab(newTab);
                // Dismiss properties panel when opening a sidebar to prevent overlap
                if (newTab && hasSelection) {
                  const eng = canvasHandle.current?.getEngine();
                  if (eng) { eng.clearSelection(); setSelectedObject(null); setHasSelection(false); }
                }
              }}
              style={{
                display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
                background: activeTab === item.tab ? "linear-gradient(135deg, #7c3aed, #a855f7)" : "transparent",
                color: activeTab === item.tab ? "#fff" : "#64748b",
                border: "none", cursor: "pointer", borderRadius: 12,
                padding: "6px 10px", fontSize: "0.7rem", fontWeight: 600,
                minWidth: 48, minHeight: 48, transition: "all 0.15s",
                WebkitTapHighlightColor: "transparent",
              }}
            >
              <span style={{
                fontSize: item.tab === "text" ? "1.1rem" : "1.05rem",
                fontWeight: item.tab === "text" ? 800 : 400,
              }}>
                {item.icon}
              </span>
              <span style={{ fontSize: "0.62rem" }}>{item.label}</span>
            </button>
          ));
        })()}

        {/* More button — access Templates, History, Pricing, etc. */}
        <button
          type="button"
          onClick={() => {
            const extraTabs: SidebarTab[] = ["templates", "clipart", "history", "pricing", "settings", "preview"];
            const currentIdx = extraTabs.indexOf(activeTab as SidebarTab);
            if (currentIdx >= 0) {
              setActiveTab(null);
            } else {
              setActiveTab("templates");
            }
          }}
          style={{
            display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
            background: ["templates", "clipart", "history", "pricing", "settings", "preview"].includes(activeTab as string)
              ? "linear-gradient(135deg, #7c3aed, #a855f7)" : "transparent",
            color: ["templates", "clipart", "history", "pricing", "settings", "preview"].includes(activeTab as string)
              ? "#fff" : "#64748b",
            border: "none", cursor: "pointer", borderRadius: 12,
            padding: "8px 12px", fontSize: "0.7rem", fontWeight: 600,
            minWidth: 56, WebkitTapHighlightColor: "transparent",
          }}
        >
          <span style={{ fontSize: "1.05rem" }}>⋯</span>
          <span style={{ fontSize: "0.62rem" }}>More</span>
        </button>

        {/* Finish button — larger touch target */}
        <button type="button" onClick={handleExport} disabled={exporting}
          style={{
            display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
            background: exporting ? "#94a3b8" : "linear-gradient(135deg, #16a34a, #22c55e)",
            color: "#fff", border: "none", cursor: exporting ? "wait" : "pointer",
            borderRadius: 12, padding: "8px 14px", fontSize: "0.7rem", fontWeight: 700,
            minWidth: 56, WebkitTapHighlightColor: "transparent",
          }}
        >
          <span style={{ fontSize: "1.05rem" }}>✓</span>
          <span style={{ fontSize: "0.62rem" }}>{exporting ? (exportProgress || "...") : "Done"}</span>
        </button>
      </div>
      )}

      {/* UX #10: Mobile color quick-picker bar — shows above mobile bar when Color tab is active */}
      {isMobile && activeTab === "colors" && hasSelection && selectedObject && (
        <div style={{
          position: "fixed", bottom: 68, left: 0, right: 0, zIndex: 95,
          display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
          padding: "8px 16px",
          background: "rgba(255,255,255,0.95)", backdropFilter: "blur(12px)",
          borderTop: "1px solid rgba(0,0,0,0.06)",
        }}>
          {["#000000", "#FFFFFF", "#EF4444", "#3B82F6", "#22C55E", "#EAB308", "#A855F7", "#F97316"].map((color) => (
            <button key={color} type="button"
              onClick={() => {
                const engine = canvasHandle.current?.getEngine();
                if (!engine) return;
                if (selectedObject.type === "text") {
                  engine.updateTextProps(selectedObject.id, { fill: color });
                } else if (selectedObject.type === "shape") {
                  engine.updateObject(selectedObject.id, { fill: color });
                }
                handleCanvasModified();
                const updated = engine.getObject(selectedObject.id);
                if (updated) setSelectedObject({ ...updated });
                try { navigator.vibrate?.(5); } catch {}
              }}
              style={{
                width: 32, height: 32, borderRadius: "50%", border: color === "#FFFFFF" ? "2px solid #e2e8f0" : "2px solid transparent",
                background: color, cursor: "pointer",
                boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
                transition: "transform 0.15s",
              }}
            />
          ))}
        </div>
      )}

      {/* Mobile toast notification */}
      {isMobile && mobileToast && (
        <div style={{
          position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)",
          zIndex: 200, padding: "10px 24px", borderRadius: 12,
          background: "rgba(0,0,0,0.75)", color: "#fff",
          fontSize: "0.85rem", fontWeight: 600,
          backdropFilter: "blur(8px)",
          pointerEvents: "none",
          animation: "dtFabPop 0.2s cubic-bezier(0.22, 1, 0.36, 1)",
        }}>
          {mobileToast}
        </div>
      )}

      {/* F11: Shortcuts overlay */}
      {showShortcuts && <ShortcutsOverlay onClose={() => setShowShortcuts(false)} />}

      {/* #20: Onboarding tour */}
      <OnboardingTour forceShow={showTour} onClose={() => setShowTour(false)} />

      {/* Mobile radial context menu (triggered by long-press) */}
      {isMobile && radialMenu && (() => {
        const menuItems: RadialMenuItem[] = [];
        if (hasSelection && selectedObject) {
          menuItems.push(
            { icon: "🗑", label: "Delete", action: () => {
              if (canvasHandle.current) { canvasHandle.current.deleteSelected(); handleCanvasModified(); setSelectedObject(null); setHasSelection(false); }
            }, color: "#fee2e2" },
            { icon: "📋", label: "Duplicate", action: () => {
              if (canvasHandle.current) { canvasHandle.current.duplicateSelected(); handleCanvasModified(); }
            } },
            { icon: "⬆", label: "Forward", action: () => {
              if (canvasHandle.current) { canvasHandle.current.bringForward(); handleCanvasModified(); }
            } },
            { icon: "⬇", label: "Backward", action: () => {
              if (canvasHandle.current) { canvasHandle.current.sendBackward(); handleCanvasModified(); }
            } },
          );
        } else {
          menuItems.push(
            { icon: "↩", label: "Undo", action: () => { onUndo(); } },
            { icon: "↪", label: "Redo", action: () => { onRedo(); } },
            { icon: "T", label: "Text", action: () => { setActiveTab("text"); } },
            { icon: "🖼", label: "Image", action: () => { setActiveTab("images"); } },
          );
        }
        return (
          <RadialMenu
            x={radialMenu.x}
            y={radialMenu.y}
            items={menuItems}
            onClose={() => setRadialMenu(null)}
          />
        );
      })()}

      {/* Mobile responsive styles for the design tool */}
      <style>{`
        @media (max-width: 768px) {
          .dt-root { --dt-mobile-bar-h: 64px; }
          /* Hide left icon strip on mobile — replaced by bottom mobile bar */
          .dt-icon-strip { display: none !important; }
          /* Left floating panel: slide-up bottom sheet overlay */
          .dt-left-panel {
            left: 0 !important;
            right: 0 !important;
            width: 100% !important;
            top: auto !important;
            bottom: var(--dt-mobile-bar-h) !important;
            max-height: 65vh !important;
            border-right: none !important;
            border-top: 1px solid rgba(0,0,0,0.08) !important;
            border-radius: 16px 16px 0 0 !important;
            z-index: 50 !important;
            animation: dtSlideUp 0.3s cubic-bezier(0.22, 1, 0.36, 1) !important;
          }
          /* Right properties panel: bottom sheet with drag handle — shorter on mobile */
          .dt-right-panel {
            position: fixed !important;
            left: 0 !important;
            right: 0 !important;
            bottom: var(--dt-mobile-bar-h) !important;
            top: auto !important;
            width: 100% !important;
            max-height: 28vh !important;
            border-left: none !important;
            border-top: 1px solid rgba(0,0,0,0.08) !important;
            border-radius: 16px 16px 0 0 !important;
            z-index: 50 !important;
            animation: dtSlideUp 0.25s cubic-bezier(0.22, 1, 0.36, 1) !important;
          }
          .dt-right-panel::before {
            content: '';
            display: block;
            width: 36px;
            height: 5px;
            border-radius: 3px;
            background: rgba(0,0,0,0.15);
            margin: 8px auto 4px;
          }
          /* Top floating toolbar: scrollable, semi-transparent overlay */
          .dt-top-toolbar {
            left: 8px !important;
            right: 8px !important;
            top: 4px !important;
            transform: none !important;
            max-width: 100% !important;
            overflow-x: auto !important;
            -webkit-overflow-scrolling: touch !important;
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
            background: rgba(255,255,255,0.82) !important;
            backdrop-filter: blur(12px) saturate(1.4) !important;
            -webkit-backdrop-filter: blur(12px) saturate(1.4) !important;
          }
          .dt-top-toolbar::-webkit-scrollbar { display: none !important; }
          /* Canvas container — lock centered, minimize top gap for full-screen feel */
          .dt-canvas-area {
            padding: 0 !important;
            align-items: flex-start !important;
            justify-content: center !important;
            overflow: hidden !important;
            touch-action: none !important;
          }
          /* Prevent horizontal scroll and pull-to-refresh on the design tool root */
          .dt-root {
            overflow: hidden !important;
            touch-action: none !important;
            overscroll-behavior: none !important;
            -webkit-overflow-scrolling: auto !important;
          }
          /* Bottom pricing bar: hide on mobile (replaced by mobile bar) */
          .dt-bottom-bar { display: none !important; }
          /* Mobile bottom action bar */
          .dt-mobile-bar { display: flex !important; }
          /* Mobile active tab press effect */
          .dt-mobile-bar button:active {
            transform: scale(0.9);
          }
        }
        @keyframes dtSlideUp {
          from { transform: translateY(100%); opacity: 0.8; }
          to { transform: translateY(0); opacity: 1; }
        }
        @keyframes dtFabPop {
          from { transform: scale(0) translateY(20px); opacity: 0; }
          to { transform: scale(1) translateY(0); opacity: 1; }
        }
      `}</style>

      {/* Preflight Modal */}
      {preflightData && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 99999,
          background: "rgba(0,0,0,0.5)", backdropFilter: "blur(8px)",
          display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
        }}>
          <div style={{
            background: "#fff", borderRadius: 20, maxWidth: 520, width: "100%",
            maxHeight: "80vh", overflow: "auto", boxShadow: "0 24px 48px rgba(0,0,0,0.2)",
            fontFamily: "Inter, system-ui, sans-serif",
          }}>
            {/* Header */}
            <div style={{
              padding: "24px 28px 16px", borderBottom: "1px solid #f1f5f9",
              display: "flex", alignItems: "center", gap: 12,
            }}>
              <div style={{
                width: 48, height: 48, borderRadius: "50%",
                background: preflightData.errors.length > 0
                  ? "linear-gradient(135deg, #fee2e2, #fecaca)"
                  : preflightData.score >= 70
                    ? "linear-gradient(135deg, #dcfce7, #bbf7d0)"
                    : "linear-gradient(135deg, #fef3c7, #fde68a)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: "1.4rem",
              }}>
                {preflightData.errors.length > 0 ? "⚠️" : preflightData.score >= 70 ? "✅" : "⚡"}
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700, color: "#1e293b" }}>
                  Print Preflight Check
                </h2>
                <div style={{ fontSize: "0.82rem", color: "#64748b", marginTop: 2 }}>
                  Score: <strong style={{
                    color: preflightData.score >= 70 ? "#16a34a" : preflightData.score >= 40 ? "#d97706" : "#dc2626",
                  }}>{preflightData.score}/100</strong>
                </div>
              </div>
            </div>

            {/* Score bar */}
            <div style={{ padding: "12px 28px 0" }}>
              <div style={{ height: 8, borderRadius: 4, background: "#f1f5f9", overflow: "hidden" }}>
                <div style={{
                  height: "100%", borderRadius: 4, transition: "width 0.5s ease",
                  width: `${preflightData.score}%`,
                  background: preflightData.score >= 70
                    ? "linear-gradient(90deg, #22c55e, #16a34a)"
                    : preflightData.score >= 40
                      ? "linear-gradient(90deg, #f59e0b, #d97706)"
                      : "linear-gradient(90deg, #ef4444, #dc2626)",
                }} />
              </div>
            </div>

            {/* Issues list */}
            <div style={{ padding: "16px 28px" }}>
              {preflightData.errors.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#dc2626", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>
                    Errors — Must fix before publishing
                  </div>
                  {preflightData.errors.map((e, i) => (
                    <div key={i} style={{ padding: "8px 12px", background: "#fef2f2", borderRadius: 8, marginBottom: 4, border: "1px solid #fecaca" }}>
                      <div style={{ fontSize: "0.85rem", color: "#991b1b", fontWeight: 500 }}>{e.message}</div>
                    </div>
                  ))}
                </div>
              )}

              {preflightData.warnings.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#d97706", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>
                    Warnings
                  </div>
                  {preflightData.warnings.map((w, i) => (
                    <div key={i} style={{ padding: "8px 12px", background: "#fffbeb", borderRadius: 8, marginBottom: 4, border: "1px solid #fde68a" }}>
                      <div style={{ fontSize: "0.85rem", color: "#92400e" }}>{w.message}</div>
                      {w.suggestion && <div style={{ fontSize: "0.75rem", color: "#a16207", marginTop: 2 }}>💡 {w.suggestion}</div>}
                    </div>
                  ))}
                </div>
              )}

              {preflightData.infos.length > 0 && (
                <div>
                  <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#6366f1", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>
                    Info
                  </div>
                  {preflightData.infos.map((info, i) => (
                    <div key={i} style={{ padding: "8px 12px", background: "#f5f3ff", borderRadius: 8, marginBottom: 4, border: "1px solid #e0e7ff" }}>
                      <div style={{ fontSize: "0.85rem", color: "#4338ca" }}>{info.message}</div>
                      {info.suggestion && <div style={{ fontSize: "0.75rem", color: "#6366f1", marginTop: 2 }}>💡 {info.suggestion}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Actions */}
            <div style={{
              padding: "12px 28px 24px", display: "flex", gap: 10, justifyContent: "flex-end",
              borderTop: "1px solid #f1f5f9",
            }}>
              <button type="button" onClick={() => preflightResolve.current?.(false)}
                style={{
                  padding: "10px 24px", borderRadius: 12, fontSize: "0.9rem", fontWeight: 600,
                  border: "1px solid #e2e8f0", background: "#fff", color: "#475569", cursor: "pointer",
                }}>
                Go Back & Fix
              </button>
              {preflightData.errors.length === 0 && (
                <button type="button" onClick={() => preflightResolve.current?.(true)}
                  style={{
                    padding: "10px 24px", borderRadius: 12, fontSize: "0.9rem", fontWeight: 700,
                    border: "none", cursor: "pointer",
                    background: "linear-gradient(135deg, #7b2cbf, #6366f1)", color: "#fff",
                    boxShadow: "0 4px 12px rgba(123,44,191,0.3)",
                  }}>
                  Continue & Export
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>

    {/* E6: Print quality preview modal */}
    {printPreviewUrl && (
      <div style={{
        position: "fixed", inset: 0, zIndex: 1000,
        background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center",
      }} onClick={() => { URL.revokeObjectURL(printPreviewUrl); setPrintPreviewUrl(null); }}>
        <div style={{
          background: "#1e293b", borderRadius: 16, padding: 20, maxWidth: "90vw", maxHeight: "92vh",
          overflow: "auto", boxShadow: "0 24px 48px rgba(0,0,0,0.5)",
          display: "flex", flexDirection: "column",
        }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexShrink: 0 }}>
            <span style={{ color: "#f1f5f9", fontWeight: 700, fontSize: "0.85rem" }}>
              Print Preview ({exportDpi} DPI) — A4 210×297mm
            </span>
            <button type="button" onClick={() => { URL.revokeObjectURL(printPreviewUrl); setPrintPreviewUrl(null); }}
              style={{ background: "#334155", border: "none", color: "#e2e8f0", cursor: "pointer", fontSize: "1rem", padding: "6px 12px", borderRadius: 8, fontWeight: 700 }}>
              ✕
            </button>
          </div>
          <img src={printPreviewUrl} alt="Print preview"
            style={{ width: "100%", maxWidth: 500, height: "auto", borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)", display: "block", margin: "0 auto" }} />
          <p style={{ color: "#94a3b8", fontSize: "0.68rem", marginTop: 8, textAlign: "center", flexShrink: 0 }}>
            This is a preview of the print area. Colors may vary slightly on the actual garment.
          </p>
        </div>
      </div>
    )}

    {/* #16: Right-click context menu */}
    <ContextMenu
      x={contextMenu?.x ?? 0}
      y={contextMenu?.y ?? 0}
      visible={!!contextMenu}
      hasSelection={hasSelection}
      isLocked={selectedObject?.locked}
      canGroup={canGroup}
      canUngroup={canUngroup}
      hasClipboard={!!clipboardRef.current}
      isImage={selectedObject?.type === "image"}
      isText={selectedObject?.type === "text"}
      isShape={selectedObject?.type === "shape"}
      hasClipMask={!!(selectedObject?.type === "image" && (selectedObject as unknown as Record<string, unknown>).clipMaskId)}
      hasShapesAvailable={(canvasHandle.current?.getEngine()?.getAvailableClipShapes()?.length ?? 0) > 0}
      hasTwoShapesSelected={(canvasHandle.current?.getEngine()?.getSelectedObjects()?.filter(o => o.type === "shape")?.length ?? 0) === 2}
      onAction={handleCtxAction}
      onClose={() => setContextMenu(null)}
    />
    </>
  );
}

/** DesignTool wrapped with error boundary for crash recovery. */
export function DesignToolSafe(props: DesignToolProps) {
  return (
    <DesignToolErrorBoundary>
      <DesignTool {...props} />
    </DesignToolErrorBoundary>
  );
}

/**
 * CostCard — small pricing tile for the bottom bar. Three of these sit
 * side-by-side (Base cost / Selling price / Your profit) so a seller can
 * scan the three numbers that matter without parsing a pipe-separated
 * text row. The `tone` drives the accent colour:
 *
 *   muted    — grey-on-white for "this is a cost, not yours"
 *   primary  — brand purple for "this is what the buyer pays"
 *   success  — success green for "this is your take"
 */
type CostCardProps = {
  label: string;
  value: string;
  subtitle?: string;
  tone: "muted" | "primary" | "success";
};
function CostCard({ label, value, subtitle, tone }: CostCardProps) {
  const accent =
    tone === "success" ? "#16a34a" :
    tone === "primary" ? "#7c3aed" :
                         "#475569";
  const background =
    tone === "success" ? "rgba(22, 163, 74, 0.08)" :
    tone === "primary" ? "rgba(124, 58, 237, 0.08)" :
                         "rgba(15, 23, 42, 0.04)";
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        minWidth: 110,
        padding: "6px 12px",
        borderRadius: 12,
        background,
        border: `1px solid ${accent}22`,
        lineHeight: 1.15,
      }}
    >
      <span style={{
        fontSize: "0.62rem",
        fontWeight: 700,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        color: "#64748b",
      }}>
        {label}
      </span>
      <span style={{ fontSize: "1.05rem", fontWeight: 800, color: accent, marginTop: 2 }}>
        {value}
      </span>
      {subtitle && (
        <span style={{ fontSize: "0.64rem", color: "#94a3b8", marginTop: 1 }}>
          {subtitle}
        </span>
      )}
    </div>
  );
}
